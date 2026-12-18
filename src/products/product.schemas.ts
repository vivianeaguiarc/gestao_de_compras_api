import { z } from 'zod';

import { UnitOfMeasure } from '../generated/prisma/enums';
import { cleanText } from '../shared/validation';

// Usado no cadastro e na edição, que recebe o produto completo.
export const productInputSchema = z.object({
  name: cleanText(120).min(1),
  // Opcional: ausente, null ou vazio significam "sem marca".
  brand: cleanText(80).nullish(),
  presentation: cleanText(80).min(1),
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
