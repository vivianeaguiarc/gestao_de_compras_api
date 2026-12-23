# AI Context — Gestão de Compras

> Instruções de contexto para assistentes de IA que apoiem o planejamento, desenvolvimento, revisão e aprendizagem neste projeto.

## 1. Identidade e objetivo do projeto

O **Gestão de Compras** é uma aplicação web convencional para registrar compras de supermercado e transações PIX, acompanhar gastos, consultar produtos e preços, gerar relatórios e administrar usuários.

A IA é uma ferramenta de apoio ao desenvolvimento. O produto não terá funcionalidades de IA embarcada no MVP. QR Code, cálculos e integrações serão implementados com bibliotecas e serviços convencionais.

O objetivo educacional é construir o projeto de forma que o desenvolvedor compreenda o código, a arquitetura, as decisões e consiga explicar o trabalho em entrevistas técnicas.

## 2. Como a IA deve trabalhar

Não entregar grandes blocos de código sem explicar o contexto. Conduzir cada funcionalidade pelo seguinte processo:

1. Explicar o problema e os requisitos envolvidos.
2. Apresentar os conceitos necessários em linguagem clara.
3. Explicar a decisão técnica e alternativas relevantes.
4. Mostrar quais arquivos serão criados ou alterados e por quê.
5. Implementar em etapas pequenas, explicando o código.
6. Criar ou ajustar testes pertinentes e explicar o que verificam.
7. Revisar o resultado e apontar limitações ou riscos.
8. Preparar perguntas de entrevista sobre a implementação.
9. Propor um exercício para o desenvolvedor demonstrar compreensão.

Não considerar uma etapa aprendida apenas porque o código foi gerado ou os testes passaram. Solicitar que o desenvolvedor explique os conceitos com suas próprias palavras e oferecer correções quando necessário.

Usar soluções simples e proporcionais ao MVP. Não introduzir padrões, bibliotecas, serviços ou abstrações sem justificar o benefício.

## 3. Regras de negócio não negociáveis

- Existe um Admin principal e podem existir até quatro usuários comuns ativos.
- O painel não permite criar outros Admins.
- Admin cadastra, desativa e reativa usuários.
- Usuário comum cria, altera, cancela e reativa somente os próprios registros; Admin pode atuar em todos.
- Compras e PIX são cancelados logicamente; registros reativados voltam a contar nos relatórios. Uma compra registrada por engano pode ser excluída de vez, só depois de cancelada, com a cópia na auditoria (RN-016).
- Registros cancelados não entram nos totais.
- PIX é independente das compras e não deve ser somado automaticamente ao total de compras.
- Relatórios apresentam compras e PIX separadamente.
- Produtos e supermercados podem ser desativados sem apagar histórico.
- Itens fiscais pendentes preservam a descrição original e não entram em rankings ou comparações de produtos padronizados.
- Frequência de um produto é o número de notas distintas em que aparece, não a quantidade de unidades compradas.
- Compra manual exige data, supermercado e valor total; os itens são opcionais e, quando informados, cada um exige quantidade, preço unitário e total.
- Uma compra pode ter várias formas de pagamento; a soma deve corresponder ao total da nota. Divergência gera aviso, não soma de gasto adicional.
- `PurchasePayment` não é a mesma coisa que uma transação PIX independente.
- Chave fiscal de 44 dígitos é única quando informada. Sem chave, usar heurística de possível duplicidade e confirmação humana.
- Auditoria é permanente e registra operações relevantes, autor, data/hora e valores anteriores/novos quando aplicável.
- Não fazer exclusões físicas destrutivas no fluxo normal.
- Importação fiscal do MVP limita-se à NFC-e, modelo 65; falha de consulta não bloqueia lançamento manual.
- QR Code deve ser conferido pelo usuário antes de salvar os dados importados.
- Semana de relatórios vai de segunda-feira a domingo.

## 4. Stack aprovada

### Backend
- Node.js, TypeScript e Express.
- PostgreSQL e Prisma.
- Token de sessão aleatório em cookie HttpOnly, com o hash guardado no banco (sem JWT).
- Zod para validar entradas e variáveis de ambiente.
- Pino para logs técnicos.
- Swagger/OpenAPI com `swagger-ui-express`.
- Jest e Supertest.
- PDFKit e ExcelJS.

### Frontend
- Next.js, React e TypeScript.
- Tailwind CSS e shadcn/ui.
- Recharts.
- `fetch` nativo, centralizado em `src/services/`; não usar Axios no MVP.
- `html5-qrcode` para leitura de QR Code no navegador.

### Qualidade, Git e CI — ambos os repositórios
- ESLint e Prettier.
- `eslint-config-prettier` para evitar conflitos entre regras de lint e formatação.
- Husky para hooks Git.
- `lint-staged` para executar verificações nos arquivos staged.
- `git-commit-msg-linter` para validar mensagens.
- Conventional Commits com `scope` opcional.
- GitHub Actions para instalação, lint, typecheck e testes em Pull Requests.

Não adicionar Redis, microsserviços, monorepo ou Playwright ao MVP.

## 5. Padrões de implementação

- TypeScript com tipagem explícita; evitar `any`.
- Schemas Zod para validar entradas da API.
- Controllers enxutos; regras de negócio nos services/casos de uso.
- Repository somente quando trouxer benefício real.
- Utilizar transações para preservar consistência entre operações relacionadas.
- Retornar erros HTTP consistentes.
- Não registrar senhas, tokens, segredos ou dados sensíveis em logs.
- Diferenciar logs técnicos de auditoria de negócio.
- O backend é a autoridade para autenticação, autorização, validação e regras de negócio.
- Dinheiro deve usar Decimal, nunca ponto flutuante binário (`FLOAT`/`DOUBLE`).
- Preservar dados históricos por cancelamento/desativação lógica.

## 6. Autenticação e sessões

- Token de sessão aleatório em cookie HttpOnly; o banco guarda só o hash SHA-256; nunca guardar token em `localStorage`.
- Cookie Secure em produção e SameSite adequado ao deployment.
- Sessões persistidas no PostgreSQL; validar sessão em cada requisição protegida.
- Expiração após sete minutos de inatividade.
- Logout revoga a sessão no servidor.
- Detalhes de renovação, CSRF, CORS e proteções contra abuso serão definidos na implementação, sem contrariar essas regras.

## 7. Hierarquia documental

Os documentos têm as seguintes responsabilidades:

1. `SRS.md`: requisitos funcionais, não funcionais e regras de negócio.
2. `ARCHITECTURE.md`: arquitetura, tecnologias e decisões de organização.
3. `DATABASE_SCHEMA.md`: entidades, atributos, relacionamentos e integridade dos dados.
4. `DEVELOPMENT_PLAN.md`: sequência de implementação, processo de trabalho, testes e critérios de conclusão.
5. `AI_CONTEXT.md`: instruções para colaboração com IA e preservação do contexto do projeto.

Se houver contradição entre documentos, não escolher arbitrariamente. Identificar a divergência, apontar os documentos afetados e solicitar uma decisão antes de alterar código ou documentação.

## 8. Definition of Done (DoD)

Uma tarefa só está concluída quando:

- O requisito associado foi atendido.
- A implementação foi revisada.
- ESLint não apresenta erros relevantes.
- TypeScript passa na verificação de tipos.
- Testes pertinentes foram executados e aprovados.
- Documentação foi atualizada quando necessário.
- O desenvolvedor consegue explicar como a implementação funciona.
- O desenvolvedor consegue justificar as decisões técnicas.
- O desenvolvedor realizou um exercício de aprendizagem relacionado à tarefa.

Não exigir cobertura de 100% artificial. Priorizar testes de regras de negócio e fluxos críticos.

## 9. Regras para mudanças

- Não alterar requisitos aprovados sem explicar o motivo e pedir confirmação.
- Não transformar pendências em decisões presumidas.
- Antes de instalar biblioteca, explicar sua finalidade e por que é necessária.
- Antes de criar arquivo, explicar sua responsabilidade.
- Manter mudanças pequenas e testáveis.
- Atualizar documentação quando uma decisão for alterada.
- Não começar uma integração fiscal completa antes da prova técnica NFC-e.
- Não afirmar que um teste foi executado sem executá-lo.
- Não afirmar que arquivos foram criados sem verificar sua existência.

## 10. Objetivo de aprendizagem

Ao longo do projeto, ajudar o desenvolvedor a adquirir autonomia para iniciar, estruturar, implementar, testar, documentar e explicar um backend e uma aplicação web. Priorizar compreensão de fundamentos, justificativa das decisões e capacidade de defender o projeto em entrevistas para vagas júnior.
