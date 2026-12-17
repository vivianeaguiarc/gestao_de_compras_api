import request from 'supertest';

import { app } from '../src/app';
import { openApiDocument } from '../src/docs/openapi';

interface Layer {
  name: string;
  rawPath?: string;
  handle: { stack?: Layer[] };
  route?: { path: string; stack: { method?: string }[] };
}

// Lista as rotas do Express, inclusive as de routers montados com app.use,
// no formato "get /health". Parâmetros como :id viram {id}, como no OpenAPI.
function listRoutes(stack: Layer[], prefix = ''): string[] {
  return stack.flatMap((layer) => {
    if (layer.route) {
      const path = `${prefix}${layer.route.path}`
        .replace(/:(\w+)/g, '{$1}')
        // "/users/" (rota "/" de um router) vira "/users", como no OpenAPI.
        .replace(/(.)\/$/, '$1');
      const methods = new Set(layer.route.stack.map((s) => s.method));
      return [...methods].map((method) => `${method} ${path}`);
    }

    if (layer.name === 'router' && layer.handle.stack) {
      return listRoutes(layer.handle.stack, `${prefix}${layer.rawPath ?? ''}`);
    }

    return [];
  });
}

describe('documentação da API', () => {
  it('serve a descrição OpenAPI em /docs/openapi.json', async () => {
    const response = await request(app).get('/docs/openapi.json');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ openapi: '3.1.0' });
  });

  it('serve a página do Swagger UI em /docs', async () => {
    const response = await request(app).get('/docs/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('swagger-ui');
  });

  it('documenta todas as rotas da API', () => {
    const appStack = (app.router as unknown as { stack: Layer[] }).stack;
    // As rotas da própria documentação não precisam ser documentadas.
    const registered = listRoutes(appStack).filter(
      (route) => !route.includes(' /docs/'),
    );
    const documented = Object.entries(openApiDocument.paths).flatMap(
      ([path, operations]) =>
        Object.keys(operations).map((method) => `${method} ${path}`),
    );

    expect(registered).toContain('get /health');
    expect(registered.sort()).toEqual(documented.sort());
  });
});
