import { pino, type DestinationStream, type Logger } from 'pino';

import { env } from './config';
import type { LogLevel } from './env';

// Campos que nunca devem aparecer nos logs, mesmo que alguém os registre.
export const REDACTED_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  'password',
  'passwordHash',
  '*.password',
  '*.passwordHash',
];

export function createLogger(
  level: LogLevel,
  destination?: DestinationStream,
): Logger {
  return pino({ level, redact: REDACTED_PATHS }, destination);
}

export const logger = createLogger(env.LOG_LEVEL);
