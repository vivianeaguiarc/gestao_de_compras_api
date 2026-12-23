import express from 'express';

import { authRouter } from './auth/auth.routes';
import { docsRouter } from './docs/docs.routes';
import { productsRouter } from './products/products.routes';
import { purchasesRouter } from './purchases/purchases.routes';
import {
  errorHandler,
  notFoundHandler,
} from './shared/middlewares/error-handler';
import { cors } from './shared/middlewares/cors';
import { requestLogger } from './shared/middlewares/request-logger';
import { verifyOrigin } from './shared/middlewares/verify-origin';
import { supermarketsRouter } from './supermarkets/supermarkets.routes';
import { usersRouter } from './users/users.routes';

export const app = express();

// Não revela que a API usa Express.
app.disable('x-powered-by');
app.use(requestLogger);
app.use(cors);
app.use(verifyOrigin);
app.use(express.json());

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/auth', authRouter);
app.use('/users', usersRouter);
app.use('/products', productsRouter);
app.use('/supermarkets', supermarketsRouter);
app.use('/purchases', purchasesRouter);
app.use('/docs', docsRouter);

// Devem ficar depois de todas as rotas.
app.use(notFoundHandler);
app.use(errorHandler);
