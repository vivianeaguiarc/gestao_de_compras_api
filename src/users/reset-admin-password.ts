import { recordAudit } from '../audit/audit.service';
import { hashPassword } from '../auth/password';
import type { PrismaClient } from '../generated/prisma/client';
import { AppError } from '../shared/errors/app-error';
import { parseOrThrow } from '../shared/validation';
import { resetPasswordSchema } from './user.schemas';

// Define uma senha nova para o Admin que esqueceu a dele. Só roda no servidor,
// pelo terminal: quem executa já tem acesso ao banco, e por isso a troca no
// próximo acesso não é exigida. As sessões abertas são revogadas.
export async function resetAdminPassword(
  db: PrismaClient,
  input: unknown,
): Promise<{ email: string }> {
  const { password } = parseOrThrow(resetPasswordSchema, input);

  const admin = await db.user.findFirst({ where: { role: 'ADMIN' } });
  if (!admin) {
    throw new AppError(
      404,
      'ADMIN_NOT_FOUND',
      'Não existe Admin. Crie um com npm run admin:create.',
    );
  }

  const passwordHash = await hashPassword(password);

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: admin.id },
      data: { passwordHash, mustChangePassword: false },
    });

    await tx.session.updateMany({
      where: { userId: admin.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    // Ação do sistema, sem usuário autenticado.
    await recordAudit(tx, {
      action: 'PASSWORD_RESET',
      entityType: 'User',
      entityId: admin.id,
    });
  });

  return { email: admin.email };
}
