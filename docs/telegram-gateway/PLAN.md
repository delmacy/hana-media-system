# HANA Gateway — Plano técnico e de validação v1

Data: 30/12/2026 (America/Sao_Paulo)  
Escopo: HANA Lite, rede privada de distribuição no Telegram e catálogo central Supabase.  
Estado: plano de engenharia; a capacidade de produção requer homologação.

## 1. Escopo e decisões

O Gateway abastece e coordena a rede HANA. Deve suportar o crescimento até **500 fontes de fornecimento e 60 canais próprios de distribuição**, sem substituir a arquitetura na expansão.

- Requisito de capacidade de cadastro e coordenação, não autorização/promessa de consultar todas as fontes simultaneamente.
- Vídeos permanecem nos canais de distribuição; catálogo, pagamentos, permissões e controle operacional ficam no backend/Supabase.
- HANA Lite é catálogo e navegação por mensagens, sem checkout, player próprio ou armazenamento de vídeo. O site externo concentra contratação; a política de monetização do Telegram deverá ser revalidada antes de ativar o modelo.
- O bot de acesso gerencia solicitações de entrada e revogação; não realiza a ingestão pesada.
- O PC Windows é o primeiro worker substituível; workers na nuvem poderão usar o mesmo contrato.
- Importar e redistribuir somente conteúdo autorizado pelo titular dos direitos, respeitando os termos e as restrições da plataforma. Acesso para assistir não equivale a licença.
- Conteúdo protegido contra salvamento/encaminhamento exige uma origem alternativa disponibilizada pelo fornecedor, não contorno de proteção.
- Metadados em pt-BR inicialmente, com modelagem de idiomas e territórios. Separação por universos e volumes, não por obra.

## 2. Diagnóstico dos componentes existentes

| Componente | Evidência verificada | Evolução |
|---|---|---|
| HANA-Down 1.1.0 | Diretório instalado | Interface de seleção e envio de tarefas à API |
| HANA Ponte 1.1.0 | Python/Telethon/aiohttp, SQLite e painel loopback 17845 | Executor reutilizável e contrato de worker |
| Sessão MTProto | Arquivo DPAPI e conexão autenticada | Cofre local/secret manager para cloud |
| Fila SQLite | Fila vazia no pré-teste; deduplicação por origem/mensagem e slug/episódio | Coordenação Postgres, spool local mínimo |
| Buffer | Partes de 512 KiB, janela máxima de seis requisições | Limites conservadores, medição e backpressure |
| Teste sintético | 9,6 MB e 19 MB, integridade, falha de bloco e recuperação SQLite | Transferência real e testes de carga |
| Publicação | Destino fixo canal privado de teste confirmado | Cadastro de destinos autorizado |
| Catálogo | Consulta a função do Supabase, 13 itens no teste | Estado de ingestão e indexação central |
| Proteção | Processador recusa origem/mensagem protegida e o próprio destino | Preservar restrições, solicitar rota autorizada |
| Worker local | Serviço não escutava na porta 17845 | Inicializar sem disparar a fila automaticamente |

A ponte executa uma tarefa por vez, pausa após erro, suporta até 2.000 MiB e isola publicação incerta em revisão após reinício. Esses comportamentos são úteis, mas não equivalem a orquestração distribuída.

## 3. Limites oficiais e regras de operação

| Item | Limitação | Política do Gateway |
|---|---|---|
| Conta comum/Premium | Arquivos até 2 GB/4 GB | Validar capacidade efetiva de conta e adaptador |
| Bot API pública | Download getFile até 20 MB; upload de arquivos em geral até 50 MB | Preferir para gestão de membros/eventos |
| Bot API Server próprio | Download sem limite declarado de tamanho; upload até 2.000 MB | Avaliar para fontes e destinos acessíveis ao bot, sem contornar proteção |
| MTProto | Upload multipart até 512 KiB por parte; quantidade conforme configuração aplicável | Preservar multipart e validar limites retornados |
| Encaminhamento | Conteúdo protegido não pode ser encaminhado | Interromper; obter origem alternativa fornecida |
| Atualizações Bot API | Retenção até 24 h | Webhook/eventos persistidos imediatamente |
| MTProto | Atualizações incrementais, recuperação por estado da sequência | Checkpoints e recuperação de lacunas; não varrer históricos repetidamente |
| Controle de abuso | FLOOD_WAIT e retry_after; limites variáveis | Pausar pelo prazo exigido, sem rodízio de contas para contornar limites |
| Assinantes | Limite de associações por conta; Premium eleva limites publicados | Acesso sob demanda |

Fontes oficiais:
- https://core.telegram.org/api/terms
- https://telegram.org/tos/content-licensing
- https://core.telegram.org/api/obtaining_api_id
- https://core.telegram.org/api/files
- https://core.telegram.org/api/updates
- https://core.telegram.org/api/errors
- https://core.telegram.org/bots/api
- https://core.telegram.org/bots/faq
- https://core.telegram.org/method/messages.forwardMessages
- https://telegram.org/faq/pt-br

A autorização do fornecedor não substitui a conformidade com os termos e direitos aplicáveis. Validar a operação planejada nessa escala com a plataforma antes da expansão massiva. Não coletar conteúdo indiscriminadamente nem utilizar dados de plataforma para treinamento de IA.

## 4. Arquitetura lógica

```mermaid
flowchart TD
  A[Fornecedores cadastrados e autorizados] --> B[Conectores de eventos / arquivos de origem]
  E[Extensão / seleção administrativa] --> C[API de ingestão]
  B --> C
  C --> D[(Supabase: registry, eventos, jobs)]
  D --> S[Scheduler e política de capacidade]
  S --> R{Estratégia permitida}
  R --> F[Transferência direta autorizada]
  R --> L[Worker local Windows]
  R --> W[Worker cloud]
  R --> H[Revisão / solicitar origem alternativa]
  F --> T[Canal de distribuição autorizado]
  L --> T
  W --> T
  T --> V[Validação e reconciliação]
  V --> D
  D --> M[HANA Lite e Admin]
  D --> P[HANA Access / Billing]
```

### Módulos

1. **Source Registry:** fornecedores, canais de origem, comprovação de direitos, validade e escopo territorial.
2. **Connector:** eventos disponibilizados pelo fornecedor ou bot autorizado; recuperação orientada a checkpoints. Importação histórica apenas com escopo e orçamento aprovados.
3. **Catalog Matcher:** obra, edição, variante e deduplicação; divergências exigem revisão.
4. **Scheduler:** prioridades, horários, limites, orçamento de I/O, leases e disponibilidade.
5. **Transfer Engine:** rota direta ou worker de download/upload de arquivos legitimamente disponibilizados; buffer limitado.
6. **Publisher:** valida destino, publica, confirma ID da mensagem e tamanho; reconciliador trata resultado incerto.
7. **HANA Admin:** controle de fontes, fila, destinos, workers e erros; intervenções auditadas.
8. **HANA Access:** gestão de membros e autorizações, fila independente de baixa latência.
9. **HANA Billing:** direitos vigentes via integração financeira; não participa da transferência de mídia.

O plano de controle reside no backend/Supabase. Workers executam por lease e heartbeat, não decidem autorização ou destino autonomamente.

## 5. Estratégias de transferência

| Rota | Condição | Consumo de banda do worker |
|---|---|---|
| Direta | Encaminhamento/cópia permitidos e redistribuição autorizada | Controle/metadata |
| Arquivo disponibilizado | Arquivo original ou URL autorizada pelo fornecedor | Download + upload |
| Local | Operação permitida, orçamento e worker disponível | Download + upload |
| Cloud | Mesmas permissões, worker remoto apto | Download + upload |
| Revisão | Direitos ambíguos, proteção, origem expirada ou erro permanente | Nenhum |

Preferir a rota direta quando legítima. A extensão registra a seleção e metadados necessários, não transmite segredos, não contorna proteção e não administra a fila. Payload mínimo: source_id, source_message_id, work_hint, variant_id resolvido quando disponível, direitos/escopo e request_id. O backend valida e gera o job; o frontend não escolhe destinos arbitrários.

## 6. Dados e contratos

| Tabela | Campos principais |
|---|---|
| source_providers | id, nome, estado, autorização/referência, validade |
| source_channels | id, provider_id, platform_chat_id (text), escopo, cursor, last_event_at |
| distribution_channels | id, universe_id, volume, locale/territory, platform_chat_id (text), estado, bot_admin_ok |
| works | id, tipo, identificadores externos, classificação |
| work_localizations | work_id, locale, title, synopsis |
| seasons / episodes | work_id, ordem, numeração, edição |
| media_variants | episode_id, audio_language, subtitle_language, rendition, duração |
| media_rights | variant_id, provider_id, território, janela de licença, prova/referência, status |
| source_items | source_channel_id, source_message_id, observed_at, dedupe_key |
| media_locations | variant_id, distribution_channel_id, message_id, bytes, checksum quando possível, status |
| ingestion_events | event_id, channel_id, received_at, fingerprint, state |
| transfer_jobs | id, variant_id, source_item_id, destination_id, state, priority, attempts, available_at, lease_until, idempotency_key |
| transfer_attempts | job_id, worker_id, tactic, started_at, bytes_in/out, first_ack_at, elapsed, error_code |
| worker_nodes | id, region, capabilities, disk_headroom, bandwidth_budget, heartbeat, state |
| operation_limits | scope_type, scope_id, paused_until, reason, updated_at |
| audit_events | actor_id, job_id, action, before/after, timestamp |
| access_rights / channel_memberships | user_id, plano/universo, direito vigente, status, last_checked |
| payment_events | provider, external_event_id, idempotency_key, received_at, state |

Usar UUID interno e IDs Telegram sem perda de precisão. Chaves únicas (source_channel_id, source_message_id) e (destination_channel_id, message_id). Índices de status/available_at/prioridade e direitos. A localização física é distinta da obra, edição e variante.

### Máquina de estados

```text
observado -> aguardando_validacao -> autorizado -> deduplicado -> fila
fila -> leased -> transferindo -> publicando -> verificando -> publicado -> indexado
fila/transferindo -> espera_temporaria -> fila
qualquer fase -> bloqueado_direitos / restricao_plataforma / falha_permanente
publicando -> resultado_incerto -> reconciliacao -> publicado OU revisao_manual
```

### Contrato de worker

- Claim atômico de jobs elegíveis por lease; heartbeat e renovação.
- Autenticação do worker, escopo restrito, identidade de operação.
- Validar limites locais, direitos e destino antes do processamento.
- Reportar bytes, tempos, resultado e erro estruturado; nunca credenciais.
- Expiração de lease não libera publicação incerta: reconciliar antes de repetir.
- Pause/resume/retry/cancel pela API, com pausas persistentes.
- SQLite mantém microestado local; Supabase coordena a fila.
- Indexar somente após validar a mensagem de destino.

## 7. Orquestração e capacidade

O histórico é um backlog finito; o fluxo incremental de lançamentos tem prioridade superior. Novos universos, idiomas e territórios poderão reabrir o regime de formação sem comprometer os canais maduros.

Prioridades:
- P0: direitos/segurança, revogação de acesso e reconciliação de resultado incerto.
- P1: lançamentos autorizados e obras demandadas.
- P2: variantes faltantes/melhorias.
- P3: migração histórica aprovada.

Fila de acesso independente da fila de mídia. Iniciar com uma tarefa real por worker e janela de partes já existente. Alterar por teste medido dentro dos limites do provedor, nunca para ocultar abuso.

**Vazão útil diária** ≈ Mbps ÷ 8 × 3600 × horas/dia × eficiência ÷ 1000, em GB. Considera o sentido limitante com download e upload simultâneos independentes. Se os sentidos compartilharem um limite, considerar essa limitação também.

Exemplo: 13 Mbps × 12 h/dia × 70% de eficiência ≈ 49,1 GB/dia. A referência histórica de aproximadamente 1,6 MB/s era de outro ensaio de upload, não garantia da ponte simultânea. Processar 50 GB de mídia por download + upload significa aproximadamente 100 GB de tráfego total.

Exemplo de dimensionamento hipotético: 500 fontes × 5 ocorrências/dia × 10% selecionadas × 200 MB = 50 GB/dia úteis. Ajustar os parâmetros com demanda real; não transferir novamente itens deduplicados.

### Política de controle

- Limites por worker, tipo de rota, destino e escopo da restrição.
- Pausar automaticamente diante de FLOOD_WAIT/retry_after e persistir prazo.
- Retry limitado e backoff para falhas transitórias; erros permanentes/restrições para revisão.
- Backpressure se disco, memória, banda ou fila atingirem orçamento.
- Reserva de disco para rotas de spool. O fluxo direto por buffer evita arquivo integral quando suportado.
- Adicionar workers legitimamente autorizados para capacidade, não para contornar bloqueios.
- Métricas: idade P95 da fila, bytes/dia, taxa útil, proporção de transferência direta, erros, duplicatas evitadas, disponibilidade e custos.
- Gatilho de migração proposto: fila P1 cresce por sete dias ou uso sustentado supera 70% do orçamento de banda/tempo, **se** o gargalo for comprovadamente infraestrutura e não restrição da plataforma. Avaliar custos de tráfego da nuvem.

## 8. Expansão internacional

- Obra global; idioma dos metadados separado de edição de mídia.
- Variantes de áudio, legenda, formato e duração.
- Direitos por território e janela de vigência.
- Canais por universo, volume, idioma/território quando necessário.
- Reutilizar variante existente quando licenciada e acessível no território, em vez de duplicar o arquivo.
- Acesso do assinante sob demanda, não entrada automática em dezenas de canais.
- Criar volumes após observar capacidade e complexidade; não adotar limite arbitrário como suposto limite oficial.

## 9. Segurança e conformidade

Credenciais e sessões exclusivamente no backend/cofre; nunca no frontend, repositório nem logs. DPAPI para PC; secret manager e identidade de workload na nuvem. RLS no Supabase e permissões estritas dos workers. Validar initData do Telegram; mapear Telegram ID a UUID. Validar webhooks de pagamento e consultar estado autoritativo. Isolar teste do catálogo comercial. Revogar fornecedor/licença expirada; reconciliação para itens publicados. Proibir transferências sem autorização e preservar proteção da plataforma.

## 10. Sprints e gates

| Fase | Entrega | Critério de aceite |
|---|---|---|
| G0 — Prova de conceito | Inventário, sessão, destino, testes de buffer e rede | Integridade, primeiro ACK antes do fim, sem alteração do catálogo comercial |
| G1 — Contratos/persistência | Registry, direitos, jobs, idempotência, RLS | 500 fontes/60 destinos sintéticos cadastrados; duplicata e acesso indevido rejeitados |
| G2 — Worker/extensão | API de job, lease/heartbeat, métricas, seleção autorizada e painel | Reinício recuperável, pausa/retry, resultado incerto reconciliado |
| G3 — Conectores | Eventos autorizados, checkpoints, importação histórica aprovada | Replay idempotente; recuperar lacunas sem varredura repetitiva |
| G4 — Publicação/catálogo | Destinos configuráveis, confirmação, indexação | Nenhuma duplicata após restart; referência correta; proteção respeitada |
| G5 — Gestão de membros | Cadastro, acesso sob demanda, reconciliador | Ativo/inativo, upgrade, expiração e link vazado tratados |
| G6 — Multiworker/cloud | Protocolo remoto, orçamento e observabilidade | PC/cloud intercambiáveis; falha de nó não perde tarefa nem duplica |
| G7 — Homologação | Carga, direitos, análise de termos e implantação gradual | 500 fontes, 60 canais, 10 mil assinantes simulados; gates de latência/custo/conformidade |

Manter regressão em cada fase. Não chamar Telegram em massa para simular carga; usar dados sintéticos e mocks com cenários de falha.

## 11. Matriz de testes

| ID | Cenário | Resultado esperado |
|---|---|---|
| T01 | Buffer simulado abaixo/acima de 10 MiB | Primeiro ACK antes do fim, hashes iguais |
| T02 | Falha de bloco e interrupção SQLite | Recuperação/isolamento de estado, sem corrupção |
| T03 | Sessão MTProto e destino | Autenticado; destino canal privado de teste autorizado |
| T04 | Transferência real por buffer de vídeo sintético | Bytes iguais, métricas de vazão, memória, first_ack |
| T05 | Canal de origem distinto, mídia autorizada | Fluxo completo real, indexação de teste, sem contorno |
| T06 | Encaminhamento autorizado | Sem transferência de bytes pelo worker; mensagem confirmada |
| T07 | Proteção ativa ou licença ausente | Bloqueado sem tentativa de contorno |
| T08 | Restart após transferência/publicação | Estado confiável, reconciliação; sem duplicatas |
| T09 | FLOOD_WAIT / 429 simulado | Pausa persistente; zero reenvio antecipado |
| T10 | 500 fontes e 60 destinos sintéticos | Filas, dedupe, prioridade, latência, sem chamadas em massa |
| T11 | Worker offline, disco saturado | Cessar novos claims, backpressure, recuperação |
| T12 | Variante/território | Mídia correta liberada ao plano autorizado |
| T13 | Expiração/renovação | Remover e permitir retorno somente com direito vigente |
| T14 | Falha de catálogo/rede | Sem publicação indevida, recuperação auditável |
| T15 | Alternância cloud/local | Contrato, limites e estado consistentes |
| T16 | Mídia maior | Progressão 10–20 MB, 100 MB, 500 MB e limite suportado, somente com mídia própria/consentida e capacidade confirmada |

## 12. Painel operacional mínimo

Fontes habilitadas, conectores ativos, último evento, alertas; fila por prioridade/estado e idade P95; workers, CPU/RAM/disco, bytes in/out, taxa útil e pausa; publicação confirmada/incerta/bloqueada; duplicatas evitadas; canais de distribuição, volume, bot admin e estado de reconciliação; direitos a expirar; auditoria. Separar indicadores comerciais e de ingestão.

## 13. Evidências de teste — PC

- worker Windows conectado, disco verificado.
- HANA-Down 1.1.0 e Ponte 1.1.0 presentes. Serviço inicialmente parado (17845), fila SQLite vazia.
- Arquivo DPAPI existente; autorização Telegram verificada sem expor segredos.
- Canal canal privado de teste confirmado com permissão de publicação.

**T01/T02 — PASS:** 9.600.000 e 19.000.001 bytes; primeiro ACK após 2.621.440 bytes; pico de buffer observado 2.621.440 bytes; RSS inicial/pico 73,35/76,07 MiB. Vazão mock 20,71 e 27,72 MiB/s, não vazão real de internet. Injeção de falha de bloco, comparação de hashes e SQLite aprovados. A consulta ao catálogo respondeu 13 itens.

**T03 — PASS:** sessão autenticada, fila vazia, canal de teste confirmado.

**T04 — parcial, reteste em execução:** vídeo original sintético sem áudio; a publicação inicial no canal privado de teste foi confirmada (mensagem 25, 15.602.778 bytes, 141,74 s; aproximadamente 0,11 MB/s). O limite de execução de 180 s foi alcançado antes de confirmar a segunda publicação. O reteste reaproveita a mensagem 25, verifica se a cópia já existe antes de publicar, não recria a origem e compara o SHA-256 de origem e destino. A homologação entre canais distintos permanece T05. Não confundir envio inicial com vazão do buffer simultâneo.

## 14. Próximas ações

1. Encerrar e registrar T04 com métricas.
2. T05 com uma referência aprovada a uma mídia autorizada de origem distinta.
3. G1: contratos e persistência da fila no Supabase de teste.
4. G2: adaptar ponte como worker preservando buffer e guardas de proteção.
5. Integrar extensão à API do Gateway.
6. Reconciliador por mensagem e indexação.
7. Carga integral simulada sem interação massiva com Telegram.
8. Conectores autorizados e worker cloud após gates.

O plano reaproveita o código existente, preserva o fluxo atual e não presume capacidade de produção já aprovada.