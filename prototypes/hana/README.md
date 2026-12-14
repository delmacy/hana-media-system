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
