import { z } from 'zod';

import { errorResponseSchema } from '../shared/errors/error-response';

// Converte um schema Zod em JSON Schema, o formato usado pelo OpenAPI 3.1.
function toSchema(schema: z.ZodType): Record<string, unknown> {
  const jsonSchema: Record<string, unknown> = z.toJSONSchema(schema);
  delete jsonSchema.$schema;
  return jsonSchema;
}

function jsonContent(schemaRef: string) {
  return {
    'application/json': { schema: { $ref: `#/components/schemas/${schemaRef}` } },
  };
}

const healthResponseSchema = z.object({ status: z.literal('ok') });

// Descrição da API. Toda rota nova deve ser incluída em "paths".
export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'Gestão de Compras API',
    version: '0.1.0',
    description:
      'API para registrar compras de supermercado, acompanhar gastos e comparar preços.',
  },
  paths: {
    '/health': {
      get: {
        tags: ['Sistema'],
        summary: 'Verifica se a API está no ar',
        responses: {
          '200': {
            description: 'A API está funcionando.',
            content: jsonContent('HealthResponse'),
          },
        },
      },
    },
  },
  components: {
    schemas: {
      HealthResponse: toSchema(healthResponseSchema),
      ErrorResponse: toSchema(errorResponseSchema),
    },

  },
};
