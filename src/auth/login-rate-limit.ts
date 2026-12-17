import { rateLimit } from 'express-rate-limit';

import { AppError } from '../shared/errors/app-error';

// No máximo 10 tentativas erradas a cada 15 minutos por IP. Tentativas certas
// não contam. A contagem fica na memória e zera quando a API reinicia.
function createAttemptLimit(message: string) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'TOO_MANY_REQUESTS', message));
    },
  });
}

export const loginRateLimit = createAttemptLimit(
  'Muitas tentativas de login. Tente novamente mais tarde.',
);

// Contagem separada da do login.
export const changePasswordRateLimit = createAttemptLimit(
  'Muitas tentativas de troca de senha. Tente novamente mais tarde.',
);
