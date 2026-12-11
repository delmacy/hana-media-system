# HANA Media System

Plataforma web-first para catálogo e distribuição audiovisual autorizada, com Doramas como universo inicial e Single Pass como única oferta inicialmente contratável. O escopo do MVP está definido em [MVP_SCOPE](docs/01-product/MVP_SCOPE.md); propostas de longo prazo não autorizam expansão do lançamento.

## Estado do repositório

As aplicações e a fundação de desenvolvimento estão em construção incremental conforme [IMPLEMENTATION_PLAN](docs/05-planning/IMPLEMENTATION_PLAN.md). O setup atual exige Node.js 24 e npm 11 ou superior.

```powershell
Copy-Item .env.example .env
# Edite .env e substitua os valores locais de exemplo por senhas aleatórias.
docker compose up -d
npm ci
npm run check
```

O Compose atual inicia apenas PostgreSQL e Neo4j na rede interna `data`, sem portas publicadas. Serviços de aplicação e conectividade com os bancos serão adicionados nas próximas tarefas da EP-00. Docker não é necessário para lint, tipos, build e testes unitários; é necessário para testes de banco e Compose.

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
