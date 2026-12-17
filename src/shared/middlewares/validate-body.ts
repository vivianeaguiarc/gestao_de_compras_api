import type { RequestHandler } from 'express';
import { z } from 'zod';

import { AppError } from '../errors/app-error';

// Mensagens de validação do Zod em português.
z.config(z.locales.ptBR());

// Valida o corpo da requisição. Em caso de sucesso, troca req.body pelos
// dados validados, sem os campos que o schema não conhece.
export function validateBody(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Dados inválidos.',
        result.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      );
    }

    req.body = result.data;
    next();
  };
}
