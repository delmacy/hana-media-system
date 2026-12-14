# HANA Screen Specifications
**ID:** SCR-001 | **Versão:** 0.1.0 | **Data:** 2026-12-11
**Status:** baseline funcional e de composição; refinamento visual por protótipo e testes.
**Referências:** DESIGN_SYSTEM.md, INTERACTION_SPEC.md, NAVIGATION_MAP.md, COMPONENT_REGISTRY.md, ../01-product/MVP_SCOPE.md.

## 1. Regra de composição
Cada página possui ID PG, template TPL e lista ordenada de blocos BLK. Blocos usam componentes elaborados (CARD/ELM/OVL) e primitivos. Não copiar HTML/estilos para cada página quando existe componente registrado. Página coordena dados, layout, sessão, estado de navegação e eventos; regras de negócio no backend. Implementar por composição no código, não construir page builder genérico no MVP. Configuração editorial de prateleiras não equivale a editor de páginas arbitrárias. Todos os componentes têm estados de carregamento, vazio, falha, indisponibilidade e foco quando aplicáveis. Não inventar dados, ratings ou disponibilidade.

## 2. Front Office
### PG-001 — Home (FO-01/02/03/04)
TPL-001; BLK-001 AppHeader, BLK-003 DynamicStage, BLK-005 CountryFilterBar, BLK-004 ContentShelf repetido (retomada, novidades, populares, gêneros), BLK-002 BottomNavigation; BLK-006 UniverseDock conforme escopo e OVL-002 PCEExpansion.
Stage padrão editorial (lançamentos, curiosidades, destaques autorizados); PCE pode promovê-lo temporariamente conforme decisão final. Cada shelf recebe ID, título, dataset, variante, cursor e ações; CARD-001 WorkCard ou CARD-003 ResumeCard. Ordem editorial configurável. País dimensão independente, Todos e chips de seleção única, ocultar opções vazias; obras aparecem em várias shelves sem duplicar registros. Rolagem vertical de shelves e horizontal de cards; modos grade/lista disponíveis no catálogo. Aceite: navegar, selecionar, expandir/recolher, retornar de Hub com scroll/foco preservado; sem mídia/autoplay indevido.

### PG-002 — Catálogo (FO-02)
TPL-001; BLK-001/002, BLK-005 CountryFilterBar, BLK-007 CatalogBrowser, BLK-008 CatalogFilters. Carrossel/grade/lista usam CARD-001 com variantes, mesmas obras/IDs. Filtros por país, gênero e universo elegível. URL guarda filtros aplicáveis; paginação/virtualização conforme medição. Estados sem resultado, erro e carregamento; limpar filtro. Ações PCE/Hub. Aceite: alterar layout sem perder seleção e sem duplicação de acervo. Acesso aos filtros sob demanda por painel lateral em desktop e folha inferior em mobile; manter filtros ativos visíveis e removíveis fora do painel.

### PG-003 — Work Hub (FO-05)
TPL-003; BLK-009 WorkHero, BLK-010 WorkActions, BLK-011 WorkTabs, BLK-012 EpisodeBrowser, BLK-013 CastSection, BLK-017 RelatedWorks, BLK-018 WorkAbout. Hero e ficha editorial, títulos alternativos, país, ano, gêneros, idioma, classificação quando disponível; sinopse, comentário editorial, elenco básico, temporadas, episódios, progresso, OST links oficiais quando disponíveis. Separar produção original, disponibilidade HANA, licenciamento e progresso do usuário. Ações assistir/continuar, salvar, contratação conforme direito. Tab episódios, elenco, sobre, relacionados e OST links; notícias, avaliações de comunidade, seguir/Radar avançado depois. CARD-002 EpisodeCard, CARD-004 ArtistCard, CARD-001 WorkCard. Sem mídia: mostrar indisponibilidade; não prometer "em breve" sem confirmação. Hub fullscreen e retorno ao contexto. Aceite: ficha existe sem mídia, episódio correto, ações condicionadas ao acesso, direitos e estado.
 
### PG-004 — Player (FO-06)
TPL-003; BLK-014 UniversalPlayer, BLK-015 EpisodePlaylist, OVL-003 PlayerSettings, OVL-004 AccessGate. ENG-004. Modos puro, controles, contextual. Portrait vídeo acima/painel abaixo; landscape fullscreen se suportado; desktop ~3/4 vídeo com playlist lateral contextual. HLS/MP4 conforme provedor, controle de proporção, play/pause, seek, tempos, legendas/áudio/qualidade disponíveis, velocidade, lock, auto-next, retomada. Gestos em INTERACTION_SPEC. Obter autorização backend; falha de token, rede, processamento e entitlement exibidos distintamente; retry sem loop. Progresso periódico, pause/exit, recuperação entre dispositivos. Aceite: reprodução local e Bunny homologadas, nenhuma reprodução premium sem autorização, controle acessível, retorno ao Hub e contexto.

### PG-005 — Busca (FO-08)
TPL-001; BLK-019 SearchPanel, BLK-007 resultados, BLK-008 filtros. Pesquisa local por título/aliases; mostrar correspondência relevante, estado sem resultados, limpar consulta, resultados em CARD-001. Registrar busca submetida, não cada tecla. Busca externa, importação automática acionada por consumidor, botão Quero essa obra e ranking ficam POST-MVP. Aceite: busca local responsiva, erro recuperável e abrir ficha correta. Reutilizar o painel de filtros BLK-008 sob demanda, com os filtros ativos removíveis na tela de resultados.
 
### PG-006 — Meu HANA (FO-09)
TPL-001; BLK-020 LibraryPanel, BLK-004 shelves de salvas/continuar/histórico/concluídas com CARD-001/003. Conta única, remoção de item com feedback e confirmação se necessário, estados vazios. Aceite: persistência backend, retomada e histórico entre dispositivos, acesso não concedido por item salvo.

### PG-007 / PG-008 — Login e vinculação (FO-10)
TPL-004; BLK-021 AuthPanel, BLK-022 LinkDevicePanel. Telefone e canal elegível, desafio/código ou link temporário, estados pendente, expirado, tentativas, erro, recuperação; não revelar existência de conta desnecessariamente. Telegram initData validado pelo backend; não aceitar identidade client-side. Dispositivo/TV por código/QR condicionado a homologação. Aceite: desafios uso único, proteção de abuso, vínculo explícito, destino seguro; mock não bypassa regras. Parâmetros exatos em IDENTITY_AND_ACCESS.

### PG-009 / PG-011 — Conta e dispositivos (FO-12)
TPL-001; BLK-023 AccountPanel, BLK-024 DeviceSessionList. Identidade, preferências, suporte/privacidade, assinatura, sessões revogáveis, logout. Limites de dispositivo e simultaneidade pendentes. Aceite: alterações verificadas, revogação efetiva de sessão, controles autorizados.

### PG-010 / PG-019 — Assinatura e retorno (FO-11)
TPL-001 ou TPL-004; BLK-025 PassSelector (CARD-005), BLK-026 SubscriptionSummary (CARD-009), BLK-027 CheckoutStatus. Somente Single Pass R$9,90/mês inicialmente elegível; demais definidos porém indisponíveis, não oferecer contratação. Preço e condições da versão atual, periodicidade, checkout conforme canal, pagamento pendente/confirmado/recusado, consulta, cancelamento e reativação conforme regra. Retorno não confirma acesso sem backend. Aceite: pagamento confirmado concede direito, duplicidade não duplica, cancelamento/revogação conforme contrato, nenhum checkout proibido pelo canal.

### PG-012 — Feed (FO-07)
TPL-001 ou TPL-003 conforme modo; BLK-016 DiscoveryFeed, CARD-007 DiscoveryCard, OVL-005 FeedContextPanel. Visão completa: vertical, conteúdo autorizado, sequência estável por sessão, quatro regiões informações/comunidade/cultura-loja/biblioteca, lateral compartilhar/coração/IA, modo mínimo, um painel ativo. Voltar do Hub restaura posição. Não apresentar botões inoperantes. Extensão editorial mínima MVP pendente; recursos avançados POST-MVP. Aceite do escopo mínimo a definir; evitar bloqueio de lançamento pela visão futura.

### PG-013 a PG-018 — Evolução
Radar editorial, artista aprofundado, OST, leitores, cultura e coleções. Reservar IDs e contratos quando necessário, não criar páginas funcionais agora. Referência PRODUCT_ROADMAP.

## 3. Backoffice
TPL-002 AdminShell, BLK-101 AdminHeader, BLK-102 AdminNav, BLK-103 DataTable, BLK-104 FormPanel, OVL-006 ConfirmAction, BLK-105 OperationalFeedback compartilhados. Tabelas com busca/filtros, paginação e seleção em lote somente onde necessário, estados vazios e exportação quando prevista. Toda mutação exige autorização backend, validação, feedback e auditoria quando relevante. Não construir dashboard analítico no MVP.

| Página | Composição específica | Jornada e aceite |
|---|---|---|
| PG-101 Central | BLK-106 OperationShortcuts | Acesso às áreas e pendências operacionais básicas; sem gráficos BI |
| PG-102 Universos | BLK-107 UniverseManager, CARD-006 | Configurar e publicar apenas universo elegível; tema por token |
| PG-103 Obras | BLK-108 WorkTable, BLK-103 | Listar/filtrar/cadastrar/editar; sem duplicar obra |
| PG-104 Ficha | BLK-109 WorkEditor, BLK-110 RightsPanel | Salvar ficha sem mídia, metadados e procedência; bloquear publicação sem direitos |
| PG-105 Episódios | BLK-111 EpisodeManager | Temporada, ordem, associação mídia, status e correções |
| PG-106 Ingestão | BLK-112 BatchUpload, BLK-113 IngestionQueue, CARD-008 | Lote, arquivos, progresso individual, falhas/retry, retomada quando suportada |
| PG-107 Curadoria | BLK-114 ShelfEditor, BLK-115 PublicationPlanner | Ordenar shelves, palco, publicação integral/progressiva/programada, suspender sem deploy |
| PG-108 Comercial | BLK-116 OfferManager, CARD-005 | Versionar preço, elegibilidade e vigência, manter contratos anteriores; auditável |
| PG-109 Assinaturas | BLK-117 SubscriptionTable, CARD-009 | Consultar estados e operações autorizadas com motivo; não alterar pagamento arbitrariamente |
| PG-110 Financeiro | BLK-118 TransactionLedger, BLK-119 ReconciliationPanel, CARD-010 | Receitas, taxas quando disponíveis, estornos, vencimentos e inconsistências; conciliação básica |
| PG-111 Usuários | BLK-120 UserSupport, BLK-024 | Sessões, acessos, suporte e privacidade; dados mínimos |
| PG-112 Operação | BLK-121 JobMonitor, BLK-122 AuditLog | Falhas, retry autorizado, logs e auditoria; não dashboard avançado |

PG-113/114/115 dashboard, demanda e aquisição são POST-MVP. Não implementar apenas porque navegação futura é conhecida.

## 4. Critérios comuns
Responsividade mobile/tablet/desktop, safe areas, teclado e foco, aria e contraste, estados de loading/empty/error/disabled, permissões, ações destrutivas, latência e falha, retorno/restauração. Fixtures para cada estado relevante; nenhum dado fictício apresentado como dado real em produção. Cada tela testada como composição, além de testes isolados dos componentes. Referenciar requisito FO/BO, IDs BLK/CARD/ENG e versão. Design detalhado revisável sem mudar IDs. Não há mockup pixel-perfect homologado nesta revisão. Após a implementação, aplicar o gate visual e de equilíbrio descrito em [UI_UX_REVIEW.md](UI_UX_REVIEW.md) e anexar evidências ao PR.
