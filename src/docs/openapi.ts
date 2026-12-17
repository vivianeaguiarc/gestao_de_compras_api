import { z } from 'zod';

import { loginSchema, sessionUserSchema } from '../auth/auth.schemas';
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
const userResponseSchema = z.object({ user: sessionUserSchema });

function errorResponse(description: string) {
  return { description, content: jsonContent('ErrorResponse') };
}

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
    '/auth/login': {
      post: {
        tags: ['Autenticação'],
        summary: 'Entra com e-mail e senha',
        description:
          'Cria uma sessão e envia o cookie `session`, HttpOnly. A sessão expira após 7 minutos sem uso ou 8 horas após o login.',
        security: [],
        requestBody: { required: true, content: jsonContent('LoginRequest') },
        responses: {
          '200': {
            description: 'Login realizado.',
            headers: {
              'Set-Cookie': {
                description: 'Cookie `session`, HttpOnly e SameSite=Strict.',
                schema: { type: 'string' },
              },
            },
            content: jsonContent('UserResponse'),
          },
          '400': errorResponse('Dados inválidos.'),
          '401': errorResponse('E-mail ou senha inválidos.'),
          '403': errorResponse('Origem da requisição não permitida (CSRF).'),
          '429': {
            ...errorResponse(
              '10 tentativas erradas em 15 minutos a partir do mesmo IP.',
            ),
            headers: {
              'Retry-After': {
                description: 'Segundos até poder tentar de novo.',
                schema: { type: 'integer' },
              },
            },
          },
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Autenticação'],
        summary: 'Encerra a sessão',
        description:
          'Revoga a sessão no servidor e apaga o cookie. Responde 204 mesmo sem sessão válida.',
        security: [],
        responses: {
          '204': { description: 'Sessão encerrada.' },
          '403': errorResponse('Origem da requisição não permitida (CSRF).'),
        },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Autenticação'],
        summary: 'Mostra o usuário logado',
        responses: {
          '200': {
            description: 'Usuário da sessão.',
            content: jsonContent('UserResponse'),
          },
          '401': errorResponse('Sessão inválida ou expirada.'),
        },
      },
    },
    '/health': {
      get: {
        tags: ['Sistema'],
        summary: 'Verifica se a API está no ar',
        security: [],
        responses: {
          '200': {
            description: 'A API está funcionando.',
            content: jsonContent('HealthResponse'),
          },
        },
      },
    },
  },
  // Por padrão, as rotas exigem a sessão; as públicas usam security: [].
  security: [{ sessionCookie: [] }],
  components: {
    securitySchemes: {
      sessionCookie: { type: 'apiKey', in: 'cookie', name: 'session' },
    },
    schemas: {
      HealthResponse: toSchema(healthResponseSchema),
      LoginRequest: toSchema(loginSchema),
      UserResponse: toSchema(userResponseSchema),
      ErrorResponse: toSchema(errorResponseSchema),
    },

  },
};
