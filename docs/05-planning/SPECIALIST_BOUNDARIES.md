# Especialidades e limites de escrita do HANA

O coordenador escolhe uma especialidade pelo resultado esperado e restringe o pacote aos arquivos mínimos. Os 33 perfis são opções de trabalho para o Codex. Continuam valendo dois executores no máximo e apenas um pacote com serviços locais por vez. Planejamento, execução e publicação são decisões distintas.

## Operações · AGT-010

| Especialidade | Entrega | Verificação | Limite |
|---|---|---|---|
| `hana-devops` | Workflows do GitHub Actions, build, CI, plano de promoção e reversão | Verificar checks exigidos, permissões mínimas e pelo menos um caminho de falha | Sem ativação de publicação, alteração de regras no GitHub ou deploy |
| `hana-infrastructure` (InfraOps) | Compose, Dockerfiles, topologia, redes e ambientes declarativos | Revisar isolamento, portas, volumes e limites. Usar `docker compose config --quiet` quando disponível | Sem provisionar, tocar em servidores, ajustar DNS ou reiniciar serviços |
| `hana-observability` | Configuração de métricas, alertas e diagnóstico | Provar disparo e recuperação com eventos sintéticos e sem dados pessoais | Sem consulta a produção ou envio de alertas externos |
| `hana-recovery` | Política de backup e plano de restauração | Documentar integridade e tempo medido em ensaio isolado autorizado. Marcar metas pendentes quando ausentes | Sem acessar ou apagar backups reais, restaurar produção ou mudar retenção em provedores |

Exemplo de falha no player após uma publicação. Observabilidade identifica a janela de erro. InfraOps verifica capacidade e rede. DevOps compara os artefatos e prepara a reversão. Recuperação só participa diante de risco aos dados. Cada intervenção pede um pacote específico. Uma reversão da aplicação não implica restaurar um banco.

## Frontend · AGT-006 e QA visual

| Especialidade | Responsabilidade | Fora do escopo |
|---|---|---|
| `hana-frontend-design-system` | Tokens, tipografia, espaçamento e contraste | Comportamento e fluxos |
| `hana-frontend-primitives` | Controles básicos, focos e semântica acessível | Composição de cards, páginas e rede |
| `hana-frontend-components` | Combinações reutilizáveis, cards, variantes, galeria e registro | Estado compartilhado, requisições, páginas, autorização e persistência |
| `hana-frontend-state` | Modelos de tela, transições, seletores e invalidação | Transporte, regras do servidor e UI |
| `hana-frontend-api` | Cliente HTTP, contratos de consumo, cancelamento e mapeamento de erros | Rotas do servidor e estado compartilhado |
| `hana-frontend-interactions` | Gestos, expansão contextual, paralaxe e movimento reduzido | Reprodução, contratos de dados e tokens |
| `hana-frontend-journeys` | Páginas, navegação, shells e composição das jornadas | Implementação interna de elementos reutilizáveis |
| `hana-frontend-player` | Reprodução, controles específicos, playlist e progresso visual | Concessão de acesso e persistência de conta |
| `hana-frontend-visual-qa` | Regressão visual, teclado e evidência sintética | Correção da implementação e alteração de critérios de aceite |

Um card de episódio recebe `progressPercent` e emite `onPlay(episodeId)`. O componente pode controlar foco e falha de imagem local. Ele não busca o progresso nem decide se o episódio pode ser reproduzido. A jornada conecta os eventos aos demais responsáveis.

## Backend · AGT-007

O coordenador distribui a tarefa pela decisão a implementar. Cada especialista escreve somente nos arquivos do pacote dentro da sua área. As pastas abaixo são reservas relativas a `apps/api/src/`. A existência de uma reserva não significa que o serviço está implementado.

| Especialidade | Pergunta e entrega | Pasta e prefixos de arquivos planos | Teste de aceite |
|---|---|---|---|
| `hana-backend-identity` | Quem se autenticou e a sessão continua válida? Retorna a identidade verificada ou recusa. | `identity/` · identity, authentication, session | Reuso de desafio, sessão revogada, inatividade e limite absoluto |
| `hana-backend-authorization` | O principal pode executar a ação administrativa neste recurso? Verifica papel, escopo e MFA. | `authorization/` · authorization, permission, admin-access | Papel válido com sessão inválida, recurso errado ou MFA ausente deve negar |
| `hana-backend-commerce` | Qual oferta e preço são válidos? Produz a versão comercial e a cotação. | `commerce/` · commerce, commercial, offer, pricing | Alteração posterior não muda a cotação já vinculada ao pedido |
| `hana-backend-subscriptions` | Em que período e estado está a assinatura? Aplica renovação, regularização, expiração e cancelamento. | `subscriptions/` · subscription, renewal | Evento repetido não estende o período duas vezes |
| `hana-backend-payments` | Que efeito financeiro é válido? Confere pedido, valor, moeda e duplicidade do evento verificado. | `payments/` · payment, checkout, reconciliation, refund | Repetição sem novo efeito, divergência sem concessão e reversão em falha |
| `hana-backend-entitlements` | A conta pode reproduzir esta obra agora? Verifica vigência, universo, direitos e publicação. | `entitlements/` · entitlement, playback-access | Negar conteúdo expirado, fora do passe, indisponível ou de outra conta |

A camada HTTP de `hana-backend-api` recebe dados e delega decisões. Novas rotas de transporte ficam em `apps/api/src/http/`. Um arquivo plano desconhecido não é automaticamente atribuído à API. Conferir as regras exatas em [agent-scopes.mjs](../../scripts/agent-scopes.mjs).

**Contratos compartilhados.** Identidade mantém o documento de identidade e acesso. Pagamentos mantém o documento de arquitetura de pagamentos. Uma alteração transversal exige a validação dos especialistas afetados e um único responsável pela escrita. O responsável por gateways verifica o formato e a autenticidade do evento. Dados mantém SQL, migrações e testes junto da persistência. Dividir responsabilidades não autoriza separar operações que exigem uma transação atômica.

**Exemplo de entrega.** Uma confirmação de compra não é, sozinha, autorização de reprodução. O adaptador normaliza o evento, Pagamentos valida o efeito financeiro, Assinaturas aplica a transição aprovada e Entitlements verifica o acesso no momento da solicitação. Os testes devem cobrir um evento duplicado, um valor divergente e uma sessão sem direito vigente. Somente fixtures e mocks.

**Migração.** O identificador `hana-backend-identity-commerce` foi aposentado nesta revisão. Pacotes antigos são recusados, inclusive em leitura. Reclassificar pelo resultado, verificar a versão da skill no checkout, revisar dependências e executar o validador novamente. Não traduzir o identificador antigo automaticamente para uma das seis áreas.

## Operação do coordenador

A matriz executável está em [agent-scopes.mjs](../../scripts/agent-scopes.mjs). Caminhos ausentes ou pertencentes a mais de uma frente exigem decomposição ou revisão da política. Em trabalho visual, usar GitHub Pages na base de design e dispensar o MCP do Figma. Manter a geração de derivados separada da edição dos fontes. Entradas representam permissões para tarefas futuras, não serviços já implantados. Os arquivos da própria política ficam fora do escopo dos executores. A alteração das regras é uma mudança de governança separada.

1. Conferir a base Git, o inventário do Orca e a autorização da tarefa. Congelar o pacote e o inventário em local do coordenador fora do checkout do executor. A lista ativa não inclui o próprio pacote. O [modelo](WORK_PACKET_TEMPLATE.md) define os campos.
2. Executar o validador a partir da raiz da worktree alvo. Usar o script da cópia confiável do coordenador, nunca o que o executor acabou de modificar. Com caminhos absolutos dos arquivos no PowerShell, executar `node $validator $packet $inventory --before`. Exigir saída zero e checkout limpo no SHA do pacote. Incluir o campo `brief` na especificação para comunicar os caminhos de criação e o formato HANA_GIT.
3. Após a entrega executar `node $validator $packet $inventory --after $result` com o mesmo pacote e a política original. Use o resultado nativo do Orca. Compare o SHA retornado com o da PR e preserve o diff. Saída diferente de zero bloqueia o aceite. Não apagar mudanças nem ampliar o pacote retroativamente.
4. Conferir comportamento, testes e CI no SHA real. O coordenador é responsável por acionar as verificações em cada dispatch. O Orca não intercepta automaticamente comandos em full-access.

A verificação final compara o resultado entre base e HEAD, o índice, as mudanças locais e arquivos novos não ignorados. Renomeações contam como remoção e inclusão. Não monitora arquivos ignorados, ações externas ou alterações transitórias desfeitas. A validação estrutural de dois argumentos continua disponível para planejamento. Um pacote sem escrita usa `writePaths: []`.

Reservas obrigatórias para recursos compartilhados incluem `ci` para workflows e ações, `design-tokens` para tokens, `ui-registry` para registro visual, `contracts` para contratos e `migrations` para migrações. Reservar também dependências lógicas que não aparecem nos nomes dos arquivos.

### Contexto mínimo por tarefa

O Context Manager fornece o resultado esperado, SHA, contrato de entrada e saída, caminhos de escrita, referências com seções e testes de aceite. Incluir somente as dependências relevantes e o trecho do diff necessário. Evitar repetir históricos ou despejar o monorepo. Se houver lacuna, solicitar a referência específica. Comparar tokens de entrada sem cache, duração, tentativas e falhas de aceite entre tarefas equivalentes antes de alegar economia.

## Produto e planejamento

- PM mantém backlog e roadmap. O plano de implementação e os registros da sprint pertencem ao planejador.
- Gestão documental mantém índice, rastreabilidade, métricas e registros de protótipos. Alterações em contratos técnicos continuam com o especialista do domínio.
- Guardian somente lê e aponta divergências. QA testa o inventário em separado. Toda escrita exige pacote validado e caminhos mínimos.
