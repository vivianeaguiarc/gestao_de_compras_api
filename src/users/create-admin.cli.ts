import { prisma } from '../database/prisma';
import { ask, askNewPassword, runCli } from './cli';
import { createAdmin } from './create-admin';

runCli(async () => {
  console.log('Criação do Admin principal\n');
  const name = await ask('Nome: ');
  const email = await ask('E-mail: ');
  const password = await askNewPassword();

  const admin = await createAdmin(prisma, { name, email, password });
  console.log(`\nAdmin criado: ${admin.name} <${admin.email}>`);
}, 'Não foi possível criar o Admin.');
