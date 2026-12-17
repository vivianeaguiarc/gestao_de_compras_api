import { z } from 'zod';

import { emailSchema } from '../users/user.schemas';

// No login, a senha não é checada contra as regras de cadastro; o máximo
// apenas evita calcular o hash de textos enormes.
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const sessionUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  role: z.enum(['ADMIN', 'USER']),
});
