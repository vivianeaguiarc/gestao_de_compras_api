import type { RequestHandler } from 'express';

import { env } from '../config';
import { AppError } from '../errors/app-error';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Proteção contra CSRF: requisições que alteram dados só são aceitas da
// própria API ou das origens de CORS_ORIGINS. O navegador sempre envia o
// cabeçalho Origin nelas, e uma página não consegue falsificá-lo. Sem Origin,
// a requisição não veio de um navegador, que é quem anexa o cookie sozinho.
export const verifyOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get('origin');

  if (!UNSAFE_METHODS.has(req.method) || origin === undefined) {
    next();
    return;
  }

  const ownOrigin = `${req.protocol}://${req.get('host')}`;

  if (origin !== ownOrigin && !env.CORS_ORIGINS.includes(origin)) {
    throw new AppError(
      403,
      'CSRF_REJECTED',
      'Origem da requisição não permitida.',
    );
  }

  next();
};
