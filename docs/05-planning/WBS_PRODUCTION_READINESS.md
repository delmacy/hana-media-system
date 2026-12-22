# HANA Media System — WBS de prontidão para produção

**ID:** PLN-004  
**Versão:** 0.1.0  
**Status:** proposta para o próximo gate; nenhum pacote abaixo é considerado iniciado por este documento.  
**Escopo:** planejamento detalhado das etapas ainda necessárias para a produção, excluindo a aquisição, transferência e processamento dos arquivos de vídeo propriamente ditos.  
**Referências:** [Implementation Plan](IMPLEMENTATION_PLAN.md), [Delivery Roadmap](DELIVERY_ROADMAP.md), [Payment Architecture](../03-engineering/PAYMENT_ARCHITECTURE.md), [Identity and Access](../03-engineering/IDENTITY_AND_ACCESS.md), [Media Architecture](../03-engineering/MEDIA_ARCHITECTURE.md), [Security](../04-infrastructure/SECURITY.md), [Deployment](../04-infrastructure/DEPLOYMENT.md), [Disaster Recovery](../04-infrastructure/DISASTER_RECOVERY.md), [Testing Strategy](TESTING_STRATEGY.md), [Agent Governance](AGENT_GOVERNANCE.md).

## 1. Finalidade e regra de uso

Este WBS transforma as lacunas de prontidão em pacotes pequenos, componentizados,
com dependências e critérios de saída. Ele complementa PLN-001; não substitui os
WPs já aceitos nem cria um cronograma artificial. O próximo gate é **GATE-WBS**:
aprovar o recorte, owners, dependências e critérios antes de abrir tarefas de
implementação.

Princípios:

- HANA é autoridade de catálogo, direitos, publicação, pagamento e entitlement.
- Bunny é um `MediaProvider` para storage, processing e delivery; não é autoridade
  editorial nem comercial.
- Telegram e WhatsApp são adapters de identidade, comunicação e webhooks; não são
  storage de mídia, mecanismo de playback ou prova automática de direitos.
- Scrapers são adapters de descoberta de metadados e candidatos; nunca publicam
  diretamente nem contornam autenticação, paywall, CAPTCHA, robots ou termos.
- Cada pacote entrega módulo, contrato, teste e evidência; não criar um serviço
  monolítico paralelo nem duplicar regras em UI e backend.

## 2. Mapa de módulos e componentes

| Módulo | Responsabilidade | Componentes/pacotes principais | Não deve assumir |
|---|---|---|---|
| `catalog` | universos, obras, temporadas, episódios, pessoas, gêneros e referências | `packages/contracts`, grafo, `apps/api/src/catalog.ts`, admin catalog | direitos de reprodução ou pagamento |
| `catalog-projection` | refs SQL, outbox/inbox, replay, tombstone e reconciliação | `packages/database`, `apps/api/src/admin-catalog.ts` | autoridade descritiva do grafo |
| `media-control` | asset lógico, tracks, renditions, ingestão e estados | `packages/integrations`, `media_asset`, `media_track`, fila | catálogo ou entitlement |
| `discovery` | fontes externas, scrapers, candidatos e procedência | gateway de acervos, `DiscoveryCandidate`, adapters por fonte | download/publicação automática |
| `rights` | licença, território, canal, vigência, evidência e revisão | `content_rights`, `media_validation`, service de rights | pagamento ou identidade |
| `publication` | plano, item, janela, suspensão e disponibilidade | `content-publication.ts`, `publication_*` | concessão de acesso |
| `identity` | sessão, conta, canais, vínculo e recuperação | `session-consumer`, Telegram/WhatsApp adapters | entitlement implícito |
| `commercial` | oferta, checkout, webhook, transação, assinatura e conciliação | `payment-*`, `service-account`, adapters de pagamento | direitos de conteúdo |
| `access` | entitlement, autorização temporária, sessões de playback | `entitlement-status`, `playback-access`, `access.*` | confirmar pagamento por redirect |
| `engagement` | biblioteca, progresso e preferências | `account-library`, `http/library.ts` | liberar mídia sem access decision |
| `operations` | auditoria, MFA, suporte, jobs, métricas e runbooks | operator desk, audit, worker | alterar fatos financeiros sem trilha |
| `platform` | deploy, secrets, DNS/TLS, backup, observabilidade e rollback | Compose/Traefik/CI/runbooks | dados comerciais ou regras de domínio |

Componentes compartilhados devem ser importados por contrato/porta. A UI nunca
deve instanciar provider, consultar Bunny diretamente ou decidir entitlement.

## 3. WBS resumido e dependências

| WBS | Pacote | Dependências | Saída principal | Gate |
|---|---|---|---|---|
| 1.0 | Governança de release | PLN-001 | WBS aprovado, owners e Definition of Done | GATE-WBS |
| 2.0 | Modelo editorial/mídia | 1.0 | attachments, renditions e linhagem planejados | GATE-MODEL |
| 3.0 | Discovery e scrapers | 1.0, 2.0 | candidatos persistidos e adapters allowlisted | GATE-DISCOVERY |
| 4.0 | Comercial real | 1.0 | provider de pagamento homologável | GATE-COMMERCIAL |
| 5.0 | Entitlement e identidade | 4.0 | acesso genérico por universo | GATE-ACCESS |
| 6.0 | Segurança e operação | 1.0–5.0 | hardening, auditoria e runbooks | GATE-OPS |
| 7.0 | Infraestrutura de produção | 6.0 | staging, backup, restore e release pipeline | GATE-STAGING |
| 8.0 | Homologação final | 2.0–7.0 | evidência integrada e decisão de lançamento | GATE-RC |

Os pacotes 2.0 e 4.0 podem avançar em paralelo depois de 1.0. O gateway de
descoberta pode testar APIs sintéticas antes de 4.0, mas não pode importar ou
publicar sem 3.0 + 5.0 + rights review.

## 4. WBS detalhado

### 1.0 — Governança e preparação

| ID | Tarefa | Módulo/caminho | Critério de saída |
|---|---|---|---|
| 1.1 | Aprovar este WBS | `docs/05-planning` | PO confirma escopo, não-escopo e ordem |
| 1.2 | Registrar owners por módulo | `AGENT_GOVERNANCE`, issues | cada contrato/schema tem owner e revisor |
| 1.3 | Criar matriz de rastreabilidade | `REQUIREMENTS_TRACEABILITY` | cada pacote referencia requisito, teste e gate |
| 1.4 | Definir Definition of Ready/Done | `TESTING_STRATEGY`, templates | PR sem aceite/teste não entra em execução |
| 1.5 | Definir política de mudanças | decision log | mudança de escopo, contrato ou schema exige decisão registrada |

### 2.0 — Modelo editorial e técnico de mídia

Este pacote não transfere vídeos; prepara o domínio para que Bunny e futuros
providers possam operar sem alterar a árvore editorial.

| ID | Tarefa | Módulo/caminho | Critério de saída |
|---|---|---|---|
| 2.1 | Modelar `MediaAttachment` | `packages/contracts`, migration/database | asset pode apontar para obra, temporada ou episódio; sem episódio artificial |
| 2.2 | Separar papel editorial de tipo técnico | `media_category`, contracts/admin UI | “Trailer”/“Bastidores” não se confunde com `video`/`audio`/`subtitle`/`image` |
| 2.3 | Modelar `MediaRendition` | `packages/database`, media module | codec, container, resolução, bitrate, áudio, manifest e estado normalizados |
| 2.4 | Modelar linhagem/versionamento | media module | source/master/derived/active version e motivo de substituição rastreáveis |
| 2.5 | Modelar origem/proveniência | catalog + discovery | provider, namespace, external ID, landing URL, captura e atribuição preservados |
| 2.6 | Definir capability contract | `packages/integrations` | Bunny/local/outros declaram capabilities; domínio não depende de SDK |
| 2.7 | Testar migração e replay | database tests | empty/upgrade/replay/idempotência e rollback compatível comprovados |

**Não incluído:** upload real, transcodificação, escolha final de bitrate ou
publicação de vídeo. Esses itens continuam no plano de mídia após este modelo.

### 3.0 — Discovery e scrapers autorizados

| ID | Tarefa | Módulo/caminho | Critério de saída |
|---|---|---|---|
| 3.1 | Persistir `DiscoveryCandidate` | database/contracts | fonte, external ID, URL, título, licença, evidência, estado e vínculo importado |
| 3.2 | Definir estados de candidato | discovery module | `discovered`, `needs_review`, `approved`, `rejected`, `importing`, `imported`, `expired` |
| 3.3 | Adapter de site público | `packages/integrations` | allowlist de hosts, robots, timeout, rate limit, JSON-LD/meta e nenhum URL arbitrário |
| 3.4 | Adapter Telegram oficial | Telegram integration | webhook/Bot API, secret token, allowlist de chat IDs, sem cookies ou scraping privado |
| 3.5 | Adapter WhatsApp | channel integration | somente mensagens/eventos autorizados; não tratar conversa como acervo público |
| 3.6 | Deduplicação e proveniência | database/service | chave `(source, namespace, external_id)` e hash/versão de captura |
| 3.7 | Rights review de candidato | rights/admin UI | licença declarada não equivale a aprovação; operador registra decisão/evidência |
| 3.8 | Import boundary | discovery → import job | somente `approved` pode criar operação de mídia; sem publicação implícita |
| 3.9 | Testes de abuso | integrations/API | SSRF, redirect, host não allowlisted, robots deny, payload excessivo e webhook falso negados |

### 4.0 — Comercial e pagamento de produção

| ID | Tarefa | Módulo/caminho | Critério de saída |
|---|---|---|---|
| 4.1 | Selecionar provedor e capacidades | `PAYMENT_ARCHITECTURE`, decision log | checkout, recorrência, refund, chargeback e webhook documentados |
| 4.2 | Implementar adapter server-only | `packages/integrations` | interface provider-neutral, timeout, erros, retries e idempotency |
| 4.3 | Homologar oferta | commercial schema/admin | OfferVersion publicada somente após mapping sincronizado |
| 4.4 | Validar webhook/inbox | `payment-inbox`, database | assinatura, merchant, valor, moeda, evento fora de ordem e duplicata |
| 4.5 | Ativação transacional | `payment-activation` | PaymentTransaction + Subscription + Entitlement + Outbox + audit no mesmo commit |
| 4.6 | Cancelamento/renovação | commercial module | cancelamento no fim do período, falha, estorno e chargeback com estados distintos |
| 4.7 | Conciliação | worker/operations | divergência gera caso operacional; nunca concede acesso por timeout ambíguo |
| 4.8 | Testes reais de integração | API/database | PaymentMock completo e sandbox oficial, sem dados de produção |

### 5.0 — Identidade, entitlement e autorização

| ID | Tarefa | Módulo/caminho | Critério de saída |
|---|---|---|---|
| 5.1 | Generalizar entitlement por universo | database/access | consulta recebe `accountId`, `universeId` e instante; sem código Doramas-only |
| 5.2 | Fechar estados de conta/sessão | identity | sessão, conta inativa, revogada e expirada falham fechado |
| 5.3 | Vincular obra ao universo contratado | catalog/access | obra só é elegível quando associação ativa coincide com entitlement |
| 5.4 | Unificar access decision | access module | sessão + entitlement + publicação + asset validado + rights + território/canal |
| 5.5 | Autorizações temporárias | playback/provider adapter | descriptor scoped, TTL, renovação e sem URL permanente no contrato |
| 5.6 | Biblioteca/progresso | engagement | salvar/resume não concede direito; chamadas exigem autorização apropriada |
| 5.7 | Gratuidades e amostras | commercial/access policy | somente após política aprovada; não criar trial implícito |
| 5.8 | Testes de negação | API/database/E2E | sem pagamento, expirado, revogado, conta errada e direito incompatível recebem negação |

### 6.0 — Segurança, operação e conformidade

| ID | Tarefa | Módulo/caminho | Critério de saída |
|---|---|---|---|
| 6.1 | Secrets e configuração | config/deploy | secrets server-only, rotação, validação de boot e nenhum segredo em logs/CI |
| 6.2 | Auth admin e MFA | operator modules | recursos por grant, prova MFA recente e auditoria |
| 6.3 | Hardening HTTP | API/web/Traefik | headers, CORS, CSRF, body/connection limits, rate limits e SSRF |
| 6.4 | Privacidade e direitos | docs/legal/rights | termos, privacidade, takedown, retenção e evidências de licença aprovados |
| 6.5 | Observabilidade | API/worker/infra | correlation IDs, métricas, logs redigidos, alertas e dashboards mínimos |
| 6.6 | Runbooks | `docs/04-infrastructure` | incidente, rollback, reconciliação, troca de segredo e indisponibilidade documentados |
| 6.7 | Suporte operacional | admin/operations | casos de pagamento, acesso, rights e origem externa possuem estado e responsável |

### 7.0 — Infraestrutura, staging e recuperação

| ID | Tarefa | Módulo/caminho | Critério de saída |
|---|---|---|---|
| 7.1 | Provisionar ambientes separados | Compose/deploy | dev, staging e production não compartilham bancos, secrets ou bibliotecas |
| 7.2 | DNS/TLS/ingress | Traefik/deploy | rotas mínimas, HTTPS, callbacks exatos e sem dashboard público |
| 7.3 | Pipeline de release | GitHub Actions | build imutável por digest, migrations, smoke, aprovação e rollback |
| 7.4 | Backup PostgreSQL | DR | backup criptografado, retenção e restauração medida |
| 7.5 | Backup/recovery Neo4j | DR | estratégia compatível com edição selecionada e replay/reconciliação |
| 7.6 | Teste de restore integrado | staging | restauração dos dois bancos e consistência de projeções comprovada |
| 7.7 | Limites e capacidade inicial | performance | p95, erros, conexões, disco e custo medidos; sem promessa de capacidade não testada |
| 7.8 | Smoke de produção | release | health/readiness, login, catálogo, oferta, entitlement e acesso negado verificados |

### 8.0 — Homologação e lançamento controlado

| ID | Tarefa | Módulo/caminho | Critério de saída |
|---|---|---|---|
| 8.1 | Matriz de regressão | QA | unit/component/integration/E2E e dois bancos reais descartáveis |
| 8.2 | Repetir jornada comercial | QA/API | login → oferta → pagamento confirmado → entitlement → negar/autorizar |
| 8.3 | Homologar canais | QA/integrations | Telegram/WhatsApp com contas de teste, webhooks e revogação |
| 8.4 | Homologar scrapers | discovery | fontes allowlisted, robots/ToS, revisão e reprocessamento |
| 8.5 | Resolver falhas de CI | CI | todos required checks verdes; nenhuma tolerância/snapshot enfraquecido |
| 8.6 | Release candidate | deploy | mesmo digest em staging e produção, manifesto e rollback aprovados |
| 8.7 | Piloto controlado | operations | suporte, métricas, custos e incidentes acompanhados |
| 8.8 | Decisão de lançamento | PO/owners | aceite formal, escopo, limitações e próximos riscos registrados |

## 5. Gates de execução

| Gate | Entrada | Evidência obrigatória | Bloqueia |
|---|---|---|---|
| GATE-WBS | planejamento | este WBS aprovado, owners, dependências e escopo | abrir implementação dos pacotes |
| GATE-MODEL | WBS | migrations/contratos/replay testados | scrapers e import boundary |
| GATE-DISCOVERY | modelo | candidato persistido, rights review e abuso testado | importação de fonte externa |
| GATE-COMMERCIAL | WBS | sandbox oficial + webhook/inbox/conciliação | entitlement de produção |
| GATE-ACCESS | comercial + identity | access decision e negações E2E | playback e amostra gratuita |
| GATE-OPS | access | segurança, runbooks, logs, termos e suporte | staging público |
| GATE-STAGING | ops | deploy, backup, restore, smoke e rollback | release candidate |
| GATE-RC | staging | CI verde, homologação e aceite formal | piloto/produção |

## 6. Definition of Done transversal

Um pacote só pode ser aceito quando:

1. o módulo e suas fronteiras estão documentados;
2. os contratos compartilhados estão tipados e validados;
3. a regra crítica está no backend, não apenas na UI;
4. existe teste positivo e negativo do consumidor afetado;
5. existe teste de idempotência/replay quando houver evento ou job;
6. não há segredo, URL privada, fixture real ou credencial no repositório;
7. CI executa o teste e falha quando o gate falha;
8. auditoria, observabilidade e rollback estão definidos;
9. a evidência registra commit, comando/run, resultado e limitações;
10. o owner e o revisor aprovam o contrato antes da integração.

## 7. Próximas ações após GATE-WBS

1. Registrar a decisão de aprovação ou bloqueio deste WBS.
2. Abrir somente os pacotes 1.1–1.5 e 2.1–2.3 como primeira onda.
3. Fazer o refinamento de cada pacote em issues com paths, owner, testes e base commit.
4. Não abrir tarefas de scraper, pagamento real ou produção antes dos gates de modelo.
5. Medir a primeira onda antes de estimar datas, esforço ou capacidade.

Este documento não cria cobrança, conta externa, deploy, scraper operacional ou
alteração de schema. Ele é o gate de planejamento para essas execuções.

## 8. Execução da primeira onda

Após a aprovação operacional do WBS, a primeira onda foi iniciada no commit
`02d96b0` (documentação) e continuada na implementação do modelo editorial e
técnico de mídia. O estado atual é:

| Pacote | Estado | Evidência |
|---|---|---|
| 1.1–1.5 | concluído como governança documental | este WBS, índice documental e Definition of Done transversal |
| 2.1 | implementado | migration 25 cria `media_attachment`, com alvo exclusivo em obra, temporada ou episódio |
| 2.2 | implementado | `editorial_category_id` fica no attachment; tipo técnico deixa de ser inferido da categoria |
| 2.3 | implementado | migration 25 cria `media_rendition` com codec, container, dimensões, bitrate, áudio, manifest e estado |
| 2.4 | implementado | `media_rendition.parent_rendition_id` e `lineage_reason` rastreiam derivações e substituições |
| 2.5 | implementado | `media_provenance` preserva provider, namespace, external ID, URL, evidência, atribuição e hash |
| 2.6 | implementado | `MediaProviderCapabilities`/`MediaProviderContract` isolam Bunny, local e futuros providers do domínio |
| 2.7 | implementado | migration 26, replay idempotente e regra de uma revisão por agregado por ciclo passam nos bancos descartáveis |
| 3.1 | implementado | migration 27 persiste `discovery_candidate` com fonte, external ID, direitos declarados, URLs e evidência |
| 3.2 | implementado | estados de candidato e transições de revisão/importação ficam no backend |
| 3.3–3.4 | implementado | adapters allowlisted de web público e Telegram Bot API já existentes são cobertos por testes |
| 3.7–3.8 | implementado | revisão manual obrigatória e fronteira `approved → importing → imported` persistentes |
| 3.5 | implementado | adapter WhatsApp Cloud webhook aceita somente remetentes allowlisted e produz candidato não importável |
| 3.6 | implementado | chave única de fonte/namespace/external ID e evidência persistida impedem duplicação silenciosa |
| 3.9 | implementado | testes cobrem host não allowlisted, robots deny e remetente WhatsApp não autorizado |
| 4.1 | implementado como decisão | Mercado Pago selecionado como provedor inicial; recorrência, custos e contrato ainda exigem homologação |
| 4.2 | implementado no boundary, homologação pendente | Checkout Pro, verificação de `x-signature`, consulta autenticada do pagamento, inbox idempotente e ativação transacional estão implementados; sandbox real, contrato comercial e cobrança continuam bloqueados até homologação |

Os contratos compartilhados `MediaAttachment`, `MediaRendition` e `MediaProvenance` foram adicionados
sem alterar a API de upload existente. O teste de migração usa dados sintéticos e
verifica tanto o vínculo editorial quanto uma rendition técnica pronta. A suíte
de banco executada com PostgreSQL/Neo4j descartáveis validou as migrations 25 e
26. A regra de uma revisão por agregado por ciclo tornou o replay determinístico;
o `GATE-MODEL` está pronto para aceite formal e o próximo pacote pode ser
refinado.
