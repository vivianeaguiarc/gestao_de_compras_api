import { z } from 'zod';

export const LOG_LEVELS = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

const ORIGIN_MESSAGE =
  'deve ser uma lista de origens separadas por vírgula, como http://localhost:3001';

// Origem: protocolo, domínio e porta, sem caminho nem barra no final.
const originSchema = z
  .url({ protocol: /^https?$/, error: ORIGIN_MESSAGE })
  .refine((value) => new URL(value).origin === value, ORIGIN_MESSAGE);

const PORT_MESSAGE = 'deve ser um número inteiro entre 1 e 65535';

const envSchema = z.object({
  PORT: z.coerce
    .number(PORT_MESSAGE)
    .int(PORT_MESSAGE)
    .min(1, PORT_MESSAGE)
    .max(65535, PORT_MESSAGE)
    .default(3000),
  DATABASE_URL: z.url({
    protocol: /^postgresql$/,
    error: 'deve ser um endereço iniciado por postgresql://',
  }),
  NODE_ENV: z
    .enum(
      ['development', 'test', 'production'],
      'deve ser development, test ou production',
    )
    .default('development'),
  // Frontends autorizados a chamar a API pelo navegador. Vazio: nenhum.
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .pipe(z.array(originSchema)),
  LOG_LEVEL: z
    .enum(LOG_LEVELS, `deve ser um destes valores: ${LOG_LEVELS.join(', ')}`)
    .default('info'),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    // Mostra o nome da variável, nunca o valor, que pode ser um segredo.
    const problems = result.error.issues.map(
      (issue) => `- ${issue.path.join('.')}: ${issue.message}`,
    );

    throw new Error(`Variáveis de ambiente inválidas:\n${problems.join('\n')}`);
  }

  return result.data;
}
