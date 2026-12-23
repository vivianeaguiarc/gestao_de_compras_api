# Gestão de Compras — Especificação de Requisitos do MVP

**Documento:** Especificação de Requisitos de Software (SRS)  
**Versão:** 1.0 — revisão funcional consolidada  
**Data:** 29/11/2026  
**Status:** Requisitos funcionais revisados e aprovados pelo responsável pelo produto  
**Escopo:** MVP

---

## 1. Visão geral

O Gestão de Compras é uma aplicação para registrar e consultar compras realizadas em supermercados, organizar os produtos adquiridos, acompanhar gastos por período e comparar preços entre estabelecimentos.

O sistema também permite registrar pagamentos via PIX de forma independente das notas fiscais, mantendo consultas e totais próprios.

A aplicação será desenvolvida como um software convencional. Inteligência artificial será utilizada como ferramenta de apoio ao processo de desenvolvimento e aprendizado, não como funcionalidade embarcada no produto.

## 2. Objetivos do MVP

1. Registrar compras por leitura de QR Code de documentos fiscais ou lançamento manual.
2. Evitar o registro duplicado de uma mesma nota fiscal.
3. Consultar gastos por dia, semana, mês, ano ou intervalo personalizado.
4. Identificar produtos mais comprados.
5. Acompanhar a evolução dos preços dos produtos.
6. Comparar preços de produtos entre supermercados.
7. Registrar e consultar pagamentos PIX separadamente das compras.
8. Controlar usuários, permissões e auditoria.
9. Exportar relatórios em PDF e Excel.
10. Oferecer um Dashboard com indicadores e notificações internas.

## 3. Perfis de usuário e acesso

### 3.1 Administrador principal

- Haverá um único Admin principal.
- O Admin será criado durante a configuração inicial do sistema.
- Não será possível cadastrar outro Admin pelo painel.
- Poderá cadastrar, desativar e reativar usuários comuns.
- Poderá cadastrar, editar e desativar produtos padronizados.
- Poderá consultar e corrigir compras e PIX de qualquer usuário.
- Poderá consultar a auditoria completa.

### 3.2 Usuário comum

- Poderá lançar notas fiscais e compras manualmente.
- Poderá lançar e consultar PIX.
- Poderá corrigir, cancelar e reativar somente os próprios registros.
- Poderá consultar os dados gerais do sistema.
- Poderá associar itens de notas a produtos padronizados existentes.
- Poderá cadastrar um produto padronizado ainda não existente.
- Poderá corrigir, desativar, reativar e excluir os produtos que cadastrou.

### 3.3 Limite de usuários

- Um Admin principal.
- Até quatro usuários comuns ativos.
- Usuários desativados não contam no limite de quatro.
- Somente o Admin poderá cadastrar, desativar e reativar usuários.

## 4. Requisitos funcionais

### RN-001 — Agrupamento semanal

A semana será considerada de segunda-feira a domingo. Relatórios semanais utilizarão a data da compra para realizar o agrupamento.

### RN-002 — Registro de PIX

Os PIX serão lançamentos independentes das notas fiscais, com consultas e totais próprios. Não serão somados automaticamente ao total de compras.

Campos:
- Data do pagamento — obrigatório.
- Valor — obrigatório.
- Destinatário — obrigatório.
- Descrição — opcional.
- Observação — opcional.
- Usuário responsável — preenchido automaticamente pelo sistema.

### RN-003 — Correção de compras

- Usuário comum poderá corrigir somente compras registradas por ele.
- Admin poderá corrigir qualquer compra.
- Toda alteração deverá gerar registro de auditoria contendo compra, campo alterado, valor anterior, valor novo, usuário responsável e data/hora.

### RN-004 — Auditoria

O sistema deverá registrar operações relevantes, incluindo:
- Criação de nota fiscal/compra.
- Alterações de compras.
- Criação e alteração de PIX.
- Cadastro, desativação e reativação de usuários.
- Tentativas relevantes de operações não autorizadas.
- Cancelamentos e reativações de compras e PIX.
- Alterações de dados cadastrais relevantes.

A auditoria será permanente. A implementação poderá separar auditoria de alterações de dados e logs de segurança.

### RN-005 — Desativação de usuários

A exclusão de usuários será lógica, por desativação:
- O usuário desativado perderá acesso ao sistema.
- Compras, PIX e auditoria associados serão preservados.
- O Admin poderá reativar o usuário.
- Não haverá exclusão física dos registros históricos associados.

### RN-006 — Produtos equivalentes

- O sistema manterá cadastro de produtos padronizados.
- A associação entre itens importados e produtos padronizados será manual no MVP.
- Quando não houver correspondência, o usuário poderá deixar o item pendente de associação ou cadastrar o produto.
- O relatório de produtos mais comprados utilizará produtos padronizados.
- A frequência de um produto será calculada pela quantidade de notas fiscais em que aparece, e não pela quantidade de unidades adquiridas.

### RN-007 — Lançamento manual de compra

Campos:
- Data da compra — obrigatório.
- Nome do supermercado — obrigatório.
- CNPJ do estabelecimento — opcional.
- Valor total da nota — obrigatório.
- Desconto e acréscimo da nota — opcionais; zero quando não informados.
- Itens — opcionais. Em cada item informado, são obrigatórios o produto ou a descrição, a quantidade, o valor unitário e o valor total.
- Forma(s) de pagamento — opcionais, conforme RN-020.
- Observações — opcionais.

Uma compra só com data, supermercado e total entra nos gastos, mas não no histórico e na comparação de preços nem nos produtos mais comprados. Ela deverá aparecer identificada como "sem itens", e os itens poderão ser adicionados depois por quem a registrou ou pelo Admin.

Quando houver itens, o sistema deverá conferir a soma deles com o total da nota. Descontos, acréscimos e arredondamentos deverão ser representados sem comprometer a integridade financeira. Divergências deverão ser sinalizadas conforme RN-019.

### RN-008 — Leitura de QR Code e consulta fiscal

Fluxo esperado:
1. Ler o QR Code da nota fiscal.
2. Obter a URL de consulta fiscal.
3. Tentar consultar a fonte fiscal/SEFAZ.
4. Interpretar os dados fiscais disponíveis.
5. Apresentar os dados ao usuário para conferência.
6. Verificar possível duplicidade.
7. Salvar somente após confirmação explícita do usuário.
8. Se a consulta falhar, permitir lançamento manual.

A imagem, foto ou PDF original da nota fiscal não será armazenado no MVP.

**Validação técnica pendente:** a consulta automática depende do modelo de documento fiscal, disponibilidade e acessibilidade das páginas/serviços da SEFAZ, mecanismos de proteção e viabilidade de extração dos dados. Essa integração deverá ser investigada antes da definição da arquitetura.

### RN-009 — Permissões sobre PIX

- Usuário comum poderá cadastrar PIX e corrigir, cancelar ou reativar somente os próprios registros.
- Admin poderá cadastrar, consultar e corrigir todos os PIX.
- Alterações relevantes deverão gerar auditoria.

### RN-010 — Cadastro de produtos

- Todo usuário ativo poderá cadastrar produtos padronizados.
- Usuários comuns poderão editar, desativar, reativar e excluir somente os produtos que cadastraram; o Admin, todos.
- Todos os usuários ativos poderão consultar o catálogo.
- O mesmo produto não poderá ser cadastrado duas vezes: a combinação de nome, marca e apresentação é única, sem diferenciar maiúsculas, inclusive entre produtos desativados.
- Usuários comuns poderão associar itens de notas a produtos existentes.
- Um produto nunca utilizado poderá ser excluído fisicamente, para corrigir um cadastro feito por engano. Os dados excluídos ficarão na auditoria.
- Produtos já utilizados não poderão ser excluídos fisicamente, somente desativados.
- A desativação deverá preservar o histórico.

### RN-011 — Prevenção de duplicidade de notas

- A chave de acesso de 44 dígitos da NF-e/NFC-e será o identificador principal de duplicidade.
- Uma nota cuja chave já esteja cadastrada deverá ser rejeitada como duplicada.
- No lançamento manual, a chave deverá ser solicitada quando disponível.
- Sem chave, o sistema verificará uma combinação de dados e apresentará possíveis duplicidades para conferência.
- Compras diferentes no mesmo dia e supermercado serão permitidas.
- A combinação de dados sem chave é heurística, não garantia absoluta. O usuário deverá poder confirmar que se trata de outra compra legítima.

### RN-012 — Relatórios por período

O sistema oferecerá períodos predefinidos:
- Diário.
- Semanal — segunda-feira a domingo.
- Mensal.
- Anual.

Também permitirá intervalo personalizado com data inicial e final.

Os relatórios deverão apresentar totais, compras individuais e produtos mais frequentes no período. PIX permanecerá separado dos totais de compras.

### RN-013 — Consulta compartilhada dos dados

Todos os usuários ativos poderão consultar os dados gerais do sistema:
- Compras e notas fiscais.
- Totais.
- Produtos.
- PIX.

As permissões de alteração continuarão restritas conforme o perfil e a autoria do registro.

### RN-014 — Consulta da auditoria

Somente o Admin poderá consultar a auditoria completa, incluindo usuário responsável, operação, valores anteriores e novos, e data/hora. Usuários comuns não terão acesso à tela de auditoria.

### RN-015 — Correção de notas importadas

- Notas importadas por QR Code poderão ser corrigidas conforme as mesmas permissões das demais compras: usuário corrige as próprias; Admin corrige todas.
- Toda correção deverá gerar auditoria permanente.
- A chave de acesso fiscal deverá ser preservada e não poderá ser alterada livremente.
- Os dados originais importados deverão ser preservados no histórico de auditoria quando houver correção.

### RN-016 — Cancelamento de compras

- O cancelamento será lógico.
- Usuário comum poderá cancelar as próprias compras; Admin poderá cancelar qualquer compra.
- A compra permanecerá armazenada e consultável com status cancelado.
- Compras canceladas não participarão dos totais nem da frequência de produtos.
- O cancelamento deverá gerar auditoria.
- Uma compra registrada por engano poderá ser excluída fisicamente, mas só depois de cancelada, para que uma compra ativa nunca seja apagada em um só passo. Vale a mesma permissão do cancelamento. A compra é apagada com os itens e os pagamentos, sem volta, e a cópia completa fica na auditoria.

### RN-017 — Cancelamento de PIX

- O cancelamento será lógico.
- Usuário comum poderá cancelar os próprios PIX; Admin poderá cancelar qualquer PIX.
- O registro permanecerá armazenado com status cancelado.
- PIX cancelados não participarão dos totais de pagamentos.
- O cancelamento deverá gerar auditoria.

### RN-018 — Reativação de compras e PIX

- Compras e PIX cancelados poderão ser reativados.
- Usuário comum poderá reativar somente os próprios registros; Admin poderá reativar qualquer registro.
- A reativação fará o registro voltar a participar dos relatórios e totais.
- A operação deverá gerar auditoria.
- O histórico de cancelamento e reativação deverá ser preservado.
- Uma compra cancelada não poderá ser editada; é preciso reativá-la antes.

### RN-019 — Descontos, acréscimos e divergências

- O sistema deverá armazenar os valores originais dos itens, descontos, acréscimos e total final da nota.
- O total final da nota será utilizado nos relatórios financeiros.
- Descontos e acréscimos deverão ser identificados separadamente, com um valor de cada para a nota inteira. Não haverá desconto por item no MVP: o item é registrado pelo preço pago.
- Quando houver itens, o sistema conferirá se `soma dos itens − desconto + acréscimo = total da nota`.
- O valor de cada item será conferido com `quantidade × valor unitário`, arredondado para 2 casas, com tolerância de 1 centavo, porque os caixas arredondam de formas diferentes.
- Divergências deverão gerar aviso, sem impedir o registro. Vale sempre o valor informado na nota.
- O sistema não deverá alterar valores automaticamente para forçar igualdade.

### RN-020 — Formas de pagamento da compra

Cada compra poderá ter uma ou mais formas de pagamento, cada uma com seu respectivo valor.

Opções do MVP:
- Dinheiro.
- PIX.
- Cartão de débito.
- Cartão de crédito.
- Vale-alimentação/refeição.
- Outros.

Informar a forma de pagamento é opcional. Quando informada, a soma dos valores deverá corresponder ao total da nota. Em caso de divergência, o sistema deverá apresentar um aviso.

Os valores de pagamentos vinculados à compra serão informações de pagamento e não deverão ser somados novamente aos gastos nem confundidos com os lançamentos PIX independentes da RN-002.

### RN-021 — Administração de usuários

- O sistema terá um Admin principal e até quatro usuários comuns ativos.
- Somente o Admin poderá cadastrar, desativar e reativar usuários.
- Usuários desativados não contarão no limite de quatro.
- Não será permitido cadastrar outro Admin pelo painel.

### RN-022 — Autenticação e recuperação de senha

- A autenticação será realizada por e-mail e senha.
- O e-mail deverá ser único.
- Senhas deverão ser armazenadas com hash seguro, nunca em texto puro.
- Usuários desativados não poderão autenticar.
- O sistema identificará automaticamente o usuário responsável pelas operações.
- O Admin será criado na configuração inicial.
- Qualquer usuário poderá solicitar a recuperação da própria senha por e-mail.

**Proposta técnica aprovada em nível de comportamento:** recuperação por link com token temporário, de uso único e validade limitada. Parâmetros de segurança e implementação deverão ser definidos no projeto técnico.

### RN-023 — Unidades de medida

Cada produto padronizado deverá possuir unidade de medida compatível com sua apresentação. Exemplos de unidades:
- UN — unidade.
- KG — quilograma.
- G — grama.
- L — litro.
- ML — mililitro.
- PCT — pacote.
- DZ — dúzia.

A quantidade comprada será registrada conforme a unidade definida para o produto.

### RN-024 — Variações de embalagem

Cada variação de embalagem será cadastrada como um produto padronizado separado.

Exemplo:
- Arroz Marca X — pacote de 1 kg.
- Arroz Marca X — pacote de 5 kg.

Isso evita misturar apresentações diferentes em relatórios e comparações.

### RN-025 — Histórico e evolução dos preços

O sistema permitirá consultar a evolução histórica dos preços dos produtos padronizados usando os valores registrados nas notas fiscais.

O relatório deverá apresentar:
- Produto e apresentação.
- Data da compra.
- Supermercado.
- Preço unitário.
- Variação entre compras.
- Menor e maior preço no período.

A comparação deverá considerar a mesma apresentação do produto.

### RN-026 — Comparação de preços entre supermercados

O sistema permitirá comparar os preços dos mesmos produtos padronizados entre diferentes supermercados.

O relatório deverá apresentar:
- Produto e apresentação.
- Supermercados onde o produto foi encontrado.
- Preço registrado em cada estabelecimento.
- Menor e maior preço.
- Preço médio por estabelecimento.
- Data da última compra.
- Filtro por período.

A comparação deverá considerar a mesma apresentação do produto e os preços unitários registrados nas notas fiscais. Produtos de embalagens diferentes não serão comparados diretamente.

### RN-027 — Cadastro e identificação de supermercados

- O sistema manterá cadastro próprio de supermercados.
- O CNPJ será o identificador principal quando disponível.
- O nome do estabelecimento será armazenado.
- Durante a importação, o sistema tentará reconhecer estabelecimentos já cadastrados.
- Será permitido cadastro manual quando o CNPJ não estiver disponível.
- O sistema deverá evitar cadastros duplicados: o CNPJ é único, inclusive entre supermercados desativados. Entre os supermercados sem CNPJ, o nome não pode se repetir, sem diferenciar maiúsculas.
- Cada filial é um supermercado próprio, com o seu CNPJ; o nome pode se repetir entre elas.
- O CNPJ informado deverá ter dígitos verificadores válidos. São aceitos os formatos numérico e alfanumérico, com ou sem pontuação.
- Todo usuário ativo poderá consultar e cadastrar supermercados. Usuários comuns poderão editar, desativar, reativar e excluir somente os que cadastraram; o Admin, todos.
- Um supermercado nunca utilizado em compras poderá ser excluído fisicamente, para corrigir um cadastro feito por engano. Os dados excluídos ficarão na auditoria. Os já utilizados só poderão ser desativados.
- A desativação de um supermercado não poderá apagar o histórico de compras.

### RN-028 — Produtos não identificados

Quando um produto ainda não estiver cadastrado:
- O sistema importará e preservará a descrição original do item.
- O usuário poderá associar o item a um produto padronizado existente.
- Se não houver correspondência, poderá deixar o item pendente de associação.
- O produto padronizado poderá ser cadastrado e a associação, realizada posteriormente.
- Enquanto estiver pendente, o item não participará dos relatórios de produtos mais comprados nem das comparações de preços.

### RN-029 — Despesas adicionais

**Decisão: não incluir no MVP um cadastro separado de despesas adicionais**, como taxas de entrega, serviços ou embalagens cobradas separadamente.

O sistema continuará registrando o total final da nota e manterá o tratamento de descontos e acréscimos já definido na RN-019.

### RN-030 — Exportação de relatórios

Todos os usuários ativos poderão exportar relatórios em:
- PDF — leitura, impressão e compartilhamento.
- Excel (.xlsx) — análise, filtros e cálculos adicionais.

Relatórios contemplados:
1. Compras por período.
2. Resumo de gastos.
3. Produtos mais comprados.
4. Histórico de preços.
5. Comparação de preços entre supermercados.
6. Lançamentos PIX.

A exportação deverá respeitar os filtros aplicados e manter PIX separado dos valores de compras.

### RN-031 — Dashboard

O Dashboard será a tela inicial do sistema e apresentará:
- Total de compras do mês.
- Total de compras da semana.
- Total de PIX do mês, separado das compras.
- Quantidade de notas fiscais lançadas.
- Produtos mais comprados.
- Últimas compras registradas.
- Quantidade de produtos pendentes de associação.

Os dados deverão respeitar as regras de cancelamento e reativação.

### RN-032 — Filtros do Dashboard

O usuário poderá filtrar o Dashboard por:
- Hoje.
- Esta semana — segunda-feira a domingo.
- Este mês.
- Este ano.
- Intervalo personalizado — data inicial e final.

Todos os indicadores deverão ser atualizados conforme o período selecionado. Compras e PIX continuarão apresentados separadamente.

### RN-033 — Notificações internas

O sistema terá notificações internas para:
- Produtos pendentes de associação.
- Falhas na consulta fiscal pelo QR Code.
- Possíveis notas fiscais duplicadas.
- Divergências entre itens e total da nota.
- Divergências entre total da nota e formas de pagamento.

As notificações serão informativas e não bloquearão operações que possam prosseguir com segurança.

## 5. Regras transversais e integridade dos dados

1. Registros de PIX cancelados não serão apagados fisicamente. Compras canceladas só poderão ser apagadas pela exclusão da RN-016, com a cópia na auditoria.
2. Reativar um registro fará com que ele volte a participar dos relatórios aplicáveis.
3. Toda alteração relevante deverá preservar autoria, data/hora e histórico.
4. Os dados financeiros deverão ser armazenados com precisão decimal apropriada; não se deve utilizar ponto flutuante binário para cálculos monetários.
5. Valores de pagamentos associados a uma compra não poderão ser contabilizados novamente como gastos independentes.
6. Produtos de apresentações diferentes não deverão ser comparados diretamente.
7. Itens sem associação a produto padronizado deverão preservar a descrição original da nota.
8. A consulta geral dos dados será compartilhada entre usuários ativos, mas alterações continuarão sujeitas às permissões.

## 6. Dados e retenção

- Dados estruturados de compras, itens, produtos, quantidades, valores, PIX, relatórios derivados e auditoria serão mantidos permanentemente.
- Não haverá exclusão automática mensal ou anual.
- Não haverá rotina automática de limpeza de dados.
- A imagem, foto ou PDF original da nota fiscal ficará fora do MVP e poderá ser avaliada em uma evolução futura.

## 7. Fora do escopo do MVP

- Armazenamento da imagem, foto ou PDF original da nota fiscal.
- Identificação automática de equivalência entre produtos.
- Cadastro separado de despesas adicionais, como taxas de entrega ou serviços.
- Funcionalidades de IA dentro do produto.
- Cadastro de múltiplos administradores pelo painel.
- Exclusão física de PIX, de compras ativas ou de produtos e supermercados que já tenham histórico associado.

## 8. Pontos que exigem validação técnica

Os requisitos funcionais estão aprovados, mas as decisões abaixo precisam de investigação antes da definição final da arquitetura e da implementação:

1. **Consulta fiscal por QR Code:** verificar modelos de QR Code suportados, disponibilidade dos portais/serviços fiscais, limitações de acesso, mecanismos anti-automação e confiabilidade da extração.
2. **Documentos fiscais suportados:** confirmar quais modelos de notas serão aceitos no MVP e quais campos podem ser obtidos em cada um.
3. **Estratégia de importação:** definir como tratar dados ausentes, divergências e diferentes formatos de retorno fiscal.
4. **Recuperação de senha:** definir provedor de e-mail, expiração do token, limites de tentativas e demais controles de segurança.
5. **Unidades e preços:** definir normalização e conversões necessárias para garantir que preço unitário e quantidade sejam comparáveis de forma consistente.
6. **Identificação de supermercados:** resolvido para o cadastro manual, conforme a RN-027. Falta definir o reconhecimento do estabelecimento durante a importação fiscal.
7. **Exportações:** definir limites de volume, paginação e layout dos arquivos PDF e Excel.
8. **Notificações:** definir se serão persistentes, se terão estado de leitura e como serão apresentadas no painel.
9. **Auditoria e segurança:** definir política de retenção técnica, proteção contra alteração indevida e tratamento de eventos de segurança.
10. **Datas e períodos:** definir fuso horário de referência e regras de armazenamento/consulta para evitar divergências nos limites de dia, semana e mês.

Esses pontos não reabrem as decisões funcionais aprovadas; são atividades de validação e detalhamento técnico.

## 9. Critérios gerais de aceite do MVP

O MVP poderá ser considerado funcionalmente aceito quando:
- Usuários autenticarem e acessarem conforme seus perfis.
- O Admin administrar usuários e produtos dentro das regras.
- Compras puderem ser lançadas manualmente e, caso a viabilidade técnica seja confirmada, por QR Code.
- O sistema impedir duplicidade pela chave fiscal e sinalizar possíveis duplicidades sem chave.
- Compras e PIX puderem ser corrigidos, cancelados e reativados conforme as permissões.
- Auditoria registrar as operações relevantes.
- Relatórios e Dashboard apresentarem os períodos e totais corretos.
- Produtos padronizados e pendentes forem tratados conforme as regras.
- Histórico e comparação de preços respeitarem as apresentações dos produtos.
- Exportações PDF e Excel funcionarem com os filtros aplicados.
- Notificações internas forem apresentadas nos casos definidos.
- Dados cancelados, históricos e auditoria forem preservados.

## 10. Próxima etapa do projeto

Com a revisão funcional encerrada, a próxima etapa recomendada é o **planejamento técnico**, nesta ordem:

1. Validar a viabilidade da integração fiscal por QR Code.
2. Definir requisitos não funcionais (segurança, disponibilidade, desempenho, backup e observabilidade).
3. Comparar e escolher a stack tecnológica.
4. Definir arquitetura, módulos, entidades e relacionamentos.
5. Planejar entregas incrementais e critérios de teste.
6. Preparar o contexto do projeto para o desenvolvimento assistido por IA.

A escolha de tecnologias e a arquitetura não fazem parte das decisões funcionais deste documento e deverão ser tratadas na próxima etapa.
