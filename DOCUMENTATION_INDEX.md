# Índice da documentação

Este índice aponta para as fontes versionadas no repositório; não substitui nem prevalece sobre elas. Status e conflitos devem ser verificados no commit atual.

## Volumes

| Volume | Conteúdo | Entrada |
|---|---|---|
| 01 — Produto | visão, MVP, modelo comercial e roadmap | [PRODUCT_VISION](docs/01-product/PRODUCT_VISION.md) |
| 02 — Design | sistema visual, componentes, telas, navegação e interação | [DESIGN_SYSTEM](docs/02-design/DESIGN_SYSTEM.md) |
| 03 — Engenharia | arquitetura, contratos de API/eventos, frontend/backend, dados, grafo, identidade, mídia, pagamentos, ingestão e canais | [SYSTEM_ARCHITECTURE](docs/03-engineering/SYSTEM_ARCHITECTURE.md) |
| 04 — Infraestrutura | infraestrutura, deployment, segurança, rede, desempenho e recuperação | [INFRASTRUCTURE](docs/04-infrastructure/INFRASTRUCTURE.md) |
| 05 — Planejamento | governança, testes, rastreabilidade, plano, aceites de gate e roadmap de entrega | [AGENT_GOVERNANCE](docs/05-planning/AGENT_GOVERNANCE.md) |

## Ordem de leitura por tarefa

- Acompanhamento de execução: [comparação de escopo](docs/05-planning/SCOPE_COMPARISON.md), [painel HTML local](docs/05-planning/SCOPE_DASHBOARD.html) e [rotina de atualização](docs/05-planning/SCOPE_TRACKING.md). Snapshot datado e vinculado a commit; não substitui escopo, matriz de relações ou aceite de gate.
- Acervo/mídia: [aceite GATE-03](docs/05-planning/CATALOG_MEDIA_ACCEPTANCE.md), com testes em bancos reais e limites da mídia sintética.

- Escopo e produto: PRODUCT_VISION, MVP_SCOPE, BUSINESS_MODEL.
- Implementação e dados: AGENTS.md, SYSTEM_ARCHITECTURE, KNOWLEDGE_GRAPH_ARCHITECTURE, DATA_ARCHITECTURE, IMPLEMENTATION_PLAN.
- Contratos de API/eventos: [API_CONTRACTS](docs/03-engineering/API_CONTRACTS.md), BACKEND_ARCHITECTURE, KNOWLEDGE_GRAPH_ARCHITECTURE.
- UI: COMPONENT_REGISTRY, DESIGN_SYSTEM, SCREEN_SPECIFICATIONS, INTERACTION_SPEC.
- Infra/segurança: DEPLOYMENT, SECURITY, NETWORK_TOPOLOGY, DISASTER_RECOVERY.
- Entrega: AGENT_GOVERNANCE, TESTING_STRATEGY, REQUIREMENTS_TRACEABILITY, [plano do front-end](docs/05-planning/FRONTEND_IMPLEMENTATION_PLAN.md), [FOUNDATION_ACCEPTANCE](docs/05-planning/FOUNDATION_ACCEPTANCE.md), [UI_FOUNDATION_ACCEPTANCE](docs/05-planning/UI_FOUNDATION_ACCEPTANCE.md), [CONSUMER_EXPERIENCE_ACCEPTANCE](docs/05-planning/CONSUMER_EXPERIENCE_ACCEPTANCE.md).

## Inventário e inconsistências observadas

Inventário atualizado em 2026-12-12: há 35 documentos sob `docs/`, distribuídos nos cinco volumes listados acima, além dos artefatos de governança na raiz. O repositório contém README, este índice, decision log, contribuição, templates GitHub, workspace, Compose, aplicações Next.js/NestJS, testes e workflows Actions. O [GATE-00](docs/05-planning/FOUNDATION_ACCEPTANCE.md) registra evidência de CI positivo/negativo e de execução isolada do Compose com os dois bancos reais descartáveis; o [GATE-01](docs/05-planning/UI_FOUNDATION_ACCEPTANCE.md) registra a biblioteca visual, shells, componentes e snapshots revisados; o [GATE-02A](docs/05-planning/CONSUMER_EXPERIENCE_ACCEPTANCE.md) registra as jornadas com fixtures e mídia sintética local.

As decisões aprovadas continuam separadas de candidatos e pendências. Neo4j permanece candidato inicial, versões e algumas escolhas de ferramenta seguem sujeitas a validação, e políticas comerciais, de recuperação e playback continuam pendentes onde marcado nas especificações. MVP_SCOPE mantém FO-07 como feed mínimo pendente e FO-03 mantém experimental o modo final de PCE. Esses pontos não impedem o aceite do GATE-00 e não devem ser resolvidos silenciosamente durante implementação. Docker não executa neste host devido à virtualização desabilitada no firmware; a execução local dos bancos permanece uma limitação documentada, com runtime Compose e testes de integração validados no GitHub Actions.
