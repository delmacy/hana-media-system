# G2 — Orquestrador persistente de transferências

**Escopo:** control plane experimental, isolado da main. O código não envia mídia por si só. O adapter real da ponte e o endpoint remoto autenticado ainda precisam de integração/homologação. Não aplicar G2 ao Supabase ativo antes da aprovação.

## Fluxo

1. O backend cadastra a mídia identificada por canal + mensagem, atribui uma variante canônica (obra/episódio/edição/áudio/legenda), tamanho esperado, estado de permissão da plataforma e comprovação de direitos por território/universo. Acesso e possibilidade de download não equivalem a licença de redistribuição. Bloqueios da plataforma devem ser respeitados.
2. O backend enfileira a variante para universo, mercado e idioma da audiência. G1 resolve o volume aberto; a rota fica fixada. G2 volta a checar autorizações do fornecedor e da mídia. Uma variante já enfileirada para o mesmo escopo recebe o mesmo job, inclusive de outro fornecedor ou após rotação de volume.
3. Workers ativos renovam presença; claim atômico com SKIP LOCKED e lock do worker impede duas capturas do mesmo job. Limite de jobs e orçamento compartilhado de buffer são verificáveis no banco; prioridade 3 > 2 > 1 > 0. O default de 300 MiB é configurável, não um objetivo de consumo. Uma reserva é teto, não alocação física; o adapter real deve impor backpressure e medir o pico efetivo.
4. Download/upload de partes pode ocorrer em paralelo na rota relay somente se explicitamente permitida, sem criar mensagem. Direct utiliza uma operação permitida pelo Telegram sem baixar/recarregar. O adapter deve verificar permissões em tempo real e não contornar restrições. O protocolo de staging depende da API e precisa ser validado; não presume que APIs possam anexar partes arbitrariamente.
5. A cada 15 s o worker envia progresso e renova lease de 90 s. Os contadores são cumulativos por tentativa: bytes baixados, bytes enviados, pico de buffer; ACK e timestamps para velocidades. A publicação final é serializada por destino.
6. Antes de chamar o Telegram, gravar e COMMITAR publishing. Após retorno, gravar o identificador real e o estado verifying. Verificar a mensagem no destino e a integridade; relay requer tamanho e SHA-256 verificado. Direct exige evidência e tamanho, sem afirmar hash inexistente.
7. published é o ponto de entrada da indexação no catálogo: backend indexa idempotentemente (chave do job/variante e mensagem) e então confirma indexed. Ainda não há integração produtiva com o catálogo.

## Durabilidade e falhas

| Estado | Tratamento |
|---|---|
| queued / retry_wait | aguarda slot, janela de retry e elegibilidade |
| leased / transferring | lease associada ao worker e token; expiração pode reabrir tentativa limitada |
| publishing / verifying | possível efeito externo; nunca há reenvio automático, mesmo após timeout |
| reconcile_required | operador verifica destino; bloqueia finalização de novas publicações naquele destino |
| published / indexed | registro de mensagem única e evidência; não repete publicação |
| blocked / failed / cancelled | exige intervenção explícita |

FLOOD_WAIT: uma pausa persistente global conserva o maior prazo informado; nenhum worker, conta ou canal deve ser usado para contorná-la. Erros pré-publicação: backoff exponencial, 3 tentativas por padrão. Reaper periódico restaura jobs expirados ou coloca em reconciliação; jobs sem direitos ou com rota alterada ficam bloqueados. Após verificar no canal, administrador registra evidência da presença (msg, tamanho/hash) ou ausência inequívoca. Não existe garantia de exactly-once perante um serviço externo; o sistema opta por parar em caso de incerteza. Em caso de ausência, nova tentativa obedece autorizações, pausa e limite. Reabertura ou troca de destino de jobs bloqueados ainda não é automatizada, para evitar perda de histórico.

## Execução e escalabilidade

- Banco e fila guardam apenas metadados. O worker armazena/transfere bytes no PC ou VPS. Nunca enviar arquivos de mídia ao banco.
- Cada slot relay declara teto de buffer. Exemplo inicial: 6 MiB por job, orçamento 300 MiB, limite 2; homologar 2→5→10 por configuração após medir velocidade, memória real e limites da API. Este exemplo não é desempenho medido.
- Worker Python: protocolo de adapter, heartbeat, admission control, tratamento de falhas e cliente PostgreSQL para ambiente servidor confiável. O processo remoto PC não deve receber DSN/service_role. O endpoint autenticado (ainda não implementado) deverá derivar worker_id da credencial, separar operadores de workers e restringir RPCs; não expor schema ao Data API público.
- O scheduler do backend deve chamar reap_transfers regularmente, renovar worker a cada tick, monitorar retries e reconciliações. Planejamento inicial: um worker no PC (2 slots), depois VPS; aumentar somente por dados reais. O limite de 20 slots é um teto de configuração, não promessa de taxa API.
- Dependência do cliente SQL: psycopg 3 no ambiente servidor. Sem dependências externas no teste do worker.
- CI usa PostgreSQL descartável, sem Telegram, sem Supabase ativo e sem credenciais. Exercita G1 (500 fornecedores, 500 fontes, 60 destinos), G2 (deduplicação, prioridade, slots/buffer, direitos, ACK, pausa, expiração, retries, reconciliação), concorrência em múltiplas conexões e testes unitários offline. Não comprova throughput nem envio real.

## Próximos gates

1. CI verde; revisar SQL e role grants.
2. Implementar endpoint autenticado: claim, progresso, ACK/reconciliação com autorização de operador; observabilidade e heartbeat de instância.
3. Adapter autorizado da ponte: confirmar API compatível com staging, backpressure físico, prova de integridade, retomada e falha simulada; jamais contornar proteção de conteúdo.
4. Homologar em ambiente isolado com mídia própria e dois canais de teste explicitamente autorizados; medir 2, 5 e 10 concorrentes.
5. Somente após aprovação: migration G2 no Supabase ativo, iniciar worker PC em modo conservador; VPS após 5–6 canais validados.

## Evolução G3

O [pacote G3](WORKER_INTEGRATION.md) implementa API autenticada, role SQL restrita, grants origem/destino por worker, verificação final antes do envio e adapter Telethon mock-first. O G2 permanece como base; o G3 deve ser aplicado em staging antes de executar a API/worker. Homologação de envio real ainda é pendente.
