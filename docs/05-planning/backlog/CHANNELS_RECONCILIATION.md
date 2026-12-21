# INT-RECON-003 — Canais e MFA com catálogo preservado

Base: 1cd5e19 (#204). Autorização: integrar PRs pendentes preservando painel e
árvore. Referências: INT-01, FO-10/12, BO-08, ARQ-07, QA-001.

Reconciliar #192; mover migrações 21/22 da origem para22/23 sem alterar1–21.
Manter allowedDevOrigins e o checkout existente. Integrar provas Telegram,
entrega/recibos WhatsApp e MFA de operador somente com adaptadores sintéticos
nos testes; nenhum fornecedor real será ativado.

A origem administrativa e a credencial de serviço são independentes do cliente.
Quando operações estão habilitadas, a árvore deve usar a sessão MFA e os grants
operacionais; o canal legado de código não pode contornar esse controle.
Preservar acesso local existente quando o modo operacional estiver desligado.

Aceite: upgrade/replay, provas válidas/expiradas/repetidas, sessão/conta/origem,
recibos, grants e prova recente na árvore; lint/tipos/build, testes e Chromium,
regressões visuais intactas e CI do head integrado. Registrar lacunas de cadastro,
recuperação, fornecedores e aparelhos reais sem declarar homologação externa.

## Conciliação

- Migrações 1–21 preservadas integralmente; canais/recibos usam22/23.
- O catálogo operacional usa o cookie de operador, verifica escopos e prova
  recente no Nest e não aceita o formulário legado. Consultas e saída continuam
  disponíveis ao operador somente de leitura; revogação/desativação é imediata.
- Host do cliente não serve a árvore nem sua API em modo operacional. O link
  Ver site aponta para a origem do cliente; o logo mantém a navegação administrativa.
- O CI executa a jornada persistente nos modos local e operacional; o segundo
  verifica também recusa de sessão legada, ausência de escrita e prova antiga.
- Até aqui passaram lint, tipos, build, 217 testes Node, 42 componentes e Chromium
  de identidade/canais/operações com fornecedores sintéticos. As regressões da
  árvore e o CI do head reconciliado ainda precisam concluir.
