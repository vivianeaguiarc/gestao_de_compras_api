import { app } from './app';
import { prisma } from './database/prisma';
import { parseEnv } from './shared/env';
import { logger } from './shared/logger';

async function start(): Promise<void> {
  const env = parseEnv(process.env);

  // Falha na inicialização se o banco estiver inacessível.
  await prisma.$queryRaw`SELECT 1`;

  app.listen(env.PORT, (error) => {
    if (error) {
      throw error;
    }

    logger.info(`API disponível em http://localhost:${env.PORT}`);
  });
}

start().catch((error: unknown) => {
  logger.error({ err: error }, 'Não foi possível iniciar a API.');
  process.exitCode = 1;
});
