# HANA Media System — Delivery Roadmap

**ID:** PLN-003
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** baseline de sequência e marcos proposta; sem datas, esforço ou orçamento aprovados e sem execução comprovada.
**Referências:** [Product Roadmap](../01-product/PRODUCT_ROADMAP.md), [MVP Scope](../01-product/MVP_SCOPE.md), [Implementation Plan](IMPLEMENTATION_PLAN.md), [Requirements Traceability](REQUIREMENTS_TRACEABILITY.md), [Agent Governance](AGENT_GOVERNANCE.md), [Testing Strategy](TESTING_STRATEGY.md), [Deployment](../04-infrastructure/DEPLOYMENT.md), [Performance Budget](../04-infrastructure/PERFORMANCE_BUDGET.md), [Disaster Recovery](../04-infrastructure/DISASTER_RECOVERY.md).

## 1. Finalidade e limites
PRODUCT_ROADMAP define evolução do produto (fases 00–07, apenas 00/01 para lançamento). PLN-001 define 8 épicos EP-00..07, 60 pacotes WP e 8 fatias SL; PLN-002 mapeia requisitos e testes. Este documento ordena entregas e critérios de promoção, não duplica backlog, não redefine escopo nem promete calendário. IDs MS-nn marcos de entrega propostos, RC-nn checkpoints de risco propostos; GATE-nn de PLN-001 preservados. Fases de produto e épicos de engenharia não são equivalentes: EP-00 é fundação, EP-01..07 entregam fase 01 do produto; fase 02 do produto só após lançamento/maturidade. Doramas tradicionais, Single Pass R$9,90, demais modalidades inativas; catálogo autorizado. PostgreSQL transacional, grafo descritivo conforme ADR-DATA-001, Neo4j candidato; Bunny Stream e Hostinger escolhidos. Não contratar ou anunciar funcionalidades por este documento. Todos os marcos de software NOT_STARTED até evidência.

## 2. Marcos de entrega
| ID | Marco | Fatia / gate de referência | Evidência necessária | Resultado liberado |
|---|---|---|---|---|
| MS-00 | Engineering Ready | SL-00, GATE-00 | clone/setup, dois SGBDs descartáveis, apps mínimas, CI executável e gate positivo/negativo comprovado | desenvolvimento integrado |
| MS-01 | Visual Prototype | SL-01, GATE-01/02A | Gallery, shell, componentes, Home/Work Hub/player local, acessibilidade, testes | demonstração interna com fixtures |
| MS-02 | Catalog Operational | SL-02, parte GATE-03 | cadastro grafo, referência SQL, outbox/inbox, busca, conflitos e replay testados | operação interna de fichas sintéticas |
| MS-03 | Media Operational | SL-03, GATE-03 | batch/local media, QC/rights, publicação e player autorizado de fixture | jornada editorial interna |
| MS-04 | Commercial Alpha | SL-04/05, GATE-04 e GATE-02B | login, oferta, pagamento mock verificado, entitlement, playback, progresso, revogação, CI | alpha integrada sem cobrança real |
| MS-05 | Integrated Beta | SL-06, GATE-05 | Bunny e integrações necessárias homologadas, manifesto/digests, staging, regras de canal | beta controlada em staging, sem venda |
| MS-06 | Release Candidate | parte SL-07, GATE-06 | release homologada, ST/LT/DRT aplicáveis, restore, rollback, direitos/termos/viabilidade e aprovação | elegibilidade para promoção, não lançamento automático |
| MS-07 | Commercial Launch | SL-07, GATE-07 | provisão autorizada, mesmos digests, smoke, catálogo autorizado, Single Pass, suporte/alertas | operação comercial piloto |

MS-01 e MS-02 podem ocorrer em paralelo; MS-04 pode iniciar antes de MS-03 em identidade/financeiro, mas aceite de alpha exige ambas as fatias e GATE-02B. MS-05 pode antecipar POCs de risco com sandbox autorizado; aceite exige contratos e integrações necessárias completas. Gate de marco é evidência integrada, não porcentagem de tarefas, e não autoriza ação comercial por si. Demo interna não é beta comercial. TV/Media Station X condicional; não bloquear web por incompatibilidade específica. Escopo mínimo FO-07 e PCE final dependem de decisão conforme MVP.

## 3. Sequência relativa e dependências
```mermaid
flowchart TD
 M0[MS-00 Foundation / CI] --> M1[MS-01 Visual]
 M0 --> M2[MS-02 Catalog]
 M0 --> C[Identity and payment mock in parallel]
 M1 --> M3[MS-03 Catalog to player]
 M2 --> M3
 M3 --> M4[MS-04 Commercial alpha]
 C --> M4
 M4 --> M5[MS-05 Integrated beta]
 M5 --> M6[MS-06 Release candidate]
 M6 --> M7[MS-07 Authorized pilot launch]
```
Ondas relativas (não semanas): O0 fundação e primeiro PR testável; O1 UI e catálogo em paralelo; O2 integrar acervo/mídia, iniciar identidade/comercial por contratos; O3 alpha comercial e regressão; O4 adapters reais e homologação de canais; O5 segurança/carga/restore/release candidate; O6 produção e piloto. O1/O2/O3 sobrepõem fatias prontas, não encerrar todos WPs de um épico para iniciar outro. A dependência dominante de produção é cadeia SL-00 -> SL-02 -> SL-03 -> SL-05 -> SL-06 -> SL-07, com SL-01 e SL-04 como ramos de integração necessários; caminho crítico temporal só se calcula após estimar durações e recursos. Não tratar este grafo como cálculo de critical path já medido.

## 4. Paralelização e capacidade de agentes
Iniciar com um executor principal na primeira fatia, PM/Architect/Guardian sob demanda e revisão independente quando disponível, sem bloquear merges até o MVP por GOV-MAIN-001. Após GATE-00, dois fluxos sugeridos: UI (EP-01/02 fixtures) e dados/acervo (EP-03); identidade/comercial pode antecipar tarefas independentes quando contratos e responsáveis compartilhados estiverem estáveis. QA e segurança acompanham cada PR. Não definir quantidade fixa de agentes por épico; limitar WIP inicialmente a 1–2 tarefas de implementação concorrentes, ajustar por conflitos, CI, revisão, custo e capacidade real do PO. Um owner por schema, migrations, contratos, tokens/design registry e workflows. Branch/worktree isolados, handoff por issue/PR, sem autoaprovação ou merge de agente não autorizado. Codex/DeepSeek conforme GOV-001, sem orquestrador próprio obrigatório. Medir throughput de fatias aceitas e retrabalho, não tokens produzidos ou LOC. Se revisão vira gargalo, ajustar WIP e responsabilidades. Aumentar concorrência só após independência comprovada.

## 5. Cronograma e estimativa
Sem prazo arbitrário, pois não há velocidade observada, estimativa refinada de WPs ou disponibilidade aprovada. EP-00 é ciclo de calibração: registrar tempo ativo humano, tempo de execução/revisão/CI, espera, bloqueios, custo por tarefa aceita e reaberturas. Decompor WPs em issues testáveis; estimar faixas de esforço por tarefa (otimista, provável, pessimista) e dependências, capacidade semanal e orçamento antes de publicar datas. Separar esforço de duração (esperas de provedor, decisão, revisão, CI, licenciamento). Não converter 60 WPs em 60 dias ou assumir peso igual. Previsão por onda após evidência de EP-00 e fatias representativas; revisar a cada marco. Janela de planejamento sugerida semanal, não sprint obrigatório nem compromisso de data. Registrar baseline, mudança, razão, impacto e PO. Não prometer 1 milhão de assinantes, 500 mil obras ou 350 mil streams no piloto; são cenários de evolução.

## 6. Checkpoints de risco antecipados
| ID | Antes de | Decisão/evidência necessária | Consequência se pendente |
|---|---|---|---|
| RC-01 | MS-00 | versões/edição SGBDs, RBAC/backup Community, paths, ferramentas e GitHub required checks | bloqueia fundação afetada |
| RC-02 | MS-01 | variante PCE, mínimo FO-07, acessibilidade e orçamento | não cristalizar comportamento indefinido |
| RC-03 | MS-02/03 | identidade canônica, projeção e direitos; cobertura/atribuição TVmaze; mídia autorizada | não publicar sem refs/rights |
| RC-04 | MS-04 | recuperação/MFA, limites, ciclo, cancelamento/estorno/carência/gratuidade/progresso | não inventar regras de acesso |
| RC-05 | MS-05 | gateway escolhido, elegibilidade, políticas oficiais de canais, Bunny/DRM/TTL e credenciais | integração não homologada não anunciada |
| RC-06 | MS-06 | backup real dos dois, RPO/RTO aprovado e medido, capacidade, LGPD/termos, licença e margem | bloqueia release se crítico |
| RC-07 | MS-07 | compra/infra autorizada, release aprovada, suporte e plano de piloto | sem cobrança/deploy autônomo |

Validar riscos externos cedo sem implementar integrações completas: consulta/documentação oficial, POC isolada, conta de teste mediante autorização. Neo4j Community backup offline e RBAC são riscos relevantes; seleção final requer estratégia compatível com recuperação e segurança, não pressupor edição Enterprise gratuita. Financeiro: custo/recorrência/elegibilidade, regras Telegram Stars e WhatsApp, direitos de distribuição; não criar bypass. RC pendente bloqueia somente fatias dependentes, sem interromper trabalho independente. Abrir registro/issue de decisão e owner.

## 7. Engenharia de releases e validação contínua
QA-001 obrigatório desde EP-00: pr-checks.yml executável logo nos primeiros PRs com scripts reais, testes novos/regressão dos consumidores, PostgreSQL e grafo descartáveis, mocks externos, lint/typecheck/build/contract/E2E conforme fatias; required checks/proteção main verificados com PR positivo e negativo. Falha/cancelamento/skip indevido bloqueia merge. Não adiar CI ao fim. Sem testes vazios. Release-build valida commit integrado e produz imagens por digest; staging-deploy aplica migrations dos dois modelos e smoke/E2E; extended-validation testa carga, restore, segurança e compatibilidade conforme risco; production-promote só por aprovação explícita e mesmo digest. Não executar deploy se pré-requisitos não existem, nem simular sucesso de integração real. Evidência de gates: IDs de requisitos/WP, PR, commit, run ID, resultados, versões/config e limitações, manifesto/digests, responsável. Testes sintéticos não equivalem a backup real ou sandbox homologado. Se falha, corrigir/regredir; rollback compatível, não restaurar dados automaticamente. PROD não é ambiente de teste.

## 8. Liberação incremental e piloto
MS-01 demo apenas fixtures, MS-02/03 uso interno com dados sintéticos e mídia própria/autorizada, MS-04 alpha com pagamento mock sem cobrar, MS-05 beta em staging com provedores de teste, MS-06 candidato, MS-07 piloto comercial real só após autorização. Não publicar preço/oferta não sincronizada, direitos não comprovados, mock ou credencial de teste em produção. Não fixar mínimo arbitrário de obras, assinantes ou dias de piloto; avaliar valor percebido, direitos, qualidade e capacidade de manutenção. Critérios de expansão do piloto: estabilidade de jornadas, erros e latência dentro dos objetivos homologados, suporte/tempo de resolução, reconciliação sem divergências críticas, segurança, restauração comprovada, custos reais por perfil de consumo, margem e satisfação/retenção com amostra adequada. Sem métricas de usuários antes de base legal/finalidade. Em incidente: suspender expansão, mitigar, reconciliar e retestar. Aumento de infraestrutura conforme evidência (vertical, separar SQL/grafo/worker, redundância); não contratar cluster antecipadamente.

## 9. Evolução pós-MVP
Após MS-07, seguir ROAD-DEC-001: especialização antes de diversificação. Priorizar estabilidade e aprofundar Doramas; fase 02 dashboard/BI, 03 demanda/busca federada e tradução, 04 aquisição assistida, 05 novos formatos/universos (minidoramas podem começar no mesmo universo), 06 cultura/comércio, 07 consolidação. Sequência flexível por maturidade e evidência, não datas nem escopo de lançamento. Grafo avançado/GraphRAG não obrigatório MVP; testar benefícios após base de catálogo. Cada incremento repete processo GOV/QA/INF-DEP, preserva IDs e contratos, exige conteúdo/licenças e valor suficiente. Nenhum novo universo premium por mera capacidade técnica.

## 10. Monitoramento do planejamento e handoff
Indicadores: marcos atingidos com evidência, WPs por estado, lead time/cycle time, WIP, bloqueios e idade, PR reaberto/retrabalho, taxa de falha CI, regressões e custo por entrega aceita. Contagens não representam percentual de esforço ou completude. Registro de marco: ID, gates, baseline/commit, WPs integrados, evidência CI/staging, status NOT_STARTED/IN_PROGRESS/BLOCKED/VERIFIED, pendências, decisão do PO e data real. VERIFIED exige teste e critérios, não mera aprovação de documento. Atualizar roadmap quando dependências e estimativas mudam, sem reescrever histórico. Documentação é SSOT; Issues/PRs e runs fornecem evidência operacional referenciada no repo. Não duplicar estados manualmente em vários lugares sem regra de autoridade.

Próximos artefatos transversais antes de execução: índice documental, decision log, templates de issue/PR e backlog inicial EP-00 refinado; reconciliar inconsistências remanescentes e aprovar primeira fatia. Documentação principal 31 arquivos em 5 volumes após este commit se inventário anterior confirmado; AGENTS.md transversal fora dessa contagem. Não criar centenas de issues antes de GATE-00. Iniciar WP-00-01 e CI incremental conforme PLN-001 após autorização, sem desenvolver módulos futuros. Nenhum issue, workflow, teste, deploy, conta, cobrança ou infraestrutura criado por este documento.
