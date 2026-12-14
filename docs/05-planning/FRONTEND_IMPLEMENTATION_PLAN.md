# Planejamento de implementação do front-end

**ID:** FE-PLAN-001 | **Revisão:** 2026-12-14 | **Base:** `18f66b3` | **Status:** plano de execução, não alteração de escopo

## Autoridade e objetivo

Este plano ordena as telas e jornadas de front-end que ainda faltam para o MVP, a partir de `MVP_SCOPE.md`, `NAVIGATION_MAP.md`, `SCREEN_SPECIFICATIONS.md`, `COMPONENT_REGISTRY.md`, `REQUIREMENTS_TRACEABILITY.md` e do snapshot `SCOPE_COMPARISON.md`. O repositório continua sendo a fonte canônica. O plano não aprova comportamento novo nem muda decisões pendentes.

Proposta visual em avaliação: substituir a faixa horizontal de episódios do Work Hub por miniaturas circulares com um aro de progresso. A demonstração usa somente estados sintéticos e permite comparar com o CARD-002 atual. O resultado é uma alternativa visual em teste, não uma nova variante aprovada de CARD-002.

## Estado observado na base

| Grupo de páginas | IDs e contratos | Estado no front-end | O que falta |
|---|---|---|---|
| Consumer shell, Home e catálogo | PG-001/002; TPL-001; BLK-001–008; CARD-001/003 | Preview dev com fixtures, filtros, layouts, PCE e HSP parciais | Ligar às leituras de catálogo, disponibilidade e progresso autorizadas; validar navegação, estados de API e contexto em jornada integrada |
| Work Hub e player | PG-003/004; TPL-003; BLK-009–015/017/018; ENG-004; CARD-002 | Ficha e episódios de fixture; player local sintético componentizado | Conectar ficha e seleção de episódio às APIs; autorização backend, entrega Bunny homologada e continuidade de progresso ainda não estão integradas |
| Busca e biblioteca | PG-005/006; BLK-019/020; CARD-001/003 | Busca e biblioteca locais com fixtures | Busca conectada à API; salvos, histórico e progresso por conta sincronizados e com estados de sessão |
| Identidade e conta | PG-007–011; TPL-004/001; BLK-021–024 | Nenhuma página de aplicação concluída | Login público, vínculo condicionado ao canal, conta, assinatura/dispositivos conforme APIs, políticas e canal aprovados |
| Contratação e retorno | PG-010/019; BLK-025–027; CARD-005/009 | Contratos e mocks de integração; sem checkout de aplicação completo | Oferta ativa Single, confirmação por backend, entitlement, cancelamento/reativação e retorno condicional ao fornecedor |
| Discovery | PG-012; BLK-016; CARD-007; ENG-005 | Não implementado | Escopo mínimo de FO-07 segue pendente; não iniciar descoberta avançada |
| Backoffice operacional | PG-101–112; TPL-002; BLK-101–122; CARD-005/006/008–010 | Template e componentes compartilhados; páginas operacionais não concluídas | Telas conectadas a APIs protegidas, papéis, validação, trilha de auditoria e recuperação |
| Evoluções | PG-013–018 e PG-113–115 | Fora do MVP, POST-MVP ou FUTURE conforme NAV-001 | Não implementar como parte deste plano de MVP |

## Pacotes e dependências

| Pacote | Requisitos / telas | Dependências | Entrega e critérios de aceite | Testes e gate |
|---|---|---|---|---|
| FE-00 · Base visual e padrões de integração | PG-001–006; TPL-001/003; CARD-001–003; BLK-001–020 | UI Foundation; contracts da API; QA-001 | Componentes existentes preservam IDs, estados acessíveis, tokens e navegação. Cada preview é identificado como preview, não página lançada. | Unit/component, lint, typecheck, build e E2E responsivo; gate de shell e catálogo |
| FE-01 · Home e catálogo integrados | FO-02; PG-001/002; BLK-001–008; CARD-001/003; ENG-001/002 | Endpoints de catálogo, disponibilidade e direitos; FE-00 | Carregar, erro, vazio, paginação, filtros URL, PCE reversível e HSP sem inventar métricas nem contornar visibilidade SQL. | Contratos/API + componentes + E2E de navegação, retorno, resize e estados negativos |
| FE-02 · Work Hub e browser de episódios | FO-05; PG-003; BLK-009–013/017/018; CARD-002 | API de ficha e episódios; política de direito/publicação; FE-00 | Ficha continua disponível sem mídia; temporada, seleção, disponibilidade e progresso derivam de dados autorizados. Fechar gate de comparação visual do aro antes de alterar CARD-002. | Unit de apresentação e dados inválidos; E2E por obra sem mídia, episódio indisponível, selecionável e retorno |
| FE-03 · Busca e navegação integrada | FO-01/08; PG-005; BLK-001/002/019 | API de busca; FE-00/01 | Consulta submetida, filtros, limites, ausência de resultado, telemetria minimizada, navegação com estado retornável. | Contrato de API, privacidade/minimização, teclado, E2E de busca → Hub → retorno |
| FE-04 · Identidade e conta | FO-10; PG-007–009/011; BLK-021–024; TPL-004 | Políticas de login/recuperação aprovadas; canal homologado; APIs de identidade; FE-00 | Desafios neutros e expiráveis, feedback, sessão revogável, conta e dispositivos somente pelas APIs autorizadas. PG-008 condicionado à homologação do canal. | Testes positivos/negativos de sessão e permissão, teclado, expirado/revogado, login → destino original |
| FE-05 · Assinatura, checkout e retorno | FO-11; PG-010/019; BLK-025–027; CARD-005/009 | FE-04; Single Pass e política comercial aprovados; APIs de comercial, pagamento e entitlement | Preço/oferta vem do backend; pagamento só confirmado por fato verificado; estado pendente/falha/recuperação distinguido. PG-019 só se fornecedor exigir. | Contrato de gateway mock/sandbox, idempotência, valor/moeda, negativos e jornada E2E completa sem cobrança real |
| FE-06 · Playback autorizado | FO-06; PG-004; BLK-014/015; ENG-004; OVL-003/004 | FE-04/05; direitos, entitlement, publicação e adapter Bunny; WP-05-02 | Player solicita autorização ao backend; mídia entregue diretamente pelo provedor; recurso de qualidade/áudio só quando anunciado como suportado. | Integração com PG + grafo em CI, expiração/negativa, HLS/segmentos, E2E de sessão e sem acesso sem grant |
| FE-07 · Biblioteca e progresso | FO-02/05/09; PG-001/003/006; BLK-004/020; CARD-003; CS-11/12 | FE-04/06; WP-04-06; política de conflito, sync e limiar de conclusão aprovada | Salvos e histórico vinculados à conta; retomar usa posição válida; ring exibe somente progresso recebido/verificado. Seek para trás, replay e conclusão não se inferem de MAX(position). | PostgreSQL concorrente, duas sessões, replay/duplicata/evento antigo, troca de dispositivo e regressões de resume |
| FE-08 · Backoffice operacional | BO-02–08; PG-101–112; TPL-002; BLK-101–122 | APIs administrativas, identidade/papéis, auditoria; tarefas BO e gates de backend | Operar acervo, direitos, ingestão, curadoria/publicação, comercial, financeiro, usuários e jobs conforme as permissões. Sem ação de UI que ignore backend. | Teste de contrato, autorização negativa, auditoria, erro/retry e E2E por fluxo operacional |
| FE-09 · Discovery mínimo (bloqueado) | FO-07; PG-012; BLK-016; CARD-007; ENG-005 mínimo | Decisão de produto que delimite extensão mínima no `MVP_SCOPE`/spec e contratos editoriais | Não começar enquanto escopo mínimo continuar pendente; recursos de recomendação e comunidade permanecem POST-MVP. | Gate de especificação antes de implementação; depois testes de pausa/retorno e disponibilidade |
| FE-10 · Aceite transversal do front-end | PGs e jornadas MVP aplicáveis; QA-001 | FE-01–08; FE-09 somente depois do gate | Jornadas Home → catálogo/busca → Hub → identidade/contratação → playback → resume; backoffice essencial; acessibilidade e estados de rede. | CI com PostgreSQL/grafo reais, provedores mockados, E2E browser e testes negativos; sem falhas/skips de gates requeridos |

## Experimento: miniaturas circulares com aro de progresso

### Hipótese de UX

Miniaturas circulares podem reduzir a largura ocupada pela lista e permitir identificar rapidamente a posição vista em cada episódio. O aro deve informar progresso sem ocultar número, título ou duração e sem transformar um episódio em ação de reprodução autorizada por si só.

### Comparação no preview

- Preservar CARD-002 atual como opção de referência.
- Acrescentar um controle local de visualização no `/dev/obra/[slug]`: `Cartões atuais` e `Anéis experimentais`.
- Exibir estados de demonstração de 0%, parcial, 100% e sem dado; sinalizar que valores são sintéticos, não são histórico da conta e não concluem episódio na regra de negócio.
- Aplicar os mesmos estados de disponibilidade e a mesma ação de seleção; rights/entitlement continuam fora da UI e playback continua negado quando não há grant.

### Critérios para decidir se vale propor variante

1. Reconhecer episódio e entender o progresso mais rápido que nos cartões atuais.
2. Permanecer legível em mobile, tablet e desktop, com teclado, leitor de tela e alvos de toque do design system.
3. O valor percentual tem texto acessível, o aro não depende somente da cor e 0%, progresso desconhecido e 100% não são confundidos.
4. Não reduzir espaço para título/episódio de modo a causar ambiguidade; não induzir que 100% altera entitlement ou status de conclusão.
5. Manter rolagem, foco, desempenho e prefers-reduced-motion; sem animação contínua ou consulta por frame.

Se aprovado após comparação, atualizar `COMPONENT_REGISTRY.md`, `SCREEN_SPECIFICATIONS.md`, `INTERACTION_SPEC.md` e a rastreabilidade no mesmo pacote. Até lá, não adicionar `progress-circle` ao contrato canônico de CARD-002.

## Regras de execução

- Cada pacote precisa de issue com commit-base, escopo, dependências, IDs e aceite mensurável antes de mudar produção.
- Dependência de política, fornecedor, canal ou requisito pendente significa **BLOCKED**, não substituição por comportamento inventado.
- Feature precisa de unit/component, contract/integration e regressão E2E pertinentes. Serviços externos permanecem mock-first; CI exercita PostgreSQL e grafo descartáveis.
- O design é adaptativo, não dimensões fixas; imagens/estatísticas/estado de progresso devem ser autorizados e reais fora do preview explícito.
- Mudança aprovada de requisito exige proposta, impacto, decisão registrada e rastreabilidade antes da implementação.
- PRs ficam draft por padrão, verificam Actions e não são mesclados/deployados sem a autorização correspondente.
