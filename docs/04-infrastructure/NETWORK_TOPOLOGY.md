# HANA Media System — Network Topology

**ID:** INF-NET-001
**Versão:** 0.2.1
**Data:** 2026-12-11
**Status:** baseline de topologia e política de conectividade; configuração, endereços e testes pendentes de provisionamento.
**Referências:** [Infrastructure](INFRASTRUCTURE.md), [Deployment](DEPLOYMENT.md), [System Architecture](../03-engineering/SYSTEM_ARCHITECTURE.md), [Backend Architecture](../03-engineering/BACKEND_ARCHITECTURE.md), [Media Architecture](../03-engineering/MEDIA_ARCHITECTURE.md), [Identity and Access](../03-engineering/IDENTITY_AND_ACCESS.md), [Channel Gateway](../03-engineering/CHANNEL_GATEWAY.md), [Payment Architecture](../03-engineering/PAYMENT_ARCHITECTURE.md), [Platform Compatibility](../03-engineering/PLATFORM_COMPATIBILITY.md).

> **Revisão arquitetural ADR-DATA-001 (2026-12-11):** Adicionar NET-007 catalog-data, rede privada de hana-graph, API/worker e backup autorizado quando necessário. CTN-009 não participa de edge, application ou rede pública. Bolt TCP 7687 interno (Neo4j candidato); console HTTP 7474 somente administração privada quando necessário; nenhuma porta publicada na internet. PostgreSQL continua NET-003. Frontend não acessa diretamente nenhum banco. FLW-022 API->grafo e FLW-023 worker->grafo TCP 7687 internos; FLW-024 backup autorizado->grafo conforme método/edição homologados. FW-005/006/009 aplicam-se a ambos. Diagrama e inventário incluem o novo segmento; isolamento e negativos de exposição pública dos dois bancos são gate. ARQ-11 prevalece. [ARQ-11 — Knowledge Graph Architecture](../03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md).

## 1. Objetivo e invariantes

Exposição mínima, menor privilégio, segmentação por responsabilidade, configuração reproduzível e isolamento entre ambientes. Hostinger VPS única inicialmente, Docker Compose, Traefik como ingress público, PostgreSQL privado. Bunny Stream recebe upload TUS e entrega HLS diretamente ao cliente autorizado; não encaminhar bytes audiovisuais pela VPS. Somente plano de controle passa pelo HANA. Consumidores não usam VPN para acessar produto. Administração de infraestrutura privada, Backoffice de aplicação protegido por autenticação/autorização e MFA conforme ARQ-07/SECURITY. Não confundir Backoffice com Portainer, SSH, dashboard Traefik ou console de banco.

Rede interna não equivale a autenticação. Containers e operadores não são implicitamente confiáveis. Limitar exposição, verificar autorização por recurso, secrets e identidades de serviço quando aplicável. Sem alta disponibilidade inicial. Não implantar service mesh, Kubernetes, balanceador dedicado ou VPN para consumidores no MVP. Este documento não contém IPs reais, domínios adquiridos, secrets ou regras aplicadas.

## 2. Identificadores e inventário

NET-nnn identifica rede ou segmento lógico; FLW-nnn identifica fluxo autorizado; RTE-nnn identifica rota do ingress; FW-nnn identifica regra/política de firewall proposta. Não reutilizar IDs INF-01..09, RES/CTN/VOL nem IDs de domínio. Cada registro de rede deve conter ambiente, owner, participantes, portas, direção, finalidade, política de acesso, dependências e evidência. IDs não são CIDRs ou nomes de firewall.

| ID | Segmento | Natureza |
|---|---|---|
| NET-001 | edge | bridge Docker, proxy e serviços HTTP roteáveis |
| NET-002 | application | bridge privada de comunicação web/API |
| NET-003 | data | bridge interna isolada, API/worker/DB e backup local se necessário |
| NET-004 | egress | bridge com saída controlada, API/worker e backup uploader quando necessário |
| NET-005 | management | overlay privada Tailscale ou alternativa; acesso administrativo ao host |
| NET-006 | public | internet, ingress e endpoints de provedores externos |
| NET-007 | catalog-data | bridge privada de grafo, API/worker e backup quando necessário |

NET-005 não é necessariamente uma bridge Docker; NET-006 não é rede Compose. edge permite saída necessária ao proxy para DNS/ACME, não autoriza tráfego irrestrito dos demais participantes. Segmentos propostos: a configuração efetiva deve ser validada. Bridges compartilhadas permitem conectividade entre participantes, não impõem por si ACL por fluxo. NET-002, NET-003 e NET-007 podem ser internal: true, desde que fluxos necessários e resolução funcionem; não assumir que internal impede saída de container multihomed por outra rede. Para controle estrito de fluxos entre pares/portas, usar firewall/política de rede compatível com Docker e testar. NET-001/004 com egress quando necessário; restringir ou combinar redes somente se a simplificação mantiver a política.

## 3. Topologia de referência

```mermaid
flowchart TD
  U[Consumer / operator browser] -->|HTTPS 443| FW[Provider and host firewall]
  X[Meta / Telegram / payment / media webhooks] -->|HTTPS 443| FW
  FW --> T[CTN-001 Traefik]
  T -->|NET-001 HTTP| WEB[CTN-002 hana-web]
  T -->|NET-001 HTTP| API[CTN-003 hana-api]
  WEB -->|NET-002 internal API| API
  API -->|NET-003 TCP 5432| DB[(CTN-005 PostgreSQL)]
  API -->|NET-007 TCP 7687| KG[(CTN-009 Graph DB)]
  W -->|NET-007 TCP 7687| KG
  W[CTN-004 worker] -->|NET-003 TCP 5432| DB
  API -->|NET-004 HTTPS| PROVIDERS[External APIs]
  W -->|NET-004 HTTPS| PROVIDERS
  U <-->|Direct authorized HLS / TUS HTTPS| BUNNY[Bunny Stream CDN]
  API -->|HTTPS control| BUNNY
  W -->|HTTPS reconcile| BUNNY
  DB --> BK[Backup job]
  KG --> BK
  BK -->|Encrypted outbound| STORE[Independent backup storage]
  ADM[Authorized administrator] -->|NET-005 private access| HOST[Host management]
```
Bunny webhook ingress is control traffic only. Consumer HLS and operator TUS may use distinct external hostnames; browser requests protected media directly. API returns descriptor, not video proxy. Worker polls/claims persistent jobs via PostgreSQL, does not require API-to-worker HTTP. Backup reads DB via approved local connection and uploads encrypted to external storage; not a public service.

## 4. Membership and trust boundaries

| Container | Edge | Application | Data | Egress | Catalog-data | Published ports |
|---|---|---|---|---|---|
| CTN-001 hana-proxy | yes | no by default | no | via edge for ACME/DNS | no | 80/443 |
| CTN-002 hana-web | yes | yes | no | none required by core baseline; constrain edge egress | no | none |
| CTN-003 hana-api | yes | yes | yes | yes | yes | none |
| CTN-004 hana-worker | no | no by default | yes | yes | yes | none |
| CTN-005 hana-db | no | no | yes | no | no | none |
| CTN-006 backup job | no | no | if required | if upload required | if required | none |
| CTN-007 Portainer optional | no public edge | no by default | no | if needed | no | private only |
| CTN-008 monitoring optional | only if explicitly required | as needed | as needed | as needed | if required | private only |
| CTN-009 hana-graph | no | no | no | no | yes | none |

NET-001 allows proxy -> web/API. NET-002 is intended for SSR/server-to-server web -> API; since web and API also share edge, this is a logical distinction, not a hard isolation boundary. If stronger segmentation required, use dedicated ingress networks per target or explicit rules; do not claim bridge membership alone enforces direction. Web must never join data/catalog-data or use database credentials. DB not attached to public/egress. Worker no inbound public ports. API and worker need external providers; do not use privileged containers or host networking merely to simplify communication. Management overlay terminates on host, not every container. No published DB port even for dev unless loopback-bound and explicitly needed.

## 5. Ports and flow matrix

Ports are baseline proposals (Traefik 80/443, Next 3000, API 8080, PostgreSQL 5432, Neo4j candidate Bolt 7687; console 7474 private only); align Compose, service bindings, healthchecks and config. Internal ports not published, Docker DNS service names instead of static container IPs. Source/destination below describe allowed intention, not rules already installed.

| ID | Source | Destination | Protocol / port | Purpose |
|---|---|---|---|---|
| FLW-001 | internet | Traefik public | TCP 443 | application and webhooks HTTPS |
| FLW-002 | internet | Traefik public | TCP 80 | HTTPS redirect and ACME HTTP challenge if selected |
| FLW-003 | Traefik | hana-web | TCP 3000 internal | public pages, authenticated UI, admin UI |
| FLW-004 | Traefik | hana-api | TCP 8080 internal | REST and webhooks |
| FLW-005 | hana-web server | hana-api | TCP 8080 internal | SSR/data through authorized API |
| FLW-006 | hana-api | hana-db | TCP 5432 internal | domain operations |
| FLW-007 | hana-worker | hana-db | TCP 5432 internal | jobs, inbox/outbox, domain operations |
| FLW-008 | hana-api/worker | Bunny API | HTTPS 443 outbound | asset, auth, status and reconciliation |
| FLW-009 | operator browser | Bunny TUS | HTTPS 443 direct | authorized upload |
| FLW-010 | consumer browser | Bunny CDN | HTTPS 443 direct | protected HLS/MP4 as authorized |
| FLW-011 | hana-api/worker | Meta/Telegram APIs | HTTPS 443 outbound | verified channel operations |
| FLW-012 | hana-api/worker | payment provider | HTTPS 443 outbound | checkout, verified facts, reconciliation |
| FLW-013 | authorized worker | metadata provider | HTTPS 443 outbound | administrative import |
| FLW-014 | backup job | hana-db | TCP 5432 private/local | consistent backup |
| FLW-015 | backup uploader | external storage | HTTPS 443 outbound or selected secure transport | encrypted backup |
| FLW-016 | authorized operator/deploy mechanism | host | SSH TCP 22 over private network or restricted approved path | maintenance/deploy |
| FLW-017 | host/authorized containers | approved DNS resolvers | UDP/TCP 53 or configured secure DNS | resolution, Docker DNS as appropriate |
| FLW-018 | host | approved time source | UDP 123 or selected time sync | clock accuracy |
| FLW-019 | host CI/deploy | registry and approved update sources | HTTPS 443 outbound | pull immutable release and packages |
| FLW-020 | Traefik | ACME CA | HTTPS 443 outbound | certificates |
| FLW-021 | external uptime monitor | public minimal health endpoint | HTTPS 443 | availability check |
| FLW-022 | hana-api | hana-graph | TCP 7687 internal | catalog operations |
| FLW-023 | hana-worker | hana-graph | TCP 7687 internal | projection and reconciliation |
| FLW-024 | authorized backup job | hana-graph | private/local method per edition | graph backup |

Provider webhooks use FLW-001/004, not extra public ports. Browser checkout hosted by provider uses HTTPS direct; HANA never proxies card entry. Overlay Tailscale connection requirements (control plane, relay, NAT traversal/direct UDP if needed) must be confirmed and allowed narrowly during implementation; FLW-016 is logical SSH path, not complete overlay firewall config. Stateful return traffic allowed, IPv4/IPv6 both considered. Outbound restrictions cannot rely solely on static IP allowlists for dynamic SaaS; use approved DNS/egress policies, validated destinations, timeouts, credentials and SSRF controls. No arbitrary internet access for DB. Do not block legitimate DNS/ACME/registry/overlay traffic blindly.

## 6. DNS and public routing

Fictitious example domain hana.example (reserved, not real service):
| ID | Host/path | Target | Policy |
|---|---|---|---|
| RTE-001 | hana.example/* | hana-web | public catalog and authenticated FO routes |
| RTE-002 | hana.example/admin and /admin/* | hana-web | admin authentication/authorization; no public sensitive data |
| RTE-003 | hana.example/api/v1 and /api/v1/* | hana-api | auth per operation, rate limits |
| RTE-004 | hana.example/api/webhooks/whatsapp | hana-api | provider-specific verification, GET handshake if required |
| RTE-005 | hana.example/api/webhooks/telegram | hana-api | verified provider updates |
| RTE-006 | hana.example/api/webhooks/payment | hana-api | verified financial events |
| RTE-007 | hana.example/api/webhooks/media | hana-api | verification and/or authenticated reconciliation |
| RTE-008 | hana.example/healthz | minimal readiness/availability response if approved | no internals or secrets |
| RTE-009 | media.hana.example or provider hostname | Bunny CDN | signed private media policy |
| RTE-010 | assets.hana.example or provider hostname | object CDN candidate | authorized public art or protected objects |
| RTE-011 | staging.hana.example or temporary controlled host | separate staging ingress | restricted access, sandbox webhooks only |

Route priorities explicit: exact /api/v1 or segment-boundary prefix /api/v1/ and exact approved webhook paths before catch-all web. Do not route /api/v10 accidentally; unknown /api/* should return controlled 404 rather than expose internal router. Preserve prefix as contract expects; strip only explicitly configured/tested. Host validation, canonical redirect if applicable; no default router exposing unmatched Host. No routing Traefik dashboard/Portainer/DB through public catch-all. /admin being publicly reachable as login URL is distinct from exposing infrastructure administration; MFA/roles required. Optional extra access gate for administration subject to usability/security requirements.

DNS A/AAAA as supported, CNAME for provider CDN according to official setup, no fictitious IPs committed. Publish AAAA only after IPv6 firewall/TLS/route tested. TTL strategy for cutover and recovery, ownership and MFA on registrar/DNS, monitor expiry. Staging/production distinct domains and callback URLs; do not share cookies with broad Domain=.hana.example unless proven necessary and safe. Same origin web/API via relative URLs, internal SSR base URL via server config. Use HTTPS absolute canonical links for messages/QR, no internal Docker names, localhost or signed media URLs shared as permanent routes. Preserve safe return URL and reject open redirects. CORS only where cross-origin delivery/allowed client requires it; credentials not combined with wildcard origin. CDN tokens scoped to protected resources, no public origin fallback.

## 7. TLS and proxy

Traefik terminates TLS for HANA application, manages certificates via ACME or equivalent approved method. HTTP-01 candidate when public 80 available; DNS-01 alternative for wildcard/private use with narrowly scoped DNS credentials. Do not request wildcard by default. ACME state persistent and access restricted (VOL-002), backup/recovery or reissuance plan. Staging ACME CA for setup tests when appropriate, avoid rate limits; real trusted cert for external platform callbacks. Certificate renewals monitored, time synced, TLS settings and HSTS after verifying all relevant HTTPS endpoints; do not enable includeSubDomains/preload indiscriminately. TLS for external APIs/storage/CDN, validate certs, never disable verification to fix compatibility. Internal HTTP on isolated same-host networks is initial tradeoff; if crossing hosts/trust boundary, private transport + TLS or authenticated encryption as required, DB TLS when appropriate. Internal network is not security proof.

Proxy policy: explicit routes, request/body size limits appropriate to JSON/webhooks/metadata (no video uploads through production proxy), timeouts, rate limiting differentiated by login/webhooks/catalog/admin, connection limits and safe headers. Do not drop legitimate provider retry bursts; verify signature on raw body when required and preserve payload bytes. Forwarded headers accepted only from trusted configured proxy; strip/overwrite untrusted client values; API trust proxy configured for actual chain, not arbitrary IP spoofing. Request correlation IDs validated/generated; do not log query tokens, OTP, initData or sensitive headers. No secrets in labels. Traefik file provider preferred candidate for minimal socket exposure; if Docker provider selected, explicitly opt-in routing (exposedByDefault false or equivalent), network selection and constrained socket access; read-only socket mount alone not protection. Dashboard disabled or private authenticated. Verify actual version-specific settings during implementation, not copy untested config.

## 8. Firewall and private management

| ID | Policy | Intent |
|---|---|---|
| FW-001 | Default deny unsolicited inbound | provider firewall + host effective rules |
| FW-002 | Allow public TCP 443 | Traefik only |
| FW-003 | Allow public TCP 80 | redirect/ACME only as needed |
| FW-004 | SSH private overlay preferred | authorized operators and deploy identity only |
| FW-005 | Block public DB/API/web internal ports | 5432/7687/7474/8080/3000 and other unpublished ports |
| FW-006 | Block public infrastructure consoles | Portainer, Traefik dashboard, metrics, Docker API |
| FW-007 | Stateful established/related + essential network control | return traffic and necessary ICMP/IPv6 without broad exposure |
| FW-008 | Egress policy by role | approved external API/DNS/registry/time/backup needs |
| FW-009 | Separate environments | no staging -> prod DB/admin access by default |

Docker published ports may bypass assumptions about host firewall/UFW; validate actual packet path and configure Docker-compatible filtering (e.g. DOCKER-USER where applicable to iptables backend, equivalent supported mechanism otherwise), do not rely solely on one generic command. Test from independent network and IPv6 if enabled. No broad 0.0.0.0 bindings for internal containers via ports. Use expose/internal listening only as needed; expose metadata itself is not firewall. Host firewall changes require validated emergency access and rollback to avoid lockout.

Tailscale candidate: tailnet ACL/grants least privilege, individual operator/device identity, MFA at identity provider, device removal, key expiry and review. Validate overlay connectivity before disabling public SSH. SSH keys only, no root/password login for routine access, deployment identity limited to approved actions; Docker group/root-equivalent access explicitly controlled. Private access to Portainer/dashboard/DB tools via tunnel or management binding, authenticated and audited, not publicly exposed. Temporary restricted emergency SSH path or Hostinger console with strong credentials and procedure; no permanent broad exception. CI deploy connectivity still to select: approved overlay runner, restricted SSH or pull-based mechanism; no arbitrary PR runner with production credentials, never expose admin ports merely for CI convenience. See DEPLOYMENT and SECURITY. No secret keys/IPs of real host in public repository.

## 9. Environment isolation and local networks

| Environment | Network boundary | Ingress / egress |
|---|---|---|
| DEV | local Compose project/network/volume | bind web/DB debugging to loopback by default; mocks |
| CI | ephemeral job/project | no production network or secrets |
| Staging | dedicated Compose project and ideally separate host | controlled HTTPS; provider sandbox callbacks; restricted admin |
| Production | dedicated project, credentials and data | public 80/443 only for app, private management |

No shared Docker network, DB, volume, broker, credentials, bot, merchant, Bunny library or callback secret between staging and prod. Same physical VPS staging only after capacity/risk review; Compose namespaces do not protect against privileged host compromise. Avoid staging publicly indexed; auth/access restrictions with exact webhook exceptions verified, not bypass whole app; robots noindex not access control. Local fixtures HLS/MP4 served by authorized HTTP endpoint accessible from browser (localhost or explicit LAN test host), no raw disk path or internal container DNS in client. LAN testing only with explicit access, firewall and synthetic data. Tunnels for webhook dev tests temporary and restricted; no production keys. Project networks named per environment; select nonoverlapping CIDRs only if static addressing required, verify collisions with LAN/VPN/overlay before assigning. Prefer Docker service discovery, do not hardcode IPs. Never route staging to production API inadvertently via bundled public config.

## 10. External integrations and data flows

Bunny: backend control API keys server-side, direct TUS authorized descriptor to operator, direct HLS protected manifest/variants/segments to consumer; CORS/allowed origin and token auth tested, no media through Traefik. Browser gets only scoped temporary credential. External media URLs not persisted as user-facing permanent links. Images/assets via chosen object/CDN policy. Origin IP binding not default; revocation limited by token TTL.

Meta/Telegram/payment: inbound HTTPS exact routes, webhook verification specific to provider, inbox persisted before ACK, worker processing and outbound API over TLS. IP allowlists supplementary only if provider publishes stable supported ranges; not substitute for signatures/verification. Telegram Mini App initData validated server-side, not network identity. Provider callback can arrive from public internet; route does not require consumer cookie, but must authenticate provider and validate events. Outgoing checkout and channel links use validated destinations. TVmaze import server-side with rate limits, no arbitrary URL proxy. Remote ingestion SSRF: validate scheme/host/port, resolve and verify addresses including redirects, block private/loopback/link-local/cloud metadata/internal hostnames, DNS rebinding protections, bounded sizes/timeouts; not expose network fetch as open proxy. Backup egress encrypted, separate credential scoped to required objects, recovery tested.

## 11. Operational observability

Minimal public health response without internal hostnames, DB details or build secrets; readiness/metrics detailed private. Monitor external HTTPS availability, DNS resolution, cert expiry, proxy errors/latency/connection limits, network throughput and drops, provider timeout/rate limit, webhook ACK/backlog, egress cost, suspicious port exposure, SSH/overlay access and backup upload. Logs structured correlation with redaction; no raw signed URL/query/token/PII. Network incident: identify DNS/TLS/firewall/proxy/app/provider layer, avoid blindly reopening ports; temporary rule with owner/reason/expiry and audit, reconcile configuration in Git. Keep service availability monitoring external to VPS. Alert thresholds and tools in PERFORMANCE_BUDGET/SECURITY. No public metrics/dashboard requirement.

## 12. Validation and acceptance

Before production:
- Verify public DNS/TLS and redirect, valid cert and renewal procedure; IPv4/IPv6 separately where enabled.
- External authorized exposure check: 80/443 intended; SSH not broadly public, 5432/3000/8080 and infrastructure consoles inaccessible. Check actual Docker/firewall behavior, not only compose file.
- Verify positive flows proxy->web/API, web server->API, API/worker->DB, authorized provider outbound, backup external. Verify negatives web->either DB, public->either DB/worker/console, staging->prod DB and disallowed ingress. Where shared bridges permit lateral paths, either enforce required isolation or explicitly record accepted risk; don't claim deny without test.
- Verify route boundaries, unknown host/path, webhook verification, raw body, body limits, forwarded-header spoofing, CORS/CSRF as applicable.
- Browser network trace demonstrates HLS/TUS direct to Bunny, signed resources protected, no bytes through VPS. Test denied segments/variants and no public origin fallback.
- Verify admin private access, revoke operator/device, emergency console and firewall rollback; test CI deploy identity separately, no production access from untrusted PR.
- Verify environment isolation, callback URLs, secret segregation, staging access and absence of mocks in production.
- Test DNS/provider outage, restart proxy/host, certificate renewal in isolated environment, restoration and release rollback. No destructive testing against production or third-party infrastructure without authorization.

Evidence: commit/digest, environment, network config revision, flow ID, expected/actual, date and redacted results; statuses NOT_TESTED/PASS/FAIL/BLOCKED. None tested here. Gate requires documented exceptions and approval; no unsupported public exposure accepted silently.

## 13. Decisions and pending work

Consolidated: Hostinger+Bunny, Traefik/Compose reference, direct media traffic, PostgreSQL private, API/worker separated, isolated environments and controlled CI/staging/production promotion. Proposed: NET/FLW/RTE/FW IDs, six logical internal/management segments plus public, port 8080 API and 3000 web, domain/path examples, file provider preference, Tailscale, egress policy and firewall design. Pending: real domain/DNS, VPS region/OS, IP/IPv6, actual Compose network layout and CIDRs if necessary, TLS challenge, firewall backend and rules, overlay eligibility/ACL, deploy access, backup destination, provider hostnames/callbacks, metrics/alerts and test evidence. No domain, firewall, VPN, route, certificate, server or container was configured by this document. Next SECURITY.md details threat model, authentication, secrets, hardening, privacy and security gates.
