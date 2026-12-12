# Decision Log

Registro de navegação para decisões da arquitetura. Os documentos referenciados são as fontes completas. Inclusão neste índice não promove proposta a decisão aprovada.

| ID | Estado | Decisão/assunto | Fonte canônica |
|---|---|---|---|
| ADR-DATA-001 / ARQ-11 | Aprovada | Persistência poliglota: PostgreSQL transacional e grafo autoridade descritiva do catálogo; Neo4j candidato inicial. Sem FK/ACID global; IDs estáveis, outbox/inbox, idempotência e reconciliação. | [Knowledge Graph Architecture](docs/03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md), [Data Architecture](docs/03-engineering/DATA_ARCHITECTURE.md) |
| PROD-002 | Aprovada | MVP limitado a Doramas, Single Pass como única oferta vendável inicialmente, e núcleos Frontend, Acervo, Comercial e Financeiro. | [MVP Scope](docs/01-product/MVP_SCOPE.md) |
| SYS-001 | Aprovada como arquitetura de referência | Next.js, NestJS modular, API/worker, Docker Compose; parâmetros técnicos ainda sujeitos a validação. | [System Architecture](docs/03-engineering/SYSTEM_ARCHITECTURE.md) |
| QA-001 | Obrigatória | GitHub Actions desde EP-00; testes automatizados e regressões em fatias; bancos reais descartáveis onde integração exigir. | [Testing Strategy](docs/05-planning/TESTING_STRATEGY.md) |
| INT-001 | Aprovada como princípio | Adaptadores externos mock-first; mock não pode bypassar invariantes nem ir a produção. | [AGENTS.md](AGENTS.md), [System Architecture](docs/03-engineering/SYSTEM_ARCHITECTURE.md) |
| EP00-DB-001 | Decisão de engenharia para Foundation | PostgreSQL usa driver `pg` e migrations SQL versionadas; Neo4j usa driver oficial `neo4j-driver` e migrations Cypher versionadas. Sem ORM no pacote Foundation: adiar Drizzle até a primeira fatia de domínio SQL, quando schema e consultas justificarem a camada. Runners independentes, checksum e ledger local em cada banco. | [Database foundation](packages/database/src/health.ts) |
| GOV-MAIN-001 | Aprovada pelo PO em 2026-12-11 | A proteção da branch `main` fica desativada até a conclusão do MVP. Manter CI, branches e PRs; revisão independente pode ser solicitada, mas não bloqueia merge antes do MVP. O responsável autorizado integra via PR após os checks passarem. Reavaliar e decidir a proteção após o MVP. | [AGENTS.md](AGENTS.md), [CONTRIBUTING.md](CONTRIBUTING.md) |
| API-001 | Baseline de engenharia aditiva | Contratos HTTP usam JSON `camelCase`, IDs HANA são UUIDs como strings sem fixar versão geradora; erros seguem `{code,message,correlationId,fieldErrors?}` e eventos versionados incluem ID de evento/agregado, revisão, tipo, schemaVersion e payload. Sem endpoints de domínio neste pacote. | [API and Event Contracts](docs/03-engineering/API_CONTRACTS.md), [Backend Architecture](docs/03-engineering/BACKEND_ARCHITECTURE.md), [Knowledge Graph Architecture](docs/03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md) |
| PLN-001 EP-00 | Plano aprovado para execução em 2026-12-11; GATE-00 aceito em 2026-12-12 após contratos compartilhados, Compose isolado, PostgreSQL/Neo4j reais em CI e provas positiva/negativa do gate | Dez work packages da fundação, evidências e limitação Docker local registradas em [Foundation Acceptance](docs/05-planning/FOUNDATION_ACCEPTANCE.md). | [Implementation Plan](docs/05-planning/IMPLEMENTATION_PLAN.md), [Foundation Acceptance](docs/05-planning/FOUNDATION_ACCEPTANCE.md) |
| PLN-001 EP-01 | GATE-01 aceito em 2026-12-12 após demonstração dos tokens, primitivas, galeria, shells, cards, interações PCE/HSP e regressão visual multiplataforma | PCE final e parâmetros/artwork HSP permanecem experimentais conforme a especificação; não foram promovidos a decisões. | [UI Foundation Acceptance](docs/05-planning/UI_FOUNDATION_ACCEPTANCE.md), [Implementation Plan](docs/05-planning/IMPLEMENTATION_PLAN.md) |
| PLN-001 EP-02A | GATE-02A aceito em 2026-12-12: Home/catálogo, Work Hub, player local, busca e biblioteca navegáveis com fixtures e regressões em CI | Sem integração real de conta, catálogo ou assinatura; GATE-02B continua aberto até integração EP-03/04. FO-07 permanece condicional. | [Consumer Experience Acceptance](docs/05-planning/CONSUMER_EXPERIENCE_ACCEPTANCE.md), [Implementation Plan](docs/05-planning/IMPLEMENTATION_PLAN.md) |

## Pendências que não são decisões

Versões/edição de PostgreSQL e Neo4j, escolha e versões de ORM/driver, stack de testes, gateway de pagamento, políticas comerciais/playback e demais questões marcadas pendentes nos documentos. Proteção de `main` fica desativada até o MVP por GOV-MAIN-001 e deve ser reavaliada após a conclusão do MVP. Resolver pendências somente antes da fatia dependente, com proposta registrada quando mudar requisito ou arquitetura aprovada.

## Alterações

Propostas de mudança devem registrar contexto, alternativas, impacto em escopo/compatibilidade/segurança/dados, riscos, testes, migração/rollback e aprovador necessário. Até aprovação explícita, a decisão vigente permanece.
