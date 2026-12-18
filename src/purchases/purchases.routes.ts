import { Router } from 'express';

import { authenticate } from '../auth/authenticate';
import { parseOrThrow } from '../shared/validation';
import { purchaseIdParamsSchema } from './purchase.schemas';
import {
  createPurchase,
  getPurchase,
  listPurchases,
} from './purchases.service';

export const purchasesRouter = Router();

// Todo usuário ativo registra compras e consulta as de todos (RN-013).
purchasesRouter.use(authenticate);

purchasesRouter.get('/', async (req, res) => {
  res.status(200).json(await listPurchases(req.query));
});

purchasesRouter.post('/', async (req, res) => {
  // authenticate garante que req.auth existe.
  const purchase = await createPurchase(req.auth!.user, req.body);
  res.status(201).json({ purchase });
});

purchasesRouter.get('/:id', async (req, res) => {
  const { id } = parseOrThrow(purchaseIdParamsSchema, req.params);
  res.status(200).json({ purchase: await getPurchase(id) });
});
