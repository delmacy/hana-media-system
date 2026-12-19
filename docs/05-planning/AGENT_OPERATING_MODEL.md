# HANA — Modelo operacional dos agentes e sprints

**Estado: Piloto operacional autorizado para o HANA.** Complementa GOV-001; não altera escopo, ADRs, permissões ou critérios de aceite aprovados. A fonte canônica continua sendo o repositório. Os especialistas são refinamentos dos papéis AGT existentes, não novas autoridades.

## Ciclo iterativo

1. O usuário e a interface de produto delimitam o cenário. O PdM compara a solicitação com os requisitos, a main e os testes no SHA consultado. Começa pela classe, biblioteca ou contrato relevante, explica qualquer expansão e devolve alternativas, conflitos e perguntas. Uma hipótese pode terminar sem alteração.
2. O PO aprova a versão da entrega e suas exclusões. Só então o Project Manager (PjM) organiza a sprint, o orçamento e o grafo de dependências. Registra a origem, os pacotes, as arestas, os riscos, as decisões e as evidências no planejamento da sprint. Descobertas retornam para discussão.
3. Context Manager prepara referências e Guardian verifica o pacote. O Engineering Coordinator (EC) confere o grafo, a autorização e o inventário, reserva recursos e despacha. No mesmo Run, usa os IDs nativos em `task-create --deps`. Entre Runs, o EC exige evidência aceita antes de liberar a tarefa dependente. A conclusão do executor, isoladamente, não comprova integração.
4. QA e revisão seguem risco e GOV-001. Uma sprint ativa, dois executores, um servidor e quatro itens liberados no máximo, incluindo os ativos. Se houver conflito de escopo, dependências, capacidade ou orçamento, suspenda os itens afetados. Ao esgotar o escopo, pare. Não inicie outra sprint por conta própria.

### Política de esforço no Orca

A [política executável](../../scripts/hana-routing.cjs) escolhe o esforço por especialidade, complexidade e risco. O PjM justifica exceções no [pacote](WORK_PACKET_TEMPLATE.md). O EC passa o modelo e o esforço ao Codex e registra a escolha com a tarefa. O quadro não pode alterar esses parâmetros por texto livre.

- Usar `gpt-6-luna` e o padrão do perfil quando não houver classificação. Complexidades `routine`, `standard`, `complex` e `critical` sugerem `low`, `medium`, `high` e `xhigh`, respectivamente.
- Risco `sensitive` exige pelo menos `high`. Risco `critical` exige `xhigh`. Perfis com padrão alto ou superior conservam esse piso.
- Uma segunda tentativa só pode ocorrer mediante nova validação, dentro do orçamento. Falha de raciocínio documentada pode aumentar um nível. Erros de ambiente não justificam aumento. A fila não retenta automaticamente. `max` fica fora do roteamento automático e exige decisão expressa do PO.

A unidade de planejamento é a entrega verificável (WP ou fatia vertical); a unidade de execução é um work packet atômico. Não criar issue por cada linha de código. Particionar somente quando há contrato, verificação e ownership independentes. Dependências não prontas ficam BLOCKED.

## Skills e roteamento

Aplicar a [matriz de especialidades e limites de escrita](SPECIALIST_BOUNDARIES.md) antes da distribuição e no aceite. Para esta configuração, use somente Codex.

- `hana-product-manager`: AGT-002 Product Manager
- `hana-project-manager`: AGT-013 Project Manager
- `hana-documentation-manager`: AGT-005 Engineering Coordinator / gestão documental
- `hana-architect`: AGT-003 Software Architect
- `hana-context-manager`: Cross-cutting context function supporting AGT-004/005
- `hana-spec-guardian`: AGT-004 Specification Guardian
- `hana-engineering-coordinator`: AGT-005 Engineering Coordinator
- `hana-frontend-player`: AGT-006 Frontend Engineer / player
- `hana-frontend-components`: AGT-006 Frontend Engineer / component system
- `hana-frontend-journeys`: AGT-006 Frontend Engineer / page composition
- `hana-backend-api`: AGT-007 Backend Engineer / API and use cases
- `hana-backend-identity`: AGT-007 Backend Engineer / identity and authentication
- `hana-backend-authorization`: AGT-007 Backend Engineer / permissions and administrative access
- `hana-backend-commerce`: AGT-007 Backend Engineer / offers and pricing
- `hana-backend-subscriptions`: AGT-007 Backend Engineer / subscription lifecycle
- `hana-backend-payments`: AGT-007 Backend Engineer / financial processing
- `hana-backend-entitlements`: AGT-007 Backend Engineer / content entitlements
- `hana-integration-gateways`: AGT-009 Integration Engineer / gateways and external adapters
- `hana-data-relational`: AGT-008 Data Engineer / PostgreSQL
- `hana-data-graph`: AGT-008 Data Engineer / Neo4j and catalog graph
- `hana-worker-pipelines`: AGT-007/009 Worker and async pipeline specialist
- `hana-infrastructure`: AGT-010 Infrastructure Engineer / InfraOps
- `hana-qa`: AGT-011 QA Engineer
- `hana-code-security-review`: AGT-012 Code/Security Reviewer
- `hana-frontend-primitives`: AGT-006 Frontend Engineer / primitives
- `hana-frontend-design-system`: AGT-006 Frontend Engineer / design tokens
- `hana-frontend-state`: AGT-006 Frontend Engineer / state
- `hana-frontend-api`: AGT-006 Frontend Engineer / API client
- `hana-frontend-interactions`: AGT-006 Frontend Engineer / interactions
- `hana-frontend-visual-qa`: AGT-011 QA Engineer / visual regression
- `hana-devops`: AGT-010 Infrastructure Engineer / DevOps
- `hana-observability`: AGT-010 Infrastructure Engineer / observability
- `hana-recovery`: AGT-010 Infrastructure Engineer / backup and recovery

No Orca deste host, usar exclusivamente Codex nas novas sessões do HANA por decisão do PO. Se a cota acabar, registrar o bloqueio sem trocar de provedor. Especialidade não equivale a modelo nem a agente permanente. Não enviar a todos os especialistas a mesma tarefa; evitar duplicação de contexto. Começar com até dois workers simultâneos no host local; ajustar após medir recursos e custo por entrega aceita.

## Controle de estado

GitHub Issues/PRs e documentos versionados continuam como registros duráveis. Orca Runs / Tasks / Dispatches representam a execução da sprint, não substituem o backlog. Use IDs e links entre ambos. Verificar atualidade do commit antes de dispatch. Uma PR empilhada exige base explícita e ordem de integração; nunca confundir main, branch Principal e checkout original. Em retomada, consultar run-list, task-list e worker-list antes de criar recursos ou repetir um dispatch.

## Definition of Ready e Done

Ready: objetivo verificável, base SHA, referências e decisões aprovadas, caminhos permitidos, contratos, dependências resolvidas, testes e critério de aceite. Sem isso: BLOCKED. Done segue GOV-001 (implementação, evidência real, CI, coerência documental, integração autorizada); worker_done não significa merge nem release. QA não declara PASS sem executar. Limite de tentativas, tempo e custo devem ser acordados; ao atingir limite ou duas tentativas sem progresso material, parar e escalar no piloto.

## Exemplo hipotético, não autorizado para execução

WP-02-03 / PG-004, ajuste de acessibilidade ao controle de progresso:
- Packet A — frontend-components: especificar/alterar contrato acessível do componente compartilhado somente se necessário; teste isolado e compatibilidade com consumidores.
- Packet B — frontend-player: integrar o componente no player, preservando eventos de seek e autorização. Depende de A se A for necessário.
- Packet C — QA: validar teclado, viewport, progresso visual e regressão de controles, sobre SHA integrado de A/B; não modificar regra para obter sucesso.
- Se alteração exigir API ou persistência, criar packet separado com contrato e base aprovada; não ampliar automaticamente a tarefa.

Não abrir nova sprint de produto antes de reconciliar as PRs existentes e validar a governança. Não pressupor completa integração comercial ou staging.

## Formato de work packet

Usar [WORK_PACKET_TEMPLATE.md](WORK_PACKET_TEMPLATE.md). Cada tarefa deve ter uma pessoa ou agente responsável, uma saída verificável, paths exclusivos onde necessário e evidência. Um pacote pode ter vários arquivos quando a mudança é indivisível.

## Operational worktree policy
Follow [WORKTREE_POLICY.md](WORKTREE_POLICY.md) for host capacity, reservation, base selection, dispatch and cleanup. Use the executable structural validator before dispatch, in addition to Guardian and runtime checks.

## Planejamento e evidências

[Índice de planejamento](DOCUMENTATION_INDEX.md). O PdM propõe prioridades. O PjM registra o plano e as dependências. O coordenador valida e despacha. A gestão documental mantém a rastreabilidade e o Guardian realiza a conferência independente, somente em leitura. Preparar uma sprint não autoriza sua execução.

## Continuidade desde a S006
Aplicar [GOV-CONT-006](CONTINUITY.md) em todas as retomadas. A decisão permanente do PO cobre a transição entre sprints do MVP. Os registros da S005 são históricos.
