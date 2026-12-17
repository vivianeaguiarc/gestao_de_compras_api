import { verifyPassword } from '../src/auth/password';
import { prisma } from '../src/database/prisma';
import { createAdmin } from '../src/users/create-admin';
import { resetAdminPassword } from '../src/users/reset-admin-password';
import { resetDatabase } from './helpers/database';

const newPassword = 'nova-senha-forte-456';

async function createAdminWithSession() {
  const admin = await createAdmin(prisma, {
    name: 'Ana',
    email: 'ana@example.com',
    password: 'senha-forte-123',
  });
  await prisma.user.update({
    where: { id: admin.id },
    data: { mustChangePassword: true },
  });
  await prisma.session.create({
    data: {
      userId: admin.id,
      tokenHash: 'a'.repeat(64),
      lastActivityAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    },
  });
  return admin;
}

describe('resetAdminPassword', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('troca a senha, dispensa a troca obrigatória e revoga as sessões', async () => {
    const admin = await createAdminWithSession();

    const result = await resetAdminPassword(prisma, { password: newPassword });

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: admin.id },
    });
    expect(result).toEqual({ email: 'ana@example.com' });
    expect(user.mustChangePassword).toBe(false);
    await expect(verifyPassword(newPassword, user.passwordHash)).resolves.toBe(
      true,
    );
    expect(await prisma.session.count({ where: { revokedAt: null } })).toBe(0);
  });

  it('grava a auditoria como ação do sistema', async () => {
    const admin = await createAdminWithSession();

    await resetAdminPassword(prisma, { password: newPassword });

    const log = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'PASSWORD_RESET' },
    });
    expect(log).toMatchObject({
      userId: null,
      entityType: 'User',
      entityId: admin.id,
    });
  });

  it('recusa quando não existe Admin', async () => {
    await expect(
      resetAdminPassword(prisma, { password: newPassword }),
    ).rejects.toMatchObject({ code: 'ADMIN_NOT_FOUND', statusCode: 404 });
  });

  it('recusa senha com menos de 12 caracteres sem alterar nada', async () => {
    const admin = await createAdminWithSession();

    await expect(
      resetAdminPassword(prisma, { password: 'curta-123' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: admin.id },
    });
    await expect(
      verifyPassword('senha-forte-123', user.passwordHash),
    ).resolves.toBe(true);
  });
});
