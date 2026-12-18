import { z } from 'zod';

import { cleanText } from '../shared/validation';
import { isValidCnpj, normalizeCnpj } from './cnpj';

// Usado no cadastro e na edição, que recebe o supermercado completo.
export const supermarketInputSchema = z.object({
  name: cleanText(120).min(1),
  // Opcional: ausente, null ou vazio significam "sem CNPJ". Aceita com ou sem
  // pontuação.
  cnpj: z
    .string()
    .overwrite(normalizeCnpj)
    .refine((value) => value === '' || isValidCnpj(value), {
      error: 'CNPJ inválido. Confira os números e letras digitados.',
    })
    .nullish(),
});

export const supermarketIdParamsSchema = z.object({ id: z.uuid() });

export const supermarketSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  cnpj: z.string().nullable(),
  isActive: z.boolean(),
  createdById: z.uuid(),
  createdAt: z.iso.datetime(),
});
