import request from 'supertest';

import { app } from '../src/app';
import { hashPassword } from '../src/auth/password';
import type { SessionUser } from '../src/auth/session';
import { prisma } from '../src/database/prisma';
import { createUser } from '../src/users/users.service';
import { resetDatabase } from './helpers/database';

const PASSWORD = 'senha-de-teste-123';

interface ErrorBody {
  error: { code: string };
}

interface UserBody {
  user: { id: string; role: string; isActive: boolean };
}

let admin: SessionUser;
let adminCookie: string;
let passwordHash: string;

async function loginCookie(email: string): Promise<string> {
  const response = await request(app)
    .post('/auth/login')
    .send({ email, password: PASSWORD });
  const cookies = response.headers['set-cookie'] as unknown as string[];

  return cookies[0]?.split(';')[0] ?? '';
}

// Cria um usuário comum direto no banco, sem passar pela API.
async function seedUser(email: string, isActive = true) {
  return prisma.user.create({
    data: { name: email, email, passwordHash, isActive },
  });
}

const newUser = (email: string) => ({
  name: 'Novo',
  email,
  password: PASSWORD,
});

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase();
  const created = await prisma.user.create({
    data: {
      name: 'Admin',
      email: 'admin@example.com',
      passwordHash,
      role: 'ADMIN',
    },
  });
  admin = {
    id: created.id,
    name: created.name,
    email: created.email,
    role: 'ADMIN',
    mustChangePassword: false,
  };
  adminCookie = await loginCookie('admin@example.com');
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /users', () => {
  it('cadastra um usuário comum, mesmo se pedirem ADMIN, e audita', async () => {
    const response = await request(app)
      .post('/users')
      .set('Cookie', adminCookie)
      .send({ ...newUser('bia@example.com'), role: 'ADMIN' });

    expect(response.status).toBe(201);
    const { user } = response.body as UserBody;
    expect(user).toMatchObject({ role: 'USER', isActive: true });
    expect(user).not.toHaveProperty('passwordHash');

    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'USER_CREATED' },
    });
    expect(log).toMatchObject({ userId: admin.id, entityId: user.id });
  });

  it('recusa e-mail repetido e dados inválidos', async () => {
    await seedUser('bia@example.com');

    const repeated = await request(app)
      .post('/users')
      .set('Cookie', adminCookie)
      .send(newUser('BIA@example.com'));
    const invalid = await request(app)
      .post('/users')
      .set('Cookie', adminCookie)
      .send({ name: 'Bia', email: 'bia', password: 'curta' });

    expect(repeated.status).toBe(409);
    expect((repeated.body as ErrorBody).error.code).toBe(
      'EMAIL_ALREADY_IN_USE',
    );
    expect(invalid.status).toBe(400);
  });

  it('recusa o 5º usuário comum ativo; desativados não contam', async () => {
    for (const email of ['u1@x.com', 'u2@x.com', 'u3@x.com', 'u4@x.com']) {
      await seedUser(email);
    }
    await seedUser('inativo@x.com', false);

    const response = await request(app)
      .post('/users')
      .set('Cookie', adminCookie)
      .send(newUser('u5@x.com'));

    expect(response.status).toBe(409);
    expect((response.body as ErrorBody).error.code).toBe('USER_LIMIT_REACHED');
  });
});

describe('limite com cadastros simultâneos', () => {
  it('aceita só um cadastro quando sobra uma vaga', async () => {
    for (const email of ['u1@x.com', 'u2@x.com', 'u3@x.com']) {
      await seedUser(email);
    }

    // Cinco cadastros ao mesmo tempo: todos passam pela contagem do código,
    // mas o trigger do banco deixa entrar só um.
    const results = await Promise.allSettled(
      ['a', 'b', 'c', 'd', 'e'].map((name) =>
        createUser(admin, newUser(`${name}@x.com`)),
      ),
    );

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const result of results.filter((r) => r.status === 'rejected')) {
      expect(result.reason).toMatchObject({ code: 'USER_LIMIT_REACHED' });
    }
    expect(
      await prisma.user.count({ where: { role: 'USER', isActive: true } }),
    ).toBe(4);
  });

  it('o banco recusa o 5º mesmo sem passar pelo código', async () => {
    for (const email of ['u1@x.com', 'u2@x.com', 'u3@x.com', 'u4@x.com']) {
      await seedUser(email);
    }

    await expect(seedUser('u5@x.com')).rejects.toThrow('users_active_limit');
  });
});

describe('GET /users', () => {
  it('lista os usuários sem o hash da senha', async () => {
    await seedUser('bia@example.com');

    const response = await request(app)
      .get('/users')
      .set('Cookie', adminCookie);

    expect(response.status).toBe(200);
    const { users } = response.body as { users: Record<string, unknown>[] };
    expect(users).toHaveLength(2);
    expect(JSON.stringify(users)).not.toContain('argon2');
  });
});

describe('desativar e reativar', () => {
  it('desativa, encerra as sessões do usuário e audita', async () => {
    const bia = await seedUser('bia@example.com');
    const biaCookie = await loginCookie('bia@example.com');

    const response = await request(app)
      .post(`/users/${bia.id}/deactivate`)
      .set('Cookie', adminCookie);

    expect(response.status).toBe(200);
    expect((response.body as UserBody).user.isActive).toBe(false);

    const me = await request(app).get('/auth/me').set('Cookie', biaCookie);
    expect(me.status).toBe(401);
    expect(
      await prisma.session.count({
        where: { userId: bia.id, revokedAt: null },
      }),
    ).toBe(0);

    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'USER_DEACTIVATED' },
    });
    expect(log).toMatchObject({
      userId: admin.id,
      entityId: bia.id,
      oldValues: { isActive: true },
      newValues: { isActive: false },
    });
  });

  it('reativa e audita', async () => {
    const bia = await seedUser('bia@example.com', false);

    const response = await request(app)
      .post(`/users/${bia.id}/reactivate`)
      .set('Cookie', adminCookie);

    expect(response.status).toBe(200);
    expect((response.body as UserBody).user.isActive).toBe(true);
    expect(
      await prisma.auditLog.count({ where: { action: 'USER_REACTIVATED' } }),
    ).toBe(1);
  });

  it('não reativa quando já há 4 usuários ativos', async () => {
    for (const email of ['u1@x.com', 'u2@x.com', 'u3@x.com', 'u4@x.com']) {
      await seedUser(email);
    }
    const inactive = await seedUser('inativo@x.com', false);

    const response = await request(app)
      .post(`/users/${inactive.id}/reactivate`)
      .set('Cookie', adminCookie);

    expect(response.status).toBe(409);
    expect((response.body as ErrorBody).error.code).toBe('USER_LIMIT_REACHED');
  });

  it.each([
    [
      'desativar o Admin',
      () => `/users/${admin.id}/deactivate`,
      409,
      'CANNOT_DEACTIVATE_ADMIN',
    ],
    [
      'usuário inexistente',
      () => '/users/0190a0a0-0000-7000-8000-000000000000/deactivate',
      404,
      'USER_NOT_FOUND',
    ],
    [
      'identificador inválido',
      () => '/users/abc/deactivate',
      400,
      'VALIDATION_ERROR',
    ],
  ])('recusa %s', async (_case, path, status, code) => {
    const response = await request(app).post(path()).set('Cookie', adminCookie);

    expect(response.status).toBe(status);
    expect((response.body as ErrorBody).error.code).toBe(code);
  });
});

describe('permissões', () => {
  it('usuário comum recebe 403, e a tentativa é auditada', async () => {
    const bia = await seedUser('bia@example.com');
    const biaCookie = await loginCookie('bia@example.com');

    const response = await request(app)
      .get('/users?filtro=x')
      .set('Cookie', biaCookie);

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('FORBIDDEN');
    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'ACCESS_DENIED' },
    });
    expect(log).toMatchObject({
      userId: bia.id,
      newValues: { method: 'GET', path: '/users' },
    });
  });

  it('sem sessão, responde 401', async () => {
    const response = await request(app).post('/users').send(newUser('x@x.com'));

    expect(response.status).toBe(401);
  });
});
