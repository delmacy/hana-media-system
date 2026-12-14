# HANA Media System — Requirements Traceability

**ID:** PLN-002
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** matriz inicial de cobertura de planejamento; mapeamentos propostos, todos os testes e implementações sem evidência permanecem NOT_IMPLEMENTED/NOT_TESTED. Não equivale a requisito detalhado, aprovação de pendências ou cobertura executada.
**Fontes canônicas:** [MVP Scope](../01-product/MVP_SCOPE.md), [Business Model](../01-product/BUSINESS_MODEL.md), [Product Roadmap](../01-product/PRODUCT_ROADMAP.md), [Design System](../02-design/DESIGN_SYSTEM.md), [Interaction Spec](../02-design/INTERACTION_SPEC.md), [Navigation Map](../02-design/NAVIGATION_MAP.md), [Screen Specifications](../02-design/SCREEN_SPECIFICATIONS.md), [Component Registry](../02-design/COMPONENT_REGISTRY.md), [Backend Architecture](../03-engineering/BACKEND_ARCHITECTURE.md), [Data Architecture](../03-engineering/DATA_ARCHITECTURE.md), [Knowledge Graph Architecture](../03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md), [Implementation Plan](IMPLEMENTATION_PLAN.md), [Testing Strategy](TESTING_STRATEGY.md), [Agent Governance](AGENT_GOVERNANCE.md), [Security](../04-infrastructure/SECURITY.md), [Performance Budget](../04-infrastructure/PERFORMANCE_BUDGET.md), [Disaster Recovery](../04-infrastructure/DISASTER_RECOVERY.md).

## 1. Objetivo e modelo

**Acompanhamento da execução:** a [comparação por capacidade](SCOPE_COMPARISON.md) e o [painel filtrável](SCOPE_DASHBOARD.html) acrescentam um snapshot de implementação, lacunas e evidências a esta matriz de relações. Ver [rotina de manutenção](SCOPE_TRACKING.md). Os status históricos de planejamento abaixo não substituem os aceites posteriores nem o snapshot datado.

Rastrear nos dois sentidos requisito -> interface/componentes -> serviços/casos de uso -> entidades/autoridade -> pacote de trabalho -> teste -> evidência. Não exigir que requisitos de infraestrutura tenham páginas, nem que elementos puramente visuais tenham tabela própria. Reuso muitos-para-muitos. A matriz localiza fontes e impactos; não substitui critérios de aceite, contratos ou modelos de dados. Alteração semântica deve ocorrer primeiro na especificação proprietária aprovada e refletir na matriz no mesmo PR ou pré-requisito coordenado. Preservar IDs; descontinuação não permite reuso. Links são relativos ao repo. Faixas abreviadas nas tabelas são inclusivas dentro do prefixo; por exemplo BLK-009..013 = BLK-009 a BLK-013, WP-03-01..04 = WP-03-01 a WP-03-04. Não inferir vínculos por semelhança de nome.

Entidades abreviadas CAT, IDN, ACC, MED, EDT, COM, BIL, ENG, INT, OPS correspondem a ENT-<grupo>-nnn de ARQ-04. Ref = WorkRef/SeasonRef/EpisodeRef (projeções SQL de identidade/revisão, ARQ-11; sem inventar novos ENT). G = grafo autoridade descritiva; P = PostgreSQL autoridade transacional/operacional. Mídia binária externa Bunny; fixtures locais em DEV. Componentes e serviços abaixo são principais, não lista exaustiva de dependências transitivas. Cada tarefa detalha UCs/SVCs e contratos reais no refinamento, sem fabricar IDs. QA-Rnn famílias de regressão, ST-nnn segurança, LT-nnn performance, DRT-nnn recuperação; caso de teste executável individual deve ter referência a arquivo/nome/test ID estável quando implementado. Nenhum ID abaixo prova que teste existe.

## 2. Front Office — capacidades e interface

| Requisito | Escopo | Páginas principais | Blocos/cards/engines principais | Serviços | WPs principais | Regressão |
|---|---|---|---|---|---|---|
| FO-01 | MVP + FOUNDATION multiuniverso | PG-001/002 e shells compartilhados | TPL-001/002/003/004; BLK-001/002/006; CARD-006; ENG-003/006/007 | CS-03, CS-02 | WP-01-01..05, WP-03-01 | QA-R01/05 |
| FO-02 | MVP | PG-001/002 | BLK-003..008, CARD-001/003 | CS-03/04/11/13 | WP-01-06, WP-02-01/07, WP-03-03/08, WP-04-06 | QA-R01/02/03/08 |
| FO-03 | MVP; variante experimental | PG-001/002/003 | BLK-003/004, CARD-001, OVL-002, ENG-001/007 | CS-04/13, CS-10 se preview protegido | WP-01-07, WP-02-01/02/07 | QA-R01/07/08 |
| FO-04 | MVP | PG-001/002/003 conforme aplicação | ENG-002, CARD-001, BLK-003/004 | sem novo CS; dados existentes | WP-01-06/07, WP-02-01 | QA-R01, LT-002/012 |
| FO-05 | MVP | PG-003 | BLK-009..013/017/018, CARD-001/002/004, OVL-004 | CS-04/05/08/10/11/12/13 | WP-02-02/07, WP-03-03/07, WP-04-05/06 | QA-R02/03/07/08 |
| FO-06 | MVP | PG-004 | BLK-014/015, CARD-002, ENG-004, OVL-003/004, TPL-003 | CS-02/05/08/10/11 | WP-02-03/07, WP-03-09, WP-04-05/06/09, WP-05-02/07 | QA-R07/08 |
| FO-07 | mínimo PENDENTE; avançado POST-MVP | PG-012 se aprovado | BLK-016, CARD-007, ENG-005 | CS-04/13 | WP-02-06 condicional | QA-R01/02/07 quando implementado |
| FO-08 | MVP local | PG-005 | BLK-019, CARD-001 | CS-04/14/18 | WP-02-04/07, WP-03-03, WP-04-08 | QA-R02/03 |
| FO-09 | MVP | PG-006 | BLK-020/004, CARD-001/003 | CS-11/12, CS-02/04/08 | WP-02-05/07, WP-04-06 | QA-R05/07/08 |
| FO-10 | MVP | PG-007/008/011 | BLK-021/022/024, TPL-004 | CS-01/02/15/16 | WP-04-01/07, WP-05-04/05 | QA-R05/09 |
| FO-11 | MVP | PG-010/019 | BLK-025/026/027, CARD-005/009, OVL-004 | CS-06/07/08/09 | WP-04-03..05/09, WP-05-06 | QA-R06/07 |
| FO-12 | MVP | PG-009/010/011 | BLK-023/024/026, CARD-009 | CS-01/02/07/08/17 | WP-04-01/02/04 | QA-R05/06/07 |
| FO-13 | Radar POST-MVP; essencial operacional MVP | PG-013 apenas Radar futuro | CARD-011 futuro; notificações essenciais sem página Radar obrigatória | CS-15/16 | WP-04-07, WP-05-04/05 apenas essencial | QA-R09 |

## 3. Front Office — dados e critérios

| Requisito | Dados principais e autoridade | Critério verificável de aceite (resumo; fonte permanece MVP_SCOPE e especificações) | Teste complementar |
|---|---|---|---|
| FO-01 | CAT-001 P, sessão IDN-005 P, tema/estado local UI | navegação, tema Doramas, estados/foco; universo inativo não comprável/selecionável | ST-003/004; PERF-001..004 |
| FO-02 | CAT-002/006..009/014 G; CAT-001/003, EDT-001..003, Ref, ENG-002 P | prateleira ordenada, filtros e catálogo visível; resume correto; sem duplicar obra | ST-009; LT-002/005 |
| FO-03 | CAT-002/006/014 G; EDT-003/rights e preview autorizado P | uma expansão ativa, reversão e contexto restaurado; preview somente permitido | ST-008/009; PERF-002/004 |
| FO-04 | artwork/focal point CAT-014 G, estado local | deslocamento horizontal/vertical sem request por frame, texto estável, reduced motion | PERF-002..004 |
| FO-05 | CAT-002/004..012/014..016 G; CAT-013, Ref, MED-001/002, EDT, ENG-001/002 P | ficha sem mídia, elenco/episódios e disponibilidade independentes; não inventar metadados | ST-008/009; LT-002/005 |
| FO-06 | CAT-005 G/Ref P; MED-001/002/006, CAT-013, ACC-004/005, ENG-002/003 P | playlist/segmentos protegidos, seek/replay, controle e fallback; revogação bloqueia nova autorização | ST-008/009; LT-004/012 |
| FO-07 | catálogo G, direitos/curadoria P | apenas se mínimo aprovado; mídia promocional autorizada, sem feed avançado obrigatório | ST-008 se aplicável |
| FO-08 | CAT-002/006/007/008/009 G; Ref, CAT-003/013/EDT e ENG-004 P | busca título/alias com paginação e visibilidade; no-result registrado com minimização | ST-005/009/014; LT-005 |
| FO-09 | ENG-001/002, Ref, IDN-001, ACC-004 P | salvos e progresso por conta/episódio; seek não usa MAX(position); sessão e acesso revalidados | ST-004/013; LT-004 |
| FO-10 | IDN-001..005, INT-004 P | desafio único/expirado, sessão revogável, prova externa e recuperação aprovada; sem enumeração | ST-002/003/004 |
| FO-11 | COM-001..004, BIL-001..007, ACC-004 P | preço versionado, confirmação verificada, idempotência; retorno browser não ativa direito | ST-007/009; DRT-006 |
| FO-12 | IDN-001..005, BIL-002, ACC-004, OPS-001 P | conta e sessões do próprio usuário; cancelamento e fim de vigência distintos | ST-003/004/013 |
| FO-13 | INT-002/004, IDN/BIL refs P | comunicação essencial autorizada, sem efeito duplicado ou OTP expirado; Radar futuro | ST-002/007; DRT-005 |

## 4. Backoffice — capacidades e interface

| Requisito | Escopo | Páginas/blocos principais | Serviços | Dados principais (G/P) | WPs | Regressão |
|---|---|---|---|---|---|---|
| BO-01 | POST-MVP dashboard | PG-113 futuro | CS-18 evolução | métricas mínimas P agora; BI depois | WP-04-08 só telemetria operacional | QA-R10 essencial |
| BO-02 | MVP/FOUNDATION | PG-102; BLK-107, CARD-006 | CS-03/04/17 | CAT-001/003, Ref P; projeção Universe G | WP-03-01/02/04 | QA-R02/03 |
| BO-03 | MVP | PG-103..105; BLK-108..111 | CS-04/05/17 | CAT-002/004..012/014..016 G; Ref, CAT-013 P | WP-03-01..05, WP-05-03 | QA-R02/03/04 |
| BO-04 | MVP/FOUNDATION | PG-106/112; BLK-112/113/121, CARD-008 | CS-05/16/17 | MED-001..006, Ref, INT-001..003 P | WP-03-06/09, WP-05-02 | QA-R03/04/08/10 |
| BO-05 | MVP | PG-107; BLK-114/115 | CS-13/04/05/17 | EDT-001..006, CAT-013, MED, Ref P | WP-03-07..09 | QA-R03/04/07 |
| BO-06 | MVP | PG-108; BLK-116, CARD-005 | CS-06/09/17 | COM-001..004, CAT-001, OPS-001 P | WP-04-03/08, WP-05-06 | QA-R06 |
| BO-07 | MVP (inclui financeiro operacional descrito no MVP) | PG-109/110; BLK-117..119, CARD-009/010 | CS-07/08/09/17 | BIL-001..007, COM-002, ACC-004, INT/OPS P | WP-04-04/05/08/09, WP-05-06 | QA-R06/07 |
| BO-08 | MVP | PG-111/112; BLK-120/122/024 | CS-01/02/08/17 | IDN-001..005, ACC-001..004, OPS-001 P | WP-04-01/02/08 | QA-R05/07/10 |
| BO-09 | POST-MVP visão analítica; logs essenciais MVP | PG-112 agora; PG-113 evolução | CS-17/18 | OPS-001/002, INT-003 P | WP-04-08, WP-06-01 | QA-R10 essencial |
| BO-10 | POST-MVP demanda | PG-114 futuro | CS-21 futuro; CS-14/18 essencial | ENG-004 P essencial | WP-02-04/03-03/04-08 apenas busca/telemetria | QA-R02 essencial |
| BO-11 | POST-MVP enriquecimento/tradução | sem nova PG obrigatória; PG-104 import básico | CS-19/20 futuros; CS-04/16 import básico | CAT-006/012 G, INT-003 P | WP-03-05, WP-05-03 só import básico | QA-R02/03/04 essencial |

Na linha BO-10, WP-02-04/03-03/04-08 significa WP-02-04, WP-03-03 e WP-04-08 (prefixo WP preservado). BO-01/09/10/11 não geram obrigação de dashboard/IA avançada no lançamento. Backoffice compartilhado PG-101, BLK-101..106 e TPL-002 (WP-01-05) atende as telas operacionais. Não exigir página de IA ou aquisição PG-115 no MVP.

| Requisito | Aceite verificável resumido | Segurança/recuperação complementar |
|---|---|---|
| BO-02 | cadastrar universo e associação comercial; somente Doramas ativo; projeção não autoriza | ST-004/009; DRT-004 |
| BO-03 | ficha independente da mídia, dedupe, relações e procedência; direitos SQL e ref válida | ST-004/005/009; DRT-002/004 |
| BO-04 | lote e item, retry idempotente, QC, upload protegido; erro parcial recuperável | ST-006/008; DRT-005/007 |
| BO-05 | publicação integral atômica, progressiva por episódio, programada e suspensão; revalidar rights | ST-008/009; DRT-007 |
| BO-06 | nova versão de oferta sem deploy; contratos antigos preservados; sync antes de venda | ST-004/007; DRT-006 |
| BO-07 | transações/fees/estornos e divergências com origem verificada; unknown fee não zero | ST-007/009; DRT-006 |
| BO-08 | administração com menor privilégio, motivo e auditoria; dados mínimos e recuperação segura | ST-002/003/004/013; DRT-008 |
| BO-01/09/10/11 | apenas fatos essenciais e import básico aprovados; recursos futuros não bloqueiam | ST-010/013/014 quando pertinente |

## 5. Serviços centrais — cobertura e autoridade

| Serviço | Capacidade relacionada | Dados/autoridade | WPs principais | Teste |
|---|---|---|---|---|
| CS-01 Identity | FO-10/12, BO-08 | IDN-001..003 P | WP-04-01/02/07 | QA-R05/09 |
| CS-02 Authorization | FO-01/06/09/10/12, BO-08 | IDN-004/005, ACC-001..003 P | WP-04-01/02/05 | QA-R05/07 |
| CS-03 Universe | FO-01/02, BO-02 | CAT-001/003 P, projeção G | WP-03-01/02/04 | QA-R02/03 |
| CS-04 Catalog | FO-02/05/08, BO-03/05 | CAT descritivo G; Ref/rights P | WP-03-01..05/07 | QA-R02/03/04 |
| CS-05 Media | FO-06, BO-04/05 | MED P; binários Bunny/local | WP-03-06/09, WP-05-02 | QA-R04/08 |
| CS-06 Commercial | FO-11, BO-06 | COM P | WP-04-03 | QA-R06 |
| CS-07 Subscription | FO-11/12, BO-07 | BIL-002..004 P | WP-04-04 | QA-R06 |
| CS-08 Entitlement | FO-06/11, BO-07/08 | ACC-004 P | WP-04-05 | QA-R07 |
| CS-09 Payment Integration | FO-11, BO-06/07 | BIL-001/005..007, INT P | WP-04-04/08, WP-05-06 | QA-R06 |
| CS-10 Playback | FO-06, BO-05 | ACC-005, MED/rights/entitlement P | WP-04-05, WP-02-03, WP-05-02 | QA-R07/08 |
| CS-11 Watch Progress | FO-02/06/09 | ENG-002/003 P | WP-04-06 | QA-R08 |
| CS-12 Library | FO-05/09 | ENG-001 P | WP-04-06 | QA-R05/08 |
| CS-13 Discovery | FO-02/05/07, BO-05 | EDT P; metadata G | WP-03-07/08 | QA-R02/04 |
| CS-14 Search | FO-08 | CAT descritivo G; filtro SQL/ENG-004 P | WP-03-03, WP-02-04 | QA-R02/03 |
| CS-15 Notification | FO-13 essencial, FO-10/11 | INT-002/004 P | WP-04-07 | QA-R09 |
| CS-16 Integration | BO-03/04/07, FO-10/13 | INT P; ref/provider e adapters | WP-00-09, WP-03-05/06, WP-04-07, WP-05-02..06 | QA-R04/06/09 |
| CS-17 Audit | BO-02..08 | OPS-001 P | WP-04-02/08 (mínimo nas fatias anteriores) | QA-R10 |
| CS-18 Telemetry | FO-08, BO-09 essencial | OPS-002/ENG-004 P | WP-04-08, WP-06-02 | QA-R10 |
| CS-19 Metadata Federation | BO-11 futuro | catálogo G, jobs P | POST-MVP; import simples CS-04/16 WP-03-05/05-03 | sem suite futura obrigatória |
| CS-20 Translation | BO-11 futuro | CAT-006 G | POST-MVP | fora MVP |
| CS-21 Demand Intelligence | BO-10 futuro | dados agregados P, relações G se aprovadas | POST-MVP | fora MVP |

Casos de uso críticos existentes: UC-CS05-001 IngestBatch -> BO-04/WP-03-06/QA-R04; UC-CS07-001 ApplyVerifiedPayment -> FO-11/BO-07/WP-04-04/05/QA-R06/07/ST-007; UC-CS10-001 AuthorizePlayback -> FO-06/WP-04-05/QA-R07/08/ST-008. Não atribuir IDs de UC/SVC adicionais antes da ficha proprietária. Outros serviços são módulos lógicos, não containers separados.

## 6. Infraestrutura — cobertura dos nove requisitos INF

| Capacidade | Documentos de engenharia | Recursos/WPs principais | Aceite e testes |
|---|---|---|---|
| INF-01 execução/ambientes | INFRASTRUCTURE, DEPLOYMENT | RES-001..006; WP-00-01/02/05/10, WP-05-01, WP-07-01 | clone/setup/health/isolamento; QA-R10, ST-001 |
| INF-02 persistência/migrações | DATA_ARCHITECTURE, ARQ-11 | CTN-005/009, VOL-001/008; WP-00-03/04, WP-03-01/02 | dois bancos reais, empty/upgrade, projeção; QA-R02/03, ST-009, DRT-004/010 |
| INF-03 streaming/CDN | MEDIA_ARCHITECTURE, SECURITY | RES-007; WP-02-03, WP-03-06, WP-05-02 | HLS direto, auth playlist/segmentos, QoE; QA-R08, ST-008, LT-012 |
| INF-04 armazenamento | INFRASTRUCTURE, CONTENT_INGESTION, DISASTER_RECOVERY | RES-007/008/009, VOL-003; WP-00-09, WP-03-06, WP-05-02, WP-06-03 | dados/artefatos autorizados, sem vídeo na VPS; ST-006/008, DRT-007 |
| INF-05 assíncrono | BACKEND_ARCHITECTURE, ARQ-11 | CTN-004, INT-001..003; WP-00-05/06, WP-03-02/06, WP-04-04/07 | durabilidade, lease, retry/dedupe e recovery; QA-R03/04/06/09, DRT-005 |
| INF-06 segurança | SECURITY, NETWORK_TOPOLOGY, IDENTITY_AND_ACCESS | NET-003/007, SEC-001..020; WP-00-02/08, WP-04-01/02/05, WP-06-01 | ST-001..015 aplicáveis, zero bypass crítico |
| INF-07 observabilidade | INFRASTRUCTURE, PERFORMANCE_BUDGET | WP-00-05, WP-04-08, WP-06-02, WP-07-04 | logs redigidos, alertas, lag, p95/p99, custo; QA-R10, LT-006/009 |
| INF-08 backup/restore | DISASTER_RECOVERY | RES-009, VOL-001/008; WP-06-03, WP-07-01/04 | DRT-001..012 aplicáveis, RPO/RTO efetivos e reconciliação |
| INF-09 testes/deploy/rollback | QA-001, INF-DEP-001, GOV-001 | RES-002..004, WP-00-07/08/10, WP-05-01, WP-06-06, WP-07-02 | workflows reais, required checks, mesmo digest, rollback compatível; QA-R10, ST-011, DRT-010 |

Mapear PLT-001..008 conforme ARQ-10 e WP-05-07/06-04; web prioritária, WhatsApp link e Telegram Mini App conforme homologação, Smart TV condicional, apps nativos futuros. QA não substitui validação de políticas externas.

## 7. Decisões de produto e invariantes críticas

| Referência | Regra | Implementação | Prova negativa/positiva |
|---|---|---|---|
| MVP_SCOPE §2, BUSINESS_MODEL | Single R$9,90 Doramas; demais passes inativos; oferta imutável após publicação | WP-03-01, WP-04-03/04 | QA-R06: somente Single elegível, contrato antigo preservado |
| MVP_SCOPE §4, ARQ-06 | ficha independente de mídia; lote prioritário, três modos de publicação | WP-03-04/06/07 | QA-R04: erro de item, direitos vencidos, atomicidade integral |
| ADR-DATA-001 / ARQ-11 | grafo catálogo descritivo; SQL direitos/financeiro; projeção seletiva | WP-00-03/04, WP-03-01/02 | QA-R03, ST-009, DRT-004/005: lag/replay sem liberação |
| ARQ-07 | identidade e sessões verificadas | WP-04-01/02 | QA-R05, ST-002..004 |
| ARQ-09 | fato financeiro verificado; transação SQL; browser não confirma | WP-04-04/05 | QA-R06/07, ST-007, DRT-006 |
| ARQ-05 | bytes mídia direto CDN, rights e entitlement antes da autorização | WP-03-06, WP-04-05, WP-05-02 | ST-008, QA-R08, LT-012 |
| QA-001 / INF-DEP-001 | CI obrigatório desde EP-00; testes acompanham código, regressão, revisão e promoção dos mesmos digests | WP-00-07/08/10, WP-05-01, WP-07-02 | PR válido e PR propositalmente falho; gate bloqueia falha/cancel/skip indevido |
| SEC-015/016 / GOV-001 | agentes sem credenciais produtivas e sem autoaprovação; decisões aprovadas não alteradas silenciosamente | WP-00-01/08, todos PRs | ST-010/011; revisão autorizada |
| INF-DR-001 | backup externo e restore coordenado dos dois bancos; nenhum direito ressuscitado | WP-06-03/07-01/07-04 | DRT-001..012 conforme risco |

## 8. Work packet e evidência

Cada issue/PR registra referência de requisito (FO/BO/INF e seção/critério), componentes/contratos, CS/UC/SVC aplicáveis, ENT/autoridade, ADR, WP, testes novos e regressão, mudanças de segurança/dados e evidências. Não inventar requisitos ao criar issue; detalhar acceptance criteria verificáveis e versão da fonte. Exemplo ilustrativo sem implementação:
```yaml
requirement: FO-11
source: docs/01-product/MVP_SCOPE.md#fo-11--contratação-mvp
decision: ADR-DATA-001
work_package: WP-04-04
components: [BLK-025, BLK-027, CARD-005]
services: [CS-06, CS-07, CS-09]
entities: [ENT-BIL-001, ENT-BIL-005, ENT-COM-002]
test_families: [QA-R06, ST-007]
acceptance: "retorno do navegador não ativa assinatura; evento autenticado validado é necessário"
implementation_status: NOT_IMPLEMENTED
test_status: NOT_IMPLEMENTED
issue: null
pull_request: null
commit: null
ci_run: null
test_paths: []
release_digest: null
```
Âncora ilustrativa: verificar links reais na automação antes de exigir. Evidência aponta para run do commit testado, não apenas print ou log sem origem. Status independentes: escopo MVP/FOUNDATION/PENDING/POST-MVP/FUTURE; tarefa GOV-001; implementação NOT_IMPLEMENTED/IN_PROGRESS/IMPLEMENTED/MERGED; teste NOT_IMPLEMENTED/NOT_TESTED/PASS/FAIL/BLOCKED/NOT_APPLICABLE; homologação NOT_TESTED/PASS/PASS_WITH_FALLBACK/FAIL/BLOCKED; release conforme manifesto. PASS exige execução real e resultado; NOT_APPLICABLE justificado. Não misturar teste mock/sandbox/produção; identificar ambiente, versões de ambos bancos, build e fixture. Nunca PII/secrets/asset real em artifacts públicos. Matriz não é fonte de porcentagem de desenvolvimento.

## 9. Controle de impacto, drift e GitHub Actions

Fluxo Guardian:
1. Ler diff e base SHA; localizar IDs/paths, contratos, schema/migrations e consumidores diretos/transitivos. Comparar com fontes e ADR vigente.
2. Identificar requisitos e WPs afetados; listar testes existentes, novos casos, negativos e compatibilidade. Se contrato/decisão muda, registrar proposta e obter aprovação antes de integrar mudança.
3. Executar testes locais e CI; PR contém evidência e links. Check agregado deve falhar se required job falhar/cancelar/for indevidamente skipped. Review independente, gate e integração autorizada.
4. Atualizar relações/status/evidência com commit/run real, não declarar produção por merge. Preservar histórico Git.
5. Após release, vincular digests e homologação; se regressão, abrir correção e teste de reprodução. Não enfraquecer assertiva para obter verde.

Exemplos de impacto: CARD-001 -> FO-02/03/05/08/09 e consumidores de BLK-004/007/017/020; mudança ENT-CAT-005/Ref -> BO-03/04/05, FO-05/06/09, mídia, rights, progresso, projeção/restore; CS-09 -> FO-11/12, BO-06/07, entitlement/playback e reconciliação; mudança workflow -> INF-09 e todos gates. Considerar dependências transitivas e risco, não só correspondência literal. Usar suíte crítica transversal sempre; não permitir path filters suprimirem segurança ou financeiro.

EP-00 proposta: check de documentação/traceability valida IDs duplicados ou órfãos, caminhos/links versionados, referência a fonte e status; schema de work packet e template PR. Começar com manifest/validador pequeno e fixtures de teste, não construir orquestrador ou banco de grafo de agentes. Automatizar quando houver inventário legível por máquina e scripts reais; Markdown atual é baseline humana, não parser obrigatório. Falha de referência essencial bloqueia tarefa afetada; warnings não críticos tratados com owner/prazo. Código, paths e IDs de casos reais só entram após implementação verificada. QA-001 controla CI; não instalar check fictício nesta fase. Mapear cada teste automatizado a requisito ou invariante, e verificar dependentes. Nenhuma garantia de ausência de regressão.

## 10. Auditoria de cobertura e pendências

Inventário de alto nível mapeado: 13 FO, 11 BO (7 MVP BO-02..08, 4 evoluções), 21 CS (18 essenciais/mínimos e 3 evoluções, import simples exceção), 9 INF. Inclui decisões e famílias de testes, não requisitos atômicos completos ou coverage code. 60 WPs previstos em PLN-001, todos têm entregável/dependência no plano; esta matriz referencia grupos relevantes, gates e execução, sem pretender vincular cada linha de código ou cada WP a uma única capacidade. WPs de foundation, release e coordenação atravessam INF-01/09; EP-06/07 valida todos aplicáveis. Requisito sem UI/DB específico pode ser legítimo. Pendências: detalhar critérios e contratos por tarefa, associação de novos nós Organization e relações conforme ARQ-11 (sem inventar ENT), PCE final/FO-07, políticas comerciais/recuperação, edição/backup do grafo, compatibilidade e capacidade. Rastreabilidade de requisitos individuais e testes deve crescer com cada PR, sem alegar cobertura de testes enquanto app não existe. Próximo documento DELIVERY_ROADMAP, índice/registro de decisões e backlog refinado. Nenhuma issue, código, workflow, teste, proteção de branch ou execução criada nesta etapa.
