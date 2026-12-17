# HANA Media System — Media Architecture

**ID:** ARQ-05
**Versão:** 0.1.1
**Data:** 2026-12-11
**Status:** baseline audiovisual consolidada; parâmetros de encoding, segurança, limites e custos sujeitos a homologação.
**Referências:** [MVP Scope](../01-product/MVP_SCOPE.md), [System Architecture](SYSTEM_ARCHITECTURE.md), [Backend Architecture](BACKEND_ARCHITECTURE.md), [Frontend Architecture](FRONTEND_ARCHITECTURE.md), [Data Architecture](DATA_ARCHITECTURE.md), [Interaction Spec](../02-design/INTERACTION_SPEC.md), [Component Registry](../02-design/COMPONENT_REGISTRY.md), [Deployment](../04-infrastructure/DEPLOYMENT.md).

## 1. Escopo e princípios

Hostinger executa o plano de controle HANA; Bunny Stream é o provedor escolhido para processamento, armazenamento e entrega audiovisual. Browser envia upload autorizado diretamente ao provedor e recebe segmentos diretamente da CDN. Não usar VPS, Next.js ou banco como proxy de vídeo nem transcodificar acervo na VPS. Grafo mantém identidade descritiva do catálogo, episódios e metadados editoriais. PostgreSQL mantém referências de identidade do catálogo, metadados técnicos, estados, direitos, referências externas de mídia, autorizações e progresso, conforme ARQ-11. Acervo exclusivamente próprio ou licenciado, com direitos verificados por mídia, território, período e canal. Ficha editorial independente da mídia; cadastro não autoriza reprodução.

MVP inclui player universal, ingestão em lote, validação, publicação integral/progressiva/programada, autorização, ABR, legendas/áudio quando disponíveis e continuidade. Não implementar DRM, segundo provedor ou formatos futuros por antecipação; DRM torna-se condição de publicação se licença exigir. Compatibilidade TV, PWA offline de mídia, recursos contextuais avançados e qualidade 4K não são obrigações de lançamento.

## 2. Topologia e fronteiras

```mermaid
flowchart LR
  BO[Backoffice] -->|metadados e pedido de upload| API[HANA API / Media Gateway]
  API --> DB[(PostgreSQL)]
  API -->|criar asset e assinar upload| B[Bunny Stream]
  BO -->|TUS direto| B
  B -->|evento| API
  W[Worker] -->|reconciliar estado| B
  W --> DB
  P[Player HANA] -->|pedir autorização / progresso| API
  API -->|credencial temporária| P
  B -->|HLS / CDN direto| P
```

Plano de controle: CS-04 Catalog, CS-05 Media, CS-13 Publication, CS-08 Entitlement, CS-10 Playback, CS-11 Progress, CS-16 Integration, CS-17 Audit/CS-18 Telemetry. Plano de dados: armazenamento, transcodificação, variantes e CDN Bunny. Browser não recebe chave de biblioteca ou token administrativo. Worker executa coordenação leve, não trabalho de encoding. Falha de CDN não autoriza fallback desprotegido. Configuração e isolamento por ambiente conforme DEPLOYMENT.

## 3. HANA Media Gateway

Porta MediaProvider interna ao backend. Operações conceituais, nomes finais em contratos:
- createAsset(operationId, asset metadata) -> providerReference;
- createUploadAuthorization(asset, expiry) -> upload descriptor e capacidades;
- queryAsset(providerReference) -> normalized status, duration, tracks, renditions;
- authorizePlayback(providerReference, policy, expiry) -> descriptor HLS/MP4 conforme capacidade;
- removeAsset(providerReference, operationId) -> resultado reconciliável;
- parseProviderEvent(request) -> evento normalizado, com verificação específica do provedor.

Não supor que todas operações existam em todo provedor. Capabilities explícitas: resumableUpload, remoteFetch, adaptiveStreaming, audioTracks, captions, signedPlayback, DRM quando suportados. Contrato informa erros tipados (invalid, unavailable, unauthorized, rate limited, transient, unsupported). Separar credencial de upload da de reprodução; não usar credenciais genéricas para ambas. IDs internos estáveis (ENT-MED-001, ENT-CAT-005), referência provider/library/video independente. Idempotência local e reconciliação externa se provedor não aceitar idempotency key; não prometer efeito exatamente uma vez.

| Implementação | Ambiente | Finalidade |
|---|---|---|
| LocalMediaProvider | DEV/CI/staging mock | pasta + HTTP autorizado e estados simulados |
| BunnyStreamProvider | staging real/production | Stream API, TUS, HLS e CDN |
| outros | futuro se necessário | somente por decisão e contrato |

Não construir multiprovedor simultâneo ou redundância de catálogo no MVP. Substituir adapter por configuração, sem modificar Work/Episode/entitlement. Nenhum fallback silencioso para mock em produção.

## 4. Local Media Storage

Pasta .local/media montada por volume Compose, fora de Git, com source/staging/published ou organização equivalente. Fixtures pequenas próprias/licenciadas; MP4 e HLS pré-gerado para testar player, VTT, poster e manifesto. Servidor HTTP local ou rota dedicada fornece MIME correto, byte ranges (MP4), playlists/segmentos HLS, CORS conforme necessário e URLs alcançáveis pelo cliente. Não enviar caminho de disco ou hostname interno Docker ao browser. Autorização de teste limitada por asset e prazo, verificar todos recursos privados, bloquear traversal/symlink escape e acesso a fonte/staging. Simular estados pending/upload/processing/ready/failed, latência, expiração, falhas de segmento e retries. Backend real continua responsável por assinatura/direitos/publicação. Encoding mock não é homologação audiovisual real; FFmpeg opcional local/CI para fixtures mínimas, nunca requisito de transcodificação na Hostinger. Reset seguro somente fora de produção.

## 5. Bibliotecas Bunny e configuração

Bibliotecas e chaves separadas por ambiente. Inicialmente uma biblioteca de produção para o acervo premium Doramas é hipótese simples; biblioteca promocional separada se política de segurança pública/privada justificar. Não criar biblioteca por obra ou por assinante. Organizar em collections quando útil, sem fazer delas a autoridade do catálogo. HANA mantém provider namespace (library ID) + video GUID, mapeia estados e reconcilia.

Configurações a validar: regiões de storage, rede Standard/Volume, resolução e encoding, original retido ou não, DRM conforme licença, fallback MP4, CORS, domínios autorizados, CDN token auth, webhooks e política de acesso. Minimizar chaves e rotacionar; não expor API key, token key, DRM secrets, URLs de mídia privadas em logs. Desabilitar acesso desprotegido a originals/fallbacks e thumbnails privadas. Biblioteca de teste com vídeos pequenos e sem dados comerciais reais. Direitos de imagem e trailer independentes do episódio.

## 6. Ingestão direta e processamento

O `MediaMock` de DEV/CI deve manter as formas reais documentadas do Bunny Stream: autorização TUS com `LibraryId`, `VideoId`, `AuthorizationExpire`, `AuthorizationSignature` e metadados `filetype`/`title`; webhook com `VideoLibraryId`, `VideoGuid`, `Status`, `EventId`, `Timestamp` e `IsLiveStreamWebhook`. Usar apenas IDs, assinaturas e URLs sintéticos; isto valida compatibilidade de payload, não assinatura Bunny nem upload real. Referências oficiais: [TUS resumable uploads](https://docs.bunny.net/docs/stream-tus-resumable-uploads) e [Stream API reference](https://docs.bunny.net/api-reference/stream).

1. Operador autorizado cria ficha e episódio, prepara lote; HANA registra asset e item com ID interno.
2. API/worker cria vídeo no Bunny, persiste provider reference, emite credenciais TUS temporárias e específicas do vídeo ao operador. Assinatura no servidor conforme documentação atual; não distribuir API key.
3. Browser envia arquivo diretamente ao endpoint TUS. Exibir progresso individual, pausas/retry, limite de concorrência configurável. Retomada depende de arquivo acessível e validade da autorização; reautorizar sob controle do backend.
4. Receber evento de processamento, validar mecanismo de autenticidade suportado pelo provedor; quando não houver prova confiável, tratar como sinal e consultar API autenticada antes de mudar estado crítico. Persistir inbox e deduplicar efeitos; considerar eventos repetidos/fora de ordem.
5. Consultar estado e renditions, validar duração, áudio, legenda, disponibilidade e qualidade mínima; upload concluído não significa encoding concluído. Não depender de evento isolado; reconciliação de assets pendentes.
6. Aprovação editorial e direitos antes da publicação, três modalidades aprovadas. Atualização de asset não publica por si. Preservar ficha mesmo sem vídeo se direitos editoriais permitirem.

Upload em lote prioritário. Outros meios (individual, URL autorizada, API, manifesto JSON/CSV, pasta monitorada, transferência entre servidores) preservados para CONTENT_INGESTION, implementar por necessidade. Fetch remoto apenas de origem autorizada, proteção SSRF, tamanho, timeouts, credenciais e redirects; preferir transferência direta ao provedor quando seguro. Não usar downloads de fontes sem autorização.

## 7. Modelo audiovisual e estados

ENT-MED-001 MediaAsset contém identidade HANA, provider namespace/reference, tipo, duração, tamanho quando disponível, estado, validação e versão ativa. ENT-MED-002 MediaTrack registra áudio/legenda quando necessário. ENT-MED-003/004 lote/item; ENT-MED-005 eventos; ENT-MED-006 validação. Episode 1:N assets, uma versão ativa elegível por política; alterações de mídia não mudam ID do episódio/progresso. Se nova edição altera timeline, duração ou montagem substancialmente, tratar compatibilidade de posição explicitamente, não presumir que progresso antigo é exato. Arte, trailer e episódio têm direitos independentes.

Eixos independentes: transferência, encoding, validação técnica, direitos, publicação. Estado de mídia registered/upload_pending/uploading/uploaded/processing/ready/failed/removed (conceitual). Estado ready não é publicação. Mapear estados reais do provedor em adapter, não acoplar enum interno a códigos numéricos Bunny. Excluir/suspender com rastreabilidade e reconciliação, revalidar direitos na reprodução mesmo se job de expiração atrasar.

## 8. Perfis de vídeo e qualidade adaptativa

Baseline proposta para homologação:
| Perfil | Uso | Bitrate total ilustrativo (Mbps) | Transferência aproximada GB/h |
|---|---|---:|---:|
| 360p | conexão restrita | 0.6 | 0.27 |
| 480p | economia de dados/mobile | 1.0 | 0.45 |
| 720p | referência de qualidade/custo | 2.0 | 0.90 |
| 1080p | alta qualidade quando fonte e rede permitem | 4.0 | 1.80 |

Bitrates incluem áudio de forma aproximada; não são configuração Bunny confirmada, garantia de qualidade ou custo medido. GB/h = Mbps * 3600 / 8 / 1000 = Mbps * 0.45 (GB decimal), antes de overhead. Codec de maior compatibilidade H.264/AVC + AAC, HLS, WebVTT para legendas quando compatível; codecs adicionais somente se custo/compatibilidade justificar. Não ampliar artificialmente resolução de fonte inferior. Respeitar aspect ratio, fps e conteúdo; validar imagem/áudio em cenas reais autorizadas. Não habilitar 4K inicialmente. Configuração de ladder depende de encoding disponível na Bunny; homologar controles por biblioteca e por vídeo. Não pressupor escolha arbitrária de cada bitrate pelo cliente.

ABR automático como padrão, respeita capacidade do dispositivo e conexão; opção economia e seleção manual quando suportada pelo engine. Política de qualidade máxima por tipo de dispositivo/plano apenas se aprovada; não degradar contrato comercial silenciosamente. Não forçar qualidade elevada em conexão ruim. HLS nativo pode não expor seletor manual de renditions; fallback controlado e UI não mostra opções inoperantes. Otimizar inicialização, buffer e rebuffering por evidência. Não pré-carregar episódios completos ou prévias ocultas.

## 9. Universal Player

BLK-014 UniversalPlayer, ENG-004 Playback Interaction Engine, BLK-015 EpisodePlaylist, ELM-019 PlayerTimeline, OVL-003 PlayerSettings e OVL-004 AccessGate conforme registry. Separar UI, controller, playback engine, platform adapter e data access:
- UI apresenta estados e ações; controller coordena sessão, episódio, controles e progresso.
- HTMLMediaElement; HLS nativo se suportado, hls.js/MSE/MMS compatível quando necessário; MP4 fallback apenas autorizado e protegido. Um engine ativo por player.
- Estados de mídia idle/loading/ready/playing/paused/buffering/ended/error separados de modos de UI pure/controls/contextual.
- Modos portrait (vídeo acima/painel abaixo), landscape (fullscreen se suportado), desktop contextual ~3/4 vídeo e playlist lateral. Preservar proporção.
- Play/pause, seek, +/-10s, tempos, legendas, áudio, velocidade, qualidade quando suportados, fullscreen/fallback, lock, auto-next configurável, playlist e retomada. Gestos conforme INTERACTION_SPEC, não interceptar shell/sistema. Brightness visual não hardware. Volume, PiP e orientation variam.
- Skip intro/recap/credits somente com marcadores válidos; sem inventar offsets. Long press 2x e demais gestos propostos sujeitos à homologação. Controle acessível equivalente.
- Cleanup de player, listeners, timers, buffers ao sair; cancelar preview e stream anterior na troca. Não iniciar streams simultâneos ocultos.

Player HANA não é iframe obrigatório da Bunny. Embed oficial pode servir como teste/fallback apenas se autorização, UX, licença e compatibilidade permitirem. Não misturar autenticação de embed com segurança CDN. TV, Telegram Mini App, navegador móvel, WebView via links e PWA devem ser homologados nos clientes reais; não assumir DRM/fullscreen/volume/codec idênticos. Offline de vídeo fora do MVP.

## 10. Autorização, proteção de mídia e sessão

Logout e expiração da sessão administrativa não cancelam transferências em andamento. A fila persiste identificador, estado, progresso e resultado para consulta após novo login por administrador autorizado. Uploads e downloads usam autorizações específicas por recurso e operação, com validade própria. Novas autorizações e renovações exigem autenticação e permissão atuais. Transferências em partes respeitam a validade definida pelo provedor. Downloads e processamento executados no servidor continuam em segundo plano. Upload de arquivo local depende de o navegador manter acesso ao arquivo e executar a transferência; o logout deve preservar o processo em andamento. Se o navegador for encerrado, a retomada depende do suporte do provedor e de acesso ao arquivo original.

UC-CS10-001 AuthorizePlayback: autenticar sessão, verificar episódio publicado, asset ativo/validado, direitos de distribuição vigentes no território/canal, entitlement efetivo ou gratuidade explicitamente configurada, limites aprovados. Falhar fechado em dependência crítica. Backend emite descriptor de reprodução de duração limitada, com autorização scoped ao recurso; resposta não expõe segredo, nem concede acesso por mero ID conhecido. Gravar PlaybackSession interna quando necessário, não gravar token bruto. URL/credencial temporária deve proteger playlist principal, variantes, segmentos e recursos privados relevantes (MP4, preview, captions etc.). Para HLS direto Bunny, usar mecanismo CDN/path token apropriado à documentação, não apenas token do iframe ou query no master. Testar solicitações diretas não autorizadas, incluindo segmentos, variants, fallback e original; respeitar CORS e política de domínio. Não presumir referer/origin como prova de assinatura ou proteção absoluta. Não forçar IP binding sem validar redes móveis/NAT e compatibilidade.

TTL preliminar para avaliação: 10–30 min, renovar antes de expirar com sessão e entitlement revalidados. Não fixar até testar HLS nativo e atualização de URL/token sem interromper reprodução; se renovar exige reload, preservar posição e estado. Limitar renovação/retry e impedir loops. Revogação bloqueia novas autorizações; URL emitida pode continuar válida até expirar, portanto TTL é tradeoff UX/revogação. Não prometer revogação instantânea ou token individual imune a compartilhamento. Limite de dispositivos e simultaneidade (anteriormente 5/1 como sugestão) ainda pendente, não ativar política arbitrária. Session lease/heartbeat pode contar sessões concorrentes; teste de múltiplos dispositivos, troca de rede, perda de conexão e expiração. Controles de compartilhamento proporcionais e sem coleta invasiva.

DRM não é sinônimo de URL assinada. Se licenças exigirem DRM, validar MediaCage e/ou solução compatível, Widevine/FairPlay e player/plataformas, custo de licença e requisitos de origem antes de disponibilizar obra. Não prometer impossibilidade de gravação/cópia. Não implementar mecanismos evasivos. Nenhuma mídia licenciada pode ser publicada sem cumprir o contrato de distribuição.

## 11. Progresso e continuidade

ENT-ENG-002 WatchProgress por (account, episode), posição em ms, duração conhecida, completion, versão e last_activity. Não gravar a cada frame; intervalo proposto 15–30 s durante reprodução ativa e envio em pause/seek concluído/exit/ended conforme disponibilidade. Envio final é best effort; não depender só de unload. Batching e idempotência por playback session + sequence, atualização autenticada, validar limites e não confiar em clock cliente como única ordem. Estado transitório local pode ser recuperado quando permitido, sem armazenar credenciais. Sincronizar entre dispositivos; política de conflito deve permitir seek para trás, replay, distinguir atraso offline e atividade de outra sessão. Não usar MAX(position) como regra universal. Limiar de conclusão (ex.: 90% ou créditos quando marcados) e auto-next pendentes de validação. Telemetria de tempo de consumo distingue posição, tempo efetivo assistido, bytes entregues e rebuffering; seek não equivale a tempo assistido. Minimização de dados e retenção conforme DATA_ARCHITECTURE.

## 12. Qualidade de serviço, observabilidade e FinOps

Métricas técnicas essenciais: tempo até primeiro frame, startup failure, rebuffer ratio, erros por plataforma/código, bitrate/rendition, falhas de token, processamento e upload; sessões e progresso mínimos. Medir CDN e API separadamente. Não inferir bytes faturados só por horas; buscar relatórios/estatísticas do provedor quando disponíveis e reconciliar com fatura. Custo de storage inclui outputs e originais/replicações conforme configuração; entrega inclui bytes efetivos (inclui downloads parciais, prefetch, previews, retransmissão); encoding premium, transcrição/DRM e extras podem ter cobrança. Não duplicar custo de origem/entrega sem verificar modelo. Registrar valores por período, moeda, tarifa/região/tier e data; nunca fixar preço como verdade permanente. FinOps básico MVP: monitorar faturas/alertas, comparar transferência, storage e receita, sem dashboard avançado. Dashboard analítico POST-MVP.

Fórmulas de simulação: transferência GB = assinantes * horas médias * GB/h médio ponderado; custo vídeo = storage faturável * tarifa storage + transferência por tier/região * tarifa delivery + extras. Margem de contribuição = receita líquida de taxas/tributos aplicáveis menos custos variáveis e licenciamento pertinente; não chamar resultado parcial de lucro. Calcular distribuição de consumo (inativos, leves, médios, heavy), não só média. Para referência ilustrativa, 720p a 2 Mbps ~0.9 GB/h, 30h ~27GB/assinante. Tarifa hipotética Volume US$0.005/GB -> US$0.135 de delivery; Standard América do Sul US$0.045/GB -> US$1.215; exclui extras e câmbio. Confirmar tarifas atuais, localização de PoPs, faixas, condições e impostos na contratação. Não considerar volume faturado de outputs igual ao tamanho do original. Referências oficiais abaixo; não há benchmark brasileiro realizado.

Rede Volume candidata por custo, Standard alternativa se QoE exigir. Validar no Brasil (inclusive região Sul), várias operadoras, desktop/mobile/Telegram, pico/noturno, diferentes bitrates, medir startup, rebuffering, throughput, erro e custo. Seleção final por qualidade e margem, não apenas menor preço. Evitar troca de tier dinâmica por usuário sem necessidade. Resolução/ABR e limite de prefetch como controles iniciais. Alertas de gasto e incidentes sem cortar acesso de assinantes arbitrariamente; contingência e decisão humana.

## 13. Falhas, substituição e recuperação

| Falha | Resposta |
|---|---|
| upload interrompido | retomar TUS quando possível, reautorizar, preservar asset/item |
| encoding falhou | marcar falha, consultar causa, retry/reprocessar autorizado |
| webhook ausente ou repetido | reconciliar estado e deduplicar efeito |
| asset remoto criado e persistência falhou | reconciliar por referência/operação, evitar duplicata |
| CDN indisponível | erro recuperável, retry com backoff, preservar progresso |
| token expirado | revalidar sessão/direito, renovar ou negar |
| direitos expirados/revogados | suspender publicação e impedir nova autorização |
| mídia substituída | versão nova validada, trocar referência ativa atomically, preservar episódio |
| restore dos bancos | reconciliar referências grafo/SQL, Bunny, pagamentos e publicação, não reprocessar cegamente |

Backup de metadados não é backup de vídeo. Definir política de masters autorizados, cópia independente quando contratualmente permitida, checksum/inventário, retenção e restore. Storage redundante/replicação na mesma conta não equivale a backup independente. Não manter originais do acervo na VPS. Não apagar master antes de política de recuperação definida. Recuperação de mídia é separada do RPO/RTO do banco. Exclusões autorizadas e auditadas; avaliar obrigações de expiração/licença e eliminar cópias conforme contrato.

## 14. Testes e gates de homologação

DEV/CI: fixtures MP4/HLS/VTT, autorização local, sessão, fluxo ficha -> lote -> ready -> publicação -> reprodução -> progresso; erro de upload/encoding, segmento negado, token expirado, entitlement revogado, mídia inexistente, substituição, eventos duplicados, reprocessamento. Player keyboard/touch, layout, reduced motion, rede lenta, seek, legenda/áudio, troca de episódio, cleanup, progresso concorrente.

Staging Bunny: biblioteca isolada; TUS direto/retomada; verificação por rede do browser de que vídeo não atravessa VPS; status/reconciliação; ladder e áudio/legenda; HLS nativo e hls.js; expiração e renovação sem exposição de recurso; negativas de playlist/segmentos/original/fallback; revisão de direitos; device matrix e QoE; comparação Volume/Standard; medição custo real por amostra. Testar DRM se exigido. Não considerar mock como prova de compatibilidade real.

Gate production: conteúdo com direitos e QC, configuração fechada, fornecedor real homologado, custo e margem revisados, autorização e revogação conforme política, recuperação e monitoramento, evidências no PR/release. Nenhum conteúdo pago liberado por preview, ID direto ou checkout não verificado. Não prometer SLA antes de testes.

## 15. Referências técnicas externas consultadas

Consultadas em 2026-12-11; revalidar endpoints e configuração ao implementar, não usar links como garantia de preços.
- Bunny Stream documentação geral: https://docs.bunny.net/stream
- TUS: https://github.com/BunnyWay/documentation/blob/main/stream/tus-resumable-uploads.mdx
- Segurança CDN e embed: https://github.com/BunnyWay/documentation/blob/main/stream/security.mdx
- Opções de segurança e proteção HLS: https://github.com/BunnyWay/documentation/blob/main/stream/security-options.mdx
- Formatos: https://github.com/BunnyWay/documentation/blob/main/stream/video-specification.mdx
- Tiers: https://docs.bunny.net/stream/storage-tiers
- Preços: https://bunny.net/pricing/stream/

## 16. Decisões, pendências e sequência

Aprovado: Hostinger+Bunny Stream, Media Storage mockado em pasta, upload em lote prioritário, ficha independente, publicação integral/progressiva/programada, player universal e progresso. Baseline proposta: HLS/H.264/AAC/VTT, ladder 360/480/720/1080, ABR, 720p referência, Volume candidata, TTL 10–30min, progresso 15–30s, separação de bibliotecas pública/privada quando necessário. Pendentes: encoding/bitrates reais, escolha tier, regiões de storage, DRM por licença, retenção masters, TTL/renovação, dispositivos e simultaneidade, limiar de conclusão, compatibilidade dos canais e TV, política de previews/gratuidade, métricas e orçamento finais. Não transformar propostas em políticas de contrato sem aprovação e testes.

EP-01/02 player e fixtures locais; EP-03 Media Gateway local + acervo/publicação; EP-04 autorização comercial e progresso; EP-05 Bunny real; EP-06/07 homologação e lançamento. Próximo documento CONTENT_INGESTION.md detalha processamento em lote, origens, identificação, validação, publicação, interface administrativa e tratamento de falhas. Nenhum upload, servidor, teste, benchmark ou integração foi executado por este documento.
