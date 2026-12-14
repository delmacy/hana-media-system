# HANA Component Registry — Biblioteca de Componentes e Blocos
**ID:** CMP-001 | **Versão:** 0.1.0 | **Data:** 2026-12-11
**Status:** inventário inicial consolidado; todos os componentes abaixo estão especificados conceitualmente, não implementados.
**Referências:** DESIGN_SYSTEM.md, INTERACTION_SPEC.md, NAVIGATION_MAP.md, SCREEN_SPECIFICATIONS.md, [UI_UX_REVIEW.md](UI_UX_REVIEW.md), [FIGMA_REGISTRY.md](FIGMA_REGISTRY.md), ../01-product/MVP_SCOPE.md.

## 1. Diretriz aprovada
Frontend construído pela montagem de componentes elaborados e blocos. A biblioteca inclui primitivos, cards, elementos compostos, overlays, motores, blocos e templates. Páginas organizam e conectam esses elementos. Não replicar componente em páginas ou criar uma biblioteca restrita a botões e inputs. Composição por código e contratos, não editor de páginas genérico. Componentes de domínio podem residir em apps/web/features e serem registrados na biblioteca comum; packages/ui guarda componentes transversais. Um componente possui fonte canônica e variantes tipadas.

## 2. Identificação estável
| Família | Prefixo | Nível |
|---|---|---|
| Tokens | TKN-nnn | L0 |
| Botões | BTN-nnn | L1 |
| Inputs | INP-nnn | L1 |
| Outros elementos | ELM-nnn | L1/L2 conforme contrato |
| Cards elaborados | CARD-nnn | L2 |
| Overlays | OVL-nnn | L2/L3 |
| Blocos funcionais | BLK-nnn | L3 |
| Motores de interação | ENG-nnn | transversal |
| Templates | TPL-nnn | L4 |
| Páginas | PG-nnn | L4 |
IDs estáveis, numeração crescente por família, não reutilizar ID removido. Exemplo CARD-001 — WorkCard. ID representa tipo do componente, não instância, chave React ou entidade de banco. Instância usa ID de domínio/posição/shelfId conforme necessidade. Variantes de uma mesma responsabilidade mantêm ID (CARD-001: poster, grid, list). Criar novo ID quando responsabilidade/contrato distinto, não apenas cor/tamanho. IDs não determinam prioridade. Status de escopo MVP/FOUNDATION/POST-MVP/EXPERIMENTAL/FUTURE separado do estado de execução (specified, planned, implemented, tested, deprecated). Todos começam specified. Preservar rastreabilidade em código, stories, testes e páginas; não renumerar.

## 3. Primitivos e elementos iniciais
TKN-001 ColorSystem; TKN-002 Typography; TKN-003 Spacing; TKN-004 Radius; TKN-005 Motion; TKN-006 Responsive; TKN-007 Elevation.

| IDs | Estado | Implementação canônica e evidência |
|---|---|---|
| TKN-001–TKN-007 | tested | `packages/ui/tokens/tokens.css`; `apps/web/app/tokens.test.ts` cobre paletas neutra/Doramas e universos reservados, famílias de escala, movimento reduzido e carregamento no shell. |

BTN-001 PrimaryButton; BTN-002 SecondaryButton; BTN-003 GhostButton; BTN-004 IconButton; BTN-005 DestructiveButton.
INP-001 TextInput; INP-002 SearchInput; INP-003 Select; INP-004 Checkbox; INP-005 Radio; INP-006 Switch; INP-007 OTPInput; INP-008 RangeSlider; INP-009 FileInput; INP-010 DateTimeInput.

| IDs | Estado | Implementação canônica e evidência |
|---|---|---|
| BTN-001–BTN-005 | tested | `packages/ui/primitives/index.ts` e `primitives.css`; `apps/web/app/primitives.test.ts` cobre variantes e semântica; `apps/web/component-tests/shared-button-actions.test.tsx` executa cliques reais em DOM e confirma que pending bloqueia a ação. |
| INP-001–INP-006 | tested | `packages/ui/primitives/index.ts` e `primitives.css`; testes cobrem associação label/descrição/erro e semântica nativa de search, select, checkbox, radio e switch. |
| ID | Nome | Responsabilidade |
|---|---|---|
| ELM-001 | CountryChip | Filtro de país, selected/disabled |
| ELM-002 | StatusBadge | Estado semântico com texto, não apenas cor |
| ELM-003 | RatingDisplay | Nota, escala, fonte e ausência de nota |
| ELM-004 | WatchProgressBar | Progresso visual, acessível |
| ELM-005 | ContentImage | Aspect ratio, focal point, fallback, HSP opt-in |
| ELM-006 | SectionHeader | Título, ação opcional, navegação acessível |
| ELM-007 | SearchBar | Campo, limpar, submit e estado |
| ELM-008 | LayoutSwitcher | Carrossel/grade/lista |
| ELM-009 | TabBar | Abas com seleção e teclado |
| ELM-010 | Avatar | Foto/fallback e texto alternativo |
| ELM-011 | EmptyState | Motivo e ação de recuperação |
| ELM-012 | ErrorState | Erro seguro, retry opcional |
| ELM-013 | Skeleton | Placeholder com geometria estável |
| ELM-014 | FeedbackToast | Feedback acessível e não bloqueante |
| ELM-015 | PriceDisplay | Preço, moeda, periodicidade |
| ELM-016 | Breadcrumb | Hierarquia e retorno |
| ELM-017 | Pagination | Cursor/página e estados |
| ELM-018 | FileProgress | Upload/processamento individual |
| ELM-019 | PlayerTimeline | Seek/tempo/buffer e teclado |
| ELM-020 | Icon | Conjunto consistente e rótulo quando acionável |
Primitivos apoiados em shadcn/ui conforme adequação, sem duplicar implementação por variante. Todos sujeitos ao escopo das páginas consumidoras.

### 3.1 Galeria de desenvolvimento
Rota restrita a `NODE_ENV=development`, renderizada dinamicamente: `apps/web/app/dev/components/page.tsx`. Fonte da galeria: `packages/ui/gallery`; exemplos mostram IDs, variantes e estados dos componentes disponíveis em amostras mobile (360px), tablet (768px) e desktop (1280px). ELM-014 está representado pela base de mensagens e anúncios acessíveis; o ciclo completo de toast não está implementado. A galeria cresce junto com os componentes elaborados implementados nos pacotes subsequentes; não registrar previews de componentes ausentes como se estivessem implementados. Regressão de catálogo/estados: `apps/web/app/gallery.test.ts`.

O catálogo já inclui CARD-001/002/003 e BLK-004 em fixtures sintéticas nos três viewports; outros cards e blocos entram quando implementados nos pacotes dependentes.

## 4. Cards — inventário de componentes elaborados
| ID | Nome | Dados e responsabilidade | Variantes | Consumidores | Escopo |
|---|---|---|---|---|---|
| CARD-001 | WorkCard | workId, instanceId acessível opcional, título, arte, metadata, status, rating/views se disponíveis, ações selecionar/salvar | poster/carousel/grid/list/compact | Home, Catálogo, Busca, Hub relacionados, Biblioteca | MVP |
| CARD-002 | EpisodeCard | episodeId, número, título, arte, duração, estado e progresso | landscape/list/playlist | Hub, Player | MVP |
| CARD-003 | ResumeCard | workId, episodeId, posição, duração, arte, ação retomar | landscape/compact | Home, Biblioteca | MVP |
| CARD-004 | ArtistCard | artistId, nome, papel, foto autorizada | square/compact | Hub elenco | MVP básico |
| CARD-005 | PassCard | offerVersionId, nome, preço, periodicidade, quantidade, elegibilidade | selectable/current/unavailable | Assinatura, Comercial | MVP |
| CARD-006 | UniverseCard | universeId, nome, tema, status, ação selecionar | compact/expanded | Dock/gestão de universos | MVP básico; seletor amplo depois |
| CARD-007 | DiscoveryCard | contentId, mídia autorizada, título, workId opcional, ações | vertical/gallery/poster | Feed | mínimo pendente; avançado POST-MVP |
| CARD-008 | IngestionItemCard | assetId/jobId, nome arquivo, progresso, etapa, erro e retry | list/compact | Ingestão | MVP |
| CARD-009 | SubscriptionCard | subscriptionId, oferta, estado, vigência, ações permitidas | consumer/admin-summary | Conta, Assinaturas | MVP |
| CARD-010 | TransactionCard | transactionId, valor, moeda, data, status, referência | summary/compact | Financeiro | MVP conforme necessidade |
| CARD-011 | NewsCard | notícia, fonte, data, referência | compact/list | Radar, Hub notícias | POST-MVP |
| CARD-012 | ProductCard | produto, comerciante, link identificado, preço quando conhecido | compact/grid | Comércio contextual | FUTURE |

### 4.1 Contratos e critérios específicos
CARD-001 usa ELM-005, ELM-003, ELM-002, BTN-004 conforme estado, evento onSelect(workId, origem). Integra ENG-001/002 via controlador, sem alterar posição global sozinho; arte 2:3 em poster; lista usa recorte apropriado, título íntegro acessível; loading/fallback/indisponível; nota ausente omitida, não 0; evento salvar separado da seleção. CARD-002 usa 16:9, ELM-004/002, evento onPlay(episodeId); nunca autoriza playback por conta própria. CARD-003 mostra progresso/duração restante somente válidos, fallback se episódio não disponível; onResume. CARD-004 proporção 1:1; sem link para página artista inexistente no MVP. CARD-005 usa ELM-015, condições e CTA elegível; não faz checkout direto nem hardcode preço; preços vêm da oferta. CARD-006 usa token do universo, estado de publicação, seleção controlada; ocultar indisponíveis no consumidor. CARD-007 pausa mídia fora de foco, não exibe controles avançados inativos. CARD-008 distingue progresso de transferência/processamento, retry permitido pelo backend, erro individual. CARD-009 distingue situação de assinatura de entitlement, ações condicionadas à regra. CARD-010 mostra valor financeiro preciso e referência, não permite editar transação confirmada. CARD-011/012 reservados, sem obrigação MVP.

| IDs | Estado | Implementação e evidência |
|---|---|---|
| CARD-001–003, BLK-004 | tested | `packages/ui/composites/cards.ts` e `cards.css`; `apps/web/app/cards.test.ts` cobre callbacks/IDs, rating, progresso, fallback, estados, deduplicação e paginação; `apps/web/component-tests/shared-button-actions.test.tsx` aciona ações do WorkCard, EpisodeCard, ResumeCard e paginação por clique. |

## 5. Blocos funcionais
| ID | Nome | Composição e responsabilidade | Escopo |
|---|---|---|---|
| BLK-001 | AppHeader | Logo provisório, busca, conta, Radar se ativo | MVP |
| BLK-002 | BottomNavigation | Home, Descobrir se ativo, Buscar, Meu HANA | MVP |
| BLK-003 | DynamicStage | ELM-005, botões, OVL-002, palco editorial/PCE | MVP |
| BLK-004 | ContentShelf | ELM-006, CARD-001/003/002/004 conforme dataset, scroll/paginação | MVP |
| BLK-005 | CountryFilterBar | ELM-001, filtro único, Todos | MVP |
| BLK-006 | UniverseDock | CARD-006, ENG-003, gerenciamento | FOUNDATION; multiuniverso POST-MVP |
| BLK-007 | CatalogBrowser | CARD-001, ELM-008, grade/lista/carrossel | MVP |
| BLK-008 | CatalogFilters | painel lateral responsivo, resumo de filtros ativos, país/gênero/layout e reset | MVP |
| BLK-009 | WorkHero | arte, título, metadados e sinopse resumida | MVP |
| BLK-010 | WorkActions | assistir/retomar/salvar/assinar; ações futuras condicionais | MVP |
| BLK-011 | WorkTabs | ELM-009, conteúdo disponível | MVP |
| BLK-012 | EpisodeBrowser | CARD-002, temporada, ordem e seleção | MVP |
| BLK-013 | CastSection | CARD-004, elenco | MVP básico |
| BLK-014 | UniversalPlayer | ENG-004, ELM-019, controles, overlays | MVP |
| BLK-015 | EpisodePlaylist | CARD-002, episódio ativo e seleção | MVP |
| BLK-016 | DiscoveryFeed | CARD-007, ENG-005, sequência e painéis | mínimo pendente |
| BLK-017 | RelatedWorks | BLK-004/CARD-001, relações básicas | MVP |
| BLK-018 | WorkAbout | ficha, sinopse, comentário, estados e OST links | MVP |
| BLK-019 | SearchPanel | ELM-007, submit, resultado/erro | MVP local |
| BLK-020 | LibraryPanel | BLK-004/CARD-001/003, histórico/salvos | MVP |
| BLK-021 | AuthPanel | INP-007, desafios, canal e feedback | MVP |
| BLK-022 | LinkDevicePanel | vínculo explícito, código/QR conforme canal | MVP conforme homologação |
| BLK-023 | AccountPanel | dados, preferências, suporte e privacidade | MVP |
| BLK-024 | DeviceSessionList | sessões e revogação autorizada | MVP |
| BLK-025 | PassSelector | CARD-005, oferta/seleção elegível | MVP |
| BLK-026 | SubscriptionSummary | CARD-009, vigência e ações | MVP |
| BLK-027 | CheckoutStatus | estado financeiro confirmado pelo backend | MVP |
| BLK-101 | AdminHeader | ações, breadcrumbs, conta | MVP |
| BLK-102 | AdminNav | seções conforme papel | MVP |
| BLK-103 | DataTable | colunas, filtros, paginação, ações tipadas | MVP |
| BLK-104 | FormPanel | campos, validação, submit, feedback | MVP |
| BLK-105 | OperationalFeedback | loading/empty/error/toast | MVP |
| BLK-106 | OperationShortcuts | acesso e pendências básicas | MVP |
| BLK-107 | UniverseManager | CRUD universo, tema, publicação | MVP |
| BLK-108 | WorkTable | BLK-103, obras e filtros | MVP |
| BLK-109 | WorkEditor | BLK-104, ficha e metadados | MVP |
| BLK-110 | RightsPanel | procedência, território, vigência, estado | MVP |
| BLK-111 | EpisodeManager | ordem, temporada, mídia e estado | MVP |
| BLK-112 | BatchUpload | INP-009, seleção/manifesto, validação | MVP |
| BLK-113 | IngestionQueue | CARD-008, progresso e falhas/retry | MVP |
| BLK-114 | ShelfEditor | seleção de obras, ordenação de prateleiras | MVP |
| BLK-115 | PublicationPlanner | integral/progressiva/programada | MVP |
| BLK-116 | OfferManager | CARD-005, versão de oferta e preço | MVP |
| BLK-117 | SubscriptionTable | BLK-103, CARD-009, ações permitidas | MVP |
| BLK-118 | TransactionLedger | BLK-103, CARD-010, filtros financeiros | MVP |
| BLK-119 | ReconciliationPanel | inconsistências e reprocessamento | MVP |
| BLK-120 | UserSupport | conta, permissões, suporte | MVP |
| BLK-121 | JobMonitor | estados de jobs e falhas essenciais | MVP |
| BLK-122 | AuditLog | operações sensíveis, filtros e rastreabilidade | MVP |
Blocos de mesmo nível podem ser compostos por template/feature; evitar importações cíclicas. BLK-017 e BLK-020 compõem BLK-004 sem dependência inversa.

### 5.1 Contrato exemplar de BLK-004
Props conceituais: shelfId, title, items tipados, itemKind (work/resume/episode/artist), layout, loading, error, nextCursor, onLoadMore, onItemSelect, onAction, onScrollAnchorChange. Seleção por ID e origem, preservação de scroll, navegação por teclado, estado vazio, paginação sem duplicar IDs. Prateleira não conhece gênero fixo, página ou provedor. Preferir union discriminada ou renderItem tipado a flags incompatíveis. Não criar RomanceShelf, SuspenseShelf etc. apenas por dados diferentes.

## 6. Overlays, engines e templates
OVL-001 ContextSheet (painel contextual), OVL-002 PCEExpansion (sinopse/prévia e ações), OVL-003 PlayerSettings (qualidade/áudio/legenda/velocidade conforme suporte), OVL-004 AccessGate (acesso/contratação), OVL-005 FeedContextPanel (avançado posterior), OVL-006 ConfirmAction (ação sensível).
ENG-001 PCE Engine; ENG-002 HSP Engine; ENG-003 UniverseDock Engine; ENG-004 Playback Interaction Engine; ENG-005 Feed Sequence Engine (escopo mínimo pendente); ENG-006 Theme Engine; ENG-007 Navigation Context Manager. Ver INTERACTION_SPEC. Engines expõem estado/eventos, não dependem de páginas.
TPL-001 ConsumerShell; TPL-002 AdminShell; TPL-003 ImmersiveShell; TPL-004 AuthShell. Páginas PG em NAVIGATION_MAP e SCREEN_SPECIFICATIONS.

| IDs | Estado | Implementação e limite atual |
|---|---|---|
| TPL-001, BLK-001, BLK-002, ENG-007 (contexto de rota) | tested | `packages/ui/templates/consumer-shell.ts` e `packages/ui/engines/navigation-context.ts`; uma navegação com ícone e rótulo atende Home, Catálogo Doramas, Busca e Meu HANA, fixa no rodapé mobile e no cabeçalho desktop. Rotas canônicas redirecionam apenas em DEV para previews protegidas. `apps/web/app/shell.test.ts` e `tests/e2e/consumer-navigation.spec.ts` verificam ícones, destino, ativo, aliases e layout responsivo. Shell omite Discover/Feed e seletor de universos indisponíveis; preservar âncora/foco por rota será integrado aos blocos consumidores quando existirem. |
| TPL-002, BLK-101, BLK-102 | tested | `packages/ui/templates/admin-shell.ts`; prévia verificada na galeria de desenvolvimento. Template recebe navegação já filtrada pela feature autorizada; nenhuma rota administrativa foi exposta por este pacote. |
| TPL-003 | tested | `packages/ui/templates/immersive-shell.ts`; retorno é explícito e recebe destino local validado pela feature; usado por PG-003 nesta prévia e disponível para PG-004. |
| ENG-001/002 (fundação) | tested | `packages/ui/engines/pce.ts`, `hsp.ts` e `hsp-dom.ts`; testes determinísticos em `apps/web/app/engines.test.ts` e demonstrações sintéticas na galeria. ENG-001 oferece estado/contexto reversível; ambas as variantes visuais PCE permanecem experimentais. ENG-002 é opt-in por card e só atualiza arte visível, sem requisição por frame. |
| BLK-008 (filtros de descoberta) | tested | `apps/web/features/shared/catalog-filter-drawer.tsx`; folha inferior em mobile, painel lateral em desktop, chips ativos removíveis, aplicação imediata, estado de layout e limpeza. `apps/web/component-tests/catalog-filter-drawer.test.tsx`, `catalog-controls.test.tsx`, `search-library-controls.test.tsx` e `tests/e2e/button-interactions.spec.ts` cobrem controles, regressões, teclado e responsividade; consumido por PG-002 e PG-005. |
| PG-001/002, BLK-003/004/005/007/008 (prévia) | prototype (dev-only) | `apps/web/features/catalog/`, rotas `/dev/home` e `/dev/catalogo`; fixtures SVG autorais, filtro combinado por país/gênero, painel BLK-008 responsivo, visualização carrossel/grade/lista, estado de URL, prateleiras, retomada demonstrativa, PCE e HSP. Testes de modelo/URL/visibilidade em `apps/web/app/catalog.test.ts`, IDs em `cards.test.ts`, interações React em `apps/web/component-tests/catalog-controls.test.tsx` e `catalog-filter-drawer.test.tsx`, e fluxos de navegador em `tests/e2e/button-interactions.spec.ts`; inspeção manual no browser. Sem adapter HTTP, grafo, Work Hub ou player integrados; fixture nunca é fonte de rota produtiva. PCE em promoção contextual continua experimental. |
| PG-003, BLK-009..013/017/018, CARD-002 (prévia) | prototype (dev-only) | `apps/web/features/work-hub/`, rota `/dev/obra/[slug]`; ficha, episódios, elenco, sobre e relacionados usam dados sintéticos derivados do mock de catálogo. Direitos não verificados e disponibilidade HANA não configurada mantêm reprodução desabilitada. `apps/web/component-tests/work-hub-controls.test.tsx` e `tests/e2e/button-interactions.spec.ts` cobrem tabs, teclado, troca de episódios, navegação relacionada e retorno. Sem API, grafo, mídia, cobrança ou contratação. |
| PG-004, BLK-014/015, ENG-004 (prévia local) | prototype (dev-only) | `apps/web/features/playback/`, rota `/dev/player` e `packages/ui/engines/playback.ts`; player de MP4 sintético próprio, modos puro/controles/contextual, seek, velocidade, legenda sintética, fullscreen sob suporte, lock, estados de rede/formato e retry. Playlist contém um único item, portanto auto-next fica indisponível; não há HLS, qualidade ABR, áudio alternativo, autorização backend, progresso persistente ou integração com Work Hub. A rota e a fixture não concedem acesso a catálogo nem premium. Testes em `apps/web/app/playback.test.ts`. |
| PG-005, BLK-019 (prévia) | prototype (dev-only) | `apps/web/features/search/`, rota `/dev/buscar`; pesquisa explícita por título/alias local, normalização de acentos/caixa, painel de filtros BLK-008, estado sem resultados, limpar query, estado na URL e abertura da fixture correspondente. Sem busca externa, evento/telemetria persistente ou adapter de catálogo; consulta só é aplicada no submit. Testes de regra em `apps/web/app/search.test.ts`, de controles em `apps/web/component-tests/search-library-controls.test.tsx` e `catalog-filter-drawer.test.tsx`, e de navegador em `tests/e2e/button-interactions.spec.ts`. |
| PG-006, BLK-020, CARD-001/003 (prévia) | prototype (dev-only) | `apps/web/features/library/`, rota `/dev/biblioteca`; coleções sintéticas de salvas, histórico, progresso e concluídas; remover/adicionar da coleção atualiza estado local e feedback. Retomada abre a ficha correspondente, onde direitos não verificados continuam impedindo playback. Nenhuma persistência, sincronização de conta/progresso, nem acesso derivado de listas. Testes em `apps/web/app/library.test.ts`, `apps/web/app/cards.test.ts`, `apps/web/component-tests/search-library-controls.test.tsx` e regressão E2E do fluxo de biblioteca. |

Revisão UX/UI após implementação de página: seguir [UI_UX_REVIEW.md](UI_UX_REVIEW.md), registrar evidências no PR e manter as verificações automatizadas de responsividade e composição em `tests/e2e/`.

## 7. Ficha individual obrigatória
Ao planejar implementação de componente, completar registro detalhado (arquivo próprio se necessário):
- ID, nome técnico/visual, finalidade, versão, classificação, estado, responsável/requisito.
- Props e tipos, eventos, slots/composição, dependências e contratos, dados obrigatórios/opcionais.
- Variantes, tokens, dimensões, breakpoints, estados, foco/teclado, motion e acessibilidade.
- Consumidores (IDs de bloco/página), exemplos com fixtures, critérios de aceite, testes e limitações por plataforma.
- Caminho de implementação, story/preview e evidência quando disponível, changelog e migração.
Não inventar caminho/estado implementado. Se CARD-001 muda, revisar todos seus consumidores. Mudança de contrato incompatível exige migração; não duplicar para resolver pontualmente.

## 8. Catálogo visual de desenvolvimento
Manter Component Gallery/Storybook ou alternativa (a selecionar) com cada ID pesquisável, exemplos de dados, variantes, tema, viewport e estados normal/loading/empty/error/disabled/focus conforme aplicável. Visualizar componente isolado e composição de bloco; usar fixtures sem Bunny/Meta/pagamentos. Testes unitários e de interação nos componentes; testes de composição nas páginas e E2E nas jornadas. Gallery não exposta publicamente em produção e não substitui documentação canônica. Não implementar um gerenciador de componentes para cliente nem antecipar todos os itens FUTURE.

## 9. Estrutura proposta
packages/ui/{tokens,primitives,composites/cards,composites/elements,blocks,templates,icons}; apps/web/features/<feature>/{components,blocks,controllers,api}; apps/web/app/<route> apenas composição/coordenação. Engines em apps/web/engines ou pacote compartilhado quando justificado. Registry é inventário transversal, não obriga mover toda lógica de domínio para packages/ui. Identificação por metadado do registro/story e referência em arquivos/testes; não exigir ID no DOM produtivo. Atualizar este inventário a cada PR que introduzir, alterar ou remover componente. 
