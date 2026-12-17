# Sprint 003 · Intenção de compra e pagamento simulado

[Entrega #120](https://github.com/delmacy/hana-media-system/issues/120) · [Marco Sprint 003](https://github.com/delmacy/hana-media-system/milestone/3) · [Painel](https://github.com/users/delmacy/projects/9/views/4)

**S003-v1 · escopo aprovado pelo responsável do produto em 17/12/2026.** MS-04, SL-04, WP-04-04 parcial. O PO autorizou a execução progressiva sob as condições registradas nas [decisões](DECISIONS.md).

Demonstrar, em ambiente de teste com dados sintéticos, que uma intenção de compra persistente (CheckoutIntent) para uma conta e uma versão de oferta Single Pass se vincula a um checkout simulado e a um evento de pagamento autenticado. O recebimento termina em um único registro pendente no PostgreSQL.

## Critérios de aceite

- Persistir a intenção com conta, oferta, valor esperado, moeda e referência estável. Preservar o vínculo ao repetir o checkout simulado.
- Verificar assinatura e origem antes de gravar o evento. Conferir pedido, referência de pagamento, valor e moeda contra dados confiáveis. Rejeitar divergências sem gravar evento ou alterar a intenção.
- Duplicatas idênticas, inclusive simultâneas, retornam o mesmo identificador. Reuso da chave com conteúdo divergente é recusado.
- Após reinício, recuperar a intenção e o evento e comprovar a deduplicação. Não depender da memória do processo para provar o vínculo.
- Executar testes positivos e negativos em PostgreSQL descartável, sem testes essenciais ignorados. Integrar somente via PR com Actions aprovadas.

## Fora do escopo

Sem cobrança ou fornecedor real, transação financeira efetiva, ativação de assinatura, concessão de acesso, alterações no player, administração de ofertas, notificações, novos canais, deploy ou migrações em ambiente real. Nenhuma sprint posterior autorizada.

[Plano de implementação](https://github.com/delmacy/hana-media-system/blob/2b66d41cfee4584275655170a56723bcfdbc85dd/docs/05-planning/IMPLEMENTATION_PLAN.md#L122-L132) · [Revisões da Sprint 002](https://github.com/delmacy/hana-media-system/issues/118). O rascunho #109 oferece referências para reaproveitamento. Sua integração em bloco está excluída.

Base de análise `2b66d41cfee4584275655170a56723bcfdbc85dd`. Atualizar o SHA da main, conferir o diff e revalidar cada pacote antes de iniciar. A aprovação do orçamento não libera a fila inteira.

## Plano autorizado e resultado

O [DAG de tarefas](TASKS.md) é sequencial. O plano inicial estabeleceu 420 minutos e uma tentativa por tarefa. O PO autorizou uma segunda tentativa apenas para S3-02. A execução está encerrada. Consulte a [entrega](DELIVERY.md) e a [retrospectiva](RETROSPECTIVE.md). Usar gpt-6-luna somente na assinatura existente. Não consumir APIs pagas. A estimativa não prevê cobrança, tokens, tempo de fila ou prazo de calendário. O PO autorizou até **420 minutos de agentes** no total, incluindo verificações. Os limites por tarefa dependem do saldo disponível.

## Entrada e encerramento

Antes de iniciar, resolver a reserva das migrações, conferir o saldo e obter parecer do Guardião para escopo, caminhos, base e dependências. Uma única sprint, no máximo dois executores, quatro itens liberados e um servidor local. Este DAG libera um nó por vez. Não fazer nova tentativa automaticamente.

Para encerrar, demonstrar todos os critérios em PostgreSQL descartável, com os testes executados sem skip e os checks válidos na PR e na main. Não declarar PAY-01 integral, GATE-04 ou MS-04 concluído. Registrar [evidências](TEST_EVIDENCE.md), [decisões](DECISIONS.md), [entrega](DELIVERY.md) e [retrospectiva](RETROSPECTIVE.md).
