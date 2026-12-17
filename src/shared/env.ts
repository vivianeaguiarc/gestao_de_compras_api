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
