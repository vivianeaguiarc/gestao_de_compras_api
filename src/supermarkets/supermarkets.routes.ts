import { Router, type Request } from 'express';

import { authenticate } from '../auth/authenticate';
import type { SessionUser } from '../auth/session';
import { parseOrThrow } from '../shared/validation';
import { supermarketIdParamsSchema } from './supermarket.schemas';
import {
  createSupermarket,
  deactivateSupermarket,
  deleteSupermarket,
  listSupermarkets,
  reactivateSupermarket,
  updateSupermarket,
} from './supermarkets.service';

export const supermarketsRouter = Router();

// Todo usuário ativo consulta e cadastra. A alteração é do autor do cadastro
// ou do Admin, verificada no serviço, que conhece o autor (RN-027).
supermarketsRouter.use(authenticate);

// authenticate garante que req.auth existe.
const currentUser = (req: Request): SessionUser => req.auth!.user;
const supermarketId = (req: Request) =>
  parseOrThrow(supermarketIdParamsSchema, req.params).id;

supermarketsRouter.get('/', async (_req, res) => {
  res.status(200).json({ supermarkets: await listSupermarkets() });
});

supermarketsRouter.post('/', async (req, res) => {
  const supermarket = await createSupermarket(currentUser(req), req.body);
  res.status(201).json({ supermarket });
});

supermarketsRouter.put('/:id', async (req, res) => {
  const supermarket = await updateSupermarket(
    currentUser(req),
    supermarketId(req),
    req.body,
  );
  res.status(200).json({ supermarket });
});

supermarketsRouter.delete('/:id', async (req, res) => {
  await deleteSupermarket(currentUser(req), supermarketId(req));
  res.status(204).end();
});

supermarketsRouter.post('/:id/deactivate', async (req, res) => {
  const supermarket = await deactivateSupermarket(
    currentUser(req),
    supermarketId(req),
  );
  res.status(200).json({ supermarket });
});

supermarketsRouter.post('/:id/reactivate', async (req, res) => {
  const supermarket = await reactivateSupermarket(
    currentUser(req),
    supermarketId(req),
  );
  res.status(200).json({ supermarket });
});
