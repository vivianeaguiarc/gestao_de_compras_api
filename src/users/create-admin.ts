import { recordAudit } from '../audit/audit.service';
import { hashPassword } from '../auth/password';
import type { PrismaClient } from '../generated/prisma/client';
import { AppError } from '../shared/errors/app-error';
import { parseOrThrow } from '../shared/validation';
import { createAdminSchema } from './user.schemas';

export interface CreatedAdmin {
  id: string;
  name: string;
  email: string;
}

// Cria o Admin principal. Só pode existir um, e o banco também garante isso.
export async function createAdmin(
  db: PrismaClient,
  input: unknown,
): Promise<CreatedAdmin> {
  const { name, email, password } = parseOrThrow(createAdminSchema, input);

  if (await db.user.findFirst({ where: { role: 'ADMIN' } })) {
    throw new AppError(409, 'ADMIN_ALREADY_EXISTS', 'Já existe um Admin.');
  }

  if (await db.user.findUnique({ where: { email } })) {
    throw new AppError(
      409,
      'EMAIL_ALREADY_IN_USE',
      'Já existe um usuário com este e-mail.',
    );
  }

  const passwordHash = await hashPassword(password);

  return db.$transaction(async (tx) => {
    const admin = await tx.user.create({
      data: { name, email, passwordHash, role: 'ADMIN' },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });

    // Ação do sistema, sem usuário autenticado.
    await recordAudit(tx, {
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: admin.id,
      newValues: admin,
    });

    return { id: admin.id, name: admin.name, email: admin.email };
  });
}
