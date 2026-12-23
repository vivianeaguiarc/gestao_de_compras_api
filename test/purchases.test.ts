import request from 'supertest';

import { app } from '../src/app';
import { hashPassword } from '../src/auth/password';
import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

const PASSWORD = 'senha-de-teste-123';
const UNKNOWN_ID = '0190a0a0-0000-7000-8000-000000000000';

interface ErrorBody {
  error: { code: string; details?: { field: string }[] };
}

interface PurchaseBody {
  purchase: { id: string; warnings: { code: string }[] };
}

interface ListBody {
  purchases: { id: string; purchaseDate: string }[];
  total: number;
}

let passwordHash: string;
let userId: string;
let cookie: string;
let otherCookie: string;
let adminCookie: string;
let supermarketId: string;
let productId: string;

const errorFields = (body: unknown) =>
  (body as ErrorBody).error.details?.map((detail) => detail.field);

// Compra mínima: só o que é obrigatório.
const minimal = () => ({
  supermarketId,
  purchaseDate: '2026-12-10',
  totalAmount: '250.90',
});

const item = (overrides: object = {}) => ({
  productId,
  quantity: '2',
  unitPrice: '10.00',
  totalPrice: '20.00',
  ...overrides,
});

const post = (data: object) =>
  request(app).post('/purchases').set('Cookie', cookie).send(data);

async function loginCookie(email: string): Promise<string> {
  const login = await request(app)
    .post('/auth/login')
    .send({ email, password: PASSWORD });
  const cookies = login.headers['set-cookie'] as unknown as string[];

  return cookies[0]?.split(';')[0] ?? '';
}

const get = (path: string) => request(app).get(path).set('Cookie', cookie);

beforeAll(async () => {
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await resetDatabase();
  const user = await prisma.user.create({
    data: { name: 'Bia', email: 'bia@example.com', passwordHash },
  });
  userId = user.id;
  const supermarket = await prisma.supermarket.create({
    data: { name: 'Mercado Bom', createdById: userId },
  });
  supermarketId = supermarket.id;
  const product = await prisma.product.create({
    data: {
      name: 'Arroz',
      brand: 'Marca X',
      presentation: 'Pacote 5 kg',
      unitOfMeasure: 'PCT',
      createdById: userId,
    },
  });
  productId = product.id;

  await prisma.user.createMany({
    data: [
      { name: 'Caio', email: 'caio@example.com', passwordHash },
      {
        name: 'Admin',
        email: 'admin@example.com',
        passwordHash,
        role: 'ADMIN',
      },
    ],
  });
  cookie = await loginCookie('bia@example.com');
  otherCookie = await loginCookie('caio@example.com');
  adminCookie = await loginCookie('admin@example.com');
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /purchases', () => {
  it('registra só com data, supermercado e total, e audita', async () => {
    const response = await post(minimal());

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      purchase: {
        purchaseDate: '2026-12-10',
        supermarket: { id: supermarketId, name: 'Mercado Bom' },
        totalAmount: '250.90',
        discountAmount: '0.00',
        additionAmount: '0.00',
        status: 'ACTIVE',
        notes: null,
        itemCount: 0,
        items: [],
        payments: [],
        warnings: [],
        createdBy: { id: userId, name: 'Bia' },
      },
    });
    const { id } = (response.body as PurchaseBody).purchase;
    expect(
      await prisma.auditLog.findFirstOrThrow({
        where: { action: 'PURCHASE_CREATED' },
      }),
    ).toMatchObject({
      userId,
      entityType: 'Purchase',
      entityId: id,
      newValues: { totalAmount: '250.90' },
    });
  });

  it('registra itens na ordem, com a unidade do produto, e pagamentos', async () => {
    const response = await post({
      ...minimal(),
      totalAmount: '33.38',
      discountAmount: '1.00',
      notes: ' Compra do mês ',
      items: [
        // A unidade enviada é ignorada: vale a do catálogo.
        item({ unitOfMeasure: 'KG' }),
        {
          originalDescription: 'QJO  MUSS KG',
          quantity: '0.437',
          unitOfMeasure: 'KG',
          unitPrice: '32.90',
          totalPrice: '14.38',
        },
      ],
      payments: [
        { method: 'PIX', amount: '30' },
        { method: 'CASH', amount: '3.38' },
      ],
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      purchase: {
        notes: 'Compra do mês',
        itemCount: 2,
        items: [
          {
            position: 1,
            product: { id: productId, name: 'Arroz', brand: 'Marca X' },
            unitOfMeasure: 'PCT',
            quantity: '2.000',
          },
          {
            position: 2,
            product: null,
            originalDescription: 'QJO MUSS KG',
            quantity: '0.437',
            totalPrice: '14.38',
          },
        ],
        warnings: [],
      },
    });
    expect(await prisma.purchasePayment.count()).toBe(2);
  });

  it('salva mesmo com divergência, e avisa', async () => {
    const response = await post({
      ...minimal(),
      items: [item()],
      payments: [{ method: 'CASH', amount: '10.00' }],
    });

    expect(response.status).toBe(201);
    expect(
      (response.body as PurchaseBody).purchase.warnings.map((w) => w.code),
    ).toEqual(['ITEMS_TOTAL_MISMATCH', 'PAYMENTS_TOTAL_MISMATCH']);
    expect(await prisma.purchase.count()).toBe(1);
  });

  it.each([
    ['sem nada', {}, ['supermarketId', 'purchaseDate', 'totalAmount']],
    ['data futura', { purchaseDate: '2999-01-01' }, ['purchaseDate']],
    ['ano digitado errado', { purchaseDate: '0206-12-10' }, ['purchaseDate']],
    ['data inexistente', { purchaseDate: '2026-02-30' }, ['purchaseDate']],
    ['total zero', { totalAmount: '0.00' }, ['totalAmount']],
    ['total negativo', { totalAmount: '-5' }, ['totalAmount']],
    ['total como número', { totalAmount: 10.5 }, ['totalAmount']],
    ['total com vírgula', { totalAmount: '10,50' }, ['totalAmount']],
    ['três casas no total', { totalAmount: '10.505' }, ['totalAmount']],
    [
      'item sem produto nem descrição',
      { items: [{ quantity: '1', unitPrice: '1', totalPrice: '1' }] },
      ['items.0.productId', 'items.0.unitOfMeasure'],
    ],
    [
      'pagamento desconhecido',
      { payments: [{ method: 'CHEQUE', amount: '1' }] },
      ['payments.0.method'],
    ],
  ])('recusa: %s', async (reason, overrides, fields) => {
    const data = reason === 'sem nada' ? {} : { ...minimal(), ...overrides };

    const response = await post(data);

    expect(response.status).toBe(400);
    expect(errorFields(response.body)).toEqual(fields);
    expect(await prisma.purchase.count()).toBe(0);
  });

  it('recusa supermercado e produto inexistentes ou desativados', async () => {
    await prisma.supermarket.update({
      where: { id: supermarketId },
      data: { isActive: false },
    });
    await prisma.product.update({
      where: { id: productId },
      data: { isActive: false },
    });

    const response = await post({
      ...minimal(),
      items: [item(), item({ productId: UNKNOWN_ID })],
    });

    expect(response.status).toBe(400);
    expect(errorFields(response.body)).toEqual([
      'supermarketId',
      'items.0.productId',
      'items.1.productId',
    ]);
    expect(await prisma.purchase.count()).toBe(0);
  });

  it('sem sessão, recusa com 401', async () => {
    const response = await request(app).post('/purchases').send(minimal());

    expect(response.status).toBe(401);
    expect(await prisma.purchase.count()).toBe(0);
  });
});

describe('GET /purchases', () => {
  const seed = (purchaseDate: string, createdById = userId) =>
    prisma.purchase.create({
      data: {
        supermarketId,
        createdById,
        purchaseDate: new Date(purchaseDate),
        totalAmount: 10,
      },
    });

  it('lista as compras de todos, das mais recentes para as mais antigas', async () => {
    const other = await prisma.user.create({
      data: { name: 'Ana', email: 'ana@example.com', passwordHash },
    });
    await seed('2026-12-01');
    await seed('2026-12-10', other.id);

    const response = await get('/purchases');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      page: 1,
      pageSize: 20,
      total: 2,
      purchases: [
        {
          purchaseDate: '2026-12-10',
          totalAmount: '10.00',
          itemCount: 0,
          createdBy: { name: 'Ana' },
        },
        { purchaseDate: '2026-12-01', createdBy: { name: 'Bia' } },
      ],
    });
  });

  it('filtra por período, incluindo o primeiro e o último dia', async () => {
    for (const day of ['06', '07', '13', '14']) {
      await seed(`2026-12-${day}`);
    }

    const response = await get('/purchases?from=2026-12-07&to=2026-12-13');

    const { purchases, total } = response.body as ListBody;
    expect(purchases.map((p) => p.purchaseDate)).toEqual([
      '2026-12-13',
      '2026-12-07',
    ]);
    expect(total).toBe(2);
  });

  it('filtra por situação; sem o filtro, traz todas', async () => {
    const { id } = await seed('2026-12-01');
    await seed('2026-12-02');
    await prisma.purchase.update({
      where: { id },
      data: { status: 'CANCELED' },
    });
    const dates = async (query: string) =>
      ((await get(`/purchases${query}`)).body as ListBody).purchases.map(
        (p) => p.purchaseDate,
      );

    expect(await dates('?status=ACTIVE')).toEqual(['2026-12-02']);
    expect(await dates('?status=CANCELED')).toEqual(['2026-12-01']);
    expect(await dates('')).toHaveLength(2);
  });

  it('pagina compras do mesmo dia sem repetir nem pular', async () => {
    await prisma.purchase.createMany({
      data: Array.from({ length: 25 }, () => ({
        supermarketId,
        createdById: userId,
        purchaseDate: new Date('2026-12-10'),
        totalAmount: 10,
      })),
    });

    const first = (await get('/purchases')).body as ListBody;
    const second = (await get('/purchases?page=2')).body as ListBody;

    expect([first.purchases.length, second.purchases.length]).toEqual([20, 5]);
    expect(
      new Set([...first.purchases, ...second.purchases].map((p) => p.id)).size,
    ).toBe(25);
    expect(second.total).toBe(25);
  });

  it.each([
    ['from=ontem', 'from'],
    ['from=2026-12-10&to=2026-12-01', 'to'],
    ['page=0', 'page'],
    ['status=OUTRO', 'status'],
  ])('recusa o filtro %s', async (query, field) => {
    const response = await get(`/purchases?${query}`);

    expect(response.status).toBe(400);
    expect(errorFields(response.body)).toEqual([field]);
  });

  it('sem sessão, responde 401', async () => {
    const response = await request(app).get('/purchases');

    expect(response.status).toBe(401);
  });
});

describe('GET /purchases/:id', () => {
  it('mostra a compra com itens e avisos', async () => {
    const created = await post({ ...minimal(), items: [item()] });
    const { purchase } = created.body as PurchaseBody;

    const response = await get(`/purchases/${purchase.id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ purchase });
    expect(purchase.warnings).toHaveLength(1);
  });

  it('compra inexistente e identificador inválido', async () => {
    const unknown = await get(`/purchases/${UNKNOWN_ID}`);

    expect(unknown.status).toBe(404);
    expect((unknown.body as ErrorBody).error.code).toBe('PURCHASE_NOT_FOUND');
    expect((await get('/purchases/abc')).status).toBe(400);
  });
});

describe('alterações na compra', () => {
  const put = (id: string, data: object, as = cookie) =>
    request(app).put(`/purchases/${id}`).set('Cookie', as).send(data);
  const act = (id: string, action: string, as = cookie) =>
    request(app).post(`/purchases/${id}/${action}`).set('Cookie', as);
  const create = async (overrides: object = {}) =>
    ((await post({ ...minimal(), ...overrides })).body as PurchaseBody).purchase
      .id;
  const audits = (action: string) =>
    prisma.auditLog.findMany({ where: { action } });

  it('adiciona itens depois e audita os valores anteriores e novos', async () => {
    const id = await create();

    const response = await put(id, {
      ...minimal(),
      totalAmount: '20.00',
      items: [item()],
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      purchase: { id, totalAmount: '20.00', itemCount: 1, warnings: [] },
    });
    expect(await audits('PURCHASE_UPDATED')).toMatchObject([
      {
        userId,
        entityId: id,
        oldValues: { totalAmount: '250.90', items: [] },
        newValues: { totalAmount: '20.00', items: [{ position: 1 }] },
      },
    ]);
  });

  it('substitui itens e pagamentos, sem deixar os antigos', async () => {
    const id = await create({
      items: [item(), item()],
      payments: [{ method: 'CASH', amount: '250.90' }],
    });

    const response = await put(id, {
      ...minimal(),
      items: [item({ quantity: '3', totalPrice: '30.00' })],
    });

    expect(response.status).toBe(200);
    expect(await prisma.purchaseItem.findMany()).toHaveLength(1);
    expect(await prisma.purchasePayment.count()).toBe(0);
  });

  it('aceita desativados que já estavam na compra e mantém a unidade', async () => {
    const id = await create({ items: [item()] });
    await prisma.product.update({
      where: { id: productId },
      data: { isActive: false, unitOfMeasure: 'KG' },
    });
    await prisma.supermarket.update({
      where: { id: supermarketId },
      data: { isActive: false },
    });

    const response = await put(id, { ...minimal(), items: [item()] });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      purchase: { items: [{ unitOfMeasure: 'PCT' }] },
    });
  });

  it('com dados inválidos, não muda nada', async () => {
    const id = await create({ items: [item()] });

    const response = await put(id, {
      ...minimal(),
      items: [item({ productId: UNKNOWN_ID })],
    });

    expect(response.status).toBe(400);
    expect(await prisma.purchaseItem.count()).toBe(1);
    expect(await audits('PURCHASE_UPDATED')).toEqual([]);
  });

  it('com duas edições simultâneas, não mistura os itens', async () => {
    const id = await create({ items: [item()] });

    const responses = await Promise.all([
      put(id, { ...minimal(), items: [item(), item()] }),
      put(id, { ...minimal(), items: [item(), item(), item()] }),
    ]);

    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    expect([2, 3]).toContain(await prisma.purchaseItem.count());
  });

  it('cancela e reativa, recusando repetir, e audita', async () => {
    const id = await create();

    const canceled = await act(id, 'cancel');
    const canceledAgain = await act(id, 'cancel');
    const edited = await put(id, minimal());
    const reactivated = await act(id, 'reactivate');
    const reactivatedAgain = await act(id, 'reactivate');

    expect(canceled.body).toMatchObject({ purchase: { status: 'CANCELED' } });
    expect(reactivated.body).toMatchObject({ purchase: { status: 'ACTIVE' } });
    expect(
      [canceledAgain, edited, reactivatedAgain].map((r) => [
        r.status,
        (r.body as ErrorBody).error.code,
      ]),
    ).toEqual([
      [409, 'PURCHASE_ALREADY_CANCELED'],
      [409, 'PURCHASE_CANCELED'],
      [409, 'PURCHASE_ALREADY_ACTIVE'],
    ]);
    expect(await audits('PURCHASE_CANCELED')).toHaveLength(1);
    expect(await audits('PURCHASE_REACTIVATED')).toMatchObject([
      {
        userId,
        oldValues: { status: 'CANCELED' },
        newValues: { status: 'ACTIVE' },
      },
    ]);
  });

  it('outro usuário comum não altera, e a tentativa é auditada', async () => {
    const id = await create();

    const responses = [
      await put(id, { ...minimal(), totalAmount: '1.00' }, otherCookie),
      await act(id, 'cancel', otherCookie),
      await act(id, 'reactivate', otherCookie),
    ];

    expect(responses.map((r) => r.status)).toEqual([403, 403, 403]);
    expect((await get(`/purchases/${id}`)).body).toMatchObject({
      purchase: { totalAmount: '250.90', status: 'ACTIVE' },
    });
    expect(await audits('ACCESS_DENIED')).toHaveLength(3);
  });

  it('o Admin altera a compra de qualquer pessoa, e o autor não muda', async () => {
    const id = await create();

    const response = await put(id, minimal(), adminCookie);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      purchase: { createdBy: { id: userId } },
    });
    expect((await act(id, 'cancel', adminCookie)).status).toBe(200);
  });

  it('compra inexistente responde 404', async () => {
    expect((await put(UNKNOWN_ID, minimal())).status).toBe(404);
    expect((await act(UNKNOWN_ID, 'cancel')).status).toBe(404);
  });
});

describe('DELETE /purchases/:id', () => {
  const create = async (overrides: object = {}) =>
    ((await post({ ...minimal(), ...overrides })).body as PurchaseBody).purchase
      .id;
  const cancel = (id: string) =>
    request(app).post(`/purchases/${id}/cancel`).set('Cookie', cookie);
  const remove = (id: string, as = cookie) =>
    request(app).delete(`/purchases/${id}`).set('Cookie', as);

  it('exclui a compra cancelada com itens e pagamentos, e guarda a cópia na auditoria', async () => {
    const id = await create({
      totalAmount: '20.00',
      items: [item()],
      payments: [{ method: 'PIX', amount: '20.00' }],
    });
    await cancel(id);

    const response = await remove(id);

    expect(response.status).toBe(204);
    expect(await prisma.purchase.count()).toBe(0);
    expect(await prisma.purchaseItem.count()).toBe(0);
    expect(await prisma.purchasePayment.count()).toBe(0);
    expect(
      await prisma.auditLog.findMany({ where: { action: 'PURCHASE_DELETED' } }),
    ).toMatchObject([
      {
        userId,
        entityId: id,
        oldValues: {
          status: 'CANCELED',
          totalAmount: '20.00',
          items: [{ product: { id: productId }, totalPrice: '20.00' }],
          payments: [{ method: 'PIX', amount: '20.00' }],
        },
        newValues: null,
      },
    ]);
  });

  it('recusa excluir compra ativa, que continua inteira', async () => {
    const id = await create({ items: [item()] });

    const response = await remove(id);

    expect(response.status).toBe(409);
    expect((response.body as ErrorBody).error.code).toBe(
      'PURCHASE_NOT_CANCELED',
    );
    expect(await prisma.purchaseItem.count()).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { action: 'PURCHASE_DELETED' } }),
    ).toBe(0);
  });

  it('libera a exclusão do supermercado que só era usado nela', async () => {
    const id = await create();
    await cancel(id);
    await remove(id);

    const response = await request(app)
      .delete(`/supermarkets/${supermarketId}`)
      .set('Cookie', cookie);

    expect(response.status).toBe(204);
  });

  it('só quem registrou ou o Admin exclui', async () => {
    const mine = await create();
    const other = await create();
    await cancel(mine);
    await cancel(other);

    expect((await remove(mine, otherCookie)).status).toBe(403);
    expect((await remove(other, adminCookie)).status).toBe(204);
    expect(await prisma.purchase.findMany({ select: { id: true } })).toEqual([
      { id: mine },
    ]);
  });

  it('compra inexistente responde 404', async () => {
    expect((await remove(UNKNOWN_ID)).status).toBe(404);
  });
});
