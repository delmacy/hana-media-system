# Decisões · Sprint 004

## 17/12/2026 · S004-v1

- Base de análise `b8dd9048accd8b11b43efba11361fbad19762411`. [Parecer e decisão de produto](../../backlog/S004-v1.md) no commit `bcd8d120a52d5a25225471c8a67757319907217d`.
- PdM no Orca — `run_04213eb4dc3d` / `task_c0d8e791898d`.
- PjM no Orca — `run_7ecd7b667f03` / `task_eeb0fcc9c1a2`. Planejamento somente leitura. Ambos os resultados foram validados sobre a mesma base.
- PO aprovou o escopo e a elaboração do plano. Em seguida aprovou a execução progressiva, o teto de 465 minutos de agentes e o fuso do simulador. Calcular em `America/Sao_Paulo` e armazenar instantes em UTC. Testar a virada local do dia e do mês. Não inferir regras de um futuro fornecedor.

## Revisão da proposta do PjM

A proposta inicial de seis nós e 390 minutos reunia as regras comerciais na integração. A revisão separou três responsabilidades de 25 minutos cada, sem ampliar o cenário. O [simulador](../../../../packages/integrations/src/payment-webhook.ts) precisa de um instante verificável. O texto single-pass e a data de recebimento não bastam. Assinaturas calcula o período. Direitos de acesso verifica a concessão. O PO aprovou o teto revisado de 465 minutos. A numeração do [DAG](DAG.json) substitui a do parecer inicial.

QA só lê os resultados ou executa testes existentes. Os testes ficam com os donos dos respectivos módulos, conforme a [matriz de responsabilidades](../../SPECIALIST_BOUNDARIES.md). Se faltar cobertura, devolver ao responsável e bloquear o aceite. Não criar automaticamente pacotes corretivos.

## Condições de integração

- A [PR #109](https://github.com/delmacy/hana-media-system/pull/109) contém versões concorrentes de migrações. Conferir o histórico e checksums antes de reservar a próxima versão livre. Não reaplicar o rascunho, reescrever a v16 ou apagar histórico. Parar diante de divergência já aplicada e apresentar estratégia de compatibilidade.
- Antes de liberar os pacotes, fixar o contrato de confirmação, a origem confiável da oferta e a evidência do universo contratado. Não aceitar uma permissão ampliada por alteração posterior na oferta. Não inferir confirmação de uma entrada antiga. Não registrar segredo ou payload sensível.
- O recebimento persiste a prova e pode permanecer pendente. A aplicação posterior confirma todos os efeitos em conjunto. Somente S4-05 escreve esses efeitos. Uma segunda referência para pedido pago, falta de prova ou assinatura preexistente exige análise sem benefício adicional.
- Preservar o comportamento anterior dos testes sintéticos. Não usar o mock em produção. Alterações de contrato fora dos caminhos previstos voltam para planejamento. O EC verifica dependências por evidência integrada e liga IDs nativos ao despachar tarefas no mesmo Run.

## Liberação progressiva · 17/12/2026

PO em 17/12/2026 aprovou a execução progressiva da S004-v1, #128, até 465 minutos de agentes, uma tentativa por tarefa, somente Codex na assinatura existente. Calcular a vigência em America/Sao_Paulo e persistir os instantes em UTC. Sem nova tentativa automática ou transferência de saldo entre nós. Sem deploy, cobranças ou acesso a dados reais.

- Na base fb3e3cc37e3b6081d37e12b7c5a2ee56a26139de, a última migração da main é v16. Reservar v17 apenas na linha da main para S4-01 em PostgreSQL descartável, após confirmação do responsável de dados e Guardião. Manter a #109 isolada. Bloquear versão concorrente integrada, lacuna ou checksum divergente. Reconciliar o histórico antes de qualquer uso persistente.
- Para a primeira ativação, o simulador vincula o instante confirmado ao recurso autenticado e ao evento. A aplicação preserva esse instante e a versão da oferta com o universo contratado. Calcular o fim pelo calendário local, sem usar o instante de recebimento ou de nova tentativa. Sem prova confiável, não conceder.
- O DAG conserva o estado inicial sem despacho automático. Exigir conferência no SHA corrente e evidência aceita de cada dependência antes da liberação no Orca. A entrega #128 acompanha o andamento.
