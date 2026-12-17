import { existsSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';

// No CI, as variáveis vêm do workflow e não existe .env.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

if (!process.env.DATABASE_URL) {
  throw new Error('Defina DATABASE_URL no .env para executar os testes.');
}

// Os testes apagam dados, por isso usam um banco próprio, com final "_test".
const testDatabaseUrl = new URL(process.env.DATABASE_URL);

if (!testDatabaseUrl.pathname.endsWith('_test')) {
  testDatabaseUrl.pathname += '_test';
}

process.env.DATABASE_URL = testDatabaseUrl.href;

// Mantém a saída dos testes limpa.
process.env.LOG_LEVEL = 'silent';

// Frontend fictício, usado nos testes de CORS e CSRF.
process.env.CORS_ORIGINS = 'http://frontend.test';

/** @type {import('jest').Config} */
export default {
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  globalSetup: '<rootDir>/test/global-setup.ts',
  // Os arquivos de teste compartilham o banco de testes: um por vez, para que
  // a limpeza de um não apague os dados de outro.
  maxWorkers: 1,
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
};
