# HANA Media System — Testing Strategy

**ID:** QA-001
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** exigência de testes automatizados e prevenção de regressões aprovada pelo responsável; ferramentas e detalhes de implementação propostos.
**Referências:** [Deployment](../04-infrastructure/DEPLOYMENT.md), [Security](../04-infrastructure/SECURITY.md), [Performance Budget](../04-infrastructure/PERFORMANCE_BUDGET.md), [Knowledge Graph Architecture](../03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md), [MVP Scope](../01-product/MVP_SCOPE.md).

## 1. Regra obrigatória de engenharia

A solicitação do responsável de 2026-12-11 estabelece que o GitHub Actions deve executar testes automatizados para evitar regressões. Implementar CI executável desde EP-00, em paralelo à primeira fatia de código; não adiar a suíte para a homologação final. Cada tarefa funcional inclui testes novos/atualizados e regressão relevante; cada bug corrigido inclui teste que reproduz a falha e passa após a correção quando tecnicamente viável. Teste não é substituto de especificação ou revisão. Não alterar expectativa de teste só para tornar CI verde; mudança de comportamento exige requisito/decisão aprovada. Não remover, desabilitar ou ignorar teste obrigatório para liberar PR. Exceções justificadas, aprovadas, rastreáveis, com prazo e teste alternativo quando cabível; invariantes críticos de segurança e financeiro não admitem bypass.

## 2. Camadas e ferramentas candidatas

| ID | Camada | Escopo | Candidatos |
|---|---|---|---|
| QA-L01 | Estática | lint, tipos, formato, build, dependências | ESLint, TypeScript |
| QA-L02 | Unitária | regras de domínio, estados, funções, parsers | Vitest/Jest conforme pacote |
| QA-L03 | Componentes | ações reais de botão, cards, estados, acessibilidade | Vitest + Testing Library (`user-event`, `jsdom`); Storybook como catálogo visual |
| QA-L04 | Integração | PostgreSQL e Neo4j reais, migrations, constraints, transações e projeções | containers efêmeros |
| QA-L05 | Contrato | APIs, DTOs, eventos, adapters e compatibilidade | testes de schema/OpenAPI |
| QA-L06 | E2E | jornadas completas com mocks externos | Playwright |
| QA-L07 | Segurança | controles SEC, cenários ST, scans | ferramentas a fixar |
| QA-L08 | Performance | cenários LT, latência, carga, soak | k6 candidato |
| QA-L09 | Recuperação | rollback, restauração, reconciliação | scripts e testes isolados |

Ferramentas e versões escolhidas no EP-00. Evitar duas bibliotecas unitárias redundantes sem justificativa. Fixtures sintéticas/autorais, relógio e aleatoriedade controláveis, seed versionado, reset seguro. Mocks de fornecedores externos não podem substituir persistência e regras reais de negócio. Testar integrações oficiais em staging/sandbox separado e autorizado; não cobrar, enviar mensagens reais ou carregar acervo de terceiros na CI.

O front-end mantém Node `node:test` para unidades de domínio e contratos sem DOM, Vitest + Testing Library para interações de componentes React em DOM simulado, e Playwright para navegação e comportamento no navegador real. Os testes de componente acionam os elementos por papel/nome acessível, com `user-event`; não chamam handlers diretamente quando a expectativa é validar clique, estado desabilitado ou atualização visível.

## 3. Workflows e gates

| Workflow previsto | Trigger | Verificações |
|---|---|---|
| pr-checks.yml | PR para main e eventos de merge queue se adotada | lint/typecheck/build, unit, component, integration, contract, E2E crítico, scans e Compose |
| release-build.yml | commit integrado aprovado | validar commit integrado, construir imagens OCI, identificar digests, evidências |
| staging-deploy.yml | release candidata | migrations de ambos bancos, readiness, smoke, E2E, homologação conforme risco |
| production-promote.yml | aprovação explícita | validar manifesto e resultados, promover mesmos digests, smoke pós-deploy e rollback compatível |
| extended-validation.yml | execução manual/agendada conforme necessidade | carga, matriz ampliada, restore, regressão longa e segurança |

Nomes indicativos; YAML e scripts reais serão criados nos PRs EP-00 e ampliados com cada fatia. Manter CI ativo com check agregado estável. Pela GOV-MAIN-001, a proteção da `main` e aprovação independente obrigatória ficam desativadas até o MVP; responsável autorizado confere todos os checks antes de integrar via PR. Reavaliar proteção após o MVP. Check agregado deve falhar se dependência obrigatória falhar, for cancelada ou não executar indevidamente, inclusive com path filters; evitar falso verde por job skipped/continue-on-error. Otimização de CI por dependência de componentes somente após mapa confiável; suíte crítica transversal continua obrigatória. Revalidar commit efetivamente integrado. Não promover release sem evidência do commit/digest e gates. Se falha pós-deploy, bloquear novas promoções, rollback compatível ou correção progressiva autorizada. Não restaurar dados automaticamente para mascarar falha de app.

## 4. Regressão obrigatória por fatia

| ID | Jornada/invariante | Casos mínimos |
|---|---|---|
| QA-R01 | Design e navegação | variantes de componente, PCE/HSP, foco, reduced motion, rotas, estados de falha |
| QA-R02 | Catálogo grafo | obra/temporada/episódio, créditos, organização, dedup, consultas e limites de fanout |
| QA-R03 | Projeções SQL/grafo | outbox por origem, crash entre commits, replay/duplicatas, ordem invertida, tombstones, lag |
| QA-R04 | Ingestão e publicação | lote misto, retry, versão de asset, integral/progressiva/programada, direitos e QC |
| QA-R05 | Identidade | OTP, magic link preview/reuso, recuperação, sessões, vínculo e permissão |
| QA-R06 | Comercial e financeiro | preço versionado, checkout, webhook falso/duplicado, divergência, renovação/estorno/cancelamento |
| QA-R07 | Autorização | entitlement SQL, revogação, expiração, grants sobrepostos, projeção desatualizada nunca autoriza |
| QA-R08 | Reprodução | playlist e segmentos autorizados, acesso direto negado, seek, falha de rede, progresso e retomada |
| QA-R09 | Canais | comandos, verificação de webhook, identidade, retry, mensagem duplicada, fallback |
| QA-R10 | Infra e segurança | portas privadas, secrets, mock proibido em prod, migrações, rollback e restore |

Casos tornam-se executáveis junto com a fatia que os introduz; antes disso status NOT_IMPLEMENTED, não PASS. Suite de regressão inclui todas as fatias já implementadas. Não exigir teste de funcionalidade inexistente nem criar teste vazio. Testar integração com ambos SGBDs reais em CI, incluindo banco vazio e upgrade da última versão suportada. Não simular ACID de dois bancos; testar consistência eventual e recuperação. Falhas de grafo não concedem direito; SQL mantém autoridade financeira. Evidência de direitos e mídia sintética.

## 5. Definition of Done dos agentes

Cada tarefa/PR declara IDs de requisito/decisão, componentes e dependências afetadas, casos de teste, evidência, migrations, riscos e eventual mudança de contrato. Agente implementa código e testes, executa localmente comandos relevantes, abre PR, verifica resultado da Actions e corrige falhas; não aprova o próprio PR, não desativa gate, não usa produção como teste. Revisão verifica que testes exercitam comportamento observável, assertivas úteis e casos negativos, não apenas mocks auto-confirmatórios. Cobertura por risco e invariantes; limiar numérico por pacote depois de baseline, não meta arbitrária que incentive teste vazio. Para módulos compartilhados, testar consumidores afetados (cards/blocos/páginas, API e adapters). Fixar snapshots apenas com revisão das diferenças. Teste flaky tratado como defeito; quarentena excepcional aprovada com issue e prazo, nunca esconder regressão crítica. Rastreabilidade requisito -> implementação -> teste -> evidência -> release.

## 6. Evidência, isolamento e pendências

Reports JUnit/coverage/Playwright conforme tooling, logs redigidos, artifacts de falha sem PII/secrets; retenção a definir. Permissões mínimas, Actions externas pinadas por SHA, sem execução de PR não confiável com credencial produtiva. Separar testes de PR (rápidos/repetíveis) e estendidos (carga/soak/restore/device real). EP-00 mantém scripts de teste, workflows e checks verificados em PR positivo e PR propositalmente falho em branch de teste. CI e sua evidência são obrigatórios; branch protection fica desativada até o MVP por GOV-MAIN-001. Pendências: stack de testes, runners, paths finais, matriz de dependências, cobertura por risco, tempo de execução e retenção. A arquitetura de deploy e seus gates permanecem canônicos em INF-DEP-001.
