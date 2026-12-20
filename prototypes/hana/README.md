[Plano do MVP, critérios de aceite e inventário das branches](MVP-FRONTENDS.md)

## Admin e cliente do protótipo

Abra [Admin](admin.html#PG-001) e [Cliente](client.html#PG-001). O admin é a composição de referência. O gerador usa o mesmo template, páginas, componentes e tokens em ambos. Blocos exclusivos delimitados por `/* @editor */ … /* @end-editor */` são retirados antes de expandir os includes do cliente. Use `/* @client */ … /* @end-client */` apenas para adaptações exclusivas de leitura. Não aninhe os delimitadores. Mantenha a interface comum fora desses blocos. `admin-catalog.html` redireciona favoritos antigos.

V2 é padrão. O seletor administrativo abre o acervo e a curadoria. **Ver como cliente** preserva a tela compartilhada e a obra. Telas internas retornam ao catálogo. O filtro de publicação pode impedir a abertura de uma obra ou episódio. O parâmetro `lab=pesquisa` inclui amostras temporárias de descoberta. `v=1` mantém a versão anterior para regressão.

O admin projeta o acervo sintético em `hana.pages.public-catalog.v1` no navegador. Para aproveitar alterações locais da versão anterior, abra o admin uma vez. Os dois HTML são públicos no laboratório e compartilham a origem. Esta separação não protege armazenamento nem substitui autenticação, autorização por ação e recurso na API ou hospedagem restrita do admin. **Somente dados fictícios.**

Gere com `node prototypes/hana/build-prototypes.mjs`. Verifique com `--check`, `consumer-admin.smoke.mjs` (inclui paridade das edições e rotas negativas), `playback-authorization.smoke.mjs` e `preview.smoke.mjs`.

# HANA — Estúdio de design

## UI-05 · Curadoria e publicação visual

Acesse **Admin → Curadoria** ou **Gerenciar obra → Direitos e publicação**. A demonstração considera o escopo de reprodução Web no Brasil e o relógio local do navegador. A ficha precisa estar visível e ativa. As obras originais têm episódios sintéticos de exemplo. Episódios novos exigem mídia pronta, referência da licença, vigência, revisão e motivo. O envio de nova mídia não substitui automaticamente a versão publicada.

A publicação integral inclui todos os episódios atuais. A progressiva libera um episódio por operação. A programada substitui o plano dos episódios atuais e os mantém indisponíveis até o instante escolhido. O fim da licença é exclusivo. A retirada cancela a programação dos itens selecionados e mantém a ficha. As operações ficam no histórico local. A Home do cliente usa o destaque visível e a ordem salva para as três prateleiras existentes.

A simulação não verifica licenças reais nem substitui a autorização de reprodução do servidor. O teste consumer-admin.smoke.mjs exercita a jornada com o relógio controlado em publication-flow.mjs.

## UI-04 · Fila de ingestão no Pages

Em **Admin → Ingestão**, selecione uma obra e clique em **+ Episódios**. Escolha ou crie uma temporada, selecione vídeos e confira números, ordem e títulos. O lote rejeita arquivos vazios e repetições de nome e tamanho no mesmo destino. Essa comparação é uma heurística local.

A PG-106 simula envio e processamento por tempo decorrido. Pause e retome durante o envio. Durante o processamento, use **Simular falha** e **Tentar novamente**. A fila guarda metadados de vídeos no navegador. O estado técnico não altera a visibilidade da ficha. Não há transferência TUS, verificação de mídia ou publicação real. A imagem de fundo da ficha é independente da miniatura do catálogo.

## UI-01 a UI-03 · Experiências do Pages

Em [Início](pages-index.html), abra **Admin → Obras → + Nova obra**. Crie a ficha, confira o estado oculto, adicione o primeiro episódio e use **Gerenciar obra → Tornar visível**. Confira em **Ver como cliente**. A ficha pode existir sem mídia. Restaurar uma obra arquivada a mantém oculta até revisão.

As duas entradas usam dados sintéticos no mesmo navegador e origem. O protótipo importa uma vez o acervo anterior de hana.catalog.v2, associando as nove obras originais pela ordem fixa das fixtures. Cadastros adicionais começam ocultos. Imagens são reduzidas localmente. Vídeos são representados pelos nomes dos arquivos. O Pages é público e não autoriza operações reais. O Studio usa fixtures independentes para revisão visual.

Para validar a jornada após gerar as páginas, execute `node consumer-admin.smoke.mjs` e `node preview.smoke.mjs` nesta pasta.

Abra [Studio](preview.html#editor) para revisar as telas e ajustar estilos compartilhados. O [guia do estúdio](../../docs/02-design/INTEGRATED_PREVIEW.md) explica seleção, versões e entrega ao frontend. Para servir localmente, abra /pages-index.html no servidor de protótipos. As seções abaixo registram o histórico dos laboratórios.

# HANA — Laboratório de protótipos v0.2

Referência visual/interativa autônoma das 34 rotas PG, baseada em SCR-001, NAV-001, DS-001 e UX-001. Branch de design separada, sem dependência do Figma, servidor, instalação, CDN, API, banco ou credencial. Não é a aplicação produtiva nem substitui a especificação canônica.

## Executar

Abra `prototypes/hana/index.html` em navegador moderno, ou use `python -m http.server 8080 --directory prototypes/hana` na raiz e acesse http://localhost:8080. O seletor do laboratório permite abrir as 34 rotas e testar desktop, tablet e largura mobile de 390px. URL com #PG-004 abre o player. Dados, imagens abstratas, contratos e ações administrativas são fictícios.

## Diretrizes para o Codex

- Usar este HTML como referência visual, de estados e interação, não copiar uma página monolítica para Next.js. Preservar IDs PG/BLK/ENG/CARD e consultar specs do repositório. SVGs inline no protótipo; na aplicação preferir biblioteca de ícones já adotada ou Lucide React.
- Navegação principal: ícone e rótulo curto. Ações utilitárias: ícone, nome acessível e tooltip. Ações financeiras/destrutivas: texto explícito. Dock ENG-003 com estado fechado/compacto/expandido; sidebar administrativa recolhível.
- PG-004/BLK-014/ENG-004: todos os controles de reprodução ficam dentro da superfície do vídeo, em overlay. Voltar, título e lock no topo; play/pause e ±10s no centro; seek, tempo, volume, legendas, configurações, lista e fullscreen na base. Painel de configurações também sobre o vídeo. Lista de episódios BLK-015 abaixo em portrait e lateral em desktop; não desloca os controles para fora do vídeo.
- Modo puro oculta a sobreposição; lock exige desbloqueio explícito. A lista contextual pode ser recolhida independentemente. Sem autoplay real por padrão. O carregamento de vídeo local é opcional, apenas pelo navegador, sem upload. Seleção de episódio, legendas, áudio, qualidade e auto-next de fixture são simulações; não há HLS, autorização premium real, integração CDN, sincronização persistente ou troca de mídia por episódio. Fullscreen depende de suporte do navegador.
- PCE: uma obra selecionada é promovida ao palco, com ação de ficha e recolhimento. Sem trailer real, sem implementação completa de gestos ou HSP. Discovery mínimo pendente e nove rotas de evolução são conceitos, não escopo de lançamento.
- Alterações de autenticação, pagamento, ingestão e backoffice são apenas mock, sem efeitos externos. Não usar como evidência de operação real. Sem promessas de compatibilidade TV ou acessibilidade homologada.
- No código produtivo, manter contratos, segurança, acessibilidade, estados responsivos, testes unitários e E2E conforme QA-001. Aprovar decisões de design no fluxo de PR e refletir nos documentos canônicos.

## Validação

`node prototypes/hana/smoke.mjs` (com dependências de desenvolvimento do repositório e Chromium do Playwright instalados). Teste isolado da aplicação: rotas, navegação, controles dentro do vídeo, overlay, seek, lock, playlist, layout mobile, PCE e busca. Workflow independente `prototype-check.yml` quando disponível. Nenhum teste de produção.

Status inicial: protótipo de revisão; não homologado. A main e os workflows da aplicação não são modificados por esta branch.

## Variante de revisão Soft Cinematic — v0.3 (PR #87)

Abra [soft-cinematic.html](soft-cinematic.html) para experimentar a proposta, mantendo o index.html v0.2 como referência anterior. As 34 rotas continuam disponíveis. A revisão concentra-se em PG-001, PG-002, PG-005 e BLK-008, mantendo o overlay do player PG-004. Gradiente primário 135deg #C4B5FD → #9770E6, texto escuro #120B1D; seleção e navegação com intensidades distintas; ícones, tipografia moderada, grade mobile 3 colunas, arte sintética e sem chamadas externas. Layouts de 360, 390, 430 e 800 px e desktop; filtro inferior opaco no mobile, lateral no tablet/desktop, com Escape, retorno de foco e seleção imediata. Busca por submissão explícita e sugestões de demonstração. Todas as dimensões e opções estéticas são propostas de revisão, não decisão canônica nem evidência de implementação da PR 87.

Teste: `node prototypes/hana/soft-cinematic.smoke.mjs` com npm ci e Chromium Playwright instalados; execução automática na branch de design. Nenhuma alteração nas branches da aplicação. Não substituir contratos, segurança, fluxos de negócio ou recursos de acessibilidade.

## Component labs

- [Glow & Color Lab v0.4](glow-color-lab.html): semantic palette, glow and badge states. Chromium CI passed: [run 49391063206](https://github.com/delmacy/hana-media-system/actions/runs/49391063206).
- [Timed Interaction Lab v0.5](timed-interaction-lab.html): integrated progress, skip-intro expiry, optional auto-next, inactivity menu, hold and explicit alternative confirmation. Local simulation only. Run `node prototypes/hana/timed-interaction-lab.smoke.mjs` with Playwright dependencies. Production unchanged.

## Visual interaction protocol v0.6

[VISUAL_INTERACTION_PROTOCOL.md](../../docs/02-design/VISUAL_INTERACTION_PROTOCOL.md) specifies the common color, glow, progress and ownership contract. The [Timed Interaction Lab](timed-interaction-lab.html) adds a perimeter mode plus paired reveal/drain previews. Use the slider for exact progress states or run both animations. This is a design fixture; not a production action.

## Spectator Experience v0.7

Open [spectator-experience.html](spectator-experience.html), dedicated to the 19 spectator routes with progressive left-edge dock. Compare with prior Soft Cinematic v0.3 (conventional nav). Closed → compact 63px → expanded ~82%, explicit controls and gesture handle; player remains immersive. Future pages are available only via lab selector. See [screen and interaction notes](../../docs/02-design/SPECTATOR_EXPERIENCE.md). Test: `node prototypes/hana/spectator-experience.smoke.mjs`. Review-only, no production changes.

## Public visual review (GitHub Pages)

Expected site: https://delmacy.github.io/hana-media-system/ . The Pages source must be GitHub Actions. The design branch workflow `prototype-check.yml` runs all browser smoke checks before staging an explicit allowlist of static HTML pages, including the separate admin and client editions. No application bundle, repository documents, media, fixtures with personal data, environment variables or credentials are published. The original `index.html` is preserved and published as `legacy.html`; `pages-index.html` becomes the public homepage. Relative links support repository project-site URLs.

Deployment is restricted to the exact design branch via workflow conditions and the `github-pages` environment. If GitHub's environment branch protection blocks deployment, configure that environment to permit this exact branch only (do not disable protection globally). Repository visibility is public: use synthetic content exclusively. GitHub Pages is visual review, not application hosting or production. Spectator browser smoke passed at run 49394963632. First Pages deployment must be verified separately before claiming that URLs are live.


## Spatial Navigation Lab v0.8

[spatial-navigation-lab.html](spatial-navigation-lab.html) implements the seven approved navigation decisions. [Specification](../../docs/02-design/SPATIAL_NAVIGATION_LAB.md). Compare with Spectator v0.7; mobile live drag, hybrid canvas shift, compact desktop, optional bottom navigation, no dock in player. Test `node prototypes/hana/spatial-navigation-lab.smoke.mjs`. Deployment gated on all prototype checks; real device review remains necessary.

## Design CI cache

The browser-smoke job installs only the pinned Playwright dependencies from `prototypes/hana/package-lock.json` (same version as application lock at creation), rather than all app workspaces. Local: `cd prototypes/hana && npm ci && npx playwright install chromium --only-shell`, then run the smoke scripts. npm package cache keys use the local lock; Chromium headless shell is cached by Ubuntu 24.04, architecture and local lock hash. Browser launch is probed on every run; if unavailable or missing OS libraries, install with deps and probe again, failing on error. Cold run primes cache; warm runs still validate npm lock and execute all browser smoke checks before Pages deploy. No change to application CI or deployment permissions. When updating Playwright, update the local package and lock intentionally and revalidate all galleries.

`node prototypes/hana/playback-authorization.smoke.mjs` covers the shared Pages player's auto-next preference and verifies that a withdrawn episode cannot be reached automatically. This synthetic preview check does not replace API authorization tests.

## Shared component architecture v0.9

[Architecture](../../docs/02-design/PROTOTYPE_COMPONENT_ARCHITECTURE.md). Edit `shared/` and `sources/`, then run `node prototypes/hana/build-prototypes.mjs` from repository root. Generated active HTML files must not be edited directly. CI checks deterministic output plus browser tests and publishes the same standalone allowlist. Spectator and Spatial Lab now share the approved hybrid dock. Historical v0.2 is frozen; Soft Cinematic retains conventional comparison navigation. New labs must consume the shared component layers.

## Card Anatomy Lab v1.0

[Specification](../../docs/02-design/CARD_ANATOMY_LAB.md). Shared `shared/components/card-base.js` and `.css` define all four profiles. Open `card-anatomy-lab.html` to compare glow, context, size and configure decisions per element. Work, resume, episode and cast views share the same source; vertical remains review only. Generate with `node prototypes/hana/build-prototypes.mjs`; tests and Pages allowlist include the new lab.

## Photographic fixture library

[Media acquisition and attribution](../../docs/02-design/PROTOTYPE_MEDIA_FIXTURES.md). Target 90 local licensed photographs; inspect actual count in `assets/media/manifest.json` and `media-library.html`. Use the shared `scene()` media surface, no external hotlinks. Acquisition workflow commits verified local WebP images and calls existing browser/publication workflow. Existing gallery and viewer reuse the same asset mapping. Routine CI validates hashes and metadata without downloading again.

## Consumer header/navigation v1.1

[Decision and behavior](../../docs/02-design/CONSUMER_HEADER_NAVIGATION.md). Shared header and fixed bottom nav live in `shared/templates/consumer-header.js` and `.css`; generated active spectator pages reuse both. No header profile; search in header; profile in viewport-pinned bottom nav.
