# Gestão de Compras API

[![CI](https://github.com/vivianeaguiarc/gestao_de_compras_api/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/vivianeaguiarc/gestao_de_compras_api/actions/workflows/ci.yml)

API do Gestão de Compras, uma aplicação web para registrar compras de supermercado, acompanhar gastos por período e comparar preços entre estabelecimentos.

## Situação do projeto

Em desenvolvimento. A base técnica está pronta, e as funcionalidades de negócio ainda serão implementadas.

**Disponível hoje**

- Servidor Express com a rota `GET /health`
- Testes automatizados da API
- Verificações de qualidade a cada commit e no CI

**Planejado para o MVP**

- Usuários, autenticação e permissões
- Cadastro de produtos e supermercados
- Registro manual de compras, com itens e formas de pagamento
- Registro informativo de Pix, separado das compras
- Importação de NFC-e por QR Code, sujeita a uma prova de conceito
- Painel, relatórios, notificações e exportação em PDF e Excel

## Tecnologias

| Em uso                  | Planejadas |
| ----------------------- | ---------- |
| Node.js e TypeScript    | PostgreSQL |
| Express e Zod           | Prisma     |
| Jest e Supertest        | Pino       |
| ESLint e Prettier       | Swagger    |
| Husky, lint-staged e CI |            |

## Como executar

Pré-requisitos: [Node.js](https://nodejs.org/) 26 ou superior e Git.

```bash
git clone https://github.com/vivianeaguiarc/gestao_de_compras_api.git
cd gestao_de_compras_api
npm ci
npm run dev
```

Acesse <http://localhost:3000/health>. A resposta esperada é:

```json
{ "status": "ok" }
```

## Configuração

A API funciona sem configuração adicional. Para mudar os valores padrão, copie o `.env.example` para `.env` e edite-o:

```bash
cp .env.example .env
```

| Variável | Padrão | Função                                |
| -------- | ------ | ------------------------------------- |
| `PORT`   | `3000` | Porta em que a API recebe requisições |

A API valida as variáveis ao iniciar e encerra com uma mensagem de erro se algum valor for inválido. O `.env` não é versionado.

## Banco de dados local

O PostgreSQL roda em um contêiner e exige o [Docker](https://www.docker.com/products/docker-desktop/). A API ainda não se conecta a ele.

1. Crie o `.env`, como descrito em [Configuração](#configuração), e troque o valor de `POSTGRES_PASSWORD`.
2. Inicie o banco:

```bash
docker compose up -d --wait
```

Para parar o banco sem perder os dados:

```bash
docker compose down
```

O nome do banco, o usuário e a senha são aplicados somente na primeira inicialização. Os dados ficam em um volume do Docker; `docker compose down -v` apaga o volume e **todos os dados**.

## Scripts

| Comando                | Função                                          |
| ---------------------- | ----------------------------------------------- |
| `npm run dev`          | Inicia a API e reinicia a cada alteração        |
| `npm test`             | Executa os testes                               |
| `npm run lint`         | Procura problemas no código                     |
| `npm run format`       | Corrige a formatação                            |
| `npm run format:check` | Verifica a formatação sem alterar arquivos      |
| `npm run typecheck`    | Verifica os tipos                               |
| `npm run build`        | Compila o código para `dist/`                   |
| `npm start`            | Executa a versão compilada; exige o build antes |

## Estrutura

```text
├── .github/workflows/   # CI
├── .husky/              # Hooks do Git
├── docs/                # Requisitos, arquitetura e planejamento
├── src/
│   ├── app.ts           # Aplicação Express e rotas
│   ├── server.ts        # Inicialização do servidor
│   └── shared/          # Recursos compartilhados, como a configuração
├── test/                # Testes da API
└── compose.yaml         # PostgreSQL local
```

## Contribuição

O desenvolvimento usa branches curtas, Pull Requests e [Conventional Commits](https://www.conventionalcommits.org/pt-br/). Os hooks verificam o código e a mensagem a cada commit, e o CI repete as verificações do código em cada Pull Request.

## Documentação

- [Requisitos](docs/SRS.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Modelo de dados](docs/DATABASE_SCHEMA.md)
- [Plano de desenvolvimento](docs/DEVELOPMENT_PLAN.md)
