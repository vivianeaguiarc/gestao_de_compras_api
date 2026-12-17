import { z } from 'zod';

export const nameSchema = z.string().trim().min(1).max(120);

// Remove espaços e grava em minúsculas, como exige o banco.
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254));

// O máximo impede que senhas enormes deixem o hash lento demais.
export const passwordSchema = z.string().min(12).max(128);

// Dados de cadastro. O papel nunca vem do cliente: é definido pelo servidor.
export const createUserSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const createAdminSchema = createUserSchema;

export const userIdParamsSchema = z.object({ id: z.uuid() });

export const resetPasswordSchema = z.object({ password: passwordSchema });

export const publicUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  role: z.enum(['ADMIN', 'USER']),
  isActive: z.boolean(),
  mustChangePassword: z.boolean(),
  createdAt: z.iso.datetime(),
});
