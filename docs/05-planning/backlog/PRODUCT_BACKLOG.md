# Backlog do produto

Gerado por `node scripts/render-planning.cjs` a partir do [plano](../IMPLEMENTATION_PLAN.md) e da [reconciliação](../MVP_01_RECONCILIATION.md). Atualizar as fontes e regenerar as duas vistas.

## Fatias candidatas

A [Sprint 001](../sprints/SPRINT-001/TASKS.md) detalha ID-01 e UI-01. Refinar identidade administrativa e pagamentos em seguida. UI-02 e UI-03 dependem da resolução dos conflitos do player. QA-01 encerra a jornada simulada apenas com as evidências de todas as dependências. As prioridades são propostas.

| Fatia | Pacote | Dependência imediata | Resultado verificável |
|---|---|---|---|
| ID-01 | WP-04-01 | #108 atualizada contra a main | Verificar limites com relógio controlado. Aceitar imediatamente antes e negar no instante exato do vencimento. Registrar o teste PostgreSQL executado sem skip. |
| ID-02 | WP-04-02 | ID-01 e autorização da #109 em base isolada | Em admin-access.test.ts, manter MFA, papel e recurso válidos. Demonstrar controle positivo e negativa por expiração. |
| ID-03 | WP-04-02 | ID-02 | Demonstrar negativa por revogação da sessão antes de expirar, sem revogar o papel. |
| PAY-01 | WP-04-04 | Contrato de pagamento simulado e ID-01 | Provar que repetir o mesmo evento verificado não duplica o efeito financeiro. Sem chamar fornecedor real. |
| PAY-02 | WP-04-04 | PAY-01 e política aprovada | Provar que valor divergente não gera concessão e que a transação é revertida em falha. |
| UI-01 | WP-02-03 | Rotas de protótipos atuais | Reconciliar o teste de inventário e os dois registros com GitHub Pages. Verificar links e ausência de dependência operacional de Figma. |
| UI-02 | WP-02-03 | UI-01 | Preservar controles, bloqueio acessível e playlist da #82. Testar teclado e larguras de 390, 800 e 1440 px. |
| UI-03 | WP-02-03 | UI-02 | Incorporar a amostra opcional da #78 com atribuição, seleção, legendas e intervalos de bytes. Provar que a rota de desenvolvimento fica indisponível em produção. |
| QA-01 | WP-04-09 | ID-03, PAY-02 e playback autorizado | Executar a jornada WP-04-09 com fixtures, provar concessão após confirmação e negativa após expiração. Não declarar GATE-04 aceito antes da evidência completa. |

## Inventário de 60 pacotes

A ordem agrupa etapas do plano. Consultar [dependências](DEPENDENCIES.md) e [evidências de escopo](../SCOPE_COMPARISON.md) antes de selecionar trabalho. Um pacote listado pode já ter entregas integradas. Abrir issues apenas para lacunas verificadas.

| Pacote | Entrega | Fatias mapeadas | Escopo do plano |
|---|---|---|---|
| WP-00-01 | Repository Foundation | — | estrutura monorepo, lockfile, versões fixadas, scripts comuns, ignore, templates PR/issue, setup reproduzível |
| WP-00-02 | Local Environment | — | Compose dev, redes/volumes isolados, .env.example sintético, health e reset seguro, dois bancos sem exposição pública |
| WP-00-03 | Relational Foundation | — | PostgreSQL, ORM candidato validado, migrations e roles, seed sintético, testes empty/upgrade |
| WP-00-04 | Graph Foundation | — | Neo4j candidato, driver, constraints/índices, migrations e fixtures, testes reais |
| WP-00-05 | Application Foundation | — | apps web/api/worker compiláveis, config schema, readiness/liveness, erro/correlation e integração mínima |
| WP-00-06 | Shared Contracts | — | DTOs versionados, error envelope, IDs, ports e eventos mínimos, server/client boundaries |
| WP-00-07 | Test Foundation | — | runner unit/component/integration/E2E, fixtures sintéticas, comandos e relatórios |
| WP-00-08 | Continuous Integration | — | pr-checks.yml executável inicial nos primeiros PRs, lint/typecheck/build/test conforme código, gates agregados, scans, Compose, proteção main verificada quando suportada |
| WP-00-09 | Mock Foundation | — | ports/adapters mínimos de mídia/canais/financeiro/metadados, fixtures/clock, fail closed prod; cenários completos nas fatias seguintes |
| WP-00-10 | Foundation Acceptance | — | clone/setup, CI positivo e negativo proposital em branch descartável autorizada, integração real dos dois bancos e prova de que gate bloqueia falha |
| WP-01-01 | Design Tokens | — | tokens semânticos, tema neutro e Doramas, tipografia, estados e contraste conforme DS-001 |
| WP-01-02 | Primitives | — | inputs, botões, foco, feedback e acessibilidade; reutilizar base shadcn quando adequada |
| WP-01-03 | Component Gallery | — | catálogo de componentes elaborados por ID, variantes, estados, viewport e exemplos/testes; não apenas primitivas |
| WP-01-04 | Consumer Shell | — | TPL-001, BLK-001/002, rotas e contexto ENG-007; multiuniverso preparado mas somente Doramas visível |
| WP-01-05 | Admin Shell | — | TPL-002, BLK-101/102/103/104/105/106 conforme necessidade das primeiras telas; sem dashboard BI |
| WP-01-06 | Content Cards and Shelves | — | CARD-001/002/003, BLK-003/004/005; carrossel/grid/lista, estados e stories |
| WP-01-07 | Interaction Engines | — | PCE ENG-001, HSP ENG-002, coordenação e fallback; prova A/B de expansão antes de fixar modo final |
| WP-02-01 | Home/Catalog | — | PG-001/002, stage/shelves, filtros país, alternância visual, PCE e HSP, fixtures e integração posterior |
| WP-02-02 | Work Hub | — | PG-003, BLK-009..013/017/018, ficha independente de mídia, disponibilidade e episódios, elenco e relações básicas |
| WP-02-03 | Universal Player | UI-01, UI-02, UI-03 | PG-004, BLK-014/015, ENG-004, HLS/MP4 autorizado local, controles, legendas, erros, continuidade; capacidade/fallback |
| WP-02-04 | Local Search | — | PG-005, BLK-019, títulos/aliases e no-result; busca real após WP-03-03 |
| WP-02-05 | Library and Resume | — | PG-006, BLK-020, CARD-003, histórico/salvos/progresso fixture; real depende WP-04-06 |
| WP-02-06 | Discovery minimum | — | reuso de catálogo e promoções autorizadas; feed avançado não bloqueador, condicional à aprovação |
| WP-02-07 | Consumer Integration | — | trocar adapters fixture por HTTP, preservar contratos, autorização real mock externa, jornada integrada |
| WP-03-01 | Catalog Identity & Universe | — | CS-03/04; Universe/WorkUniverse SQL, Work/Season/Episode no grafo, UUID/constraints, organização/créditos básicos |
| WP-03-02 | Projection & Reconciliation | — | WorkRef/SeasonRef/EpisodeRef, outbox em cada origem, inbox, idempotência/revisões/tombstones, gates e recuperação |
| WP-03-03 | Catalog Read & Search | — | CS-14/04, busca local e relações básicas, batch gate de visibilidade SQL, paginação/limites |
| WP-03-04 | Backoffice Catalog | — | PG-102..105, ficha/temporada/episódio/universo, metadados, direitos e auditoria mínima |
| WP-03-05 | Administrative Metadata Import | — | TVmaze mock/contrato, dedup por namespace e procedência, revisão manual; integração controlada EP-05 |
| WP-03-06 | Media and Ingestion | — | CS-05; LocalMediaProvider, batch/individual, manifest, fila, associação, retry, processamento simulado, asset validado |
| WP-03-07 | Rights and Publication | — | CS-04/13; direitos SQL, publicação integral/progressiva/agendada, suspensão, disponibilidade derivada |
| WP-03-08 | Editorial Curation | — | PG-107, shelf/stage, BLK-114/115, publicação sem deploy |
| WP-03-09 | Catalog-to-Player Slice | — | obra/episódio cadastrado -> ref -> mídia local -> QC -> publicação -> reprodução de fixture autorizada; sem premium bypass |
| WP-04-01 | Identity & Sessions | ID-01 | CS-01/02, desafios, sessões, link/OTP, vínculo e revogação, PG-007/008/009/011, recuperação a aprovar |
| WP-04-02 | Roles & Admin Support | ID-02, ID-03 | autorização por recurso, MFA admin, PG-111/112, auditoria CS-17, suporte mínimo |
| WP-04-03 | Commercial Manager | — | CS-06, PG-108, OfferVersion, passes Single/Duo/Triple/Full, mapeamentos, somente Single disponível |
| WP-04-04 | Subscription & Payment | PAY-01, PAY-02 | CS-07/09, checkout mock, inbox verificado, transação, recorrência/cancel/estorno/conciliação conforme política aprovada, PG-010/019/109/110 |
| WP-04-05 | Entitlement & Playback Auth | — | CS-08/10, atomicidade financeira SQL, rights/publicação/asset/validity, autorização temporária e revogação |
| WP-04-06 | Progress & Library | — | CS-11/12, upsert de progresso, concorrência e replay/seek, salvos, sincronização entre dispositivos |
| WP-04-07 | Channel Mock & Notifications | — | CS-15/16, logar/continuar/assinatura/ajuda/acervo, outbox e retry, prova de identidade; mocks sem efeito externo |
| WP-04-08 | Financial/Operational Review | — | financeiro básico, divergências, suporte, logs/métricas mínimas, eventos essenciais de busca/consumo conforme privacidade |
| WP-04-09 | Commercial-to-Player Slice | QA-01 | jornada real de regras: login -> oferta -> pagamento mock confirmado -> entitlement -> playback -> progresso -> expiração/cancelamento -> negar/regularizar |
| WP-05-01 | Staging & Release Registry | — | registry, release-build por commit integrado/digest, staging isolado, TLS e config runtime, smoke; sem prod |
| WP-05-02 | Bunny Stream | — | TUS direto, webhook/reconcile, encoding, QC, CDN protegida incluindo segmentos, token renewal, QoE |
| WP-05-03 | Metadata Provider | — | TVmaze administrativo autorizado, coverage/licença/attribution/rate limit, sem federated search |
| WP-05-04 | WhatsApp Cloud API | — | número de teste/eligibilidade/templates/consentimento, webhook verificado, links e identidade |
| WP-05-05 | Telegram Bot & Mini App | — | bot isolado, initData server validation, viewport/back/fullscreen fallback, regras de canal |
| WP-05-06 | Payment Provider Sandbox | — | seleção e homologação de checkout/recorrência/fees/webhook/cancel/refund/reconciliation, custo e política |
| WP-05-07 | Web/PWA Compatibility | — | plataformas homologadas, installability/caches seguros, native HLS/MSE, dispositivos representativos |
| WP-05-08 | Integration Acceptance | — | smoke/E2E real controlado, capacidades documentadas, sem mocks habilitados prod |
| WP-06-01 | Security Acceptance | — | SEC/ST: exposição, auth, SQL/Cypher injection, SSRF, webhooks, CDN, secrets, agentes e LGPD |
| WP-06-02 | Performance Benchmark | — | LT-001..013 aplicáveis, carga separada grafo/SQL e mista, spike/soak, QoE, limites e sizing |
| WP-06-03 | Restore & Disaster Recovery | — | DRT-001..012 aplicáveis, backups externos, restore desalinhado, reconciliação e perda de host simulada |
| WP-06-04 | Compatibility Matrix | — | dispositivos/versões reais, web/PWA/mensageiros, fallback, acessibilidade |
| WP-06-05 | Commercial/Content Readiness | — | margem, termos, licenças, RPO/RTO e políticas aprovadas, suporte e custos |
| WP-06-06 | Release Candidate | — | manifesto commit/digests/revisões, E2E crítico, release/staging/rollback, evidências e bloqueios |
| WP-07-01 | Provision Production | — | VPS/Compose, seis containers, redes privadas, DNS/TLS, backup externo, monitoramento e credenciais |
| WP-07-02 | Promote Approved Release | — | production-promote.yml autorizado, mesmos digests, migrations, smoke e plano de rollback |
| WP-07-03 | Authorized Catalog & Pilot | — | publicar acervo autorizado, ativar Single Pass, piloto controlado, suporte e acompanhamento |
| WP-07-04 | Operational Handoff | — | runbooks, indicadores, incidentes, reconciliação e revisão de custos/capacidade; backlog pós-MVP |
