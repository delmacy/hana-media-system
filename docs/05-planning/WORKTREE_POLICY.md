# Política de worktrees e dispatch — HANA

Status: configuração inicial operacional autorizada para preparação/piloto; regras de produto, aprovação, merge e release continuam subordinadas a GOV-001 e AGENTS.md. Limites abaixo são parâmetros conservadores de partida, não SLA.

## 1. Alocação e identidade

- Coordinator trabalha no workspace hana-agent-governance enquanto a configuração não estiver integrada. Não executar implementação de produto aí.
- PM, Context Manager, Guardian e Reviewer usam leitura do SHA exato; não precisam de checkout exclusivo salvo edição autorizada, execução de testes conflitante ou necessidade de reproduzir uma revisão.
- Cada packet de implementação recebe uma worktree temporária independente. Nome sugerido: hana-<sprint>-<task>-<slug> (IDs curtos, sem espaços, único por tarefa). Não vincular uma worktree permanentemente a uma skill.
- Antes de criar: consultar orca worktree ps, run-list, task-list e worker-list; reutilizar uma worktree já atribuída à mesma tarefa quando íntegra e disponível, sem segundo executor. Nunca reutilizar workspace de outra tarefa por conveniência.
- Base padrão origin/main; para PR empilhada, declarar branch dependente e SHA aprovado, confirmar que existe. Atualizar refs apenas quando necessário, verificar SHA antes de iniciar e verificar receipt da worktree. Não usar o checkout original nem Principal por inferência.
- Cada packet leva skill, cópia curta de suas regras se a skill ainda não estiver no SHA de destino, arquivos permitidos, testes, aceite e referências. Uma skill registrada na branch de governança não está automaticamente disponível em todas as branches. Antes de dispatch real, confirmar descoberta ou incluir brief aprovado; nunca confundir governança não integrada com regra da main.

## 2. Fila e limites

- Piloto local: no máximo dois workers ativos simultaneamente, além do coordenador; um único servidor de desenvolvimento local ativo por padrão. Ampliar somente após medição e decisão do PO. Contar sessões existentes no host, não só o Run atual.
- Um writer por caminho/contrato compartilhado; reservar caminhos literais sem glob, incluindo pais/filhos. Shared schema, migration IDs, contracts, UI registry e workflow exigem owner único, mesmo com arquivos distintos; declarar locks lógicos.
- Validar packet usando node scripts/validate-agent-packet.mjs <packet.json> <active-packets.json>. A validação é local, sem credenciais, rede ou lançamento. Não substitui revisão Guardian nem verifica sessões do Orca por si só.
- Usar skill orchestration versão do host, consultar help. Criar Run identificado pela sprint; criar Tasks com dependências de IDs Orca. Ligar issue/WP através do brief. Confirmar a base e o SHA antes do dispatch. Em worktree existente (inclusive `--worktree current`), omitir `--setup`: o Orca não repete o setup. Para criar uma worktree nova com `--worktree new-child` ou `--worktree new-top-level`, usar `--setup skip` em análise ou documentação sem dependências. Para desenvolvimento com dependências, conferir se o hook local executa `npm ci` e aguarda sucesso antes de iniciar o agente. Em checkout existente, verificar o ambiente antes de testar e não reinstalar dependências em worktree compartilhada sem coordenação.
- Não repetir mutação com resultado desconhecido. Consultar receipt, request-show quando aplicável, worker-list e recovery da skill; nunca criar agente duplicado. Limite de custo/tempo/tentativas requer PO. Duas tentativas sem progresso: escalar; não confundir cancelamento com falha/terminação comprovada.

### 2.1. Reconciliacao de capacidade

- Consultar no ambiente local `orca orchestration worker-list --terminal-state active --json`, `orca orchestration worker-list --json`, `orca agent list --json` e `orca worktree ps --json`. Exigir respostas bem-sucedidas e completas (sem truncamento/paginacao nao resolvida); consultar memoria livre do host. Diferenciar inventario de execucao de historico de dispatch.
- Contar workers locais efetivamente ativos (inclusive outros projetos), assignments nao encerrados e sessoes de agentes em trabalho atual, excluindo o proprio Coordinator. Evitar dupla contagem quando houver identidade comprovadamente igual; na duvida usar limite superior conservador. Terminal PowerShell aberto sem agente em trabalho nao equivale a worker.
- Registros de dispatch em estado final succeeded, failed, stopped ou abandoned, com liveness unverifiable e terminal retained/release_unknown, sao historico de resultado/recurso, nao prova de worker ativo. Para registros de outro projeto sem evidencia atual de execucao, documentar quantidade e excluir da contagem somente apos consulta ativa do host bem-sucedida e inventario de agentes/worktrees. Isso nao prova que o processo terminou nem autoriza fechar, reusar ou apagar seu terminal. Registros remotos encerrados com host indisponivel nao contam para capacidade local; nao assumir disponibilidade remota. Se origem for indeterminada, investigar e bloquear caso possa representar trabalho atual.
- Bloquear se houver assignment nao encerrado com liveness desconhecida, terminal ativo sem identidade verificavel, sessao em trabalho nao contabilizada, capacidade insuficiente, inventario incompleto ou conflito de ownership/caminhos. Registros historicos do proprio HANA que possam disputar a mesma worktree/task continuam impedindo reuso ate reconciliacao. Para o piloto read-only, permitir um unico worker quando a capacidade local estiver comprovada, sem criar worktree ou iniciar servicos. Mantenha os registros de outros projetos intactos.
- Registrar separadamente total de workers ativos, historicos retidos, estados incertos e memoria livre. Nao inferir atividade apenas de liveness unverifiable nem inferir encerramento fisico apenas de estado da tarefa.

## 3. Ambiente e reservas

- Alocar portas somente para tarefas que realmente iniciam serviços. Usar loopback e faixas sugeridas 3100-3199 web, 3200-3299 API, 3300-3399 worker/health se aplicável; consultar listener e reservas ativas imediatamente antes de iniciar. Não presumir suporte a flag PORT: conferir script/servidor real; se ocupado, escolher nova porta e registrar, não matar processo alheio.
- O Compose atual tem portas fixas PostgreSQL 5432 e Neo4j 7687 e volumes de desenvolvimento. Não iniciar duas instâncias padrão. Docker local indisponível no diagnóstico; testes de bancos reais usam CI ou host explicitamente autorizado. Se houver ambiente remoto/disposável, exigir nome de projeto Compose exclusivo, volumes não compartilhados, portas loopback distintas, schemas/bancos de teste isolados e fixtures sintéticas. Não alterar compose.yaml neste pacote de governança. Nunca acessar produção.
- Não reutilizar credenciais de produção, não copiar .env real entre worktrees. Testes mock/fixture onde autorizado; evidência CI de bancos reais é distinta da execução local.
- No encerramento, parar apenas processos que a própria tarefa iniciou; conferir PID e worktree antes de agir. Não interromper outros servidores/agentes.

## 4. Aceite, integração e encerramento

1. Worker apresenta evidências e SHA; Coordinator valida aceite, Guardian/QA conforme GOV-001, CI para head correto. A conclusão do worker não autoriza merge.
2. Em PRs empilhadas, integrar na ordem de dependências; atualizar base e repetir regressões relevantes. Não alterar base de PR nem integrar sem autorização.
3. Preservar worktree enquanto houver PR aberta, trabalho não commitado, commits não integrados, dependência viva, sessão ativa ou qualquer dúvida. Listar candidatos a limpeza, pedir autorização explícita antes de remoção.
4. Após autorização, checar status limpo e integração real (incluindo squash via evidência PR/commit), ausência de sessões/dependências, preservar branch por padrão. Usar orca worktree rm --worktree <identidade exata> sem --force e sem --delete-branch. Nunca remover original, Principal, governança nem worktrees de terceiros automaticamente.
5. Registrar tarefa/dispatch, resultado, PR e ação de encerramento. Read-only e testes não alteram código do produto.
