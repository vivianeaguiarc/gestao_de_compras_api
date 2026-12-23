import { Router, type Request } from 'express';

import { authenticate } from '../auth/authenticate';
import type { SessionUser } from '../auth/session';
import { parseOrThrow } from '../shared/validation';
import { purchaseIdParamsSchema } from './purchase.schemas';
import {
  cancelPurchase,
  createPurchase,
  deletePurchase,
  getPurchase,
  listPurchases,
  reactivatePurchase,
  updatePurchase,
} from './purchases.service';

export const purchasesRouter = Router();

// Todo usuário ativo registra compras e consulta as de todos. Alterar é só de
// quem registrou ou do Admin, verificado no serviço (RN-013).
purchasesRouter.use(authenticate);

// authenticate garante que req.auth existe.
const currentUser = (req: Request): SessionUser => req.auth!.user;
const purchaseId = (req: Request) =>
  parseOrThrow(purchaseIdParamsSchema, req.params).id;

purchasesRouter.get('/', async (req, res) => {
  res.status(200).json(await listPurchases(req.query));
});

purchasesRouter.post('/', async (req, res) => {
  const purchase = await createPurchase(currentUser(req), req.body);
  res.status(201).json({ purchase });
});

purchasesRouter.get('/:id', async (req, res) => {
  res.status(200).json({ purchase: await getPurchase(purchaseId(req)) });
});

purchasesRouter.put('/:id', async (req, res) => {
  const purchase = await updatePurchase(
    currentUser(req),
    purchaseId(req),
    req.body,
  );
  res.status(200).json({ purchase });
});

purchasesRouter.delete('/:id', async (req, res) => {
  await deletePurchase(currentUser(req), purchaseId(req));
  res.status(204).end();
});

purchasesRouter.post('/:id/cancel', async (req, res) => {
  const purchase = await cancelPurchase(currentUser(req), purchaseId(req));
  res.status(200).json({ purchase });
});

purchasesRouter.post('/:id/reactivate', async (req, res) => {
  const purchase = await reactivatePurchase(currentUser(req), purchaseId(req));
  res.status(200).json({ purchase });
});
