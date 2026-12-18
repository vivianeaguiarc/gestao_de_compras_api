import request from 'supertest';

import { app } from '../src/app';
import { hashPassword } from '../src/auth/password';
import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

const PASSWORD = 'senha-de-teste-123';
const UNKNOWN_ID = '0190a0a0-0000-7000-8000-000000000000';
const CNPJ = '11222333000181';
const OTHER_CNPJ = '12ABC34501DE35';

const mercado = { name: 'Mercado Bom', cnpj: CNPJ };

interface ErrorBody {
  error: { code: string; details?: { field: string }[] };
}

interface SupermarketBody {
  supermarket: { id: string; cnpj: string | null; isActive: boolean };
}

let adminId: string;
let userId: string;
let adminCookie: string;
let userCookie: string;
let passwordHash: string;

async function loginCookie(email: string): Promise<string> {
  const response = await request(app)
    .post('/auth/login')
    .send({ email, password: PASSWORD });
  const cookies = response.headers['set-cookie'] as unknown as string[];

  return cookies[0]?.split(';')[0] ?? '';
}

const errorCode = (body: unknown) => (body as ErrorBody).error.code;
const errorFields = (body: unknown) =>
  (body as ErrorBody).error.details?.map((detail) => detail.field);

const createAs = (cookie: string, data: object) =>
  request(app).post('/supermarkets').set('Cookie', cookie).send(data);

// Cria um supermercado direto no banco, sem passar pela API.
const seedSupermarket = (overrides: object = {}) =>
  prisma.supermarket.create({
    data: { ...mercado, createdById: adminId, ...overrides },
  });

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
  const user = await prisma.user.create({
    data: { name: 'Bia', email: 'bia@example.com', passwordHash },
  });
  adminId = admin.id;
  userId = user.id;
  adminCookie = await loginCookie('admin@example.com');
  userCookie = await loginCookie('bia@example.com');
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('GET /supermarkets', () => {
  it('lista para o usuário comum, em ordem de nome, com os desativados', async () => {
    await seedSupermarket({ isActive: false });
    await seedSupermarket({ name: 'Atacado', cnpj: null });

    const response = await request(app)
      .get('/supermarkets')
      .set('Cookie', userCookie);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      supermarkets: [
        { name: 'Atacado', cnpj: null, isActive: true },
        { ...mercado, isActive: false },
      ],
    });
  });

  it('sem sessão, responde 401', async () => {
    const response = await request(app).get('/supermarkets');

    expect(response.status).toBe(401);
  });
});

describe('POST /supermarkets', () => {
  it('usuário comum cadastra; os dados são limpos e a ação é auditada', async () => {
    const response = await createAs(userCookie, {
      name: '  Mercado   Bom ',
      cnpj: '11.222.333/0001-81',
      isActive: false,
      createdById: adminId,
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      supermarket: { ...mercado, isActive: true, createdById: userId },
    });
    expect(
      await prisma.auditLog.findFirstOrThrow({
        where: { action: 'SUPERMARKET_CREATED' },
      }),
    ).toMatchObject({
      userId,
      entityType: 'Supermarket',
      entityId: (response.body as SupermarketBody).supermarket.id,
      newValues: mercado,
    });
  });

  it('aceita CNPJ alfanumérico em minúsculas', async () => {
    const response = await createAs(userCookie, {
      name: 'Mercado Novo',
      cnpj: '12.abc.345/01de-35',
    });

    expect(response.status).toBe(201);
    expect((response.body as SupermarketBody).supermarket.cnpj).toBe(
      OTHER_CNPJ,
    );
  });

  it.each([undefined, null, '', '  '])(
    'aceita supermercado sem CNPJ (%j)',
    async (cnpj) => {
      const response = await createAs(userCookie, { ...mercado, cnpj });

      expect(response.status).toBe(201);
      expect((response.body as SupermarketBody).supermarket.cnpj).toBeNull();
    },
  );

  it('aponta os campos inválidos', async () => {
    const response = await createAs(userCookie, {
      name: ' ',
      cnpj: '11.222.333/0001-82',
    });

    expect(response.status).toBe(400);
    expect(errorFields(response.body)).toEqual(['name', 'cnpj']);
  });

  it('recusa o CNPJ repetido, mesmo com outro nome e pontuação', async () => {
    await seedSupermarket();

    const response = await createAs(userCookie, {
      name: 'Outro nome',
      cnpj: '11.222.333/0001-81',
    });

    expect(response.status).toBe(409);
    expect(errorCode(response.body)).toBe('SUPERMARKET_ALREADY_EXISTS');
    expect(errorFields(response.body)).toEqual(['cnpj']);
  });

  it('sem CNPJ, recusa o nome repetido', async () => {
    await seedSupermarket({ cnpj: null });

    const response = await createAs(userCookie, { name: 'MERCADO BOM' });

    expect(response.status).toBe(409);
    expect(errorFields(response.body)).toEqual(['name']);
  });

  it('com dois cadastros simultâneos, grava só um', async () => {
    const responses = await Promise.all([
      createAs(userCookie, mercado),
      createAs(adminCookie, mercado),
    ]);

    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.supermarket.count()).toBe(1);
  });

  it('sem sessão, recusa com 401', async () => {
    const response = await request(app).post('/supermarkets').send(mercado);

    expect(response.status).toBe(401);
    expect(await prisma.supermarket.count()).toBe(0);
  });
});

describe('PUT /supermarkets/:id', () => {
  const update = (id: string, data: object) =>
    request(app)
      .put(`/supermarkets/${id}`)
      .set('Cookie', adminCookie)
      .send(data);

  it('edita, mantém o autor e audita os valores anteriores e novos', async () => {
    const { id } = await seedSupermarket({ createdById: userId });
    const changed = { name: 'Mercado Melhor', cnpj: null };

    const response = await update(id, { ...changed, createdById: adminId });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      supermarket: { id, ...changed, createdById: userId },
    });
    expect(
      await prisma.auditLog.findFirstOrThrow({
        where: { action: 'SUPERMARKET_UPDATED' },
      }),
    ).toMatchObject({
      userId: adminId,
      entityId: id,
      oldValues: mercado,
      newValues: changed,
    });
  });

  it('aceita mudar só o nome, com o mesmo CNPJ', async () => {
    const { id } = await seedSupermarket();

    const response = await update(id, { ...mercado, name: 'Novo' });

    expect(response.status).toBe(200);
  });

  it('recusa o CNPJ de outro supermercado, sem auditar', async () => {
    await seedSupermarket();
    const { id } = await seedSupermarket({ cnpj: OTHER_CNPJ });

    const response = await update(id, mercado);

    expect(response.status).toBe(409);
    expect(errorFields(response.body)).toEqual(['cnpj']);
    expect(
      await prisma.auditLog.count({ where: { action: 'SUPERMARKET_UPDATED' } }),
    ).toBe(0);
  });
});

describe('desativação e reativação', () => {
  it.each([
    ['deactivate', true, 'DEACTIVATED', 'INACTIVE'],
    ['reactivate', false, 'REACTIVATED', 'ACTIVE'],
  ])(
    '%s muda a situação, audita e recusa repetir',
    async (action, isActive, audited, repeatedState) => {
      const { id } = await seedSupermarket({ isActive });
      const send = () =>
        request(app)
          .post(`/supermarkets/${id}/${action}`)
          .set('Cookie', adminCookie);

      const response = await send();
      const repeated = await send();

      expect(response.status).toBe(200);
      expect((response.body as SupermarketBody).supermarket.isActive).toBe(
        !isActive,
      );
      expect(repeated.status).toBe(409);
      expect(errorCode(repeated.body)).toBe(
        `SUPERMARKET_ALREADY_${repeatedState}`,
      );
      expect(
        await prisma.auditLog.findMany({
          where: { action: `SUPERMARKET_${audited}` },
        }),
      ).toMatchObject([
        {
          userId: adminId,
          entityId: id,
          oldValues: { isActive },
          newValues: { isActive: !isActive },
        },
      ]);
    },
  );
});

describe('DELETE /supermarkets/:id', () => {
  const remove = (id: string) =>
    request(app).delete(`/supermarkets/${id}`).set('Cookie', adminCookie);

  it('exclui, guarda os dados na auditoria e libera o CNPJ', async () => {
    const { id } = await seedSupermarket();

    const response = await remove(id);

    expect(response.status).toBe(204);
    expect(await prisma.supermarket.count()).toBe(0);
    expect(
      await prisma.auditLog.findFirstOrThrow({
        where: { action: 'SUPERMARKET_DELETED' },
      }),
    ).toMatchObject({ userId: adminId, entityId: id, oldValues: mercado });
    expect((await createAs(adminCookie, mercado)).status).toBe(201);
  });

  it('recusa excluir supermercado já usado em compras, sem auditar', async () => {
    const { id } = await seedSupermarket();
    await prisma.purchase.create({
      data: {
        supermarketId: id,
        createdById: adminId,
        purchaseDate: new Date('2026-12-18'),
        totalAmount: 30,
      },
    });

    const response = await remove(id);

    expect(response.status).toBe(409);
    expect(errorCode(response.body)).toBe('SUPERMARKET_IN_USE');
    expect(await prisma.supermarket.count()).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { action: 'SUPERMARKET_DELETED' } }),
    ).toBe(0);
  });

  it('com duas exclusões simultâneas, audita só uma', async () => {
    const { id } = await seedSupermarket();

    const responses = await Promise.all([remove(id), remove(id)]);

    expect(responses.map((r) => r.status).sort()).toEqual([204, 404]);
    expect(
      await prisma.auditLog.count({ where: { action: 'SUPERMARKET_DELETED' } }),
    ).toBe(1);
  });
});

describe('permissão para alterar', () => {
  const routes = [
    ['put', (id: string) => `/supermarkets/${id}`],
    ['delete', (id: string) => `/supermarkets/${id}`],
    ['post', (id: string) => `/supermarkets/${id}/deactivate`],
    ['post', (id: string) => `/supermarkets/${id}/reactivate`],
  ] as const;

  it.each(routes)(
    '%s %s: usuário comum altera o próprio supermercado',
    async (method, path) => {
      const { id } = await seedSupermarket({
        createdById: userId,
        isActive: !path('').endsWith('/reactivate'),
      });

      const response = await request(app)
        [method](path(id))
        .set('Cookie', userCookie)
        .send({ ...mercado, name: 'Outro' });

      expect(response.ok).toBe(true);
    },
  );

  it.each(routes)(
    '%s %s: 403 no supermercado de outra pessoa',
    async (method, path) => {
      const { id } = await seedSupermarket();

      const response = await request(app)
        [method](path(id))
        .set('Cookie', userCookie)
        .send({ ...mercado, name: 'Outro' });

      expect(response.status).toBe(403);
      expect(errorCode(response.body)).toBe('FORBIDDEN');
      expect(await prisma.supermarket.findMany()).toMatchObject([
        { ...mercado, isActive: true },
      ]);
      expect(
        await prisma.auditLog.findFirstOrThrow({
          where: { action: 'ACCESS_DENIED' },
        }),
      ).toMatchObject({ userId, entityType: 'Supermarket', entityId: id });
    },
  );

  it.each(routes)(
    '%s %s: supermercado inexistente e identificador inválido',
    async (method, path) => {
      const send = (id: string) =>
        request(app)[method](path(id)).set('Cookie', adminCookie).send(mercado);

      const unknown = await send(UNKNOWN_ID);
      const invalid = await send('abc');

      expect(unknown.status).toBe(404);
      expect(errorCode(unknown.body)).toBe('SUPERMARKET_NOT_FOUND');
      expect(invalid.status).toBe(400);
    },
  );
});
