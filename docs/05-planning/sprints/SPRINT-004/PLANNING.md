# Sprint 004 · Primeira ativação do Single Pass

[Entrega #128](https://github.com/delmacy/hana-media-system/issues/128) · [Marco](https://github.com/delmacy/hana-media-system/milestone/4) · [Quadro de planejamento](https://github.com/users/delmacy/projects/9/views/4)

**S004-v1 · Execução progressiva autorizada.** O PO aprovou o [escopo e os critérios de aceite](../../backlog/S004-v1.md) em 17/12/2026. PO em 17/12/2026 aprovou a execução progressiva da S004-v1, #128, até 465 minutos de agentes, uma tentativa por tarefa, somente Codex na assinatura existente. Calcular a vigência em America/Sao_Paulo e persistir os instantes em UTC. O coordenador só libera um pacote após validação, conforme o saldo e as dependências. A entrega cobre parte de WP-04-04 e WP-04-05 do [plano](../../IMPLEMENTATION_PLAN.md), após a [entrega anterior](../SPRINT-003/DELIVERY.md).

## Resultado esperado

Uma conta de teste paga o primeiro mês do Single Pass de Doramas no simulador. O HANA registra uma única assinatura e o direito correspondente, mesmo que o processo reinicie entre o recebimento e a ativação. A assinatura vence no limite contratado sem carência. A autorização do player continua independente.

## Ordem proposta

1. Começar por S4-01 e S4-02 quando a versão da migração e o contrato de tempo estiverem definidos. Havendo impedimento de migração, preservar a tarefa bloqueada.
2. Priorizar S4-05 após S4-01. Em outra vaga, executar S4-03 e depois S4-04. Conferir o contrato entre regras puras e persistência antes da primeira escrita. Reavaliar a base após cada integração.
3. Integrar o fluxo em S4-06 somente com as quatro dependências aceitas. QA e revisão de segurança examinam o mesmo commit em paralelo. O coordenador encerra a conferência após os dois pareceres.
4. A ordem indica prioridade entre nós elegíveis. Aplicar as dependências do [DAG](DAG.json). Não há dados suficientes para prever a duração de calendário.

## Capacidade e orçamento aprovado

| Trabalho | Minutos de agentes |
|---|---:|
| Implementação e testes dos especialistas | 265 |
| QA e revisão de segurança | 105 |
| Conferência de entrega | 30 |
| Preparação pelo PjM, Guardião e coordenação | 65 |
| **Teto aprovado** | **465** |

A reserva de governança soma 20 + 25 + 20 minutos para a preparação e as verificações de liberação. A conferência final S4-09 tem objetivo separado. As consultas de planejamento já encerradas ficam fora da proposta de execução. São limites de uso em paralelo ou em série, sem previsão de tokens nem custo financeiro adicional. Usar somente Codex na assinatura existente, uma tentativa por tarefa, sem nova tentativa automática. Parar no teto da tarefa ou do saldo total, o que vier primeiro.

Uma sprint ativa, até dois executores, um serviço local e quatro itens liberados incluindo os ativos. Nenhuma porta local reservada. Usar PostgreSQL descartável da CI com dados sintéticos. Antes de despachar, confirmar orçamento, inventário vivo, [decisões](DECISIONS.md), parecer do Guardião, SHA atualizado, arquivos novos, locks, dependências aceitas e validação estrutural. Uma tarefa no quadro não equivale à autorização.

[Pacotes e aceite](TASKS.md) · [Decisões e pendências](DECISIONS.md)
