# Development Plan — Gestão de Compras

> Plano incremental para desenvolver o MVP com qualidade, compreensão técnica e entregas demonstráveis.

## 1. Objetivo e estratégia

Construir o produto em incrementos pequenos, independentes e testáveis. Frontend e backend evoluem coordenadamente; não implementar todo o backend antes de começar a integração com o frontend.

Cada incremento deve resolver um problema claro, ter escopo controlado, testes pertinentes e documentação atualizada quando necessário. Priorizar uma versão funcional útil antes de integrações complexas: a compra manual deve funcionar independentemente da importação fiscal.

## 2. Repositórios

Manter dois repositórios Git independentes, sem monorepo:

- `gestao-de-compras-api`
- `gestao-de-compras-web`

A documentação principal do projeto ficará inicialmente em `docs/` no repositório backend. Cada repositório terá seu próprio README, configuração, dependências, CI e histórico Git.

## 3. Etapas de implementação

### Etapa 1 — Preparação dos projetos

Executar separadamente nos dois repositórios:

1. Criar repositório e branch principal `main`.
2. Definir versão suportada do Node.js e configurar TypeScript conforme a stack de cada aplicação.
3. Configurar ESLint.
4. Configurar Prettier.
5. Integrar `eslint-config-prettier` para desativar regras de formatação conflitantes.
6. Configurar Husky e hooks Git.
7. Configurar `lint-staged` para verificar somente arquivos staged.
8. Configurar `git-commit-msg-linter` no hook `commit-msg`.
9. Adotar Conventional Commits com `scope` opcional.
10. Criar `.gitignore`, `.env.example` e README inicial.
11. Preparar GitHub Actions para instalação, lint, typecheck e testes em Pull Requests.

Responsabilidade das ferramentas:
- ESLint: análise estática e identificação de problemas.
- Prettier: formatação consistente.
- `eslint-config-prettier`: evita conflitos entre ESLint e Prettier.
- Husky: gerencia hooks Git.
- `lint-staged`: executa comandos nos arquivos staged.
- `git-commit-msg-linter`: valida formato da mensagem de commit.

Hooks previstos:
- `pre-commit`: executa `lint-staged`.
- `commit-msg`: valida a mensagem do commit.

Os comandos concretos do `lint-staged` devem respeitar as diferenças entre backend e frontend. Não executar formatadores que reescrevam arquivos gerados ou não pertinentes.

### Etapa 2 — Fundação do backend

- Criar aplicação Express com TypeScript.
- Configurar `.env`, `.env.example` e validação das variáveis de ambiente com Zod no startup.
- Configurar logs técnicos com Pino.
- Subir PostgreSQL para desenvolvimento.
- Configurar Prisma e conexão com banco.
- Revisar o modelo conceitual e criar o primeiro `schema.prisma` e migrations.
- Configurar Swagger/OpenAPI com `swagger-ui-express`.
- Criar estrutura inicial modular e tratamento básico de erros.

### Etapa 3 — Autenticação e usuários

- Implementar bootstrap controlado do Admin inicial.
- Implementar login e logout.
- Implementar token de sessão em cookie HttpOnly e persistência de sessão no banco.
- Implementar expiração após sete minutos de inatividade e revogação.
- Implementar middlewares de autenticação e autorização por perfil e propriedade do registro.
- Implementar limite de quatro usuários comuns ativos com proteção contra concorrência.
- Implementar cadastro, desativação e reativação de usuários.
- Implementar recuperação de senha com token hash, uso único e validade limitada.
- Cobrir regras com testes.

### Etapa 4 — Fundação do frontend

- Criar aplicação Next.js.
- Configurar TypeScript, Tailwind CSS e shadcn/ui.
- Criar layout responsivo e estrutura inicial de navegação.
- Centralizar chamadas `fetch` em `src/services/`.
- Implementar integração inicial com autenticação e estados de carregamento/erro.

### Etapa 5 — Cadastros básicos

- Implementar cadastro, consulta, edição, desativação e reativação de produtos.
- Implementar cadastro, consulta, edição, desativação e reativação de supermercados.
- Aplicar permissões e auditoria conforme requisitos.
- Criar telas correspondentes e integrar frontend/backend.

### Etapa 6 — Gestão de compras

- Implementar lançamento manual de compra.
- Implementar itens, produtos pendentes e preservação da descrição original.
- Implementar múltiplas formas de pagamento e aviso de divergência.
- Implementar validação de valores e totais com Decimal.
- Implementar cancelamento e reativação conforme permissões.
- Implementar auditoria e consultas/histórico.
- Testar fluxos críticos e concorrência quando aplicável.

### Etapa 7 — Gestão de PIX

- Implementar lançamento, consulta, edição, cancelamento e reativação de PIX.
- Manter PIX independente das compras.
- Aplicar permissões, auditoria e relatórios separados.

### Etapa 8 — Importação fiscal NFC-e

- Realizar prova técnica antes da implementação completa.
- Validar formatos de QR Code, consulta por UF, versões e disponibilidade.
- Implementar somente se a prova confirmar uma estratégia viável.
- Isolar consulta e parsing no módulo `fiscal`.
- Apresentar dados para conferência antes de salvar.
- Preservar lançamento manual como alternativa em caso de falha.
- Não ampliar para NF-e modelo 55 no MVP.

### Etapa 9 — Dashboard e relatórios

- Implementar totais por dia, semana, mês, ano e período personalizado.
- Semana de segunda-feira a domingo.
- Apresentar compras e PIX separadamente.
- Implementar produtos frequentes, histórico de preços, comparação compatível e últimas compras.
- Usar Recharts para visualizações necessárias.

### Etapa 10 — Notificações

- Implementar notificações internas para pendências, falhas de consulta QR, possíveis duplicidades e divergências.
- Implementar leitura por usuário com `NotificationRecipient`.

### Etapa 11 — Exportações

- Gerar PDF com PDFKit no backend.
- Gerar Excel com ExcelJS no backend.
- Permitir que o frontend solicite e disponibilize os arquivos.
- Definir paginação, limites e filtros antes de exportar grandes volumes.

### Etapa 12 — Finalização e produção

- Revisar segurança, autorização, validação e logs.
- Configurar ambientes de desenvolvimento e produção.
- Configurar deploy controlado para frontend e backend.
- Configurar backups diários, retenção mínima de 30 dias e cópia separada.
- Testar restauração de backup.
- Executar testes de regressão e revisar documentação operacional.

## 4. Git, branches e Pull Requests

Aplicar o mesmo processo nos dois repositórios:

- `main`: branch principal, atualizada somente por Pull Request com o CI aprovado.
- `feat/nome-da-funcionalidade`: novas funcionalidades.
- `fix/nome-da-correcao`: correções.
- `refactor/nome-da-alteracao`: refatorações.
- `docs/nome-da-documentacao`: documentação.

Fluxo:

1. Criar branch curta a partir de `main`.
2. Implementar uma tarefa pequena.
3. Fazer commits claros seguindo Conventional Commits.
4. Abrir Pull Request para `main`.
5. Executar GitHub Actions: instalação, lint, typecheck e testes.
6. Revisar alterações e resolver falhas.
7. Integrar somente quando as verificações exigidas passarem.

Formato de commit:

```text
tipo(scope): descrição objetiva
```

Exemplos:

```text
feat(purchases): add purchase registration
fix(auth): correct session validation
test(products): add product service tests
docs(api): update setup instructions
refactor(reports): simplify monthly aggregation
```

O `scope` é opcional. Tipos convencionados incluem `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `build`, `ci`, `chore`, `perf` e `revert`.

## 5. Estratégia de entregas incrementais

Evitar implementar uma funcionalidade inteira em um único bloco. Exemplo de decomposição do cadastro de produtos:

1. Modelagem e migration.
2. Endpoint de criação na API.
3. Testes do endpoint e regras.
4. Endpoints de consulta/edição/desativação.
5. Testes correspondentes.
6. Tela no frontend.
7. Integração frontend/backend.
8. Revisão do fluxo completo e documentação.

Cada entrega deve ter objetivo claro, escopo pequeno e resultado verificável. Abrir Pull Request quando houver unidade coerente de revisão; não criar PR para cada alteração trivial.

## 6. Definition of Done (DoD)

Uma tarefa só será considerada concluída quando:

- O requisito associado foi atendido.
- O código foi implementado e revisado.
- ESLint não apresenta erros relevantes.
- TypeScript passa na verificação de tipos.
- Testes pertinentes foram executados e aprovados.
- Documentação foi atualizada quando necessário.
- O desenvolvedor consegue explicar o funcionamento da implementação.
- O desenvolvedor consegue justificar as decisões técnicas.
- O desenvolvedor realizou um exercício de aprendizagem relacionado à tarefa.

Não exigir 100% de cobertura artificial. Priorizar regras de negócio, limites, permissões, concorrência e fluxos críticos.

## 7. Estratégia de testes

### Backend

- **Unitários:** regras e funções isoladas, com Jest.
- **Integração:** serviços, persistência e componentes integrados, com Jest.
- **E2E de API:** fluxos por rotas HTTP com Jest e Supertest.

### Frontend

- Verificar componentes e comportamentos relevantes.
- Executar ESLint e typecheck.
- Definir ferramenta específica de testes de componentes antes de implementar essa camada; não presumir Jest como configuração final do frontend sem avaliar o ambiente Next.js.

Playwright fica fora do MVP. Cobertura deve ser útil, não uma meta percentual artificial.

## 8. Integração contínua e deploy

- GitHub Actions em ambos os repositórios.
- Em Pull Requests: instalar dependências, executar lint, typecheck e testes.
- Manter deploy inicialmente controlado.
- Não armazenar segredos nos repositórios; configurar secrets no ambiente de CI/deploy.

## 9. Riscos técnicos prioritários

| Risco | Medida preventiva / validação |
|---|---|
| Consulta NFC-e varia por UF e versão | Prova técnica antes da integração completa; documentar UFs e formatos validados; manter lançamento manual. |
| Concorrência no limite de usuários | Proteção transacional/estratégia de banco; teste concorrente para impedir mais de quatro usuários comuns ativos. |
| Segurança de sessão | Cookie HttpOnly, sessão no banco, expiração por inatividade, revogação e testes de acesso após expiração/logout. |
| Integridade financeira | Decimal, transações, validação de totais/pagamentos e testes de arredondamento. |
| Auditoria incompleta ou inconsistente | Registrar operações relevantes e gravar auditoria na transação quando aplicável; testar cancelamento/reativação. |
| Perda de dados / falha de infraestrutura | Backup diário, cópia separada, retenção mínima de 30 dias e restauração testada. |
| Exposição de dados pessoais/fiscais | Controle de acesso, minimização de logs, gestão de segredos, proteção e política de retenção a definir. |

## 10. Pendências e critérios de entrada

Antes de implementar cada área, detalhar suas pendências específicas. Entre as pendências gerais:

- Prova técnica e abrangência da integração NFC-e.
- Provedor de e-mail e fornecedores de hospedagem.
- Configuração CORS/CSRF e domínios/cookies de produção.
- Proteções contra abuso de login.
- Enums e transições de status.
- Fórmulas de desconto/acréscimo e sua distribuição.
- Unidades e conversões para comparação de preços.
- Campos e exceções de auditoria.
- Renovação de sessão e sincronização de validade.
- Índices, paginação e limites de exportação.
- Prazo de recuperação de senha.
- Retenção e proteção dos dados fiscais.
- Testes de restauração de backup.

Uma pendência não deve ser tratada como decisão aprovada sem validação explícita.

## 11. Critério de sucesso do MVP

O MVP será considerado tecnicamente pronto quando os fluxos acordados de autenticação, usuários, supermercados, produtos, compras manuais, PIX, consultas/relatórios, notificações e exportações implementadas estiverem validados, com regras de autorização, auditoria, integridade e backup verificadas. A importação NFC-e só fará parte da entrega se a prova técnica demonstrar viabilidade suficiente para o escopo definido.
