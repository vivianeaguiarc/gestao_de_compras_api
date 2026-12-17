import { Router } from 'express';

import { AppError } from '../shared/errors/app-error';
import { validateBody } from '../shared/middlewares/validate-body';
import { loginSchema } from './auth.schemas';
import { login } from './auth.service';
import { changePasswordRateLimit, loginRateLimit } from './login-rate-limit';
import { authenticateAllowingPasswordChange } from './authenticate';
import { changePassword } from './change-password';
import { revokeSession } from './session';
import {
  clearSessionCookie,
  readSessionCookie,
  setSessionCookie,
} from './session-cookie';

export const authRouter = Router();

authRouter.post(
  '/login',
  loginRateLimit,
  validateBody(loginSchema),
  async (req, res) => {
    const { email, password } = req.body as { email: string; password: string };

    try {
      const { token, user } = await login(email, password);
      setSessionCookie(res, token);
      res.status(200).json({ user });
    } catch (error) {
      if (error instanceof AppError && error.code === 'INVALID_CREDENTIALS') {
        // Sem e-mail nem senha no log.
        req.log.warn('Tentativa de login recusada.');
      }
      throw error;
    }
  },
);

// Funciona mesmo com a sessão já expirada: o objetivo é encerrá-la.
authRouter.post('/logout', async (req, res) => {
  const token = readSessionCookie(req);

  if (token) {
    await revokeSession(token);
  }

  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.post(
  '/change-password',
  changePasswordRateLimit,
  authenticateAllowingPasswordChange,
  async (req, res) => {
    // authenticate garante que req.auth existe.
    await changePassword(req.auth!, req.body);
    res.status(204).end();
  },
);

authRouter.get('/me', authenticateAllowingPasswordChange, (req, res) => {
  res.status(200).json({ user: req.auth?.user });
});
