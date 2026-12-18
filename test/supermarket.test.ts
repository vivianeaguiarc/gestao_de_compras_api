import { prisma } from '../src/database/prisma';
import { resetDatabase } from './helpers/database';

const CNPJ = '11222333000181';
const OTHER_CNPJ = '12ABC34501DE35';

let createdById: string;

const create = (data: { name: string; cnpj?: string; isActive?: boolean }) =>
  prisma.supermarket.create({ data: { ...data, createdById } });

describe('tabela supermarkets', () => {
  beforeEach(async () => {
    await resetDatabase();
    const { id } = await prisma.user.create({
      data: { name: 'Ana', email: 'ana@example.com', passwordHash: 'hash' },
    });
    createdById = id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('cria um supermercado ativo por padrão, com CNPJ opcional', async () => {
    expect(await create({ name: 'Mercado Bom' })).toMatchObject({
      name: 'Mercado Bom',
      cnpj: null,
      isActive: true,
    });
  });

  it('recusa CNPJ repetido, inclusive de um supermercado desativado', async () => {
    await create({ name: 'Mercado Bom', cnpj: CNPJ, isActive: false });

    await expect(
      create({ name: 'Outro nome', cnpj: CNPJ }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('aceita filiais: mesmo nome com CNPJs diferentes', async () => {
    await create({ name: 'Mercado Bom', cnpj: CNPJ });
    await create({ name: 'Mercado Bom', cnpj: OTHER_CNPJ });

    expect(await prisma.supermarket.count()).toBe(2);
  });

  it('sem CNPJ, aceita nomes diferentes e recusa o nome repetido', async () => {
    await create({ name: 'Mercado São João' });
    await create({ name: 'Mercado Bom' });

    await expect(create({ name: 'MERCADO SÃO JOÃO' })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it.each(['11.222.333/0001-81', '12abc34501de35', '123'])(
    'o banco recusa CNPJ fora do formato guardado: %s',
    async (cnpj) => {
      await expect(create({ name: 'Mercado Bom', cnpj })).rejects.toThrow();
      expect(await prisma.supermarket.count()).toBe(0);
    },
  );
});
