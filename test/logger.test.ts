import { Writable } from 'node:stream';

import request from 'supertest';

import { app } from '../src/app';
import { createLogger } from '../src/shared/logger';

describe('logger', () => {
  it('oculta senhas, cookies e o cabeçalho Authorization', () => {
    let output = '';
    const destination = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        output += chunk.toString();
        callback();
      },
    });
    const logger = createLogger('info', destination);

    logger.info(
      {
        req: { headers: { cookie: 'sessao=abc', authorization: 'Bearer xyz' } },
        user: { email: 'ana@example.com', password: 'segredo' },
        passwordHash: 'hash-secreto',
      },
      'teste',
    );

    expect(output).toContain('[Redacted]');
    expect(output).toContain('ana@example.com');
    for (const secret of [
      'sessao=abc',
      'Bearer xyz',
      'segredo',
      'hash-secreto',
    ]) {
      expect(output).not.toContain(secret);
    }
  });
});

describe('X-Request-Id', () => {
  it('devolve um ID diferente em cada requisição', async () => {
    const first = await request(app).get('/health');
    const second = await request(app).get('/health');

    expect(first.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(first.headers['x-request-id']).not.toBe(
      second.headers['x-request-id'],
    );
  });

  it('ignora o ID enviado pelo cliente', async () => {
    const response = await request(app)
      .get('/health')
      .set('X-Request-Id', 'id-falso');

    expect(response.headers['x-request-id']).not.toBe('id-falso');
  });
});
