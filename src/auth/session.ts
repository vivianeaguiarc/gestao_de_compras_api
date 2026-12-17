import { createHash, randomBytes } from 'node:crypto';

import { prisma } from '../database/prisma';

// A sessão expira após 7 minutos sem uso ou 8 horas após o login.
export const INACTIVITY_TIMEOUT_MS = 7 * 60 * 1000;
export const ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'USER';
  mustChangePassword: boolean;
}

// O token tem 256 bits aleatórios: um hash rápido basta, porque é impossível
// adivinhá-lo por tentativa, diferente de uma senha.
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// Cria a sessão e devolve o token, que só existe no cookie do navegador.
export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();

  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      lastActivityAt: new Date(now),
      expiresAt: new Date(now + ABSOLUTE_TIMEOUT_MS),
    },
  });

  return token;
}

// Devolve o usuário da sessão, se ela for válida, e registra a atividade.
export async function validateSession(
  token: string,
): Promise<{ sessionId: string; user: SessionUser } | null> {
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  const now = Date.now();

  if (
    !session ||
    session.revokedAt ||
    session.expiresAt.getTime() <= now ||
    session.lastActivityAt.getTime() <= now - INACTIVITY_TIMEOUT_MS ||
    !session.user.isActive
  ) {
    return null;
  }

  await prisma.session.update({
    where: { id: session.id },
    data: { lastActivityAt: new Date(now) },
  });

  const { id, name, email, role, mustChangePassword } = session.user;
  return {
    sessionId: session.id,
    user: { id, name, email, role, mustChangePassword },
  };
}

export async function revokeSession(token: string): Promise<void> {
  await prisma.session.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
