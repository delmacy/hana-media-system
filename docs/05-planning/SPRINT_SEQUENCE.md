# Sequenciamento de sprints do WBS de prontidão

**ID:** PLN-006  
**Versão:** 0.1.0  
**Status:** proposta de planejamento  
**Base:** [WBS de tarefas de prontidão](WBS_EXECUTION_TASKS.md)

Este sequenciamento agrupa as tarefas por ordem de bloqueio. Uma sprint só começa depois do gate da anterior, e nenhuma tarefa de uma sprint depende de uma tarefa que ainda esteja em outra sprint anterior. Dentro de cada sprint, os nós são apresentados em ordem topológica; tarefas do mesmo nível podem ser executadas em paralelo quando houver donos e arquivos independentes.

Não são issues nem autorização de execução. Antes do despacho, cada sprint precisa de um pacote aprovado com dono, revisor, SHA, arquivos, evidências e orçamento.

O [plano modular de execução](MVP_MODULAR_DEV.md) detalha as tarefas restantes por dependência, com seis ciclos isolados antes da homologação externa. Os ciclos técnicos preservam os critérios formais de aceite abaixo.

## Visão geral

| Sprint | Foco | Tarefas WBS | Entrada obrigatória | Saída / desbloqueio |
|---|---|---|---|---|
| S007 | Fundação, decisões e contratos sem integração | 1.1–1.5, 2.1–2.3, 3.1, 4.1, 6.1 | aprovação do PLN-005 | contratos e critérios estáveis |
| S008 | Modelo editorial, discovery e controles de fonte | 2.4–2.7, 3.2–3.6, 6.2–6.4 | S007 / GATE-FOUNDATION | proveniência, estados e políticas aprovados |
| S009 | Comercial e autorização de acesso | 4.2–4.7, 5.1–5.4 | S008 / GATE-MODEL + GATE-DISCOVERY | regras de assinatura e entitlement fechadas |
| S010 | Integrações, playback e operação | 3.7–3.9, 4.8–4.9, 5.5–5.8, 6.5–6.8 | S009 / GATE-COMMERCIAL + GATE-ACCESS | fluxos integrados e runbooks |
| S011 | Staging, recuperação e capacidade | 7.1–7.9 | S010 / GATE-OPS | ambiente descartável reproduzível |
| S012 | Regressão, RC e decisão de lançamento | 8.1–8.8 | S011 / GATE-STAGING | decisão formal de piloto ou retorno |

## Critério comum de passagem

Nenhum gate passa por ausência de erro apenas. O pacote precisa demonstrar, no SHA candidato:

1. todos os testes obrigatórios da sprint verdes;
2. nenhum teste obrigatório `skipped`, `todo`, `continue-on-error` ou mascarado;
3. testes negativos e de fronteira previstos executados;
4. evidências versionadas, logs redigidos e links reproduzíveis;
5. revisão do dono e do revisor independente;
6. zero bloqueador aberto e todas as pendências classificadas como não bloqueantes;
7. rollback ou retorno para a sprint de origem documentado.

Uma falha de teste mantém o gate aberto. O coordenador pode continuar tarefas independentes da mesma sprint, mas não pode iniciar a sprint seguinte usando uma exceção implícita.

## Testes antecipados e gates por sprint

Os testes de contrato e de decisão são antecipados para a primeira sprint possível. Assim, as sprints posteriores ficam responsáveis apenas por provar integração e comportamento real.

| Sprint | Testes que devem ser preparados/executados | Gate de passagem |
|---|---|---|
| S007 | `render-planning --check`, validação de links Markdown, schema dos exemplos de contrato, DAG sem ciclo, checklist DoR/DoD e teste negativo de segredo em documentação | GATE-FOUNDATION: contratos versionados, exemplos válidos, nenhum segredo, revisão dupla e todos os checks documentais verdes |
| S008 | testes unitários da máquina de estados, deduplicação/replay, proveniência sem direitos, allowlist/termos, rejeições de fonte e casos SSRF/rate-limit planejados | GATE-MODEL e GATE-DISCOVERY: transições inválidas rejeitadas, evidência de direitos obrigatória, política de fontes aprovada e casos negativos cobertos |
| S009 | testes de tabela para oferta/eligibilidade, assinatura de webhook, idempotência, estados de pagamento, expiração, revogação e isolamento entre contas/universos | GATE-COMMERCIAL e GATE-ACCESS: sandbox simulado sem cobrança real, webhook falso/duplicado tratado, nenhum entitlement concedido por estado inválido |
| S010 | integração PostgreSQL/Neo4j reais, contrato Bunny com dados sintéticos, E2E de autorização temporária, amostra grátis, retirada, falhas de banco, logs sem segredo e scans de segurança | GATE-DISCOVERY, GATE-COMMERCIAL, GATE-ACCESS e GATE-OPS: jornada sintética reproduzível, conta autorizada funciona, conta errada/expirada é recusada e observabilidade está disponível |
| S011 | `compose` descartável, readiness dos dois bancos, migração limpa e de upgrade, backup/restore de cada banco, restore integrado, smoke HTTP e teste de rollback | GATE-STAGING: ambiente recriável, RPO/RTO demonstrados, restauração consistente e smoke sem falha crítica |
| S012 | suíte completa de CI, regressão por domínio, Playwright crítico, jornada comercial sandbox, canais, discovery, performance/restore estendidos conforme risco e teste de rollback do RC | GATE-RC: checks do commit integrado verdes, sem bloqueador, evidência assinada e decisão formal de piloto ou retorno |

### Trabalho antecipável antes do S007

Enquanto a aprovação do WBS aguarda, podem ser preparados sem bloquear produto: catálogo de comandos de teste, fixtures sintéticas, seeds determinísticos, matriz de riscos, convenção de artefatos e esqueleto de checks documentais. Eles só entram no gate quando o dono e o SHA forem registrados; não devem criar uma falsa aprovação de implementação.

## S007 — Fundação sem bloqueios de integração

Objetivo: retirar ambiguidades de produto e preparar contratos que possam ser revisados sem depender de bancos, gateways ou fontes externas.

| Ordem | Tarefas | Execução |
|---|---|---|
| 1 | 1.1–1.5 | serial; fecha escopo, papéis, rastreabilidade, DoR/DoD e mudança |
| 2 | 2.1–2.3 | paralelo após 1.3; somente contratos e matrizes |
| 3 | 3.1 e 4.1 | paralelo após 1.3; contratos de candidatos e matriz oficial do Mercado Pago |
| 4 | 6.1 | após 4.1; inventário de configuração sem valores secretos |
| Gate | GATE-FOUNDATION | comprovar que todas as decisões de entrada estão versionadas e revisadas |

Não entram nesta sprint: webhooks reais, cobrança, importação, playback, migração de dados ou deploy.

## S008 — Modelo, fontes e direitos

Objetivo: concluir as partes que definem o que pode ser importado, como evolui e como os direitos são demonstrados, antes de ligar integrações.

| Ordem | Tarefas | Execução |
|---|---|---|
| 1 | 2.4–2.5 | paralelo; versionamento, replay, proveniência e evidência de direitos |
| 2 | 3.2–3.3 | após 3.1; estados, allowlist, termos e limites por fonte |
| 3 | 3.4–3.6 | após 3.2–3.3; adaptadores, deduplicação, revisão e takedown |
| 4 | 2.6–2.7 e 6.2–6.4 | após seus contratos; plano de compatibilidade, pacote do modelo e controles operacionais |
| Gate | GATE-MODEL + GATE-DISCOVERY parcial + GATE-OPS parcial | sem pendência de contrato ou política necessária à S009 |

## S009 — Comercial e entitlement

Objetivo: fechar as decisões de compra e autorização sem ainda depender de staging ou de uma fonte de mídia real.

| Ordem | Tarefas | Execução |
|---|---|---|
| 1 | 4.2–4.4 | serial; recorrência, cancelamento, reembolso, ofertas e elegibilidade |
| 2 | 4.5–4.7 | após 4.2–4.4; checkout, webhooks, estados e handoff de entitlement |
| 3 | 5.1–5.4 | após 2.1 e 4.7; política de universo, sessão, amostra e negação |
| Gate | GATE-COMMERCIAL + GATE-ACCESS parcial | políticas e contratos aprovados; sandbox ainda não homologado |

## S010 — Integração e operação

Objetivo: conectar os contratos aprovados, ainda em ambiente sintético/descartável, e preparar a operação observável.

| Ordem | Tarefas | Execução |
|---|---|---|
| 1 | 3.7–3.8 | após S008; handoff ao Bunny e matriz de abuso |
| 2 | 4.8 | após 4.3–4.7; roteiro de homologação sandbox |
| 3 | 5.5–5.7 | após 5.4 e 3.7; playback temporário, degustação e testes de revogação |
| 4 | 3.9, 4.9 e 5.8 | após os respectivos itens; relatórios dos gates |
| 5 | 6.5–6.8 | após 4.6, 5.4 e 6.1; observabilidade, runbooks e pacote operacional |
| Gate | GATE-DISCOVERY + GATE-COMMERCIAL + GATE-ACCESS + GATE-OPS | fluxos integrados demonstrados com dados sintéticos |

## S011 — Staging e recuperação

Objetivo: provar que o sistema pode ser instalado, observado e recuperado antes de qualquer piloto.

| Ordem | Tarefas | Execução |
|---|---|---|
| 1 | 7.1–7.3 | serial; ambientes, exposição de rede e pipeline |
| 2 | 7.4–7.5 | paralelo; planos de backup PostgreSQL e Neo4j |
| 3 | 7.6 | após 7.4–7.5; restauração integrada |
| 4 | 7.7–7.8 | após 7.3 e 7.6; capacidade, custos, smoke e parada |
| 5 | 7.9 | após 7.1–7.8; pacote de staging |
| Gate | GATE-STAGING | staging descartável reproduzível, com restauração demonstrada |

## S012 — Release candidate

Objetivo: validar o conjunto integrado e decidir entre piloto controlado e retorno para a sprint que originou a pendência.

| Ordem | Tarefas | Execução |
|---|---|---|
| 1 | 8.1 | matriz de regressão baseada em todos os gates anteriores |
| 2 | 8.2–8.4 | paralelo; jornada comercial, playback/canais e discovery/direitos |
| 3 | 8.5 | após os resultados; classificar bloqueadores e falhas de CI |
| 4 | 8.6 | somente sem bloqueador aberto; preparar RC |
| 5 | 8.7–8.8 | piloto, métricas, rollback e decisão formal |
| Gate | GATE-RC | lançamento não é automático; decisão pode ser retorno, piloto ou encerramento |

## Regra de não-bloqueio

Uma tarefa é movida para a sprint seguinte quando exige uma saída ainda não produzida pela sprint atual, envolve um sistema externo não disponível, ou requer decisão de produto, direitos, segurança ou orçamento. Não se contorna a dependência executando a tarefa com uma suposição não registrada. Se uma tarefa de uma sprint falhar, somente tarefas independentes continuam; o gate não fecha até a evidência ser refeita no mesmo SHA candidato.

## Ordem recomendada

`S007 → S008 → S009 → S010 → S011 → S012`

Esta ordem vai do menos bloqueante (governança e contratos) ao mais dependente (release integrado). Não há previsão de datas nesta versão; a duração e a capacidade devem ser estimadas somente após cada pacote passar pela Definition of Ready.

## Bloqueios inevitáveis restantes

Mesmo antecipando contratos, fixtures e testes, estes itens continuam inevitavelmente dependentes:

- decisão do produto sobre recorrência, reembolso, chargeback e amostra grátis;
- credenciais e homologação sandbox do Mercado Pago, sem uso de produção;
- contrato e autorização de acesso ao Bunny para uma coleção sintética;
- disponibilidade de PostgreSQL e Neo4j descartáveis para integração e restore;
- decisão formal de direitos/takedown para qualquer fonte externa;
- aprovação de staging e de piloto após o RC.

Nenhum desses bloqueios deve ser simulado como aprovado. Se permanecer aberto, a sprint pode produzir documentação e testes unitários, mas o gate correspondente fica `BLOCKED` e a próxima sprint não inicia.

## Estado de execução registrado

| Sprint | Estado atual | Evidência | Pendência que mantém o gate |
|---|---|---|---|
| S007 | concluída | lint, typecheck, build, testes unitários e checks documentais verdes | nenhuma |
| S008 | concluída no código atual | migrations, catálogo editorial, discovery, proveniência e testes PostgreSQL/Neo4j verdes | aceite formal do gate ainda é documental |
| S009 | implementação técnica concluída, homologação pendente | Mercado Pago Checkout Pro, `x-signature`, consulta autenticada, inbox idempotente e ativação transacional; testes com bancos reais verdes | sandbox oficial, política comercial e credenciais não produtivas |
| S010 | parcialmente antecipada | Bunny, playback, canais, observabilidade e testes negativos já existentes | relatório formal de gate e integração com o sandbox |
| S011 | tecnicamente concluída, staging operacional pendente | Compose, readiness, migrations, restore e smoke cobertos por CI/testes; `extended-validation.yml` executa a suíte sintética estendida | execução de staging separado e medição operacional |
| S012 | artefatos de release concluídos, promoção bloqueada | matriz, suíte completa e `release:manifest` com hashes verificáveis | depende de S009–S011 e decisão de piloto |

O código não marca S009 como aprovado em produção: o webhook só habilita o fluxo quando os segredos de sandbox estão configurados e a homologação comprovar o comportamento do provedor. As sprints seguintes podem continuar com testes sintéticos, mas seus gates permanecem fechados até essa evidência externa.
