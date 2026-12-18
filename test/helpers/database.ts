import { prisma } from '../../src/database/prisma';

// Esvazia as tabelas entre os testes. TRUNCATE não aciona o trigger que
// protege a auditoria, por isso só pode existir aqui, nunca na aplicação.
export async function resetDatabase(): Promise<void> {
  const databaseName = new URL(process.env.DATABASE_URL ?? '').pathname;

  if (!databaseName.endsWith('_test')) {
    throw new Error('resetDatabase só pode ser usado no banco de testes.');
  }

  await prisma.$executeRaw`TRUNCATE TABLE "sessions", "audit_logs", "users", "products", "supermarkets", "purchases", "purchase_items", "purchase_payments"`;
}
