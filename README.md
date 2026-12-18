# Gestão de Compras API

[![CI](https://github.com/vivianeaguiarc/gestao_de_compras_api/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vivianeaguiarc/gestao_de_compras_api/actions/workflows/ci.yml)

API do Gestão de Compras, uma aplicação web para registrar compras de supermercado, acompanhar gastos por período e comparar preços entre estabelecimentos.

## Situação do projeto

Em desenvolvimento. A base técnica está pronta, e as funcionalidades de negócio ainda serão implementadas.

**Disponível hoje**

- Servidor Express com a rota `GET /health`
- Banco PostgreSQL acessado pelo Prisma, com as tabelas de usuários e de auditoria
- Padrão único de erros, validação de entrada e logs estruturados
- Documentação interativa da API com Swagger
- Login e logout com sessão em cookie, expirando após 7 minutos sem uso
- Gestão de usuários pelo Admin, com limite de 4 usuários comuns ativos
- Catálogo de produtos, com consulta e cadastro para todos e alteração por quem cadastrou ou pelo Admin
- Cadastro de supermercados, com CNPJ opcional e as mesmas permissões dos produtos
- Registro e consulta de compras, com itens e pagamentos opcionais e aviso de divergência no total
- Troca de senha, obrigatória no primeiro acesso, e redefinição pelo Admin
- Testes automatizados da API
- Verificações de qualidade a cada commit e no CI

**Planejado para o MVP**

- Recuperação de senha por e-mail
- Edição, cancelamento e reativação de compras
- Registro informativo de Pix, separado das compras
- Importação de NFC-e por QR Code, sujeita a uma prova de conceito
- Painel, relatórios, notificações e exportação em PDF e Excel

## Tecnologias

| Em uso                  | Planejadas |
| ----------------------- | ---------- |
| Node.js e TypeScript    |            |
| Express, Zod e Pino     |            |
| PostgreSQL e Prisma     |            |
| Swagger (OpenAPI)       |            |
| Jest e Supertest        |            |
| ESLint e Prettier       |            |
| Husky, lint-staged e CI |            |

## Como executar

Pré-requisitos: [Node.js](https://nodejs.org/) 26 ou superior, Git e [Docker](https://www.docker.com/products/docker-desktop/).

```bash
git clone https://github.com/vivianeaguiarc/gestao_de_compras_api.git
cd gestao_de_compras_api
npm ci
cp .env.example .env
```

No `.env`, troque `troque-esta-senha` nos dois lugares pela mesma senha, usando somente letras e números. Depois:

```bash
docker compose up -d --wait
npm run db:migrate
npm run db:generate
npm run dev
```

Acesse <http://localhost:3000/health>. A resposta esperada é:

```json
{ "status": "ok" }
```

A documentação da API fica em <http://localhost:3000/docs>, e a descrição OpenAPI em <http://localhost:3000/docs/openapi.json>.

## Configuração

As configurações ficam no arquivo `.env`, criado a partir do `.env.example`.

| Variável                                             | Padrão        | Função                                                                                       |
| ---------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------- |
| `PORT`                                               | `3000`        | Porta em que a API recebe requisições                                                        |
| `DATABASE_URL`                                       | obrigatória   | Endereço do PostgreSQL usado pela API                                                        |
| `NODE_ENV`                                           | `development` | Ambiente: `development`, `test` ou `production`; em produção, o cookie de sessão exige HTTPS |
| `CORS_ORIGINS`                                       | vazia         | Frontends que podem chamar a API, separados por vírgula, como `http://localhost:3001`        |
| `LOG_LEVEL`                                          | `info`        | Detalhe dos logs: `fatal`, `error`, `warn`, `info`, `debug`, `trace` ou `silent`             |
| `POSTGRES_DB`, `POSTGRES_USER` e `POSTGRES_PASSWORD` | obrigatórias  | Banco, usuário e senha criados pelo Docker Compose                                           |

Cada resposta traz o cabeçalho `X-Request-Id`, que identifica a requisição nos logs. Senhas, cookies e o cabeçalho `Authorization` aparecem como `[Redacted]`.

A API valida as variáveis ao iniciar e encerra com uma mensagem de erro se algum valor for inválido. O `.env` não é versionado.

## Banco de dados local

O PostgreSQL roda em um contêiner. A API e os testes exigem que ele esteja ligado:

```bash
docker compose up -d --wait
```

Os testes criam e usam um banco separado, com o final `_test`, e não alteram os dados de desenvolvimento.

Para parar o banco sem perder os dados:

```bash
docker compose down
```

O nome do banco, o usuário e a senha são aplicados somente na primeira inicialização. Os dados ficam em um volume do Docker; `docker compose down -v` apaga o volume e **todos os dados**.

## Scripts

| Comando                        | Função                                                   |
| ------------------------------ | -------------------------------------------------------- |
| `npm run dev`                  | Inicia a API e reinicia a cada alteração                 |
| `npm test`                     | Executa os testes                                        |
| `npm run lint`                 | Procura problemas no código                              |
| `npm run format`               | Corrige a formatação                                     |
| `npm run format:check`         | Verifica a formatação sem alterar arquivos               |
| `npm run typecheck`            | Verifica os tipos                                        |
| `npm run db:migrate`           | Aplica as migrations no banco local e cria novas         |
| `npm run db:generate`          | Gera o código do Prisma; repita ao mudar o esquema       |
| `npm run admin:create`         | Cria o Admin principal, perguntando nome, e-mail e senha |
| `npm run admin:reset-password` | Define uma nova senha para o Admin principal             |
| `npm run build`                | Compila o código para `dist/`                            |
| `npm start`                    | Executa a versão compilada; exige o build antes          |

## Estrutura

```text
├── .github/workflows/   # CI
├── .husky/              # Hooks do Git
├── docs/                # Requisitos, arquitetura e planejamento
├── prisma/              # Esquema e migrations do banco de dados
├── src/
│   ├── app.ts           # Aplicação Express e rotas
│   ├── audit/           # Registro da auditoria
│   ├── server.ts        # Inicialização do servidor
│   ├── database/        # Conexão com o banco
│   ├── docs/            # Documentação OpenAPI e Swagger UI
│   ├── generated/       # Código gerado pelo Prisma, fora do Git
│   └── shared/          # Configuração, erros e middlewares compartilhados
├── test/                # Testes da API
├── compose.yaml         # PostgreSQL local
└── prisma.config.ts     # Configuração do Prisma
```

## Contribuição

O desenvolvimento usa branches curtas, Pull Requests e [Conventional Commits](https://www.conventionalcommits.org/pt-br/). Os hooks verificam o código e a mensagem a cada commit, e o CI repete as verificações do código em cada Pull Request.

## Frontend

A interface fica no repositório [gestao_de_compras_frontend](https://github.com/vivianeaguiarc/gestao_de_compras_frontend) e roda em <http://localhost:3001>. Para que o navegador possa chamar a API, inclua no `.env` da API:

```bash
CORS_ORIGINS=http://localhost:3001
```

## Documentação

- [Requisitos](docs/SRS.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Modelo de dados](docs/DATABASE_SCHEMA.md)
- [Plano de desenvolvimento](docs/DEVELOPMENT_PLAN.md)
