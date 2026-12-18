import { z } from 'zod';

import {
  PaymentMethod,
  PurchaseStatus,
  UnitOfMeasure,
} from '../generated/prisma/enums';
import { cleanText } from '../shared/validation';

// Dinheiro e quantidade trafegam como texto ("14.38"): um número do JSON viraria
// float e poderia perder centavos. Os limites são os das colunas DECIMAL(12,2)
// e DECIMAL(12,3).
const money = () =>
  z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, {
    error: 'Valor inválido. Use o formato 1234.56.',
    // Para aqui: não faz sentido avaliar o valor de um texto inválido.
    abort: true,
  });
const quantity = () =>
  z.string().regex(/^\d{1,9}(\.\d{1,3})?$/, {
    error: 'Quantidade inválida. Use o formato 1.234, com até 3 casas.',
    abort: true,
  });

const isPositive = (value: string) => Number(value) > 0;
const positive = { error: 'Deve ser maior que zero.' };

// Data de hoje (AAAA-MM-DD) no fuso do sistema, e não no do servidor.
const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(),
  );

const purchaseItemInputSchema = z
  .object({
    productId: z.uuid().nullish(),
    // Como o item aparece na nota. Obrigatória para item sem produto.
    originalDescription: cleanText(200).nullish(),
    quantity: quantity().refine(isPositive, positive),
    // Ignorada quando há produto: vale a unidade do catálogo.
    unitOfMeasure: z.enum(UnitOfMeasure).nullish(),
    unitPrice: money(),
    totalPrice: money(),
  })
  .superRefine((item, context) => {
    if (item.productId) {
      return;
    }

    if (!item.originalDescription) {
      context.addIssue({
        code: 'custom',
        path: ['productId'],
        message: 'Escolha um produto ou informe a descrição.',
      });
    }

    if (!item.unitOfMeasure) {
      context.addIssue({
        code: 'custom',
        path: ['unitOfMeasure'],
        message: 'Informe a unidade do item sem produto.',
      });
    }
  });

// Só data, supermercado e total são obrigatórios (RN-007).
export const purchaseInputSchema = z.object({
  supermarketId: z.uuid(),
  purchaseDate: z.iso
    .date()
    .refine((date) => date >= '2000-01-01', {
      error: 'Data muito antiga. Confira o ano.',
    })
    .refine((date) => date <= today(), {
      error: 'A data da compra não pode ser futura.',
    }),
  totalAmount: money().refine(isPositive, positive),
  discountAmount: money().nullish(),
  additionAmount: money().nullish(),
  notes: z.string().trim().max(500).nullish(),
  items: z.array(purchaseItemInputSchema).max(300).nullish(),
  payments: z
    .array(
      z.object({
        method: z.enum(PaymentMethod),
        amount: money().refine(isPositive, positive),
      }),
    )
    .max(10)
    .nullish(),
});

export const purchaseIdParamsSchema = z.object({ id: z.uuid() });

export const PURCHASES_PAGE_SIZE = 20;

export const purchaseListQuerySchema = z
  .object({
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    status: z.enum(PurchaseStatus).optional(),
    page: z.coerce.number().int().min(1).max(100_000).default(1),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['to'],
    error: 'A data final deve ser igual ou posterior à inicial.',
  });

const namedReferenceSchema = z.object({ id: z.uuid(), name: z.string() });

// O que aparece na lista de compras.
export const purchaseSummarySchema = z.object({
  id: z.uuid(),
  purchaseDate: z.iso.date(),
  supermarket: namedReferenceSchema,
  totalAmount: z.string(),
  status: z.enum(PurchaseStatus),
  // Zero identifica a compra "sem itens".
  itemCount: z.int(),
  createdBy: namedReferenceSchema,
  createdAt: z.iso.datetime(),
});

export const purchaseSchema = purchaseSummarySchema.extend({
  discountAmount: z.string(),
  additionAmount: z.string(),
  notes: z.string().nullable(),
  items: z.array(
    z.object({
      id: z.uuid(),
      position: z.int(),
      product: namedReferenceSchema
        .extend({ brand: z.string().nullable(), presentation: z.string() })
        .nullable(),
      originalDescription: z.string().nullable(),
      quantity: z.string(),
      unitOfMeasure: z.enum(UnitOfMeasure),
      unitPrice: z.string(),
      totalPrice: z.string(),
    }),
  ),
  payments: z.array(
    z.object({
      id: z.uuid(),
      method: z.enum(PaymentMethod),
      amount: z.string(),
    }),
  ),
  warnings: z.array(
    z.object({
      code: z.enum([
        'ITEM_TOTAL_MISMATCH',
        'ITEMS_TOTAL_MISMATCH',
        'PAYMENTS_TOTAL_MISMATCH',
      ]),
      message: z.string(),
      calculated: z.string(),
      informed: z.string(),
      position: z.int().optional(),
    }),
  ),
});
