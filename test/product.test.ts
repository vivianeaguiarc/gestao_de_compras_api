import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

const dados = {
  name: 'Arroz branco',
  brand: 'Marca X',
  presentation: 'Pacote 5 kg',
  unitOfMeasure: 'PCT',
} as const;

let arroz: typeof dados & { createdById: string };

describe('tabela products', () => {
  beforeEach(async () => {
    await resetDatabase();
    const { id } = await prisma.user.create({
      data: { name: 'Ana', email: 'ana@example.com', passwordHash: 'hash' },
    });
    arroz = { ...dados, createdById: id };
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('cria um produto ativo por padrão', async () => {
    const product = await prisma.product.create({ data: arroz });

    expect(product).toMatchObject({ ...arroz, isActive: true });
  });

  it('aceita o mesmo produto em outra apresentação', async () => {
    await prisma.product.create({ data: arroz });
    await prisma.product.create({
      data: { ...arroz, presentation: 'Pacote 1 kg' },
    });

    expect(await prisma.product.count()).toBe(2);
  });

  it('aceita o mesmo produto de outra marca', async () => {
    await prisma.product.create({ data: arroz });
    await prisma.product.create({ data: { ...arroz, brand: 'Marca Y' } });

    expect(await prisma.product.count()).toBe(2);
  });

  it('recusa produto repetido, sem diferenciar maiúsculas, inclusive acentuadas', async () => {
    const cafe = { ...arroz, name: 'Café', brand: 'Pilão' };
    await prisma.product.create({ data: cafe });

    await expect(
      prisma.product.create({
        data: {
          ...cafe,
          name: 'CAFÉ',
          brand: 'PILÃO',
          presentation: 'PACOTE 5 KG',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('recusa produto repetido quando os dois não têm marca', async () => {
    const semMarca = { ...arroz, brand: null };
    await prisma.product.create({ data: semMarca });

    await expect(
      prisma.product.create({ data: semMarca }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('continua recusando a repetição quando o primeiro está desativado', async () => {
    await prisma.product.create({ data: { ...arroz, isActive: false } });

    await expect(prisma.product.create({ data: arroz })).rejects.toMatchObject({
      code: 'P2002',
    });
  });
});
