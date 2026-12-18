import { Router, type Request } from 'express';

import { authenticate } from '../auth/authenticate';
import { requireRole } from '../auth/require-role';
import type { SessionUser } from '../auth/session';
import { parseOrThrow } from '../shared/validation';
import { productIdParamsSchema } from './product.schemas';
import {
  createProduct,
  deactivateProduct,
  listProducts,
  reactivateProduct,
  updateProduct,
} from './products.service';

export const productsRouter = Router();

// Todo usuário ativo consulta o catálogo; só o Admin o altera (RN-010).
productsRouter.use(authenticate);
const adminOnly = requireRole('ADMIN');

// authenticate garante que req.auth existe.
const currentUser = (req: Request): SessionUser => req.auth!.user;
const productId = (req: Request) =>
  parseOrThrow(productIdParamsSchema, req.params).id;

productsRouter.get('/', async (_req, res) => {
  res.status(200).json({ products: await listProducts() });
});

productsRouter.post('/', adminOnly, async (req, res) => {
  const product = await createProduct(currentUser(req), req.body);
  res.status(201).json({ product });
});

productsRouter.put('/:id', adminOnly, async (req, res) => {
  const product = await updateProduct(
    currentUser(req),
    productId(req),
    req.body,
  );
  res.status(200).json({ product });
});

productsRouter.post('/:id/deactivate', adminOnly, async (req, res) => {
  const product = await deactivateProduct(currentUser(req), productId(req));
  res.status(200).json({ product });
});

productsRouter.post('/:id/reactivate', adminOnly, async (req, res) => {
  const product = await reactivateProduct(currentUser(req), productId(req));
  res.status(200).json({ product });
});
