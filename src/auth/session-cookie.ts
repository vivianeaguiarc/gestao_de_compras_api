import type { CookieOptions, Request, Response } from 'express';

import { env } from '../shared/config';

export const SESSION_COOKIE = 'session';

// Sem maxAge: o cookie some ao fechar o navegador; a expiração real é no servidor.
const options: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: env.NODE_ENV === 'production',
  path: '/',
};

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, options);
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, options);
}

// Lê o cookie da sessão do cabeçalho Cookie, no formato "a=1; b=2".
export function readSessionCookie(req: Request): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');

    if (name === SESSION_COOKIE) {
      return value.join('=') || undefined;
    }
  }

  return undefined;
}
