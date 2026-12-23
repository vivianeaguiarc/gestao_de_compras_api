import request from 'supertest';

import { app } from '../src/app';
import { hashPassword } from '../src/auth/password';
import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

const PASSWORD = 'senha-de-teste-123';
const UNKNOWN_ID = '0190a0a0-0000-7000-8000-000000000000';

const arroz = {
  name: 'Arroz branco',
  brand: 'Marca X',
  presentation: 'Pacote 5 kg',
  unitOfMeasure: 'PCT',
} as const;

interface ErrorBody {
  error: { code: string; details?: { field: string }[] };
}

interface ProductBody {
  product: { id: string; brand: string | null; isActive: boolean };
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

const createAs = (cookie: string, data: object) =>
  request(app).post('/products').set('Cookie', cookie).send(data);

// Cria um produto direto no banco, sem passar pela API.
const seedProduct = (overrides: object = {}) =>
  prisma.product.create({
    data: { ...arroz, createdById: adminId, ...overrides },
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

describe('GET /products', () => {
  it('lista para o usuário comum, em ordem de nome, com os desativados', async () => {
    await seedProduct({ isActive: false });
    await seedProduct({ name: 'Açúcar' });

    const response = await request(app)
      .get('/products')
      .set('Cookie', userCookie);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      products: [
        { name: 'Açúcar', isActive: true },
        { name: 'Arroz branco', isActive: false },
      ],
    });
  });

  it('sem sessão, responde 401', async () => {
    const response = await request(app).get('/products');

    expect(response.status).toBe(401);
  });
});

describe('POST /products', () => {
  it('cadastra, remove espaços sobrando e audita', async () => {
    const response = await createAs(adminCookie, {
      ...arroz,
      name: '  Arroz   branco ',
      isActive: false,
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      product: { ...arroz, isActive: true },
    });
    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'PRODUCT_CREATED' },
    });
    expect(log).toMatchObject({
      userId: adminId,
      entityType: 'Product',
      entityId: (response.body as ProductBody).product.id,
      newValues: arroz,
    });
  });

  it('permite o cadastro pelo usuário comum, com o nome dele na auditoria', async () => {
    const response = await createAs(userCookie, arroz);

    expect(response.status).toBe(201);
    expect(
      await prisma.auditLog.findFirstOrThrow({
        where: { action: 'PRODUCT_CREATED' },
      }),
    ).toMatchObject({ userId });
  });

  it('sem sessão, recusa com 401', async () => {
    const response = await request(app).post('/products').send(arroz);

    expect(response.status).toBe(401);
    expect(await prisma.product.count()).toBe(0);
  });

  it.each([undefined, null, '', '  '])(
    'aceita produto sem marca (%j)',
    async (brand) => {
      const response = await createAs(adminCookie, { ...arroz, brand });

      expect(response.status).toBe(201);
      expect((response.body as ProductBody).product.brand).toBeNull();
    },
  );

  it('recusa produto repetido', async () => {
    await createAs(adminCookie, arroz);

    const response = await createAs(adminCookie, {
      ...arroz,
      name: 'ARROZ BRANCO',
    });

    expect(response.status).toBe(409);
    expect(errorCode(response.body)).toBe('PRODUCT_ALREADY_EXISTS');
  });

  it('com dois cadastros simultâneos, grava só um', async () => {
    const responses = await Promise.all([
      createAs(adminCookie, arroz),
      createAs(adminCookie, arroz),
    ]);

    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.product.count()).toBe(1);
  });

  it('aponta os campos inválidos', async () => {
    const response = await createAs(adminCookie, {
      name: ' ',
      presentation: '',
      unitOfMeasure: 'CAIXA',
    });

    expect(response.status).toBe(400);
    expect(
      (response.body as ErrorBody).error.details?.map((d) => d.field),
    ).toEqual(['name', 'presentation', 'unitOfMeasure']);
  });
});

describe('PUT /products/:id', () => {
  it('edita e audita os valores anteriores e novos', async () => {
    const { id } = await seedProduct();
    const changed = { ...arroz, brand: null, presentation: 'Pacote 1 kg' };

    const response = await request(app)
      .put(`/products/${id}`)
      .set('Cookie', adminCookie)
      .send(changed);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ product: { id, ...changed } });
    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'PRODUCT_UPDATED' },
    });
    expect(log).toMatchObject({
      userId: adminId,
      entityId: id,
      oldValues: arroz,
      newValues: changed,
    });
  });

  it('recusa a edição que repete outro produto, sem auditar', async () => {
    await seedProduct();
    const { id } = await seedProduct({ brand: 'Marca Y' });

    const response = await request(app)
      .put(`/products/${id}`)
      .set('Cookie', adminCookie)
      .send(arroz);

    expect(response.status).toBe(409);
    expect(errorCode(response.body)).toBe('PRODUCT_ALREADY_EXISTS');
    expect(
      await prisma.auditLog.count({ where: { action: 'PRODUCT_UPDATED' } }),
    ).toBe(0);
  });
});

describe('desativação e reativação', () => {
  it.each([
    ['deactivate', true, 'PRODUCT_DEACTIVATED', 'PRODUCT_ALREADY_INACTIVE'],
    ['reactivate', false, 'PRODUCT_REACTIVATED', 'PRODUCT_ALREADY_ACTIVE'],
  ])(
    '%s muda a situação, audita e recusa repetir',
    async (action, isActive, auditAction, repeatedCode) => {
      const { id } = await seedProduct({ isActive });
      const send = () =>
        request(app)
          .post(`/products/${id}/${action}`)
          .set('Cookie', adminCookie);

      const response = await send();
      const repeated = await send();

      expect(response.status).toBe(200);
      expect((response.body as ProductBody).product.isActive).toBe(!isActive);
      expect(repeated.status).toBe(409);
      expect(errorCode(repeated.body)).toBe(repeatedCode);
      expect(
        await prisma.auditLog.findMany({ where: { action: auditAction } }),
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

describe('DELETE /products/:id', () => {
  const remove = (id: string) =>
    request(app).delete(`/products/${id}`).set('Cookie', adminCookie);

  it('exclui, guarda os dados na auditoria e libera o nome', async () => {
    const { id } = await seedProduct();

    const response = await remove(id);

    expect(response.status).toBe(204);
    expect(await prisma.product.count()).toBe(0);
    expect(
      await prisma.auditLog.findFirstOrThrow({
        where: { action: 'PRODUCT_DELETED' },
      }),
    ).toMatchObject({ userId: adminId, entityId: id, oldValues: arroz });
    expect((await createAs(adminCookie, arroz)).status).toBe(201);
  });

  it('recusa excluir produto já usado em compras, sem auditar', async () => {
    const { id } = await seedProduct();
    const supermarket = await prisma.supermarket.create({
      data: { name: 'Mercado Bom', createdById: adminId },
    });
    await prisma.purchase.create({
      data: {
        supermarketId: supermarket.id,
        createdById: adminId,
        purchaseDate: new Date('2026-12-18'),
        totalAmount: 30,
        items: {
          create: {
            position: 1,
            productId: id,
            quantity: 1,
            unitOfMeasure: 'PCT',
            unitPrice: 30,
            totalPrice: 30,
          },
        },
      },
    });

    const response = await remove(id);

    expect(response.status).toBe(409);
    expect(errorCode(response.body)).toBe('PRODUCT_IN_USE');
    expect(await prisma.product.count()).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { action: 'PRODUCT_DELETED' } }),
    ).toBe(0);
  });

  it('com duas exclusões simultâneas, audita só uma', async () => {
    const { id } = await seedProduct();

    const responses = await Promise.all([remove(id), remove(id)]);

    expect(responses.map((r) => r.status).sort()).toEqual([204, 404]);
    expect(
      await prisma.auditLog.count({ where: { action: 'PRODUCT_DELETED' } }),
    ).toBe(1);
  });
});

describe('permissão para alterar', () => {
  const routes = [
    ['put', (id: string) => `/products/${id}`],
    ['delete', (id: string) => `/products/${id}`],
    ['post', (id: string) => `/products/${id}/deactivate`],
    ['post', (id: string) => `/products/${id}/reactivate`],
  ] as const;

  it.each(routes)(
    '%s %s: usuário comum altera o próprio produto',
    async (method, path) => {
      const { id } = await seedProduct({
        createdById: userId,
        isActive: !path('').endsWith('/reactivate'),
      });

      const response = await request(app)
        [method](path(id))
        .set('Cookie', userCookie)
        .send({ ...arroz, name: 'Outro' });

      expect(response.ok).toBe(true);
    },
  );

  it.each(routes)(
    '%s %s: 403 no produto de outra pessoa',
    async (method, path) => {
      const { id } = await seedProduct();

      const response = await request(app)
        [method](path(id))
        .set('Cookie', userCookie)
        .send({ ...arroz, name: 'Outro' });

      expect(response.status).toBe(403);
      expect(errorCode(response.body)).toBe('FORBIDDEN');
      expect(await prisma.product.findMany()).toMatchObject([
        { ...arroz, isActive: true },
      ]);
      expect(
        await prisma.auditLog.findFirstOrThrow({
          where: { action: 'ACCESS_DENIED' },
        }),
      ).toMatchObject({ userId, entityType: 'Product', entityId: id });
    },
  );

  it('o Admin altera o produto de qualquer pessoa, e o autor não muda', async () => {
    const { id } = await seedProduct({ createdById: userId });

    const response = await request(app)
      .put(`/products/${id}`)
      .set('Cookie', adminCookie)
      .send({ ...arroz, name: 'Outro', createdById: adminId });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      product: { name: 'Outro', createdById: userId },
    });
  });

  it.each(routes)(
    '%s %s: produto inexistente e identificador inválido',
    async (method, path) => {
      const send = (id: string) =>
        request(app)[method](path(id)).set('Cookie', adminCookie).send(arroz);

      const unknown = await send(UNKNOWN_ID);
      const invalid = await send('abc');

      expect(unknown.status).toBe(404);
      expect(errorCode(unknown.body)).toBe('PRODUCT_NOT_FOUND');
      expect(invalid.status).toBe(400);
    },
  );
});
