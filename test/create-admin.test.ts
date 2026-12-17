import { verifyPassword } from '../src/auth/password';
import { prisma } from '../src/database/prisma';
import { AppError } from '../src/shared/errors/app-error';
import { createAdmin } from '../src/users/create-admin';
import { resetDatabase } from './helpers/database';

const input = {
  name: ' Ana ',
  email: ' Ana@Example.com ',
  password: 'senha-forte-123',
};

describe('createAdmin', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('cria o Admin com a senha em hash e o e-mail normalizado', async () => {
    const admin = await createAdmin(prisma, input);

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: admin.id },
    });

    expect(user).toMatchObject({
      name: 'Ana',
      email: 'ana@example.com',
      role: 'ADMIN',
      isActive: true,
    });
    expect(user.passwordHash).not.toContain('senha-forte-123');
    await expect(
      verifyPassword('senha-forte-123', user.passwordHash),
    ).resolves.toBe(true);
  });

  it('grava a auditoria sem o hash da senha', async () => {
    const admin = await createAdmin(prisma, input);

    const log = await prisma.auditLog.findFirstOrThrow();

    expect(log).toMatchObject({
      action: 'USER_CREATED',
      userId: null,
      entityType: 'User',
      entityId: admin.id,
    });
    expect(JSON.stringify(log.newValues)).not.toContain('argon2');
  });

  it('recusa um segundo Admin', async () => {
    await createAdmin(prisma, input);

    await expect(
      createAdmin(prisma, { ...input, email: 'bia@example.com' }),
    ).rejects.toMatchObject({ code: 'ADMIN_ALREADY_EXISTS', statusCode: 409 });
  });

  it('recusa um e-mail que já está em uso', async () => {
    await prisma.user.create({
      data: { name: 'Bia', email: 'ana@example.com', passwordHash: 'x' },
    });

    await expect(createAdmin(prisma, input)).rejects.toMatchObject({
      code: 'EMAIL_ALREADY_IN_USE',
    });
  });

  it('recusa senha com menos de 12 caracteres', async () => {
    const error = await createAdmin(prisma, {
      ...input,
      password: 'curta-123',
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).details?.map((d) => d.field)).toEqual([
      'password',
    ]);
    expect(await prisma.user.count()).toBe(0);
  });
});
