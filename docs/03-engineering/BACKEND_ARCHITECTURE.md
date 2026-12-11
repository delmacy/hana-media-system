# HANA Media System — Backend Architecture

**ID:** ARQ-03
**Versão:** 0.2.1
**Data:** 2026-12-11
**Status:** baseline de engenharia consolidada; contratos detalhados, regras quantitativas e ferramentas auxiliares a validar por entrega.
**Referências:** [MVP Scope](../01-product/MVP_SCOPE.md), [System Architecture](SYSTEM_ARCHITECTURE.md), [Frontend Architecture](FRONTEND_ARCHITECTURE.md), [Deployment](../04-infrastructure/DEPLOYMENT.md), [Screen Specifications](../02-design/SCREEN_SPECIFICATIONS.md), [Component Registry](../02-design/COMPONENT_REGISTRY.md).

> **Revisão arquitetural ADR-DATA-001 (2026-12-11):** CS-04 mantém a mesma responsabilidade lógica, mas passa a usar CatalogGraphRepository (autoridade descritiva) e CatalogReferenceRepository (PostgreSQL). O worker sincroniza e reconcilia por origem; projeções indicativas nunca autorizam playback. CS-03/08/09/10, direitos, mídia, publicação e demais transações continuam no PostgreSQL. As transações internas descritas são por SGBD, não globais; operações que atravessam bancos usam workflow com estados intermediários, eventos duráveis e recuperação. A infraestrutura/CI inclui ambos os bancos e drivers próprios. Consultas do catálogo por grafo; gate de visibilidade SQL; progresso e pagamentos não consultam o grafo a cada operação. ARQ-11 prevalece sobre referências anteriores a PostgreSQL como única persistência. [ARQ-11 — Knowledge Graph Architecture](KNOWLEDGE_GRAPH_ARCHITECTURE.md).

## 1. Objetivo e limites

Backend NestJS/TypeScript em monólito modular, com API e worker como processos executáveis separados, PostgreSQL transacional e SGBD de grafos para o catálogo por ambiente e implantação inicial em Hostinger. Bunny Stream escolhido para vídeo. Integrações externas por portas e adaptadores, mocks desde DEV, homologação antes de produção. Três núcleos MVP: Frontend, Acervo e Comercial/Financeiro. O backend sustenta esses núcleos; não antecipar dashboards, busca federada, IA de aquisição, multiuniverso completo ou microsserviços. Doramas e Single Pass são a configuração comercial inicial, não constantes dispersas no código.

Princípios: responsabilidade única, composição de casos de uso, contratos explícitos, domínio dono de invariantes, transações para consistência, idempotência, segurança por padrão, observabilidade proporcional, integração substituível. Reutilizar serviço por responsabilidade, não criar classes genéricas ou abstrações sem uso. O repositório é a referência canônica.

## 2. Camadas

- Presentation: controllers REST, DTOs, validation, guards, webhooks, command handlers dos canais, serialização e erros.
- Application: comandos, consultas, casos de uso, coordenação entre módulos e fronteiras transacionais.
- Domain: entidades, value objects, políticas e invariantes; não depender de HTTP, SDK de fornecedor ou repositórios concretos.
- Infrastructure: repositórios PostgreSQL e grafo, clientes de terceiros, jobs, adaptadores, configuração, observabilidade.
- Composition root: módulos NestJS e injeção de dependências conectam contratos às implementações; configuração validada.

Não impor quatro diretórios vazios por módulo. Módulos CRUD simples podem usar estrutura direta; separar regras complexas, integrações e invariantes quando necessário. Controllers finos; nenhuma regra financeira, autorização ou publicação exclusiva do frontend ou controller. Dependências de código da infraestrutura apontam para portas internas, não domínio para implementações externas. Comunicação interna por interfaces/injeção, não HTTP entre módulos do mesmo processo.

```mermaid
flowchart TD
  UI[Frontend REST] --> P[Presentation]
  WH[Webhooks] --> P
  BOT[Channel commands] --> P
  JOB[Worker jobs] --> A[Application use cases]
  P --> A
  A --> D[Domain policies]
  A --> PORTS[Application ports]
  INF[Infrastructure adapters] -. implements .-> PORTS
  INF --> DB[(PostgreSQL)]
  INF --> KG[(Graph database)]
  INF --> EXT[Bunny / Meta / Telegram / Payment / TVmaze]
```

## 3. Inventário canônico de responsabilidades

Preservar IDs CS de MVP_SCOPE e SYSTEM_ARCHITECTURE; o agrupamento em módulos de código não renumera serviços nem exige um módulo NestJS para cada ID.

| ID | Serviço central | Responsabilidade e fonte de verdade | Escopo |
|---|---|---|---|
| CS-01 | Identity | Account, ExternalIdentity, Challenge; conta UUID, identidade verificada | MVP |
| CS-02 | Authorization | Session, Device, papéis e autorização administrativa | MVP |
| CS-03 | Universe | Cadastro, tema, disponibilidade de universos | MVP/FOUNDATION |
| CS-04 | Catalog | Work, WorkUniverse, Season, Episode, metadata, procedência, ContentRights | MVP |
| CS-05 | Media | MediaAsset, lote, associação, processamento, referência externa | MVP |
| CS-06 | Commercial | PassGroup, OfferVersion, elegibilidade, condições versionadas | MVP |
| CS-07 | Subscription | Contrato, vigência, ciclo e transições de assinatura | MVP |
| CS-08 | Entitlement | Direitos de acesso por conta/universo e validade | MVP |
| CS-09 | Payment Integration | Eventos financeiros, transações, taxas, estornos, conciliação | MVP |
| CS-10 | Playback | Autorizar episódio, sessão de reprodução, token temporário | MVP |
| CS-11 | Watch Progress | Posição, duração, conclusão, sincronização | MVP |
| CS-12 | Library | Obras salvas e organização pessoal básica | MVP |
| CS-13 | Discovery | Prateleiras, palco, curadoria e publicação editorial; feed mínimo pendente | MVP parcial |
| CS-14 | Search | Pesquisa textual local e filtros; eventos de pesquisa mínimos | MVP |
| CS-15 | Notification | Comunicação essencial de login e assinatura | MVP |
| CS-16 | Integration | Adapters e normalização de eventos, Channel Gateway, contratos externos | MVP |
| CS-17 | Audit | Registro de operações administrativas e sensíveis | MVP |
| CS-18 | Telemetry | Eventos essenciais, logs, métricas operacionais | MVP mínimo |
| CS-19 | Metadata Federation | Busca externa federada e cadastro automático; importação administrativa básica por CS-04/16 | POST-MVP |
| CS-20 | Translation | Tradução persistente e versionada | POST-MVP |
| CS-21 | Demand Intelligence | Agregação de interesses e inteligência de demanda | POST-MVP |

Financial pode ser submódulo de CS-09; Editorial/Publication submódulo de CS-13 com política de publicação e acesso a consultas de CS-04/05; direitos de conteúdo pertencem a CS-04 e são consultados na publicação e reprodução. CS-16 é infraestrutura de integração e não autoridade de negócio. Não duplicar entidades canônicas em módulos.

## 4. Grupos de domínio e fronteiras

| Grupo | Serviços | Operações principais |
|---|---|---|
| Identity & Access | CS-01/02 | iniciar/verificar login, vincular canal, criar/revogar sessão, verificar papel |
| Content & Editorial | CS-03/04/05/13/14 | cadastrar ficha, editar, ingerir, organizar, publicar, suspender, buscar |
| Consumption | CS-10/11/12 | autorizar reprodução, salvar progresso, biblioteca |
| Commercial & Financial | CS-06/07/08/09 | versionar oferta, contratar, confirmar/reconciliar, renovar, conceder/revogar |
| Channels & Operations | CS-15/16/17/18 | receber eventos, enviar mensagens, auditoria, telemetria |

Um módulo é proprietário de suas escritas. Outros módulos usam casos de uso públicos, serviços de consulta ou eventos; não escrever tabelas alheias diretamente nem importar repositórios privados de outro domínio. Consultas de leitura compostas podem usar projections/read models ou SQL eficiente em camada de consulta autorizada, sem criar duplicação de autoridade ou contornar regras de privacidade. FKs e transações relacionais entre schemas são aceitáveis. Evitar ciclos; coordenação transversal em application services e eventos quando apropriado.

Dependências de negócio principais:
- Playback consulta Identity/Authorization, Entitlement, Catalog (publicação e direitos) e Media (estado/credencial), nunca PaymentProvider diretamente.
- Subscription utiliza Commercial para versão de oferta, Payment Integration para confirmação e Entitlement para alterações de acesso coordenadas atomicamente.
- Publicação consulta Catalog e Media, registra estado editorial e agenda; Media não publica automaticamente sem regra editorial e direitos.
- Library/Progress usam conta e IDs de catálogo; salvar item não concede direito.
- Channel Gateway converte mensagens em comandos e chama Identity, Subscription, Library ou outros casos de uso permitidos.
- Search lê catálogo publicado/visível; não expõe rascunhos ou mídias privadas.
- Audit/Telemetry recebem registros contextualizados, sem criar dependência de negócio circular.

## 5. Biblioteca de serviços e casos de uso

Convenção proposta para rastreabilidade análoga ao frontend:
- CS-nn: capacidade central canônica.
- SVC-CSnn-nnn: serviço reutilizável associado a uma capacidade.
- UC-CSnn-nnn: caso de uso orquestrado.
- EVT-CSnn-nnn: contrato de evento.
- JOB-CSnn-nnn: processamento assíncrono.
IDs de engenharia abaixo são baseline proposta, não nomes obrigatórios de classes nem novos serviços implantáveis; preservar após adoção, evitar renumerar. Requisitos REQ/FO/BO continuam em documentos próprios. Cada ficha de serviço: ID, finalidade, proprietário, contrato, entradas/saídas, autorização, pré/pós-condições, transação, dependências, erros, idempotência, eventos, testes, consumidores, estado e versão. Implementar quando houver consumidor; não gerar biblioteca inteira antes de primeira entrega.

| ID proposto | Serviço reutilizável | Responsabilidade |
|---|---|---|
| SVC-CS01-001 | IdentityChallengeService | Criar e verificar desafios de login |
| SVC-CS01-002 | ExternalIdentityService | Vincular identidades verificadas |
| SVC-CS02-001 | SessionService | Criar, consultar, revogar sessões |
| SVC-CS02-002 | AccessPolicyService | Verificar permissões administrativas |
| SVC-CS03-001 | UniverseService | Consultar/configurar universos |
| SVC-CS04-001 | WorkService | Gerenciar ficha independente de mídia |
| SVC-CS04-002 | EpisodeService | Temporadas, episódios e ordenação |
| SVC-CS04-003 | ContentRightsService | Vigência, território, direitos e restrições |
| SVC-CS05-001 | MediaAssetService | Criar/associar asset e manter estado |
| SVC-CS05-002 | IngestionService | Lotes, upload autorizado e falhas |
| SVC-CS06-001 | OfferService | Versionar e validar ofertas |
| SVC-CS07-001 | SubscriptionService | Transições contratuais válidas |
| SVC-CS08-001 | EntitlementService | Conceder, consultar e revogar direitos |
| SVC-CS09-001 | PaymentEventService | Receber/aplicar eventos verificados |
| SVC-CS09-002 | ReconciliationService | Comparar estado externo e interno |
| SVC-CS10-001 | PlaybackAuthorizationService | Validar acesso e emitir autorização |
| SVC-CS11-001 | WatchProgressService | Atualizar posição e conclusão |
| SVC-CS12-001 | LibraryService | Salvar/remover obras e consultar biblioteca |
| SVC-CS13-001 | PublicationService | Publicar/suspender conforme regra |
| SVC-CS13-002 | ShelfService | Curadoria, palco e prateleiras |
| SVC-CS14-001 | LocalSearchService | Busca local normalizada e paginada |
| SVC-CS15-001 | NotificationService | Orquestrar mensagens essenciais |
| SVC-CS16-001 | ChannelCommandRouter | Normalizar e rotear comandos |
| SVC-CS17-001 | AuditService | Registrar mudanças sensíveis |
| SVC-CS18-001 | TelemetryService | Eventos essenciais e métricas técnicas |

Exemplo de caso de uso: UC-CS10-001 AuthorizePlayback coordena SVC-CS02-001, SVC-CS08-001, SVC-CS04-003, SVC-CS05-001 e porta MediaProvider. Não criar novos endpoints por canal para repetir essa regra. Serviço reutilizável não significa endpoint público ou função genérica irrestrita.

## 6. Organização do monorepo

```text
apps/api/src/
  bootstrap/
  modules/
    identity/
    authorization/
    universe/
    catalog/
    media/
    editorial/
    commercial/
    subscription/
    entitlement/
    financial/
    playback/
    progress/
    library/
    search/
    channel/
    notification/
    audit/
    telemetry/
  common/
  config/
apps/worker/src/
  bootstrap/
  handlers/
  schedules/
packages/
  contracts/       # DTOs públicos, client-safe
  domain/          # regras compartilhadas apenas no servidor
  database/        # relational/ e graph/; migrations e repos por autoridade
  integrations/    # portas/implementações conforme direção de dependência
  testing/         # fixtures, builders e cenários
  config/
```

Paths propostos, não arquivos existentes. Onde necessário, módulo usa presentation/application/domain/infrastructure. API e worker reutilizam os mesmos casos de uso através de pacotes server-only ou módulos compartilhados, sem copiar regra financeira/publicação em job. Preferir compartilhar somente código realmente usado pelos dois executáveis. Common limitado a utilitários transversais, não depósito de regras. Fastify como adaptador HTTP candidato, validar compatibilidade com NestJS e bibliotecas; ORM Drizzle proposto, decidir na engenharia de dados. Versões fixadas na fundação. API e worker sem estado local durável, exceto cache transitório; PostgreSQL e grafo são persistências por autoridade definida em ARQ-11; pasta de mídia somente em ambientes mockados.

## 7. Contratos externos

Portas tipadas, DTOs validados, APIs públicas versionadas em /api/v1; webhooks em rotas próprias por provedor. OpenAPI como referência de contrato. Separar command DTO, response DTO, entidade interna e view model. Não expor schema do banco, segredo, URL permanente de mídia ou dados de outro usuário. Autorização server-side por operação e recurso.

Operações de referência, nomes sujeitos a API_CONTRACTS:
| Método/rota conceitual | Serviço/caso de uso | Consumidor |
|---|---|---|
| GET /catalog/universes, /catalog/works | CS-03/04/13 | Home/Catálogo |
| GET /catalog/works/:id | CS-04 | Work Hub |
| GET /search | CS-14 | Busca |
| POST /auth/challenges, /auth/verify | CS-01/02 | Login |
| POST /auth/link | CS-01 | Vinculação |
| GET /me/sessions; DELETE /me/sessions/:id | CS-02 | Conta |
| GET /me/library; PUT/DELETE /me/library/:workId | CS-12 | Meu HANA |
| POST /playback/authorizations | CS-10 | Player |
| PUT /me/progress/:episodeId | CS-11 | Player/retomada |
| GET /commercial/offers | CS-06 | Assinatura |
| POST /subscriptions/checkout | CS-06/07/09 | Contratação permitida |
| GET /me/subscription; POST /me/subscription/cancel | CS-07 | Conta |
| POST /admin/works | CS-04 | Backoffice |
| POST /admin/ingestion/batches | CS-05 | Ingestão |
| POST /admin/publication | CS-13 | Publicação |
| POST /admin/offers/versions | CS-06 | Commercial Manager |
| GET /admin/financial/transactions | CS-09 | Financeiro |
| POST /api/webhooks/{provider} (fora do prefixo /api/v1) | CS-16 -> dono de domínio | Serviços externos |

Não é inventário final nem implementação. Verbos, parâmetros, status codes e nomes refinados no contrato específico. Consultas paginadas com limites, filtros validados e ordenação estável. Erro estruturado (code, message segura, correlationId, fieldErrors opcionais); mapear validação, autenticação, autorização, conflito, ausência, indisponibilidade e rate limit para HTTP adequado. Não retornar stack traces. Identidade a partir de sessão, não confiar em accountId enviado pelo cliente. Idempotency-Key quando necessário em operações mutáveis; chave vinculada ao ator/ação e fingerprint, não aceitar payload diferente silenciosamente. Não armazenar secrets em exemplos.

## 8. Integrações e mocks

| Porta | DEV/CI | Staging | Produção |
|---|---|---|---|
| MediaProvider | filesystem + HTTP mock | local ou Bunny teste | Bunny Stream |
| WhatsAppProvider | mock/outbox | número teste oficial | Meta Cloud API se habilitada |
| TelegramProvider | mock/outbox | bot teste | Bot API |
| PaymentProvider | mock determinístico | sandbox | fornecedor escolhido |
| MetadataProvider | fixtures | TVmaze controlado | TVmaze importação administrativa |
| JobQueue | PostgreSQL teste | PostgreSQL isolado | PostgreSQL |

Portas representam capacidades (criar asset, autorizar upload/reprodução, receber/consultar status; enviar mensagem; iniciar checkout e consultar transação), sem fingir que todos provedores oferecem mesmos recursos. Adaptadores relatam capacidades e erros tipados. Configuração central por ambiente, fail closed para mock de operação habilitada em produção. Mocks reproduzem estados, atrasos, duplicidades, falhas, expiração e reprocessamento; não simulam sucesso irrestrito. Validar contratos com fixtures e sandbox. Backend real com mocks executa as mesmas regras de autorização, financeira e publicação; não criar bypass. Nenhum segredo/credencial externa em PR de código não confiável. Bibliotecas oficiais ou HTTP clients conforme integração; timeout, limites, retries seguros e backoff.

## 9. Processos compostos — Acervo

UC-CS05-001 IngestBatch (proposta):
1. Operador autorizado cria ou seleciona ficha, temporada e episódios; Work existe sem MediaAsset.
2. Validar manifesto/arquivos, direitos e associação; criar lote e registros pendentes com identidade interna.
3. Criar asset no provedor por job/coordenação idempotente e persistir referência; emitir autorização temporária de upload. Browser envia direto TUS à Bunny, pasta local via HTTP autorizado em DEV.
4. Acompanhar estado por webhook e/ou reconciliação; transferência completa não significa transcodificação concluída.
5. Atualizar estado por asset, validar integridade/formatos/legendas/áudio e direitos conforme políticas; falha individual não apaga progresso dos demais arquivos.
6. Encaminhar à publicação por comando autorizado. Publicação integral exige conjunto esperado validado; progressiva por episódio; agendada por calendário e revalidação no momento de publicar.
7. Registrar auditoria e evento de publicação, suspender se direitos expirarem/revogarem. Não remover ficha editorial automaticamente se direito de metadados continuar válido.

Estados conceituais de mídia: registered/upload_pending/uploading/uploaded/processing/ready/failed/removed; estado de publicação separado (draft/scheduled/published/suspended); direitos temporais/territoriais independentes. Nomes e transições finais em MEDIA_ARCHITECTURE/CONTENT_INGESTION/DATA_ARCHITECTURE. Provedor não é dono do catálogo. Idempotência por asset/operação, deduplicação de referência externa, compensar criação externa bem-sucedida com falha local via reconciliação; não repetir criação cega. Ações remotas não ficam dentro de transação longa do banco. Upload em lote principal; URL autorizada/API/manifesto/pasta monitorada/transferência entre servidores por necessidade e segurança SSRF. Não transcodificar acervo na VPS.

## 10. Processos compostos — Comercial e financeiro

UC-CS07-001 ApplyVerifiedPayment:
1. Checkout criado para oferta versionada e conta validada; registrar intenção/referência com valor/moeda esperados.
2. Provedor retorna evento via webhook. Verificar mecanismo de autenticidade específico (raw body quando necessário), persistir inbox com identidade do provedor e eventId; confirmar recepção somente depois de persistência durável. Eventos desconhecidos ou inválidos tratados sem conceder acesso.
3. Worker ou caso de uso lê evento, deduplica e reconcilia referência, conta, valor, moeda, versão e status com provedor quando necessário; não confiar em retorno de navegador ou ordem de chegada.
4. Transação PostgreSQL: registrar evento/transação financeira, aplicar transição válida de assinatura, conceder/atualizar/revogar entitlement, registrar outbox e auditoria quando aplicável. Bloqueio/constraint por recurso e controle de versão para concorrência.
5. Commit; side effects externos (mensagem etc.) via worker. Retry não repete efeito financeiro nem concessão.
6. Reconciliação periódica e sob demanda detecta eventos perdidos, atrasados, fora de ordem e divergências. Operador autorizado reprocessa com motivo/auditoria, não edita pagamento confirmado.

Estados conceituais de assinatura (a detalhar): pending, active, past_due, canceled, expired, suspended; cancelamento de renovação pode manter acesso até fim da vigência. Entitlement tem origem, universo, intervalo de validade e estado próprio. Não inferir política de carência, prorrata, estorno ou revogação definitiva antes de BUSINESS_RULES/PAYMENT_ARCHITECTURE. Valores em centavos ou decimal exato, moeda explícita; jamais float para saldo ou cobrança. Histórico imutável de eventos financeiros, correções compensatórias e referência ao original. Não armazenar cartão. Respeitar políticas de checkout dos canais. Provedor financeiro ainda pendente. Dashboard pós-MVP; tabelas operacionais e conciliação são MVP.

## 11. Processos compostos — Identidade, canais e reprodução

Identity: conta UUID, telefone e IDs externos verificáveis; desafios temporários, de uso único, hash/armazenamento seguro de segredo quando aplicável, proteção contra abuso e reenvio, mensagens não revelam existência de conta desnecessariamente. Vincular identidades com confirmação explícita e prova de controle; não unir automaticamente contas por número reciclado ou dados fornecidos pelo cliente. MFA administrativo como proposta. Sessões revogáveis, cookies seguros conforme canal. Política quantitativa e recuperação pendentes em IDENTITY_AND_ACCESS.

Channel: receber webhook autenticado -> inbox -> normalizar evento -> roteador determinístico -> caso de uso autorizado -> outbox -> adapter de envio. Comandos logar, continuar, assinatura, ajuda, acervo (propostos); canais não têm regras de negócio próprias. Telegram initData verificado pelo servidor; WhatsApp via links e templates aplicáveis. Número/bot de teste separados, produção sujeita a elegibilidade e regras do canal.

UC-CS10-001 AuthorizePlayback:
- Identificar conta/sessão, verificar estado da obra/episódio/asset, direito de distribuição vigente e território conforme política, entitlement ou conteúdo gratuito expressamente autorizado, limites de dispositivo quando definidos.
- Criar/renovar sessão/autorização com duração limitada e referência ao episódio; obter URL/credencial de acesso protegendo manifesto e segmentos. Não emitir token se dependência falhar ou direito ausente.
- Retornar somente dados necessários ao player; entrega direta Bunny/cliente. Revogação bloqueia novas autorizações, tokens já emitidos podem permanecer válidos até expiração. DRM/TTL/limites a validar.
- WatchProgress atualiza posição/duração/conclusão com validação, conta derivada da sessão, concorrência e sequência de eventos; não aceitar progresso arbitrário de outra conta. Não conceder entitlement por progresso ou biblioteca. Política de sincronização entre dispositivos detalhada em dados/identidade.

## 12. Jobs e eventos

PostgreSQL como fila inicial; biblioteca a selecionar, preferir solução existente e testada, não implementar broker distribuído próprio. API recebe, valida e persiste; worker executa trabalhos demorados com concorrência limitada. Jobs com ID, tipo, payload mínimo/referência, status, attempt, nextRunAt, timeout/lease conforme biblioteca, chave de deduplicação e correlationId. Estados queued/running/retry/succeeded/failed/dead como referência. Backoff com jitter, limites, recuperação de worker interrompido, dead-letter ou equivalente e reprocessamento autorizado. At least once: handlers idempotentes; não prometer exactly once. Agendamentos com coordenação/lock para evitar duplicidade entre workers. Relógio UTC persistido, conversão de calendário por timezone definida.

Inbox: persistir eventos externos autenticados, constraint por provider/event ID, processamento transacional e estado. Outbox: persistir intenção de efeito no mesmo commit de domínio, worker despacha e registra resultado; se efeito externo aceita idempotency key, reutilizar. Não colocar dados pessoais/segredos no payload além do estritamente necessário.

| ID proposto | Evento | Origem | Consumidores |
|---|---|---|---|
| EVT-CS05-001 | MediaReady | Media | Publicação/validação |
| EVT-CS05-002 | MediaFailed | Media | Operações |
| EVT-CS13-001 | EpisodePublished | Editorial | Cache/telemetria; Radar futuro |
| EVT-CS09-001 | PaymentVerified | Financeiro | Coordenação de assinatura (não depender apenas de efeito eventual para direito crítico) |
| EVT-CS07-001 | SubscriptionChanged | Subscription | Entitlement coordenado, notificação |
| EVT-CS08-001 | EntitlementChanged | Entitlement | Invalidação/revalidação de acesso |
| EVT-CS11-001 | ProgressUpdated | Progress | Consultas de retomada/telemetria mínima |

| ID proposto | Job |
|---|---|
| JOB-CS05-001 | Criar/reconciliar asset e processamento |
| JOB-CS13-001 | Publicação agendada e expiração/suspensão |
| JOB-CS09-001 | Aplicar/reconciliar evento financeiro |
| JOB-CS15-001 | Enviar notificação operacional |
| JOB-CS04-001 | Importação administrativa de metadados |
| JOB-CS16-001 | Processar evento de canal |
| JOB-CS17-001 | Retenção/limpeza conforme política |

Contratos versionados, sem filas futuras vazias. Eventos são fatos passados, comandos solicitam ação, jobs executam trabalho. Nem todo CRUD necessita evento. Alterações críticas de pagamento/entitlement coordenadas transacionalmente, não esperar notificação para conceder direito. Consumidores futuros não devem bloquear MVP.

## 13. Segurança, observabilidade e operação

Autorização por ação/recurso; guard de autenticação e políticas explícitas no caso de uso. Menor privilégio, separação de roles, credenciais fora do Git, validação de configuração, limites de corpo/arquivo, rate limits de login/webhook, CORS/CSRF conforme origem, HTTPS, proteção SSRF na importação, validação de entrada e parametrização SQL. Webhook autenticado conforme provedor, verificação de replay e deduplicação; não presumir suporte a assinatura universal. Logs sem tokens, OTP, cartão, URL assinada ou payload pessoal desnecessário. Operações administrativas sensíveis com ator, ação, alvo, data, motivo, correlationId e mudança relevante minimizada; acesso restrito e política de retenção. LGPD e direitos de conteúdo detalhados em documentos próprios.

Liveness e readiness distintos; readiness verifica dependências críticas locais sem depender de todos provedores externos. Timeouts, backpressure, limites dos pools PostgreSQL e grafo, limites de concorrência, rate limits e retry controlado. Logs estruturados e métricas de latência/erros, backlog e idade de jobs, falhas de ingestão, conciliação, CPU/RAM/disco, expiração e backup. Alertas essenciais MVP, não dashboard de inteligência. Telemetria de busca submetida, ausência de resultado, visualização, início/tempo/fim de reprodução e eventos comerciais conforme minimização e retenção. Não gravar cada tecla, frame ou segredo. Eventos analíticos não são fonte de verdade financeira.

VPS única não oferece HA; backup externo e restauração testada. Sem rede pública de PostgreSQL ou grafo. Escalonar worker/banco/API conforme gargalos medidos. Shutdown gracioso, health checks, migração única no deploy; ver DEPLOYMENT. RPO/RTO propostos em SYSTEM_ARCHITECTURE, não SLA homologado.

## 14. Estratégia de testes

- Unitário: políticas e transições (oferta, assinatura, entitlement, publicação, direitos, login, progresso), sem rede.
- Integração: PostgreSQL e grafo reais descartáveis, migrations, constraints, transações, locking, filas, concorrência, espelhamento e reprocessamento.
- Contrato: DTOs e adapters mock/real de teste, erros, timeouts, payload inválido, duplicidade.
- API: autenticação/autorização de cada recurso, input inválido, idempotência, paginação, erros seguros.
- E2E: cadastro sem mídia -> lote -> estado ready -> publicação -> assinatura confirmada mock -> reprodução autorizada -> progresso -> revogação; cancelamento, falha e retorno.
- Fault tests: webhook duplicado/fora de ordem/perdido, crash antes/depois do commit, criação externa sem persistência, worker parado, token expirado, direitos revogados, indisponibilidade do provedor.
- Homologação real: Bunny teste, Meta/Telegram teste, pagamento sandbox, dispositivos; mock não comprova provedor.
- Carga: API, PostgreSQL e grafo, sessões, autorização, jobs, busca e progresso; separar carga de vídeo CDN. Não estimar capacidade sem medir.

Testes e evidências por PR conforme DEPLOYMENT. Cobertura de invariantes críticas e cenários negativos mais importante que porcentagem global arbitrária. Teste de isolamento de ambiente e produção rejeitando mocks.

## 15. Planejamento incremental

EP-00: estrutura NestJS, configuração, PostgreSQL e grafo descartáveis, contratos mínimos, fixtures, CI e health checks. EP-01/02: apoiar frontend mock-first, ajustar DTOs sem depender de provedor. EP-03: Universe/Catalog/Media/Editorial, armazenamento local e pipeline de publicação. EP-04: Identity/Authorization, Commercial/Subscription/Payment/Entitlement, Playback, Library/Progress, canais mockados e conciliação. Entregar por fatias verticais (ficha + publicação + consulta, pagamento mock + acesso etc.); não esperar todos módulos implementados para integrar. Playback local e regras de acesso podem começar antes conforme dependência. EP-05: adapters reais e testes sandbox. EP-06/07: staging, segurança, carga, recuperação, release e operação. Dashboards, busca avançada, tradução automática e aquisição por IA não são tarefas de lançamento.

## 16. Critérios de aceite e pendências

Pronto por serviço: contrato e proprietário definidos, regras e erros testados, autorização, transação/idempotência quando relevantes, registro/consumidores e evidências. Pronto por processo: jornada ponta a ponta, falhas e recuperação testadas, sem bypass de mock, consistente entre API e worker. Não marcar implementação/teste sem evidência.

Aprovado: Hostinger + Bunny, monólito modular como referência, composição por serviços, mocks iniciais, PostgreSQL + grafo, fluxo PR/CI/staging/production. Propostos: convenção SVC/UC/EVT/JOB, nomes de módulos/rotas, Fastify/Drizzle e biblioteca de jobs a validar. Pendentes: regras exatas de carência, prorrata, estorno, dispositivos, recuperação, conteúdo gratuito, provedor financeiro, bitrate/DRM/TTL, papéis administrativos, contratos API, esquema relacional, limites de carga, retenção e versões técnicas. Detalhar em DATA_ARCHITECTURE, MEDIA_ARCHITECTURE, CONTENT_INGESTION, IDENTITY_AND_ACCESS, CHANNEL_GATEWAY, PAYMENT_ARCHITECTURE, SECURITY, API_CONTRACTS e BUSINESS_RULES. Este documento não constitui código, testes executados ou infraestrutura provisionada.
