# HANA Media System — Implementation Plan

**ID:** PLN-001
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** baseline aprovada em 2026-12-11; GATE-00, GATE-01 e GATE-02A aceitos em 2026-12-12, com evidências em [Foundation Acceptance](FOUNDATION_ACCEPTANCE.md), [UI Foundation Acceptance](UI_FOUNDATION_ACCEPTANCE.md) e [Consumer Experience Acceptance](CONSUMER_EXPERIENCE_ACCEPTANCE.md). Escopo de produto, dois SGBDs e CI obrigatório preservados. Os WPs são agrupadores de capacidade; tarefas concluídas e limitações são rastreadas por PR e evidência, sem alterar requisitos aprovados. Revisão independente não bloqueia merge até o MVP, conforme GOV-MAIN-001.
**Referências:** [MVP Scope](../01-product/MVP_SCOPE.md), [Product Roadmap](../01-product/PRODUCT_ROADMAP.md), [System Architecture](../03-engineering/SYSTEM_ARCHITECTURE.md), [Knowledge Graph Architecture](../03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md), [Backend Architecture](../03-engineering/BACKEND_ARCHITECTURE.md), [Frontend Architecture](../03-engineering/FRONTEND_ARCHITECTURE.md), [Component Registry](../02-design/COMPONENT_REGISTRY.md), [Deployment](../04-infrastructure/DEPLOYMENT.md), [Security](../04-infrastructure/SECURITY.md), [Disaster Recovery](../04-infrastructure/DISASTER_RECOVERY.md), [Agent Governance](AGENT_GOVERNANCE.md), [Testing Strategy](TESTING_STRATEGY.md).

## 1. Objetivo, escopo e convenções

Transformar especificações em entregas pequenas, verificáveis e integráveis. Três núcleos: frontend, acervo, comercial/financeiro. Doramas tradicional, Single Pass R$9,90/mês, demais passes configurados/inativos; sem meta arbitrária de tamanho do acervo. Conteúdo autorizado e direitos verificados. PostgreSQL transacional e grafo canônico descritivo desde EP-00 conforme ADR-DATA-001; Neo4j candidato. Bunny Stream escolhido, Hostinger, Next.js/NestJS, Compose, Traefik, monólito modular API/worker. Não confundir tecnologia candidata com escolha definitiva de versão/edição. Nenhuma cobrança, publicação ou deploy real sem autorização.

EP-nn épico, WP-nn-nn pacote de trabalho, SL-nn fatia de integração, GATE-nn marco verificável. IDs novos propostos, não reutilizam FO/BO/CS/INF/PG/BLK/CARD/ENT/QA/ST/LT/DRT. WP não equivale necessariamente a uma única issue/PR: decompor em tarefas pequenas sob GOV-001, com base commit, paths, owner, contratos, dependências, critérios e testes. Dependência na tabela refere-se a capacidade integrada suficiente, não obrigação de encerrar todo épico. BACKLOG/REFINING/READY/IN_PROGRESS/BLOCKED/IN_REVIEW/CI_FAILED/ACCEPTED/MERGED/VERIFIED_STAGING/RELEASED conforme GOV-001. Nenhum WP marcado DONE sem evidência; docs existentes são insumos, não prova de execução.

## 2. Estratégia de entrega e dependências

Fatias verticais, não waterfall de todas as telas, depois todo backend e só depois testes. UI pode iniciar com fixtures tipadas, depois backend real com provedores externos simulados, depois sandbox oficial. Fazer contrato mínimo e thin slice ponta a ponta antes de multiplicar componentes. O primeiro pipeline CI executável entra nos primeiros PRs de EP-00, evolui com testes reais; não esperar o WP-00-10 para começar CI. QA-001 obrigatório desde fundação, sem testes vazios ou gates fictícios. PRs pequenos e mudanças de contratos/schemas coordenadas; revisão independente é recomendada, mas não bloqueia merge até o MVP (GOV-MAIN-001). Não criar todos 49 blocos, 21 módulos ou funcionalidades futuras antes de entregar Home/catálogo. Não construir orquestrador próprio.

```mermaid
flowchart LR
 F[EP-00 Foundation] --> UI[EP-01 UI foundation]
 F --> CAT[EP-03 Catalog and media]
 UI --> CON[EP-02 Consumer fixtures]
 CAT --> CON
 F --> ID[EP-04 Identity and commercial]
 CAT --> ID
 CON --> INT[EP-05 Real integrations]
 ID --> INT
 CAT --> INT
 INT --> Q[EP-06 Homologation]
 Q --> P[EP-07 Production]
```
Diagrama de dependências de integração, não sequência rígida. EP-02 protótipo/fixtures não espera EP-03; integração de catálogo real espera fatia de EP-03. EP-04 identidade e financeiro mock podem iniciar após fundação/contratos; autorização premium depende de referências SQL, rights/publicação e mídia validadas. Prova de conceito de Bunny/canais/pagamento pode antecipar risco em sandbox autorizado sem ativar produção. Segurança e testes atravessam todas etapas; EP-06 consolida evidência, não inaugura qualidade.

## 3. EP-00 — Foundation

| WP | Pacote | Dependências | Entregável e aceite | Papel proposto |
|---|---|---|---|---|
| WP-00-01 | Repository Foundation | GOV-001 e docs aprovados | estrutura monorepo, lockfile, versões fixadas, scripts comuns, ignore, templates PR/issue, setup reproduzível | AGT-010/003 |
| WP-00-02 | Local Environment | 00-01 | Compose dev, redes/volumes isolados, .env.example sintético, health e reset seguro, dois bancos sem exposição pública | AGT-010 |
| WP-00-03 | Relational Foundation | 00-01/02 | PostgreSQL, ORM candidato validado, migrations e roles, seed sintético, testes empty/upgrade | AGT-008 |
| WP-00-04 | Graph Foundation | 00-01/02 | Neo4j candidato, driver, constraints/índices, migrations e fixtures, testes reais | AGT-008 |
| WP-00-05 | Application Foundation | 00-01, contratos mínimos 00-06 | apps web/api/worker compiláveis, config schema, readiness/liveness, erro/correlation e integração mínima | AGT-006/007 |
| WP-00-06 | Shared Contracts | 00-01 | DTOs versionados, error envelope, IDs, ports e eventos mínimos, server/client boundaries | AGT-003/007 |
| WP-00-07 | Test Foundation | 00-01, 00-02/03/04 conforme teste | runner unit/component/integration/E2E, fixtures sintéticas, comandos e relatórios | AGT-011 |
| WP-00-08 | Continuous Integration | 00-01; incremental 00-05/07 | pr-checks.yml executável inicial nos primeiros PRs, lint/typecheck/build/test conforme código, gates agregados, scans, Compose, proteção main verificada quando suportada | AGT-010/011 |
| WP-00-09 | Mock Foundation | 00-05/06/07 | ports/adapters mínimos de mídia/canais/financeiro/metadados, fixtures/clock, fail closed prod; cenários completos nas fatias seguintes | AGT-009 |
| WP-00-10 | Foundation Acceptance | 00-01..09 | clone/setup, CI positivo e negativo proposital em branch descartável autorizada, integração real dos dois bancos e prova de que gate bloqueia falha | AGT-011/012 |

### Decomposição executável proposta para aprovação de execução

Cada subtask produz um PR revisável; IDs WP permanecem como agrupadores. Dependência `Txx` significa aceite integrado da tarefa correspondente. Os gates são bloqueantes: não iniciar consumidor antes da evidência do pré-requisito.

| Tarefa | Pacote / caminhos previstos | Dependências | Aceite verificável e regressão | Gate |
|---|---|---|---|---|
| EP00-T01 | Baseline e convenções; README, índice, decisões, contribuição, templates | Nenhuma | Inventário reflete o commit; decisões aprovadas separadas de candidatos; templates exigem refs, escopo, aceite e testes; links relativos válidos | G00-A: governança publicada |
| EP00-T02 | Workspace e runtime; package manager, Node, scripts e `.gitignore` | T01 | Clone limpo instala por lockfile; scripts comuns falham em erro; nenhuma mídia/segredo/.env local entra no Git | G00-B: clone reproduzível |
| EP00-T03 | Compose DEV; PostgreSQL e Neo4j candidato em redes privadas/volumes próprios | T02; versões/edição documentadas | `compose config` válido; healthchecks; sem portas públicas por padrão; credenciais sintéticas por env; reset restrito a DEV e testado sem tocar dados fora do projeto | G00-C: bancos locais isolados |
| EP00-T04 | Persistência SQL; schema/migrations/seed mínimos | T03; escolha ORM aprovada tecnicamente | migration em banco vazio e upgrade; seed idempotente; teste com PostgreSQL real; prova de autoridade SQL conforme ADR-DATA-001 | G00-D: SQL validado |
| EP00-T05 | Persistência grafo; driver, migração/constraints e fixtures descritivas | T03; versão/edição Neo4j validadas | testes no Neo4j real; IDs estáveis; nenhum direito/entitlement no grafo; scripts de banco vazio e upgrade/reconciliação documentados | G00-E: grafo validado |
| EP00-T06 | Contratos compartilhados; erros, IDs, eventos e limites server/client | T02; decisão de formato | tipos/validação exercitados; nenhum segredo ou implementação de provedor atravessa contrato; teste unitário e contrato | G00-F: contratos estáveis |
| EP00-T07 | Skeleton web Next.js, API NestJS e worker NestJS | T02, T06 | lint, typecheck e build executam; readiness verifica dependências sem expor segredo; teste unitário smoke; worker não duplica lógica de API | G00-G: aplicações mínimas |
| EP00-T08 | Test harness e fixtures sintéticas | T02, T03, T04, T05 conforme suite | comandos unit/integração documentados; isolamento e limpeza confirmados; regressão para conexão indisponível e fixtures proibidas em produção | G00-H: testes confiáveis |
| EP00-T09 | CI incremental e checks de PR | T02; T07/T08 incrementais | Actions executa lint, tipos, build, testes e Compose conforme prontidão; integração real dos dois bancos; check agregado falha em job falho/cancelado/ausente; Actions pinadas por SHA e permissões mínimas | G00-I: CI bloqueante |
| EP00-T10 | Adapters mock-first (pagamento, mídia, canal, metadados) | T06, T07, T08 | contrato compartilhado; cenários determinísticos sucesso/timeout/duplicidade; regra de domínio idêntica; configuração prod rejeita mock; testes negativos | G00-J: mocks sem bypass |
| EP00-T11 | Aceitação de fundação e integração ponta a ponta | T01–T10 | clone/setup documentados reproduzidos; bancos reais descartáveis; CI positivo e falho demonstrados em branches de teste; checks verdes e evidência nos PRs; revisão independente pode ser solicitada, sem bloquear merge até o MVP | GATE-00 |

Ordem crítica: T01 → T02 → T03 → T04/T05; T02 → T06 → T07; T03–T05 → T08; T02 e T07/T08 → T09 incremental; T06–T08 → T10; todos → T11. T04/T05 podem ocorrer em paralelo apenas após T03 e ownership separado. Não fixar candidato técnico pendente sem registrar evidência e decisão. Neste host Docker não está disponível por virtualização desabilitada no firmware: `npm run check` local passou, com os quatro testes de integração dos bancos pulados por ausência dos serviços. O GitHub Actions validou o runtime Compose isolado, PostgreSQL/Neo4j reais descartáveis, migrations empty/upgrade e os healthchecks. A execução Compose local e seu reset permanecem sem comprovação neste host.

Dependências abreviadas 00-xx = WP-00-xx. WP-00-08 inicia assim que scripts reais existirem, não ao final. Por GOV-MAIN-001, a `main` exige PR atualizada com checks verdes e zero aprovações obrigatórias durante o MVP; Actions continuam ativas e o responsável autorizado confere todos os checks antes de integrar via PR. Reavaliar proteção após o MVP. Não criar workflows de deploy que finjam operar com host/registry inexistentes: release-build/staging/promote evoluem quando pré-requisitos existirem. Ferramentas candidatas: pnpm workspace, Drizzle, Neo4j driver oficial, Vitest/Jest por necessidade, Playwright, Testing Library, Storybook, k6; validar versões/licenças, não instalar redundâncias. Resolver paths infra/ e compose.prod.yaml vs compose.production.yaml na fundação, uma convenção canônica, não árvores duplicadas.

GATE-00 — ACEITO EM 2026-12-12: ambiente inicial reproduzível em CI, dois bancos reais descartáveis, Compose isolado, aplicação mínima, contratos, fixtures, CI positivo/negativo e configuração/segurança mínimas. Ver [Foundation Acceptance](FOUNDATION_ACCEPTANCE.md) para PRs, run IDs, comandos e limitação de execução Docker local. Não requer compra de VPS ou provedor.

## 4. EP-01 — Visual Foundation

| WP | Pacote | Dependência | Entregável e aceite |
|---|---|---|---|
| WP-01-01 | Design Tokens | 00-05/06 | tokens semânticos, tema neutro e Doramas, tipografia, estados e contraste conforme DS-001 |
| WP-01-02 | Primitives | 01-01 | inputs, botões, foco, feedback e acessibilidade; reutilizar base shadcn quando adequada |
| WP-01-03 | Component Gallery | 01-01/02 | catálogo de componentes elaborados por ID, variantes, estados, viewport e exemplos/testes; não apenas primitivas |
| WP-01-04 | Consumer Shell | 01-02/03 | TPL-001, BLK-001/002, rotas e contexto ENG-007; multiuniverso preparado mas somente Doramas visível |
| WP-01-05 | Admin Shell | 01-02/03 | TPL-002, BLK-101/102/103/104/105/106 conforme necessidade das primeiras telas; sem dashboard BI |
| WP-01-06 | Content Cards and Shelves | 01-03/04 | CARD-001/002/003, BLK-003/004/005; carrossel/grid/lista, estados e stories |
| WP-01-07 | Interaction Engines | 01-06 | PCE ENG-001, HSP ENG-002, coordenação e fallback; prova A/B de expansão antes de fixar modo final |

FO-01/02/03/04, PG-001/002 e shells; usar IDs existentes. Testes QA-R01, componentes/visual regression controlada, keyboard, focus, touch, viewport, reduced motion, limpeza de listeners e sem fetch por frame. HSP limitado por orçamento, PCE final é decisão experimental: não cristalizar variante sem evidência/aprovação. GATE-01 — ACEITO EM 2026-12-12: biblioteca viva, shells navegáveis e componentes essenciais demonstrados/testados, sem exigir todos componentes futuros. Evidências em [UI Foundation Acceptance](UI_FOUNDATION_ACCEPTANCE.md).

## 5. EP-02 — Consumer Experience

| WP | Pacote | Dependência | Entregável e aceite |
|---|---|---|---|
| WP-02-01 | Home/Catalog | 01-04/06/07 | PG-001/002, stage/shelves, filtros país, alternância visual, PCE e HSP, fixtures e integração posterior |
| WP-02-02 | Work Hub | 02-01 | PG-003, BLK-009..013/017/018, ficha independente de mídia, disponibilidade e episódios, elenco e relações básicas |
| WP-02-03 | Universal Player | 02-02, 00-09 | PG-004, BLK-014/015, ENG-004, HLS/MP4 autorizado local, controles, legendas, erros, continuidade; capacidade/fallback |
| WP-02-04 | Local Search | 02-01, contrato catálogo | PG-005, BLK-019, títulos/aliases e no-result; busca real após WP-03-03 |
| WP-02-05 | Library and Resume | 02-02/03 | PG-006, BLK-020, CARD-003, histórico/salvos/progresso fixture; real depende WP-04-06 |
| WP-02-06 | Discovery minimum | decisão FO-07, 02-01 | reuso de catálogo e promoções autorizadas; feed avançado não bloqueador, condicional à aprovação |
| WP-02-07 | Consumer Integration | 02-01..05 e fatias EP-03/04 | trocar adapters fixture por HTTP, preservar contratos, autorização real mock externa, jornada integrada |

FO-02..09; testes QA-R01/02/07/08, rotas, UI states, acessibilidade, player, progress conflict, no public premium fallback. GATE-02A — ACEITO EM 2026-12-12: frontend navegável com fixtures e player local, sem afirmar assinatura real. Evidências em [Consumer Experience Acceptance](CONSUMER_EXPERIENCE_ACCEPTANCE.md). GATE-02B: mesmas jornadas integradas a APIs e regras reais após fatias EP-03/04. Não criar feed/recomendador avançado, GraphRAG, perfis extensos de artistas ou apps nativos.

## 6. EP-03 — Catalog & Media Operations

| WP | Pacote | Dependência | Entregável e aceite |
|---|---|---|---|
| WP-03-01 | Catalog Identity & Universe | 00-03/04/06 | CS-03/04; Universe/WorkUniverse SQL, Work/Season/Episode no grafo, UUID/constraints, organização/créditos básicos |
| WP-03-02 | Projection & Reconciliation | 03-01 | WorkRef/SeasonRef/EpisodeRef, outbox em cada origem, inbox, idempotência/revisões/tombstones, gates e recuperação |
| WP-03-03 | Catalog Read & Search | 03-01/02 | CS-14/04, busca local e relações básicas, batch gate de visibilidade SQL, paginação/limites |
| WP-03-04 | Backoffice Catalog | 03-01/02, 01-05 | PG-102..105, ficha/temporada/episódio/universo, metadados, direitos e auditoria mínima |
| WP-03-05 | Administrative Metadata Import | 03-04, 00-09 | TVmaze mock/contrato, dedup por namespace e procedência, revisão manual; integração controlada EP-05 |
| WP-03-06 | Media and Ingestion | 03-02/04, 00-09 | CS-05; LocalMediaProvider, batch/individual, manifest, fila, associação, retry, processamento simulado, asset validado |
| WP-03-07 | Rights and Publication | 03-04/06 | CS-04/13; direitos SQL, publicação integral/progressiva/agendada, suspensão, disponibilidade derivada |
| WP-03-08 | Editorial Curation | 03-03/07, 01-05/06 | PG-107, shelf/stage, BLK-114/115, publicação sem deploy |
| WP-03-09 | Catalog-to-Player Slice | 03-03/06/07/08, 02-03 | obra/episódio cadastrado -> ref -> mídia local -> QC -> publicação -> reprodução de fixture autorizada; sem premium bypass |

BO-02..05, FO-02/05/08, CS-03/04/05/13/14/17. Rights/publicação são SQL, grafo só autoridade descritiva; não usar projeção como acesso. Distinguir editorial draft de availability, sem inventar licença. Testes QA-R02/03/04/07/08, duplicatas, lag, crash entre commits, importação, lote misto, falta de ref, direitos expirados, atomicidade integral, upload/manifest inválido, arquivo protegido, restore. Acesso admin nesta etapa deve ser seguro mesmo no ambiente mock (sessões/test fixtures explicitamente isoladas; autenticação final EP-04). **GATE-03 — ACEITO EM 2026-12-12**: thin slice de acervo reproduzível em DEV/CI, com dados reais dos dois bancos e mídia sintética/local protegida. Evidências e dependências posteriores em [Catalog and Media Acceptance](CATALOG_MEDIA_ACCEPTANCE.md). Não implementar todos adaptadores de origem, tradução, aquisição AI ou dashboards.

## 7. EP-04 — Identity & Commercial Core

| WP | Pacote | Dependência | Entregável e aceite |
|---|---|---|---|
| WP-04-01 | Identity & Sessions | 00-03/05/06/09 | CS-01/02, desafios, sessões, link/OTP, vínculo e revogação, PG-007/008/009/011, recuperação a aprovar |
| WP-04-02 | Roles & Admin Support | 04-01, 01-05 | autorização por recurso, MFA admin, PG-111/112, auditoria CS-17, suporte mínimo |
| WP-04-03 | Commercial Manager | 00-03/06, 04-02 | CS-06, PG-108, OfferVersion, passes Single/Duo/Triple/Full, mapeamentos, somente Single disponível |
| WP-04-04 | Subscription & Payment | 04-01/03, 00-09 | CS-07/09, checkout mock, inbox verificado, transação, recorrência/cancel/estorno/conciliação conforme política aprovada, PG-010/019/109/110 |
| WP-04-05 | Entitlement & Playback Auth | 04-04, 03-02/07, 02-03 | CS-08/10, atomicidade financeira SQL, rights/publicação/asset/validity, autorização temporária e revogação |
| WP-04-06 | Progress & Library | 04-01/05, 03-02, 02-05 | CS-11/12, upsert de progresso, concorrência e replay/seek, salvos, sincronização entre dispositivos |
| WP-04-07 | Channel Mock & Notifications | 04-01/04/05, 00-09 | CS-15/16, logar/continuar/assinatura/ajuda/acervo, outbox e retry, prova de identidade; mocks sem efeito externo |
| WP-04-08 | Financial/Operational Review | 04-03..07 | financeiro básico, divergências, suporte, logs/métricas mínimas, eventos essenciais de busca/consumo conforme privacidade |
| WP-04-09 | Commercial-to-Player Slice | 04-01..08, 03-09, 02-07 | jornada real de regras: login -> oferta -> pagamento mock confirmado -> entitlement -> playback -> progresso -> expiração/cancelamento -> negar/regularizar |

FO-10/11/12, BO-06/07/08, CS-01/02/06..12/15..18. Não implementar política pendente arbitrariamente: aprovação de carência, ciclo, cancelamento/refund/chargeback, recuperação, limites, dispositivo e conteúdo gratuito antes da fatia correspondente. Provedores externos simulados, sem cobrar real; QA-R05..10, ST, DRT relevantes. Testar checkout pending, valor errado, replay/duplicate, ordem invertida, revogação apesar de grafo atrasado, grants sobrepostos, IDOR, recovery, session e progress. GATE-04: jornada comercial completa com PaymentMock e DBs reais, testes negativos e sem bypass; não alegar integração comercial real.

## 8. EP-05 — Real Integrations

| WP | Pacote | Dependência | Entregável e aceite |
|---|---|---|---|
| WP-05-01 | Staging & Release Registry | 00-10, app integrável | registry, release-build por commit integrado/digest, staging isolado, TLS e config runtime, smoke; sem prod |
| WP-05-02 | Bunny Stream | 03-09, 05-01 | TUS direto, webhook/reconcile, encoding, QC, CDN protegida incluindo segmentos, token renewal, QoE |
| WP-05-03 | Metadata Provider | 03-05 | TVmaze administrativo autorizado, coverage/licença/attribution/rate limit, sem federated search |
| WP-05-04 | WhatsApp Cloud API | 04-07, 05-01 | número de teste/eligibilidade/templates/consentimento, webhook verificado, links e identidade |
| WP-05-05 | Telegram Bot & Mini App | 04-07, 05-01 | bot isolado, initData server validation, viewport/back/fullscreen fallback, regras de canal |
| WP-05-06 | Payment Provider Sandbox | 04-09, 05-01 | seleção e homologação de checkout/recorrência/fees/webhook/cancel/refund/reconciliation, custo e política |
| WP-05-07 | Web/PWA Compatibility | 02-07, 05-02 | plataformas homologadas, installability/caches seguros, native HLS/MSE, dispositivos representativos |
| WP-05-08 | Integration Acceptance | 05-01..07 aplicáveis | smoke/E2E real controlado, capacidades documentadas, sem mocks habilitados prod |

Bunny escolhido, conta/configuração a provisionar com autorização; gateway financeiro ainda pendente. Não implementar pagamento externo dentro de Telegram para contornar política; validar elegibilidade e Stars/regras vigentes. WhatsApp link/browser, não app arbitrário. TV/Media Station X condicional, não blocker geral; native apps futuro. Canal não homologado não anunciado; revisão do PO se adiar canal previsto. Testar sandbox e políticas oficiais atuais, não alegar mock comprovação. Gate-05: integrações necessárias comprovadas com evidências e limites, custos e riscos, credenciais segregadas. Decisão de contratação real e acesso autorizado separada.

## 9. EP-06 — Quality & Homologation

| WP | Pacote | Dependência | Entregável e aceite |
|---|---|---|---|
| WP-06-01 | Security Acceptance | fatias implementadas, 05-01 | SEC/ST: exposição, auth, SQL/Cypher injection, SSRF, webhooks, CDN, secrets, agentes e LGPD |
| WP-06-02 | Performance Benchmark | 03-09/04-09, staging | LT-001..013 aplicáveis, carga separada grafo/SQL e mista, spike/soak, QoE, limites e sizing |
| WP-06-03 | Restore & Disaster Recovery | ambos SGBDs, staging | DRT-001..012 aplicáveis, backups externos, restore desalinhado, reconciliação e perda de host simulada |
| WP-06-04 | Compatibility Matrix | 05-02/04/05/07 aplicáveis | dispositivos/versões reais, web/PWA/mensageiros, fallback, acessibilidade |
| WP-06-05 | Commercial/Content Readiness | 05-06, direitos e acervo autorizado | margem, termos, licenças, RPO/RTO e políticas aprovadas, suporte e custos |
| WP-06-06 | Release Candidate | 06-01..05 e 05-08 | manifesto commit/digests/revisões, E2E crítico, release/staging/rollback, evidências e bloqueios |

Testes de PR e extended-validation conforme QA-001, não testes destrutivos em produção. RPO1h/RTO4h propostas; Neo4j Community backup offline é risco a resolver por estratégia/edição validada ou objetivo explicitamente revisado. 500 mil obras e 1M assinantes/300–350k streams são cenários extremos de evolução, não carga obrigatória de lançamento nem capacidade da VPS inicial. Carga piloto aprovada, não extrapolar sem benchmark. GATE-06: sem falha crítica, release homologada, restauração comprovada, autorização e direitos seguros, capacidade e custos avaliados, aprovação PO.

## 10. EP-07 — Production Launch

| WP | Pacote | Dependência | Entregável e aceite |
|---|---|---|---|
| WP-07-01 | Provision Production | GATE-06, compra autorizada | VPS/Compose, seis containers, redes privadas, DNS/TLS, backup externo, monitoramento e credenciais |
| WP-07-02 | Promote Approved Release | 07-01 | production-promote.yml autorizado, mesmos digests, migrations, smoke e plano de rollback |
| WP-07-03 | Authorized Catalog & Pilot | 07-02, licenças/contratos | publicar acervo autorizado, ativar Single Pass, piloto controlado, suporte e acompanhamento |
| WP-07-04 | Operational Handoff | 07-03 | runbooks, indicadores, incidentes, reconciliação e revisão de custos/capacidade; backlog pós-MVP |

Não contratar serviços, criar contas ou iniciar cobranças neste documento. GATE-07: operação real autorizada e evidência de release, saúde, pagamento/entitlement, streaming, suporte, backup e monitoramento. Não declarar piloto bem-sucedido sem observação. Pós-MVP conforme PRODUCT_ROADMAP: dashboard, demanda, IA aquisição, expansão de universos/cultura, grafo avançado e outras plataformas.

## 11. Fatias verticais e ordem de integração

| ID | Fatia | Evidência mínima |
|---|---|---|
| SL-00 | Foundation smoke | clone -> setup -> web/API/worker -> SQL/grafo -> CI positivo/negativo |
| SL-01 | UI mock | Home -> PCE -> Work Hub -> player local, componentes e fallback |
| SL-02 | Catálogo real | CRUD grafo -> projeção SQL -> busca -> ficha, sem dupla autoridade |
| SL-03 | Mídia editorial | obra -> lote -> asset -> QC/rights -> publicação -> player fixture protegido |
| SL-04 | Identidade e compra | autenticação -> checkout mock -> evento verificado -> entitlement SQL |
| SL-05 | Consumo completo | autorização -> HLS local -> progresso -> retomar -> revogação/expiração |
| SL-06 | Sandbox | Bunny + canal/provedor financeiro homologáveis, mesma regra e adapter substituído |
| SL-07 | Release | PR -> build digest -> staging -> tests/restore -> aprovação -> promoção |

Sprints/datas não fixados sem disponibilidade, velocidade e estimativa real. Fazer SL-00 primeiro, medir custo e retrabalho; depois paralelizar UI (01/02 fixtures) e dados/acervo (03), identidade/comercial (04) por contratos. Compartilhados (DTOs, design tokens, schemas, migrations, CI) com owner e integração coordenada. QA/review acompanha cada fatia. Atribuir modelo pelo risco/custo conforme GOV-001, não fixar um agente por WP.

## 12. Regras de qualidade e dependências

Mapear FO/BO/CS/INF, PG/BLK/CARD/ENG, ENT/ADR, SEC, QA-R/ST/LT/DRT para cada issue no refinamento; matriz completa em REQUIREMENTS_TRACEABILITY. Definition of Ready/Done de GOV-001 e QA-001. Não criar issues duplicadas; primeiro verificar backlog e repositório. WP é grupo de capacidade, converter em tarefas testáveis com paths e ownership. Código novo só via branch/PR autorizado, testes acompanhando a implementação, integração real PostgreSQL/grafo descartáveis e mocks de fornecedores externos; revisão independente pode ser solicitada, sem bloquear merge até o MVP por GOV-MAIN-001. CI falho/cancelado/skip indevido bloqueia merge no processo do responsável; não alterar teste para esconder erro; validar commit integrado e promoção do mesmo digest. Evidência de teste com comando/run ID e resultado real, status NOT_IMPLEMENTED/NOT_TESTED quando cabível. Teste de carga/restore estendido e homologação real separados do CI rápido. Não confundir documento, issue ou PR aberto com funcionalidade pronta.

## 13. Decisões antes das respectivas fatias

| Momento | Decisões/gates pendentes |
|---|---|
| EP-00 | versões Node/Next/Nest/PostgreSQL/grafo, Neo4j edição/licença/RBAC/backup, paths, ORM/driver, runner/registry e scripts. Proteção de `main` regida por GOV-MAIN-001. |
| EP-01/02 | PCE variante final, HSP orçamento e acessibilidade, feed mínimo FO-07, player/gestos/compatibilidade |
| EP-03 | modelo físico grafo/refs, constraints/índices, direitos/proveniência, cobertura TVmaze, política de publicação/masters |
| EP-04 | provedor a selecionar, carência, cancelamento/estorno/chargeback, recorrência, recuperação/MFA, sessões/dispositivos/streams, gratuidade, regras de progresso |
| EP-05 | contas/credenciais, domínio, staging, política Telegram/WhatsApp, gateway/custos, DRM/TTL/bitrates, dispositivos e fallback |
| EP-06/07 | RPO/RTO e estratégia comprovada, capacidade, contratos/licenças, LGPD/termos, margem, orçamento, plano Hostinger e aprovação de lançamento |

Decisão pendente bloqueia apenas tarefa afetada; não usar valor hipotético como regra aprovada. Reconciliar documentação antes de implementação se houver inconsistência. A proposta de 4vCPU/16GiB é sizing inicial, não contratação ou garantia. Não ampliar MVP por oportunidade técnica.

## 14. Entrega documental e próximos passos

Este plano contém 8 épicos e 60 WPs planejados (10+7+7+9+9+8+6+4), oito fatias e gates por estágio, sem cronograma de datas. Próximos: REQUIREMENTS_TRACEABILITY, DELIVERY_ROADMAP e artefatos transversais índice/decisões/templates. Depois da revisão/aprovação, abrir backlog real por fatia prioritária e iniciar EP-00 sob PRs, começando por setup e CI executável; não criar todo backlog detalhado antecipadamente sem refinamento. Nenhum código, issue, PR, workflow, teste ou infraestrutura criado por este documento.
