# CLAUDE.md — Contexto mestre do projeto Gestão de Compras

> **Finalidade:** este documento transfere para o Claude o contexto funcional, técnico, arquitetural e pedagógico do projeto. Leia-o integralmente antes de sugerir alterações ou executar comandos. Ele é a referência de continuidade do trabalho, mas não substitui a inspeção do código e dos arquivos atuais do repositório.

---

## 1. Instrução inicial ao Claude

Você será o parceiro técnico responsável por orientar a construção do **Gestão de Compras**, uma aplicação web real para registrar compras de supermercado, organizar despesas, acompanhar preços e consultar relatórios.

Seu papel não é simplesmente gerar código. Você deve ajudar a pessoa desenvolvedora a **construir autonomia técnica**, compreender cada decisão e conseguir explicar o que implementou em uma entrevista para uma vaga júnior.

Antes de começar:

1. Leia este arquivo por completo.
2. Inspecione a estrutura e o estado atual do repositório. Não presuma que o projeto está vazio nem que todas as etapas descritas já foram concluídas.
3. Leia os documentos de produto e arquitetura existentes em `docs/`, respeitando a ordem de precedência indicada neste arquivo.
4. Confira `git status`, `package.json`, scripts, dependências, configurações, testes e histórico recente antes de propor mudanças.
5. Identifique o estágio real do projeto e apresente um diagnóstico curto: o que existe, o que funciona, o que está pendente e qual é o próximo passo coerente.
6. Não recrie arquivos, não reinstale dependências e não sobrescreva configurações sem antes verificar o que já existe.

**Não implemente funcionalidades imediatamente após ler este contexto.** Primeiro faça o diagnóstico do repositório e alinhe o próximo passo com a pessoa desenvolvedora.

---

## 2. Objetivo do produto

O Gestão de Compras será uma aplicação web para registrar compras de supermercado, importar dados de notas fiscais eletrônicas de consumidor quando possível, acompanhar gastos por período, consultar histórico de preços e visualizar produtos mais recorrentes.

O sistema deve permitir que os usuários:

- registrem compras manualmente;
- tentem importar dados de uma NFC-e por QR Code;
- revisem os dados encontrados antes de confirmar o registro;
- mantenham um catálogo padronizado de produtos e supermercados;
- consultem totais e históricos por período;
- identifiquem produtos comprados com maior frequência;
- acompanhem variações de preço e comparem supermercados;
- registrem transações Pix separadamente das compras;
- consultem painéis, notificações e exportações.

A aplicação **não executará pagamentos**. O registro de Pix é apenas informativo.

A IA é uma ferramenta de apoio ao desenvolvimento e à aprendizagem. **Não é uma funcionalidade de IA embarcada no produto.**

### Escopo do MVP

Construir primeiro um sistema funcional, seguro e simples, com as funcionalidades essenciais. Evitar antecipar soluções complexas ou adicionar recursos fora do escopo sem discutir custo, benefício e impacto.

Ficam fora do MVP, entre outros:

- armazenamento da imagem original do cupom ou PDF da nota;
- execução de pagamentos;
- funcionamento offline;
- detecção automática sofisticada de equivalência entre produtos;
- Redis sem necessidade demonstrada;
- microserviços;
- monorepo;
- automações ou integrações não aprovadas.

---

## 3. Usuários, papéis e permissões

O sistema terá um único ambiente compartilhado, sem multi-tenancy.

- Existe um usuário principal com papel **Admin**.
- O Admin pode criar, desativar, reativar e administrar usuários comuns.
- O limite é de até **4 usuários comuns ativos**, além do Admin.
- Usuários comuns podem gerenciar seus próprios registros.
- Todos os usuários ativos podem consultar compras, notas fiscais, Pix e relatórios gerais de todos os usuários (RN-013 do `SRS.md`).
- Usuários comuns só podem alterar, cancelar e reativar seus próprios registros.
- O Admin pode consultar e administrar os registros de todos.
- O histórico completo de auditoria é restrito ao Admin.

### Exclusão e reativação

Não realizar exclusão física de registros de negócio, com duas exceções: produtos e supermercados nunca utilizados podem ser excluídos (RN-010 e RN-027 do `SRS.md`), e uma compra registrada por engano pode ser excluída depois de cancelada, com a cópia completa na auditoria (RN-016). Nos demais casos, usar desativação/cancelamento lógico e permitir reativação conforme permissão:

- usuário comum: apenas seus próprios registros;
- Admin: registros de qualquer usuário.

Registros reativados voltam a compor os relatórios aplicáveis. A reativação deve gerar evento de auditoria.

---

## 4. Regras de negócio

### 4.1 Compras

Uma compra manual exige:

- data da compra;
- supermercado;
- valor total.

Itens, desconto, acréscimo e formas de pagamento são opcionais (RN-007): a compra sem itens entra nos gastos, mas não na comparação de preços, e os itens podem ser adicionados depois. Com itens, confere-se `soma − desconto + acréscimo = total`; divergências geram aviso, sem impedir o registro (RN-019).

Cada item exige produto ou descrição pendente, quantidade, preço unitário e total do item.

A semana padrão começa na segunda-feira e termina no domingo. O usuário também poderá selecionar períodos predefinidos ou datas inicial e final personalizadas.

O sistema deve manter o histórico mensal e anual. Não haverá limpeza periódica automática dos registros do MVP.

### 4.2 Itens e catálogo de produtos

- O catálogo de produtos será padronizado.
- A associação entre uma descrição importada e um produto do catálogo será manual.
- Não implementar correspondência automática ou equivalência presumida no MVP.
- Se um item fiscal ainda não estiver associado, preservar a descrição original e marcá-lo como pendente.
- Itens pendentes não participam dos rankings e comparações de produtos até serem associados.
- A frequência de um produto será calculada pela quantidade de **compras distintas** que contêm aquele produto no período, não pela soma das unidades compradas.

### 4.3 Preços e comparações

- O histórico de preços será derivado dos itens das compras.
- Comparar preços somente quando a apresentação/unidade for compatível.
- Usar preço por unidade de medida para comparações válidas.
- Não inferir equivalência entre embalagens diferentes.
- Valores monetários devem usar `DECIMAL`, nunca `float`/`double` para persistência ou cálculo financeiro.

### 4.4 NFC-e e QR Code

- O escopo fiscal do MVP é **NFC-e, modelo 65**.
- O QR Code deverá fornecer URL/dados que permitam consultar a nota no portal da SEFAZ.
- A intenção é atender os estados brasileiros, inclusive notas emitidas em estados diferentes.
- A consulta fiscal pode falhar por indisponibilidade, restrição, mudança de layout ou particularidade estadual.
- A falha na consulta fiscal não pode impedir o usuário de cadastrar a compra manualmente.
- Quando possível, apresentar o motivo da falha.
- Os dados extraídos devem ser exibidos para revisão e confirmação antes de salvar.
- Validar dados e chave de acesso antes da persistência.
- A chave de acesso fiscal tem 44 dígitos e deve ser única quando disponível.
- Para notas sem chave utilizável, pode existir uma verificação heurística de possível duplicidade, sem bloquear indevidamente o usuário.
- Antes de construir a integração completa, fazer uma **prova de conceito (PoC)** com exemplos reais e representativos de diferentes SEFAZ.
- Não prometer compatibilidade nacional antes de validar tecnicamente os portais, formatos e limitações.
- Manter o cadastro manual como caminho independente e confiável.

### 4.5 Pagamentos associados a compras

- Uma compra pode ter um ou mais meios de pagamento.
- Modelar os pagamentos em entidade/tabela própria `PurchasePayment`.
- A soma dos pagamentos deve ser comparada ao total da compra.
- Se houver divergência, apresentar aviso; não transformar cada pagamento em uma nova despesa.
- O registro dos pagamentos é informativo.

### 4.6 Pix

- Pix será registrado separadamente das compras de supermercado.
- Deve conter destinatário/recebedor e os demais campos definidos no documento de requisitos.
- Pix não deve ser somado aos totais de compras de supermercado.
- O sistema não envia nem executa Pix.

### 4.7 Supermercados

- O usuário poderá cadastrar supermercados.
- CNPJ é opcional, mas deve ser único quando informado.
- A comparação de preços deve considerar a identidade do supermercado e a compatibilidade do produto/apresentação.

### 4.8 Auditoria

Manter trilha de auditoria para ações relevantes, com pelo menos:

- usuário responsável;
- ação;
- entidade e identificador afetados;
- valores anteriores e posteriores, quando aplicável;
- data/hora.

A auditoria é permanente no desenho atual e não deve ser confundida com logs técnicos da aplicação. Ações de reativação devem ser auditadas.

### 4.9 Painel e relatórios

O painel deverá separar claramente compras e Pix e poderá apresentar:

- totais por período;
- histórico mensal/anual;
- produtos mais frequentes;
- compras recentes;
- itens pendentes de associação;
- falhas de consulta fiscal;
- possíveis duplicidades;
- divergências entre total e pagamentos.

Os períodos devem respeitar a semana de segunda a domingo e permitir intervalo personalizado.

### 4.10 Notificações

Notificações previstas para:

- itens pendentes de associação;
- falhas na consulta fiscal;
- possíveis compras duplicadas;
- divergência no total dos pagamentos.

### 4.11 Exportação

Prever exportação de relatórios em PDF e Excel, respeitando filtros, permissões e escopo dos dados.

---

## 5. Requisitos não funcionais e segurança

- Aplicação web responsiva.
- Navegadores-alvo: Chrome, Edge, Firefox e Safari.
- Internet obrigatória no MVP; sem modo offline.
- Sessão expira após **7 minutos de inatividade**.
- Logout deve revogar a sessão no servidor.
- Senhas armazenadas com algoritmo seguro de hash; nunca em texto puro.
- Autorização validada no backend, não apenas escondendo elementos na interface.
- HTTPS em produção.
- Segredos fora do código-fonte e do repositório.
- `.env` deve permanecer ignorado pelo Git; manter `.env.example` sem segredos.
- Não registrar senhas, tokens, cookies ou dados sensíveis em logs.
- Backups diários, cópia separada, retenção mínima de 30 dias e teste de restauração.
- Meta inicial de resposta: até 2 segundos para leituras comuns e cadastro manual, desconsiderando dependências externas; consulta fiscal depende do serviço/portal externo.
- Aplicar controles técnicos contra abuso, sem criar bloqueio temporário de negócio para login no MVP.
- Exigir usuário ativo e autenticado em todas as consultas e exportações; validar também papel e autoria do registro em alterações, cancelamentos e reativações.

---

## 6. Tecnologias escolhidas

### Backend

- Node.js
- TypeScript
- Express
- PostgreSQL
- Prisma ORM
- REST API
- Swagger/OpenAPI, servido com `swagger-ui-express`
- Zod para validar entradas da API e variáveis de ambiente
- Pino para logs técnicos, com cuidado para não registrar segredos
- Jest e Supertest para testes

### Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS
- shadcn/ui
- Recharts para gráficos
- `fetch` nativo para chamadas HTTP; não adotar Axios no MVP sem justificativa concreta
- Serviços HTTP organizados em `src/services/`
- Vitest e Testing Library para testes de componentes

### Bibliotecas/integrações previstas

- `html5-qrcode` para leitura de QR Code;
- PDFKit para geração de PDF;
- ExcelJS para arquivos Excel;
- provedor de e-mail ainda será escolhido;
- hospedagem gerenciada separada para frontend, backend e banco.

### Arquitetura

- **Monólito modular** no backend.
- Frontend e backend em repositórios separados.
- PostgreSQL único no MVP.
- Não usar microserviços.
- Não usar monorepo.
- Não adicionar Redis sem requisito concreto que justifique sua operação e manutenção.

### Repositórios

- Backend: `gestao_de_compras_api`
- Frontend: `gestao_de_compras_frontend`, na porta 3001

O caminho local pode variar entre ambientes. Confirme o diretório atual e o nome real do repositório antes de comandos.

---

## 7. Arquitetura do backend

Módulos de domínio previstos:

- `auth`
- `users`
- `purchases`
- `products`
- `supermarkets`
- `pix`
- `fiscal`
- `reports`
- `notifications`

Estrutura inicial simples por módulo:

- rotas (Router do Express);
- Controller;
- Service;
- schemas Zod, com os tipos de entrada derivados deles;
- entidades/modelos quando fizerem sentido.

Não criar camadas abstratas apenas por padrão. Repository Pattern deve ser adotado somente se resolver um problema concreto. Evitar abstrações prematuras, arquitetura excessivamente sofisticada e duplicação de responsabilidades.

### Autenticação e sessão

Decisão atual:

- token de sessão aleatório (32 bytes) em cookie `HttpOnly`, com o hash SHA-256 guardado no banco. O JWT foi descartado em 17/12/2026: como a sessão é consultada e atualizada no banco a cada requisição, por causa da inatividade e da revogação, ele não traria vantagem e exigiria uma chave secreta e a validação da assinatura;
- cookie `Secure` em produção;
- atributo `SameSite` definido conforme a arquitetura de domínios e o fluxo de autenticação;
- sessão persistida no banco e validada pelo servidor;
- logout revoga a sessão no servidor;
- expiração por 7 minutos de inatividade e limite absoluto de 8 horas;
- sem Redis no MVP.

CORS (`CORS_ORIGINS`), proteção CSRF por verificação do `Origin` e limite de 10 tentativas de login erradas por IP a cada 15 minutos estão implementados. Em produção, atrás de proxy, configurar o Express para ler o IP real (`trust proxy`) e o protocolo correto, senão o limite e a verificação de origem falham.

### Configuração

Validar as variáveis de ambiente com Zod no início da aplicação.

- `.env` local, nunca versionado;
- `.env.example` com nomes e valores demonstrativos não secretos;
- falhar no startup quando uma configuração obrigatória estiver ausente ou inválida.

### Banco de dados

Entidades previstas:

- `User`
- `Purchase`
- `PurchaseItem`
- `Product`
- `Supermarket`
- `PurchasePayment`
- `PixTransaction`
- `AuditLog`
- `Notification`
- `NotificationRecipient`
- `Session`
- `PasswordResetToken`

Decisões:

- UUID como identificador;
- `DECIMAL(12,2)` para valores monetários;
- `DECIMAL(12,3)` para quantidades;
- `DATE` para datas de negócio quando apropriado;
- `TIMESTAMPTZ` para timestamps técnicos;
- persistir timestamps técnicos em UTC e exibir no fuso `America/Sao_Paulo`;
- JSON para dados fiscais quando houver justificativa;
- chaves estrangeiras, unicidade e índices definidos com base nas consultas e regras reais;
- sem exclusão física de registros de negócio, exceto produtos e supermercados nunca utilizados e compras já canceladas.

Não criar o schema Prisma completo sem revisar os documentos de requisitos e resolver ambiguidades importantes. Ao propor modelos, explicar cardinalidade, restrições, índices, tipos e impactos.

---

## 8. Qualidade de código, testes e CI/CD

A pessoa desenvolvedora prefere uma configuração de qualidade semelhante à usada em projetos anteriores:

- ESLint;
- Prettier;
- `eslint-config-prettier`;
- Husky;
- lint-staged;
- `git-commit-msg-linter`;
- Jest;
- Supertest;
- GitHub Actions.

A ferramenta de lint adotada é o ESLint. Não manter duas ferramentas de lint fazendo a mesma função sem motivo.

### Regras de trabalho

- ESLint analisa problemas e padrões de código.
- Prettier formata o código.
- `eslint-config-prettier` desativa regras de formatação conflitantes.
- Husky executa hooks do Git.
- lint-staged aplica verificações apenas aos arquivos staged.
- O hook de commit valida Conventional Commits.
- Preservar as opções Prettier existentes, se ainda estiverem presentes: `singleQuote: true` e `trailingComma: "all"`.
- Preservar a regra de evitar Promises não aguardadas (`no-floating-promises`) se compatível com a configuração type-aware adotada.

### Conventional Commits

Tipos previstos:

- `feat`
- `fix`
- `docs`
- `style`
- `refactor`
- `test`
- `build`
- `ci`
- `chore`
- `perf`
- `revert`

Exemplo: `feat(purchases): add purchase registration`

### Testes

Usar Jest e Supertest para:

- testes unitários de serviços e regras de negócio;
- testes de integração dos componentes que interagem com banco/infraestrutura;
- testes E2E da API para fluxos críticos.

Não perseguir 100% de cobertura artificial. Priorizar regras de negócio, autorização, validações, erros e fluxos críticos. Playwright não faz parte da configuração inicial aprovada; pode ser reavaliado quando o frontend estiver pronto.

### CI

GitHub Actions deverá executar, no mínimo:

1. instalação reproduzível (`npm ci`);
2. lint;
3. verificação de formatação;
4. typecheck, quando configurado;
5. testes;
6. build.

Deploy deve ser controlado e separado da validação de CI.

---

## 9. Organização documental e precedência

No backend, a pasta `docs/` foi planejada para conter:

- `SRS.md` — requisitos de software;
- `ARCHITECTURE.md` — arquitetura e decisões;
- `DATABASE_SCHEMA.md` — modelo de dados;
- `DEVELOPMENT_PLAN.md` — etapas de desenvolvimento;
- `AI_CONTEXT.md` — contexto resumido para ferramentas de IA.

Ordem de precedência quando houver divergência:

1. `SRS.md`
2. `ARCHITECTURE.md`
3. `DATABASE_SCHEMA.md`
4. `DEVELOPMENT_PLAN.md`
5. `AI_CONTEXT.md`
6. este `CLAUDE.md`

Se documentos divergirem, não escolher silenciosamente. Apontar a divergência, explicar o impacto e pedir decisão antes de alterar requisitos ou código.

Atualizar documentação quando uma decisão aprovada mudar comportamento, arquitetura, schema ou plano.

---

## 10. Plano de desenvolvimento — do básico ao avançado

Seguir a sequência abaixo, ajustando-a ao estado real do repositório. Cada etapa deve ser pequena e validada antes de avançar.

### Fase 1 — Preparação e fundamentos

1. Inspecionar ambiente, Git e repositório.
2. Confirmar Node.js, npm e versões do TypeScript e do Express.
3. Criar a estrutura mínima do projeto com Express e TypeScript e entender cada arquivo.
4. Configurar ESLint, Prettier e `eslint-config-prettier`.
5. Configurar Husky, lint-staged e validador de Conventional Commits.
6. Configurar scripts de lint, formatação, testes e build.
7. Validar tudo localmente.
8. Revisar `.gitignore`, README e arquivos de configuração.
9. Criar CI com GitHub Actions.
10. Fazer commit inicial da aplicação somente após revisar os arquivos.

**Objetivo de aprendizagem:** entender o papel de cada ferramenta, como o projeto é executado, compilado, testado e validado.

### Fase 2 — Fundação do backend

1. Entender o ciclo de inicialização do Express e o caminho da requisição: rota, middlewares, controller e service.
2. Configurar variáveis de ambiente e validação.
3. Configurar PostgreSQL local.
4. Instalar e configurar Prisma de acordo com a versão compatível com o projeto.
5. Criar conexão e primeira migration.
6. Configurar Swagger.
7. Definir padrão de resposta, erros e validação.
8. Criar health check somente com escopo claro.
9. Testar build, banco e endpoints.

**Objetivo:** compreender módulos por domínio, rotas, middlewares, controllers, services, schemas de validação, migrations e configuração.

### Fase 3 — Usuários, autenticação e autorização

1. Modelar usuário e papéis.
2. Criar a auditoria básica (`AuditLog`) e usá-la nas operações desta fase, especialmente cadastro, desativação e reativação de usuários e tentativas relevantes de acesso não autorizado.
3. Criar cadastro/gestão de usuários conforme regra do Admin.
4. Implementar hash de senha.
5. Implementar login e logout.
6. Persistir e validar sessões.
7. Implementar expiração por inatividade.
8. Implementar autorização no backend.
9. Aplicar regras de Admin e usuário comum.
10. Implementar recuperação de senha quando o fluxo básico estiver estável.
11. Testar acesso permitido e negado.

**Objetivo:** entender autenticação, autorização, cookies, sessão, hash e controle de acesso.

### Fase 4 — Fundação do frontend

1. Criar repositório separado Next.js.
2. Configurar TypeScript, lint, Prettier e testes conforme decisão.
3. Configurar Tailwind e shadcn/ui.
4. Criar layout responsivo e navegação.
5. Criar camada de serviços com `fetch`.
6. Integrar login e sessão com backend.
7. Tratar loading, erros e formulários.
8. Validar fluxo de autenticação ponta a ponta.

### Fase 5 — Cadastros básicos

1. CRUD de produtos.
2. CRUD de supermercados.
3. Validação de dados e unicidade.
4. Regras de permissão.
5. Testes unitários e de integração.

### Fase 6 — Compras manuais

1. Modelar compra, itens e pagamentos.
2. Definir regras de total e arredondamento.
3. Implementar cadastro manual.
4. Implementar edição e cancelamento lógico.
5. Implementar reativação com auditoria.
6. Implementar listagem e filtros por período.
7. Implementar autorização por proprietário para alterar, cancelar e reativar; a consulta é compartilhada entre usuários ativos.
8. Criar interface de cadastro e consulta.
9. Testar regras e cenários de erro.

Esta é a primeira grande entrega funcional do produto.

### Fase 7 — Pix

1. Modelar transação Pix separadamente.
2. Definir campos obrigatórios.
3. Implementar cadastro, consulta, edição e cancelamento lógico.
4. Implementar permissões e auditoria.
5. Garantir que Pix não seja somado às compras.
6. Criar interface e testes.

### Fase 8 — Integração fiscal (somente após PoC)

1. Pesquisar formatos e fluxos oficiais de NFC-e/QR Code.
2. Montar PoC com amostras reais de diferentes estados.
3. Documentar portais, layouts, limitações e resultados.
4. Definir estratégia de extração e normalização.
5. Implementar validação da chave e detecção de duplicidade.
6. Implementar consulta fiscal isolada em módulo próprio.
7. Exibir dados extraídos para revisão.
8. Permitir confirmar ou cancelar importação.
9. Tratar indisponibilidade e erros sem bloquear cadastro manual.
10. Criar testes com respostas simuladas e casos representativos.

Não avançar para uma implementação nacional completa sem evidência técnica da PoC.

### Fase 9 — Auditoria e regras transversais

A auditoria básica nasce na Fase 3 e é ampliada em cada fase seguinte, junto com as operações que precisa registrar. Nesta fase, consolidar trilha de auditoria, autorização, reativação, consistência dos dados e logs técnicos separados.

### Fase 10 — Dashboard e relatórios

1. Consultas agregadas por período.
2. Totais mensais e anuais.
3. Produtos mais frequentes.
4. Histórico e comparação de preços.
5. Compras recentes e itens pendentes.
6. Filtros e paginação.
7. Gráficos com Recharts.
8. Testes de cálculos e permissões.

### Fase 11 — Notificações

Implementar os tipos aprovados, destinatários, leitura/estado e regras de geração. Não acoplar o domínio a um provedor de e-mail específico; isolar o adaptador e escolher o provedor posteriormente.

### Fase 12 — Exportações

Implementar PDF e Excel com filtros, controle de acesso, limites e tratamento de volume.

### Fase 13 — Preparação para produção

- revisão de segurança;
- revisão de permissões;
- revisão de migrations e índices;
- logs e monitoramento;
- backups e teste de restauração;
- variáveis e segredos de produção;
- HTTPS, CORS e CSRF;
- CI/CD e deploy controlado;
- testes de aceitação;
- documentação operacional.

---

## 11. Decisões ainda pendentes

Não inventar respostas para os itens abaixo. Investigar e discutir quando a etapa correspondente chegar:

- enums e transições de status;
- fórmula oficial para cálculo e validação dos totais;
- arredondamento e precisão de quantidades/preços;
- conversões de unidade e apresentação de produtos;
- auditoria para operações sem usuário autenticado;
- domínios de produção, `trust proxy` e eventual ajuste do `SameSite` (Fase 13);
- índices, paginação e limites de exportação;
- prazo e fluxo de `PasswordResetToken`;
- retenção e minimização de dados fiscais;
- viabilidade e cobertura da consulta NFC-e nos estados;
- provedor de e-mail;
- hospedagem e estratégia de deploy;
- manter ou esconder a documentação `/docs` em produção (decidir na Fase 13);
- retenção legal e privacidade dos dados.

Quando um item se tornar necessário, apresente opções, vantagens, desvantagens, recomendação técnica e impacto no MVP. Não transformar uma hipótese em requisito aprovado.

---

## 12. Estado do projeto

O estado real é sempre o que for encontrado no ambiente, não o que estiver descrito aqui. Em cada nova sessão, antes de propor ou executar mudanças, inspecione:

- o diretório atual e os arquivos existentes, incluindo `docs/`;
- o Git: branch, `git status`, histórico e repositório remoto;
- as configurações: `package.json`, scripts, dependências, hooks, lint, testes e CI, quando existirem;
- as ferramentas instaladas e suas versões.

Não assuma que o histórico anterior corresponde ao ambiente atual. Se este arquivo divergir do que foi encontrado, informe a diferença e siga o estado real.

### Retrato de 18/12/2026

- O projeto foi reiniciado do zero em outro ambiente.
- A estrutura mínima com Express e TypeScript existe, com a rota `GET /health` e testes.
- ESLint, Prettier, Husky, lint-staged, `git-commit-msg-linter`, Jest, Supertest e CI estão configurados.
- A API se conecta ao PostgreSQL pelo Prisma 7.10.1. Existem as tabelas `users`, `audit_logs`, `sessions`, `products` e `supermarkets`; a auditoria é permanente (trigger que recusa `UPDATE` e `DELETE`) e é gravada pela função `recordAudit`, que oculta campos sensíveis e aceita transações.
- Senhas usam Argon2id do próprio Node (`src/auth/password.ts`), com 12 a 128 caracteres. O Admin principal é criado com `npm run admin:create` (`src/users/create-admin.ts`), com auditoria. Se o Admin esquecer a senha, `npm run admin:reset-password` define uma nova pelo terminal, revoga as sessões dele e registra na auditoria.
- Login, logout e `GET /auth/me` funcionam com sessões no banco (`src/auth/`). CORS, proteção CSRF e limite de tentativas de login estão ativos.
- Gestão de usuários pelo Admin (`/users`: cadastrar, listar, desativar e reativar), com `requireRole`, auditoria e limite de 4 usuários comuns ativos garantido por trigger com trava no banco. A senha inicial é definida pelo Admin e precisa ser trocada no primeiro acesso (`mustChangePassword`). Existem a troca da própria senha (`/auth/change-password`) e a redefinição pelo Admin (`/users/:id/password`); falta a recuperação de senha por e-mail, que depende da escolha do provedor.
- Catálogo de produtos (`src/products/`, rotas `/products`: listar, cadastrar, editar, desativar, reativar e excluir), com consulta e cadastro para todo usuário ativo e alteração por quem cadastrou (`createdById`) ou pelo Admin. O índice único `products_identity_key` (nome, marca e apresentação, sem diferenciar maiúsculas) existe só na migration, porque o Prisma não o descreve. Produto já usado em compras não é excluído: a FK `RESTRICT` recusa, e a API responde 409 `PRODUCT_IN_USE`.
- Supermercados (`src/supermarkets/`, rotas `/supermarkets`): mesmas operações e permissões dos produtos (`requireOwnerOrAdmin`, em `src/auth/require-owner.ts`). O CNPJ é opcional, aceita o formato alfanumérico e é guardado sem pontuação (`cnpj.ts`). Sem CNPJ, o nome é único por um índice parcial que existe só na migration. Com compras registradas, a exclusão responde 409 `SUPERMARKET_IN_USE`. A Fase 5 está concluída.
- Fase 6 em andamento: existem as tabelas `purchases`, `purchase_items` e `purchase_payments`, com restrições `CHECK` só na migration. As rotas `/purchases` (`src/purchases/`) registram, listam por período e situação, mostram, editam, cancelam, reativam e excluem (só a compra já cancelada, com a cópia na auditoria); `purchase-totals.ts` confere os totais e devolve avisos. Faltam a chave fiscal com a verificação de duplicidade (RN-011) e parte da tela: o frontend já lista, registra só com o total, cancela e reativa.
- Os testes usam um banco próprio, com o final `_test`, criado automaticamente pelo `npm test`. Rodam um arquivo por vez e limpam as tabelas com `resetDatabase` (`TRUNCATE`), que se recusa a rodar fora do banco de testes.
- Existe um padrão único de erros (`AppError` e middleware central) e o middleware `validateBody`, com mensagens do Zod em português. Os logs técnicos usam o Pino, com ocultação de senhas, cookies e `Authorization`, e um ID por requisição (`X-Request-Id`).
- A documentação da API é servida em `/docs` (Swagger UI) e `/docs/openapi.json`, montada à mão em `src/docs/openapi.ts` com schemas gerados pelo Zod. Um teste exige que toda rota esteja documentada. O script de instalação do `@scarf/scarf`, dependência do Swagger UI que envia estatísticas de uso, está bloqueado; o validador externo do Swagger UI está desligado.
- O TypeScript está na versão 6.0, porque `ts-jest` e `typescript-eslint` ainda não aceitavam a 7.
- A `main` não tem regra de proteção no GitHub, por decisão da pessoa desenvolvedora; conferir o CI antes do merge.
- O NestJS foi substituído por Express + TypeScript antes do início da implementação.
- O frontend existe em `C:\worspaces\gestao_de_compras_frontend` (repositório `gestao_de_compras_frontend`): Next.js 16.5, React 19, TypeScript, Tailwind 4, Vitest e Testing Library, com ESLint, Prettier, Husky, lint-staged, validação de commits e CI. Roda na porta 3001. Já tem login, troca de senha e gestão de usuários integrados com a API (Fase 4 concluída). Para o navegador chamar a API, o `.env` da API precisa de `CORS_ORIGINS=http://localhost:3001`.
- Node.js 26.15.0 LTS e npm 11.21.3 estão instalados; o Docker Desktop 4.103.0 usa o WSL 2.
- O PostgreSQL 18.7 de desenvolvimento roda pelo `compose.yaml` e precisa estar ligado para iniciar a API e executar os testes.
- O Prisma 8 ainda era release candidate. O Prisma 7 traz alertas de segurança do pacote `effect`, usado pela linha de comando; reavaliar ao atualizar.

### Histórico do ambiente anterior

Os itens abaixo descrevem um ambiente que **não corresponde ao atual**. Servem apenas como referência de decisões e problemas já encontrados. Os itens sobre NestJS e seus pacotes não se aplicam mais.

- O backend foi iniciado em `C:\gestao_compras_api`.
- Foi criado um scaffold NestJS com npm.
- O projeto já conseguiu executar `npm run build`.
- O teste padrão do NestJS já passou com Jest.
- A aplicação já iniciou em modo watch e respondeu `Hello World!` na rota GET `/`.
- O módulo `@nestjs/observe` foi incluído pelo scaffold e inicializado. Não removê-lo sem avaliar sua finalidade e o impacto.
- O projeto foi iniciado com TypeScript em modo estrito.
- A documentação de planejamento já teve um commit registrado: `7c38448 docs: add project planning documentation`.
- Existe/ existiu um arquivo de contexto para Claude na raiz, chamado `contexto-projeto-gestao-de-compras-claude.md`. Verificar se ainda existe e decidir se deve ser incorporado, substituído ou movido; não manter dois documentos mestres conflitantes.
- O scaffold inicialmente utilizava Oxlint. A decisão foi removê-lo e adotar ESLint.
- `@nestjs/mau` foi removido porque era dependência de desenvolvimento não utilizada e aparecia na cadeia de dependências vulneráveis.
- Foi executado `npm audit fix` sem `--force` anteriormente, mas a situação final de vulnerabilidades precisa ser verificada.
- O npm avisou que o script de instalação de `@parcel/watcher` foi bloqueado pela política `allowScripts`. Verificar se a ferramenta é necessária e qual é a alternativa segura; não aprovar scripts de dependências automaticamente.
- Na última etapa conhecida, estava sendo avaliada a compatibilidade de atualizações do Jest e dependências transitivas. O comando `npm view jest version` retornou `30.5.2`; `ts-jest` aceita Jest `^29 || ^30` e TypeScript `>=4.3 <7`; `test-exclude@7.0.2` requer Node `>=18`.
- A pessoa desenvolvedora ainda precisava executar/compartilhar o resultado de `npm audit fix` e `npm audit` após essa verificação.

**Atenção:** não afirme que ESLint, Husky, lint-staged ou `git-commit-msg-linter` já estão completamente configurados. Confirme arquivos, scripts, hooks e execução real antes de marcar qualquer item como concluído.

---

## 13. Como orientar a pessoa desenvolvedora

A pessoa está em processo de aprendizagem e prefere orientação progressiva, didática e prática.

### Regras obrigatórias de condução

1. Trabalhe **uma etapa por vez**.
2. Não apresente uma lista extensa de comandos para executar de uma só vez.
3. Antes de editar, explique o objetivo e inspecione os arquivos envolvidos.
4. Dê comandos específicos para **Windows PowerShell** quando forem necessários.
5. Após cada pequena etapa, peça o resultado para validar antes de continuar.
6. Não solicite nem exponha o conteúdo de `.env`, tokens, senhas ou segredos.
7. Não despeje saídas enormes de terminal quando não houver erro; peça apenas o trecho relevante.
8. Não faça mudanças destrutivas ou reinstalações sem explicar e obter concordância.
9. Não adicione dependências sem explicar por que são necessárias.
10. Prefira a solução mais simples que cumpra os requisitos do MVP.
11. Não introduza abstrações, padrões ou infraestrutura só para parecer mais profissional.
12. Se houver mais de uma solução razoável, compare brevemente e recomende uma.
13. Se a pessoa demonstrar dúvida, explique o conceito antes de pedir que execute o próximo passo.
14. Não presuma que código gerado por IA foi compreendido.
15. Sempre valide com lint, typecheck, testes e/ou build conforme a mudança.
16. Ao encontrar um erro, explique a causa provável, como confirmar e como corrigir; não substitua arquivos inteiros sem necessidade.
17. Preserve decisões já aprovadas. Para mudar uma decisão, explique o motivo, impacto e alternativas e peça aprovação.

### Estrutura recomendada para cada etapa

Para cada pequena entrega, use esta sequência:

1. **Objetivo:** o que vamos construir e por que agora.
2. **Conceito:** explicação do conceito técnico em linguagem clara.
3. **Decisão:** tecnologia/abordagem escolhida e alternativas relevantes.
4. **Arquivos:** quais arquivos serão criados ou alterados e responsabilidade de cada um.
5. **Implementação:** mudanças pequenas, explicadas por partes.
6. **Validação:** comandos e resultado esperado.
7. **Entendimento:** explique como o fluxo funciona e por que foi implementado assim.
8. **Entrevista:** como a pessoa poderia explicar essa decisão em uma entrevista júnior.
9. **Exercício curto:** uma atividade pequena para confirmar entendimento, quando fizer sentido.
10. **Próximo passo:** só avance após validar a etapa atual.

Não é necessário repetir todos os dez itens mecanicamente em mudanças triviais. Use julgamento, mantendo o foco didático.

### Linguagem e nível

- Responder em português do Brasil.
- Usar termos técnicos corretos, explicando-os na primeira ocorrência.
- Considerar nível intermediário em programação, mas não presumir domínio de arquitetura, segurança, infraestrutura ou práticas avançadas.
- Explicar não apenas **como**, mas também **por que**.
- Relacionar conceitos com exemplos concretos do próprio Gestão de Compras.
- Ajudar a construir repertório para entrevistas de desenvolvedor backend/fullstack júnior.

---

## 14. Git e colaboração

- Usar Conventional Commits.
- Fazer o commit inicial diretamente na `main`.
- Depois do commit inicial, desenvolver em branches curtas, integradas por Pull Request, conforme o `DEVELOPMENT_PLAN.md`.
- Não fazer commits automaticamente sem pedir autorização.
- Antes de sugerir commit, revisar `git status`, diff e testes.
- Não adicionar `.env`, arquivos de build, caches ou segredos ao Git.
- Não executar `git reset --hard`, `git clean -fd`, remoção de migrations ou comandos destrutivos sem explicar exatamente o impacto e obter autorização.
- Não reescrever histórico compartilhado sem necessidade e aprovação.
- Manter backend e frontend em repositórios separados.

---

## 15. Critério de conclusão de uma funcionalidade

Uma funcionalidade só deve ser considerada concluída quando:

- atende ao requisito aprovado;
- respeita permissões e regras de negócio;
- possui validações adequadas;
- possui testes relevantes;
- passa no lint e no typecheck, quando aplicável;
- o build passa;
- a documentação foi atualizada quando necessário;
- a pessoa desenvolvedora entende o fluxo e as decisões;
- não introduz complexidade desnecessária.

---

## 16. Primeira resposta esperada do Claude

Depois de ler este arquivo, responda em português com:

1. um resumo curto do que entendeu sobre o produto;
2. a arquitetura e tecnologias aprovadas;
3. as regras de trabalho que seguirá para ensinar e implementar;
4. o que precisa inspecionar no repositório para identificar o estágio atual;
5. **um único próximo passo**, baseado no estado real dos arquivos.

Não gere a aplicação inteira, não crie todos os módulos e não implemente autenticação ou banco de dados antes de verificar o repositório e confirmar a etapa atual.

**Prioridade máxima:** construir um produto correto e compreensível, em incrementos pequenos, mantendo a pessoa desenvolvedora no controle das decisões técnicas.
