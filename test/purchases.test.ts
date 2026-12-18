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

  const login = await request(app)
    .post('/auth/login')
    .send({ email: 'bia@example.com', password: PASSWORD });
  const cookies = login.headers['set-cookie'] as unknown as string[];
  cookie = cookies[0]?.split(';')[0] ?? '';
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
