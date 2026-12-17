import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

const ana = {
  name: 'Ana',
  email: 'ana@example.com',
  passwordHash: 'hash-de-teste',
};

describe('tabela users', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('cria um usuário comum e ativo por padrão', async () => {
    const user = await prisma.user.create({ data: ana });

    expect(user).toMatchObject({ ...ana, role: 'USER', isActive: true });
  });

  it('recusa e-mail repetido', async () => {
    await prisma.user.create({ data: ana });

    await expect(prisma.user.create({ data: ana })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('recusa e-mail com letras maiúsculas', async () => {
    await expect(
      prisma.user.create({ data: { ...ana, email: 'Ana@example.com' } }),
    ).rejects.toThrow('users_email_lowercase_check');
  });

  it('recusa um segundo administrador', async () => {
    await prisma.user.create({ data: { ...ana, role: 'ADMIN' } });

    await expect(
      prisma.user.create({
        data: { ...ana, email: 'bia@example.com', role: 'ADMIN' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('permite vários usuários comuns', async () => {
    await prisma.user.create({ data: ana });
    await prisma.user.create({ data: { ...ana, email: 'bia@example.com' } });

    expect(await prisma.user.count()).toBe(2);
  });
});
