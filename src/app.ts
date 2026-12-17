import express from 'express';

import { authRouter } from './auth/auth.routes';
import { docsRouter } from './docs/docs.routes';
import {
  errorHandler,
  notFoundHandler,
} from './shared/middlewares/error-handler';
import { requestLogger } from './shared/middlewares/request-logger';

export const app = express();

// Não revela que a API usa Express.
app.disable('x-powered-by');
app.use(requestLogger);
app.use(express.json());

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/auth', authRouter);
app.use('/docs', docsRouter);

// Devem ficar depois de todas as rotas.
app.use(notFoundHandler);
app.use(errorHandler);
