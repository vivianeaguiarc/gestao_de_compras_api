import { recordAudit } from '../audit/audit.service';
import type { SessionUser } from '../auth/session';
import { prisma } from '../database/prisma';
import { AppError } from '../shared/errors/app-error';
import { parseOrThrow } from '../shared/validation';
import { productInputSchema } from './product.schemas';

const publicFields = {
  id: true,
  name: true,
  brand: true,
  presentation: true,
  unitOfMeasure: true,
  isActive: true,
  createdById: true,
  createdAt: true,
} as const;

const productNotFound = () =>
  new AppError(404, 'PRODUCT_NOT_FOUND', 'Produto não encontrado.');

// A repetição é recusada pelo índice products_identity_key, que também vale
// para requisições simultâneas e para produtos desativados.
function translateDatabaseError(error: unknown): unknown {
  const { code } = error as { code?: unknown };

  // Outra requisição excluiu o produto depois da consulta.
  if (code === 'P2025') {
    return productNotFound();
  }

  if (code === 'P2002') {
    return new AppError(
      409,
      'PRODUCT_ALREADY_EXISTS',
      'Já existe um produto com este nome, marca e apresentação. Se estiver desativado, pode ser reativado.',
    );
  }

  return error;
}

function parseProduct(input: unknown) {
  const data = parseOrThrow(productInputSchema, input);
  return { ...data, brand: data.brand || null };
}

async function findProductOrThrow(id: string) {
  const product = await prisma.product.findUnique({
    where: { id },
    select: publicFields,
  });

  if (!product) {
    throw productNotFound();
  }

  return product;
}

// O usuário comum só altera os produtos que cadastrou; o Admin, todos
// (RN-010). A recusa é auditada, como em requireRole.
async function findChangeableProduct(user: SessionUser, id: string) {
  const product = await findProductOrThrow(id);

  if (user.role !== 'ADMIN' && product.createdById !== user.id) {
    await recordAudit(prisma, {
      action: 'ACCESS_DENIED',
      userId: user.id,
      entityType: 'Product',
      entityId: id,
    });

    throw new AppError(
      403,
      'FORBIDDEN',
      'Você só pode alterar os produtos que cadastrou.',
    );
  }

  return product;
}

export function listProducts() {
  return prisma.product.findMany({
    select: publicFields,
    orderBy: [{ name: 'asc' }, { brand: 'asc' }, { presentation: 'asc' }],
  });
}

export async function createProduct(user: SessionUser, input: unknown) {
  const data = parseProduct(input);

  try {
    return await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: { ...data, createdById: user.id },
        select: publicFields,
      });

      await recordAudit(tx, {
        action: 'PRODUCT_CREATED',
        userId: user.id,
        entityType: 'Product',
        entityId: product.id,
        newValues: product,
      });

      return product;
    });
  } catch (error) {
    throw translateDatabaseError(error);
  }
}

export async function updateProduct(
  user: SessionUser,
  id: string,
  input: unknown,
) {
  const { name, brand, presentation, unitOfMeasure } =
    await findChangeableProduct(user, id);
  const data = parseProduct(input);

  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id },
        data,
        select: publicFields,
      });

      await recordAudit(tx, {
        action: 'PRODUCT_UPDATED',
        userId: user.id,
        entityType: 'Product',
        entityId: id,
        oldValues: { name, brand, presentation, unitOfMeasure },
        newValues: data,
      });

      return updated;
    });
  } catch (error) {
    throw translateDatabaseError(error);
  }
}

// Exclui de vez um produto cadastrado por engano. Os dados ficam na auditoria.
// Produto já usado em compras não pode ser excluído (RN-010): a chave
// estrangeira dos itens de compra, na Fase 6, deve recusar a exclusão.
export async function deleteProduct(user: SessionUser, id: string) {
  const product = await findChangeableProduct(user, id);

  try {
    await prisma.$transaction(async (tx) => {
      await tx.product.delete({ where: { id } });

      await recordAudit(tx, {
        action: 'PRODUCT_DELETED',
        userId: user.id,
        entityType: 'Product',
        entityId: id,
        oldValues: product,
      });
    });
  } catch (error) {
    throw translateDatabaseError(error);
  }
}

async function setActive(user: SessionUser, id: string, isActive: boolean) {
  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id },
        data: { isActive },
        select: publicFields,
      });

      await recordAudit(tx, {
        action: isActive ? 'PRODUCT_REACTIVATED' : 'PRODUCT_DEACTIVATED',
        userId: user.id,
        entityType: 'Product',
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

export async function deactivateProduct(user: SessionUser, id: string) {
  const product = await findChangeableProduct(user, id);

  if (!product.isActive) {
    throw new AppError(
      409,
      'PRODUCT_ALREADY_INACTIVE',
      'O produto já está desativado.',
    );
  }

  return setActive(user, id, false);
}

export async function reactivateProduct(user: SessionUser, id: string) {
  const product = await findChangeableProduct(user, id);

  if (product.isActive) {
    throw new AppError(
      409,
      'PRODUCT_ALREADY_ACTIVE',
      'O produto já está ativo.',
    );
  }

  return setActive(user, id, true);
}
