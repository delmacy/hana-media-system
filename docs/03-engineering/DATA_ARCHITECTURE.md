# HANA Media System — Data Architecture

**ID:** ARQ-04
**Versão:** 0.2.1
**Data:** 2026-12-11
**Status:** baseline de engenharia para implementação incremental; modelo lógico proposto, DDL e regras pendentes a detalhar.
**Referências:** [MVP Scope](../01-product/MVP_SCOPE.md), [Business Model](../01-product/BUSINESS_MODEL.md), [System Architecture](SYSTEM_ARCHITECTURE.md), [Backend Architecture](BACKEND_ARCHITECTURE.md), [Frontend Architecture](FRONTEND_ARCHITECTURE.md), [Deployment](../04-infrastructure/DEPLOYMENT.md), [Screen Specifications](../02-design/SCREEN_SPECIFICATIONS.md).

> **Revisão arquitetural ADR-DATA-001 (2026-12-11):** Este documento passa a descrever a parte relacional da persistência poliglota, complementada por ARQ-11. Grafo é autoridade de Work, Season, Episode, Person, créditos, organizações, relações, metadados e referências descritivas; PostgreSQL conserva Universe e WorkUniverse comerciais, direitos, mídia, publicação, identidade, financeiro, progresso e referências locais WorkRef/SeasonRef/EpisodeRef. Os IDs ENT-CAT conceituais são preservados; campos, constraints, índices e relações descritivos das seções 5/12 são requisitos lógicos a implementar no grafo, não uma obrigação de tabelas duplicadas. FKs de operações apontam a refs locais; não existem FKs ou transação ACID global entre bancos. Espelhamento seletivo com outbox da origem, inbox, versões, tombstones e reconciliação, sem dual-write ingênuo. Busca descritiva consulta grafo, disponibilidade/autorização SQL. Migrations, seeds, backup/restore e testes dos dois bancos obrigatórios nas fatias correspondentes. ARQ-11 prevalece sobre passagens que supunham banco único. [ARQ-11 — Knowledge Graph Architecture](KNOWLEDGE_GRAPH_ARCHITECTURE.md).

## 1. Objetivo e invariantes

Persistência poliglota: PostgreSQL relacional como fonte canônica dos dados transacionais do HANA; grafo como fonte canônica dos dados descritivos e relacionamentos do catálogo (ARQ-11). Uma instância de cada SGBD inicialmente na VPS Hostinger, bancos isolados por ambiente; schemas organizam a parte SQL. Bunny Stream armazena e distribui vídeo; PostgreSQL registra referências, direitos, disponibilidade, estados e histórico. Não armazenar acervo audiovisual em BYTEA, nem retransmitir vídeo pelo banco/API. Filesystem local em DEV é adaptador de mídia, não persistência de negócio.

MVP limitado aos três núcleos e universo Doramas, Single Pass inicialmente contratável. Estruturas básicas permitem expansão sem obrigar implementação de leitores, multiuniverso completo, BI, busca federada, tradução automática ou inteligência de aquisição. Dados e operações de clientes centralizados por conta; não é produto multi-tenant B2B no MVP. Não introduzir DB por assinante, terceiro SGBD, Elasticsearch, Redis ou data warehouse por antecipação. Separar entidade, estado, evento e projeção. Uma fonte de verdade por atributo. Normalizar até forma apropriada (3FN como referência), desnormalizar somente mediante necessidade e estratégia de atualização.

## 2. Schemas, propriedade e identificadores

| ID | Schema | Proprietário lógico | Responsabilidade |
|---|---|---|---|
| SCH-01 | identity | CS-01/02 | Contas, identidades, desafios, sessões, dispositivos |
| SCH-02 | catalog | CS-03/04 | Universos comerciais, direitos e referências relacionais de obra/temporada/episódio; dados descritivos canônicos no grafo |
| SCH-03 | media | CS-05 | Assets, referências externas, lotes e itens |
| SCH-04 | editorial | CS-13 | Prateleiras, palco, decisões e agenda de publicação |
| SCH-05 | commercial | CS-06 | Passes, ofertas versionadas e elegibilidade |
| SCH-06 | billing | CS-07/09 | Checkout, contratos, pagamentos e conciliação |
| SCH-07 | access | CS-02/08/10 | Papéis, concessões, sessões de reprodução |
| SCH-08 | engagement | CS-11/12/14 | Biblioteca, progresso, pesquisa submetida |
| SCH-09 | integration | CS-15/16 | Inbox, outbox, mensagens, jobs e referências externas operacionais |
| SCH-10 | operations | CS-17/18 | Auditoria e telemetria mínima |

Schemas organizam, não equivalem a microserviços nem fronteira de segurança por si. FKs entre schemas e transações coordenadas permitidas. Escritas por módulo proprietário via caso de uso; consultas compostas autorizadas podem usar joins/projeções. Privilégios explícitos por papel de banco; aplicação não usa superuser; migrações com credencial separada. Ver BACKEND_ARCHITECTURE.

Convenção documental proposta SCH-nn, ENT-<domínio>-nnn, REL-<domínio>-nnn, IDX-<domínio>-nnn, CST-<domínio>-nnn, MIG-nnnn, SEED-nnn. IDs estáveis não são UUIDs de linhas, nomes SQL ou prioridades. Inventário lógico abaixo é baseline, não número obrigatório de tabelas. Entidades de associação ou históricos podem ter chaves compostas. Novos índices/restrições recebem IDs quando detalhados no DDL e registro; não inventar evidência de existência.

## 3. Convenções físicas propostas

- SQL snake_case em nomes de schemas/tabelas/colunas; nomes de entidades TypeScript PascalCase. Chaves primárias UUID para agregados e entidades referenciadas externamente; geração consistente (estratégia v4/v7 a validar). IDs externos como texto com namespace/provider/conta ou biblioteca de origem. Não usar telefone, slug ou ID de fornecedor como PK de negócio.
- timestamps timestamptz para instantes (UTC), date para datas civis; timezone de agenda explícito (America/Sao_Paulo quando pertinente à operação), armazenar instante efetivo sem ambiguidade. created_at, updated_at quando aplicável; published_at, valid_from/to, occurred_at e received_at distintos. Intervalos de vigência [início, fim), fim nulo apenas quando política permitir.
- Dinheiro em bigint de unidade mínima ou numeric exato conforme moeda, sem float. Currency explícita ISO, inicialmente BRL. Serialização de bigint/numeric no contrato sem perda de precisão, não converter para Number sem validação de faixa.
- Progresso e duração inteiros em milissegundos (contrato a confirmar); >=0, posição limitada pela duração conhecida; diferenciar desconhecido de zero. Ordem de episódios/temporadas explícita, não inferida do nome do arquivo.
- FKs e restrições NOT NULL/UNIQUE/CHECK aplicáveis. NULL significa ausência/desconhecido, não estado arbitrário. Enums ou texto com check/tabela de referência conforme mutabilidade; evitar enum para categoria editorial dinâmica. Defaults conservadores (rascunho/pendente/sem direito).
- JSONB para payloads externos minimizados, metadados extensíveis não centrais e snapshots versionados; não esconder entidades relacionais, valores financeiros, direitos ou FKs em JSON. Payload com versão e limites. Não guardar segredos ou payloads pessoais indefinidamente.
- Exclusão física, arquivamento, anonimização e soft delete por finalidade. Não soft-delete tudo automaticamente. Histórico financeiro e auditoria preservados pelo prazo necessário; não apagar cascata de registros financeiros ao remover usuário. Cascata restrita a dependências efêmeras realmente pertencentes ao agregado. Referências históricas preservadas por snapshot/ID quando necessário.
- Slugs humanos únicos no escopo definido, mutáveis com redirects quando necessário; UUID imutável. Concurrency por constraints, row locking ou versão otimista conforme caso. ORM Drizzle proposto para SQL; driver e Cypher para o grafo conforme ARQ-11; SQL explícito para operações complexas. Escolha de versão e migrations no EP-00, não há DDL executado.

## 4. Identidade e autorização

| ID | Entidade (tabela indicativa) | Campos/relações essenciais | Regra |
|---|---|---|---|
| ENT-IDN-001 | Account (identity.accounts) | id, status, created_at | Conta central, UUID |
| ENT-IDN-002 | ExternalIdentity | account_id, provider, provider_namespace, subject, verified_at, status | Identidade externa verificada, unicidade ativa por namespace/subject |
| ENT-IDN-003 | AuthChallenge | purpose, target_ref, secret_digest, expires_at, attempts, consumed_at | uso único, expiração e rate limit |
| ENT-IDN-004 | Device | account_id, device_id interno, label, platform, last_seen_at | não usar fingerprint invasivo como prova |
| ENT-IDN-005 | Session | account_id, device_id opcional, token_digest, expiry, revoked_at | revogação e rotatividade conforme política |
| ENT-ACC-001 | Role | code, description | papéis administrativos mínimos |
| ENT-ACC-002 | AccountRole | account_id, role_id, scope se aplicável | grants auditados, unique no escopo |
| ENT-ACC-003 | Permission / RolePermission | action, resource, role | granularidade proporcional; pode iniciar com política em código |

ExternalIdentity inclui telefone normalizado E.164 quando aplicável, Telegram user ID e WhatsApp identidade verificada conforme fluxo real. Não equiparar automaticamente número, chat ID e conta. Histórico de desvinculação e verificação conforme privacidade; não fundir contas por números reciclados. Chaves/tokens de sessão e OTP não armazenados em claro; OTP de baixa entropia exige proteção contra ataque offline (ex.: HMAC com segredo servidor), limites e expiração. Segredos externos em configuração segura, não tabelas de domínio. Dados de recuperação, MFA e dispositivos detalhados em IDENTITY_AND_ACCESS. Limites de dispositivos/stream simultâneo, recuperação e prazo de sessão pendentes; não cristalizar política no schema.

Em PostgreSQL, quando uma Session referencia um Device, a relação composta account_id/device_id deve garantir que ambos pertençam à mesma Account; uma sessão não pode referenciar device de outra conta.

## 5. Catálogo, metadados e direitos — modelo lógico poliglota

A tabela abaixo é um inventário de entidades de domínio, não um DDL relacional. A coluna Autoridade distingue persistência descritiva no grafo de controles operacionais SQL. WorkRef, SeasonRef e EpisodeRef são projeções SQL de identidade/revisão/tombstone com FKs locais; não duplicam a autoridade descritiva. Estado de publicação da ficha, aprovação e vigência de direitos são SQL, ainda que apresentados no WorkView. Duração editorial pertence ao catálogo, duração técnica pertence a MediaAsset SQL.

| ID | Entidade | Campos essenciais e relações | Autoridade |
|---|---|---|---|
| ENT-CAT-001 | Universe | id, code, name, theme_key, visibility/status | PostgreSQL |
| ENT-CAT-002 | Work | id, slug, canonical_title, original_title, work_type, production_status, year, primary_language, format, editorial_state | Grafo (estado editorial no SQL) |
| ENT-CAT-003 | WorkUniverse | work_id, universe_id, association_status, effective dates se necessário | PostgreSQL |
| ENT-CAT-004 | Season | id, work_id, number/order, title | Grafo |
| ENT-CAT-005 | Episode | id, season_id, number/order, title, duration_ms opcional | Grafo |
| ENT-CAT-006 | WorkMetadata | work_id, locale, revision, synopsis, editorial_comment, source_ref, status | Grafo |
| ENT-CAT-007 | WorkAlias | work_id, locale, title, type/source | Grafo |
| ENT-CAT-008 | Country / WorkCountry | code, name; associação N:M | Grafo |
| ENT-CAT-009 | Genre / WorkGenre | code, label; associação N:M | Grafo |
| ENT-CAT-010 | Person | id, name, external refs, artwork autorizado | Grafo |
| ENT-CAT-011 | WorkCredit | work_id, person_id, role, character, order | Grafo |
| ENT-CAT-012 | ExternalWorkReference | work_id, source, namespace, external_id, retrieved_at, attribution/license | Grafo |
| ENT-CAT-013 | ContentRights | work_id, episode_id opcional, scope, valid_from/to, status, license_ref, restrictions | PostgreSQL |
| ENT-CAT-014 | Artwork | work_id/episode_id/person_id via relações tipadas, provider/object ref, aspect/focal point, rights/source | Grafo (direitos no SQL) |
| ENT-CAT-015 | RelatedWork | work_id, related_work_id, relation_type, source | Grafo |
| ENT-CAT-016 | OfficialLink | work_id, link_type (OST etc.), URL, source, rights | Grafo (direitos no SQL) |

REL-CAT-001 Work N:M Universe via WorkUniverse. Não duplicar obras ao mudar formato/universo ou aparecer em prateleiras diferentes. Universo é agrupamento de produto/comercial, país, idioma, gênero, tipo e formato são dimensões independentes. Minidorama pode entrar em Doramas antes de eventual separação comercial.
REL-CAT-002 Work 1:N Season 1:N Episode. Work, Season e Episode são entidades de catálogo distintas, cada uma com UUID estável próprio; temporadas pertencem à obra, episódios à temporada. Temporada padrão para obra sem temporadas explícitas se necessário (a validar); ordem/especial/numeração não presumir inteiro estritamente positivo para todos formatos. Filme futuro não precisa forçar schema de leitor no MVP. Unicidade de identificadores/ordem no escopo da temporada conforme regra. Código de registro autoral, quando informado, é uma referência opcional separada do UUID e não substitui a identidade interna. Cada MediaAsset tem identidade própria e referência tipada à obra ou episódio; não fundir Episode com arquivo de mídia.
REL-CAT-003 Work 1:N Metadata/Alias/Credit/ExternalReference/ContentRights. Ficha editorial existe sem qualquer MediaAsset e não é apagada automaticamente quando mídia sai, se direito editorial permite.
REL-CAT-004 Work N:M Country/Genre/Person. País múltiplo no banco, filtro único na UI e Todos. Não armazenar lista de nomes separados por vírgula.
CST-CAT-001 referência externa única por (source, namespace, external_id), não deduplicar obras só por título; homônimos/aliases exigem revisão. TVmaze principal para importação administrativa; validar cobertura e licenças de metadados, imagens, atribuição e share-alike. Separar versão original/licenciada de comentário próprio. EN fonte e PT-BR localizado versionado; tradução automática POST-MVP. Metadado de obra indisponível não promete aquisição. Busca federada/cadastro automático pelo consumidor POST-MVP; não adicionar tabelas de demanda complexas agora.
CST-CAT-002 direito precisa cobrir mídia/episódio, território, canal e período aplicáveis. Usar relações explícitas para escopos/territórios e registrar evidência contratual com acesso restrito; ausência ou expiração bloqueia publicação/reprodução. Modelo exato de precedência entre direitos de obra/episódio e DRM em MEDIA_ARCHITECTURE/CONTENT_GOVERNANCE. Não assumir que todo metadado/imagem pode ser redistribuído por estar acessível publicamente.

```mermaid
erDiagram
  UNIVERSE ||--o{ WORK_UNIVERSE : contains
  WORK ||--o{ WORK_UNIVERSE : belongs
  WORK ||--o{ SEASON : organizes
  SEASON ||--o{ EPISODE : includes
  WORK ||--o{ WORK_METADATA : describes
  WORK ||--o{ CONTENT_RIGHTS : licenses
  WORK ||--o{ EXTERNAL_WORK_REFERENCE : references
  EPISODE ||--o{ MEDIA_ASSET : has
  WORK ||--o{ SHELF_ITEM : appears
```
Diagrama conceitual; não substituir DDL. CARD-001 consome WorkView, CARD-002 EpisodeView, não expor entidade SQL diretamente.

## 6. Mídia e ingestão

| ID | Entidade | Campos/relações essenciais |
|---|---|---|
| ENT-MED-001 | MediaAsset | id, episode_id (ou associação tipada para trailer), media_kind, provider, provider_namespace, external_id, status, size_bytes opcional, duration_ms, created_at, error_code |
| ENT-MED-002 | MediaTrack | asset_id, kind audio/subtitle, locale, label, provider_ref |
| ENT-MED-003 | IngestionBatch | id, created_by, source_kind, manifest_ref, status, created_at |
| ENT-MED-004 | IngestionItem | batch_id, asset_id, original_filename, expected_episode, checksum opcional, state, attempts, error |
| ENT-MED-005 | MediaProcessingEvent | asset_id, provider_event_ref, event_type, occurred_at, received_at, safe metadata |
| ENT-MED-006 | MediaValidation | asset_id, technical_status, rights_review_ref, checked_at, reviewer se necessário |

MediaAsset possui identidade HANA permanente; external_id é referência ao provedor e pode mudar por troca/reprocessamento sem alterar Work/Episode/WatchProgress. Unicidade por provider/namespace/external_id quando presente; deduplicação por chave de operação e checksum quando disponível, não exigir checksum se provedor não expõe. Não armazenar token de playback permanente, segredo Bunny ou arquivo binário no banco. Provedor local usa referência de objeto/caminho lógico dentro da raiz autorizada; Bunny usa biblioteca/video ID. Asset 0:N por episódio (versões, trailer separado, áudio/legendas conforme contrato); seleção de versão ativa explícita e restrita a mídia validada. Não criar linha por segmento HLS nem por frame. Guardar manifest/track/qualidade apenas quando necessário ao produto ou operação, não duplicar todo estado do CDN.

Estados independentes: transfer, processing, technical validation, rights, editorial publication. Baseline de asset registered/upload_pending/uploading/uploaded/processing/ready/failed/removed; ready técnico não equivale a publicado. Lote agregado derivado dos itens ou cache reconciliável; falha de um arquivo não invalida todos. Retomar upload conforme suporte, registrar erros por item, retries com idempotência. Jobs remotos fora de transação longa; reconciliação se asset remoto criado sem persistência local. Exclusão de mídia externa requer autorização, efeito assíncrono rastreado e verificação; preservar ficha se permitido. Origem remota autorizada e proteção SSRF conforme CONTENT_INGESTION.

## 7. Editorial e publicação

| ID | Entidade | Finalidade |
|---|---|---|
| ENT-EDT-001 | Shelf | universo, título, tipo editorial/dinâmico, ordem, filtros/configuração validada, status |
| ENT-EDT-002 | ShelfItem | shelf_id, work_id, posição, janela de destaque opcional |
| ENT-EDT-003 | StagePlacement | universo, obra/recurso autorizado, ordem e vigência |
| ENT-EDT-004 | PublicationPlan | work_id, mode integral/progressive/scheduled, expected episode set/version, status, author |
| ENT-EDT-005 | PublicationItem | plan_id, episode_id, scheduled_at, state, published_at, failure reason |
| ENT-EDT-006 | PublicationEvent | alvo, ação, versão, data, ator/job, motivo |

Uma mesma obra em múltiplas shelves sem cópia de Work; unicidade de item por shelf/obra salvo requisito editorial explícito. Ordenação transacional, posição consistente e desempate estável. Shelves dinâmicas (continue assistindo, populares) usam consultas/projeções; não materializar prateleira por usuário sem necessidade. PCE e estado de scroll são UI, não persistência editorial. Stage padrão editorial e promoção PCE temporária não alteram catálogo de todos.

Separar estados de produção original, editorial da ficha, mídia, publicação do episódio, licenciamento e progresso individual. Ficha publicável sem mídia se direitos editoriais válidos. Publicação integral exige todos episódios previstos no plano validados e cobertos; progressiva valida cada episódio; agendada revalida no instante de execução. Não usar cron como única proteção: autorização consulta vigência e estado efetivo mesmo se job atrasar. Transição atômica para conjunto integral; idempotência por plano/item/versão. "Em breve" só se disponibilização confirmada. Estado de disponibilidade da obra derivado das publicações/rights atuais (sem mídia, parcial, disponível), cache opcional reconciliável. Nenhuma nova exposição por alteração apenas de flag client-side.

## 8. Comercial, assinaturas e finanças

| ID | Entidade | Campos essenciais |
|---|---|---|
| ENT-COM-001 | PassGroup | id, code, name, quantity_rule, active |
| ENT-COM-002 | OfferVersion | pass_group_id, revision, amount_minor, currency, billing_period, eligible_count/rule, effective_from/to, state |
| ENT-COM-003 | OfferUniverseEligibility | offer_version_id, universe_id/rule, disponibilidade |
| ENT-COM-004 | ProviderOfferMapping | offer_version_id, provider, provider_offer_id, sync_state |
| ENT-BIL-001 | CheckoutIntent | account_id, offer_version_id, expected amount/currency, provider, reference, status, idempotency key |
| ENT-BIL-002 | Subscription | account_id, offer_version_id, provider reference, status, current_period_start/end, cancel_at_period_end, version |
| ENT-BIL-003 | SubscriptionUniverse | subscription_id, universe_id, valid interval, seleção auditada |
| ENT-BIL-004 | SubscriptionEvent | subscription_id, event type, effective_at, source event ref, before/after minimal |
| ENT-BIL-005 | PaymentTransaction | account/subscription/intent refs, provider, transaction ref, type, amount_minor, currency, status, occurred_at, original_transaction_id se ajuste |
| ENT-BIL-006 | PaymentFee | payment_id, type, amount_minor, currency, source |
| ENT-BIL-007 | ReconciliationRecord | provider, reference, expected/observed state, discrepancy, status, resolved_at/by |
| ENT-ACC-004 | Entitlement | account_id, universe_id, source_type/source_ref ou FK tipada, valid_from/to, status, revoked_at |
| ENT-ACC-005 | PlaybackSession | account_id, episode_id, device/session ref, authorized_at, expires_at, revoked_at, last_seen_at |

```mermaid
erDiagram
  PASS_GROUP ||--o{ OFFER_VERSION : versions
  OFFER_VERSION ||--o{ SUBSCRIPTION : contracts
  ACCOUNT ||--o{ SUBSCRIPTION : owns
  SUBSCRIPTION ||--o{ SUBSCRIPTION_UNIVERSE : selects
  UNIVERSE ||--o{ SUBSCRIPTION_UNIVERSE : selected
  SUBSCRIPTION ||--o{ PAYMENT_TRANSACTION : bills
  SUBSCRIPTION ||--o{ SUBSCRIPTION_EVENT : records
  ACCOUNT ||--o{ ENTITLEMENT : receives
  UNIVERSE ||--o{ ENTITLEMENT : covers
  ACCOUNT ||--o{ PLAYBACK_SESSION : authorizes
  EPISODE ||--o{ PLAYBACK_SESSION : consumes
```

Oferta publicada versionada e imutável em condições contratuais; mudança de preço cria revisão, sincroniza fornecedor antes de disponibilizar nova venda. Assinatura referencia a versão contratada, não lê preço atual do grupo. Novo grupo/quantidade configurável sem deploy; Full exige política de universo futuro explícita, não código com IDs fixos. Single 990 BRL minor units/mês, Duo 1790, Triple 2190, Full 2499 conforme BUSINESS_MODEL; somente Single inicialmente ativo. Critérios de ativação demais grupos, prorrata, carência, trocas e transições pendentes. Não impor unicidade de uma assinatura por conta sem regra aprovada; impedir dupla cobrança/duplicidade de intenção conforme operação e escopo.

PaymentTransaction registra eventos/efeitos financeiros distintos, não editar valor de fato confirmado arbitrariamente; refunds/chargebacks referenciam original, taxas explícitas quando conhecidas, não inferir lucro. Identidade externa única por (provider, merchant namespace, transaction ref, tipo/identificador do efeito conforme semântica do provedor). Inbox dedupe por eventId não é suficiente para deduplicar efeitos do mesmo pagamento que chegam em eventos distintos. Reconciliar amount/currency/merchant/intent, validar origem e transições, controlar ordem efetiva; nunca usar apenas timestamp de chegada. Eventos financeiros brutos minimizados e com retenção, sem PAN/CVV. Estados financeiros e assinatura separados.

Entitlement é a autoridade interna de acesso, separado do pagamento, assinatura e seleção. Pode haver concessões sobrepostas de origens legítimas; consulta considera qualquer concessão válida, e revogar uma origem não revoga as demais. Restrições impedem duplicação da mesma concessão/origem/universo no escopo definido, não proibir toda sobreposição. Origem rastreável com FK quando possível; não inventar promoções no MVP. Vigência [from,to), revogação explícita, entitlement válido não substitui direitos de conteúdo. Política de acesso gratuito e carência pendentes; default sem concessão. Transação de confirmação financeira coordena Subscription, Entitlement, PaymentTransaction, outbox e auditoria; lock ou versão por agregado, constraints como proteção contra corrida. Correção compensatória para fatos financeiros, não down migration destrutiva.

## 9. Biblioteca, progresso e dados de descoberta

| ID | Entidade | Finalidade |
|---|---|---|
| ENT-ENG-001 | LibraryItem | account_id, work_id, saved_at, status conforme política |
| ENT-ENG-002 | WatchProgress | account_id, episode_id, position_ms, duration snapshot, completion state, last_activity_at, version |
| ENT-ENG-003 | PlaybackActivity | session/episode ref, type, position, observed_at/received_at, sequence ou event id |
| ENT-ENG-004 | SearchEvent | submitted_at, normalized query, match outcome, account/pseudonymous ref quando legítimo, result_count |

LibraryItem unique (account_id, work_id) para salvo básico. WatchProgress unique (account_id, episode_id); não referenciar somente MediaAsset para não perder histórico ao substituir vídeo. Histórico da obra derivado do progresso, materializar último episódio se medição justificar. Separar última posição de maior posição atingida e conclusão se política exigir. Usuário pode retroceder/reassistir, logo MAX(position) não resolve conflitos. Proposta: eventos identificados por sessão e sequência monotônica dentro dela; servidor aceita atualização válida e resolve disputa entre sessões por política de atividade/versão, com horário do servidor e proteção a eventos antigos/offline. Regra final de conflito, limiar de conclusão e frequência de sincronização em MEDIA_ARCHITECTURE/BUSINESS_RULES; testar duas telas, seek para trás, replay, eventos duplicados e atrasados. Não gravar progresso a cada frame. Persistência de evento detalhado só pelo período/finalidade necessários; agregação quando apropriado.

Busca local por títulos/aliases e metadados permitidos no grafo, com índices textuais do SGBD escolhido; FTS + pg_trgm apenas para projeções SQL justificadas, sem chamada externa por tecla. SearchEvent apenas pesquisa submetida, normalizar e limitar texto, evitar PII inserida em busca; minimização/retention e anonimização. Métricas mínimas de view/start/duration/completion e financeiro, sem ranking de aquisição automático. WorkInterest, DemandAggregate, AcquisitionCandidate, busca externa e translation pipeline POST-MVP; não criar como requisito agora. Contagem de interesse futuro diferencia usuário único, repetição, disponibilidade, assinante/visitante e homônimos; qualidade por IA posterior, sem algoritmo fixo aprovado.

## 10. Integrações, jobs, auditoria e telemetria

| ID | Entidade | Campos essenciais |
|---|---|---|
| ENT-INT-001 | InboxEvent | provider, namespace, event_id, type, occurred_at, received_at, authenticity/result, payload minimizado/versionado, processing_state |
| ENT-INT-002 | OutboxEvent | id, aggregate_type/id, event_type, version, payload mínimo, created_at, dispatch_state, attempt |
| ENT-INT-003 | Job | type, payload_ref, dedupe_key, state, attempt, next_run_at, lease/timeout conforme biblioteca, error_code |
| ENT-INT-004 | ChannelMessage | channel, external_message_ref, correlation, direction, status, template/command ref, timestamps, conteúdo mínimo se necessário |
| ENT-OPS-001 | AuditEvent | actor/ref, action, target/ref, occurred_at, reason, correlation_id, diff mínimo seguro |
| ENT-OPS-002 | TelemetryEvent | type, occurred_at, schema_version, session/anonymous ref quando permitido, attributes limitados |

Job schema físico pode ser gerenciado por biblioteca PostgreSQL escolhida; não duplicar filas próprias. Inbox unique(provider, namespace, event_id), autenticar antes de aceitar efeito. Se fornecedor não oferece event ID confiável, contrato define fingerprint estável e dedupe de efeito. Outbox registrada na mesma transação da mutação que produz evento. Worker at least once, reprocessamento idempotente, falha definitiva, backoff e locks conforme biblioteca; não prometer exactly once. Payloads não contêm tokens, OTP ou URL assinada. Auditoria não é event sourcing integral; registrar alterações sensíveis e consultar estado atual, não reconstruir todo banco a partir de logs. Auditoria append-oriented e acesso restrito; não garantir inviolabilidade contra administrador do banco. Logs/telemetria não são fonte financeira. Retenção e limpeza sem apagar evidências necessárias, privacy by design.

## 11. Estados e integridade transversal

| Eixo | Estados conceituais | Autoridade |
|---|---|---|
| Produção | announced/ongoing/completed/unknown conforme fonte | Catalog |
| Ficha editorial | draft/review/published/archived | Catalog/Editorial |
| Mídia | registered/upload_pending/uploading/uploaded/processing/ready/failed/removed | Media |
| Publicação episódio | draft/scheduled/published/suspended | Editorial |
| Direito de distribuição | pending/valid/suspended/expired/revoked (validade temporal avaliada) | Catalog/Rights |
| Oferta | draft/sync_pending/published/retired | Commercial |
| Assinatura | pending/active/past_due/canceled/expired/suspended | Subscription |
| Pagamento | pending/confirmed/failed/refunded/disputed conforme efeitos | Payment Integration |
| Entitlement | granted/revoked; efetividade derivada de vigência | Access |
| Progresso | not_started/in_progress/completed | Engagement |

Nomes/transições são propostas, refinadas em documentos específicos. Estado "expired" pode ser derivado do relógio, não depender exclusivamente de cron. Cancelamento de renovação não é necessariamente fim imediato de acesso. Estado financeiro não implica acesso sem regra. Proteger invariantes no banco onde expressáveis e nos casos de uso transacionais para regras cross-table/time-dependent. Não usar CHECK com now() como garantia dinâmica de vigência. Distinguir ausência, erro e estado terminal; definir transições permitidas, responsável e evidência. Não colapsar eixos em um único status de obra.

## 12. Índices, busca e consultas

Índices IDX-CAT-001/002/003/005 descritivos são implementados no grafo por constraints e índices do SGBD escolhido; índices SQL aplicam-se às referências locais e campos de projeção que justificarem. IDX-CAT-004 divide associação comercial no SQL e filtros de gênero/país no grafo. Não criar tabelas relacionais canônicas adicionais apenas para reproduzir os exemplos lógicos.

Inventário inicial de índices relevantes (validar queries, cardinalidade e EXPLAIN ANALYZE em dados sintéticos/real autorizados; não criar indiscriminadamente):
| ID | Entidade / chave | Finalidade |
|---|---|---|
| IDX-IDN-001 | external_identity(provider, namespace, subject) unique conforme status | Resolver login/vínculo |
| IDX-IDN-002 | sessions(token_digest) unique | Resolver sessão |
| IDX-CAT-001 | external_work_reference(source, namespace, external_id) unique | Deduplicar importação |
| IDX-CAT-002 | work slug unique no escopo; work aliases | Deep link |
| IDX-CAT-003 | título/alias no grafo, índice textual; GIN/FTS SQL somente para projeção medida | Busca por correspondência |
| IDX-CAT-004 | work_universe(universe_id, work_id), work_country(country_id, work_id), work_genre(genre_id, work_id) | Filtrar catálogo |
| IDX-CAT-005 | season(work_id, ordem), episode(season_id, ordem) | Listar episódios |
| IDX-MED-001 | media_asset(episode_id, status); provider ref unique | Resolver mídia |
| IDX-EDT-001 | shelf_item(shelf_id, ordem) | Prateleira |
| IDX-EDT-002 | publication_item(state, scheduled_at) | Agendamento |
| IDX-COM-001 | offer_version(pass_group_id, revision) unique | Versões |
| IDX-BIL-001 | payment provider ref/type namespace unique conforme contrato | Deduplicar efeito |
| IDX-BIL-002 | subscription(account_id, status), period_end | Consulta/renovação |
| IDX-ACC-001 | entitlement(account_id, universe_id, status, valid_to) | Autorização |
| IDX-ENG-001 | watch_progress(account_id, episode_id) unique; account_id,last_activity_at | Retomar |
| IDX-ENG-002 | library_item(account_id, work_id) unique | Salvos |
| IDX-INT-001 | inbox(provider, namespace, event_id) unique | Dedupe |
| IDX-INT-002 | outbox/job(state, next_run_at ou created_at) conforme biblioteca | Worker |
| IDX-OPS-001 | audit(target_type,target_id,occurred_at) | Auditoria |

FKs do lado referenciante indexadas quando joins/deletes/updates justificam. Evitar índices redundantes e custos de write amplification. Paginação cursor/ordenação estável para listas grandes, limites de resultado, evitar N+1, consultas projetadas para DTOs. Busca FTS por configuração linguística adequada aos títulos em vários idiomas, trigrama/normalização de aliases, relevância e homônimos. Extensões pg_trgm/unaccent se necessárias e permitidas, gestão por migration. Não exigir busca semântica/embedding no MVP. Projeções/cache/materialized views só após medir e definir refresh/invalidação, nunca como autoridade de entitlement. Particionamento/arquivamento de eventos quando volume justificar, não por padrão.

## 13. Transações e concorrência

Fronteiras de unidade de trabalho: verificação/consumo de desafio + sessão; alteração de oferta/versão; aplicação de pagamento + subscription + entitlement + outbox; publicação integral e seus itens; gravação de progresso com controle de versão; ordenação editorial. Escolher isolamento/locks conforme invariantes e retries de conflito; manter transações curtas. Restrições UNIQUE como última barreira de dedupe. Não manter lock enquanto aguarda Bunny/Meta/pagamento; usar estado intermediário + reconciliação. Conexões por pool limitado entre API/worker, timeout e backpressure; dimensionar por teste, evitar explosão de conexões por job. APIs idempotentes por ator/operação/fingerprint e janela definida. Proteger invariantes também em concorrência de operadores/worker; teste de duplicidade, race, crash antes/depois de commit.

## 14. Migrações, seed e ambientes

PostgreSQL e grafo reais em DEV/CI com fixtures; não substituir por SQLite/in-memory nos testes que verificam comportamento relacional, locking, constraints ou transações do grafo. Bancos e credenciais separados para DEV, CI, staging e production. Dados sintéticos; sem dump de cliente real em CI. Drizzle candidato; migrations SQL e scripts versionados de grafo com registro independente, migrations SQL versionadas, revisadas no PR, ordenadas, checksums/registro de aplicação conforme ferramenta. CI testa banco vazio e upgrade da versão anterior com dados representativos. Migração única no release, não cada réplica; preferir expand/contract: adição compatível, backfill em lotes, troca de consumidores, remoção posterior. Evitar DDL bloqueante sem janela e plano. Rollback de imagem só com compatibilidade dos dois modelos; não reverter destrutivamente transações financeiras.

| ID | Seed | Ambiente |
|---|---|---|
| SEED-001 | Universe Doramas ativo; demais somente se necessários e desativados | bootstrap versionado |
| SEED-002 | PassGroup e OfferVersion aprovados; Single ativo, demais desativados | bootstrap comercial revisado |
| SEED-003 | papéis/permissões mínimos | bootstrap seguro, sem senha padrão |
| SEED-004 | catálogo fictício, aliases, temporadas, episódios e mídia local | DEV/CI/staging mock |
| SEED-005 | contas e sessões de teste, pagamento mock e entitlement | DEV/CI/staging mock |
| SEED-006 | cenários de erro, indisponibilidade, expiração, duplicidade, falha de processamento | DEV/CI/staging mock |

Seeds de produção idempotentes e não sobrescrevem preços/curadoria administrados; alteração comercial versionada por caso de uso, não seed rodando a cada deploy. Nenhum usuário fictício, mock payment ou conteúdo sem direitos em produção. Primeiro admin por procedimento seguro, credenciais fora de Git. IDs de fixtures determinísticos quando útil, reset explicitamente limitado a ambiente não produtivo, proteção contra execução no DB real. Migrations usam mesmos artefatos homologados. Ver DEPLOYMENT.

## 15. Segurança, retenção e recuperação

Dados mínimos por finalidade, controles LGPD a detalhar em SECURITY/OPERATIONS: classificação, base legal, acesso, retenção, correção, portabilidade/exclusão e anonimização quando aplicável. Não definir prazos legais sem validação. Retenção separada para desafios/sessões, eventos brutos, jobs, auditoria, financeiro e telemetria; expiração lógica de direitos e descarte físico não são a mesma coisa. Backup criptografado e externo à VPS com chaves protegidas, teste de restauração e recuperação pontual conforme RPO/RTO propostos (1h/4h, não SLA). Se WAL/PITR adotado, monitorar archive e restore, não apenas dump. Backups de metadados não equivalem a backup de vídeo; política de recuperação de mídia/referências Bunny separada. Após restore reconciliar pagamentos/mídia, sessões e efeitos externos; evitar reenvio/reconcessão indevida. Não copiar tokens reais em logs/testes. Métricas de tamanho, bloat, conexões, latência, I/O, locks e fila; thresholds após teste. VPS única sem HA inicialmente.

## 16. Critérios e rastreabilidade

- Cada entidade: ID, dono, finalidade, campos/tipos/null/default, PK/FK/UNIQUE/CHECK, índices, classificação de dado, retenção, operações autorizadas, estados, relações, testes e migração. Ficha detalhada por fatia vertical antes de DDL.
- Cada contrato DTO mapeia somente dados necessários; não importar ORM/schema no frontend. Relacionar ENT/REL/CST/IDX a CS/SVC/UC e FO/BO/PG/BLK, e evidência de teste.
- Testar integridade: ficha sem mídia; mesma obra em universos/prateleiras; duplicidade de metadata; publicação sem direitos negada; lote com falhas; pagamento duplicado/fora de ordem; entitlement sobreposto e revogação de uma origem; progresso concorrente; isolamento de conta; migração e restore.
- Dados financeiros e de autorização não dependem de telemetria ou retorno de checkout; mock não bypassa invariantes.
- Modelos futuros não bloqueiam MVP, adicionar migrations conforme escopo aprovado.

## 17. Sequência de implementação e pendências

EP-00: convenções, PostgreSQL e grafo local/CI, ORM SQL/driver grafo/migrations, modelos mínimos e seed bootstrap seguro. EP-01/02: DTOs e fixtures de catálogo/player sem exigir banco completo. EP-03: catalog/media/editorial e ingestão local. EP-04: identity/access/commercial/billing/engagement e integration necessárias, transações e conciliação. EP-05: referências e adapters reais; EP-06/07: homologação, carga, recuperação, produção. Jobs e segurança entram assim que houver necessidade, sem esperar fase final.

Decisões consolidadas: PostgreSQL, separação lógica por domínio, ficha independente de mídia, upload em lote prioritário, três modos de publicação, oferta versionada, entitlement independente, mocks, Hostinger+Bunny. Propostos: nomes de entidades e schemas, IDs documentais, ORM Drizzle, tipos, estados, índices e política de concorrência preliminar. Pendentes: DDL físico, versão PostgreSQL/ORM, regras comerciais (carência, troca, prorrata, estorno, elegibilidade), conteúdo gratuito, dispositivo/simultaneidade, recuperação, DRM/TTL, política de progresso, direitos e retenção, gateway financeiro, local de staging, RPO/RTO definitivos. Resolver antes da fatia correspondente. Não há schema, migration, benchmark, backup ou teste executado por este documento.
