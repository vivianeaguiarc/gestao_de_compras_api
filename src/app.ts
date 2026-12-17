import express from 'express';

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

// Devem ficar depois de todas as rotas.
app.use(notFoundHandler);
app.use(errorHandler);
