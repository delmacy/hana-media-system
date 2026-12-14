# HANA Interactive Prototype Registry

**ID:** PROTO-001 | **Revisão:** 2026-12-14 | **Status:** referência visual e interativa em revisão

## Fonte e precedência

- Branch de referência: [`design/hana-interactive-prototypes`](https://github.com/delmacy/hana-media-system/tree/design/hana-interactive-prototypes), commit `fa7417e`.
- Arquivos: `prototypes/hana/index.html` (laboratório autônomo de 34 rotas), `prototypes/hana/README.md` (diretrizes e limites), `prototypes/hana/smoke.mjs` (smoke isolado), `.github/workflows/prototype-check.yml` (validação dessa branch).
- Navegação local documentada pelo protótipo: abra `prototypes/hana/index.html` e escolha PG; `#PG-004` abre o player. Viewports de referência: 390 px mobile, 800 px tablet e desktop responsivo.
- O commit foi inspecionado por `git show`; a branch de referência não foi incorporada. Evidência do smoke registrado pelo branch: `HANA prototype smoke: 34 routes, player overlay, PCE, search, responsive and offline checks passed.`
- Os protótipos substituem Figma como referência visual/estados/interação durante esta etapa. O repositório continua sendo autoridade para escopo, comportamento, arquitetura, dados e segurança. Placeholder, dimensões, texto e dados fictícios não viram requisitos.
- `FIGMA_REGISTRY.md` é mantido apenas como registro histórico de metadata e IDs estruturais. Não requer nova consulta ao Figma para implementar páginas.

## Status da aplicação

`Dev preview` significa rota experimental em `/dev/*`, protegida por ambiente e sem equivalência a uma página de produto pronta. `Não iniciada` significa que não há página da aplicação para esse PG. Estimativas de status foram conferidas nas rotas `apps/web/app/dev/**/page.tsx`, composição e documentos canônicos no commit-base `64b6b53`.

| PG | Protótipo / classe canônica | Componentes prescritos (`COMPONENT_REGISTRY.md`) | Aplicação e diferenças observadas | Evidência automatizada |
|---|---|---|---|---|
| PG-001 | Home · MVP | TPL-001; BLK-001–005; CARD-001/003; OVL-002 | Dev preview parcial; layout e jornada existem, comparar PCE e navegação antes de homologar. | `catalog.test.ts`, `consumer-flows.spec.ts` |
| PG-002 | Catálogo · MVP | TPL-001; BLK-001/002/005/007/008; CARD-001 | Dev preview parcial; filtros, layouts e estado de PCE devem preservar contratos canônicos. | `catalog.test.ts`, `catalog-experience.test.ts` |
| PG-003 | Work Hub · MVP | TPL-003; BLK-009–013/017/018; CARD-001/002/004 | Dev preview parcial; Hub de fixture, sem assumir metadados fictícios como requisito. | `catalog.test.ts`, `consumer-flows.spec.ts` |
| PG-004 | Universal Player · MVP | TPL-003; BLK-014/015; ENG-004; OVL-003/004; CARD-002 | Dev preview; controles atuais parcialmente fora da área de vídeo e settings/playlist unidos. Esta entrega move controles/settings para overlay e separa playlist. Integração real, autorização e progresso persistido ficam fora desta fatia. | `playback.test.ts`, `consumer-flows.spec.ts` |
| PG-005 | Busca · MVP | TPL-001; BLK-019/007/008; CARD-001 | Dev preview parcial, busca local com navegação de retorno. | `catalog.test.ts`, `consumer-flows.spec.ts` |
| PG-006 | Meu HANA · MVP | TPL-001; BLK-020/004; CARD-001/003 | Dev preview parcial com estado de sessão de teste; não representa persistência de conta. | `catalog.test.ts`, `consumer-flows.spec.ts` |
| PG-007 | Login · MVP | TPL-004; BLK-021; INP-007 | Sem página da aplicação; implementar segundo especificação de identidade e canal homologado. | Sem teste de página |
| PG-008 | Vincular dispositivo · MVP condicional | TPL-004; BLK-022 | Sem página; condicionada à homologação do canal. | Sem teste de página |
| PG-009 | Conta · MVP | TPL-001; BLK-023 | Sem página da aplicação. | Sem teste de página |
| PG-010 | Assinatura · MVP | TPL-001/004; BLK-025/026/027; CARD-005/009 | Sem página da aplicação; preço e entitlement somente de backend. | Sem teste de página |
| PG-011 | Dispositivos · MVP | TPL-001; BLK-024 | Sem página da aplicação. | Sem teste de página |
| PG-012 | Discovery · extensão mínima MVP pendente | TPL-001/003; BLK-016; CARD-007; OVL-005 | Sem página da aplicação; avançado POST-MVP. | Sem teste de página |
| PG-013 | Radar · POST-MVP | Radar editorial; CARD-011 quando aplicável | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-014 | Perfil de artista · POST-MVP | CARD-004 apenas em composição básica do Hub; perfil aprofundado futuro | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-015 | Central OST · POST-MVP | Links oficiais possíveis no Hub; central dedicada futura | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-016 | Leitor · FUTURE | Sem componente MVP aprovado | Não iniciada; FUTURE no mapa. | N/A — escopo futuro |
| PG-017 | Cultura · FUTURE | Sem componente MVP aprovado para a rota | Não iniciada; FUTURE no mapa. | N/A — escopo futuro |
| PG-018 | Coleções · POST-MVP/FUTURE por tipo | Composição futura; tipos variam | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-019 | Retorno checkout · MVP condicional ao fornecedor | TPL-001/004; BLK-027 | Sem página da aplicação; retorno nunca confirma pagamento sem backend. | Sem teste de página |
| PG-101 | Central operacional · MVP | TPL-002; BLK-101–106 | Sem página operacional; existe template administrativo compartilhado. | Sem teste de página |
| PG-102 | Universos · MVP | TPL-002; BLK-101–105/107; CARD-006 | Sem página operacional; não antecipar gestão multiuniverso no consumidor. | Sem teste de página |
| PG-103 | Obras · MVP | TPL-002; BLK-101–105/108/103 | Sem página operacional. | Sem teste de página |
| PG-104 | Ficha editorial e direitos · MVP | TPL-002; BLK-101–105/109/110 | Sem página operacional. | Sem teste de página |
| PG-105 | Temporadas e episódios · MVP | TPL-002; BLK-101–105/111 | Sem página operacional. | Sem teste de página |
| PG-106 | Ingestão · MVP | TPL-002; BLK-101–105/112/113; CARD-008 | Sem página operacional. | Sem teste de página |
| PG-107 | Curadoria e publicação · MVP | TPL-002; BLK-101–105/114/115 | Sem página operacional. | Sem teste de página |
| PG-108 | HANA Commercial Manager · MVP | TPL-002; BLK-101–105/116; CARD-005 | Sem página operacional. | Sem teste de página |
| PG-109 | Assinaturas · MVP | TPL-002; BLK-101–105/117; CARD-009 | Sem página operacional. | Sem teste de página |
| PG-110 | Financeiro e conciliação · MVP | TPL-002; BLK-101–105/118/119; CARD-010 | Sem página operacional. | Sem teste de página |
| PG-111 | Usuários e suporte · MVP | TPL-002; BLK-101–105/120/024 | Sem página operacional. | Sem teste de página |
| PG-112 | Operação e auditoria · MVP | TPL-002; BLK-101–105/121/122 | Sem página operacional. | Sem teste de página |
| PG-113 | Dashboard BI · POST-MVP | TPL-002; composição analítica futura | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-114 | Demanda · POST-MVP | TPL-002; Search & Demand Intelligence futura | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-115 | Aquisição · POST-MVP | TPL-002; decisão continua humana e fora do MVP | Não iniciada; fora do MVP. | N/A — escopo futuro |

## Divergências e regras de integração

1. O protótipo tem simulações de ações administrativas e de autenticação/pagamento; nenhuma ação simulada comprova comportamento do sistema.
2. Ícones devem usar Lucide React ou a biblioteca padrão adotada pela aplicação, com nome acessível; evitar emoji como ícones funcionais. Navegação conserva rótulo e ícone; botões utilitários têm nome e tooltip.
3. Em PG-004 os controles e o overlay de configurações pertencem à superfície de vídeo. BLK-015 permanece uma região independente: abaixo no portrait/mobile e lateral no desktop contextual. Lock deixa disponível uma ação explícita de desbloqueio. Modo puro oculta os controles.
4. Não tornar ativos recursos de mídia não disponíveis na fixture. Mock de qualidade, audio tracks, playlist multi-episódio, direitos e CDN não equivale a suporte real.
5. Dock ENG-003 pode aparecer com estados no protótipo, mas a seleção multiuniverso é POST-MVP; a aplicação MVP tem um universo e oculta seleção sem utilidade. Admin sidebar recolhível é diretriz visual a implementar no pacote de navegação administrativa, não parte deste pacote PG-004.
6. PCE mantém a expansão reversível canônica; estado de palco promocional continua experimental onde indicado. HSP continua sujeito à especificação de UX-001. Não copiar HTML monolítico ou inventar endpoints.

### Composição implementada para PG-004

`UniversalPlayer` coordena mídia, reducer e estado da sessão de interface. A apresentação foi separada em `PlayerControlsOverlay` (controles do vídeo), `PlayerSettingsOverlay` (configurações sobre o vídeo), `EpisodePlaylist` (painel contextual independente) e `PlayerIconButton` (botão de ícone acessível). São partes internas dos contratos existentes BLK-014/015; não criam novos IDs públicos no registry.

## Pacotes de trabalho e gates

| Pacote | Dependências | Entrega / aceite | Testes e gate |
|---|---|---|---|
| WP-PROT-01 · Registro e arbitragem | `64b6b53`, branch protótipo `fa7417e` | Este inventário cobre os 34 IDs; Figma identificado como histórico; escopo futuro explicitamente bloqueado. | Revisão cruzada com NAV-001, SCR-001, COMPONENT_REGISTRY e SCOPE_COMPARISON. Gate documental. |
| WP-PG004-01 · Controles overlay | WP-PROT-01; ENG-004 e fixture atuais | Topo, centro, base e settings dentro do vídeo; modo puro/controles/contextual; lock/unlock acessível; suporte não existente permanece indisponível; Lucide, 44px touch targets. | Unit `playback.test.ts`; E2E overlay, play/pause, seek, lock, settings, playlist e console; viewport 390/800/desktop. Gate de componente/jornada. |
| WP-SHELL-01 · Navegação responsiva e Admin sidebar | WP-PROT-01; contratos TPL-001/002 e BLK-001/002/102 | Mobile bottom nav e desktop top nav onde aprovado; sidebar recolhível; estado e foco acessíveis; sem seletor multiuniverso no MVP. | Testes de componentes e navegação por viewport/teclado. Gate de shell. |
| WP-PG001/002-01 · Auditoria PCE/HSP e carrosséis | WP-SHELL-01; ENG-001/002 e requisitos canônicos | Comparar experiência existente e fechar apenas gaps aceitos; prateleiras/layouts/filtros preservados; registrar diffs de wireframe. | Testes de reducer/componentes; E2E de retorno, foco, layout e estado. Gate de catálogo. |
| WP-FO-MVP-01 · Próximas rotas consumidoras aprovadas | Contratos existentes; dependências por NAV-001 | Entregar rotas MVP por jornadas de identidade, conta, assinatura e discovery mínimo, sem placeholders futuros. | Testes unitários, contrato, segurança e E2E por jornada, conforme QA-001. Gate por pacote. |
| WP-BO-MVP-01 · Operação administrativa MVP | Templates, APIs autorizadas, papéis e contratos BO | Entregar PG-101–112 pelo fluxo operacional especificado; ações reais exigem autorização e auditoria backend. | Testes de componente/API, permissão negativa e jornadas E2E. Gate admin. |

Cada pacote precisa de task/issue com base, requisitos, escopo e critérios; Actions da aplicação são obrigatórias desde a primeira alteração de código. PRs devem registrar comandos e resultados reais. Este registro não marca páginas como prontas por ter telas no protótipo.

