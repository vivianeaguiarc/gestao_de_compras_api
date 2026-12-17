import { recordAudit } from '../src/audit/audit.service';
import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

const ana = {
  name: 'Ana',
  email: 'ana@example.com',
  passwordHash: 'hash-secreto',
};

describe('auditoria', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('grava a ação, o autor e a entidade, ocultando campos sensíveis', async () => {
    const user = await prisma.user.create({ data: ana });

    await recordAudit(prisma, {
      action: 'USER_CREATED',
      userId: user.id,
      entityType: 'User',
      entityId: user.id,
      newValues: { ...user, profile: { password: 'outro-segredo' } },
    });

    const log = await prisma.auditLog.findFirstOrThrow();
    const saved = JSON.stringify(log.newValues);

    expect(log).toMatchObject({
      action: 'USER_CREATED',
      userId: user.id,
      entityType: 'User',
      entityId: user.id,
      oldValues: null,
    });
    expect(log.newValues).toMatchObject({
      email: 'ana@example.com',
      passwordHash: '[Redacted]',
      createdAt: user.createdAt.toISOString(),
    });
    expect(saved).not.toContain('hash-secreto');
    expect(saved).not.toContain('outro-segredo');
  });

  it('grava ações sem usuário autenticado', async () => {
    await recordAudit(prisma, { action: 'ACCESS_DENIED' });

    const log = await prisma.auditLog.findFirstOrThrow();

    expect(log).toMatchObject({ action: 'ACCESS_DENIED', userId: null });
  });

  it('recusa alterar ou apagar um registro', async () => {
    await recordAudit(prisma, { action: 'ACCESS_DENIED' });

    await expect(
      prisma.auditLog.updateMany({ data: { action: 'USER_CREATED' } }),
    ).rejects.toThrow('audit_logs é permanente: UPDATE não é permitido');
    await expect(prisma.auditLog.deleteMany()).rejects.toThrow(
      'audit_logs é permanente: DELETE não é permitido',
    );
    expect(await prisma.auditLog.count()).toBe(1);
  });

  it('impede apagar um usuário que tem histórico', async () => {
    const user = await prisma.user.create({ data: ana });
    await recordAudit(prisma, { action: 'USER_CREATED', userId: user.id });

    // P2003: violação de chave estrangeira.
    await expect(
      prisma.user.delete({ where: { id: user.id } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    expect(await prisma.user.count()).toBe(1);
  });

  it('desfaz a operação e a auditoria juntas quando a transação falha', async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        const user = await tx.user.create({ data: ana });
        await recordAudit(tx, {
          action: 'USER_CREATED',
          entityType: 'User',
          entityId: user.id,
        });
        throw new Error('falha depois de gravar');
      }),
    ).rejects.toThrow('falha depois de gravar');

    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.auditLog.count()).toBe(0);
  });
});
