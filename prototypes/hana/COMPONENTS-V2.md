# Componentes da interface do consumidor HANA V2

O ponto de entrada do protótipo no GitHub Pages é `admin-catalog.html?mode=client&v=2`. A montagem vem de `shared/admin/home-v2.js`. Os arquivos HTML são gerados. O diretório `shared/admin` também contém a interface do consumidor por ela usar o mesmo catálogo da administração.

## Onde fazer cada mudança

| Componente | Fonte em shared/admin | Quem usa |
| --- | --- | --- |
| Botões, seletores, campo de busca, detalhes e estrutura da página | viewer-controls.js | Home, catálogo, pesquisa, ficha, painel de expansão e player |
| Capas, nota, título, sinopse e ações de assistir ou salvar | work-components.js | Cards, destaques, ficha e diálogos |
| Cards, fileiras, grades e listas | work-collections.js e work-collections.css | Home, catálogo e pesquisa |
| Busca sem acentos, filtros, contagens e ordenação | discovery-filters.js | Home, catálogo e pesquisa |
| Parallax-base, hover, retorno e movimento reduzido | artwork-motion.js e artwork-motion.css | Todas as capas compatíveis |
| Filtros em diálogo, ficha rápida e atalhos de episódios | work-dialogs.js e work-dialogs.css | Home, catálogo, pesquisa e expansão |
| Destaque e sequência de fileiras | home-page.js | Home |
| Expansão, painel inferior e restauração de posição | card-lab.js e card-lab.css | Cards V2 |
| Navegação, painel Cinema e controles por dispositivo | navigation.js, navigation-desktop.css, navigation-mobile.css, side-menu.js e side-menu.css | Rotas do consumidor fora da reprodução |
| Abas, sinopse, extras e episódios | work-lab.js, work-navigation.css e work-lab.css | Ficha da obra |
| Painéis, controles de volume e brilho, gestos | player-deck.js, player-levels.js e player-gestures.js | Quatro modelos do player |
| Montagem e estilos do player | player-lab.js, player-lab.css e player-landscape.css | Player em retrato, paisagem e desktop |
| Estado e conteúdo específico | catalog-lab.js e search-lab.js | Catálogo e pesquisa |

A biblioteca, o perfil e as páginas de conta usam também as bases de `shared/components`. O progresso compacto e o padrão são variantes de `cardProgress` em `card-base.js`. As linhas de perfil e conta são variantes de `accountRow` em `forms-search.js`. As variações conservam as marcações próprias para que a área de toque, a tipografia e o recorte das imagens permaneçam compatíveis.

## Verificação

1. Na raiz do repositório, execute `node prototypes/hana/build-prototypes.mjs` e depois `node prototypes/hana/build-prototypes.mjs --check`.
2. Com o Chromium do Playwright instalado, execute `node prototypes/hana/consumer-admin.smoke.mjs`. O teste cobre navegação, catálogo, expansão de cards, pesquisa, reprodução e rotação do aparelho.
3. Para comparar visualmente, execute `HANA_VISUAL_CHECK=1 node prototypes/hana/consumer-admin.smoke.mjs` antes e depois da alteração no mesmo ambiente. Compare as linhas `VisualCheck` por largura e estado. Cada uma contém a impressão SHA-256 da captura PNG. Use o mesmo Chromium, fontes e dados. Se o valor mudar, inspecione a tela correspondente.
4. Os testes de imagem usam movimento reduzido. Os testes interativos medem o deslocamento das capas e os gestos com a reprodução ativa.

O escopo desta revisão é o protótipo V2. O Studio administrativo e as telas experimentais independentes mantêm seus fluxos próprios. Os componentes de base compartilhados também são compilados nas páginas que os incluem.
