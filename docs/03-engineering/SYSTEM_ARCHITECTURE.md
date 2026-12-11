# HANA Media System — System Architecture

**ID:** ARQ-01
**Versão:** 0.2.1
**Data:** 2026-12-11
**Status:** Arquitetura de referência aprovada; parâmetros técnicos e dimensionamento sujeitos a validação.
**Dependências:** [MVP_SCOPE](../01-product/MVP_SCOPE.md), [BUSINESS_MODEL](../01-product/BUSINESS_MODEL.md), [PRODUCT_ROADMAP](../01-product/PRODUCT_ROADMAP.md).
**Documento associado:** [DEPLOYMENT](../04-infrastructure/DEPLOYMENT.md).

> **Revisão arquitetural ADR-DATA-001 (2026-12-11):** Persistência poliglota: PostgreSQL transacional e banco de grafos como autoridade dos dados descritivos do catálogo. A composição de referência passa a seis containers centrais, incluindo CTN-009 hana-graph. Diagrama e inventário incorporam API/worker -> grafo em rede privada NET-007 e backup externo dos dois. O sizing anterior de KVM 2/8 GB não é a referência de contratação com dois bancos; avaliar 4 vCPU/16 GB ou equivalente por benchmark. ORM SQL não administra grafo. ARQ-11 define a distribuição de autoridade, espelhamento, consistência e gates. [ARQ-11 — Knowledge Graph Architecture](KNOWLEDGE_GRAPH_ARCHITECTURE.md).

## 1. Escopo e princípios

O MVP opera somente o universo Doramas e o Single Pass a R$ 9,90/mês. Seus três núcleos são Frontend, Acervo e Comercial/Financeiro. Backoffice, serviços centrais e infraestrutura sustentam esses núcleos. Dashboards, busca federada, cadastro por pesquisa externa, inteligência de demanda e análise de aquisição por IA permanecem POST-MVP. O repositório é a referência canônica das especificações. Não implementar capacidades futuras por antecipação.

Arquitetura modular com implantação inicialmente centralizada, frontend universal, monólito modular e processos assíncronos persistentes. Integrações por contratos e adaptadores substituíveis. Provedores reais não são dependências obrigatórias para desenvolvimento local. Preferir operações determinísticas e simplicidade.

## 2. Topologia lógica

```mermaid
flowchart TD
  U[Web / PWA / Mini App / links WhatsApp] --> T[Traefik HTTPS]
  subgraph VPS[Hostinger VPS]
    T --> W[Next.js FO e BO]
    T --> A[NestJS API e webhooks]
    W --> A
    A --> D[(PostgreSQL)]
    A --> KG[(Graph DB)]
    J --> KG
    J[Worker] --> D
    A --> J
  end
  A --> B[Bunny Stream]
  J --> B
  A --> M[Meta Cloud API]
  A --> G[Telegram Bot API]
  A --> P[Payment Provider]
  J --> V[TVmaze]
  U -->|HLS autorizado direto| B
  U -->|Upload TUS autorizado| B
  D -->|Backup externo| O[Armazenamento de recuperação]
  KG -->|Backup externo| O
```

Hostinger é a hospedagem escolhida. Bunny Stream é o provedor audiovisual escolhido. Bunny Storage/CDN para imagens e objetos é opção de referência a dimensionar. Meta, Telegram, pagamentos e metadados são serviços externos; apenas adaptadores e regras ficam na VPS. Smart TV condicionada à homologação. Não retransmitir vídeos pela VPS nem transcodificar o acervo nela.

## 3. Aplicações executáveis e infraestrutura

| Serviço | Tecnologia | Responsabilidade |
|---|---|---|
| hana-proxy | Traefik | HTTPS, roteamento, limites de entrada |
| hana-web | Next.js | Front Office e Backoffice |
| hana-api | NestJS | API REST, domínios, autorização, webhooks |
| hana-worker | Node.js/NestJS | Jobs persistentes, reconciliação, publicação |
| hana-db | PostgreSQL | Transações, referências de catálogo e filas |
| hana-graph | Neo4j candidato | Catálogo descritivo e relações de conhecimento |
| backup | host/job dedicado | Cópias externas e recuperação dos dois bancos |

Docker Compose; Portainer opcional, administração privada. Linux Debian/Ubuntu LTS a selecionar. 4 vCPU/16 GB é a nova hipótese de dimensionamento a confirmar por oferta vigente e testes; 8 GB somente piloto pequeno após medição. Não há alta disponibilidade inicial; uma VPS é ponto único de falha. Escalonamento guiado por gargalos medidos, não quantidade arbitrária de usuários. Não requer Redis, Elasticsearch, RabbitMQ, Kubernetes ou servidor de IA no MVP.

## 4. Frontend

Next.js/React/TypeScript/Tailwind/shadcn como referência. Uma base para Web, PWA, Telegram Mini App e links WhatsApp; TV se homologada. Adaptadores de plataforma detectam capacidades reais, com degradação controlada. Front Office e Backoffice com layouts e permissões distintos, componentes compartilhados. Motores PCE, parallax, tema e reprodução executados localmente; comportamento específico conforme documentos de design. Rotas e contratos não dependem de provedores externos. Backend é autoridade sobre autorização.

Estrutura de referência em apps/web: app (public, consumer, auth, player, admin), features (catalog, work-hub, playback, search, library, identity, subscription, administration), components, engines, platforms, lib. Mock de API para prototipagem, depois cliente REST real; fixtures e contratos comuns.

## 5. Backend

Monólito modular NestJS: apresentação (controllers, DTOs, REST), aplicação (casos de uso, comandos e consultas), domínio (invariantes), infraestrutura (implementações de portas, repositórios e clientes externos). Dependências de código apontam para contratos internos; domínio não importa implementações de provedores. Modularidade proporcional à necessidade, sem obrigar camadas vazias para cada módulo.

| Grupo | Responsabilidades lógicas |
|---|---|
| Identidade | Identity, Access, sessões, vinculação de canais |
| Acervo | Universe, Catalog, Media, Editorial, Search local |
| Consumo | Playback, Library, Progress |
| Comercial | Commercial, Subscription, Entitlement, Financial |
| Integrações | Channel Gateway, Payment Integration, Media Gateway, Metadata |
| Operações | Audit, Telemetry mínima, jobs e notificações essenciais |

Preservar IDs CS/FO/BO do MVP_SCOPE. CS-19/20/21 e inteligência avançada não são requisitos de lançamento. Um módulo lógico não equivale a microsserviço, banco separado ou container.

## 6. Persistência

Um PostgreSQL e um SGBD de grafos por ambiente, conforme ARQ-11. O inventário de schemas abaixo é lógico e os dados descritivos de catálogo têm autoridade no grafo; as tabelas de referência SQL não são segunda autoridade. Schemas propostos: identity, catalog, media, editorial, commercial, billing, access, engagement, integration, operations. Validação da divisão e ORM (Drizzle proposto) no DATA_ARCHITECTURE. Migrações versionadas; chaves e restrições relacionais; transações para invariantes. Busca descritiva local por índices textuais e consultas no grafo; PostgreSQL FTS/pg_trgm somente para projeções justificadas. Sem armazenamento de vídeos no banco.

Entidades conceituais:
- Account (UUID), ExternalIdentity, Session, Device, Challenge; telefone é identificador verificável, não PK.
- Universe, Work, WorkUniverse, WorkMetadata, ExternalWorkReference, Season, Episode, MediaAsset, ContentRights, PublicationSchedule, Shelf.
- PassGroup, OfferVersion, Subscription, Entitlement, PaymentTransaction, PaymentEvent, PlaybackSession.
- LibraryItem, WatchProgress, AuditEvent, SearchEvent, Job, InboxEvent, OutboxEvent.

Obra existe sem mídia. Separar estado editorial, produção, disponibilidade, licenciamento e progresso. Associação de obras e universos permite expansão sem duplicar histórico. Oferta e contrato versionados; direito efetivo não se confunde com pagamento. Valores financeiros em centavos ou decimal exato, não ponto flutuante. Metadados externos com fonte, licença e atribuição. Dados pessoais minimizados, retenção a definir.

## 7. Media Gateway

Contratos internos para criação de asset, autorização de upload, consulta de estado, autorização de reprodução e remoção/suspensão conforme regras. Adaptador local filesystem para DEV/CI; Bunny para produção. Contratos exatos em MEDIA_ARCHITECTURE e API_CONTRACTS.

Ingestão: criar ficha e episódios → registrar assets/lote → emitir autorização de upload → upload direto TUS à Bunny → receber eventos ou consultar estado → validar processamento, integridade e direitos → publicar integralmente, progressivamente ou em calendário. Fila persistente, retomada conforme suporte, deduplicação, falhas por arquivo. Outras entradas de ingestão conforme necessidade.

Reprodução: autenticar → verificar entitlement, publicação e direitos territoriais/temporais → emitir autorização temporária para playlist e segmentos → entrega direta pelo provedor → sincronizar progresso. Links de reprodução assinados e de duração limitada; renovação exige autorização. Não prometer revogação instantânea de URLs já emitidas nem proteção absoluta contra cópia. HLS nativo/hls.js conforme ambiente. Resoluções, bitrate, DRM e simultaneidade pendentes de validação técnica, financeira e contratual.

## 8. Identidade e Channel Gateway

Uma conta HANA para todos os canais. WhatsApp Cloud API e Telegram Bot API oficiais, adaptadores internos no NestJS inicialmente. Webhooks autenticados, idempotência, roteador determinístico de comandos, normalização de eventos, notificações. Comandos propostos: logar, continuar, assinatura, ajuda, acervo. Telegram initData validado no servidor, não confiar em dados client-side; vinculação à conta exige prova segura. WhatsApp via links, sem pressupor WebView ou acesso pleno ao aplicativo.

Login sem senha, desafios temporários, links de uso único, proteção de reenvio/tentativas e recuperação; políticas exatas em IDENTITY_AND_ACCESS. MFA administrativo proposto como controle de lançamento. Sessões revogáveis, cookies seguros quando aplicável, não permitir apropriação por número reciclado. Gateway de produção depende de cadastro/eligibilidade, templates e credenciais reais; mock local não comprova aprovação da plataforma.

## 9. Comercial e financeiro

Checkout externo ou modalidade permitida pelo canal; fornecedor financeiro ainda pendente. Webhook autenticado → inbox persistente e deduplicação → atualização transacional de assinatura/evento → entitlement → autorização de reprodução. Conciliação com provedor, tratamento de eventos fora de ordem, duplicados, atrasados, estornos, falhas e cancelamentos. Não conceder acesso por resposta de checkout no navegador. Não armazenar dados de cartão desnecessários. Regras de renovação, carência, prorrata, limites e transição contratual pendentes.

Respeitar requisitos de pagamento do Telegram para serviços digitais vendidos dentro de bots/Mini Apps e políticas dos demais canais; validar desenho comercial antes de homologar.

## 10. Jobs, eventos e observabilidade

Fila PostgreSQL (biblioteca a selecionar), worker separado, retries com backoff, idempotência, limite de concorrência, timeout, falhas definitivas e reprocessamento administrativo. Inbox de eventos externos e outbox transacional para alterações que precisam gerar efeitos assíncronos. Não pressupor entrega exatamente uma vez. Jobs: reconciliação financeira e de mídia, publicação programada, notificações, importação administrativa, limpeza de temporários. Logs estruturados com correlação, health checks, métricas e alertas mínimos. Sem dashboards analíticos avançados no MVP.

## 11. Rede e segurança

Domínio fictício hana.example: / para consumidor, /admin para backoffice, /api/v1 e /api/webhooks/{provider} encaminhados à API. CDN de mídia e assets em domínios próprios quando configurados. Traefik único ponto de entrada público HTTP/HTTPS. Redes Compose edge, application, data, egress e catalog-data; ambos os bancos, workers e painel administrativo de infraestrutura não expostos por porta pública. Controle de acesso do Backoffice em todas as operações, não só interface. Tailscale ou administração privada equivalente a validar. Segredos fora do repositório; proteção contra abuso, SSRF na ingestão remota, validação de uploads, webhooks e CSRF conforme fluxo.

## 12. Repositório e ambientes

Monorepo proposto com pnpm workspaces: apps/web, apps/api, apps/worker; packages/contracts, database, domain, integrations, ui, config, testing; infrastructure/docker, traefik, backup, monitoring, scripts; tests/integration, e2e, load; docs e .github/workflows. Estrutura é referência a validar antes da criação do código; domínio interno não deve ser empacotado no cliente. Docker builds reproduzíveis; dependências fixadas.

Fluxo obrigatório DEV local → PR → CI Actions → merge aprovado e build de release → staging → autorização → production. Ambientes isolados, integrações simuladas inicialmente e substituição por adaptadores reais. Ver DEPLOYMENT.md. Não publicar por push direto de agente nem fazer build em produção. Staging pode ser local/temporário antes de VPS dedicada; precisa estar isolado e ser acessível de forma autorizada para homologação.

## 13. Resiliência e evolução

Backups criptografados dos dois SGBDs fora da VPS, restauração conjunta e reconciliação testadas, rollback de aplicação com compatibilidade de ambos os schemas. RPO 1h/RTO 4h são propostas, não SLA medido; requerem estratégia de WAL/backup e teste. Separar banco/worker/aplicação quando carga justificar. Nenhuma garantia de capacidade sem benchmarks.

## 14. Decisões e pendências

Aprovados: Hostinger para aplicação, Bunny Stream para vídeos, arquitetura inicial centralizada como referência, frontend universal, desenvolvimento local com mocks, promoção por PR/CI/staging/production. WhatsApp Cloud API e Telegram Bot API como integrações pretendidas.

Pendentes: plano VPS e região, sistema operacional, ORM, biblioteca de jobs, gateway financeiro, contas/credenciais e elegibilidade de canais, domínios, bitrate/CDN, política de dispositivos, RPO/RTO definitivos, estratégia final de staging e armazenamento de backups. A arquitetura não constitui infraestrutura provisionada nem código implementado.
