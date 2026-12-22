# HANA Media System

Plataforma web-first para catálogo e distribuição audiovisual autorizada, com Doramas como universo inicial e Single Pass como única oferta inicialmente contratável. O escopo do MVP está definido em [MVP_SCOPE](docs/01-product/MVP_SCOPE.md); propostas de longo prazo não autorizam expansão do lançamento.

## Referência do frontend

O aplicativo Next.js em `apps/web` é a referência principal para implementação e testes. Pages permanece como laboratório de design. A [matriz de páginas](docs/02-design/NEXT_CINEMA.md) descreve os componentes e os testes de regressão. O [plano de integração web](docs/03-engineering/WEB_IDENTITY.md) descreve o contrato de sessão, os limites da prévia e as dependências de produção. O [plano de biblioteca por conta](docs/03-engineering/ACCOUNT_LIBRARY.md) detalha favoritos, preferências e retomada entre dispositivos.

## Estado do repositório

Os [GATE-00 Foundation](docs/05-planning/FOUNDATION_ACCEPTANCE.md), [GATE-01 Visual Foundation](docs/05-planning/UI_FOUNDATION_ACCEPTANCE.md), [GATE-02A Consumer Experience](docs/05-planning/CONSUMER_EXPERIENCE_ACCEPTANCE.md) e [GATE-03 Catalog & Media](docs/05-planning/CATALOG_MEDIA_ACCEPTANCE.md) foram aceitos em 2026-12-12, nos limites DEV/CI descritos nos respectivos aceites. A EP-04 tem fundações de identidade e schema comercial integrados; GATE-04 e GATE-02B ainda não foram aceitos. Previews do frontend usam fixtures; a fatia de catálogo/mídia exercita os dois bancos reais no CI com mídia sintética, sem comprovar assinatura comercial. O setup atual exige Node.js 24 e npm 11 ou superior.

Compare o previsto, o implementado e o que falta na [matriz de escopo versus implementação](docs/05-planning/SCOPE_COMPARISON.md). Para filtrar requisitos, abra o [painel HTML local](docs/05-planning/SCOPE_DASHBOARD.html) no navegador. A [rotina de atualização](docs/05-planning/SCOPE_TRACKING.md) explica a base, os limites e as evidências de cada snapshot.

```powershell
npm ci
npm run check
```

Esse fluxo roda Next.js, API, worker e testes unitários sem Docker nem privilégios administrativos. Testes de integração de banco rodam quando `DATABASE_URL` e `GRAPH_URI` estão configurados; no GitHub Actions, usam PostgreSQL e Neo4j descartáveis e reais. Para executar os serviços de banco localmente com Docker, copie `.env.example` para `.env`, troque os segredos e rode `docker compose up -d`. O Compose publica os bancos somente em loopback (`127.0.0.1`), na rede interna `data`.

Para testar o pagamento no Windows, siga o [guia de acesso direto à API do Mercado Pago](docs/03-engineering/MERCADO_PAGO_SANDBOX.md). A primeira consulta verifica a conta de teste sem criar cobranças.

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
