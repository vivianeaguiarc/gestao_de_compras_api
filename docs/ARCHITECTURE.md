# Architecture — Gestão de Compras

> Documento de arquitetura do MVP. Complementa `SRS.md`, que é a fonte de verdade dos requisitos e regras de negócio.

## 1. Visão geral

O Gestão de Compras é uma aplicação web responsiva para registrar compras de supermercado e transações PIX, consultar históricos, acompanhar indicadores e exportar relatórios.

A aplicação será acessível pela internet em computadores e dispositivos móveis. O MVP exige conexão com a internet e não oferecerá modo offline nem aplicativos nativos.

### 1.1 Arquitetura em alto nível

```mermaid
flowchart LR
    U[Usuário / Navegador] --> W[Frontend Next.js]
    W -->|HTTPS / API REST| A[Backend Express]
    A --> D[(PostgreSQL)]
    A --> E[Serviço externo de e-mail]
    A --> F[Serviços de consulta NFC-e por UF]
```

O frontend e o backend serão aplicações separadas. O backend será um monólito modular, com um único banco PostgreSQL no MVP.

## 2. Decisões arquiteturais

- Backend: Node.js, TypeScript e Express. O Express substituiu o NestJS, previsto inicialmente, para manter o fluxo da requisição explícito e favorecer o aprendizado; em troca, a organização e as configurações ficam sob responsabilidade do projeto.
- Frontend: Next.js, React e TypeScript.
- Banco de dados: PostgreSQL.
- ORM: Prisma.
- Comunicação: API REST sobre HTTPS, documentada com Swagger/OpenAPI.
- Arquitetura: monólito modular no backend; frontend separado.
- Repositórios Git independentes, sem monorepo:
  - `gestao_de_compras_api`
  - `gestao_de_compras_frontend`
- Não utilizar microsserviços nem Redis no MVP.
- Hospedar frontend, backend e banco em serviços gerenciados separados.

## 3. Organização do backend

Os módulos serão organizados por domínio. Estrutura inicial prevista:

```text
gestao_de_compras_api/
├── src/
│   ├── audit/
│   ├── auth/
│   ├── users/
│   ├── purchases/
│   ├── products/
│   ├── supermarkets/
│   ├── pix/
│   ├── fiscal/
│   ├── reports/
│   ├── notifications/
│   ├── database/
│   └── shared/
├── prisma/
├── test/
├── docs/
├── .env.example
└── README.md
```

Dentro dos módulos, começar com uma estrutura simples — rotas, `Controller`, `Service` e schemas Zod. Criar `Repository`, `Entity`, interfaces ou abstrações adicionais somente quando houver benefício concreto de organização, teste ou isolamento. Não aplicar camadas por formalidade.

### 3.1 Responsabilidades

- **Rotas:** associam endereços e métodos HTTP aos middlewares e controllers.
- **Middleware:** trata etapas comuns da requisição, como autenticação, permissão, validação e erros.
- **Controller:** recebe a requisição já validada, delega o trabalho ao service e monta a resposta HTTP.
- **Service:** coordena casos de uso e regras de negócio.
- **Schema Zod:** define e valida os dados de entrada; os tipos TypeScript são derivados dele.
- **Prisma:** acesso ao PostgreSQL e transações.
- **Repository:** opcional; introduzir quando reduzir acoplamento ou concentrar consultas complexas.
- **Shared:** recursos realmente compartilhados, como middlewares, tratamento de erros e configuração.

## 4. Organização do frontend

```text
gestao_de_compras_frontend/
├── src/
│   ├── app/
│   ├── components/
│   ├── features/
│   ├── services/
│   ├── hooks/
│   ├── lib/
│   └── types/
├── public/
├── .env.example
└── README.md
```

A estrutura será refinada durante a implementação, evitando criar diretórios sem necessidade. As chamadas HTTP utilizarão `fetch` nativo, centralizado em `src/services/`; Axios não será utilizado no MVP.

## 5. Stack e bibliotecas aprovadas

| Área | Tecnologia |
|---|---|
| Backend | Node.js, TypeScript, Express |
| Frontend | Next.js, React, TypeScript |
| Banco / ORM | PostgreSQL, Prisma |
| UI | Tailwind CSS, shadcn/ui |
| Gráficos | Recharts |
| QR Code no navegador | html5-qrcode |
| PDF | PDFKit (backend) |
| Excel | ExcelJS (backend) |
| Testes backend | Jest, Supertest |
| API docs | Swagger/OpenAPI, swagger-ui-express |
| Configuração | Variáveis de ambiente validadas com Zod |
| Validação | Zod |
| Logs técnicos | Pino |
| CI | GitHub Actions |

Para qualidade de código nos dois repositórios: ESLint, Prettier, `eslint-config-prettier`, Husky, `lint-staged` e `git-commit-msg-linter`.

## 6. Autenticação e autorização

- Autenticação por token de sessão aleatório (32 bytes) em cookie `HttpOnly`, com o hash SHA-256 guardado no banco. O JWT foi descartado em 17/12/2026: como a sessão é consultada e atualizada no banco a cada requisição, por causa da inatividade e da revogação, ele não traria vantagem e exigiria uma chave secreta e a validação da assinatura.
- Cookie `Secure` em produção e política `SameSite` adequada à implantação.
- Não armazenar o token em `localStorage`.
- Cookie `session` com `HttpOnly`, `SameSite=Strict`, `Path=/` e sem `Max-Age`; `Secure` quando `NODE_ENV=production`.
- Sessão válida enquanto houver uso nos últimos 7 minutos, com limite absoluto de 8 horas após o login.
- Login com mensagem única ("E-mail ou senha inválidos.") e tempo de resposta semelhante para e-mail inexistente, senha errada e usuário desativado.
- Sessões persistidas no PostgreSQL, com hash do token/sessão armazenado no banco.
- Expiração após sete minutos de inatividade.
- Requisições protegidas validam a sessão no backend; logout revoga a sessão.
- O backend é a autoridade para autenticação, autorização e regras de acesso.
- CORS liberado somente para as origens de `CORS_ORIGINS`, com envio do cookie; vazio por padrão.
- Proteção CSRF por verificação do cabeçalho `Origin` em `POST`, `PUT`, `PATCH` e `DELETE`: aceita a própria API e as origens de `CORS_ORIGINS`, recusa as demais com 403 e aceita requisições sem `Origin`, que não vêm de navegador. Soma-se ao cookie `SameSite=Strict`.
- Limite de 10 tentativas de login erradas a cada 15 minutos por IP, sem contar logins certos, com resposta 429 e `Retry-After`. Sem bloqueio por conta. Contagem em memória, adequada a um único servidor.
- Um Admin principal e até quatro usuários comuns ativos. O painel não permitirá criar outros Admins.
- O Admin principal é criado pelo comando `npm run admin:create`, no terminal, com a senha digitada sem aparecer na tela.
- Se o Admin esquecer a senha, `npm run admin:reset-password` define uma nova da mesma forma. Quem executa já tem acesso ao servidor e ao banco, por isso a troca no próximo acesso não é exigida. As sessões abertas do Admin são revogadas e a ação é auditada como ação do sistema.
- Senhas com 12 a 128 caracteres, sem exigência de combinações de caracteres. Hash com Argon2id do próprio Node (`crypto.argon2`), com os parâmetros mínimos da OWASP (19 MiB, 2 passadas, paralelismo 1) e salt aleatório, guardado no formato PHC.
- Usuário comum atua somente sobre seus próprios registros; Admin pode atuar sobre todos.
- Permissão por papel com o middleware `requireRole`, depois do `authenticate`. A recusa responde 403 e é auditada como `ACCESS_DENIED`.
- Gestão de usuários exclusiva do Admin: cadastrar, listar, desativar e reativar. A desativação encerra todas as sessões do usuário; o Admin principal não pode ser desativado. A senha inicial é definida pelo Admin, e o usuário é obrigado a trocá-la no primeiro acesso.
- Troca da própria senha em `POST /auth/change-password`: exige a senha atual, tem o mesmo limite de tentativas do login e encerra as outras sessões do usuário.
- Enquanto `mustChangePassword` for verdadeiro, o usuário só acessa `/auth/me`, `/auth/change-password` e `/auth/logout`; as demais rotas respondem 403 `PASSWORD_CHANGE_REQUIRED`.
- Até existir a recuperação por e-mail, o Admin redefine a senha de quem a esqueceu em `POST /users/:id/password`, o que encerra as sessões do usuário e exige nova troca.
- Catálogo de produtos (`/products`): todo usuário ativo consulta e cadastra; edição, desativação, reativação e exclusão são de quem cadastrou (`createdById`) ou do Admin, com auditoria. A regra fica no serviço, na função `requireOwnerOrAdmin`, porque depende do autor do registro.
- Supermercados (`/supermarkets`): mesmas operações e permissões dos produtos. O CNPJ é opcional, conferido pelos dígitos verificadores e guardado sem pontuação.
- Compras (`/purchases`): todo usuário ativo registra e consulta as de todos. Valores e quantidades trafegam no JSON como texto com ponto decimal, porque um número viraria `float`. As divergências de total são calculadas na leitura (`warnings`), e não gravadas. A lista é paginada, com 20 compras por página e filtro por período e situação. Editar, cancelar e reativar são de quem registrou ou do Admin, com a compra travada (`FOR UPDATE`) durante a alteração. A edição substitui itens e pagamentos; os anteriores ficam na auditoria.

Os detalhes de renovação da sessão, CSRF, CORS e proteção contra abuso de login serão especificados durante a implementação de autenticação, sem enfraquecer as regras acima.

## 7. Persistência e convenções de dados

- UUID como identificador das entidades principais.
- Valores monetários: PostgreSQL `DECIMAL(12,2)` e Prisma `Decimal`; nunca `FLOAT` ou `DOUBLE` para dinheiro.
- Quantidades: `DECIMAL(12,3)` e Prisma `Decimal`.
- Datas de negócio de compras e PIX: `DATE`.
- Timestamps técnicos: `TIMESTAMPTZ`, armazenados em UTC e apresentados no fuso `America/Sao_Paulo`.
- Dados fiscais originais estruturados: JSON no PostgreSQL, além dos campos normalizados necessários.
- Chave de acesso fiscal única quando informada.
- CNPJ único quando informado.
- Preservar histórico: cancelamento/desativação lógica, sem exclusões físicas destrutivas no fluxo normal.
- Usar chaves estrangeiras, restrições `UNIQUE` e índices justificados pelos padrões de consulta.
- Operações que alterem dados e sua auditoria devem usar transação quando aplicável.

## 8. Domínios e entidades principais

- **User:** usuários, perfil, estado ativo e credenciais.
- **Session:** sessões autenticadas e expiração por inatividade.
- **PasswordResetToken:** recuperação de senha com token armazenado como hash, validade limitada e uso único.
- **Supermarket:** supermercados cadastrados.
- **Product:** catálogo padronizado de produtos.
- **Purchase:** nota/compra, supermercado, autor, data, totais, chave fiscal e dados fiscais originais.
- **PurchaseItem:** itens da compra, descrição fiscal original e associação opcional a produto padronizado.
- **PurchasePayment:** formas e valores de pagamento associados à compra.
- **PixTransaction:** PIX independente das compras.
- **AuditLog:** histórico permanente de operações relevantes.
- **Notification / NotificationRecipient:** notificações e estado de leitura por usuário.

O detalhamento de atributos, relacionamentos e pendências está em `DATABASE_SCHEMA.md`.

## 9. Validação, erros, logs e auditoria

- Documentar cada rota em `src/docs/openapi.ts`, no mesmo PR que a criar; os schemas de entrada e saída são gerados dos schemas Zod com `z.toJSONSchema()`. Um teste falha se houver rota sem documentação.

- Utilizar schemas Zod, aplicados por middleware, para validar entradas.
- Retornar códigos e formatos HTTP coerentes por meio de um middleware central de erros.
- Utilizar Pino para os logs técnicos.
- Não registrar senhas, tokens, segredos ou dados sensíveis desnecessários nos logs técnicos.
- Logs técnicos não substituem a auditoria de negócio.
- Auditoria registra operações relevantes, autor quando conhecido, entidade, ação, data/hora e valores anteriores/novos quando aplicável.

Todo erro da API usa o mesmo formato. `details` aparece apenas em erros de validação:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados inválidos.",
    "details": [{ "field": "email", "message": "Formato do endereço de e-mail inválido" }]
  }
}
```

- Erros esperados usam a classe `AppError`, com status HTTP, código e mensagem.
- Erros inesperados respondem 500 com mensagem genérica; os detalhes ficam só no log do servidor.
- Cada requisição recebe um ID, registrado no log e devolvido no cabeçalho `X-Request-Id`.
- O logger oculta senhas, hashes de senha, cookies e o cabeçalho `Authorization`; o corpo das requisições não é registrado.

## 10. Integração fiscal NFC-e

- No MVP, a importação por QR Code será limitada à NFC-e, modelo 65.
- A leitura do QR Code ocorrerá no navegador; consulta, interpretação e validação ocorrerão no backend.
- O módulo `fiscal` isola a consulta e a interpretação fiscal das regras de compras.
- A integração poderá utilizar adaptadores por UF e versão de QR Code, conforme a viabilidade técnica comprovada.
- Os dados identificados serão apresentados ao usuário para conferência; a compra só será salva após confirmação.
- Falha na consulta fiscal não impede lançamento manual.
- Não armazenar imagem ou PDF original da nota no MVP.
- Realizar uma prova técnica antes de implementar a integração completa. A abrangência nacional é objetivo, mas depende de validação por UF, versão e disponibilidade dos serviços.

## 11. Integrações e exportações

- E-mail: integração com serviço externo isolada no backend. Provedor será escolhido posteriormente.
- PDF e Excel: geração no backend com PDFKit e ExcelJS; frontend solicita e disponibiliza os arquivos.
- Serviços fiscais externos: isolados no módulo `fiscal`.

## 12. Segurança, operação e desempenho

- HTTPS em produção.
- Hash seguro de senhas.
- Segredos fora do código, por variáveis de ambiente; `.env` no `.gitignore` e `.env.example` sem segredos.
- Validar configuração necessária durante a inicialização.
- Backups diários, cópia separada do banco, retenção mínima de 30 dias e restauração testada.
- Consultas e telas comuns: objetivo de até dois segundos em condições normais; lançamento manual: até dois segundos. Consulta fiscal depende de serviço externo.
- Navegadores-alvo: versões atuais de Chrome, Edge, Firefox e Safari.
- Interface responsiva; câmera para QR Code via navegador.

## 13. Testes e integração contínua

- Backend: testes unitários, testes de integração e testes E2E de API com Jest e Supertest.
- Frontend: testes relevantes de componentes e comportamentos, além de lint e verificação de tipos. Os testes de componentes usam Vitest e Testing Library, com `jsdom`.
- Playwright fica fora do MVP.
- Não perseguir 100% de cobertura artificial; priorizar regras de negócio e fluxos críticos.
- GitHub Actions nos dois repositórios: instalação, lint, typecheck e testes em Pull Requests.
- Deploy inicialmente controlado, não automático a cada commit.

## 14. Pendências técnicas a detalhar

1. Prova técnica de consulta NFC-e por UF e versão do QR Code; validar a abrangência nacional.
2. Provedor de e-mail e fornecedores de hospedagem.
3. Configuração final de CORS, CSRF e cookies conforme domínios de produção.
4. Proteções proporcionais contra abuso de login.
5. Enums definitivos e transições de status.
6. Regras de desconto/acréscimo no cabeçalho e nos itens.
7. Unidades, conversões e critérios de comparação de apresentações.
8. Índices, paginação e limites de exportação.
9. Restauração de backup e procedimento operacional.
10. Retenção, proteção e questões legais relacionadas aos dados armazenados.
11. Prazo e fluxo detalhado de recuperação de senha.
12. Tratamento de auditoria em operações sem usuário autenticado.

## 15. Princípios

- Preferir a solução mais simples que atenda aos requisitos.
- Manter regras de negócio no backend.
- Preservar histórico e rastreabilidade.
- Isolar integrações externas.
- Escrever código explícito, testável e compreensível.
- Evitar abstrações e infraestrutura desnecessárias para o MVP.
- Cada decisão técnica deve ser compreendida e justificável pelo desenvolvedor.
