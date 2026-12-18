import { z } from 'zod';

import { UnitOfMeasure } from '../generated/prisma/enums';

// Remove espaços nas pontas e repetidos, para que "Arroz  branco" e
// "Arroz branco" não virem dois produtos.
const text = (max: number) =>
  z
    .string()
    .trim()
    .overwrite((value) => value.replace(/\s+/g, ' '))
    .max(max);

// Usado no cadastro e na edição, que recebe o produto completo.
export const productInputSchema = z.object({
  name: text(120).min(1),
  // Opcional: ausente, null ou vazio significam "sem marca".
  brand: text(80).nullish(),
  presentation: text(80).min(1),
  unitOfMeasure: z.enum(UnitOfMeasure),
});

export const productIdParamsSchema = z.object({ id: z.uuid() });

export const productSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  brand: z.string().nullable(),
  presentation: z.string(),
  unitOfMeasure: z.enum(UnitOfMeasure),
  isActive: z.boolean(),
  createdById: z.uuid(),
  createdAt: z.iso.datetime(),
});
