# HANA Design System (HDS)
**ID:** DS-001 | **Versão:** 0.1.0 | **Data:** 2026-12-11
**Status:** baseline consolidada para evolução; parâmetros visuais propostos revisáveis.
**Referências:** [Product Vision](../01-product/PRODUCT_VISION.md), [MVP Scope](../01-product/MVP_SCOPE.md), [System Architecture](../03-engineering/SYSTEM_ARCHITECTURE.md), [Component Registry](COMPONENT_REGISTRY.md), [Revisão UX/UI por página](UI_UX_REVIEW.md).

## 1. Princípios
Content First, Progressive Disclosure, Spatial Continuity, Familiarity First, Performance by Design e Universal Experience. Front Office cinematográfico, minimalista, contextual e dinâmico; Backoffice orientado a produtividade, tabelas, formulários e fluxos. Fundação visual compartilhada, layouts distintos. MVP Doramas; outros temas reservados, não ofertas disponíveis. Nenhuma imagem de referência, logotipo ou fonte adicional é aprovada como ativo final por este documento.

## 2. Composição obrigatória
Páginas são composições de componentes reutilizáveis e blocos funcionais, não implementações isoladas. Biblioteca completa: L0 tokens, L1 primitives, L2 composite components (incluindo cards individualmente identificados), L3 functional blocks, L4 templates/pages. Dependências de composição para níveis inferiores; componentes pares coordenados por composição/controlador, sem importar páginas. Componentes recebem dados e callbacks tipados; containers de feature orquestram acesso a dados e estado de domínio. Primitivos não fazem chamadas a APIs. Blocos podem conter comportamento local complexo; integrações usam contratos/adaptadores. Não criar cópia de prateleira por gênero nem componente universal com dezenas de flags sem justificativa. Extrair por responsabilidade e reutilização real. Cada componente possui ID estável por família, por exemplo CARD-001, BLK-004 e PG-001. ID não é chave de obra, episódio ou instância de UI. Ver COMPONENT_REGISTRY.

## 3. Identidade cromática
Baseline revisável: base estrutural neutra escura, ambientação contextual violeta em Doramas e preto no player imersivo.
| Token | Valor inicial |
|---|---|
| canvas | #101012 |
| surface | #151518 |
| elevated | #202024 |
| interactive | #29292D |
| border | #3C3C44 |
| text-primary | #EDE9F5 |
| text-secondary | #AAA3B5 |
| text-muted | #8F879C |
| player-canvas | #000000 |
| accent-foreground | #0D0B12 |

Ambientação Doramas: canvas #0D0B12, surface #15111D, elevated #211B2A, interactive #30263E, border #3C3449. Usar tonalidade contextual, sem colorir todas as superfícies com accent. Tokens semânticos de sucesso #65B891, aviso #EAC66B, erro #F87171, informação #60A5FA (propostas; contraste a validar). Estado exige também texto/ícone/forma. Bordas essenciais, foco e controles têm contraste próprio, não assumir que borda decorativa atende WCAG.

| Universo | Accent |
|---|---|
| Doramas | #A78BFA |
| Minidoramas | #F472B6 |
| Animes | #FB923C |
| Mangás e manhwas | #60A5FA |
| Webnovels | #EAC66B |
| Filmes e séries | #F87171 |
| Cultura | #5EEAD4 |

Minidoramas poderão integrar Doramas antes de separação; identidade reservada não altera entitlement. Tokens CSS semânticos --hana-canvas, --hana-surface, --hana-elevated, --hana-accent, --hana-accent-foreground etc.; data-universe no escopo do tema. Tailwind/shadcn consomem tokens, sem hardcode por página. Validar contraste sobre imagens com scrim. Tema administrativo pode manter base neutra. Tema claro não é obrigação inicial.

## 4. Tipografia e geometria
Inter proposta como fonte principal, fallback system-ui, auto-hospedagem/otimização quando viável. Display 36–48, page title 28–32, section 20–24, card 14–16, body 14–16, caption 12–13 px (usar rem/escala responsiva, line-height 1.2 títulos e 1.4–1.6 corpo como proposta). Hierarquia por peso e tamanho, títulos truncados com alternativa acessível para texto integral. Espaçamento 4,8,12,16,24,32,48,64 px; margens mobile 16 px ajustáveis. Raio 4 badge/compacto, 8 botão, 8–12 thumbnail, 12 painel, 16 modal, circular avatar, 0 player fullscreen. Preferir linhas e espaço a cartões aninhados. Alvo de toque 48x48 CSS px; compactação administrativa não elimina acessibilidade.

## 5. Primitivos e estados
Button primário/secundário/ghost/destrutivo/icon; input/select/checkbox/radio/switch; badge/chip; dialog/sheet/popover/tooltip; tabs; progress/slider; skeleton, empty/error/loading; toast/feedback; table/form. Estados default, hover, focus-visible, pressed, selected, disabled, pending, error, success conforme aplicável. Ação destrutiva exige confirmação proporcional. Estados não produzem layout shift evitável. Labels acessíveis, teclado, focus trap e retorno de foco, aria-live para feedback relevante. Spinner não substitui explicação de falha.

## 6. Mídia
Poster 2:3, episódio 16:9, vertical 9:16, artista 1:1, hero 16:9 ou recorte panorâmico. Proporções dos containers, não exigir distorção de originais. object-fit cover/contain conforme finalidade, focal point e fallback, aspect-ratio reservado, imagens responsivas e lazy loading fora do primeiro viewport. HSP usa imagem única com excedente de renderização; parâmetros em INTERACTION_SPEC. Não carregar vídeo automaticamente em cada card.

## 7. Movimento
Feedback 100–150ms; hover 120–200; expansão curta 180–250; PCE 250–400; espacial 250–350; easing proposta cubic-bezier(.2,.8,.2,1). Animações reversíveis/interrompíveis, transform/opacity preferenciais, sem bloquear ação. prefers-reduced-motion elimina paralaxe, deslocamentos e reprodução automática não essencial. Ver INTERACTION_SPEC.

## 8. Responsividade e acessibilidade
Mobile first: 320–639, 640–1023, 1024–1439, >=1440 CSS px como referência; conteúdo adapta densidade e breakpoints conforme necessidade. TV detectada por capacidades/modo, não resolução. Safe areas, teclado virtual, orientação, viewport dinâmico, controles convencionais paralelos a gestos. WCAG 2.2 AA alvo, não certificação: contraste texto normal >=4.5:1, grande >=3:1; componentes essenciais/foco >=3:1 conforme aplicável. Teclado, leitores de tela, zoom/reflow, legendas, foco visível e movimento reduzido. Testar contraste sobre arte real. TV/controle remoto condicional à homologação.

## 9. Orçamento visual
Propostas: 60 FPS em dispositivo de referência; INP p75 <=200ms aspirar 100; LCP p75 <=2.5s aspirar 1.5; CLS <=0.1. Sem requisições por frame de gesto; prévia pode buscar mídia uma vez, não por movimento. Carregar recursos por necessidade, virtualizar listas grandes após medição, rAF para trabalho visual relevante e cleanup. Metas não são benchmarks.

## 10. Engenharia e governança
packages/ui/tokens, primitives, composites/cards, blocks, templates, icons; blocos dependentes de domínio em apps/web/features, exportados e documentados no registro comum. Uma fonte por componente e variantes tipadas; story/preview com fixtures sem backend; exemplos de estados e tamanhos. Storybook ou alternativa local a selecionar. Testes de interação, acessibilidade, visual e responsividade proporcionais ao risco. Alterações de API de componente exigem revisão de consumidores, migração e atualização do registro. UI sem segredo, autorização no servidor. Estrutura e parâmetros revisáveis; não implementar POST-MVP apenas por constar na biblioteca.

Toda implementação ou alteração visual de página passa pela [revisão UX/UI por página](UI_UX_REVIEW.md) após a montagem e antes do merge, com evidência visual nos tamanhos relevantes e testes automatizados de composição e interação.
