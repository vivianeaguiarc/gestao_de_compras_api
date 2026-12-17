import process from 'node:process';

import { prisma } from '../database/prisma';
import { AppError } from '../shared/errors/app-error';
import { logger } from '../shared/logger';

// Lê uma linha do terminal. Com hidden, não mostra o que é digitado.
export function ask(question: string, hidden = false): Promise<string> {
  const { stdin, stdout } = process;

  return new Promise((resolve, reject) => {
    let value = '';
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();

    const finish = (error?: Error) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');

      if (error) {
        reject(error);
      } else {
        resolve(value);
      }
    };

    function onData(chunk: string) {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          finish();
          return;
        }

        if (char === '\u0003') {
          finish(new Error('Operação cancelada.'));
          return;
        }

        if (char === '\u007f' || char === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1);
            if (!hidden) {
              stdout.write('\b \b');
            }
          }
          continue;
        }

        value += char;
        if (!hidden) {
          stdout.write(char);
        }
      }
    }

    stdin.on('data', onData);
  });
}

// Pede a senha duas vezes, sem mostrá-la, e confere se são iguais.
export async function askNewPassword(): Promise<string> {
  const password = await ask('Senha (mínimo de 12 caracteres): ', true);
  const confirmation = await ask('Repita a senha: ', true);

  if (password !== confirmation) {
    throw new Error('As senhas não coincidem.');
  }

  return password;
}

// Executa um comando de terminal: exige terminal interativo, mostra erros
// esperados de forma legível e sempre fecha a conexão com o banco.
export function runCli(main: () => Promise<void>, failure: string): void {
  const run = async () => {
    if (!process.stdin.isTTY) {
      throw new Error('Execute este comando em um terminal interativo.');
    }
    await main();
  };

  run()
    .catch((error: unknown) => {
      if (error instanceof AppError) {
        const details = (error.details ?? []).map(
          (detail) => `\n- ${detail.field}: ${detail.message}`,
        );
        console.error(`\n${error.message}${details.join('')}`);
      } else if (error instanceof Error && !(error as { code?: string }).code) {
        console.error(`\n${error.message}`);
      } else {
        logger.error({ err: error }, failure);
      }

      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
