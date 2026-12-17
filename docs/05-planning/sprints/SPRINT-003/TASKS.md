# Tarefas · Sprint 003

[Entrega #120](https://github.com/delmacy/hana-media-system/issues/120) · [Marco Sprint 003](https://github.com/delmacy/hana-media-system/milestone/3) · [Painel](https://github.com/users/delmacy/projects/9/views/4)

Base de análise `2b66d41cfee4584275655170a56723bcfdbc85dd`. Atualizar o SHA da main, conferir o diff e revalidar cada pacote antes de iniciar. O PO autorizou até 420 minutos no total e uma tentativa por tarefa, com exceção posterior de uma segunda tentativa para S3-02. Consulte a [entrega](DELIVERY.md). Cada liberação exige a validação das dependências pelo Guardião.

## Dependências

```mermaid
flowchart TD
    A["S3-01 · Persistência"] --> B["S3-02 · Simulador"]
    B --> C["S3-03 · Conciliação"]
    C --> D["S3-04 · QA"]
```

A regra inicial previa uma tentativa por tarefa, sem servidor ou porta local reservada. Estimativas em minutos de agente. O coordenador deve registrar os IDs nativos de tarefa apenas após autorização e conferir as evidências entre Runs. O [grafo legível por máquina](DAG.json) preserva a proposta inicial e registra o resultado em delivery. O [painel](https://github.com/users/delmacy/projects/9/views/4) acompanha a execução.

## S3-01 · Persistir intenção e evento pendente

Persistir conta, versão da oferta, valor em centavos, moeda e referência estável da intenção. Vincular o evento à intenção por referência durável e impedir duplicação pela chave do provedor, contexto e evento.

- Responsável — `hana-data-relational`
- Dependências — Compatibilidade das migrações da #109
- Estimativa — 120 min · high · 1 tentativa
- Reservas — migrations, commercial-schema
- Condição — Reservar a v16 exclusivamente na main para testes em PostgreSQL novo. Exigir confirmação da reserva pelo responsável de dados e validação do Guardião na base atual. Bloquear histórico desconhecido, com lacuna ou checksum divergente. Manter a #109 isolada.

**Aceite.** Testar banco vazio, atualização da v15, reaplicação e rollback em banco descartável. Disputar a mesma chave com duas conexões. Obter uma linha pendente e um único ID. Rejeitar conflito sem sobrescrever o registro. Incluir lacuna, versão desconhecida e checksum divergente. Confirmar que não há efeitos parciais.

Caminhos autorizados após liberação

- `packages/database/src/health.ts`
- `packages/database/src/migrations.test.ts`
- `packages/database/src/checkout-intent.ts`
- `packages/database/src/checkout-intent.test.ts`
- `packages/database/src/payment-inbox.ts`
- `packages/database/src/payment-inbox.test.ts`
- `packages/database/src/index.ts`

## S3-02 · Verificar o checkout e o evento simulados

O PO autorizou a segunda e última tentativa com esforço alto. As duas consumiram 11 minutos contabilizados dos 90 deste pacote.

Definir o contrato mínimo do simulador e o retorno verificado. Vincular o identificador assinado ao recurso consultado e preservar a referência da intenção. Garantir que a repetição não crie outro checkout.

- Responsável — `hana-integration-gateways`
- Dependências — S3-01
- Estimativa — 90 min · medium · 1 tentativa inicial
- Reservas — payment-adapter
- Condição — Aceite de S3-01 e contrato estável dos identificadores. Não confiar em campos financeiros fornecidos pelo navegador.

**Aceite.** Recusar origem inválida, assinatura adulterada, recurso trocado e termos conflitantes. Repetir o mesmo pedido usando uma instância nova do simulador a partir de dados confiáveis. Nenhum acesso a provedor real.

Caminhos autorizados após liberação

- `packages/integrations/src/contracts.ts`
- `packages/integrations/src/mock.ts`
- `packages/integrations/src/mock.test.ts`
- `packages/integrations/src/payment-webhook.ts`
- `packages/integrations/src/index.ts`

## S3-03 · Conciliar o pagamento simulado com o pedido

Usar serviço interno de teste com conta autenticada sintética e oferta Single Pass. Recuperar a intenção no banco, conferir pedido, referência do provedor, valor e moeda. Confirmar recebimento só após gravação durável do evento pendente.

- Responsável — `hana-backend-payments`
- Dependências — S3-02
- Estimativa — 120 min · high · 1 tentativa
- Reservas — checkout-inbox
- Condição — Aceite de S3-02 com as referências de S3-01. Nenhum endpoint público, publicação de oferta ou operação financeira real.

**Aceite.** Exercitar o serviço com PostgreSQL. Evento inválido ou pedido desconhecido não grava evento nem altera a intenção. Duplicatas válidas retornam o mesmo ID. Uma falha de gravação não gera confirmação. Sem assinatura comercial ou direito de acesso. Incluir o cenário de reinício e as entregas simultâneas em apps/api/src/payment-inbox.test.ts, descoberto pelo npm test do workspace após compilação.

Caminhos autorizados após liberação

- `apps/api/src/checkout-intent.ts`
- `apps/api/src/checkout-intent.test.ts`
- `apps/api/src/payment-inbox.ts`
- `apps/api/src/payment-inbox.test.ts`

## S3-04 · Comprovar concorrência, recuperação e ausência de efeitos comerciais

Conferir a execução independente da suíte contra PostgreSQL descartável no CI. Examinar as provas de reinício com nova instância do processo sem apagar o banco, e registrar o parecer no Orca com links e SHA.

- Responsável — `hana-qa`
- Dependências — S3-03
- Estimativa — 90 min · medium · 1 tentativa
- Reservas — nenhuma escrita
- Condição — Aceite técnico de S3-03. Exigir os testes descobertos por npm test no workspace da API, executados sem skip, com Actions verdes no SHA avaliado. Antes da integração do produto, confirmar o resultado no PR e depois na main.

**Aceite.** Conferir nos testes do workspace da API o reenvio simultâneo e após reinício, troca de pedido ou recurso, valor, moeda e assinatura inválidos. Exigir uma linha pendente, intenção preservada e nenhuma cobrança, assinatura comercial ou concessão. Ausência de evidência reprova o aceite.

Parecer somente em leitura. Sem edição de código ou documentação.
