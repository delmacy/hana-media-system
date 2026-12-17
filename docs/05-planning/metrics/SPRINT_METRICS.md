# Métricas de entrega

## Sprint 001 · abertura

Duas issues, cinco tarefas planejadas, duas bloqueadas e três pendentes. Nenhuma entrega funcional ou execução. Sem amostra para custo, duração ou retrabalho. Ao fechar a sprint, atualizar por Run, período e SHA com evidências.

| Indicador | Método e limite |
|---|---|
| Entrega | Issues aceitas com commit na main sobre total comprometido. Separar mudanças de escopo. |
| Fluxo | Contar tarefas por estado. Medir mediana entre criação e conclusão das concluídas, incluindo espera. Separar duração efetiva do agente. |
| Reexecuções | Tentativas distintas além da primeira por tarefa. Um novo dispatch pode ser retomada. |
| Retrabalho | Tarefas com correção comprovada após falha ou rejeição sobre executadas. Registrar motivo e evidência. |
| Tokens | Último total acumulado por sessão ou deltas de sessão compartilhada. Entrada sem cache = entrada menos cache. Mostrar saída e cobertura. Não converter em custo. |

O relatório diário local usa os estados do Orca e as medições disponíveis. Ausência de contagem é dado indisponível. O coordenador registra consumo e motivo de novas tentativas ao encerrar a tarefa. Não somar leituras cumulativas repetidas.

## Referência histórica

Na [revisão MVP-01](../MVP_01_RECONCILIATION.md), duas análises somente em leitura terminaram em cerca de 156 segundos, sem repetição. Houve 102.256 tokens de entrada fora de cache e 10.915 de saída. Não extrapolar essa amostra para implementação.
