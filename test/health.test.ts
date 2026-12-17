import request from 'supertest';

import { app } from '../src/app';

describe('GET /health', () => {
  it('responde 200 com o status da API', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
