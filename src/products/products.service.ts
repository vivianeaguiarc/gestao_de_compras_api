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
  createdAt: true,
} as const;

// A repetição é recusada pelo índice products_identity_key, que também vale
// para requisições simultâneas e para produtos desativados.
function translateDatabaseError(error: unknown): unknown {
  if ((error as { code?: unknown }).code === 'P2002') {
    return new AppError(
      409,
      'PRODUCT_ALREADY_EXISTS',
      'Já existe um produto com este nome, marca e apresentação. Se estiver desativado, reative-o.',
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
    throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Produto não encontrado.');
  }

  return product;
}

export function listProducts() {
  return prisma.product.findMany({
    select: publicFields,
    orderBy: [{ name: 'asc' }, { brand: 'asc' }, { presentation: 'asc' }],
  });
}

export async function createProduct(admin: SessionUser, input: unknown) {
  const data = parseProduct(input);

  try {
    return await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({ data, select: publicFields });

      await recordAudit(tx, {
        action: 'PRODUCT_CREATED',
        userId: admin.id,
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
  admin: SessionUser,
  id: string,
  input: unknown,
) {
  const data = parseProduct(input);
  const { name, brand, presentation, unitOfMeasure } =
    await findProductOrThrow(id);

  try {
    return await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id },
        data,
        select: publicFields,
      });

      await recordAudit(tx, {
        action: 'PRODUCT_UPDATED',
        userId: admin.id,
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

async function setActive(admin: SessionUser, id: string, isActive: boolean) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.product.update({
      where: { id },
      data: { isActive },
      select: publicFields,
    });

    await recordAudit(tx, {
      action: isActive ? 'PRODUCT_REACTIVATED' : 'PRODUCT_DEACTIVATED',
      userId: admin.id,
      entityType: 'Product',
      entityId: id,
      oldValues: { isActive: !isActive },
      newValues: { isActive },
    });

    return updated;
  });
}

export async function deactivateProduct(admin: SessionUser, id: string) {
  const product = await findProductOrThrow(id);

  if (!product.isActive) {
    throw new AppError(
      409,
      'PRODUCT_ALREADY_INACTIVE',
      'O produto já está desativado.',
    );
  }

  return setActive(admin, id, false);
}

export async function reactivateProduct(admin: SessionUser, id: string) {
  const product = await findProductOrThrow(id);

  if (product.isActive) {
    throw new AppError(
      409,
      'PRODUCT_ALREADY_ACTIVE',
      'O produto já está ativo.',
    );
  }

  return setActive(admin, id, true);
}
