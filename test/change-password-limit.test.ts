import request from 'supertest';

import { app } from '../src/app';
import { hashPassword } from '../src/auth/password';
import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

// Arquivo próprio: cada arquivo de teste começa com a contagem do limite
// zerada, então outros testes não interferem no número de tentativas.
const PASSWORD = 'senha-de-teste-123';

afterAll(async () => {
  await prisma.$disconnect();
});

it('bloqueia o IP após 10 senhas atuais erradas na troca de senha', async () => {
  await resetDatabase();
  await prisma.user.create({
    data: {
      name: 'Ana',
      email: 'ana@example.com',
      passwordHash: await hashPassword(PASSWORD),
    },
  });
  const login = await request(app)
    .post('/auth/login')
    .send({ email: 'ana@example.com', password: PASSWORD });
  const cookies = login.headers['set-cookie'] as unknown as string[];
  const cookie = cookies[0]?.split(';')[0] ?? '';
  const attempt = () =>
    request(app).post('/auth/change-password').set('Cookie', cookie).send({
      currentPassword: 'senha-incorreta-123',
      newPassword: 'senha-nova-de-teste-456',
    });

  for (let i = 0; i < 10; i += 1) {
    expect((await attempt()).status).toBe(400);
  }

  expect((await attempt()).status).toBe(429);
});
