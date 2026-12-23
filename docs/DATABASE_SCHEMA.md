# Database Schema — Gestão de Compras

> Modelo conceitual aprovado para o MVP. Este documento orienta a futura implementação do `schema.prisma`; não é ainda um schema Prisma pronto para migration.

## 1. Convenções gerais

- Banco: PostgreSQL; ORM: Prisma.
- UUID como chave primária das entidades principais.
- Dinheiro: `DECIMAL(12,2)` no PostgreSQL e `Decimal` no Prisma.
- Quantidades: `DECIMAL(12,3)` no PostgreSQL e `Decimal` no Prisma.
- Datas de negócio: `DATE`.
- Datas/horários técnicos: `TIMESTAMPTZ`, armazenados em UTC; exibição em `America/Sao_Paulo`.
- Dados fiscais originais: JSON no PostgreSQL, além dos campos normalizados.
- Chaves estrangeiras e restrições `UNIQUE` devem ser aplicadas no banco.
- Exclusão física destrutiva não faz parte do fluxo normal; usar estados de cancelamento/desativação.
- Índices serão definidos conforme consultas e relatórios reais, evitando indexação indiscriminada.

## 2. Entidades

### 2.1 User

Representa o Admin e os usuários comuns.

Campos conceituais:
- `id`: UUID, PK.
- `name`: nome do usuário, com até 120 caracteres.
- `email`: e-mail único, com até 254 caracteres, sempre em minúsculas.
- `passwordHash`: hash Argon2id da senha, no formato PHC (`$argon2id$v=19$m=...,t=...,p=...$salt$hash`), que guarda os parâmetros junto do resultado.
- `role`: papel, inicialmente `ADMIN` ou `USER`.
- `isActive`: indica se a conta está ativa.
- `mustChangePassword`: verdadeiro quando a senha foi definida pelo Admin, no cadastro ou na redefinição; o usuário precisa trocá-la antes de usar o sistema.
- `createdAt`, `updatedAt`: timestamps técnicos.

Relações: sessões, tokens de recuperação, compras criadas, transações PIX criadas e registros de auditoria.

Regras:
- Um Admin principal; não permitir criação de Admin pelo painel. Um índice único parcial impede um segundo `ADMIN` no banco.
- Até quatro usuários comuns ativos.
- O limite de usuários ativos deve ser protegido contra concorrência no backend e no banco/estratégia transacional adequada, não apenas por validação de tela. Implementado pelo trigger `users_enforce_active_limit`, que pega uma trava (`pg_advisory_xact_lock`) antes de contar os usuários comuns ativos e recusa o 5º; o código também conta antes, para dar uma mensagem clara.
- E-mail único; uma restrição `CHECK` recusa letras maiúsculas.

### 2.2 Purchase

Representa uma compra/nota fiscal.

Campos conceituais:
- `id`: UUID, PK.
- `supermarketId`: FK obrigatória para `Supermarket`.
- `createdById`: FK para `User`.
- `purchaseDate`: DATE.
- `totalAmount`: DECIMAL(12,2).
- `discountAmount`: DECIMAL(12,2), desconto da nota inteira, zero por padrão.
- `additionAmount`: DECIMAL(12,2), acréscimo da nota inteira, zero por padrão.
- `accessKey`: chave fiscal de 44 dígitos, nullable e única quando informada. Ainda não criada: entra com a verificação de duplicidade (RN-011).
- `status`: enum `PurchaseStatus` (`ACTIVE`, `CANCELED`).
- `notes`: observações opcionais, com até 500 caracteres.
- `fiscalSourceData`: JSON com os dados fiscais originais, quando houver. Ainda não criado: entra na integração fiscal.
- `createdAt`, `updatedAt`: timestamps técnicos.

Relações: um supermercado, um usuário criador, vários `PurchaseItem`, vários `PurchasePayment`.

Regras:
- Compra sempre vinculada a um supermercado.
- Itens e pagamentos são opcionais.
- Restrições `CHECK` exigem total maior que zero e desconto e acréscimo não negativos.
- Chave de acesso única quando presente.
- Cancelamento lógico; reativação permitida conforme autorização.
- Registros cancelados não entram nos totais.
- Só uma compra cancelada pode ser excluída (RN-016). As FKs de `PurchaseItem` e `PurchasePayment` para `Purchase` são `ON DELETE RESTRICT`: a exclusão apaga itens e pagamentos explicitamente, na mesma transação, e grava a cópia completa na auditoria.
- Sem chave fiscal, verificar possível duplicidade por heurística e confirmação humana.

### 2.3 PurchaseItem

Representa um item de uma compra.

Campos conceituais:
- `id`: UUID, PK.
- `purchaseId`: FK obrigatória para `Purchase`.
- `position`: ordem do item na compra, a partir de 1, única por compra.
- `productId`: FK nullable para `Product`.
- `originalDescription`: descrição original do item na nota, nullable, com até 200 caracteres.
- `quantity`: DECIMAL(12,3).
- `unitOfMeasure`: enum `UnitOfMeasure`, copiado do produto no momento do registro, para uma edição no catálogo não mudar compras antigas.
- `unitPrice`: DECIMAL(12,2).
- `totalPrice`: DECIMAL(12,2).
- `createdAt`, `updatedAt`.

Regras:
- Item pode permanecer sem produto padronizado (`productId = null`), desde que tenha descrição: uma restrição `CHECK` exige um dos dois.
- Preservar descrição original.
- Itens pendentes não entram em ranking nem comparação de produtos padronizados.
- Quantidade e valores precisam respeitar precisão decimal.

### 2.4 Product

Representa um produto padronizado no catálogo.

Campos conceituais:
- `id`: UUID, PK.
- `name`: nome padronizado, com até 120 caracteres.
- `brand`: marca, nullable, com até 80 caracteres.
- `presentation`: apresentação/embalagem em texto livre, com até 80 caracteres (por exemplo, "Pacote 5 kg").
- `unitOfMeasure`: enum `UnitOfMeasure` (`UN`, `KG`, `G`, `L`, `ML`, `PCT`, `DZ`).
- `isActive`: estado de cadastro.
- `createdById`: FK obrigatória para `User`, com quem cadastrou.
- `createdAt`, `updatedAt`.

Regras:
- Nome, marca e apresentação não se repetem, sem diferenciar maiúsculas: índice único `products_identity_key`, criado na migration, que também vale para produtos sem marca e desativados.
- Associação de itens fiscais a produtos será manual no MVP.
- Desativar não apaga referências históricas.
- Excluir só é permitido para produto nunca utilizado. A FK `PurchaseItem.productId` usa `ON DELETE RESTRICT`, para o banco recusar a exclusão de um produto com histórico.
- Comparação de preços somente entre produtos com apresentação compatível e preço unitário comparável.

### 2.5 Supermarket

Representa um supermercado cadastrado.

Campos conceituais:
- `id`: UUID, PK.
- `name`: nome, com até 120 caracteres.
- `cnpj`: CNPJ nullable e único quando informado, com 14 caracteres, sem pontuação e em maiúsculas.
- `isActive`: estado de cadastro.
- `createdById`: FK obrigatória para `User`, com quem cadastrou.
- `createdAt`, `updatedAt`.

Regras:
- Não haverá tabela de endereços no MVP.
- Entre os supermercados sem CNPJ, o nome não se repete, sem diferenciar maiúsculas: índice único parcial `supermarkets_name_without_cnpj_key`, criado na migration.
- A restrição `supermarkets_cnpj_format` recusa CNPJ fora do formato guardado. Os dígitos verificadores são conferidos pela aplicação.
- Excluir só é permitido para supermercado nunca utilizado. A FK `Purchase.supermarketId` usa `ON DELETE RESTRICT`.
- Desativar não apaga compras históricas.
- Toda compra deve referenciar um supermercado.

### 2.6 PurchasePayment

Representa uma forma de pagamento vinculada a uma compra.

Campos conceituais:
- `id`: UUID, PK.
- `purchaseId`: FK obrigatória para `Purchase`.
- `method`: enum `PaymentMethod` (`CASH`, `PIX`, `DEBIT_CARD`, `CREDIT_CARD`, `MEAL_VOUCHER`, `OTHER`).
- `amount`: DECIMAL(12,2).
- `createdAt`, `updatedAt`.

Regras:
- Uma compra pode ter uma ou várias formas de pagamento.
- A soma dos pagamentos deve ser comparada com o total final da compra.
- Divergência gera aviso conforme regra de negócio; não deve criar gasto duplicado.
- `PurchasePayment` não é uma transação PIX independente.

### 2.7 PixTransaction

Representa um PIX independente de uma compra.

Campos conceituais:
- `id`: UUID, PK.
- `paymentDate`: DATE.
- `amount`: DECIMAL(12,2).
- `recipient`: destinatário.
- `description`: descrição.
- `notes`: observações opcionais.
- `status`: estado lógico.
- `createdById`: FK para `User`.
- `createdAt`, `updatedAt`.

Regras:
- PIX não é automaticamente associado a uma compra.
- Relatórios apresentam PIX separado dos gastos de compras.
- Cancelamento/reversão lógica; registros cancelados não entram nos totais e podem ser reativados conforme permissão.

### 2.8 AuditLog

Registra operações relevantes para rastreabilidade.

Campos conceituais:
- `id`: UUID, PK.
- `userId`: FK nullable para `User`, pois algumas operações podem ocorrer sem usuário autenticado.
- `action`: ação executada, com até 50 caracteres; a lista de ações válidas fica no código (`AUDIT_ACTIONS`).
- `entityType`: tipo de entidade afetada, opcional, pois algumas ações não afetam um registro específico.
- `entityId`: identificador da entidade afetada, opcional.
- `oldValues`: JSON nullable com valores anteriores.
- `newValues`: JSON nullable com valores novos.
- `createdAt`: timestamp técnico.

Regras:
- Registro permanente; sem edição ou exclusão pelo fluxo normal. Um trigger no banco recusa `UPDATE` e `DELETE`.
- A chave estrangeira para `User` usa `ON DELETE RESTRICT`.
- Índices em `(entityType, entityId)`, `userId` e `createdAt`, para a consulta do Admin.
- Registrar operações relevantes, incluindo cancelamentos e reativações.
- Quando aplicável, gravar auditoria na mesma transação da operação de negócio.
- Os campos `password`, `passwordHash`, `token` e `tokenHash` são gravados como `[Redacted]`, em qualquer nível do JSON.

### 2.9 Notification

Representa uma notificação interna.

Campos conceituais:
- `id`: UUID, PK.
- `type`: tipo da notificação.
- `title`: título.
- `message`: mensagem.
- `entityType`: entidade relacionada, nullable.
- `entityId`: identificador relacionado, nullable.
- `createdAt`.

### 2.10 NotificationRecipient

Representa a entrega/visualização de uma notificação por usuário.

Campos conceituais:
- `id`: UUID, PK.
- `notificationId`: FK para `Notification`.
- `userId`: FK para `User`.
- `isRead`: indica leitura.
- `readAt`: timestamp nullable.
- `createdAt`.

Restrição: `UNIQUE(notificationId, userId)`.

### 2.11 Session

Representa uma sessão autenticada persistida no servidor.

Campos conceituais:
- `id`: UUID, PK.
- `userId`: FK para `User`.
- `tokenHash`: hash SHA-256 do token de sessão (`CHAR(64)`, único). O token só existe no cookie.
- `lastActivityAt`: última atividade válida.
- `expiresAt`: limite absoluto, 8 horas após o login.
- `revokedAt`: timestamp nullable para revogação.
- `createdAt`.

Regras:
- Inatividade máxima de sete minutos; `lastActivityAt` é atualizado a cada requisição válida.
- Sessão de usuário desativado não autoriza requisições.
- Sessão revogada ou expirada não pode autorizar requisições.
- Validar sessão no banco em cada requisição protegida.
- O token bruto não deve ser persistido no banco nem registrado em logs.

### 2.12 PasswordResetToken

Representa um token de recuperação de senha.

Campos conceituais:
- `id`: UUID, PK.
- `userId`: FK para `User`.
- `tokenHash`: hash do token.
- `expiresAt`: validade.
- `usedAt`: timestamp nullable após utilização.
- `createdAt`.

Regras:
- Token armazenado como hash.
- Uso único e validade limitada.
- Usuário desativado não pode recuperar a senha.
- Prazo exato e política de invalidação serão definidos antes da implementação.

## 3. Relações conceituais

```mermaid
erDiagram
    USER ||--o{ PURCHASE : creates
    USER ||--o{ PRODUCT : creates
    USER ||--o{ PIX_TRANSACTION : creates
    USER ||--o{ SESSION : owns
    USER ||--o{ PASSWORD_RESET_TOKEN : receives
    USER ||--o{ AUDIT_LOG : performs
    USER ||--o{ NOTIFICATION_RECIPIENT : receives
    SUPERMARKET ||--o{ PURCHASE : receives
    PURCHASE ||--|{ PURCHASE_ITEM : contains
    PURCHASE ||--o{ PURCHASE_PAYMENT : paid_by
    PRODUCT o|--o{ PURCHASE_ITEM : classifies
    NOTIFICATION ||--o{ NOTIFICATION_RECIPIENT : delivered_to
```

## 4. Integridade e transações

- Usar FKs para impedir referências órfãs.
- Aplicar `UNIQUE` para e-mail, CNPJ quando informado, chave fiscal quando informada e par de destinatário/notificação.
- Definir índices com base em filtros frequentes: datas, status, supermercado, autor, produto e relações de consulta.
- A proteção do limite de quatro usuários comuns ativos deve resistir a requisições concorrentes.
- Operações compostas, como compra + itens + pagamentos + auditoria, devem preservar atomicidade com transações.
- Validar consistência dos totais e pagamentos no backend; não confiar no frontend.

## 5. Consultas e dados derivados

- Histórico de preços será derivado de `PurchaseItem` associado a `Product`; não haverá tabela de histórico de preços no MVP.
- Frequência de produto = quantidade de compras/notas distintas que contêm o produto.
- Itens sem `productId` não participam de rankings e comparações padronizadas.
- Comparação de preços exige mesma apresentação e preço unitário comparável.
- Compras e PIX devem permanecer separados nos agregados e relatórios.

## 6. Pontos ainda não definidos

Os itens abaixo são decisões técnicas pendentes, não lacunas a serem preenchidas por suposição:

1. Enums definitivos de status e formas de pagamento e suas transições permitidas.
2. Fórmula e distribuição de descontos/acréscimos entre cabeçalho e itens.
3. Conversões de unidades e normalização de apresentações para comparação.
4. Campos exatos de auditoria e operações que podem não ter usuário autenticado.
5. ~~Política de renovação de sessão.~~ Definida: inatividade de 7 minutos, limite absoluto de 8 horas, cookie sem `Max-Age` e expiração controlada pelo banco.
6. Índices finais após análise das consultas e relatórios.
7. Prazo de validade e invalidação de tokens de recuperação.
8. Política de retenção, proteção e acesso aos dados fiscais em JSON.
9. Estratégia técnica transacional para impor o limite de quatro usuários comuns ativos.

## 7. Observação de implementação

Este é um modelo conceitual aprovado. Antes de criar migrations, revisar o `schema.prisma` completo, cardinalidades, nulabilidade, enums, restrições, índices, estratégia de concorrência e comportamento de transações. Não considerar o modelo pronto para produção apenas por estar documentado aqui.
