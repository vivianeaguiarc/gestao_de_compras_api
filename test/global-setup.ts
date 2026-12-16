import { execFileSync } from 'node:child_process';

// Cria o banco de testes, se necessário, e aplica as migrations pendentes.
export default function globalSetup(): void {
  execFileSync(
    process.execPath,
    ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  );
}
