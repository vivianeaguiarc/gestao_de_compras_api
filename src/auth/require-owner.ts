import { recordAudit } from '../audit/audit.service';
import { prisma } from '../database/prisma';
import { AppError } from '../shared/errors/app-error';
import type { SessionUser } from './session';

interface OwnedRecord {
  entityType: string;
  entityId: string;
  createdById: string;
}

// O usuário comum só altera os registros que cadastrou; o Admin, todos. É
// chamada no serviço, e não como middleware, porque depende do autor do
// registro. A recusa é auditada, como em requireRole.
export async function requireOwnerOrAdmin(
  user: SessionUser,
  { entityType, entityId, createdById }: OwnedRecord,
  message: string,
): Promise<void> {
  if (user.role === 'ADMIN' || createdById === user.id) {
    return;
  }

  await recordAudit(prisma, {
    action: 'ACCESS_DENIED',
    userId: user.id,
    entityType,
    entityId,
  });

  throw new AppError(403, 'FORBIDDEN', message);
}
