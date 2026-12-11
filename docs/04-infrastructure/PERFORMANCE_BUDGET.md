# HANA Media System — Performance Budget

**ID:** INF-PERF-001
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** hipóteses, metas e protocolo de homologação; nenhum benchmark executado.
**Referências:** [Infrastructure](INFRASTRUCTURE.md), [Network Topology](NETWORK_TOPOLOGY.md), [Security](SECURITY.md), [Deployment](DEPLOYMENT.md), [Knowledge Graph Architecture](../03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md), [Data Architecture](../03-engineering/DATA_ARCHITECTURE.md), [Media Architecture](../03-engineering/MEDIA_ARCHITECTURE.md), [Platform Compatibility](../03-engineering/PLATFORM_COMPATIBILITY.md), [Design System](../02-design/DESIGN_SYSTEM.md).

## 1. Objetivo e critérios
Controlar desempenho por jornada, recurso e perfil de carga, não por quantidade nominal de assinantes. Separar plano de controle (Hostinger: web/API/worker/PostgreSQL/grafo) e mídia (Bunny CDN). ADR-DATA-001: grafo autoridade descritiva; PostgreSQL transacional; projeções seletivas. Seis containers iniciais, 4 vCPU/16 GiB hipótese, não capacidade homologada. Co-localização de ambos bancos inicial; sem HA. Sem Redis/broker/cluster por antecipação. Metas PERF-nnn propostas, cenários LT-nnn e evidências vinculadas a commit/digest. Metas não constituem SLA contratual ou capacidade garantida. Não alterar direitos, consistência financeira ou segurança para passar benchmark.

## 2. Orçamento de experiência
| ID | Indicador | Meta inicial proposta | Condição |
|---|---|---|---|
| PERF-001 | LCP p75 | <=2.5 s | mobile/desktop, jornada e rede representativas |
| PERF-002 | INP p75 | <=200 ms | interação real; aspiracional <=100 ms |
| PERF-003 | CLS p75 | <=0.1 | layout estável |
| PERF-004 | motion | alvo 60 fps | dispositivo de referência, fallback reduced motion |
| PERF-005 | tempo até primeiro frame p95 | <=4 s | rede estável representativa e mídia autorizada, medir cold/warm |
| PERF-006 | rebuffer ratio | <=1% do tempo de reprodução + stall | medir agregado e distribuição por plataforma/rede |
| PERF-007 | falha de início | <1% de tentativas elegíveis | separar erro de autorização, rede e engine |
| PERF-008 | retomada | erro de posição <=30s após interrupção abrupta em conexão saudável | sync 15–30s; não garantia offline |

Core Web Vitals metas de referência em campo p75, segmentadas por mobile/desktop, laboratório complementa. PERF-005/006/007 são hipóteses de QoE, calibrar por dados reais e população definida; não ocultar falhas por excluir tentativas legítimas. Medir startup desde ação play até primeiro frame, stalls após início, não contar pausa intencional/seek como buffering; erro esperado de entitlement não é erro técnico, acompanhar separadamente. Imagens dimensionadas/comprimidas, lazy load fora da viewport, assets versionados, evitar prefetch de vídeos ocultos, nenhum fetch por frame. PCE/HSP sem bloquear main thread e com fallback estático. Player um engine ativo, cleanup, não sobrecarregar TV/WebView. Bundle e payload medidos por rota e dispositivo; não fixar KB arbitrários antes de baseline, registrar tamanho comprimido e regressão.

## 3. Orçamento de API e consistência
Metas preliminares para carga de referência homologada e medição no ingress do HANA (exclui latência WAN cliente; não inclui espera externa de checkout, OTP ou encoding):
| ID | Operação | p95 | p99 |
|---|---|---:|---:|
| PERF-009 | leitura catálogo por ID / shelf paginada | 250 ms | 750 ms |
| PERF-010 | busca textual/relacional simples | 400 ms | 1000 ms |
| PERF-011 | autorização/renovação playback | 250 ms | 750 ms |
| PERF-012 | persistência progresso | 200 ms | 600 ms |
| PERF-013 | ACK webhook durável | 300 ms | 1000 ms |
| PERF-014 | operações admin simples | 500 ms | 1500 ms |

Taxa de erro técnico proposta <1% por jornada sob carga normal; meta de integridade é zero pagamento duplicado, acesso indevido ou perda de commit confirmado no teste. Contabilizar timeouts, 5xx, rejeições de saturação e retries; 4xx legítimos separados. Requisições assíncronas retornam estado real, não sucesso fictício. PERF-015 lag de projeção grafo/SQL: p95 <=5 s e p99 <=30 s sob carga normal como hipótese; alertar backlog mais antigo e reconciliação; bloqueio seguro de novas operações sem refs e revogação SQL independente do lag. PERF-016 fila financeira: p95 <=10 s do inbox aceito ao efeito aplicado se fato completo/verificado e dependências saudáveis, exceções/provider medidos separadamente. Nenhum cron é única proteção de direitos. Testes de falha deliberada separados de cenário normal; definir SLO após medir.

## 4. Sizing e monitoramento
Envelope 16 GiB de INFRASTRUCTURE: OS/Docker 1.5; Traefik .25; web 1; API 1.5; worker 1; SQL 3; grafo 4; reserva 3.75. Não são hard caps medidos. Heap Neo4j, page cache e native/transaction memory competem com SQL e OS; usar recomendações oficiais e benchmark sob carga mista, não dar 4 GiB apenas ao heap. Ajustar pools por serviço e soma de conexões; work_mem PostgreSQL por operação, não por servidor; medir WAL, autovacuum, locks, dead tuples, I/O, queries. Grafos: store/index size, page faults/cache, heap/GC, RSS, transações, query latency, timeout, cardinalidade e fanout; disponibilidade de métricas depende edição, usar métricas de aplicação/host e ferramentas suportadas. Não assumir Enterprise metrics na Community.
Metas operacionais propostas sob carga normal: CPU sustentada abaixo de ~70% (janela 15min), memória disponível/reserva >=15% sem OOM/swap thrashing, disco livre >=25% e tendência monitorada; alertas não gatilhos de compra automáticos. I/O p95/latência, pool waits, backlog, WAL/log growth e GC avaliados junto de latência/erro. Medir rede API e CDN separadas; backup concorrente e spike. Não desligar fsync/constraints/segurança para obter throughput. Monitor externo, logs estruturados e métricas mínimas sem BI; retenção/PII conforme SECURITY.

## 5. Modelagem de carga
Separar: contas cadastradas, assinantes ativos, sessões ativas, usuários navegando, streams ativos, starts/s, progresso/s, renovação de autorização/s, pesquisas/s, jobs/s, webhooks/s, ingestão e volume catálogo. Fórmulas decimais:
S = assinantes * fração simultânea.
progresso/s = S / intervalo_sync_segundos (média, não picos).
renovação/s = S / intervalo_renovação_segundos (média).
tráfego CDN Gbps = S * bitrate_Mbps / 1000.
transferência CDN TB/h = S * bitrate_Mbps * 0.45 / 1000.
Req/s plano controle = progresso + renovação + starts + navegação + busca + auth + pagamentos/webhooks + demais; número de transações/queries depende implementação. Não somar CDN segment requests à API HANA. Não extrapolar uma hora de pico para mês. Sincronizações com jitter; retomadas, retry bursts e churn de sessões modelados à parte.

Exemplo hipotético 35% simultâneos, sync 30s, renovação a cada 900s, bitrate 2 Mbps:
| Assinantes | Streams | Progresso/s | Renovação/s | CDN Gbps |
|---:|---:|---:|---:|---:|
| 100 | 35 | 1.17 | 0.039 | 0.07 |
| 500 | 175 | 5.83 | 0.194 | 0.35 |
| 2,500 | 875 | 29.17 | 0.972 | 1.75 |
| 10,000 | 3,500 | 116.67 | 3.89 | 7 |
| 100,000 | 35,000 | 1,166.67 | 38.89 | 70 |
| 1,000,000 | 350,000 | 11,666.67 | 388.89 | 700 |

Extremo 30–35%: 300–350 mil streams, 10–11.67 mil updates/s, 36–42 milhões/hora sustentada; CDN 600–700 Gbps e 270–315 TB/h. Hipótese do usuário, não previsão nem meta de lançamento; não executar essa carga na VPS inicial nem contra Bunny/Meta/Telegram/payment sem autorização. No cenário de 350 mil, apenas sync+renew ~12,056 req/s médias. Aumentar intervalo diminui carga mas aumenta possível perda de progresso; não modificar regra sem avaliar UX. Upsert posição atual com sequência e sem MAX(position), preservar seek/replay; não gravar histórico de cada heartbeat. Coalescing/batch assíncrono somente com garantias de durabilidade/semântica e testes; se ACK antes de commit, contrato precisa explicitar persistência intermediária e recuperação.

## 6. Dataset do catálogo
Dimensão independente de tráfego. Dataset sintético determinístico, distribution de fanout e títulos/aliases realista, artistas recorrentes, organizações, gêneros populares, temporadas/especiais, duplicatas controladas e referências SQL. Não multiplicar todos os pares por gênero. Hipótese 500 mil obras *16 episódios = 8M episódios; *15 créditos = 7.5M relações artísticas; *10 demais = 5M; ~20.5M relações simplificadas excluindo várias relações de temporada etc. Metadados sem binário de mídia. Tamanho depende de strings, propriedades, store, índices, logs, histórico, cardinalidade e compressão; medir em amostras, não afirmar disco de 200GB suporta extremo. Escadas propostas 1k/10k/50k/100k/500k obras em hardware adequado; SQL refs correspondentes, catálogo descritivo != publicado. Medir cold/warm, busca título/alias, obras por artista/diretor/emissora, episódios paginados, relações até profundidade limitada e fanout alto. Perfil de consulta, plano e cardinalidade; índices/constraints adequados; combinar gate SQL de visibilidade em lotes, sem N+1. Testar importação e outbox dos dois sentidos, lag e recuperação. GraphRAG/analytics avançados fora MVP.

## 7. Cenários de teste
| ID | Cenário | Carga/resultado |
|---|---|---|
| LT-001 | smoke funcional | 1–5 usuários, jornada completa e invariantes |
| LT-002 | baseline leitura | catálogo, Work Hub, busca; cold/warm e p95/p99 |
| LT-003 | transacional | login mock, pagamento/renew/cancel e autorização, idempotência |
| LT-004 | playback control | streams sintéticos, sync/jitter/seek/renew; sem tráfego CDN real em massa |
| LT-005 | grafo escalonado | dataset progressivo, consultas, import e projeção |
| LT-006 | mixed load | proporções representativas, API/grafo/SQL/worker concorrentes |
| LT-007 | spike | rajada de starts/login/retry após interrupção, backpressure |
| LT-008 | stress | até primeira violação do orçamento, parar em limite seguro |
| LT-009 | soak | 2h inicial, 8–24h quando necessário; leaks, GC, vacuum, disco |
| LT-010 | recuperação | restart/falha de um banco, backlog, replay e restore isolado |
| LT-011 | backup concorrente | latência, I/O, espaço e recuperação |
| LT-012 | QoE real | amostra autorizada em redes/clients brasileiros, Bunny Standard vs Volume se disponíveis |
| LT-013 | segurança de recursos | consultas caras, rate limits e degradação sem bypass |

Sugestão de gerador k6 ou equivalente (escolha/versionamento pendente), Playwright para jornadas UI, fixtures/seed e relógio controlável. Gerador em host separado para sizing de staging; monitorar saturação do gerador. Não confundir VUs com streams ou RPS; modelos open/closed adequados, registrar offered vs achieved rate, coordinated omission e amostra. Ramp-up, warm-up, steady state, cool-down, repetição >=3 quando viável; contabilizar retries e percentis, não média apenas. Exemplos iniciais 50/100/250/500/875 streams simulados, subir somente se margem e segurança; não meta rígida. Perfis de navegação/start/webhook inicialmente hipóteses registradas, calibrar após piloto. Usar provedores mockados para carga; staging real amostra pequena autorizada e limites do fornecedor. CI smoke/perf regression pequena, benchmark dedicado fora de PR; sem prod real, PII ou cobrança. Testes de falha e carga destrutiva só em ambientes autorizados.

## 8. Evidência e decisão de capacidade
Relatório por teste: commit/digest, versões e edição dos bancos, CPU/RAM/disco/IO/host/região, config/pools, dataset/cardinalidades/índices, cenário e distribuição, rate offered/achieved, duração, percentis, erro e recursos, lag/recovery e custo. Capturar query plans redigidos sem dados reais. Status NOT_TESTED/PASS/FAIL/BLOCKED; nenhum teste executado neste documento.
Capacidade homologada = maior carga sustentada testada que atende orçamento e integridade com reserva definida, em configuração específica; não extrapolar para outra VPS ou CDN. Gate produção exige carga piloto/release aprovada, teste misto e soak, backup/restore, isolamento, custos e QoE real. Se falha: investigar código/índice/queries/pool/worker/batching; otimizar, retestar, ampliar verticalmente se necessário, separar grafo/SQL/worker conforme contenção; HA/replicas/pooler/particionamento somente por evidência. Não prometer escala horizontal do banco de grafos Community. Reavaliar edição/licença/RBAC/backup e disponibilidade.

## 9. FinOps e escalabilidade
Medir custo por GB e hora assistida, storage efetivo do provedor, taxas, licenças e margem; não inferir cobrança a partir de minutos vistos. Planejar picos e média ponderada de consumo, cache/prefetch/ABR sem degradar condições contratuais. Custo por requisição e por store/índice em escala; comparar otimização vs upgrade. Mídia e controle crescem independentemente. Alertas orçamentários, nenhum corte arbitrário de acesso por custo. Não fixar tarifas antigas como cotação. Reservar capacidade operacional para picos/backup e recuperação.
Escala: VPS única dois bancos -> vertical -> separar gargalo -> réplicas app e redundância DB conforme necessidade -> componentes especializados. 1M assinantes/350k streams exige projeto e benchmarks próprios, não previsão nem obrigação do MVP.

## 10. Implementação e pendências
EP-00 fixtures, métricas básicas e runner; EP-01/02 web/player; EP-03 graph/SQL/ingestão e projeção; EP-04 financeiro/progresso; EP-05 integração real; EP-06 carga/soak/segurança/restore; EP-07 piloto e reavaliação. Metas e IDs propostos; pendentes ferramenta, perfil de dispositivos/rede, volume piloto, workload mix, tamanhos de stores, versão/edição dos bancos, pools/heap/cache, thresholds finais e orçamento. Referências consultadas em 2026-12-11: https://web.dev/articles/vitals ; https://neo4j.com/docs/operations-manual/current/performance/memory-configuration/ ; https://www.postgresql.org/docs/current/monitoring-stats.html ; https://www.postgresql.org/docs/current/pgstatstatements.html . Revalidar para versões escolhidas. Nenhuma infraestrutura, ferramenta, carga ou benchmark executado.
