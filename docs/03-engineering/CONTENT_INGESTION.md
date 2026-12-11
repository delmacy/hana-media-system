# HANA Media System — Content Ingestion

**ID:** ARQ-06
**Versão:** 0.1.1
**Data:** 2026-12-11
**Status:** baseline de engenharia consolidada; contratos, limites e políticas de qualidade sujeitos a implementação e homologação.
**Referências:** [MVP Scope](../01-product/MVP_SCOPE.md), [Media Architecture](MEDIA_ARCHITECTURE.md), [Data Architecture](DATA_ARCHITECTURE.md), [Backend Architecture](BACKEND_ARCHITECTURE.md), [Frontend Architecture](FRONTEND_ARCHITECTURE.md), [Deployment](../04-infrastructure/DEPLOYMENT.md), [Screen Specifications](../02-design/SCREEN_SPECIFICATIONS.md), [Component Registry](../02-design/COMPONENT_REGISTRY.md).

## 1. Objetivo e escopo

Central de ingestão universal para conteúdo próprio ou licenciado. MVP-DEC-002: upload em lote prioritário, upload individual para correção, demais meios preservados e implementados por necessidade. MVP-DEC-003: ficha editorial independente de mídia. MVP-DEC-004: publicação integral, progressiva e programada. MVP-DEC-006/007: TVmaze como fonte principal de metadados; importação administrativa básica admitida no MVP, busca federada acionada por consumidor, registro automático e tradução automatizada POST-MVP. Não obter, copiar ou redistribuir conteúdo sem autorização. Evidência de direitos para arquivo, imagem, metadados, legenda, áudio e distribuição conforme escopo. Conteúdo pronto tecnicamente não implica conteúdo publicável.

A central reduz trabalho repetitivo por associação determinística, operações em lote, filas persistentes e revisão de exceções. Não depende de IA para cada arquivo nem de um serviço externo de processamento no DEV. Não transcodificar acervo na VPS, armazenar vídeos no PostgreSQL ou retransmitir lote pela API quando upload direto é possível. Hostinger plano de controle; Bunny Stream plano de mídia; LocalMediaProvider em DEV/CI. Não antecipar múltiplos provedores ativos, aquisição automatizada, scraping indiscriminado, leitores ou dashboard avançado.

## 2. Arquitetura e responsabilidades

```mermaid
flowchart TD
 E[Entradas autorizadas] --> G[Ingestion Gateway]
 G --> I[Identification and Association]
 I --> R{Associação inequívoca?}
 R -->|Não| H[Revisão humana]
 H --> I
 R -->|Sim| Q[Batch and asset records]
 Q --> T[Transfer Manager]
 T --> P[Media Provider: Local / Bunny]
 P --> M[Processing Monitor]
 M --> V[Technical validation and rights]
 V -->|Falha| X[Exception queue]
 X --> Q
 V -->|Aprovado| C[Publication Manager]
 C --> A[Acervo publicado]
```

CS-04 Catalog possui Work/Episode/metadata/direitos; CS-05 Media possui lote, asset, transferência e processamento; CS-13 Discovery/Editorial possui publicação, palco e shelves; CS-16 Integration implementa adaptadores; CS-17 Audit e CS-18 Telemetry registram evidências mínimas. SVC-CS04-001/002/003, SVC-CS05-001/002 e SVC-CS13-001/002 preservados. UC-CS05-001 IngestBatch e JOB-CS05-001, JOB-CS13-001 e JOB-CS04-001 conforme BACKEND_ARCHITECTURE. Componentes funcionais de ingestão são responsabilidades do monólito modular, não containers ou microsserviços independentes.

## 3. Canais de entrada

| ID proposto | Entrada | Comportamento | Escopo |
|---|---|---|---|
| ING-IN-001 | Upload em lote | Seleção de arquivos/pasta no browser quando suportado; manifesto, revisão e envio direto | MVP prioritário |
| ING-IN-002 | Upload individual | Adicionar/corrigir asset de episódio identificado | MVP |
| ING-IN-003 | URL autorizada | Importação de fonte sob direito e controle; validar origem e transferência | FOUNDATION; implementar por necessidade |
| ING-IN-004 | API de ingestão | Cliente autorizado envia manifesto/referências, mesmos casos de uso | FOUNDATION; por necessidade |
| ING-IN-005 | Pasta monitorada | Agente/worker de origem autorizada detecta arquivos completos | FOUNDATION; por necessidade |
| ING-IN-006 | Manifesto CSV/JSON | Associação declarativa de arquivos, episódios e tracks | Manifesto interno MVP; importação de formatos por necessidade |
| ING-IN-007 | Transferência entre servidores | Preferir transferência direta segura ao provedor | Por necessidade |

Pasta monitorada não implica acesso remoto à máquina do operador sem agente/permissão; filesystem local em DEV é mecanismo de teste distinto. URL/API não autorizam copiar material por acessibilidade pública. Não incluir conector específico como gate do MVP sem aprovação. Para todas entradas, criar representação normalizada IngestionRequest com sourceKind, actor, batch context, item refs, intended association, rights reference e idempotency key. Receber credenciais por mecanismo seguro, nunca gravar em manifesto público. Limitar quantidade/tamanho/formato/concorrência conforme configuração e provedor; limites exatos a medir.

## 4. Separação editorial e audiovisual

Pipeline editorial: cadastrar Work no grafo (ARQ-11), projetar WorkRef/SeasonRef/EpisodeRef no PostgreSQL antes de mutações operacionais; -> aliases/países/gêneros -> temporadas/episódios -> sinopse e comentário editorial -> procedência/licença -> revisão -> publicar ficha quando autorizada. Pode ocorrer antes de mídia. Não inventar sinopse, comentários de usuários, notas ou disponibilidade. Metadados originais e localizados versionados, fonte e licença separadas de material autoral HANA. TVmaze via adapter; dedupe por source/namespace/external_id; título sozinho não identifica obra. Importação administrativa pode preparar ficha para revisão. Tradução automática e auto-cadastro por pesquisa do consumidor fora do MVP.

Pipeline audiovisual: selecionar ficha/episódios -> registrar lote -> identificar/associar -> transferência -> encoding -> validação -> plano de publicação. Se não existe ficha, operador cria ou importa ficha básica autorizada; não publicar automaticamente obra identificada só pelo nome de arquivo. A associação somente se torna operacional após confirmação de identidade e referências SQL sincronizadas; lag/conflito bloqueia ingestão/publicação dependente. Não duplicar ficha ao substituir asset, nem perder progresso. Eixos independentes de produção original, ficha editorial, processamento, direitos, publicação e progresso individual.

## 5. Modelo de lote e manifesto

Reutilizar ENT-MED-001 MediaAsset, ENT-MED-003 IngestionBatch, ENT-MED-004 IngestionItem, ENT-MED-005 MediaProcessingEvent, ENT-MED-006 MediaValidation, ENT-CAT-005 Episode, ENT-CAT-013 ContentRights, ENT-EDT-004/005 PublicationPlan/Item. Não criar segundo inventário canônico.

IngestionBatch: id, actor, source_kind, requested_work/season opcional, manifest_version, created_at, state, counters derivados, operation key. IngestionItem: id, batch_id, original_filename, source_ref segura, size_bytes quando conhecida, checksum quando disponível, intended work/episode/track, association evidence, asset_id, status, attempts, error_code, timestamps. Asset interno permanente, referência externa com namespace. Não persistir arquivo binário, chave Bunny ou token bruto. Estado de lote derivado dos itens ou cache reconciliável, não autoridade independente.

Manifesto exemplo sintético (contrato final em API_CONTRACTS):
```json
{
  "schemaVersion": 1,
  "workId": "work-demo",
  "seasonNumber": 1,
  "rightsRef": "rights-demo",
  "items": [
    {
      "clientItemId": "item-001",
      "fileName": "obra-demo.S01E01.mp4",
      "episodeNumber": 1,
      "kind": "episode-video",
      "sizeBytes": 1000000
    },
    {
      "clientItemId": "item-002",
      "fileName": "obra-demo.S01E01.pt-BR.vtt",
      "episodeNumber": 1,
      "kind": "subtitle",
      "locale": "pt-BR"
    }
  ]
}
```
IDs fictícios não representam UUIDs reais nem prova de direitos. Validar schema/version, escaping CSV, encoding, duplicidade de clientItemId e ausência de alvo. CSV import/export deve tratar formula injection; manifestos não incluem segredos. Referência a arquivo do navegador não autoriza leitura de caminhos arbitrários no servidor. Manifesto descreve intenção, backend valida associação, autorização e disponibilidade.

## 6. Identification Engine e Association Engine

Ordem proposta de decisão:
1. Associação explícita a Episode ID validado pelo operador ou manifesto autorizado.
2. Contexto Work/Season selecionado + padrão determinístico de filename/estrutura.
3. Referência externa inequívoca e mapeada ao catálogo.
4. Sugestões por alias/título, temporada e número; somente para revisão quando houver incerteza.
5. Fila de exceções para conflito, desconhecido, especial ou ambiguidade.

Convenção recomendada: <work-slug>.S01E01.mp4, <work-slug>.S01E01.pt-BR.vtt, S01E01.poster.jpg; aceita outros nomes por parser configurável e revisão, não renomear originais obrigatoriamente. Exemplos E01/E1/EP01 sob contexto explícito podem ser reconhecidos; S02E04 não pode ser associado à temporada 1 por conveniência. Numeração especial, episódios duplos, versões de corte, capítulos não lineares e arquivos sem episódio exigem contrato ou revisão. Não inferir licença, idioma real, qualidade ou identidade de obra só pelo filename. Verificar conflito entre manifesto e nome; não sobrescrever episódio existente automaticamente.

Classificação proposta matched / needs_review / conflict / invalid / duplicate. matched somente com chave de domínio inequívoca e alvo permitido. Registro de regra/evidência de associação; não inventar percentual de confiança. Operador pode selecionar obra/temporada, ajustar linha, aplicar alteração em grupo e confirmar. Sugestão IA opcional futura para ambiguidades, não requisito, sem exportar arquivos ou dados pessoais a serviços externos automaticamente. Não autoaprovar candidatos por similaridade textual. Após confirmação, congelar intenção da versão do lote; reedição auditada e revalidação. Não iniciar upload de item não associado sem política explícita de staging de mídia órfã.

## 7. Deduplicação e versionamento

Chaves internas únicas por lote/item e operação; namespace de referência externa (provider/library/video). Checksum (SHA-256 como referência) quando viável para identificar conteúdo binário exato; size/name não provam igualdade. Não exigir leitura/hash de cada arquivo gigante no browser sem avaliar custo; checksum assíncrono ou do provedor se disponível. Arquivos de mesmo episódio com bytes diferentes podem ser versões legítimas; não descartar sem revisão. Distinguir duplicidade de envio, repetição de webhook, mesmo conteúdo e substituição de edição.

Política proposta:
- mesmo operation key/payload: retornar estado da operação já existente;
- mesma key/payload divergente: conflito;
- mesmo asset conhecido: consultar/reutilizar se permitido, sem criar vídeo remoto duplicado;
- mesmo episódio com novo vídeo: criar versão candidata, validar e trocar referência ativa transacionalmente após aprovação;
- mídia sem referência local ou criação externa com falha de persistência: conciliar antes de nova criação.
Não apagar asset anterior antes de confirmar novo, política de recuperação e direitos. Alterações de duração/timeline exigem regra de compatibilidade do progresso. Idempotência deve sobreviver ao restart e a ações concorrentes.

## 8. Transfer Manager

Upload direto: API cria asset/item, coordena criação no provedor e emite autorização temporária TUS específica para vídeo; navegador envia direto, acompanha bytes confirmados, atualiza status e pede nova autorização quando necessário. LocalMediaProvider expõe servidor HTTP autorizado, pasta montada no Compose e estados simulados; fixtures MP4/HLS/VTT pequenas. Não fazer streaming de grandes arquivos através de Next.js/API em produção.

Fila por item com concorrência limitada (proposta inicial 2–3 uploads simultâneos no browser, ajustar por banda e estabilidade), pause/resume/cancel/retry conforme capacidades. Progresso de transferência em bytes distinto de encoding/validação. Agregado do lote ponderado por bytes conhecidos; se total desconhecido indicar indeterminado, não fingir porcentagem. Não somar transferência e encoding como se fossem grandezas iguais. Persistir estado/referência e checkpoints conforme TUS/adapter; não garantir retomada após fechar navegador se arquivo local não estiver acessível ou credencial expirar. Reautorizar somente com operador e asset elegíveis. Cancelar item sem apagar automaticamente mídia já publicada. Upload com conexão instável não invalida os demais itens.

Origem remota autorizada: preferir fetch direto do provedor quando suportado, com controle de destinos, credenciais e direitos. Se worker intermediário necessário, streaming/buffer limitado, quotas, timeout e cleanup; evitar disco/banda VPS para acervo grande. Proteger SSRF: esquema/host/porta allowlist ou política segura, resolver e validar IP inclusive após redirect, bloquear loopback/link-local/redes privadas/metadata services, DNS rebinding, limitar tamanho e redirects; evitar segredos em URLs e logs. Validar MIME/conteúdo, não confiar apenas extensão. Tratamento de arquivo suspeito e malware conforme política de segurança; não executar arquivos recebidos.

## 9. Processing Monitor e fila de estados

Media states conceituais de DATA_ARCHITECTURE permanecem válidos. IngestionItem possui workflow próprio:
```mermaid
stateDiagram-v2
  [*] --> received
  received --> needs_review
  received --> associated
  needs_review --> associated
  associated --> queued
  queued --> transferring
  transferring --> transferred
  transferred --> processing
  processing --> ready_for_validation
  ready_for_validation --> validated
  ready_for_validation --> needs_review
  transferring --> failed
  processing --> failed
  failed --> queued: retry transfer
  failed --> processing: reconcile/reprocess
  validated --> [*]
```
Estados e transições finais por origem/capacidade; cancelado pode ser terminal conforme fase, pausa quando suportada. Não chamar validated de published. Em produção, Bunny é autoridade sobre fatos de processamento; adapter normaliza códigos, webhook autenticado quando suportado ou tratado como sinal para consulta autenticada; inbox dedupe e polling/reconciliação de pendentes com backoff e rate limit. Eventos atrasados não fazem estado regressar indevidamente. Não depender de um único webhook nem polling agressivo. Worker em PostgreSQL com idempotência, timeout, retry limitado e dead-letter/revisão. Erros classificáveis: origem inválida, associação, arquivo não suportado, credencial expirada, rede, quota, provedor, encoding, validação, direitos e conflito. Diferenciar recuperável de definitivo, registrar correlation ID e mensagem segura.

Lote: draft/awaiting_review/active/completed_with_errors/completed/canceled como referência; terminal somente quando itens atingirem condição definida, não esconder falhas. Validated é conclusão da ingestão, publicação é fluxo separado. Lote parcial mantém sucessos. Limites de backlog, concorrência API/worker e alertas por idade/erros; operação não precisa de dashboard BI.

## 10. Validação técnica e editorial

Checklist por asset/episódio antes de publicação:
- Associação correta à ficha, temporada, episódio, tipo de mídia e versão.
- Asset acessível pelo mecanismo autorizado, status técnico pronto confirmado, duração plausível.
- Reprodução de amostra, imagem/proporção, áudio/idioma/sincronia, legenda/idioma/sincronia quando disponíveis; verificar faixas reais, não inferir de nome.
- Renditions disponíveis e compatibilidade mínima definida em MEDIA_ARCHITECTURE; não exigir 1080p de fonte inferior.
- Integridade verificável (checksum quando disponível), ausência de arquivos truncados, análise de erro do provedor.
- Direitos de distribuição válidos por escopo, período, território e canal; licenças independentes de imagem/legenda/áudio, DRM quando exigido.
- Metadados editoriais/procedência e classificação quando disponível, ausência de promessas falsas.
- Aprovação conforme política operacional; registrar resultado, data, responsável/evidência e motivo de rejeição.

Automatizar verificações determinísticas e técnicas quando dados confiáveis estiverem disponíveis. Revisão humana para direitos, ambiguidades e QC editorial; extensão de amostragem a definir conforme risco e escala. Não afirmar análise completa de vídeo por IA nem garantir ausência de defeito por metadados. Quality gate bloqueia mídia com falha crítica, referência desconhecida ou direitos ausentes. Corrigir e revalidar, não editar status para bypass. Sem transcodificação pesada na VPS. Não exigir inspeção manual de todos os frames; critério de qualidade será homologado.

## 11. Publication Manager — três modalidades aprovadas

| ID proposto | Modalidade | Regra |
|---|---|---|
| ING-PUB-001 | Integral | Publicar atomicamente todos os episódios previstos no plano após todos validados e autorizados |
| ING-PUB-002 | Progressiva | Publicar cada episódio elegível conforme conclusão e autorização |
| ING-PUB-003 | Programada | Definir calendário; worker revalida no instante de execução e publica apenas se elegível |

Plano registra workId, conjunto esperado/versionado, modalidade, autor, calendário/zone, estado e itens. Não assumir quantidade total pela produção se desconhecida; operador define conjunto previsto para publicação integral. Progressiva não implica publicação automática irrestrita: operador autoriza plano, critérios obrigatórios aplicados por item, direitos revalidados. Programada: timezone explícito, timestamps UTC, idempotência por plan/item/version, horário perdido tratado por regra (publicar após atraso ou exigir revisão a definir); se validação/direito falhar, bloquear e sinalizar. Não publicar somente porque relógio atingiu data. “Em breve” exige disponibilidade confirmada e política editorial, não marcação automática de obra sem mídia.

Suspender/revogar por direito expirado, falha grave ou decisão autorizada; acesso verifica vigência mesmo se job atrasado. Publicação e disponibilidade não equivalem a entitlement. Invalidar cache de catálogo e impedir novas autorizações, URL já emitida pode valer até TTL. Preservar ficha editorial quando licença permitir. Retirada física do provedor segue política de direitos/backup, não apagar sem confirmação. Retorno de versão anterior somente se válida e licenciada. Toda operação sensível auditada.

## 12. Backoffice e composição por componentes

PG-104 ficha (BLK-109 WorkEditor, BLK-110 RightsPanel), PG-105 episódios (BLK-111 EpisodeManager), PG-106 ingestão (BLK-112 BatchUpload, BLK-113 IngestionQueue, CARD-008 IngestionItemCard, ELM-018 FileProgress, INP-009 FileInput), PG-107 curadoria/publicação (BLK-114 ShelfEditor, BLK-115 PublicationPlanner), PG-112 operação (BLK-121 JobMonitor, BLK-122 AuditLog). Preservar IDs do COMPONENT_REGISTRY.

Jornada proposta na PG-106:
1. Selecionar/criar lote e contexto da obra/temporada; anexar arquivos ou manifesto.
2. Prévia da associação: filename, tipo, destino, tamanho, estado, conflito; revisão em linha e ação em grupo quando inequívoca.
3. Confirmar itens elegíveis; iniciar transferência com limites.
4. Monitorar por item: bytes, encoding, validação, erro e retry/cancel conforme capacidade.
5. Resolver exceções sem reiniciar lote inteiro; consultar ficha e direitos.
6. Encaminhar itens validados à PG-107, configurar plano e publicar conforme regra.

A tabela de revisão pode ser composição do BLK-103 DataTable dentro de BLK-112/113, não criar componente duplicado. Ações em lote exibem contagem e itens excluídos, confirmação explícita de ações destrutivas, evitar submit duplicado. Estados normal/loading/empty/error/paused/blocked/partial, acessibilidade, filtros por estado e obra. Atualização por polling moderado inicialmente; SSE/WebSocket somente se necessidade comprovada. Página pode ser fechada; servidor mantém processamento independente, mas upload originado no browser pode parar e exigir retomada. Não prometer upload background após fechamento. Gallery usa fixtures e cenários, não expõe credenciais. Novo ID de componente somente se responsabilidade realmente distinta e registry atualizado.

## 13. Contratos e operação

Endpoints conceituais em /api/v1/admin/ingestion:
- POST /batches: cria intenção de lote e manifesto;
- GET /batches/:id: estado e resumo;
- GET /batches/:id/items: itens paginados/filtrados;
- PATCH /items/:id/association: associação autorizada e versionada;
- POST /items/:id/upload-authorization: autorização temporária;
- POST /items/:id/retry ou /cancel: ação idempotente condicionada a estado;
- POST /items/:id/validation: resultado de revisão autorizado;
- POST /admin/publication: criar/executar plano conforme contrato final.
Webhooks em /api/webhooks/media, autenticação/verificação específica de provedor, inbox e reconciliação. Endpoints e nomes indicativos; API_CONTRACTS define DTO/status/erros, autorização e limites. Não permitir cliente forjar ready/published, provider ID alheio ou aprovação de direitos. Operador/editor/curador e admin conforme matriz pendente. Registro auditado de autor, alvo, antes/depois mínimo, motivo e timestamp. Sem segredos ou mídia bruta em logs.

Métricas MVP: itens/bytes por lote, tempo de transferência/encoding/validação, falhas e backlog, assets órfãos, atraso de publicação, custo de storage/transferência faturável, quantidade de itens validados/publicados. Registrar eventos mínimos, sem dashboard analítico novo. Relatórios operacionais e logs acessíveis por permissão.

## 14. Falhas e recuperação

| Cenário | Resposta esperada |
|---|---|
| Nome ambíguo | revisão humana, não associar por adivinhação |
| Episódio já possui asset | distinguir duplicidade e nova versão; não sobrescrever |
| Upload parcial | preservar item/ref, retomar quando suportado |
| Credencial expirada | reautorizar após validação, sem chave privada |
| Browser fechado | processamento remoto prossegue se upload concluído; retomar upload pendente quando possível |
| Provedor criou asset e API caiu | conciliar, evitar duplicar |
| Webhook repetido/ausente/fora de ordem | dedupe + consulta autenticada |
| Encoding falhou | erro individual, retry conforme causa |
| Direitos ausentes/expirados | bloquear publicação e novas autorizações |
| Lote parcialmente válido | manter sucessos; integral aguarda conjunto esperado |
| Publicação agendada atrasada | revalidar, sinalizar e aplicar política de atraso |
| Restore dos dois bancos | reconciliar IDs/revisões, estado Bunny e planos, não republicar/recriar cegamente |

Temporários com quota, prazo de retenção e cleanup seguro; não apagar master ou evidência necessária sem política. Backup do banco não recupera mídia excluída, ver MEDIA_ARCHITECTURE. Direitos/licenças governam retenção de cópias e exclusão. Reprocessamento não deve enviar notificações ou publicar duas vezes.

## 15. Testes, homologação e critérios de aceite

DEV/CI: fixtures sintéticas/autorais, lote misto com S01E01/S01E02, arquivos duplicados, título ambíguo, legenda, falha de transferência e encoding simulado, revisão, retry, pausa, cancelamento, restart worker, webhook duplicado/atrasado, publicação integral/progressiva/programada, expiração de direitos, tentativa não autorizada. Testar manifestos inválidos, idempotência concorrente, traversal, SSRF quando origem remota implementada, limites de tamanho e quota, isolamento de ambiente. Verificar que ficha sem mídia continua disponível editorialmente quando autorizada. Testar UI cards, estados, bulk actions e recuperação de página.

Staging real: Bunny isolada, upload direto TUS e retomada, referência preservada, transcodificação, múltiplos episódios e erros, consulta/reconciliação, proteção de recursos, reprodução e QC. Validar política de qualidade/DRM/direitos e custo. Não testar com acervo não autorizado. Medir tempos e limites reais antes de fixar throughput. Gate: operador recebe lote, identifica/associa, corrige exceções, envia, acompanha, valida e publica pelas três modalidades; assinante autorizado reproduz e retoma. Sem bypass de direitos/pagamento, mocks em produção ou credenciais expostas. Evidências PR/CI/staging.

## 16. Sequência e pendências

EP-00 contratos e fixtures; EP-02 player local; EP-03 ficha + lote + MediaProvider local + validação/publicação; EP-04 identidade/entitlement e operação comercial; EP-05 Bunny real; EP-06/07 homologação e lançamento. Não esperar todos conectores para o primeiro lote. APIs adicionais, pasta monitorada, transferência direta entre servidores, importação declarativa avançada e IA para exceções por demanda e decisão.

Aprovado: upload em lote prioritário, demais meios previstos, ficha independente, três modalidades, Hostinger+Bunny, pasta local mockada, componentes reutilizáveis e fluxo de deploy. Propostas: IDs ING, manifesto, padrões de filename, regras determinísticas de associação, fila de revisão, 2–3 uploads simultâneos, estados, endpoints e UX operacional. Pendentes: limites reais, QC/amostragem, política de atraso/cancelamento, direitos por canal/território, biblioteca de jobs, retenção de masters/temporários, regra de substituição de timeline e capacidade de cada conector. Nenhum software, lote, integração ou teste executado por este documento.
