import request from 'supertest';

import { app } from '../src/app';
import { hashPassword } from '../src/auth/password';
import { hashToken } from '../src/auth/session';
import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

const PASSWORD = 'senha-de-teste-123';

interface ErrorBody {
  error: { code: string; message: string };
}

let userId: string;

beforeAll(async () => {
  await resetDatabase();
});

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "sessions"`;
  const user = await prisma.user.upsert({
    where: { email: 'ana@example.com' },
    update: { isActive: true },
    create: {
      name: 'Ana',
      email: 'ana@example.com',
      passwordHash: await hashPassword(PASSWORD),
    },
  });
  userId = user.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

function sessionCookie(response: request.Response): string {
  const cookies = response.headers['set-cookie'] as unknown as string[];
  const cookie = cookies.find((value) => value.startsWith('session='));

  if (!cookie) {
    throw new Error('Cookie de sessão não encontrado.');
  }

  return cookie;
}

async function loginAndGetCookie(): Promise<string> {
  const response = await request(app)
    .post('/auth/login')
    .send({ email: 'ana@example.com', password: PASSWORD });

  return sessionCookie(response).split(';')[0] ?? '';
}

describe('POST /auth/login', () => {
  it('cria a sessão e envia um cookie protegido', async () => {
    const response = await request(app)
      .post('/auth/login')
      .send({ email: ' ANA@example.com ', password: PASSWORD });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      user: {
        id: userId,
        name: 'Ana',
        email: 'ana@example.com',
        role: 'USER',
        mustChangePassword: false,
      },
    });

    const cookie = sessionCookie(response);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/');
    expect(cookie).not.toMatch(/Max-Age|Expires/);

    // O banco guarda só o hash do token.
    const token = cookie.split(';')[0]?.replace('session=', '') ?? '';
    const session = await prisma.session.findFirstOrThrow();
    expect(session.tokenHash).toBe(hashToken(token));
    expect(session.tokenHash).not.toBe(token);
  });

  it.each([
    [
      'senha errada',
      { email: 'ana@example.com', password: 'senha-errada-123' },
    ],
    ['e-mail inexistente', { email: 'bia@example.com', password: PASSWORD }],
  ])('responde a mesma mensagem para %s', async (_case, body) => {
    const response = await request(app).post('/auth/login').send(body);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'E-mail ou senha inválidos.',
      },
    });
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('recusa usuário desativado com a mesma mensagem', async () => {
    await prisma.user.update({
      where: { id: userId },
      data: { isActive: false },
    });

    const response = await request(app)
      .post('/auth/login')
      .send({ email: 'ana@example.com', password: PASSWORD });

    expect(response.status).toBe(401);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_CREDENTIALS');
  });

  it('valida os dados enviados', async () => {
    const response = await request(app)
      .post('/auth/login')
      .send({ email: 'invalido' });

    expect(response.status).toBe(400);
  });
});

describe('GET /auth/me', () => {
  it('devolve o usuário da sessão e registra a atividade', async () => {
    const cookie = await loginAndGetCookie();
    const before = await prisma.session.findFirstOrThrow();

    const response = await request(app).get('/auth/me').set('Cookie', cookie);

    expect(response.status).toBe(200);
    const { user } = response.body as { user: Record<string, unknown> };
    expect(user).toMatchObject({ id: userId, role: 'USER' });
    expect(user.passwordHash).toBeUndefined();
    const after = await prisma.session.findFirstOrThrow();
    expect(after.lastActivityAt.getTime()).toBeGreaterThanOrEqual(
      before.lastActivityAt.getTime(),
    );
  });

  it.each([
    ['sem cookie', undefined],
    ['com token inventado', 'session=token-inventado'],
  ])('responde 401 %s', async (_case, cookie) => {
    const call = request(app).get('/auth/me');
    const response = await (cookie ? call.set('Cookie', cookie) : call);

    expect(response.status).toBe(401);
    expect((response.body as ErrorBody).error.code).toBe('UNAUTHENTICATED');
  });

  it('aceita a sessão usada há 6 minutos', async () => {
    const cookie = await loginAndGetCookie();
    await prisma.session.updateMany({
      data: { lastActivityAt: new Date(Date.now() - 6 * 60 * 1000) },
    });

    const response = await request(app).get('/auth/me').set('Cookie', cookie);

    expect(response.status).toBe(200);
  });

  it('expira a sessão após 7 minutos sem uso', async () => {
    const cookie = await loginAndGetCookie();
    await prisma.session.updateMany({
      data: { lastActivityAt: new Date(Date.now() - 7 * 60 * 1000 - 1) },
    });

    const response = await request(app).get('/auth/me').set('Cookie', cookie);

    expect(response.status).toBe(401);
  });

  it('expira a sessão após o limite de 8 horas, mesmo em uso', async () => {
    const cookie = await loginAndGetCookie();
    await prisma.session.updateMany({
      data: { expiresAt: new Date(Date.now() - 1) },
    });

    const response = await request(app).get('/auth/me').set('Cookie', cookie);

    expect(response.status).toBe(401);
  });

  it('recusa a sessão de um usuário desativado', async () => {
    const cookie = await loginAndGetCookie();
    await prisma.user.update({
      where: { id: userId },
      data: { isActive: false },
    });

    const response = await request(app).get('/auth/me').set('Cookie', cookie);

    expect(response.status).toBe(401);
  });
});

describe('POST /auth/logout', () => {
  it('revoga a sessão e apaga o cookie', async () => {
    const cookie = await loginAndGetCookie();

    const response = await request(app)
      .post('/auth/logout')
      .set('Cookie', cookie);

    expect(response.status).toBe(204);
    expect(sessionCookie(response)).toMatch(/Expires=Thu, 01 Jan 1970/);
    const session = await prisma.session.findFirstOrThrow();
    expect(session.revokedAt).not.toBeNull();

    const me = await request(app).get('/auth/me').set('Cookie', cookie);
    expect(me.status).toBe(401);
  });

  it('responde 204 mesmo sem sessão', async () => {
    const response = await request(app).post('/auth/logout');

    expect(response.status).toBe(204);
  });
});
