import { Router, type Request } from 'express';

import { authenticate } from '../auth/authenticate';
import type { SessionUser } from '../auth/session';
import { parseOrThrow } from '../shared/validation';
import { productIdParamsSchema } from './product.schemas';
import {
  createProduct,
  deactivateProduct,
  deleteProduct,
  listProducts,
  reactivateProduct,
  updateProduct,
} from './products.service';

export const productsRouter = Router();

// Todo usuário ativo consulta e cadastra. A alteração é do autor do cadastro
// ou do Admin, verificada no serviço, que conhece o autor (RN-010).
productsRouter.use(authenticate);

// authenticate garante que req.auth existe.
const currentUser = (req: Request): SessionUser => req.auth!.user;
const productId = (req: Request) =>
  parseOrThrow(productIdParamsSchema, req.params).id;

productsRouter.get('/', async (_req, res) => {
  res.status(200).json({ products: await listProducts() });
});

productsRouter.post('/', async (req, res) => {
  const product = await createProduct(currentUser(req), req.body);
  res.status(201).json({ product });
});

productsRouter.put('/:id', async (req, res) => {
  const product = await updateProduct(
    currentUser(req),
    productId(req),
    req.body,
  );
  res.status(200).json({ product });
});

productsRouter.delete('/:id', async (req, res) => {
  await deleteProduct(currentUser(req), productId(req));
  res.status(204).end();
});

productsRouter.post('/:id/deactivate', async (req, res) => {
  const product = await deactivateProduct(currentUser(req), productId(req));
  res.status(200).json({ product });
});

productsRouter.post('/:id/reactivate', async (req, res) => {
  const product = await reactivateProduct(currentUser(req), productId(req));
  res.status(200).json({ product });
});
