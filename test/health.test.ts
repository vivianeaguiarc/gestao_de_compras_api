import request from 'supertest';

import { app } from '../src/app';

describe('GET /health', () => {
  it('responde 200 com o status da API', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});

describe('rota inexistente', () => {
  it('responde 404', async () => {
    const response = await request(app).get('/rota-inexistente');

    expect(response.status).toBe(404);
  });
});
