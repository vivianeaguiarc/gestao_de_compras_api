import { z } from 'zod';

// Formato de toda resposta de erro da API. Usado na documentação OpenAPI.
export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z
      .array(z.object({ field: z.string(), message: z.string() }))
      .optional(),
  }),
});
