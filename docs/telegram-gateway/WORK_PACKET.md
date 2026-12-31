# TG-G1-G2 · Centralização e fila persistente

Base: 0c2c548ceb39a6fd70b333c7516e656f35d7c87a. Escopo autorizado em branch dedicada: HANA Lite experimental, registro de fornecedores/canais, fila e contratos de execução e recuperação, sem alteração dos módulos do MVP principal. Referências: ARQ-01, ARQ-04, ADR-DATA-001, QA-001, SEC-006/008/012/014, GOV-MAIN-001; [plano do Gateway](PLAN.md), [registro](REGISTRY.md).

Aceite: preservar código próprio e migrações sanitizados; nenhuma credencial, canal real, acervo ou sessão em Git; fila com deduplicação, autorização por mídia, claim e lease, heartbeat, pausa, retries limitados e reconciliação de operação externa incerta; validação em PostgreSQL descartável sem Telegram. Excluído: cobrança, acesso de clientes, migração produtiva, envio real, deploy, alteração da main. Papel executor: AGT-007/008. Revisão e gates por PR; status DEV até evidência CI; API autenticada do worker permanece etapa separada.


Implementação G2: [ORCHESTRATOR.md](ORCHESTRATOR.md). Validação local: 6 testes worker + 2 HANA Lite e sintaxe Python/JS. PostgreSQL isolado e claims concorrentes configurados no CI; aceite depende do resultado. Adapter real, endpoint remoto, deploy e homologação de mídia permanecem fora desta entrega.

## TG-G3

Base 95542abd666c68d797ca9c105d29ee620f193ad3; escopo API privada autenticada, atribuição de canais ao worker, adapter oficial da ponte e testes mock-first. Critérios: isolamento cross-worker, credencial revogável, role restrita, claims grant-aware, publicação após gate durável, integridade relay, concorrência limitada. [Contrato e roteiro](WORKER_INTEGRATION.md). Local: 19 testes Python aprovados; integração PostgreSQL e construtores Telethon via CI. Fora do escopo: ativação do PC, acervo real, produção e merge.
