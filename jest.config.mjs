import { existsSync } from 'node:fs';
import process from 'node:process';

// No CI, as variáveis vêm do workflow e não existe .env.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

/** @type {import('jest').Config} */
export default {
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
};
