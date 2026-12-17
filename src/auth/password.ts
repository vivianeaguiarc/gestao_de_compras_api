import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';

// Parâmetros mínimos recomendados pela OWASP para o Argon2id.
const PARAMS = { memory: 19456, passes: 2, parallelism: 1 };
const SALT_BYTES = 16;
const HASH_BYTES = 32;

interface Argon2Options {
  memory: number;
  passes: number;
  parallelism: number;
  salt: Buffer;
  tagLength: number;
}

function deriveKey(password: string, options: Argon2Options): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message: password,
        nonce: options.salt,
        memory: options.memory,
        passes: options.passes,
        parallelism: options.parallelism,
        tagLength: options.tagLength,
      },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

// Gera o hash no formato padrão (PHC), que guarda o algoritmo, os parâmetros
// e o salt junto do resultado:
// $argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, {
    ...PARAMS,
    salt,
    tagLength: HASH_BYTES,
  });
  const { memory, passes, parallelism } = PARAMS;

  return [
    '',
    'argon2id',
    'v=19',
    `m=${memory},t=${passes},p=${parallelism}`,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$');
}

const PHC_PATTERN =
  /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([\w-]+)\$([\w-]+)$/;

// Confere a senha usando os parâmetros guardados no próprio hash. Assim os
// hashes antigos continuam válidos se os parâmetros mudarem no futuro.
export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const match = PHC_PATTERN.exec(storedHash);

  if (!match) {
    return false;
  }

  // O regex garante que todos os grupos existem; os padrões só satisfazem o TypeScript.
  const [memory = '', passes = '', parallelism = '', salt = '', hash = ''] =
    match.slice(1);
  const expected = Buffer.from(hash, 'base64url');
  const actual = await deriveKey(password, {
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    salt: Buffer.from(salt, 'base64url'),
    tagLength: expected.length,
  });

  // Compara em tempo constante, para não revelar quantos bytes coincidem.
  return timingSafeEqual(actual, expected);
}
