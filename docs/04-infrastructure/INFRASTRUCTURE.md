# HANA Media System — Infrastructure Architecture

**ID:** INF-ARC-001
**Versão:** 0.2.1
**Data:** 2026-12-11
**Status:** baseline de infraestrutura; dimensionamento e escolhas operacionais propostos, não provisionados.
**Referências:** [MVP Scope](../01-product/MVP_SCOPE.md), [System Architecture](../03-engineering/SYSTEM_ARCHITECTURE.md), [Backend Architecture](../03-engineering/BACKEND_ARCHITECTURE.md), [Data Architecture](../03-engineering/DATA_ARCHITECTURE.md), [Media Architecture](../03-engineering/MEDIA_ARCHITECTURE.md), [Platform Compatibility](../03-engineering/PLATFORM_COMPATIBILITY.md), [Deployment](DEPLOYMENT.md).

> **Revisão arquitetural ADR-DATA-001 (2026-12-11):** ADR-DATA-001 adiciona CTN-009 hana-graph, VOL-008 hana-graph-data, NET-007 catalog-data e backup externo de ambos. Seis containers centrais, não cinco. Neo4j Community candidato, sem compra ou provisionamento. Co-localização inicial permitida; o sizing e os diagramas abaixo incorporam os dois bancos. Nova hipótese 4 vCPU/16 GB: OS/Docker 1.5, proxy .25, web 1, API 1.5, worker 1, SQL 3, grafo 4 e reserva 3.75 GiB. Avaliar disco, heap/page cache/native, I/O compartilhado e backup; 8 GB apenas piloto pequeno após teste. Escala de 500 mil obras e 300–350 mil streams é cenário extremo a testar por etapas, não capacidade da VPS inicial. DEV/CI/staging/prod com volumes, credenciais e migrations dos dois bancos isolados. ARQ-11 prevalece. [ARQ-11 — Knowledge Graph Architecture](../03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md).

## 1. Objetivo e restrições

Infraestrutura mínima, economicamente sustentável, reproduzível e evolutiva. Hostinger para aplicação, Bunny Stream para vídeo, aprovados. VPS única inicialmente, Linux e Docker Compose como referência. Next.js Front Office/Backoffice, NestJS API monólito modular, worker separado e PostgreSQL. Não confundir capacidades INF-01 a INF-09 de MVP_SCOPE com IDs de documentos ou recursos. Infraestrutura sustenta os três núcleos do MVP, universo Doramas e Single Pass; não dimensionar por funcionalidades futuras. Repositório como fonte canônica, configuração versionada sem segredos, ambientes segregados. Vídeo direto cliente/CDN e upload direto ao provedor; sem transcoding de acervo na VPS, sem arquivos de vídeo no PostgreSQL. Não implantar Redis, MongoDB, Elasticsearch, RabbitMQ, Kafka, Kubernetes ou servidor de IA dedicado sem gargalo demonstrado. Não há HA inicial; VPS é ponto único de falha. Backup e recuperação não equivalem a alta disponibilidade.

## 2. Inventário de capacidades e recursos

IDs de recurso propostos, distintos de INF-01..09 e dos documentos INF-ARC/INF-DEP:
| ID | Recurso | Responsabilidade | Situação |
|---|---|---|---|
| RES-001 | DEV local | execução e testes com fixtures/mocks | a preparar |
| RES-002 | GitHub repository | código, docs e governança | repositório existe |
| RES-003 | GitHub Actions | CI, build e promoção | a configurar |
| RES-004 | OCI registry (GHCR candidato) | imagens imutáveis por digest | a configurar |
| RES-005 | Staging | ambiente isolado e homologação | host a decidir |
| RES-006 | Hostinger production VPS | plano de controle | a contratar |
| RES-007 | Bunny Stream | vídeo, transcodificação, CDN | fornecedor escolhido, conta/configuração pendentes |
| RES-008 | Object storage/CDN | imagens e objetos autorizados, Bunny Storage candidato | a dimensionar |
| RES-009 | Backup storage externo | cópias criptografadas/recuperação | a selecionar |
| RES-010 | DNS/domínio/TLS | entrada pública e certificados | domínio a selecionar |
| RES-011 | Administração privada | Tailscale ou alternativa privada | a validar |
| RES-012 | Provedores de comunicação/pagamento/metadados | APIs externas | elegibilidade e contratos pendentes |
| RES-013 | Banco de grafos | Catálogo descritivo e conhecimento | Neo4j candidato, a configurar |

Um recurso lógico pode compartilhar host físico quando risco e capacidade permitirem, mas ambiente não compartilha credenciais, DB, volumes ou filas. Não considerar recurso criado pela simples presença no inventário. Cada recurso deve ter owner, ambiente, configuração versionada, dependências, custo/renovação, exposição, backup, evidências e runbook quando provisionado. Não registrar credenciais nem identificadores sensíveis em repo público.

## 3. Topologia física inicial

```mermaid
flowchart TD
  DEV[Developer / agents local] --> GH[GitHub PR and CI]
  GH --> REG[OCI registry / immutable images]
  REG --> STG[Isolated staging]
  STG -->|approved same digests| PROD
  U[Web / PWA / Telegram / WhatsApp browser] --> PROXY
  subgraph PROD[Hostinger VPS]
    PROXY[hana-proxy / Traefik] --> WEB[hana-web / Next.js]
    PROXY --> API[hana-api / NestJS]
    WEB --> API
    API --> DB[(hana-db / PostgreSQL)]
    API --> KG[(hana-graph / Graph DB)]
    WORKER --> KG
    WORKER[hana-worker] --> DB
  end
  U <-->|Authorized HLS / TUS direct| BUNNY[Bunny Stream / CDN]
  API --> BUNNY
  WORKER --> BUNNY
  API --> EXT[Meta / Telegram / Payment]
  WORKER --> EXT
  WORKER --> META[TVmaze]
  DB --> BACKUP[External encrypted backups]
  KG --> BACKUP
  ADMIN[Authorized operator] -->|private administration| PROD
```
Traefik único ingress público de aplicação, HTTP redirecionado a HTTPS. DB/worker/infra admin não publicam portas externas. API/worker consomem APIs externas via egress HTTPS controlado conforme necessidade. Frontend SSR acessa API interna autorizada; browser usa /api/v1 same-origin. Bunny entrega e recebe mídia diretamente de browser autorizado. Diagrama não representa ligações físicas já existentes. NETWORK_TOPOLOGY detalha redes, portas, DNS, firewall e fluxos.

## 4. Servidor inicial e sizing

Hipótese de referência: 4 vCPU/16 GiB (Hostinger KVM 4 ou equivalente, confirmar oferta vigente). 8 GB somente piloto pequeno após teste, não baseline produtiva. Região Brasil ou próxima do público conforme disponibilidade, latência, custo, condições de CPU e rede; não pressupor localização ou preço vigente. VPS compartilhada/virtualizada pode ter limites de CPU sustentada, I/O e tráfego; verificar documentação/plano e medir. Não inferir capacidade de assinantes pelo número de vCPU. CPU de vídeo fica na Bunny; tráfego de aplicação e DB continua na Hostinger. Assinantes cadastrados, usuários ativos simultâneos, streams concorrentes, requests/s e jobs/s são grandezas distintas.

Orçamento ilustrativo de memória em GiB para host de 16 GiB:
| Componente | Envelope inicial GiB |
|---|---:|
| OS + Docker | 1.50 |
| Traefik | 0.25 |
| Next.js | 1.00 |
| NestJS API | 1.50 |
| Worker | 1.00 |
| PostgreSQL | 3.00 |
| Grafo (heap + page cache + memória nativa) | 4.00 |
| Reserva/variação/cache | 3.75 |
| Total | 16.00 |

Não são limites Docker definitivos nem medições; contabilizar memória de processos, page cache, shared buffers, conexões, work_mem concorrente, build inexistente em produção, agentes opcionais, backup e picos. Limites/hard caps a estabelecer após load/soak; evitar OOM e swap thrashing. Node heap não equivale a RSS total; memória PostgreSQL depende de workload. Swap pequeno como proteção eventual conforme política Linux, não substituto de RAM. CPU: priorizar API/DB e preservar responsividade; limitar concorrência do worker e agendar operações pesadas. Não reservar 2 vCPU independentes a cada container. Se staging no mesmo host, recalcular capacidade conjunta, não assumir esta tabela suficiente; preferir staging local/temporário isolado ou VPS separada para carga real. Não rodar CI builds ou transcodificação no host produtivo.

## 5. Sistema operacional e runtime

Linux Debian estável ou Ubuntu LTS candidato; selecionar versão suportada, imagem oficial e ciclo de patches antes do provisionamento. Docker Engine e Compose plugin em versões compatíveis fixadas/documentadas, OCI images minimalistas e não-root quando possível. Timezone de logs UTC, NTP sincronizado, calendário comercial/agenda explícito na aplicação. Host com pacotes mínimos, SSH por chave, acesso privado preferencial, firewall e hardening conforme SECURITY. Atualizações de segurança planejadas, reinícios com janela e rollback/runbook; não aplicar upgrade destrutivo automático sem estratégia. Não instalar banco/Node diretamente no host por conveniência quando Compose é fonte de execução. Tailscale como opção de administração, validar ACL, acesso e mecanismo de emergência fora da rede privada. Portainer opcional, privado, sem alterações manuais de stack que divergem do Git. Acesso ao Docker socket equivale a privilégio elevado; não expor API/socket pela rede pública. Se Traefik usar Docker provider, minimizar acesso ao socket, usar file provider ou socket proxy restrito quando adequado; montagem read-only sozinha não é isolamento suficiente.

## 6. Inventário de executáveis e containers

IDs CTN propostos, não IDs de capacidade:
| ID | Nome | Runtime | Responsabilidade | Persistência |
|---|---|---|---|---|
| CTN-001 | hana-proxy | Traefik | TLS, rotas, limites de entrada | ACME/cert state quando aplicável |
| CTN-002 | hana-web | Next.js standalone ou equivalente | FO/BO/SSR e assets app | efêmera/cache controlado |
| CTN-003 | hana-api | NestJS Node.js | REST, webhooks, domínios, gateways | PostgreSQL + grafo |
| CTN-004 | hana-worker | Node.js/NestJS | jobs, reconciliação, publicação, envio | PostgreSQL + grafo |
| CTN-005 | hana-db | PostgreSQL | dados transacionais, refs, inbox/outbox e fila | volume dedicado |
| CTN-006 | hana-backup | job/host/container opcional | backup, upload externo, verificações | spool limitado e externo |
| CTN-007 | hana-portainer | opcional | administração privada | volume próprio |
| CTN-008 | monitoring | opcional, ferramenta a selecionar | métricas/alertas mínimos | retenção limitada |
| CTN-009 | hana-graph | Neo4j candidato | grafo canônico de catálogo | volume dedicado |

Seis containers centrais, não 21 serviços de domínio. Backup é capacidade obrigatória para produção, implementação pode ser job de host/container; não confundir opcionalidade do container com opcionalidade do backup. Portainer e stack de métricas completos não são requisitos de lançamento. API e worker reutilizam módulos server-only, builds separados ou mesma base quando justificado; não executar scheduler duplicado sem coordenação. Migração como tarefa one-shot do release, credencial dedicada, não serviço permanente nem tarefa executada simultaneamente por réplicas. Docker restart policy controlada, graceful shutdown, healthchecks e dependências com retry; depends_on não garante disponibilidade contínua. Liveness distingue processo vivo de readiness dependências essenciais. Worker heartbeat/lease e backlog; DB readiness mais teste funcional/migration compatibility; não considerar HTTP 200 prova de jornada íntegra.

## 7. Storage e volumes

O disco será escolhido por benchmark dos stores SQL/grafo, índices, logs transacionais/WAL, imagens, spool de backup e reserva. Exemplo exclusivamente ilustrativo para 200 GB utilizáveis:
| Categoria | Envelope indicativo GB |
|---|---:|
| OS e runtime | 15 |
| Imagens/releases | 20 |
| PostgreSQL e WAL | 40 |
| Grafo, índices e transaction logs | 50 |
| Logs/métricas | 10 |
| Temporários/spool | 5 |
| Reserva livre | 60 |
| Total | 200 |
Não é garantia de capacidade para 500 mil obras, nem confirmação do disco ofertado.

WAL pode crescer por falha de archiving/replication slot/transação longa; monitorar espaço e crescimento, não apagar WAL manualmente. Docker images/cache, logs e volumes também ocupam disco. Retenção/rotação bounded, limpeza segura de imagens sem remover release de rollback necessário, nunca docker system prune indiscriminado em produção. Spool de backup não é cópia independente; enviar ao destino externo, verificar, limpar conforme política. Se backup excede spool, usar streaming seguro ou recurso dedicado. Não preencher disco com arquivos mestres. Monitorar inodes, I/O e espaço livre; aumentar disco/mover DB antes de saturação.

| ID | Volume/recurso | Ambiente | Regra |
|---|---|---|---|
| VOL-001 | hana-db-data | todos, isolados | dados PostgreSQL persistentes, backup consistente |
| VOL-002 | hana-proxy-state | staging/prod separados | certificados/estado ACME protegido |
| VOL-003 | .local/media | DEV/CI/staging mock | fixtures, source/staging/published, fora do Git |
| VOL-004 | .local/channel-outbox | DEV/teste | mensagens sintéticas, retenção/reset seguro |
| VOL-005 | backup-spool | se necessário | temporário criptografado, quota, cleanup |
| VOL-006 | portainer-data | se habilitado | privado, configuração rastreável |
| VOL-007 | monitoring-data | se necessário | retenção e limites explícitos |
| VOL-008 | hana-graph-data | todos, isolados | dados do grafo, backup independente |

Volumes não são backups. Compose down -v e reset proibidos em produção sem procedimento destrutivo autorizado. Não montar pasta de desenvolvimento/host root/Docker socket em containers de aplicação. Mounts read-only quando possível; ownership e permissões mínimas. Configuração por ambiente; credenciais fora da imagem e do Git, sem segredos em build args. Bunny Stream para vídeos; Bunny Storage/CDN candidato para artes/objetos autorizados, validar acesso e custo; backup externo independente de VPS e preferencialmente de mesma credencial/conta do provedor de mídia. Masters conforme direitos e política de DR. Não colocar original permanente em VPS nem presumir redundância de storage como backup.

## 8. Redes e exposição

Redes Compose propostas edge, application, data, egress e catalog-data. Grafo somente catalog-data, acessado por API/worker e backup autorizado. Proxy edge e application quando necessário; web/API conectadas conforme fluxo; DB somente data; API/worker conectam data; worker sem ingress público. Rede data sem egress direto se compatível com backup/operabilidade, serviços com egress necessário usam rede própria; não confundir internal network com firewall absoluto. Publicar apenas 80/443 para aplicação, acesso SSH/infra privado preferencial ou restrito de emergência. Não publicar 5432, 7687, 7474, portas internas Node, Portainer ou dashboard Traefik. Docker port publishing pode contornar regras de firewall do host; testar a exposição efetiva externamente e aplicar política em cadeia apropriada/firewall do provedor. DNS e domínio fictício hana.example, /admin, /api/v1, /api/webhooks/*; domínios reais e CDN a decidir. TLS e headers conforme SECURITY. Não criar VPN entre dispositivos consumidores e HANA. NETWORK_TOPOLOGY detalha matriz de origem/destino, portas e trust boundaries.

## 9. Ambientes e configuração

| Ambiente | Finalidade | Provedores/dados |
|---|---|---|
| DEV | desenvolvimento local, hot reload e Gallery | mocks, fixtures, PG local |
| CI | testes/build reproduzíveis | PG efêmero, fixtures, sem secrets produtivos |
| Staging | homologar mesmos digests de release | dados sintéticos, mocks ou sandbox isolado |
| Production | operação comercial autorizada | provedores reais homologados, dados reais mínimos |

Separar Compose project names, redes, volumes, DB, credenciais, domínios, bot/número, bibliotecas Bunny, merchant e filas. Staging local/temporário inicialmente, VPS separada se necessidade; compartilhamento físico é hipótese com risco de competição de recursos e acesso, exige quota e isolamento. Nunca usar produção como staging, nem utilizar dump real em teste sem base/autorização e anonimização apropriada. Não confundir mock de serviço externo com bypass de negócio; produção falha fechada se adapter habilitado mockado. Variáveis propostas APP_ENV, DATABASE_URL, GRAPH_URI, GRAPH_USER, GRAPH_PASSWORD, MEDIA_PROVIDER, WHATSAPP_PROVIDER, TELEGRAM_PROVIDER, PAYMENT_PROVIDER, METADATA_PROVIDER, MEDIA_LOCAL_ROOT conforme DEPLOYMENT. Config schema validado no boot, .env.example sem valores secretos, configuração server-side e public runtime segura separadas. NEXT_PUBLIC_* pode ser incorporada ao bundle; evitar rebuild por ambiente, preferir mesma origem e runtime config não secreta. Segredos reais em mecanismo de deploy/host com permissões restritas, rotacionáveis. Domínios/API versions e configuração rastreáveis em release manifest sem segredos.

## 10. Repositório e execução

Estrutura proposta, alinhada aos documentos anteriores (padronizar infra/ versus infrastructure/ no EP-00; ambos apareceram como propostas, não criar duas árvores):
```text
infra/
  docker/
  traefik/
  scripts/
  backup/
  monitoring/
compose.yaml
compose.dev.yaml
compose.staging.yaml
compose.prod.yaml
.env.example
.github/workflows/
```
Dockerfiles multi-stage, lockfile e base versionados, builds reproduzíveis tanto quanto possível, artefatos OCI por digest, SBOM/scan conforme política; imagens não contêm dev secrets ou fixtures volumosas. Registry GHCR candidato. Traefik, PostgreSQL e SGBD de grafos versões fixadas e upgrade deliberado. DEV pode rodar serviços com hot reload, sem exigir credencial Bunny/Meta/pagamento. Production usa imagens construídas por CI a partir do commit aprovado, nunca build no servidor. Promover mesmos digests homologados, migração única, smoke/health e rollback compatível. DEPLOYMENT é referência de release. Não alterar produção diretamente pelo Portainer/SSH como rotina; ação de emergência auditada e reconciliada no repositório.

## 11. Observabilidade e administração

MVP: health/readiness, logs JSON estruturados e correlation IDs, métricas de host (CPU, load, steal/limites se observáveis, RAM/RSS, swap, disco, I/O, rede), container restarts/OOM, API p95/p99/erro, DB conexões/locks/latência/WAL/backup, job backlog e idade, integrações falhas/retry, TLS expiry, Bunny QoE/bytes faturados, pagamento/conciliação. Ferramentas leves inicialmente (logs Docker com rotação, métricas nativas/agent e monitor externo de uptime), stack Prometheus/Grafana opcional se justificar; não instalar BI/analytics dashboard como requisito. Monitor externo permite detectar VPS inteira indisponível. Alertas acionáveis com owner, runbook e níveis; thresholds finais após benchmark. Não enviar segredos, OTP, tokens ou PII desnecessária para logging externo. Retenção e acesso conforme SECURITY. Ações operacionais privadas, conta individual/chave/MFA quando disponível; registrar incidentes e mudanças. Não expor endpoints de métricas detalhadas publicamente.

## 12. Dimensionamento de carga e evolução

Não declarar quantidade de assinantes suportada sem medir. Modelar cargas distintas: visitantes/navegação, autenticação, playback authorizations/renewals, sync progresso, busca local, backoffice, jobs e webhooks, ingestão de controle (não bytes de vídeo). Exemplo ilustrativo: 500 streams ativos e sync a cada 30s -> ~16.7 atualizações/s médias, além de picos, retries e outras requisições; jitter/batching quando adequado, não inferir capacidade a partir disso. Testar cenários graduais e combinação de carga, burst, soak, indisponibilidade e recuperação. Usar dados sintéticos representativos, CDN carga separada; teste local/staging não prova produção. Não fazer testes agressivos contra serviços externos sem autorização. PERFORMANCE_BUDGET detalha objetivos e métodos.

| Estágio | Infraestrutura | Gatilho |
|---|---|---|
| I | VPS única + Bunny + backup externo | MVP/piloto |
| II | upgrade vertical CPU/RAM/disco | saturação persistente medida e custo favorável |
| III | separar DB ou worker conforme gargalo | contenção/risco ou necessidade de isolamento observada |
| IV | réplicas web/API, balanceador, DB HA/backup adequado | disponibilidade/carga/receita justificam |
| V | otimizações especializadas, cache/broker/busca | gargalo comprovado e benefício superior à complexidade |

Não escalonar por regra de 100/500/1000 assinantes arbitrária. Indicadores preliminares de investigação (não gatilhos automáticos/SLA): CPU sustentada elevada, RAM livre/reserva insuficiente ou OOM, disco acima de ~70–80% com tendência de crescimento, DB pool/locks, latência de jornadas acima do orçamento, atraso de jobs e impacto no usuário. Definir janela, baseline, tolerância e teste antes de agir. Primeiro otimizar consulta/índice, concorrência, cache apropriado, limites e código; upgrade vertical quando recurso realmente insuficiente; separar serviços por necessidade, não modismo. Separar DB exige rede privada, latência, credenciais, migração, backup e teste; não expor porta pública. API/worker stateless fora de PostgreSQL e grafo, locks/lease e sessão centralizada permitem evolução, não garantem escala horizontal automática. CDN dimensiona independentemente, respeitar tarifas e limites.

## 13. Custos e sustentabilidade

Hostinger + Bunny selecionados, plano/região/preço e contrato vigentes não confirmados nesta revisão. Inventariar VPS (promoção vs renovação, prazo, impostos), domínio, backup externo, storage de imagens, Bunny storage/output/original/replicação/transfer por região/tier e extras, mensageria/OTP, pagamento, licenciamento e operação. Câmbio e preços datados e reconciliados com fatura; não fixar valores antigos como cotação. Separar fixos/variáveis e staging temporário/recorrente. Não duplicar tráfego de vídeo como custo VPS quando entrega direta; controlar transferência de app, uploads de metadados/imagens e egress backup. Avaliar custo de retenção de masters, backup e restore. Single Pass R$9,90 exige medir margem por perfil de consumo; receita bruta não é lucro. Ver MEDIA_ARCHITECTURE/PAYMENT_ARCHITECTURE. Não economizar eliminando backup, segurança ou direito de conteúdo. Nenhum serviço pago contratado por este documento.

## 14. Continuidade e riscos

VPS única: falha de host/disco/rede, manutenção, corrupção, erro de deploy, credential compromise, DNS/TLS, saturação e indisponibilidade de provedor. Backups criptografados fora da VPS, política de RPO 1h/RTO 4h preliminar (não SLA); exige WAL/backup frequente e restauração comprovada. Snapshot do host, volume e replica não substituem backup lógico/físico consistente e independente. Restore dos dois bancos coordenado com replay/reconciliação; recuperação de mídia separada; reconciliar efeitos externos (pagamento, Bunny, jobs/outbox) após recuperação. Proteger acesso de emergência, secrets e DNS, não depender de um único token/canal. DISASTER_RECOVERY definirá runbook, responsabilidades, testes e limites. Rollback de app só com compatibilidade de schema, não down migration destrutiva. Não prometer continuidade automática do player se API indisponível; tokens válidos podem funcionar até expiração, renovação exige controle. Sem HA inicial explicitamente aceito como risco de arquitetura de referência, reavaliar antes do lançamento.

## 15. Provisionamento e critérios de aceite

Sequência proposta:
1. EP-00: escolher versões Linux/runtime e Compose local, monorepo, fixtures, DB descartável, CI e registry; não contratar produção cedo.
2. EP-01/02: web e player local, medir baseline.
3. EP-03/04: API/worker/DB e integrações mockadas, migrações, testes de carga e integridade.
4. EP-05: staging isolado, DNS/TLS, Bunny/canais/pagamento sandbox real, configuração e segurança.
5. EP-06: teste de carga/soak, exposição de portas, backup/restore, release rollback, custo e capacidade; escolher plano/região efetivos, verificar contrato.
6. EP-07: provisionar/promover produção, smoke, monitoramento/alertas, runbooks, operação autorizada.

Gate antes de produção: inventário atualizado e owner, host/configuração rastreáveis, versões/credenciais separadas, apenas ingress permitido, health/readiness, imagens por digest, migração segura, capacidade medida com reserva, backup externo restaurado em teste, alertas externos, TLS e segurança, provedores homologados, direitos e pagamento válidos. Testar restart de container/host, falta de disco/quota em ambiente isolado, perda de worker, deploy/rollback, isolamento de ambientes, ausência de mocks, falha externa e recuperação. Não realizar teste destrutivo em produção. Registrar evidência commit/build, ambiente, hardware, carga, resultados, riscos e ação.

## 16. Decisões e pendências

Consolidado: Hostinger+Bunny, monólito modular, seis containers principais, PostgreSQL + grafo, Compose/Traefik referência, DEV mock, promoção PR/CI/staging/production e backup externo. Propostos: RES/CTN/VOL IDs, 4 vCPU/16 GiB como sizing inicial, orçamento de memória/disco, Linux Debian/Ubuntu LTS, GHCR, Tailscale, Portainer opcional e monitoramento leve. Pendentes: oferta/plano/região reais, OS/versões, domínio, host de staging, registry, credenciais, storage de objetos/backup, limites Docker/DB/worker, métricas/alertas, RPO/RTO, orçamento e capacidade. Resolver por evidência, não considerar esta baseline infraestrutura já provisionada. Próximos documentos NETWORK_TOPOLOGY, SECURITY, PERFORMANCE_BUDGET e DISASTER_RECOVERY; DEPLOYMENT já registrado. Nenhum servidor, container, domínio, conta paga, credencial ou benchmark foi criado por este documento.
