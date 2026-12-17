import { z } from 'zod';

import {
  changePasswordSchema,
  loginSchema,
  sessionUserSchema,
} from '../auth/auth.schemas';
import { errorResponseSchema } from '../shared/errors/error-response';
import {
  createUserSchema,
  publicUserSchema,
  resetPasswordSchema,
} from '../users/user.schemas';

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
const publicUserResponseSchema = z.object({ user: publicUserSchema });
const userListResponseSchema = z.object({ users: z.array(publicUserSchema) });

const adminOnly = {
  '401': { $ref: '#/components/responses/Unauthenticated' },
  '403': { $ref: '#/components/responses/Forbidden' },
};

const userIdParameter = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};

function userAction(summary: string, description: string) {
  return {
    post: {
      tags: ['Usuários'],
      summary,
      description,
      parameters: [userIdParameter],
      responses: {
        '200': {
          description: 'Usuário atualizado.',
          content: jsonContent('PublicUserResponse'),
        },
        '400': errorResponse('Identificador inválido.'),
        ...adminOnly,
        '404': errorResponse('Usuário não encontrado.'),
        '409': errorResponse('A ação não pode ser feita no estado atual.'),
      },
    },
  };
}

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
    '/auth/change-password': {
      post: {
        tags: ['Autenticação'],
        summary: 'Troca a própria senha',
        description:
          'Exige a senha atual. Encerra as outras sessões do usuário e mantém a atual. Disponível também para quem precisa trocar a senha no primeiro acesso.',
        requestBody: {
          required: true,
          content: jsonContent('ChangePasswordRequest'),
        },
        responses: {
          '204': { description: 'Senha trocada.' },
          '400': errorResponse('Dados inválidos ou senha atual incorreta.'),
          '401': { $ref: '#/components/responses/Unauthenticated' },
          '403': errorResponse('Origem da requisição não permitida (CSRF).'),
          '429': errorResponse('10 tentativas erradas em 15 minutos a partir do mesmo IP.'),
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
    '/users': {
      get: {
        tags: ['Usuários'],
        summary: 'Lista os usuários (somente Admin)',
        responses: {
          '200': {
            description: 'Usuários cadastrados, sem o hash da senha.',
            content: jsonContent('UserListResponse'),
          },
          ...adminOnly,
        },
      },
      post: {
        tags: ['Usuários'],
        summary: 'Cadastra um usuário comum (somente Admin)',
        description:
          'O papel é sempre USER. No máximo 4 usuários comuns ativos; o limite é garantido também pelo banco.',
        requestBody: { required: true, content: jsonContent('CreateUserRequest') },
        responses: {
          '201': {
            description: 'Usuário cadastrado.',
            content: jsonContent('PublicUserResponse'),
          },
          '400': errorResponse('Dados inválidos.'),
          ...adminOnly,
          '409': errorResponse('E-mail em uso ou limite de usuários atingido.'),
        },
      },
    },
    '/users/{id}/deactivate': userAction(
      'Desativa um usuário (somente Admin)',
      'Encerra todas as sessões do usuário. O Admin principal não pode ser desativado.',
    ),
    '/users/{id}/password': {
      post: {
        ...userAction(
          'Redefine a senha de um usuário (somente Admin)',
          'Para quem esqueceu a senha. Encerra as sessões do usuário, que precisa trocar a senha no próximo acesso.',
        ).post,
        requestBody: {
          required: true,
          content: jsonContent('ResetPasswordRequest'),
        },
      },
    },
    '/users/{id}/reactivate': userAction(
      'Reativa um usuário (somente Admin)',
      'Respeita o limite de 4 usuários comuns ativos.',
    ),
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
    responses: {
      Unauthenticated: errorResponse('Sessão inválida ou expirada.'),
      Forbidden: errorResponse(
        'Somente o Admin pode fazer esta ação, ou a senha precisa ser trocada antes.',
      ),
    },
    securitySchemes: {
      sessionCookie: { type: 'apiKey', in: 'cookie', name: 'session' },
    },
    schemas: {
      HealthResponse: toSchema(healthResponseSchema),
      LoginRequest: toSchema(loginSchema),
      UserResponse: toSchema(userResponseSchema),
      CreateUserRequest: toSchema(createUserSchema),
      ResetPasswordRequest: toSchema(resetPasswordSchema),
      ChangePasswordRequest: toSchema(changePasswordSchema),
      PublicUserResponse: toSchema(publicUserResponseSchema),
      UserListResponse: toSchema(userListResponseSchema),
      ErrorResponse: toSchema(errorResponseSchema),
    },

  },
};
