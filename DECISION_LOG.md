# Registro de decisões

Registro derivado das fontes, sem substituir ADRs ou requisitos. APPROVED = decisão registrada como aprovada; CANDIDATE = alternativa a homologar; PENDING = decisão ainda necessária; PROPOSED = proposta não aprovada. Implementação e homologação são estados distintos.

| Decisão ou referência | Estado | Conteúdo e fonte |
|---|---|---|
| PROD-001/002 | APPROVED | Visão e escopo de lançamento, Doramas/web-first: [MVP](docs/01-product/MVP_SCOPE.md) |
| BUS-001 | APPROVED (família de passes) | Single Pass inicial; outras modalidades inativas; políticas pendentes conforme [modelo](docs/01-product/BUSINESS_MODEL.md) |
| ADR-DATA-001 | APPROVED | [ARQ-11](docs/03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md): grafo descritivo e PostgreSQL transacional, refs locais, outbox/inbox, idempotência, reconciliação; sem autorização via grafo |
| ARQ-01 | APPROVED (referência) | [Arquitetura](docs/03-engineering/SYSTEM_ARCHITECTURE.md): Next.js, NestJS modular, worker, Compose, Hostinger e Bunny; parâmetros a validar |
| CMP-001 | APPROVED (diretriz) | [Componentes elaborados e blocos](docs/02-design/COMPONENT_REGISTRY.md), não page builder genérico |
| INF-DEP-001 | APPROVED (fluxo) | [Mock-first e entrega](docs/04-infrastructure/DEPLOYMENT.md), sem bypass produtivo |
| QA-001 | APPROVED (exigência) | [CI e regressão](docs/05-planning/TESTING_STRATEGY.md) desde EP-00 |
| GOV-001 | APPROVED (princípios explicitados) | [SSOT, Codex/DeepSeek e testes](docs/05-planning/AGENT_GOVERNANCE.md); detalhes operacionais propostos |
| ARQ-11 / Neo4j | CANDIDATE | Edição, licença, RBAC, backup, driver e versão a validar |
| PLN-001 / tooling | PENDING | Node, Next, Nest, PostgreSQL, grafo, ORM, runner, lockfile e convenções: [plano](docs/05-planning/IMPLEMENTATION_PLAN.md) |
| INF-DR-001 | PROPOSED | RPO/RTO e recuperação sujeitos a homologação: [DR](docs/04-infrastructure/DISASTER_RECOVERY.md) |
| ARQ-09 | PENDING | Gateway e políticas comerciais: [pagamento](docs/03-engineering/PAYMENT_ARCHITECTURE.md) |

## Mudanças
Nova proposta deve indicar ID, contexto, fontes, opções, impacto, risco, compatibilidade, migração/rollback, testes, responsável pela decisão, status e evidência versionada de aprovação. Não inventar datas ou aprovadores. Mudança aprovada exige atualização das fontes afetadas, preservando IDs e histórico Git. Pendências bloqueiam a fatia correspondente, não todo o projeto.
