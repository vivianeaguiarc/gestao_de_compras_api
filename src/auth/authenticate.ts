import type { RequestHandler } from 'express';

import { AppError } from '../shared/errors/app-error';
import { readSessionCookie } from './session-cookie';
import { validateSession, type SessionUser } from './session';

declare module 'express-serve-static-core' {
  interface Request {
    // Preenchido pelo middleware authenticate.
    auth?: { sessionId: string; user: SessionUser };
  }
}

function createAuthenticate(
  allowPendingPasswordChange: boolean,
): RequestHandler {
  return async (req, _res, next) => {
    const token = readSessionCookie(req);
    const auth = token ? await validateSession(token) : null;

    if (!auth) {
      throw new AppError(
        401,
        'UNAUTHENTICATED',
        'Sessão inválida ou expirada.',
      );
    }

    if (auth.user.mustChangePassword && !allowPendingPasswordChange) {
      throw new AppError(
        403,
        'PASSWORD_CHANGE_REQUIRED',
        'Troque a sua senha antes de continuar.',
      );
    }

    req.auth = auth;
    next();
  };
}

// Exige uma sessão válida (401) e a senha já trocada, quando obrigatório (403).
export const authenticate = createAuthenticate(false);

// Aceita também quem ainda precisa trocar a senha. Só para /auth/me e
// /auth/change-password, que o usuário usa justamente para resolver isso.
export const authenticateAllowingPasswordChange = createAuthenticate(true);
