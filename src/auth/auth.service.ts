import { prisma } from '../database/prisma';
import { AppError } from '../shared/errors/app-error';
import { hashPassword, verifyPassword } from './password';
import { createSession, type SessionUser } from './session';

const invalidCredentials = () =>
  new AppError(401, 'INVALID_CREDENTIALS', 'E-mail ou senha inválidos.');

// Hash usado quando o e-mail não existe, para a resposta levar o mesmo tempo.
let dummyHash: Promise<string> | undefined;

export interface LoginResult {
  token: string;
  user: SessionUser;
}

export async function login(
  email: string,
  password: string,
): Promise<LoginResult> {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    dummyHash ??= hashPassword('senha-inexistente');
    await verifyPassword(password, await dummyHash);
    throw invalidCredentials();
  }

  const passwordMatches = await verifyPassword(password, user.passwordHash);

  if (!passwordMatches || !user.isActive) {
    throw invalidCredentials();
  }

  const token = await createSession(user.id);
  const { id, name, role, mustChangePassword } = user;

  return {
    token,
    user: { id, name, email: user.email, role, mustChangePassword },
  };
}
