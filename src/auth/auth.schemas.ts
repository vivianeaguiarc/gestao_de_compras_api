import { z } from 'zod';

import { emailSchema, passwordSchema } from '../users/user.schemas';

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
  // Quando true, o usuário só pode usar /auth/me, /auth/change-password e
  // /auth/logout até trocar a senha.
  mustChangePassword: z.boolean(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    path: ['newPassword'],
    message: 'A nova senha deve ser diferente da atual.',
  });
