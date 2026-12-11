# HANA Media System

Plataforma web-first de consumo e operação de mídia autorizada. MVP: Doramas tradicionais, Single Pass, catálogo, ingestão/publicação, reprodução autorizada, identidade, assinatura/pagamento, operação essencial e canais oficiais.

## Estado
EP-00 em preparação documental. Não há software ou setup homologado nesta entrega. Não executar cobranças, publicação, provisionamento ou deploy real. Comandos reproduzíveis serão adicionados quando existirem scripts testados.

## Arquitetura
Next.js com biblioteca compartilhada de componentes; NestJS monólito modular e worker; Docker Compose. PostgreSQL é autoridade transacional; grafo é autoridade descritiva do catálogo (Neo4j candidato). ADR-DATA-001 proíbe FK/ACID global entre bancos e autorização via projeção de grafo. Integrações externas mock-first; Bunny Stream e Hostinger são escolhas de referência, não serviços provisionados.

## Comece aqui
- [AGENTS.md](AGENTS.md): instruções obrigatórias.
- [Índice documental](DOCUMENTATION_INDEX.md): mapa das fontes.
- [Decisões](DECISION_LOG.md): referências e pendências.
- [Contribuição](CONTRIBUTING.md): fluxo e gates.
- [Escopo MVP](docs/01-product/MVP_SCOPE.md).
- [Arquitetura](docs/03-engineering/SYSTEM_ARCHITECTURE.md) e [ADR-DATA-001](docs/03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md).
- [Plano EP-00](docs/05-planning/EP-00_EXECUTION_PLAN.md).

O repositório é a única fonte canônica. Este README é orientação, não redefine requisitos.
