import request from 'supertest';

import { app } from '../src/app';
import { hashPassword } from '../src/auth/password';
import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

const PASSWORD = 'senha-de-teste-123';
const NEW_PASSWORD = 'senha-nova-de-teste-456';

interface ErrorBody {
  error: { code: string; details?: { field: string }[] };
}

interface MeBody {
  user: { mustChangePassword: boolean };
}

let passwordHash: string;
let adminId: string;
let anaId: string;

async function login(email: string, password = PASSWORD) {
  return request(app).post('/auth/login').send({ email, password });
}

async function loginCookie(email: string, password = PASSWORD) {
  const cookies = (await login(email, password)).headers[
    'set-cookie'
  ] as unknown as string[];

  return cookies[0]?.split(';')[0] ?? '';
}

function changePassword(cookie: string, body: object) {
  return request(app)
    .post('/auth/change-password')
    .set('Cookie', cookie)
    .send(body);
}

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase();
  const admin = await prisma.user.create({
    data: {
      name: 'Admin',
      email: 'admin@example.com',
      passwordHash,
      role: 'ADMIN',
    },
  });
  const ana = await prisma.user.create({
    data: { name: 'Ana', email: 'ana@example.com', passwordHash },
  });
  adminId = admin.id;
  anaId = ana.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /auth/change-password', () => {
  it('troca a senha, mantém a sessão atual e encerra as outras', async () => {
    const current = await loginCookie('ana@example.com');
    const other = await loginCookie('ana@example.com');

    const response = await changePassword(current, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(204);
    expect(
      (await request(app).get('/auth/me').set('Cookie', current)).status,
    ).toBe(200);
    expect(
      (await request(app).get('/auth/me').set('Cookie', other)).status,
    ).toBe(401);
    expect((await login('ana@example.com')).status).toBe(401);
    expect((await login('ana@example.com', NEW_PASSWORD)).status).toBe(200);

    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'PASSWORD_CHANGED' },
    });
    expect(log).toMatchObject({ userId: anaId, entityId: anaId });
    expect(log.newValues).toBeNull();
  });

  it('recusa a senha atual incorreta', async () => {
    const cookie = await loginCookie('ana@example.com');

    const response = await changePassword(cookie, {
      currentPassword: 'senha-incorreta-123',
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe(
      'INVALID_CURRENT_PASSWORD',
    );
  });

  it.each([
    ['igual à atual', PASSWORD],
    ['curta', 'curta-123'],
  ])('recusa a nova senha %s', async (_case, newPassword) => {
    const cookie = await loginCookie('ana@example.com');

    const response = await changePassword(cookie, {
      currentPassword: PASSWORD,
      newPassword,
    });

    expect(response.status).toBe(400);
    expect(
      (response.body as ErrorBody).error.details?.map((d) => d.field),
    ).toEqual(['newPassword']);
  });

  it('exige sessão', async () => {
    const response = await request(app)
      .post('/auth/change-password')
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD });

    expect(response.status).toBe(401);
  });
});

describe('troca obrigatória de senha', () => {
  it('usuário cadastrado pelo Admin precisa trocar a senha para usar o sistema', async () => {
    const adminCookie = await loginCookie('admin@example.com');
    await request(app).post('/users').set('Cookie', adminCookie).send({
      name: 'Bia',
      email: 'bia@example.com',
      password: PASSWORD,
    });

    const biaCookie = await loginCookie('bia@example.com');
    const me = await request(app).get('/auth/me').set('Cookie', biaCookie);

    expect(me.status).toBe(200);
    expect((me.body as MeBody).user.mustChangePassword).toBe(true);
  });

  it('bloqueia as demais rotas até a troca', async () => {
    await prisma.user.update({
      where: { id: adminId },
      data: { mustChangePassword: true },
    });
    const cookie = await loginCookie('admin@example.com');

    const blocked = await request(app).get('/users').set('Cookie', cookie);
    expect(blocked.status).toBe(403);
    expect((blocked.body as ErrorBody).error.code).toBe(
      'PASSWORD_CHANGE_REQUIRED',
    );

    await changePassword(cookie, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    const allowed = await request(app).get('/users').set('Cookie', cookie);
    expect(allowed.status).toBe(200);
  });
});

describe('POST /users/:id/password', () => {
  it('Admin redefine a senha, encerra as sessões e exige nova troca', async () => {
    const anaCookie = await loginCookie('ana@example.com');
    const adminCookie = await loginCookie('admin@example.com');

    const response = await request(app)
      .post(`/users/${anaId}/password`)
      .set('Cookie', adminCookie)
      .send({ password: NEW_PASSWORD });

    expect(response.status).toBe(200);
    expect(
      (await request(app).get('/auth/me').set('Cookie', anaCookie)).status,
    ).toBe(401);

    const newCookie = await loginCookie('ana@example.com', NEW_PASSWORD);
    const me = await request(app).get('/auth/me').set('Cookie', newCookie);
    expect((me.body as MeBody).user.mustChangePassword).toBe(true);

    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'PASSWORD_RESET' },
    });
    expect(log).toMatchObject({ userId: adminId, entityId: anaId });
  });

  it('não redefine a senha do Admin', async () => {
    const adminCookie = await loginCookie('admin@example.com');

    const response = await request(app)
      .post(`/users/${adminId}/password`)
      .set('Cookie', adminCookie)
      .send({ password: NEW_PASSWORD });

    expect(response.status).toBe(409);
    expect((response.body as ErrorBody).error.code).toBe(
      'CANNOT_RESET_ADMIN_PASSWORD',
    );
  });

  it('usuário comum não redefine senhas', async () => {
    const anaCookie = await loginCookie('ana@example.com');

    const response = await request(app)
      .post(`/users/${adminId}/password`)
      .set('Cookie', anaCookie)
      .send({ password: NEW_PASSWORD });

    expect(response.status).toBe(403);
  });
});
