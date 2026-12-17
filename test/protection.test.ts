import request from 'supertest';

import { app } from '../src/app';
import { hashPassword } from '../src/auth/password';
import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

// CORS_ORIGINS vem do jest.config.mjs.
const FRONTEND = 'http://frontend.test';
const PASSWORD = 'senha-de-teste-123';

interface ErrorBody {
  error: { code: string };
}

afterAll(async () => {
  await prisma.$disconnect();
});

describe('CORS', () => {
  it('libera a origem permitida, com o cookie', async () => {
    const response = await request(app)
      .options('/auth/login')
      .set('Origin', FRONTEND)
      .set('Access-Control-Request-Method', 'POST');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(FRONTEND);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('não libera outras origens', async () => {
    const response = await request(app)
      .get('/health')
      .set('Origin', 'http://site-malicioso.test');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('proteção contra CSRF', () => {
  it('recusa POST vindo de outra origem', async () => {
    const response = await request(app)
      .post('/auth/logout')
      .set('Origin', 'http://site-malicioso.test');

    expect(response.status).toBe(403);
    expect((response.body as ErrorBody).error.code).toBe('CSRF_REJECTED');
  });

  it.each([
    ['do frontend permitido', { Origin: FRONTEND }],
    ['da própria API', { Host: 'api.test', Origin: 'http://api.test' }],
    ['sem Origin', {}],
  ])('aceita POST %s', async (_case, headers) => {
    const response = await request(app).post('/auth/logout').set(headers);

    expect(response.status).toBe(204);
  });

  it('não interfere em leituras', async () => {
    const response = await request(app)
      .get('/health')
      .set('Origin', 'http://site-malicioso.test');

    expect(response.status).toBe(200);
  });
});

describe('limite de tentativas de login', () => {
  beforeAll(async () => {
    await resetDatabase();
    await prisma.user.create({
      data: {
        name: 'Ana',
        email: 'ana@example.com',
        passwordHash: await hashPassword(PASSWORD),
      },
    });
  });

  const attempt = (password: string) =>
    request(app)
      .post('/auth/login')
      .send({ email: 'ana@example.com', password });

  it('bloqueia o IP após 10 tentativas erradas, sem contar as certas', async () => {
    for (let i = 0; i < 5; i += 1) {
      expect((await attempt('senha-errada-123')).status).toBe(401);
    }

    // Logins certos no meio não entram na contagem.
    for (let i = 0; i < 3; i += 1) {
      expect((await attempt(PASSWORD)).status).toBe(200);
    }

    for (let i = 0; i < 5; i += 1) {
      expect((await attempt('senha-errada-123')).status).toBe(401);
    }

    const blocked = await attempt('senha-errada-123');

    expect(blocked.status).toBe(429);
    expect((blocked.body as ErrorBody).error.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

    // Bloqueado, nem a senha certa entra até o prazo acabar.
    expect((await attempt(PASSWORD)).status).toBe(429);
  });
});
