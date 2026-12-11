# EP-00 — Execution Plan

Status: refinamento autorizado pelo PO em 2026-12-11; execução de código não autorizada por este PR. Base: `1f9180c3691b1009d504965a837dbf2b83abf54c`. Referências: [PLN-001](IMPLEMENTATION_PLAN.md), [PLN-002](REQUIREMENTS_TRACEABILITY.md), [PLN-003](DELIVERY_ROADMAP.md), [GOV-001](AGENT_GOVERNANCE.md), [QA-001](TESTING_STRATEGY.md), [ADR-DATA-001](../03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md).

## Auditoria inicial
31 documentos confirmados por leitura direta nos cinco volumes; quatro documentos raiz, cinco templates alvo, package.json, compose.dev.yaml e pr-checks.yml retornaram 404 na base. Busca de issues e PRs sem resultados; busca de branches retornou main; nenhum workflow run no commit base. Não equivale a inventário integral ou prova de inexistência de outros workflows. Sem acesso à enumeração completa da árvore ou verificação de rulesets nesta inspeção; FND-001 permanece BLOCKED para conclusão integral. Não substituir arquivo preexistente nem alterar main.

| ID | Evidência e tratamento |
|---|---|
| INC-001 | PLN-001 registra compose.prod.yaml vs compose.production.yaml; INF-DEP-001 usa compose.production.yaml. Resolver em FND-004, sem alterar requisito. |
| INC-002 | PLN-001 registra paths infra/ pendentes. Consolidar em FND-004. |
| INC-003 | ARQ-03/04 contêm ressalvas explícitas de precedência de ARQ-11 sobre premissas antigas. Auditar trechos antes de implementar cada fatia; não duplicar catálogo SQL. |
| INC-004 | Quatro docs raiz e templates ausentes na base; adicionados neste PR. |
| INC-005 | Proteção main não verificada; FND-029 bloqueia integração crítica sem proteção ou alternativa aprovada. |
| INC-006 | Neo4j candidato, edição/licença/RBAC/backup pendentes (ARQ-11/INF-DR-001). FND-013. |
| INC-007 | Tooling e versões pendentes, FND-004. |
| INC-008 | GATE-00 sem evidência executável, FND-034..038. |
| INC-009 | PROD-002 ainda chama Bunny Stream de candidato; PLN-001/AGENTS registram escolhido. Preservar escolha registrada e propor harmonização editorial após verificar autoridade, sem provisionar. |

## Backlog refinado
Dependências numéricas referem-se a FND-xxx. Todas as tarefas de código BACKLOG até autorização e DoR; FND-001 BLOCKED; FND-002/003 em preparação/revisão parcial, sem aceite integral até FND-001 concluída. FND-004 não pode entrar em READY enquanto FND-001 estiver bloqueada. Cada linha define entrega e teste/aceite mínimo. Antes de abrir issue, fixar base SHA, paths permitidos, exclusões, IDs específicos de PLN-002, risco e ownership. Não criar 38 issues antecipadamente.

| WP | Task | Dependências | Entrega | Aceite/teste | Papel |
|---|---|---|---|---|---|
| WP-00-01 | FND-001 | — | Inventário e auditoria | Árvore completa, links, status e conflitos verificados; registrar limitações | AGT-004 |
| WP-00-01 | FND-002 | 001 | Documentos transversais | README, índice, decisões e contribuição consistentes; links conferidos | AGT-004 |
| WP-00-01 | FND-003 | 001 | Templates GitHub | Forms e PR template válidos; simular preenchimento | AGT-005 |
| WP-00-01 | FND-004 | 001 | Tooling e versões | Matriz de compatibilidade/licença, versões fixadas e decisão revisada | AGT-003 |
| WP-00-01 | FND-005 | 004 | Monorepo, lockfile e ignore | Instalação congelada e estrutura mínima; smoke de workspace; .gitignore verificado para dependências, builds, caches, env local e credenciais, preservando exemplos sintéticos | AGT-010 |
| WP-00-01 | FND-006 | 005 | Scripts comuns | Setup documentado e reproduzido; comandos falham corretamente | AGT-010 |
| WP-00-02 | FND-007 | 005 | Compose dev | Config válida, serviços iniciam e não expõem bancos publicamente | AGT-010 |
| WP-00-02 | FND-008 | 007 | Redes, volumes e env | Isolamento e persistência testados; env sintético sem secrets | AGT-010 |
| WP-00-02 | FND-009 | 008 | Health/reset | Readiness e reset restrito a ambiente descartável; teste negativo | AGT-010 |
| WP-00-03 | FND-010 | 004,009 | ORM e conexão SQL | Conexão real, falha de config e rollback local testados | AGT-008 |
| WP-00-03 | FND-011 | 010 | Migrations/roles | Banco vazio e upgrade; acesso indevido negado | AGT-008 |
| WP-00-03 | FND-012 | 011 | Seeds SQL | Fixtures idempotentes e integração real repetível | AGT-008 |
| WP-00-04 | FND-013 | 004 | Validar Neo4j | Edição/licença/RBAC/backup/versão avaliados e decisão registrada | AGT-008 |
| WP-00-04 | FND-014 | 009,013 | Driver grafo | Conexão real e erro indisponível testados | AGT-008 |
| WP-00-04 | FND-015 | 014 | Constraints/migrations grafo | Empty/upgrade; duplicata rejeitada e índices verificados | AGT-008 |
| WP-00-04 | FND-016 | 015 | Fixtures grafo | Seed repetível e testes reais de leitura/escrita | AGT-008 |
| WP-00-05 | FND-017 | 005,020 | Next.js mínimo | Build, render smoke e contrato de comunicação | AGT-006 |
| WP-00-05 | FND-018 | 005,020 | NestJS mínimo | Build, health e error envelope testados | AGT-007 |
| WP-00-05 | FND-019 | 018,021 | Worker/config | Liveness/readiness, correlation e config inválida falha | AGT-007 |
| WP-00-06 | FND-020 | 005 | Contratos e IDs | DTOs versionáveis, limites cliente/servidor e testes de tipos | AGT-003 |
| WP-00-06 | FND-021 | 020 | Erros/eventos/ports | Contratos mínimos e teste de compatibilidade/validação | AGT-007 |
| WP-00-07 | FND-022 | 005 | Runner unitário | Teste significativo executável e falha detectada | AGT-011 |
| WP-00-07 | FND-023 | 017 | Testes componentes | Render, estado/erro e acessibilidade aplicável | AGT-011 |
| WP-00-07 | FND-024 | 012,016 | Harness SQL/grafo | Instâncias descartáveis, isolamento, migrations e fixtures testadas | AGT-011 |
| WP-00-07 | FND-025 | 017,018,019 | E2E/smoke | Web/API/worker integrados; indisponibilidade detectada | AGT-011 |
| WP-00-08 | FND-026 | 005,022 | CI inicial | Workflow PR executável junto ao primeiro código; evidência run | AGT-010 |
| WP-00-08 | FND-027 | 026 | Checks básicos | Lint/typecheck/build/unit reais; nenhum falso verde | AGT-010 |
| WP-00-08 | FND-028 | 024,025,027 | Checks ampliados | Integração, E2E, scans e Compose com resultados reais | AGT-010 |
| WP-00-08 | FND-029 | 028 | Gate e proteção | Check agregado falha em falha/cancel/skip indevido; proteção verificada ou alternativa aprovada | AGT-010 |
| WP-00-09 | FND-030 | 021 | Ports externos | Contratos mídia/canais/pagamento/metadados mínimos; testes | AGT-009 |
| WP-00-09 | FND-031 | 019,030 | Adapters mock | Sem chamadas externas; casos sucesso/erro testados | AGT-009 |
| WP-00-09 | FND-032 | 022,031 | Fixtures/clock | Repetibilidade e controle de tempo demonstrados | AGT-009 |
| WP-00-09 | FND-033 | 022,031 | Fail closed | Configuração produtiva com mock rejeitada por teste negativo obrigatório no CI | AGT-009 |
| WP-00-10 | FND-034 | WP-00-01..09 | Clone limpo | Setup reproduzido sem intervenção não documentada | AGT-011 |
| WP-00-10 | FND-035 | 034 | Smoke integrado | Web/API/worker e SQL/grafo reais; evidência de health e persistência | AGT-011 |
| WP-00-10 | FND-036 | 035 | CI positivo | Run do commit candidato aprovado | AGT-011 |
| WP-00-10 | FND-037 | 036 | CI negativo | Falha proposital em branch autorizada impede gate/merge; preservar evidências | AGT-011 |
| WP-00-10 | FND-038 | 037 | Aceite GATE-00 | Revisão independente, critérios, SHAs, runs, riscos e integração autorizada | AGT-012 |

## Sequência de integração
PR documental (atual); seleção/tooling e scaffold com CI inicial no mesmo PR de primeiro código; Compose; SQL e grafo (independentes com ownership separado); contratos; apps; harness e mocks; gates; aceite. FND-005/006/022/026/027 constituem uma unidade de integração do primeiro código: dependências internas indicam ordem de construção, não autorização de merge isolado. O PR deve incluir scripts reais, runner, workflow e checks aplicáveis executados com evidência; capacidades ainda inexistentes não recebem falso PASS. FND-026/027 não aguardam FND-028. Antes da primeira integração crítica, verificar proteção da main ou alternativa explicitamente aprovada; FND-029 consolida e revalida os gates ampliados. FND-007 pode iniciar com candidato Neo4j explícito; fixação definitiva exige FND-013. Não aprovar versão/edição por inferência. Estrutura candidata apps/web, apps/api, apps/worker, packages/contracts, packages/config, packages/testing, infra/postgres, infra/neo4j; validar convenções existentes antes de criar. pnpm, Drizzle, driver oficial Neo4j, Jest ou Vitest, Testing Library e Playwright candidatos; sem redundância desnecessária.

## GATE-00 / SL-00
Documentação revisada; clone limpo; build web/API/worker; SQL e grafo reais descartáveis; migrations empty/upgrade e fixtures; contratos e mocks testados; fail closed; CI positivo e negativo; proteção main ou alternativa explicitamente aprovada; revisão independente e integração autorizada. Evidências reais com comandos, SHAs, runs, resultados e limitações. Nenhum gate aprovado neste PR. QA-R03 completo nas fatias de projeção EP-03; não antecipar funcionalidades de negócio na fundação.

## Handoff para execução e revisão
Codex é executor autorizado conforme GOV-001, em clone/worktree isolado e branch de tarefa. Verificar estado limpo, base SHA, instruções locais, dependências e autorização antes de escrever. Registrar comandos e resultados reais, arquivos, commits, PR e riscos. O papel AGT-012 deve revisar independentemente, sem autoaprovação; mudanças do autor exigem nova revisão do head atualizado. Não confundir conclusão documental com GATE-00 ou autorização de scaffold.

## Limites
Sem pagamentos, publicação real, dados pessoais, deploy, aquisição de infraestrutura, serviços externos reais ou ampliação de MVP. Sem orquestrador próprio. Não alterar decisões aprovadas; change request para alteração semântica. Sem cronograma inventado. Próxima ação: completar auditoria da árvore, revisar PR documental, aprovar integração e só então autorizar scaffold com CI.
