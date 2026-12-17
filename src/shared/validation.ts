import { z } from 'zod';

import { AppError } from './errors/app-error';

// Mensagens de validação do Zod em português.
z.config(z.locales.ptBR());

// Valida os dados com o schema. Se houver erro, lança um AppError 400 com a
// lista dos campos inválidos.
export function parseOrThrow<T extends z.ZodType>(
  schema: T,
  data: unknown,
): z.output<T> {
  const result = schema.safeParse(data);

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

  return result.data;
}
