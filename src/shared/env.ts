import { z } from 'zod';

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
