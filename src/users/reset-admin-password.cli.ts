import { prisma } from '../database/prisma';
import { askNewPassword, runCli } from './cli';
import { resetAdminPassword } from './reset-admin-password';

runCli(async () => {
  console.log('Nova senha do Admin principal\n');
  const password = await askNewPassword();

  const { email } = await resetAdminPassword(prisma, { password });
  console.log(`\nSenha do Admin <${email}> redefinida.`);
}, 'Não foi possível redefinir a senha do Admin.');
