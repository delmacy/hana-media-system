# HANA — Spatial Navigation Lab v0.8.1
**Status:** user-approved design direction, implementation review fixture. **Date:** 2026-12-14.
**Canonical references:** ENG-003, BLK-006, BLK-002, NAV-001, UX-001, DS-001. Reference: [HTML lab](../../prototypes/hana/spatial-navigation-lab.html). This is not the production app.

## Approved product decisions
- Hybrid: mobile compact rail moves the central canvas 63px right (no content reflow); expanded rail overlays that shifted canvas. Close restores original canvas. Desktop reserves compact rail width in layout; expanding overlays instead of causing content reflow.
- Drag follows pointer continuously. Completed gestures move at most one level. Single small luminous left-edge tab near the top of the visible navigation area; no duplicate header hamburger or mid-page floating arrow. Tab is a native accessible button with a 48px hit target. Compact dock uses a chevron to expand; explicit back/close and keyboard controls remain.
- Selecting route closes dock completely on mobile/tablet; desktop returns to permanent compact rail.
- Bottom navigation is optional accessibility alternative, off by default; header toggle enables it, retained across routes within the demo session. No dependency on gestures.
- Right side reserved for future feed, no active right-side gesture. Player remains immersive, no rail or alternative bottom nav.
- Desktop compact permanent. For this fixture desktop = actual device width >=1024 CSS px. Threshold is proposed technical default, not new canonical breakpoint.

## State, geometry and motion
Closed=0; compact=1 (63px); expanded=2 (82% up to 318px mobile/tablet, 360px desktop). At desktop minimum=1. On narrow screens the translated full-width canvas is clipped by device viewport while compact; close to regain full width. This preserves card sizing and scroll rather than resizing card grid during drag.
During gesture lock, update dock width continuously; central canvas displacement=min(63px,width) on mobile, zero extra desktop displacement. Backdrop opacity ramps from 0 to .60 between compact and expanded. No re-render or state reset during gesture. Limit one adjacent state per gesture; beyond endpoint apply resistance .15 capped 8px. Edge tab and dock support direct drag. See the canvas boundary gesture below for carousel priority. Direction lock 10px, horizontal dominance 1.5x, vertical intent yields to scroll, pointer capture after lock. Snap uses distance 32% of adjacent interval clamped 26–64px or quick gesture >=22px with velocity >.55px/ms; cancel returns stable state. Proposed parameters for review, adjust after actual touch evidence. Transition 260ms cubic-bezier(.22,.75,.25,1), no transition during drag or reduced motion. Avoid duplicate click after drag.
Compact remains nonmodal; expanded marks canvas inert and traps keyboard focus within rail, Escape retracts one level, close restores focus. Alternative bottom nav toggle and the single left-edge menu tab explicitly available in closed state. Native system/back gestures and real touch arbitration require device tests; the viewer observes horizontal touch without replacing native touch scrolling. No auto-dismiss of navigation.
All 19 spectator routes retained, future routes only by lab selector. Inherit existing simulated player, catalog and filters; no real business operations or media integration. Original Spectator v0.7 remains unchanged.

## Review/acceptance
Compare original v0.7 and spatial v0.8 on public Pages. Test intermediate width before pointer release, no double-level jump, reverse/close, vertical scroll, cancellation, focus, desktop minimum rail, optional alternative nav, preserved search input and carousel scroll, no dock on player, reduced motion and viewport sizes. Verify actual mobile touch and WebViews manually before product adoption. Chromium smoke is isolated design evidence only.
Codex handoff: reconcile approved decisions into canonical UX/NAV/DS/CMP in scoped app PR, implement shared ENG-003 controller with no per-page duplication, preserve security/business contracts and prior tests. Do not merge historical branch wholesale. No production edits/deploy.

## v0.8.1 affordance refinement
User flagged competing hamburger and floating arrow. Removed the duplicate header trigger and floating arrow icon; the luminous tab is now the sole closed-state menu entry, visually aligned to the header region. The dock's expansion icon is a chevron, not another hamburger. Focus returns to the tab after close; accessible labels for nav entries align with visible Início/Buscar/Minha conta. Prior run 49410904063 failed on fallback nav label mismatch (Busca vs Buscar); browser smoke updated to exercise the same functional fallback and the single affordance. New deployment requires passing checks.

## Exceção de navegação em PG-003

Pedido de design do Work Hub em 15/12/2026, limitado ao acionador do menu lateral. O painel começa fechado. No desktop ele abre por inteiro e há um botão hambúrguer à esquerda da marca, inclusive em janela estreita com ponteiro preciso acima de 640 px e sem perfil de celular ou tablet simulado. No celular, a abertura segue os dois gestos descritos abaixo. A faixa lateral preserva rolagem vertical. As demais rotas seguem a navegação progressiva. Referências de protótipo em [desktop](evidence/preview/hub-menu.png) e [mobile](evidence/preview/hub-mobile.png). Testes em spatial-navigation-lab.smoke.mjs com Chromium e toque emulado.

## PG-001 · borda esquerda na Home compacta

Pedido do editor em 15/12/2026, limitado à Home na apresentação sem trilho permanente. A [faixa de gesto](evidence/preview/home-edge.png) permanece fixa na borda esquerda da área simulada entre a barra de ferramentas e a navegação inferior. A abertura segue as duas etapas abaixo. A rolagem vertical permanece disponível com o painel fechado. O catálogo mantém a navegação progressiva.

## Abertura em duas etapas no celular · PG-001 e PG-003

Revisão de 15/12/2026 para ENG-003 e BLK-006. Arrastar da esquerda para a direita revela a [faixa MENU com seta para a esquerda](evidence/preview/mobile-step-1.png), mesmo em um gesto longo. Soltar e arrastar novamente sobre a barra abre o [menu completo](evidence/preview/mobile-step-2.png). O conteúdo se desloca no máximo 63 px. Um gesto para a esquerda ou Esc recua um nível. Tocar na borda e depois em MENU permite abrir sem arrastar. Fechar ou tocar no fundo dispensa o painel por completo. O botão hambúrguer do Work Hub continua abrindo diretamente no desktop.

## Rolagem além do primeiro item · ENG-003 e BLK-006

Revisão do protótipo conforme INTERACTION_SPEC §2, base dede70a. Em Preview, o gesto pode começar no conteúdo. O carrossel consome o deslocamento até o primeiro item. Arrastar mais 36 px para a direita além desse limite revela a faixa compacta ao soltar. Repetir sobre o conteúdo ou puxar a faixa expande o menu. A rolagem horizontal para a esquerda pelo trackpad segue o mesmo limite e agrupa eventos separados por até 180 ms para evitar que a inércia pule uma etapa. No desktop com faixa permanente, o próximo nível é o menu aberto.

A navegação vertical, o editor, campos de entrada, diálogos e o player ficam fora desse gesto. O teste spatial-navigation-lab.smoke.mjs cobre carrossel deslocado, passagem pelo limite, expansão, inércia e arraste com mouse em PG-001. Validar também em aparelho físico.

## Faixa MENU e atalhos no topo · BLK-002, BLK-006 e ENG-003

Revisão de design sobre daa14b6. No celular e tablet, o primeiro nível contém apenas a seta para a esquerda e MENU. A ação acessível continua sendo Expandir menu. No segundo nível a barra inferior sobe até o topo do painel. A mesma barra oferece Início, Catálogo, Biblioteca e Perfil, sem duplicação na lista. Ela volta ao rodapé ao recolher. O movimento respeita a preferência de redução de animações. O desktop mantém a navegação permanente e a exceção do Work Hub.

Regressão em spatial-navigation-lab.smoke.mjs com toque emulado, incluindo navegação por Perfil logo após abrir, gesto sobre o atalho sem ativá-lo, retorno ao rodapé e identificação da mesma barra nos dois estados.

## PG-003 · cabeçalho da obra e fixação de BLK-002

Revisão da prévia em 15/12/2026 a partir de b69fced. Os quatro pedidos locais de PG-003 integram a imagem da obra a BLK-001, de uma lateral à outra. Voltar (BTN-004) mantém o contexto de origem, com Início como destino padrão. O título aparece logo abaixo, alinhado à esquerda. Busca e a marca curta “hana.” ficam à direita. Outras páginas preservam a marca completa. [Prévia de Entre Dois Mundos a 385 px](evidence/preview/work-header-385.png).

O pedido de sistema para BLK-002 vale para todas as páginas com barra inferior. O navegador fixa a barra na borda inferior sem somar o deslocamento temporário das barras do navegador. A subida intencional dos quatro atalhos ao expandir o menu continua ativa. consumer-header.smoke.mjs verifica a geometria do cabeçalho e simula a alteração da área visível na volta ao topo. O efeito das barras nativas ainda requer validação em dispositivo físico.

## Temporadas de amostra · PG-003 e PG-004

Base 69f139a. Dados sintéticos no preview, sem alterar o catálogo persistido. Na aba Episódios (BLK-012), selecionar a temporada troca a grade e a contagem. No player (BLK-015), consultar outra temporada mantém a reprodução atual até selecionar um episódio. O avanço automático respeita o último episódio da temporada. A retomada guarda o episódio e a posição por obra e temporada na memória da página, até recarregar.

| Ficha | Episódios por temporada |
| --- | --- |
| [Quando Floresce](../../prototypes/hana/preview.html?obra=quando-floresce#PG-003) | 8, 4 |
| [Depois da Chuva](../../prototypes/hana/preview.html?obra=depois-da-chuva#PG-003) | 8, 12, 6 |
| [Entre Dois Mundos](../../prototypes/hana/preview.html?obra=entre-dois-mundos#PG-003) | 8, 6, 12, 4, 10, 3 |
| [Céu de Inverno](../../prototypes/hana/preview.html?obra=ceu-de-inverno#PG-003) | 8, sem seletor |

[Captura da sexta temporada em 385 px](evidence/preview/seasons-385.png). Regressão em spectator-experience.smoke.mjs.

## PG-003 · assinatura animada e busca

Revisão sobre 1345e13 para BLK-001 e BTN-004. Somente na ficha da obra, a busca usa fundo transparente, cantos retos e opacidade de 68% em repouso. Hover, foco por teclado e ativação elevam a opacidade a 100%. A distância para a marca varia com a largura. A marca “hana.” mantém o espaço ocupado e o nome acessível durante a digitação, o piscar do ponto e o apagamento. O ciclo de seis segundos fica suspenso no Editor e com movimento reduzido. Testes em consumer-header.smoke.mjs.
