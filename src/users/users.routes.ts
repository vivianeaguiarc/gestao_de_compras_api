import { Router, type Request } from 'express';

import { authenticate } from '../auth/authenticate';
import { requireRole } from '../auth/require-role';
import type { SessionUser } from '../auth/session';
import { parseOrThrow } from '../shared/validation';
import { userIdParamsSchema } from './user.schemas';
import {
  createUser,
  deactivateUser,
  listUsers,
  reactivateUser,
  resetPassword,
} from './users.service';

export const usersRouter = Router();

// Todas as rotas de usuários são exclusivas do Admin (RN-021).
usersRouter.use(authenticate, requireRole('ADMIN'));

// authenticate garante que req.auth existe.
const currentUser = (req: Request): SessionUser => req.auth!.user;
const userId = (req: Request) =>
  parseOrThrow(userIdParamsSchema, req.params).id;

usersRouter.get('/', async (_req, res) => {
  res.status(200).json({ users: await listUsers() });
});

usersRouter.post('/', async (req, res) => {
  const user = await createUser(currentUser(req), req.body);
  res.status(201).json({ user });
});

usersRouter.post('/:id/deactivate', async (req, res) => {
  const user = await deactivateUser(currentUser(req), userId(req));
  res.status(200).json({ user });
});

usersRouter.post('/:id/password', async (req, res) => {
  const user = await resetPassword(currentUser(req), userId(req), req.body);
  res.status(200).json({ user });
});

usersRouter.post('/:id/reactivate', async (req, res) => {
  const user = await reactivateUser(currentUser(req), userId(req));
  res.status(200).json({ user });
});
