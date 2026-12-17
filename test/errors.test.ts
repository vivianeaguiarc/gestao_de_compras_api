import { Writable } from 'node:stream';

import express from 'express';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { z } from 'zod';

import { app } from '../src/app';
import { AppError } from '../src/shared/errors/app-error';
import { createLogger } from '../src/shared/logger';
import { errorHandler } from '../src/shared/middlewares/error-handler';
import { validateBody } from '../src/shared/middlewares/validate-body';

interface ErrorBody {
  error: { code: string; message: string; details?: { field: string }[] };
}

// Guarda os logs da aplicação de teste para conferir o que foi registrado.
let logOutput = '';
const logDestination = new Writable({
  write(chunk: Buffer, _encoding, callback) {
    logOutput += chunk.toString();
    callback();
  },
});

// Aplicação só para os testes, com rotas que produzem cada tipo de erro.
const testApp = express();
testApp.use(pinoHttp({ logger: createLogger('error', logDestination) }));
testApp.use(express.json());
testApp.post(
  '/validar',
  validateBody(z.object({ name: z.string().min(1), email: z.email() })),
  (req, res) => {
    res.status(201).json(req.body);
  },
);
testApp.get('/erro-esperado', () => {
  throw new AppError(409, 'CONFLICT', 'Registro já existe.');
});
testApp.get('/erro-inesperado', async () => {
  await Promise.resolve();
  throw new Error('detalhe interno do banco');
});
testApp.use(errorHandler);

describe('formato dos erros', () => {
  it('responde 404 em rota inexistente', async () => {
    const response = await request(app).get('/rota-inexistente');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Rota não encontrada.' },
    });
  });

  it('responde 400 quando o JSON é malformado', async () => {
    const response = await request(app)
      .post('/health')
      .set('Content-Type', 'application/json')
      .send('{"name":');

    expect(response.status).toBe(400);
    expect((response.body as ErrorBody).error.code).toBe('INVALID_JSON');
  });

  it('não informa que a API usa Express', async () => {
    const response = await request(app).get('/health');

    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('usa o status e a mensagem de um AppError', async () => {
    const response = await request(testApp).get('/erro-esperado');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: { code: 'CONFLICT', message: 'Registro já existe.' },
    });
  });

  it('esconde os detalhes de um erro inesperado', async () => {
    const response = await request(testApp).get('/erro-inesperado');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.' },
    });
    expect(JSON.stringify(response.body)).not.toContain('detalhe interno');
    expect(logOutput).toContain('detalhe interno do banco');
  });
});

describe('validateBody', () => {
  it('lista os campos inválidos', async () => {
    const response = await request(testApp)
      .post('/validar')
      .send({ name: '', email: 'invalido' });

    expect(response.status).toBe(400);
    const { error } = response.body as ErrorBody;

    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.details?.map((detail) => detail.field)).toEqual([
      'name',
      'email',
    ]);
  });

  it('entrega à rota só os campos conhecidos', async () => {
    const response = await request(testApp)
      .post('/validar')
      .send({ name: 'Ana', email: 'ana@example.com', role: 'ADMIN' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ name: 'Ana', email: 'ana@example.com' });
  });
});
