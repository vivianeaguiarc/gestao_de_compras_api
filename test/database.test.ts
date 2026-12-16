import { prisma } from '../src/database/prisma';

describe('conexão com o banco', () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('executa uma consulta no PostgreSQL', async () => {
    const result = await prisma.$queryRaw`SELECT 1 AS value`;

    expect(result).toEqual([{ value: 1 }]);
  });
});
