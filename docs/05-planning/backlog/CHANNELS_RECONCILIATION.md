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
- Lint, tipos, build, 217 testes Node sem skips, 42 componentes e Chromium
  de identidade/canais/operações passaram, com fornecedores sintéticos.

## Evidência integrada · 21/12/2026

Canais e amostra foram integrados juntos pela
[PR #207](https://github.com/delmacy/hana-media-system/pull/207), em f8b290b.
A árvore integrada é idêntica ao head 7fc10fe aprovado. #192, #193 e o rascunho
intermediário #206 foram encerrados após essa verificação.

- [CI completo](https://github.com/delmacy/hana-media-system/actions/runs/50805821084)
  e [links](https://github.com/delmacy/hana-media-system/actions/runs/50805821302)
  passaram no head combinado, incluindo a nova amostra offline.
- Passaram árvore persistente legada e operacional, 48 E2E, 23 Cinema,
  painel de escopo/móvel e 27 testes de governança. Snapshots intactos.
- O teste operacional cobre sessão legada sem MFA, host incorreto, grants de
  leitura/escrita, prova antiga, operador desativado e revogação.
- Falhas de preparação corrigidas: campos inválidos no cookie de teste e build
  ausente de @hana/integrations no job de navegador. O CI combinado passou com
  as correções. A execução isolada de #206 ficou na instalação do Chromium e
  foi cancelada após sua substituição pelo head completo aprovado de #207.
- Cloud: SQL atualizado de 19 para23, grafo12, cinco universos e editor local
  preservados; checksums anteriores intactos. Frontend/API respondem200 na
  interface de rede; readiness confirma os dois bancos. Login BFF com a origem
  Cloud e leitura/reload do painel no Chromium passaram. A sessão local expirada
  foi renovada; fornecedores reais e modo operacional permanecem desligados.

As validações por localhost sem a origem Cloud receberam403 como esperado pela
configuração de origem; a verificação do BFF usou a origem publicada. Não houve
relaxamento de origem, sessão, tolerância ou controle de autorização.

Homologação de fornecedores, cadastro/recuperação, ciclo de credenciais e
aparelhos reais continuam pendentes. Integração de código não é aceite comercial.
