import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

let createdById: string;
let supermarketId: string;
let productId: string;

const item = {
  position: 1,
  quantity: '0.437',
  unitOfMeasure: 'KG',
  unitPrice: '32.90',
  totalPrice: '14.38',
} as const;

const create = (overrides: object = {}) =>
  prisma.purchase.create({
    data: {
      supermarketId,
      createdById,
      purchaseDate: new Date('2026-12-18'),
      totalAmount: '14.38',
      ...overrides,
    },
    include: { items: true, payments: true },
  });

describe('tabelas de compras', () => {
  beforeEach(async () => {
    await resetDatabase();
    const user = await prisma.user.create({
      data: { name: 'Ana', email: 'ana@example.com', passwordHash: 'hash' },
    });
    createdById = user.id;
    const supermarket = await prisma.supermarket.create({
      data: { name: 'Mercado Bom', createdById },
    });
    supermarketId = supermarket.id;
    const product = await prisma.product.create({
      data: {
        name: 'Queijo',
        presentation: 'A granel',
        unitOfMeasure: 'KG',
        createdById,
      },
    });
    productId = product.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('aceita a compra só com data, supermercado e total', async () => {
    const purchase = await create();

    expect(purchase).toMatchObject({
      status: 'ACTIVE',
      notes: null,
      items: [],
      payments: [],
    });
    expect(purchase.discountAmount.toFixed(2)).toBe('0.00');
    expect(purchase.additionAmount.toFixed(2)).toBe('0.00');
  });

  it('guarda itens e pagamentos sem perder precisão', async () => {
    const { items, payments } = await create({
      items: { create: [{ ...item, productId }] },
      payments: {
        create: [
          { method: 'PIX', amount: '10.10' },
          { method: 'CASH', amount: '4.28' },
        ],
      },
    });

    expect(items[0]?.quantity.toFixed(3)).toBe('0.437');
    expect(items[0]?.totalPrice.toFixed(2)).toBe('14.38');
    expect(payments.map((p) => p.amount.toFixed(2)).sort()).toEqual([
      '10.10',
      '4.28',
    ]);
  });

  it('aceita item só com a descrição, sem produto', async () => {
    const { items } = await create({
      items: { create: [{ ...item, originalDescription: 'QJO MUSS KG' }] },
    });

    expect(items).toMatchObject([
      { productId: null, originalDescription: 'QJO MUSS KG' },
    ]);
  });

  it.each([
    ['total zero', { totalAmount: '0' }],
    ['desconto negativo', { discountAmount: '-1' }],
    ['acréscimo negativo', { additionAmount: '-1' }],
    ['item sem produto nem descrição', { items: { create: [item] } }],
    [
      'item com descrição em branco',
      { items: { create: [{ ...item, originalDescription: '  ' }] } },
    ],
    [
      'quantidade zero',
      {
        items: {
          create: [{ ...item, originalDescription: 'X', quantity: '0' }],
        },
      },
    ],
    [
      'pagamento zero',
      { payments: { create: [{ method: 'CASH', amount: '0' }] } },
    ],
  ])('o banco recusa: %s', async (_case, overrides) => {
    await expect(create(overrides)).rejects.toThrow();
    expect(await prisma.purchase.count()).toBe(0);
  });
});
