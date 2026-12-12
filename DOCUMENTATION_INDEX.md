# Índice da documentação

Este índice aponta para as fontes versionadas no repositório; não substitui nem prevalece sobre elas. Status e conflitos devem ser verificados no commit atual.

## Volumes

| Volume | Conteúdo | Entrada |
|---|---|---|
| 01 — Produto | visão, MVP, modelo comercial e roadmap | [PRODUCT_VISION](docs/01-product/PRODUCT_VISION.md) |
| 02 — Design | sistema visual, componentes, telas, navegação e interação | [DESIGN_SYSTEM](docs/02-design/DESIGN_SYSTEM.md) |
| 03 — Engenharia | arquitetura, contratos de API/eventos, frontend/backend, dados, grafo, identidade, mídia, pagamentos, ingestão e canais | [SYSTEM_ARCHITECTURE](docs/03-engineering/SYSTEM_ARCHITECTURE.md) |
| 04 — Infraestrutura | infraestrutura, deployment, segurança, rede, desempenho e recuperação | [INFRASTRUCTURE](docs/04-infrastructure/INFRASTRUCTURE.md) |
| 05 — Planejamento | governança, testes, rastreabilidade, plano e roadmap de entrega | [AGENT_GOVERNANCE](docs/05-planning/AGENT_GOVERNANCE.md) |

## Ordem de leitura por tarefa

- Escopo e produto: PRODUCT_VISION, MVP_SCOPE, BUSINESS_MODEL.
- Implementação e dados: AGENTS.md, SYSTEM_ARCHITECTURE, KNOWLEDGE_GRAPH_ARCHITECTURE, DATA_ARCHITECTURE, IMPLEMENTATION_PLAN.
- Contratos de API/eventos: [API_CONTRACTS](docs/03-engineering/API_CONTRACTS.md), BACKEND_ARCHITECTURE, KNOWLEDGE_GRAPH_ARCHITECTURE.
- UI: COMPONENT_REGISTRY, DESIGN_SYSTEM, SCREEN_SPECIFICATIONS, INTERACTION_SPEC.
- Infra/segurança: DEPLOYMENT, SECURITY, NETWORK_TOPOLOGY, DISASTER_RECOVERY.
- Entrega: AGENT_GOVERNANCE, TESTING_STRATEGY, REQUIREMENTS_TRACEABILITY.

## Inventário e inconsistências observadas

No commit base consultado, existem cinco diretórios numerados: `01-product`, `02-design`, `03-engineering`, `04-infrastructure` e `05-planning`. O repositório não tinha README, índice, log de decisões, guia de contribuição nem templates GitHub. Não havia código, arquivos de Compose, workflows Actions ou testes executáveis; isso é coerente com o estágio de planejamento, mas significa que CI ainda não está operacional.

Os documentos diferenciam decisões aprovadas de candidatos e pendências. Pontos que exigem atenção durante refinamento, sem alterar requisitos: Neo4j é candidato, não tecnologia/versão fixada; escolhas de ORM/test runner são candidatas; algumas políticas comerciais, de recuperação e playback estão pendentes. MVP_SCOPE marca FO-07 como feed de escopo mínimo pendente, e FO-03 mantém experimental o modo final de PCE. IMPLEMENTATION_PLAN enumera WP-00-01..10, mas sua linha WP-00-01 inclui estrutura de monorepo e lockfile antes de convenções/stack e os aceites ainda são amplos. GitHub branch protection depende dos recursos efetivos da conta. Nenhuma dessas lacunas deve ser resolvida silenciosamente por implementação.
