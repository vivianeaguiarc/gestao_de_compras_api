import { randomUUID } from 'node:crypto';

import { pinoHttp } from 'pino-http';

import { logger } from '../logger';

// Registra uma linha por requisição, sem o corpo, que pode conter senhas.
export const requestLogger = pinoHttp({
  logger,
  // Gera sempre um ID novo e o devolve, para localizar a requisição no log.
  genReqId: (_req, res) => {
    const id = randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  customLogLevel: (_req, res, error) => {
    if (error || res.statusCode >= 500) {
      return 'error';
    }

    return res.statusCode >= 400 ? 'warn' : 'info';
  },
  // Resumo legível, por exemplo: GET /health 200 3ms
  customSuccessMessage: (req, res, responseTime) =>
    `${req.method} ${req.url} ${res.statusCode} ${responseTime}ms`,
  customErrorMessage: (req, res) =>
    `${req.method} ${req.url} ${res.statusCode}`,
});
