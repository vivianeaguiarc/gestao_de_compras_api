import type { RequestHandler } from 'express';
import type { z } from 'zod';

import { parseOrThrow } from '../validation';

// Valida o corpo da requisição. Em caso de sucesso, troca req.body pelos
// dados validados, sem os campos que o schema não conhece.
export function validateBody(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    req.body = parseOrThrow(schema, req.body);
    next();
  };
}
