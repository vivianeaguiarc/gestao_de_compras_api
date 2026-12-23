import type { z } from 'zod';

import { recordAudit } from '../audit/audit.service';
import { requireOwnerOrAdmin } from '../auth/require-owner';
import type { SessionUser } from '../auth/session';
import { prisma } from '../database/prisma';
import { Prisma } from '../generated/prisma/client';
import { AppError, type ErrorDetail } from '../shared/errors/app-error';
import { parseOrThrow } from '../shared/validation';
import { checkPurchaseTotals } from './purchase-totals';
import {
  purchaseInputSchema,
  purchaseListQuerySchema,
  PURCHASES_PAGE_SIZE,
} from './purchase.schemas';

const summaryFields = {
  id: true,
  purchaseDate: true,
  supermarket: { select: { id: true, name: true } },
  totalAmount: true,
  status: true,
  createdBy: { select: { id: true, name: true } },
  createdAt: true,
  _count: { select: { items: true } },
} satisfies Prisma.PurchaseSelect;

const detailFields = {
  ...summaryFields,
  discountAmount: true,
  additionAmount: true,
  notes: true,
  items: {
    select: {
      id: true,
      position: true,
      product: {
        select: { id: true, name: true, brand: true, presentation: true },
      },
      originalDescription: true,
      quantity: true,
      unitOfMeasure: true,
      unitPrice: true,
      totalPrice: true,
    },
    orderBy: { position: 'asc' },
  },
  payments: {
    select: { id: true, method: true, amount: true },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.PurchaseSelect;

type SummaryRow = Prisma.PurchaseGetPayload<{ select: typeof summaryFields }>;
type DetailRow = Prisma.PurchaseGetPayload<{ select: typeof detailFields }>;

// Coluna DATE: o Prisma usa meia-noite em UTC, sem converter o fuso.
const toDate = (date: string) => new Date(`${date}T00:00:00.000Z`);

const toSummary = (row: SummaryRow) => ({
  id: row.id,
  purchaseDate: row.purchaseDate.toISOString().slice(0, 10),
  supermarket: row.supermarket,
  totalAmount: row.totalAmount.toFixed(2),
  status: row.status,
  itemCount: row._count.items,
  createdBy: row.createdBy,
  createdAt: row.createdAt,
});

const toDetail = (row: DetailRow) => ({
  ...toSummary(row),
  discountAmount: row.discountAmount.toFixed(2),
  additionAmount: row.additionAmount.toFixed(2),
  notes: row.notes,
  items: row.items.map((item) => ({
    ...item,
    quantity: item.quantity.toFixed(3),
    unitPrice: item.unitPrice.toFixed(2),
    totalPrice: item.totalPrice.toFixed(2),
  })),
  payments: row.payments.map((payment) => ({
    ...payment,
    amount: payment.amount.toFixed(2),
  })),
  warnings: checkPurchaseTotals(row),
});

const invalidData = (details: ErrorDetail[]) =>
  new AppError(400, 'VALIDATION_ERROR', 'Dados inválidos.', details);

const purchaseNotFound = () =>
  new AppError(404, 'PURCHASE_NOT_FOUND', 'Compra não encontrada.');

type PurchaseInput = z.output<typeof purchaseInputSchema>;

// Uma compra só usa cadastros existentes e ativos. Na edição, aceita também os
// desativados que já estavam nela. Devolve a unidade de cada produto, para
// copiá-la nos itens; a dos que já estavam na compra não muda.
async function findCatalog(
  tx: Prisma.TransactionClient,
  { supermarketId, items }: PurchaseInput,
  current?: DetailRow,
) {
  const details: ErrorDetail[] = [];
  const supermarket =
    current?.supermarket.id === supermarketId ||
    (await tx.supermarket.findFirst({
      where: { id: supermarketId, isActive: true },
      select: { id: true },
    }));

  if (!supermarket) {
    details.push({
      field: 'supermarketId',
      message: 'Supermercado não encontrado ou desativado.',
    });
  }

  const productIds = (items ?? []).flatMap(({ productId }) => productId ?? []);
  const products = await tx.product.findMany({
    where: { id: { in: productIds }, isActive: true },
    select: { id: true, unitOfMeasure: true },
  });
  const units = new Map(products.map((p) => [p.id, p.unitOfMeasure]));

  for (const { product, unitOfMeasure } of current?.items ?? []) {
    if (product) units.set(product.id, unitOfMeasure);
  }

  items?.forEach(({ productId }, index) => {
    if (productId && !units.has(productId)) {
      details.push({
        field: `items.${index}.productId`,
        message: 'Produto não encontrado ou desativado.',
      });
    }
  });

  if (details.length > 0) {
    throw invalidData(details);
  }

  return units;
}

function toItemRows(items: PurchaseInput['items'], units: Map<string, string>) {
  return (items ?? []).map((item, index) => ({
    position: index + 1,
    productId: item.productId ?? null,
    originalDescription: item.originalDescription || null,
    quantity: item.quantity,
    // O schema exige a unidade quando não há produto.
    unitOfMeasure: (item.productId
      ? units.get(item.productId)
      : item.unitOfMeasure) as NonNullable<typeof item.unitOfMeasure>,
    unitPrice: item.unitPrice,
    totalPrice: item.totalPrice,
  }));
}

// Campos da própria compra, iguais no cadastro e na edição.
const toPurchaseColumns = (data: PurchaseInput) => ({
  supermarketId: data.supermarketId,
  purchaseDate: toDate(data.purchaseDate),
  totalAmount: data.totalAmount,
  discountAmount: data.discountAmount ?? 0,
  additionAmount: data.additionAmount ?? 0,
  notes: data.notes || null,
});

export async function createPurchase(user: SessionUser, input: unknown) {
  const data = parseOrThrow(purchaseInputSchema, input);

  return prisma.$transaction(async (tx) => {
    const units = await findCatalog(tx, data);
    const row = await tx.purchase.create({
      data: {
        ...toPurchaseColumns(data),
        createdById: user.id,
        items: { createMany: { data: toItemRows(data.items, units) } },
        payments: { createMany: { data: data.payments ?? [] } },
      },
      select: detailFields,
    });
    const purchase = toDetail(row);

    await recordAudit(tx, {
      action: 'PURCHASE_CREATED',
      userId: user.id,
      entityType: 'Purchase',
      entityId: purchase.id,
      newValues: purchase,
    });

    return purchase;
  });
}

// Trava a compra até o fim da transação, para duas alterações simultâneas não
// misturarem os itens, e confere quem pode alterá-la (RN-013).
async function lockChangeablePurchase(
  tx: Prisma.TransactionClient,
  user: SessionUser,
  id: string,
) {
  await tx.$queryRaw`SELECT "id" FROM "purchases" WHERE "id" = ${id}::uuid FOR UPDATE`;
  const row = await tx.purchase.findUnique({
    where: { id },
    select: detailFields,
  });

  if (!row) {
    throw purchaseNotFound();
  }

  await requireOwnerOrAdmin(
    user,
    { entityType: 'Purchase', entityId: id, createdById: row.createdBy.id },
    'Você só pode alterar as compras que registrou.',
  );

  return row;
}

// Recebe a compra completa: os itens e pagamentos enviados substituem os
// anteriores, que ficam guardados na auditoria.
export async function updatePurchase(
  user: SessionUser,
  id: string,
  input: unknown,
) {
  return prisma.$transaction(async (tx) => {
    const current = await lockChangeablePurchase(tx, user, id);

    if (current.status === 'CANCELED') {
      throw new AppError(
        409,
        'PURCHASE_CANCELED',
        'A compra está cancelada. Reative-a antes de editar.',
      );
    }

    const data = parseOrThrow(purchaseInputSchema, input);
    const units = await findCatalog(tx, data, current);
    await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
    await tx.purchasePayment.deleteMany({ where: { purchaseId: id } });
    const row = await tx.purchase.update({
      where: { id },
      data: {
        ...toPurchaseColumns(data),
        items: { createMany: { data: toItemRows(data.items, units) } },
        payments: { createMany: { data: data.payments ?? [] } },
      },
      select: detailFields,
    });
    const purchase = toDetail(row);

    await recordAudit(tx, {
      action: 'PURCHASE_UPDATED',
      userId: user.id,
      entityType: 'Purchase',
      entityId: id,
      oldValues: toDetail(current),
      newValues: purchase,
    });

    return purchase;
  });
}

// Cancelar não apaga: a compra sai dos totais e pode ser reativada (RN-018).
async function setStatus(
  user: SessionUser,
  id: string,
  status: 'ACTIVE' | 'CANCELED',
) {
  return prisma.$transaction(async (tx) => {
    const current = await lockChangeablePurchase(tx, user, id);

    if (current.status === status) {
      throw status === 'CANCELED'
        ? new AppError(
            409,
            'PURCHASE_ALREADY_CANCELED',
            'A compra já está cancelada.',
          )
        : new AppError(
            409,
            'PURCHASE_ALREADY_ACTIVE',
            'A compra já está ativa.',
          );
    }

    const row = await tx.purchase.update({
      where: { id },
      data: { status },
      select: detailFields,
    });

    await recordAudit(tx, {
      action:
        status === 'CANCELED' ? 'PURCHASE_CANCELED' : 'PURCHASE_REACTIVATED',
      userId: user.id,
      entityType: 'Purchase',
      entityId: id,
      oldValues: { status: current.status },
      newValues: { status },
    });

    return toDetail(row);
  });
}

export const cancelPurchase = (user: SessionUser, id: string) =>
  setStatus(user, id, 'CANCELED');

export const reactivatePurchase = (user: SessionUser, id: string) =>
  setStatus(user, id, 'ACTIVE');

// Para compras registradas por engano (RN-016): só depois de cancelada, para
// uma compra ativa nunca sumir com um clique. A cópia completa, com itens e
// pagamentos, fica na auditoria, gravada na mesma transação.
export async function deletePurchase(user: SessionUser, id: string) {
  await prisma.$transaction(async (tx) => {
    const current = await lockChangeablePurchase(tx, user, id);

    if (current.status !== 'CANCELED') {
      throw new AppError(
        409,
        'PURCHASE_NOT_CANCELED',
        'Cancele a compra antes de excluí-la.',
      );
    }

    await recordAudit(tx, {
      action: 'PURCHASE_DELETED',
      userId: user.id,
      entityType: 'Purchase',
      entityId: id,
      oldValues: toDetail(current),
    });

    // As chaves estrangeiras são RESTRICT: itens e pagamentos saem antes, de
    // propósito, e nada é apagado em cascata sem estar aqui.
    await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
    await tx.purchasePayment.deleteMany({ where: { purchaseId: id } });
    await tx.purchase.delete({ where: { id } });
  });
}

export async function getPurchase(id: string) {
  const row = await prisma.purchase.findUnique({
    where: { id },
    select: detailFields,
  });

  if (!row) {
    throw purchaseNotFound();
  }

  return toDetail(row);
}

// Mais recentes primeiro. O id desempata compras do mesmo dia, para nenhuma
// se repetir ou sumir entre as páginas.
export async function listPurchases(query: unknown) {
  const { from, to, status, page } = parseOrThrow(
    purchaseListQuerySchema,
    query,
  );
  const where: Prisma.PurchaseWhereInput = {
    status,
    purchaseDate: {
      gte: from ? toDate(from) : undefined,
      lte: to ? toDate(to) : undefined,
    },
  };

  const [rows, total] = await prisma.$transaction([
    prisma.purchase.findMany({
      where,
      select: summaryFields,
      orderBy: [{ purchaseDate: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * PURCHASES_PAGE_SIZE,
      take: PURCHASES_PAGE_SIZE,
    }),
    prisma.purchase.count({ where }),
  ]);

  return {
    purchases: rows.map(toSummary),
    page,
    pageSize: PURCHASES_PAGE_SIZE,
    total,
  };
}
