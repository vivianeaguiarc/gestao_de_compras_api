import { recordAudit } from '../audit/audit.service';
import { requireOwnerOrAdmin } from '../auth/require-owner';
import type { SessionUser } from '../auth/session';
import { prisma } from '../database/prisma';
import { AppError } from '../shared/errors/app-error';
import { parseOrThrow } from '../shared/validation';
import { supermarketInputSchema } from './supermarket.schemas';

const publicFields = {
  id: true,
  name: true,
  cnpj: true,
  isActive: true,
  createdById: true,
  createdAt: true,
} as const;

const supermarketNotFound = () =>
  new AppError(404, 'SUPERMARKET_NOT_FOUND', 'Supermercado não encontrado.');

// A repetição é recusada por dois índices únicos: o do CNPJ e, para quem não
// tem CNPJ, o do nome. Por isso o CNPJ enviado diz qual deles recusou.
function alreadyExists(cnpj: string | null) {
  const field = cnpj ? 'cnpj' : 'name';
  const message = cnpj
    ? 'Já existe um supermercado com este CNPJ. Se estiver desativado, pode ser reativado.'
    : 'Já existe um supermercado sem CNPJ com este nome. Se estiver desativado, pode ser reativado.';

  return new AppError(409, 'SUPERMARKET_ALREADY_EXISTS', message, [
    { field, message },
  ]);
}

function translateDatabaseError(
  error: unknown,
  cnpj: string | null = null,
): unknown {
  const { code } = error as { code?: unknown };

  // Outra requisição excluiu o supermercado depois da consulta.
  if (code === 'P2025') {
    return supermarketNotFound();
  }

  // Há compras com este registro: a chave estrangeira recusou a exclusão.
  if (code === 'P2003') {
    return new AppError(
      409,
      'SUPERMARKET_IN_USE',
      'Este supermercado já tem compras registradas e não pode ser excluído. Você pode desativá-lo.',
    );
  }

  return code === 'P2002' ? alreadyExists(cnpj) : error;
}

function parseSupermarket(input: unknown) {
  const { name, cnpj } = parseOrThrow(supermarketInputSchema, input);
  return { name, cnpj: cnpj || null };
}

async function findChangeableSupermarket(user: SessionUser, id: string) {
  const supermarket = await prisma.supermarket.findUnique({
    where: { id },
    select: publicFields,
  });

  if (!supermarket) {
    throw supermarketNotFound();
  }

  await requireOwnerOrAdmin(
    user,
    {
      entityType: 'Supermarket',
      entityId: id,
      createdById: supermarket.createdById,
    },
    'Você só pode alterar os supermercados que cadastrou.',
  );

  return supermarket;
}

export function listSupermarkets() {
  return prisma.supermarket.findMany({
    select: publicFields,
    orderBy: [{ name: 'asc' }, { cnpj: 'asc' }],
  });
}

export async function createSupermarket(user: SessionUser, input: unknown) {
  const data = parseSupermarket(input);

  try {
    return await prisma.$transaction(async (tx) => {
      const supermarket = await tx.supermarket.create({
        data: { ...data, createdById: user.id },
        select: publicFields,
      });

      await recordAudit(tx, {
        action: 'SUPERMARKET_CREATED',
        userId: user.id,
        entityType: 'Supermarket',
        entityId: supermarket.id,
        newValues: supermarket,
      });

      return supermarket;
    });
  } catch (error) {
    throw translateDatabaseError(error, data.cnpj);
  }
}

export async function updateSupermarket(
  user: SessionUser,
  id: string,
  input: unknown,
) {
  const { name, cnpj } = await findChangeableSupermarket(user, id);
  const data = parseSupermarket(input);

  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.supermarket.update({
        where: { id },
        data,
        select: publicFields,
      });

      await recordAudit(tx, {
        action: 'SUPERMARKET_UPDATED',
        userId: user.id,
        entityType: 'Supermarket',
        entityId: id,
        oldValues: { name, cnpj },
        newValues: data,
      });

      return updated;
    });
  } catch (error) {
    throw translateDatabaseError(error, data.cnpj);
  }
}

// Exclui de vez um supermercado cadastrado por engano. Os dados ficam na
// auditoria. Supermercado já usado em compras não pode ser excluído (RN-027):
// a chave estrangeira da compra recusa a exclusão.
export async function deleteSupermarket(user: SessionUser, id: string) {
  const supermarket = await findChangeableSupermarket(user, id);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.supermarket.delete({ where: { id } });

      await recordAudit(tx, {
        action: 'SUPERMARKET_DELETED',
        userId: user.id,
        entityType: 'Supermarket',
        entityId: id,
        oldValues: supermarket,
      });
    });
  } catch (error) {
    throw translateDatabaseError(error);
  }
}

async function setActive(user: SessionUser, id: string, isActive: boolean) {
  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.supermarket.update({
        where: { id },
        data: { isActive },
        select: publicFields,
      });

      await recordAudit(tx, {
        action: isActive
          ? 'SUPERMARKET_REACTIVATED'
          : 'SUPERMARKET_DEACTIVATED',
        userId: user.id,
        entityType: 'Supermarket',
        entityId: id,
        oldValues: { isActive: !isActive },
        newValues: { isActive },
      });

      return updated;
    });
  } catch (error) {
    throw translateDatabaseError(error);
  }
}

export async function deactivateSupermarket(user: SessionUser, id: string) {
  const supermarket = await findChangeableSupermarket(user, id);

  if (!supermarket.isActive) {
    throw new AppError(
      409,
      'SUPERMARKET_ALREADY_INACTIVE',
      'O supermercado já está desativado.',
    );
  }

  return setActive(user, id, false);
}

export async function reactivateSupermarket(user: SessionUser, id: string) {
  const supermarket = await findChangeableSupermarket(user, id);

  if (supermarket.isActive) {
    throw new AppError(
      409,
      'SUPERMARKET_ALREADY_ACTIVE',
      'O supermercado já está ativo.',
    );
  }

  return setActive(user, id, true);
}
