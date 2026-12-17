# Pacotes propostos · Sprint 004

[Planejamento](PLANNING.md) · [Grafo](DAG.json) · [Critérios](../../backlog/S004-v1.md)

**Liberação progressiva autorizada.** O DAG mantém o bloqueio inicial. Acompanhar as liberações individuais no [quadro](https://github.com/users/delmacy/projects/9/views/4) e no Orca. Uma tentativa por nó após liberação. Base de análise `b8dd9048accd8b11b43efba11361fbad19762411`. Atualizar e validar os caminhos a cada liberação. S4-01 a S4-06 incluem testes focados e regressão das áreas afetadas. Usar os checks da PR e da main e evidência real de PostgreSQL nos testes de persistência. Nenhuma porta local.

| ID | Entrega | Depende de | Esforço | Limite (min) |
|---|---|---|---|---:|
| S4-01 | Preparar o banco para a primeira ativação | S003-v1 | high | 50 |
| S4-02 | Autenticar o instante da confirmação simulada | S003-v1 | high | 25 |
| S4-03 | Calcular o primeiro período mensal | S003-v1 | high | 25 |
| S4-04 | Delimitar o direito comercial de Doramas | S4-03 | high | 25 |
| S4-05 | Aplicar todos os efeitos em uma transação | S4-01 | xhigh | 80 |
| S4-06 | Ligar a confirmação à ativação recuperável | S4-02, S4-03, S4-04, S4-05 | high | 60 |
| S4-07 | Comprovar o fluxo completo em PostgreSQL | S4-06 | high | 70 |
| S4-08 | Revisar isolamento e consistência financeira | S4-06 | xhigh | 35 |
| S4-09 | Conferir as evidências de encerramento | S4-07, S4-08 | medium | 30 |

## S4-01 · Preparar o banco para a primeira ativação

`hana-data-relational` · Integridade do histórico de migrações · 50 min.

Reservar versão livre após conferir #109. Adicionar evidência da confirmação, período, vínculo oferta–universo e restrições de unicidade para os efeitos. Não reescrever v16.

**Aceite** — Banco vazio, upgrade v16, checksums e reaplicação. Entradas legadas sem prova permanecem sem concessão.

**Travas** — migrations, commercial-schema.

**Escrita prevista**

- `packages/database/src/health.ts`
- `packages/database/src/migrations.test.ts`

## S4-02 · Autenticar o instante da confirmação simulada

`hana-integration-gateways` · Autenticidade do instante financeiro · 25 min.

Expor o instante verificado no contrato do simulador, confrontando a notificação assinada com o recurso consultado. Manter o recebimento anterior compatível.

**Aceite** — Alteração, ausência ou divergência não fornecem prova válida. Reenvio idêntico conserva o instante original.

**Travas** — mock-confirmation.

**Escrita prevista**

- `packages/integrations/src/payment-webhook.ts`
- `packages/integrations/src/mock.ts`
- `packages/integrations/src/mock.test.ts`

## S4-03 · Calcular o primeiro período mensal

`hana-backend-subscriptions` · Limites contratuais do período · 25 min.

Função pura com fuso explícito. Início inclusivo na confirmação e fim exclusivo no mês seguinte, mesmo horário e ajuste ao último dia.

**Aceite** — Relógio fixo, 31/01 para 28 ou 29/02, dezembro para janeiro, limites exatos. Sem renovação, escrita ou carência.

**Travas** — subscription-period.

**Escrita prevista**

- `apps/api/src/subscription-period.ts` (novo)
- `apps/api/src/subscription-period.test.ts` (novo)

## S4-04 · Delimitar o direito comercial de Doramas

`hana-backend-entitlements` · Isolamento da concessão · 25 min.

Função pura de elegibilidade vinculada à conta, à oferta contratada, ao universo e ao período. Sem conceder autorização de mídia.

**Aceite** — Negar outra conta, outro universo, oferta ambígua e instantes fora do período. Aceitar início e último instante válido.

**Travas** — single-entitlement.

**Escrita prevista**

- `apps/api/src/entitlement-single.ts` (novo)
- `apps/api/src/entitlement-single.test.ts` (novo)

## S4-05 · Aplicar todos os efeitos em uma transação

`hana-data-relational` · Atomicidade do pagamento e do benefício · 80 min.

Persistir a prova verificada na entrada. Em transação única de aplicação, bloquear e reconferir pedido e evidência. Gravar pagamento, assinatura, concessão, auditoria e outbox, marcar pedido pago e evento processado. Exportar a operação.

**Aceite** — Falha pré-commit reverte o conjunto, preservando a entrada. Reinício, concorrência e replay pós-commit não duplicam efeitos nem alteram vigência. Referência conflitante não gera segunda ativação.

**Travas** — commercial-schema, payment-activation.

**Escrita prevista**

- `packages/database/src/payment-inbox.ts`
- `packages/database/src/payment-inbox.test.ts`
- `packages/database/src/payment-activation.ts` (novo)
- `packages/database/src/payment-activation.test.ts` (novo)
- `packages/database/src/index.ts`

## S4-06 · Ligar a confirmação à ativação recuperável

`hana-backend-payments` · Vínculo financeiro à conta · 60 min.

Revalidar conta, oferta, universo, contexto, pedido, valor e moeda. Conservar a entrada durável, recuperar sua prova após reinício e usar as regras puras e a operação única. Somente teste interno.

**Aceite** — Confirmar resultado só após commit. Provar evento falso, legado, pagamento divergente, oferta alterada, assinatura preexistente, concorrência e retomada com relógio controlado.

**Travas** — payment-activation.

**Escrita prevista**

- `apps/api/src/payment-inbox.ts`
- `apps/api/src/payment-inbox.test.ts`
- `apps/api/src/payment-activation.ts` (novo)
- `apps/api/src/payment-activation.test.ts` (novo)

## S4-07 · Comprovar o fluxo completo em PostgreSQL

`hana-qa` · Cobertura de falhas financeiras · 70 min.

Auditoria independente somente leitura no SHA integrado. Executar ou verificar testes reais dos proprietários dos módulos no CI, sem editar código ou testes.

**Aceite** — Mapear os seis critérios do escopo a evidências, incluindo falhas, reenvio em novo processo, concorrência, fevereiro, conta e universo. Bloquear se faltar prova ou houver teste essencial ignorado.

**Travas** — commercial-schema, payment-activation.

Somente leitura.

## S4-08 · Revisar isolamento e consistência financeira

`hana-code-security-review` · Risco de acesso indevido · 35 min.

Examinar o mesmo SHA do QA, integridade da prova e autorização por conta. Revisão somente leitura.

**Aceite** — Verificar replay e corridas, restrições SQL, isolamento do mock e ausência de dados reais. Achados impeditivos voltam para decisão.

**Travas** — Nenhuma.

Somente leitura.

## S4-09 · Conferir as evidências de encerramento

`hana-engineering-coordinator` · Conferência final de evidências · 30 min.

Consolidar dependências aceitas, revisões, PRs, checks e saldo em parecer de entrega somente leitura.

**Aceite** — Exigir checks obrigatórios e links verdes no SHA de cada PR e da main, evidência de QA e revisão sem bloqueio. Não encerrar o marco comercial inteiro.

**Travas** — Nenhuma.

Somente leitura.
