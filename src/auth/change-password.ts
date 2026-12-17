import { recordAudit } from '../audit/audit.service';
import { prisma } from '../database/prisma';
import { AppError } from '../shared/errors/app-error';
import { parseOrThrow } from '../shared/validation';
import { changePasswordSchema } from './auth.schemas';
import { hashPassword, verifyPassword } from './password';

// Troca a senha do próprio usuário e encerra as outras sessões dele.
export async function changePassword(
  auth: { sessionId: string; user: { id: string } },
  input: unknown,
): Promise<void> {
  const { currentPassword, newPassword } = parseOrThrow(
    changePasswordSchema,
    input,
  );
  const { passwordHash } = await prisma.user.findUniqueOrThrow({
    where: { id: auth.user.id },
    select: { passwordHash: true },
  });

  if (!(await verifyPassword(currentPassword, passwordHash))) {
    // 400, e não 401: a sessão continua válida; só a senha atual está errada.
    throw new AppError(
      400,
      'INVALID_CURRENT_PASSWORD',
      'A senha atual está incorreta.',
    );
  }

  const newHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: auth.user.id },
      data: { passwordHash: newHash, mustChangePassword: false },
    });

    // Quem estiver usando a conta em outro lugar perde o acesso.
    await tx.session.updateMany({
      where: {
        userId: auth.user.id,
        revokedAt: null,
        id: { not: auth.sessionId },
      },
      data: { revokedAt: new Date() },
    });

    await recordAudit(tx, {
      action: 'PASSWORD_CHANGED',
      userId: auth.user.id,
      entityType: 'User',
      entityId: auth.user.id,
    });
  });
}
