import { parseEnv } from './env';

// Variáveis de ambiente validadas, lidas uma única vez.
export const env = parseEnv(process.env);
