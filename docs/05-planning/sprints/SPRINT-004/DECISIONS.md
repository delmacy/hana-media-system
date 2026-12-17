# Decisões · Sprint 004

## 17/12/2026 · S004-v1

- Base de análise `b8dd9048accd8b11b43efba11361fbad19762411`. [Parecer e decisão de produto](../../backlog/S004-v1.md) no commit `bcd8d120a52d5a25225471c8a67757319907217d`.
- PdM no Orca — `run_04213eb4dc3d` / `task_c0d8e791898d`.
- PjM no Orca — `run_7ecd7b667f03` / `task_eeb0fcc9c1a2`. Planejamento somente leitura. Ambos os resultados foram validados sobre a mesma base.
- PO aprovou o escopo e a elaboração do plano. Execução, orçamento e fuso de referência para o mês contratual continuam pendentes. Proposta para o simulador brasileiro — calcular em `America/Sao_Paulo` e armazenar instantes em UTC. Testar a virada local do dia e do mês. Não inferir regras de um futuro fornecedor.

## Revisão da proposta do PjM

A proposta inicial de seis nós e 390 minutos reunia as regras comerciais na integração. A revisão separou três responsabilidades de 25 minutos cada, sem ampliar o cenário. O [simulador](../../../../packages/integrations/src/payment-webhook.ts) precisa de um instante verificável. O texto single-pass e a data de recebimento não bastam. Assinaturas calcula o período. Direitos de acesso verifica a concessão. O teto revisado de 465 minutos requer aprovação própria. A numeração do [DAG](DAG.json) substitui a do parecer inicial.

QA só lê os resultados ou executa testes existentes. Os testes ficam com os donos dos respectivos módulos, conforme a [matriz de responsabilidades](../../SPECIALIST_BOUNDARIES.md). Se faltar cobertura, devolver ao responsável e bloquear o aceite. Não criar automaticamente pacotes corretivos.

## Condições de integração

- A [PR #109](https://github.com/delmacy/hana-media-system/pull/109) contém versões concorrentes de migrações. Conferir o histórico e checksums antes de reservar a próxima versão livre. Não reaplicar o rascunho, reescrever a v16 ou apagar histórico. Parar diante de divergência já aplicada e apresentar estratégia de compatibilidade.
- Antes de liberar os pacotes, fixar o contrato de confirmação, a origem confiável da oferta e a evidência do universo contratado. Não aceitar uma permissão ampliada por alteração posterior na oferta. Não inferir confirmação de uma entrada antiga. Não registrar segredo ou payload sensível.
- O recebimento persiste a prova e pode permanecer pendente. A aplicação posterior confirma todos os efeitos em conjunto. Somente S4-05 escreve esses efeitos. Uma segunda referência para pedido pago, falta de prova ou assinatura preexistente exige análise sem benefício adicional.
- Preservar o comportamento anterior dos testes sintéticos. Não usar o mock em produção. Alterações de contrato fora dos caminhos previstos voltam para planejamento. O EC verifica dependências por evidência integrada e liga IDs nativos ao despachar tarefas no mesmo Run.
