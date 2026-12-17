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

// Exige uma sessão válida. Sem ela, responde 401.
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = readSessionCookie(req);
  const auth = token ? await validateSession(token) : null;

  if (!auth) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Sessão inválida ou expirada.');
  }

  req.auth = auth;
  next();
};
