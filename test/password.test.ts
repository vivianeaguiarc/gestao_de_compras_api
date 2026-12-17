import { hashPassword, verifyPassword } from '../src/auth/password';

describe('hash de senha', () => {
  it('gera um hash Argon2id no formato padrão, sem a senha', async () => {
    const hash = await hashPassword('senha-de-teste-123');

    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[\w-]+\$[\w-]+$/);
    expect(hash).not.toContain('senha-de-teste-123');
  });

  it('gera hashes diferentes para a mesma senha', async () => {
    const first = await hashPassword('senha-de-teste-123');
    const second = await hashPassword('senha-de-teste-123');

    expect(first).not.toBe(second);
  });

  it('aceita a senha correta e recusa a incorreta', async () => {
    const hash = await hashPassword('senha-de-teste-123');

    await expect(verifyPassword('senha-de-teste-123', hash)).resolves.toBe(
      true,
    );
    await expect(verifyPassword('senha-de-teste-124', hash)).resolves.toBe(
      false,
    );
  });

  it('usa os parâmetros guardados no hash', async () => {
    const hash = await hashPassword('senha-de-teste-123');
    const withOtherCost = hash.replace('m=19456,t=2', 'm=19456,t=3');

    // Com outro custo, o resultado muda e a senha não confere.
    await expect(
      verifyPassword('senha-de-teste-123', withOtherCost),
    ).resolves.toBe(false);
  });

  it('recusa um hash em formato desconhecido', async () => {
    await expect(verifyPassword('qualquer', 'texto-qualquer')).resolves.toBe(
      false,
    );
  });
});
