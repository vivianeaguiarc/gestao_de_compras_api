import type { RequestHandler } from 'express';

import { recordAudit } from '../audit/audit.service';
import { prisma } from '../database/prisma';
import { AppError } from '../shared/errors/app-error';
import type { SessionUser } from './session';

// Exige um papel. Usar depois de authenticate. A recusa é auditada (RN-004).
export function requireRole(role: SessionUser['role']): RequestHandler {
  return async (req, _res, next) => {
    const user = req.auth?.user;

    if (!user) {
      throw new AppError(
        401,
        'UNAUTHENTICATED',
        'Sessão inválida ou expirada.',
      );
    }

    if (user.role !== role) {
      await recordAudit(prisma, {
        action: 'ACCESS_DENIED',
        userId: user.id,
        // Sem a query string, que pode conter dados.
        newValues: { method: req.method, path: req.originalUrl.split('?')[0] },
      });

      throw new AppError(
        403,
        'FORBIDDEN',
        'Você não tem permissão para esta ação.',
      );
    }

    next();
  };
}
