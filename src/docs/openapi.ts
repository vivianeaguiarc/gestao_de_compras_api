import { z } from 'zod';

import {
  changePasswordSchema,
  loginSchema,
  sessionUserSchema,
} from '../auth/auth.schemas';
import { productInputSchema, productSchema } from '../products/product.schemas';
import {
  purchaseInputSchema,
  purchaseSchema,
  purchaseSummarySchema,
} from '../purchases/purchase.schemas';
import { errorResponseSchema } from '../shared/errors/error-response';
import {
  supermarketInputSchema,
  supermarketSchema,
} from '../supermarkets/supermarket.schemas';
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
    'application/json': {
      schema: { $ref: `#/components/schemas/${schemaRef}` },
    },
  };
}

const healthResponseSchema = z.object({ status: z.literal('ok') });
const userResponseSchema = z.object({ user: sessionUserSchema });
const publicUserResponseSchema = z.object({ user: publicUserSchema });
const userListResponseSchema = z.object({ users: z.array(publicUserSchema) });

const productResponseSchema = z.object({ product: productSchema });
const productListResponseSchema = z.object({
  products: z.array(productSchema),
});

const supermarketResponseSchema = z.object({ supermarket: supermarketSchema });
const supermarketListResponseSchema = z.object({
  supermarkets: z.array(supermarketSchema),
});

const purchaseResponseSchema = z.object({ purchase: purchaseSchema });
const purchaseListResponseSchema = z.object({
  purchases: z.array(purchaseSummarySchema),
  page: z.int(),
  pageSize: z.int(),
  total: z.int(),
});

const adminOnly = {
  '401': { $ref: '#/components/responses/Unauthenticated' },
  '403': { $ref: '#/components/responses/Forbidden' },
};

const ownerOrAdmin = (records: string) => ({
  '401': { $ref: '#/components/responses/Unauthenticated' },
  '403': errorResponse(
    `O usuário comum só altera ${records} que cadastrou, ou a senha precisa ser trocada antes.`,
  ),
});

const idParameter = {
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
      parameters: [idParameter],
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

function productAction(summary: string, description: string) {
  return {
    post: {
      tags: ['Produtos'],
      summary,
      description,
      parameters: [idParameter],
      responses: {
        '200': {
          description: 'Produto atualizado.',
          content: jsonContent('ProductResponse'),
        },
        '400': errorResponse('Identificador inválido.'),
        ...ownerOrAdmin('os produtos'),
        '404': errorResponse('Produto não encontrado.'),
        '409': errorResponse('O produto já está nessa situação.'),
      },
    },
  };
}

function supermarketAction(summary: string, description: string) {
  return {
    post: {
      tags: ['Supermercados'],
      summary,
      description,
      parameters: [idParameter],
      responses: {
        '200': {
          description: 'Supermercado atualizado.',
          content: jsonContent('SupermarketResponse'),
        },
        '400': errorResponse('Identificador inválido.'),
        ...ownerOrAdmin('os supermercados'),
        '404': errorResponse('Supermercado não encontrado.'),
        '409': errorResponse('O supermercado já está nessa situação.'),
      },
    },
  };
}

function purchaseAction(summary: string, description: string) {
  return {
    post: {
      tags: ['Compras'],
      summary,
      description,
      parameters: [idParameter],
      responses: {
        '200': {
          description: 'Compra atualizada.',
          content: jsonContent('PurchaseResponse'),
        },
        '400': errorResponse('Identificador inválido.'),
        ...ownerOrAdmin('as compras'),
        '404': errorResponse('Compra não encontrada.'),
        '409': errorResponse('A compra já está nessa situação.'),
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
          '429': errorResponse(
            '10 tentativas erradas em 15 minutos a partir do mesmo IP.',
          ),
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
        requestBody: {
          required: true,
          content: jsonContent('CreateUserRequest'),
        },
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
    '/products': {
      get: {
        tags: ['Produtos'],
        summary: 'Lista o catálogo de produtos',
        description:
          'Disponível para todo usuário ativo. Inclui os desativados, indicados por `isActive`.',
        responses: {
          '200': {
            description: 'Produtos em ordem de nome.',
            content: jsonContent('ProductListResponse'),
          },
          '401': { $ref: '#/components/responses/Unauthenticated' },
          '403': errorResponse('A senha precisa ser trocada antes.'),
        },
      },
      post: {
        tags: ['Produtos'],
        summary: 'Cadastra um produto',
        description:
          'Disponível para todo usuário ativo. Cada embalagem é um produto separado. Nome, marca e apresentação não podem se repetir, sem diferenciar maiúsculas.',
        requestBody: { required: true, content: jsonContent('ProductRequest') },
        responses: {
          '201': {
            description: 'Produto cadastrado.',
            content: jsonContent('ProductResponse'),
          },
          '400': errorResponse('Dados inválidos.'),
          '401': { $ref: '#/components/responses/Unauthenticated' },
          '403': errorResponse('A senha precisa ser trocada antes.'),
          '409': errorResponse('Produto já cadastrado.'),
        },
      },
    },
    '/products/{id}': {
      put: {
        tags: ['Produtos'],
        summary: 'Edita um produto (autor do cadastro ou Admin)',
        description: 'Recebe o produto completo. Sem `brand`, fica sem marca.',
        parameters: [idParameter],
        requestBody: { required: true, content: jsonContent('ProductRequest') },
        responses: {
          '200': {
            description: 'Produto atualizado.',
            content: jsonContent('ProductResponse'),
          },
          '400': errorResponse('Dados ou identificador inválidos.'),
          ...ownerOrAdmin('os produtos'),
          '404': errorResponse('Produto não encontrado.'),
          '409': errorResponse('Já existe outro produto igual.'),
        },
      },
      delete: {
        tags: ['Produtos'],
        summary: 'Exclui um produto (autor do cadastro ou Admin)',
        description:
          'Para cadastros feitos por engano. A exclusão não pode ser desfeita; os dados ficam só na auditoria. Para um produto que deixou de ser usado, prefira desativar.',
        parameters: [idParameter],
        responses: {
          '204': { description: 'Produto excluído.' },
          '400': errorResponse('Identificador inválido.'),
          ...ownerOrAdmin('os produtos'),
          '404': errorResponse('Produto não encontrado.'),
          '409': errorResponse('Produto já usado em compras.'),
        },
      },
    },
    '/products/{id}/deactivate': productAction(
      'Desativa um produto (autor do cadastro ou Admin)',
      'O histórico é preservado.',
    ),
    '/products/{id}/reactivate': productAction(
      'Reativa um produto (autor do cadastro ou Admin)',
      'O produto volta a ficar disponível no catálogo.',
    ),
    '/supermarkets': {
      get: {
        tags: ['Supermercados'],
        summary: 'Lista os supermercados',
        description:
          'Disponível para todo usuário ativo. Inclui os desativados, indicados por `isActive`.',
        responses: {
          '200': {
            description: 'Supermercados em ordem de nome.',
            content: jsonContent('SupermarketListResponse'),
          },
          '401': { $ref: '#/components/responses/Unauthenticated' },
          '403': errorResponse('A senha precisa ser trocada antes.'),
        },
      },
      post: {
        tags: ['Supermercados'],
        summary: 'Cadastra um supermercado',
        description:
          'Disponível para todo usuário ativo. O CNPJ é opcional, aceita pontuação e letras, e não pode se repetir. Entre os supermercados sem CNPJ, o nome não pode se repetir, sem diferenciar maiúsculas. Filiais podem ter o mesmo nome, com CNPJs diferentes.',
        requestBody: {
          required: true,
          content: jsonContent('SupermarketRequest'),
        },
        responses: {
          '201': {
            description: 'Supermercado cadastrado.',
            content: jsonContent('SupermarketResponse'),
          },
          '400': errorResponse('Dados inválidos.'),
          '401': { $ref: '#/components/responses/Unauthenticated' },
          '403': errorResponse('A senha precisa ser trocada antes.'),
          '409': errorResponse('Supermercado já cadastrado.'),
        },
      },
    },
    '/supermarkets/{id}': {
      put: {
        tags: ['Supermercados'],
        summary: 'Edita um supermercado (autor do cadastro ou Admin)',
        description:
          'Recebe o supermercado completo. Sem `cnpj`, fica sem CNPJ.',
        parameters: [idParameter],
        requestBody: {
          required: true,
          content: jsonContent('SupermarketRequest'),
        },
        responses: {
          '200': {
            description: 'Supermercado atualizado.',
            content: jsonContent('SupermarketResponse'),
          },
          '400': errorResponse('Dados ou identificador inválidos.'),
          ...ownerOrAdmin('os supermercados'),
          '404': errorResponse('Supermercado não encontrado.'),
          '409': errorResponse(
            'Já existe outro supermercado com este CNPJ ou, sem CNPJ, com este nome.',
          ),
        },
      },
      delete: {
        tags: ['Supermercados'],
        summary: 'Exclui um supermercado (autor do cadastro ou Admin)',
        description:
          'Para cadastros feitos por engano. A exclusão não pode ser desfeita; os dados ficam só na auditoria. Para um supermercado que deixou de ser usado, prefira desativar.',
        parameters: [idParameter],
        responses: {
          '204': { description: 'Supermercado excluído.' },
          '400': errorResponse('Identificador inválido.'),
          ...ownerOrAdmin('os supermercados'),
          '404': errorResponse('Supermercado não encontrado.'),
          '409': errorResponse('Supermercado já usado em compras.'),
        },
      },
    },
    '/supermarkets/{id}/deactivate': supermarketAction(
      'Desativa um supermercado (autor do cadastro ou Admin)',
      'O histórico é preservado.',
    ),
    '/supermarkets/{id}/reactivate': supermarketAction(
      'Reativa um supermercado (autor do cadastro ou Admin)',
      'O supermercado volta a ficar disponível.',
    ),
    '/purchases': {
      get: {
        tags: ['Compras'],
        summary: 'Lista as compras de todos os usuários',
        description:
          'Das mais recentes para as mais antigas, 20 por página. Sem `from` e `to`, traz todo o histórico. `itemCount` igual a zero indica uma compra sem itens.',
        parameters: [
          {
            name: 'from',
            in: 'query',
            description: 'Primeiro dia do período (AAAA-MM-DD).',
            schema: { type: 'string', format: 'date' },
          },
          {
            name: 'to',
            in: 'query',
            description: 'Último dia do período, incluído.',
            schema: { type: 'string', format: 'date' },
          },
          {
            name: 'status',
            in: 'query',
            description: 'Sem este filtro, traz ativas e canceladas.',
            schema: { type: 'string', enum: ['ACTIVE', 'CANCELED'] },
          },
          {
            name: 'page',
            in: 'query',
            schema: { type: 'integer', minimum: 1, default: 1 },
          },
        ],
        responses: {
          '200': {
            description: 'Uma página de compras.',
            content: jsonContent('PurchaseListResponse'),
          },
          '400': errorResponse('Filtro inválido.'),
          '401': { $ref: '#/components/responses/Unauthenticated' },
          '403': errorResponse('A senha precisa ser trocada antes.'),
        },
      },
      post: {
        tags: ['Compras'],
        summary: 'Registra uma compra',
        description:
          'Só data, supermercado e total são obrigatórios. Valores e quantidades são textos com ponto decimal, para não perder centavos. Divergências entre itens, pagamentos e total não impedem o registro: voltam em `warnings`. Item sem `productId` precisa de `originalDescription` e `unitOfMeasure`.',
        requestBody: {
          required: true,
          content: jsonContent('PurchaseRequest'),
        },
        responses: {
          '201': {
            description: 'Compra registrada.',
            content: jsonContent('PurchaseResponse'),
          },
          '400': errorResponse(
            'Dados inválidos, ou supermercado ou produto inexistente ou desativado.',
          ),
          '401': { $ref: '#/components/responses/Unauthenticated' },
          '403': errorResponse('A senha precisa ser trocada antes.'),
        },
      },
    },
    '/purchases/{id}': {
      get: {
        tags: ['Compras'],
        summary: 'Mostra uma compra com itens, pagamentos e avisos',
        parameters: [idParameter],
        responses: {
          '200': {
            description: 'Compra encontrada.',
            content: jsonContent('PurchaseResponse'),
          },
          '400': errorResponse('Identificador inválido.'),
          '401': { $ref: '#/components/responses/Unauthenticated' },
          '403': errorResponse('A senha precisa ser trocada antes.'),
          '404': errorResponse('Compra não encontrada.'),
        },
      },
      put: {
        tags: ['Compras'],
        summary: 'Edita uma compra (quem registrou ou Admin)',
        description:
          'Recebe a compra completa: os itens e pagamentos enviados substituem os anteriores. Aceita supermercado e produtos desativados que já estavam na compra.',
        parameters: [idParameter],
        requestBody: {
          required: true,
          content: jsonContent('PurchaseRequest'),
        },
        responses: {
          '200': {
            description: 'Compra atualizada.',
            content: jsonContent('PurchaseResponse'),
          },
          '400': errorResponse('Dados ou identificador inválidos.'),
          ...ownerOrAdmin('as compras'),
          '404': errorResponse('Compra não encontrada.'),
          '409': errorResponse('Compra cancelada: reative antes de editar.'),
        },
      },
      delete: {
        tags: ['Compras'],
        summary: 'Exclui uma compra cancelada (quem registrou ou Admin)',
        description:
          'Para compras registradas por engano. Só aceita compra já cancelada. Apaga a compra com os itens e pagamentos, sem volta; a cópia completa fica na auditoria.',
        parameters: [idParameter],
        responses: {
          '204': { description: 'Compra excluída.' },
          '400': errorResponse('Identificador inválido.'),
          ...ownerOrAdmin('as compras'),
          '404': errorResponse('Compra não encontrada.'),
          '409': errorResponse('Compra ativa: cancele antes de excluir.'),
        },
      },
    },
    '/purchases/{id}/cancel': purchaseAction(
      'Cancela uma compra (quem registrou ou Admin)',
      'A compra não é apagada: sai dos totais e pode ser reativada.',
    ),
    '/purchases/{id}/reactivate': purchaseAction(
      'Reativa uma compra (quem registrou ou Admin)',
      'A compra volta a entrar nos totais.',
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
      ProductRequest: toSchema(productInputSchema),
      ProductResponse: toSchema(productResponseSchema),
      ProductListResponse: toSchema(productListResponseSchema),
      SupermarketRequest: toSchema(supermarketInputSchema),
      SupermarketResponse: toSchema(supermarketResponseSchema),
      SupermarketListResponse: toSchema(supermarketListResponseSchema),
      PurchaseRequest: toSchema(purchaseInputSchema),
      PurchaseResponse: toSchema(purchaseResponseSchema),
      PurchaseListResponse: toSchema(purchaseListResponseSchema),
      ErrorResponse: toSchema(errorResponseSchema),
    },
  },
};
