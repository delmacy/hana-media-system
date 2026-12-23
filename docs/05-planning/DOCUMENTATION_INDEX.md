# Planejamento do HANA

Comece pelo [marco da Sprint 001](https://github.com/delmacy/hana-media-system/milestone/1) e pelo [plano](sprints/SPRINT-001/PLANNING.md). O GitHub registra o resultado, o Orca coordena as tarefas e o repositório preserva decisões e evidências.

| Pergunta | Fonte | Quem atualiza |
|---|---|---|
| Qual é o próximo resultado? | [Roadmap](DELIVERY_ROADMAP.md), [backlog](backlog/PRODUCT_BACKLOG.md) e [dependências](backlog/DEPENDENCIES.md) | Product Manager propõe. O dono do produto decide mudanças de escopo. |
| Qual a sequência? | [Plano de implementação](IMPLEMENTATION_PLAN.md), [reconciliação](MVP_01_RECONCILIATION.md) e [tarefas](sprints/SPRINT-001/TASKS.md) | Planejador |
| Qual é o WBS das etapas faltantes? | [WBS de prontidão para produção](WBS_PRODUCTION_READINESS.md) | Planejador + Product Manager após GATE-WBS |
| Qual é o nível de tarefas do WBS? | [WBS de tarefas de prontidão](WBS_EXECUTION_TASKS.md) | Planejador + Product Manager após GATE-WBS |
| O que concluir antes de conectar os provedores? | [Plano modular de DEV, homologação e produção](MVP_MODULAR_DEV.md) | Planejamento e responsáveis pelos módulos |
| Qual é a ordem das sprints sem bloqueios? | [Sequenciamento das sprints](SPRINT_SEQUENCE.md) | Planejador + Product Manager após GATE-WBS |
| Como configurar o sandbox do Mercado Pago? | [Configuração do sandbox Mercado Pago](../03-engineering/MERCADO_PAGO_SANDBOX.md) | Backend/Integrações após GATE-COMMERCIAL |
| Quem pode executar? | [Governança](AGENT_GOVERNANCE.md), [perfis](AGENT_OPERATING_MODEL.md), [limites](SPECIALIST_BOUNDARIES.md) e [pacote](WORK_PACKET_TEMPLATE.md) | Coordenador |
| O que foi provado? | [Rastreabilidade](REQUIREMENTS_TRACEABILITY.md), [escopo](SCOPE_TRACKING.md), [testes](TESTING_STRATEGY.md) e [métricas](metrics/SPRINT_METRICS.md) | Gestão documental consolida. Guardian verifica. |

## Rotina de manutenção

1. Comparar o requisito com a main e localizar lacunas. Atualizar a fonte do plano antes de regenerar as vistas com `node scripts/render-planning.cjs`. O planejador combina a atualização com o PM. Verificar com `node scripts/render-planning.cjs --check`.
2. Copiar os seis [modelos](sprints/TEMPLATE/PLANNING.md) para uma pasta SPRINT-NNN. Vincular cada entrega a um marco e uma issue. Pesquisar Runs existentes e guardar as referências cruzadas.
3. Antes do dispatch, conferir papéis, SHA, dependências, pacotes e orçamento. Na execução, registrar testes por SHA e manter a documentação afetada na PR ou em pré-requisito aprovado.
4. No encerramento, confrontar resultados com os critérios, atualizar a rastreabilidade, transferir explicitamente as pendências e registrar a retrospectiva. Divergências vão para o Guardian.
