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

export const createAdminSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
