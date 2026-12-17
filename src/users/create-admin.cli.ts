import process from 'node:process';

import { prisma } from '../database/prisma';
import { AppError } from '../shared/errors/app-error';
import { logger } from '../shared/logger';
import { createAdmin } from './create-admin';

// Lê uma linha do terminal. Com hidden, não mostra o que é digitado.
function ask(question: string, hidden = false): Promise<string> {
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

async function main(): Promise<void> {
  if (!process.stdin.isTTY) {
    throw new Error('Execute este comando em um terminal interativo.');
  }

  console.log('Criação do Admin principal\n');
  const name = await ask('Nome: ');
  const email = await ask('E-mail: ');
  const password = await ask('Senha (mínimo de 12 caracteres): ', true);
  const confirmation = await ask('Repita a senha: ', true);

  if (password !== confirmation) {
    throw new Error('As senhas não coincidem.');
  }

  const admin = await createAdmin(prisma, { name, email, password });
  console.log(`\nAdmin criado: ${admin.name} <${admin.email}>`);
}

main()
  .catch((error: unknown) => {
    if (error instanceof AppError) {
      const details = (error.details ?? []).map(
        (detail) => `\n- ${detail.field}: ${detail.message}`,
      );
      console.error(`\n${error.message}${details.join('')}`);
    } else if (error instanceof Error && !(error as { code?: string }).code) {
      console.error(`\n${error.message}`);
    } else {
      logger.error({ err: error }, 'Não foi possível criar o Admin.');
    }

    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
