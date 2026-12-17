import { recordAudit } from '../audit/audit.service';
import { hashPassword } from '../auth/password';
import type { SessionUser } from '../auth/session';
import { prisma } from '../database/prisma';
import { AppError } from '../shared/errors/app-error';
import { parseOrThrow } from '../shared/validation';
import { createUserSchema, resetPasswordSchema } from './user.schemas';

// Mesmo limite garantido pelo trigger users_enforce_active_limit.
export const MAX_ACTIVE_USERS = 4;

const publicFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
  createdAt: true,
} as const;

const limitReached = () =>
  new AppError(
    409,
    'USER_LIMIT_REACHED',
    `O limite de ${MAX_ACTIVE_USERS} usuários comuns ativos foi atingido.`,
  );

const emailInUse = () =>
  new AppError(
    409,
    'EMAIL_ALREADY_IN_USE',
    'Já existe um usuário com este e-mail.',
  );

// O código conta antes, para dar uma mensagem clara. A garantia contra
// requisições simultâneas é do trigger, que pode recusar mesmo assim.
async function ensureActiveSlot(): Promise<void> {
  const active = await prisma.user.count({
    where: { role: 'USER', isActive: true },
  });

  if (active >= MAX_ACTIVE_USERS) {
    throw limitReached();
  }
}

function translateDatabaseError(error: unknown): unknown {
  const message = error instanceof Error ? error.message : '';
  const code = (error as { code?: unknown }).code;

  if (message.includes('users_active_limit')) {
    return limitReached();
  }

  if (code === 'P2002') {
    return emailInUse();
  }

  return error;
}

async function findUserOrThrow(id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: publicFields,
  });

  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
  }

  return user;
}

export function listUsers() {
  return prisma.user.findMany({
    select: publicFields,
    orderBy: { createdAt: 'asc' },
  });
}

export async function createUser(admin: SessionUser, input: unknown) {
  const { name, email, password } = parseOrThrow(createUserSchema, input);

  if (await prisma.user.findUnique({ where: { email } })) {
    throw emailInUse();
  }

  await ensureActiveSlot();
  const passwordHash = await hashPassword(password);

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        // O Admin conhece esta senha: o usuário troca no primeiro acesso.
        data: {
          name,
          email,
          passwordHash,
          role: 'USER',
          mustChangePassword: true,
        },
        select: publicFields,
      });

      await recordAudit(tx, {
        action: 'USER_CREATED',
        userId: admin.id,
        entityType: 'User',
        entityId: user.id,
        newValues: user,
      });

      return user;
    });
  } catch (error) {
    throw translateDatabaseError(error);
  }
}

export async function deactivateUser(admin: SessionUser, id: string) {
  const user = await findUserOrThrow(id);

  if (user.role === 'ADMIN') {
    throw new AppError(
      409,
      'CANNOT_DEACTIVATE_ADMIN',
      'O Admin principal não pode ser desativado.',
    );
  }

  if (!user.isActive) {
    throw new AppError(
      409,
      'USER_ALREADY_INACTIVE',
      'O usuário já está desativado.',
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: { isActive: false },
      select: publicFields,
    });

    // O usuário perde o acesso na hora, não só quando a sessão expirar.
    await tx.session.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await recordAudit(tx, {
      action: 'USER_DEACTIVATED',
      userId: admin.id,
      entityType: 'User',
      entityId: id,
      oldValues: { isActive: true },
      newValues: { isActive: false },
    });

    return updated;
  });
}

// Define uma senha nova para quem a esqueceu. O usuário perde as sessões e
// precisa trocá-la no próximo acesso.
export async function resetPassword(
  admin: SessionUser,
  id: string,
  input: unknown,
) {
  const { password } = parseOrThrow(resetPasswordSchema, input);
  const user = await findUserOrThrow(id);

  if (user.role === 'ADMIN') {
    throw new AppError(
      409,
      'CANNOT_RESET_ADMIN_PASSWORD',
      'O Admin troca a própria senha em /auth/change-password.',
    );
  }

  const passwordHash = await hashPassword(password);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: { passwordHash, mustChangePassword: true },
      select: publicFields,
    });

    await tx.session.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await recordAudit(tx, {
      action: 'PASSWORD_RESET',
      userId: admin.id,
      entityType: 'User',
      entityId: id,
    });

    return updated;
  });
}

export async function reactivateUser(admin: SessionUser, id: string) {
  const user = await findUserOrThrow(id);

  if (user.isActive) {
    throw new AppError(409, 'USER_ALREADY_ACTIVE', 'O usuário já está ativo.');
  }

  await ensureActiveSlot();

  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { isActive: true },
        select: publicFields,
      });

      await recordAudit(tx, {
        action: 'USER_REACTIVATED',
        userId: admin.id,
        entityType: 'User',
        entityId: id,
        oldValues: { isActive: false },
        newValues: { isActive: true },
      });

      return updated;
    });
  } catch (error) {
    throw translateDatabaseError(error);
  }
}
