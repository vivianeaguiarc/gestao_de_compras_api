import { existsSync } from 'node:fs';

import { defineConfig } from 'prisma/config';

// O Prisma 7 não lê o .env sozinho.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Vazio é aceito porque o "prisma generate" não acessa o banco.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
