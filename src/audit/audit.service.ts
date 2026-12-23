import type { Prisma, PrismaClient } from '../generated/prisma/client';

// Ações auditadas. Novas ações entram nesta lista.
export const AUDIT_ACTIONS = [
  'USER_CREATED',
  'USER_DEACTIVATED',
  'USER_REACTIVATED',
  'ACCESS_DENIED',
  'PASSWORD_CHANGED',
  'PASSWORD_RESET',
  'PRODUCT_CREATED',
  'PRODUCT_UPDATED',
  'PRODUCT_DEACTIVATED',
  'PRODUCT_REACTIVATED',
  'PRODUCT_DELETED',
  'SUPERMARKET_CREATED',
  'SUPERMARKET_UPDATED',
  'SUPERMARKET_DEACTIVATED',
  'SUPERMARKET_REACTIVATED',
  'SUPERMARKET_DELETED',
  'PURCHASE_CREATED',
  'PURCHASE_UPDATED',
  'PURCHASE_CANCELED',
  'PURCHASE_REACTIVATED',
  'PURCHASE_DELETED',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface AuditEntry {
  action: AuditAction;
  userId?: string | null;
  entityType?: string;
  entityId?: string;
  oldValues?: unknown;
  newValues?: unknown;
}

// Campos que nunca são gravados com o valor real. A chave permanece, para
// mostrar que o campo mudou.
const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'tokenHash',
]);
const REDACTED = '[Redacted]';

function redact(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redact);
  }

  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        SENSITIVE_KEYS.has(key) ? REDACTED : redact(item),
      ]),
    );
  }

  return value;
}

// Converte para JSON puro (datas viram texto) e oculta os campos sensíveis.
function toAuditJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  return redact(JSON.parse(JSON.stringify(value))) as Prisma.InputJsonValue;
}

// Aceita o cliente do Prisma ou uma transação, para gravar a auditoria junto
// com a operação: as duas são salvas, ou nenhuma é.
export async function recordAudit(
  db: PrismaClient | Prisma.TransactionClient,
  entry: AuditEntry,
): Promise<void> {
  await db.auditLog.create({
    data: {
      action: entry.action,
      userId: entry.userId ?? null,
      entityType: entry.entityType,
      entityId: entry.entityId,
      oldValues: toAuditJson(entry.oldValues),
      newValues: toAuditJson(entry.newValues),
    },
  });
}
