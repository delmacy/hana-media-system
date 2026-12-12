# HANA Media System

Plataforma web-first para catálogo e distribuição audiovisual autorizada, com Doramas como universo inicial e Single Pass como única oferta inicialmente contratável. O escopo do MVP está definido em [MVP_SCOPE](docs/01-product/MVP_SCOPE.md); propostas de longo prazo não autorizam expansão do lançamento.

## Estado do repositório

Os [GATE-00 Foundation](docs/05-planning/FOUNDATION_ACCEPTANCE.md), [GATE-01 Visual Foundation](docs/05-planning/UI_FOUNDATION_ACCEPTANCE.md) e [GATE-02A Consumer Experience](docs/05-planning/CONSUMER_EXPERIENCE_ACCEPTANCE.md) foram aceitos em 2026-12-12. A aplicação contém previews de desenvolvimento com fixtures e continua avançando incrementalmente conforme [IMPLEMENTATION_PLAN](docs/05-planning/IMPLEMENTATION_PLAN.md); essas telas não representam catálogo, direitos, contas ou pagamentos integrados. O setup atual exige Node.js 24 e npm 11 ou superior.

```powershell
npm ci
npm run check
```

Esse fluxo roda Next.js, API, worker e testes unitários sem Docker nem privilégios administrativos. Testes de integração de banco rodam quando `DATABASE_URL` e `GRAPH_URI` estão configurados; no GitHub Actions, usam PostgreSQL e Neo4j descartáveis e reais. Para executar os serviços de banco localmente com Docker, copie `.env.example` para `.env`, troque os segredos e rode `docker compose up -d`. O Compose publica os bancos somente em loopback (`127.0.0.1`), na rede interna `data`.

## Arquitetura aprovada

- Next.js para Front Office e Backoffice; NestJS como monólito modular de API e worker.
- Docker Compose para desenvolvimento e execução em container.
- PostgreSQL como autoridade transacional para identidade, financeiro, assinatura, entitlement, direitos, publicação, mídia operacional e progresso.
- Banco de grafos como autoridade descritiva do catálogo e relações; Neo4j é o candidato inicial, sujeito a validação técnica/licença/versão.
- Integrações externas começam com adapters mockados; mocks nunca autorizam acesso ou são habilitados em produção.
- CI executável com GitHub Actions desde EP-00 e testes automatizados/regressivos em cada fatia funcional.

Não há transação global ou FK entre bancos. Use IDs estáveis, outbox/inbox durável, idempotência e reconciliação. O grafo não autoriza playback. Decisões completas e pendências estão em [DECISION_LOG](DECISION_LOG.md) e nas especificações referenciadas pelo [índice documental](DOCUMENTATION_INDEX.md).

## Contribuição

Trabalhe em branch e Pull Request, com tarefa rastreável, dependências, critérios de aceite e evidência real de testes. Leia [AGENTS.md](AGENTS.md) e [CONTRIBUTING.md](CONTRIBUTING.md) antes de contribuir. Não faça deploy produtivo nem contrate infraestrutura como parte desta fase.
