# HANA Media System — Frontend Architecture

**ID:** ARQ-02
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** baseline de engenharia consolidada para implementação incremental; escolhas de bibliotecas e parâmetros específicos sujeitos a validação.
**Referências:** [MVP Scope](../01-product/MVP_SCOPE.md), [System Architecture](SYSTEM_ARCHITECTURE.md), [Design System](../02-design/DESIGN_SYSTEM.md), [Interaction Spec](../02-design/INTERACTION_SPEC.md), [Navigation Map](../02-design/NAVIGATION_MAP.md), [Screen Specifications](../02-design/SCREEN_SPECIFICATIONS.md), [Component Registry](../02-design/COMPONENT_REGISTRY.md), [Deployment](../04-infrastructure/DEPLOYMENT.md).

## 1. Objetivo e invariantes

Construir uma base frontend universal, mobile-first, acessível, extensível e testável sem serviços externos. Front Office e Backoffice compartilham tokens, primitivos, componentes elaborados e blocos quando a responsabilidade é a mesma; experiências e permissões distintas. Páginas são composições por código de blocos registrados, não implementações isoladas nem editor genérico de páginas. MVP: Doramas, Single Pass, os três núcleos definidos em MVP_SCOPE. Não implementar dashboards analíticos, busca federada, IA de aquisição, leitores futuros ou multiuniverso completo por antecipação.

Identificadores TKN/BTN/INP/ELM/CARD/BLK/OVL/ENG/TPL/PG são definidos no Component Registry, não renumerados nem confundidos com IDs de domínio ou instâncias React. Uma fonte de implementação por componente; variantes por contrato tipado. Qualquer alteração relevante atualiza ficha, consumidores e testes. Component Gallery é ambiente de desenvolvimento, não página pública de produção.

## 2. Stack e limites

Referência: Next.js App Router, React, TypeScript strict, Tailwind, shadcn/ui adaptado aos tokens HANA, pnpm workspaces, Docker. Usar versões compatíveis e fixadas em lockfile durante fundação, sem assumir versões ou integrações testadas. SSR/server components quando úteis para catálogo público e renderização inicial; client components somente nas fronteiras de interação, hooks, player e APIs de navegador. Não tornar toda aplicação client-side por conveniência. Não depender de recursos exclusivos de hospedagem Vercel. Hostinger + Bunny Stream conforme arquitetura geral. Backend NestJS é autoridade de negócio e autorização.

Bibliotecas propostas, não decisão irreversível: TanStack Query para cache de dados remotos quando necessário; React state/context/reducer para estados locais/compostos; Zustand somente se estado compartilhado justificar; React Hook Form e validação por schema para formulários complexos; Storybook ou galeria equivalente; Vitest/Testing Library e Playwright (selecionar versões e compatibilidade no EP-00). Preferir recursos nativos antes de novas dependências. Não instalar todas as sugestões sem uso real.

## 3. Camadas e dependências

```mermaid
flowchart TD
 P[Pages and route layouts] --> F[Feature controllers]
 P --> T[Templates and blocks]
 F --> T
 T --> C[Composite components / cards]
 C --> B[Primitives and tokens]
 F --> D[Data ports and query cache]
 F --> E[Interaction engines]
 E --> A[Platform capability adapters]
 D --> M[Mock adapter]
 D --> H[HTTP adapter]
 H --> API[HANA Core API]
 T --> E
```

- Rotas/páginas: composição, boundaries, coordenar entrada/saída de rota e dados.
- Features/controllers: casos de uso de interface, consultas, mutações, eventos, estado e view models; não replicar invariantes do backend.
- Biblioteca: primitives, composites/cards, blocks, overlays, templates; componentes visuais recebem props/callbacks, não importam páginas, banco ou SDK de fornecedor.
- Engines: lógica de interação local testável; PCE, HSP, dock, playback, feed, theme, navigation context. Sem dependência de página específica; controllers conectam eventos e estado.
- Data access: portas internas de frontend, DTOs públicos, mappers, adapter mock/HTTP; não acessar banco direto.
- Platforms: detectar capacidade e fornecer adaptadores; sem ramificações por canal espalhadas em componentes.
- Dependências entre blocos de mesmo nível permitidas quando composição unidirecional e sem ciclos (ex.: RelatedWorks usa ContentShelf). Não criar abstração sem consumidor ou necessidade comprovada.

## 4. Organização proposta

```text
apps/web/
  src/
    app/
      (public)/
      (consumer)/
      (auth)/
      (player)/
      admin/
      layout.tsx
    features/
      catalog/
      work-hub/
      playback/
      library/
      identity/
      subscription/
      administration/
    engines/
      pce/
      parallax/
      universe-dock/
      playback/
      theme/
      navigation/
      discovery/
    platforms/
      web/
      telegram/
      whatsapp/
      smart-tv/
    data/
      ports/
      adapters/
        mock/
        http/
      mappers/
      query/
    state/
    lib/
packages/ui/
  tokens/
  primitives/
  composites/
    cards/
    elements/
  blocks/
  overlays/
  templates/
  icons/
packages/contracts/
  catalog/
  identity/
  playback/
  commercial/
  operations/
packages/testing/
  fixtures/
  builders/
  scenarios/
tests/
  integration/
  contract/
  e2e/
```

Estrutura é proposta, não confirmação de arquivos implementados. Cada feature pode conter components, blocks, controllers, hooks, data e tests próprios quando útil. Não duplicar arquivos por obrigação estrutural. Bibliotecas de domínio interno, banco, credenciais e adapters de servidor não entram no bundle do navegador. Exports explícitos; separar módulos server-only de client-safe. Rotas de grupo Next.js não alteram URL. Página não precisa ser um arquivo vazio: composição, metadata, boundaries e coordenação de carregamento são responsabilidades legítimas.

## 5. Contrato e ciclo de vida dos componentes

Antes de desenvolver, consultar ID e ficha no COMPONENT_REGISTRY; completar propriedades, variantes, estados e critérios do componente em ficha própria quando necessário. Cada componente possui API pública tipada, callbacks sem efeitos implícitos, dependências registradas, exemplos, estados e teste. Não usar qualquer tipo indiscriminadamente, não expor campos internos do banco. Preferir union discriminada para variantes incompatíveis. Controlado quando estado pertence ao pai; estado local quando exclusivamente visual. Cada fonte de estado tem dono único.

Exemplo conceitual (nomes e contratos finais serão detalhados):
```typescript
type WorkCardView = {
  workId: string;
  title: string;
  artwork?: { url: string; alt: string };
  availability: "available" | "partial" | "unavailable";
  rating?: { value: number; scale: number; source: string };
};
type CardOrigin = { shelfId: string; instanceId: string };
type WorkCardProps = {
  work: WorkCardView;
  variant: "poster" | "carousel" | "grid" | "list" | "compact";
  selected?: boolean;
  onSelect: (workId: string, origin: CardOrigin) => void;
  onSave?: (workId: string) => void;
  origin: CardOrigin;
};
```
CARD-001 renderiza, não consulta diretamente API, não decide entitlement, não altera prateleira global. Rating ausente não vira zero; dados fictícios nunca apresentados como reais em produção. A origem identifica a ocorrência da obra (mesmo workId pode estar em várias shelves). Handler de salvar não aciona seleção. Loading/fallback/error acessíveis. Blocos podem compor componentes especializados, coordenados pelo controller; biblioteca visual permanece independente de detalhes de backend.

Exemplo BLK-004 ContentShelf: recebe shelfId, título, variante e itens tipados, estados, cursor, ações e callback de âncora; reutilizado com dados diferentes para romance, novidades, retomada. Não criar um componente para cada gênero. Dados vêm de configuração editorial/consulta, não de strings fixas por página. Templates definem regiões/slots, safe areas, densidade e shell. Não montar um CMS/page builder arbitrário no MVP.

## 6. Composição de páginas

PG-001 Home usa TPL-001 ConsumerShell, BLK-001 AppHeader, BLK-003 DynamicStage, BLK-005 CountryFilterBar, múltiplas instâncias BLK-004, BLK-002 BottomNavigation; OVL-002 PCEExpansion e ENG-001/002 coordenados. BLK-006 conforme escopo do universo único. Exemplo de composição conceitual:
```tsx
<ConsumerShell>
  <AppHeader />
  <DynamicStage model={stage} onAction={handleStageAction} />
  <CountryFilterBar value={country} onChange={setCountry} />
  {shelves.map(shelf => (
    <ContentShelf key={shelf.id} model={shelf}
      onItemSelect={handleWorkSelect} />
  ))}
  <BottomNavigation />
</ConsumerShell>
```
Não exige essa assinatura literal. A localização dos slots do shell poderá variar; a página fornece view models e conecta eventos. PG-003 Work Hub, PG-004 Player, PG-005 Busca e páginas administrativas seguem a composição registrada em SCREEN_SPECIFICATIONS; não redefinir IDs ou adicionar funcionalidades não aprovadas.

Rotas: fonte NAVIGATION_MAP. Deep links, refresh, back/forward e destino pós-login seguros. Catálogo público pode ser indexável quando autorizado; conta, administração, dados privados e playback não devem ser indexados nem cacheados publicamente. Usar metadata adequada e estados not-found/error/loading sem revelar dados protegidos.

## 7. Propriedade de estado

| Categoria | Dono | Exemplos |
|---|---|---|
| Dados remotos | Backend + cache de consulta | catálogo, ficha, oferta, assinatura, progresso |
| Estado navegável | URL/rota | universo, país, layout, obra, episódio, filtros pertinentes |
| Estado espacial | Navigation Context Manager (ENG-007) | âncora de shelf, scroll, foco, feed, retorno |
| Estado de interação | Engine/controller local | expansão PCE, gestos, controles, dock |
| Estado de formulário | Form controller | validação, valores e feedback |
| Sessão/identidade | Backend + representação mínima no frontend | status autenticado, capacidades e usuário |
| Preferências | Backend ou armazenamento local não sensível conforme finalidade | layout, reduced motion, volume local quando suportado |

Evitar store global monolítico; não duplicar dados remotos em stores sem motivo. URL contém apenas dados seguros; não colocar tokens, telefone ou dados pessoais em parâmetros compartilháveis. Persistência local de preferências não sensíveis com versão e fallback. Limpar cache de dados pessoais quando logout/troca de identidade; não armazenar credenciais ou URL assinada em storage persistente. Acesso ao player é revalidado pelo backend; cache não concede direitos.

Query keys incluem parâmetros, escopo e identidade quando necessário. Cancelar consultas obsoletas, lidar com concorrência, deduplicação e invalidação após mutação. Paginação por contrato; preservar itens/âncoras. Stale times definidos por tipo de dado; assinatura/entitlement não usam cache longo como prova. Ações otimistas limitadas a operações reversíveis (ex. salvar obra), rollback em falha; não simular pagamento confirmado ou publicação efetiva. Progresso pode manter estado transitório local e sincronizar com servidor; política de conflitos no DATA_ARCHITECTURE.

## 8. Data Access e mocks

Separar view models de DTOs de transporte e entidades internas. Contratos compartilhados client-safe e validados na fronteira; backend continua responsável por validar toda entrada. REST/OpenAPI referência, cliente centralizado para status, erro tipado, timeout/cancelamento, correlação e tratamento de sessão. Mesma origem /api/v1 inicialmente, conforme DEPLOYMENT. Não fazer chamada ao Bunny API com segredo no browser.

Portas exemplares: CatalogReader, LibraryClient, IdentityClient, SubscriptionClient, PlaybackClient, AdministrationClient. Não criar um repositório CRUD genérico para todas as operações. Mock adapter usa fixtures determinísticas com cenários positivos/negativos; HTTP adapter usa API real, com mesma interface. Exemplos: busca sem resultado, mídia indisponível, login expirado, pagamento pendente, falha de upload, assinatura sem entitlement. Não colocar mock em cada card ou copiar regra de negócio no mock. Três etapas: UI com fixtures -> backend real com integrações simuladas -> backend com provedores reais homologados. Contratos e testes de compatibilidade reduzem divergência, mas mock não comprova comportamento de fornecedor.

Mocks somente DEV/CI/staging isolado, não em produção. Configuração validada, fixtures grandes fora de Git, não importar dados sintéticos nas páginas produtivas; separar entrypoints quando necessário. UI não deve escolher provedor externo financeiro/mídia por lógica espalhada. NEXT_PUBLIC_* pode ser fixada no build; preferir configuração de runtime não secreta e URLs relativas para promover mesmos digests entre ambientes.

## 9. Interaction engines

ENG-001 PCE: controlador com estados closed/expanded/preview/transition (nomes indicativos), origem de ocorrência, palco e contexto de retorno. Proposta promoção ao palco e restauração de prateleira, alternativa localizada experimental; decisão final e critérios em INTERACTION_SPEC. Uma expansão ativa, preview autorizado opcional/mudo após ~5s sujeito à visibilidade/capacidade, timer cancelado em troca/saída; ação externa recolhe e executa uma vez. Não duplicar card/obra persistente.
ENG-002 HSP: imagem única ampliada, crop, deslocamentos normalizados nos dois eixos, texto fixo. Medição em lote, transform/rAF, apenas elementos visíveis, cleanup, reduced motion. Não consultar API por frame.
ENG-003 PUD: fechado/compacto ~63px/expandido ~82%, batentes separados e prioridade da shelf; controles convencionais. Multiuniverso completo POST-MVP.
ENG-004 Playback: controller de mídia com interfaces de engine e plataformas; sincroniza estado real de HTMLMediaElement, separa autorização de reprodução. Gestos e modos definidos em INTERACTION_SPEC.
ENG-005 Feed: sequência estável e posição por sessão, pausa fora do viewport; extensão mínima pendente, avançado POST-MVP.
ENG-006 Theme: tokens semânticos e data-universe, tema base/ambientação/player; não inserir cor por componente.
ENG-007 Navigation Context: salvar e restaurar contexto por route/universe/shelf, posição e foco, fallback por âncora; não guardar tokens nem dados privados persistentes.

Arbitragem de gestos: player/overlay > controles interativos > scroll de shelf > shell, conforme especificação. Pointer/touch/keyboard não podem disparar ações duplicadas. Testar cancelamento, resize, retorno e redução de movimento. Não depender de bibliotecas de animação pesadas sem medir benefício.

## 10. Player, mídia e plataformas

Uma base para web/PWA, Telegram Mini App e WhatsApp via link; TV condicionada à homologação. Interface capability adapter (ex.: fullscreen, orientation, PiP, pointer, remote, volume, safeArea, back) baseada em detecção real de suporte, não apenas user agent. Inicializar SDK Telegram somente quando necessário; dados initData são enviados ao backend para validação, nunca confiar em identidade client-side. WhatsApp links não pressupõem controle do WebView. Detectar e informar recursos indisponíveis, preservar fallback funcional.

Playback engine: HTMLMediaElement/HLS nativo quando suportado, hls.js ou alternativa compatível para MSE/MMS quando necessário; MP4 local como fixture/alternativa autorizada. Evitar duplo engine simultâneo. Autorizar episódio no backend, URL temporária para playlist e segmentos, renovar sob autorização válida, desmontar player e liberar listeners/recursos ao sair. Browser acessa Bunny diretamente; não proxy de vídeo pelo Next.js. Tratar expiração, buffering, erro de rede/codec, pausa, fim, troca de episódio e retry limitado. Não iniciar múltiplos streams ocultos. Controles, gestos, layouts e progressão conforme FO-06 e INTERACTION_SPEC. DRM/licenças, bitrate, qualidade e dispositivos pendentes. Não prometer proteção absoluta contra cópia. TV não implementada como requisito indiscriminado.

## 11. Front Office e Backoffice

Front Office: descoberta, conteúdo e continuidade; priorizar carregamento de catálogo, componentes imersivos e navegação familiar. Backoffice: gestão operacional com DataTable, FormPanel, WorkEditor, BatchUpload, IngestionQueue, OfferManager, SubscriptionTable, TransactionLedger e demais blocos registrados. Compartilhar primitives, feedback, status e cards apropriados. Não compartilhar estado global entre layouts por conveniência. Formulários preservam dados após falha recuperável e evitam submit duplicado, alertam sobre perda de alterações quando necessário. Upload direto autorizado a Bunny TUS ou adaptador local, progresso por arquivo e cancelamento/retomada conforme suporte; não colocar arquivos pesados no React global store. Operações críticas confirmadas pelo backend, com audit trail; interface de permissão é auxílio, não barreira de segurança. Dashboards analíticos POST-MVP.

## 12. Segurança e privacidade

Segredos exclusivamente server-side, DTOs públicos mínimos, autorização em cada operação. Cookies HttpOnly/Secure/SameSite apropriado conforme fluxo; CSRF, XSS, CSP e sanitização de conteúdo editorial conforme SECURITY. Não usar HTML externo não sanitizado. Retorno de login/checkout com destino interno validado, evitar open redirect. Não expor códigos OTP, tokens, dados de cartão ou credenciais em logs, analytics, URLs persistidas ou erros. Retorno de checkout não significa confirmação de pagamento. Proteger dados privados de cache compartilhado, inclusive SSR. Templates e permissões não substituem verificação do backend. Telemetria mínima conforme MVP_SCOPE e retenção/privacidade; nunca enviar cada tecla/frame.

## 13. Component Gallery e engenharia de qualidade

Galeria Storybook ou equivalente deve importar as mesmas implementações usadas nas páginas. Identificação por ID, categoria, variante, props, viewport, tema, estado e exemplos. Fixtures para normal/loading/empty/error/disabled/focus e estados específicos. Visualizar cards, blocos, templates e composições representativas; não apenas primitivos. Componentes que dependem de providers recebem contexto de teste. Gallery isolada, sem segredos ou chamadas a provedores reais; não exposta em produção. Escolha definitiva da ferramenta pendente. Não construir editor genérico de componentes para clientes.

Ciclo: especificar -> implementar -> story/fixtures -> testes isolados -> revisão visual/funcional -> composição -> testes integrados -> PR/CI -> staging. Cada PR referencia IDs, requisitos, consumidores e evidências; atualizar registry e ficha quando contrato muda. Status specified/planned/implemented/tested/deprecated separado de escopo. Não marcar testado sem evidência. Mudança incompatível exige migração de consumidores.

## 14. Estratégia de testes

| Nível | Evidência |
|---|---|
| Unitário | funções, reducers, normalização HSP, arbitragem, restauração e mappers |
| Componente | renderização, variantes, callbacks, estados, teclado, foco, semântica |
| Contrato | mocks e cliente HTTP obedecem DTOs e estados de erro |
| Bloco | ContentShelf, Stage/PCE, Player, BatchUpload e composição interna |
| Página | rotas, composição, loading/error, contexto, sessão e navegação |
| E2E | descobrir -> login -> pagamento simulado -> entitlement -> playback -> retomar; ficha -> lote -> publicar |
| Visual | snapshots controlados por tema, viewport e estado; baseline revisada |
| Homologação | dispositivos reais, Bunny, canais e pagamento sandbox/real controlado |

Testes de CI independem de credenciais de terceiros. Playwright/Testing Library/Vitest propostos, escolha e compatibilidade a validar. Acessibilidade automatizada não substitui teste manual de teclado/leitor de tela. Browser em CI não comprova Mini App/TV real. Ver DEPLOYMENT e futura TESTING_STRATEGY.

## 15. Performance e operação

Metas propostas: INP p75 <=200ms (aspirar 100), LCP p75 <=2.5s (aspirar 1.5), CLS <=0.1, 60fps em dispositivo de referência; medir condições e amostra. Orçamentos preliminares discutidos: código inicial Home <=650KB transferidos (definir compressão/escopo e medir), total inicial <=2MB incluindo mídia estática inicial, RAM <=200MB navegação / <=350MB vídeo como hipóteses a validar por dispositivo e ferramentas; não SLA ou bloqueio automático antes de benchmark. Refinar em PERFORMANCE_BUDGET.

Code split por rota/feature, lazy load player/engines conforme necessidade, imagens responsivas e dimensões reservadas, prefetch moderado, evitar cache duplicado. Evitar grandes bundles por importações globais. HSP/PCE sem requisição por frame. Pausar preview/feed fora de foco. Medir memória, CPU, long tasks e listeners após navegação repetida. Logs e métricas mínimos, sem dashboard de analytics no MVP. Falhas distinguem indisponibilidade, acesso, rede e erro; feedback e retry controlado.

## 16. Sequência e critérios de prontidão

EP-00: monorepo, tokens iniciais, contratos client-safe, ambiente local, CI, fixtures e galeria mínima. EP-01: primitivos, cards prioritários, shell, header, navegação, shelves e stage. EP-02: Home/Catálogo, PCE/HSP, Work Hub, Player local, busca e biblioteca. EP-03: componentes Backoffice Acervo e API real com Media Storage local. EP-04: login, assinatura, comercial/financeiro e autorização, mocks externos. EP-05: homologar integrações reais. EP-06/07: staging, recuperação e produção. IDs EP são planejamento de referência; cronograma definitivo em IMPLEMENTATION_PLAN.

Critério de pronto por componente: ID e ficha completos, fonte única, variantes e estados requeridos, acessibilidade, testes, preview, consumidores identificados. Critério de pronto por página: composição de blocos registrados, integração com contratos, navegação e estados, teste de jornada e revisão. Não esperar todos os 49 blocos ou 12 cards da visão futura para iniciar Home; construir por fatias verticais. Componentes futuros não bloqueiam MVP.

## 17. Pendências e decisões

Aprovado: arquitetura de composição por componentes e blocos com IDs próprios, biblioteca elaborada, arquitetura universal, mocks iniciais, Hostinger + Bunny, desenvolvimento por PR/CI/staging/production. Propostos: estrutura de pastas, bibliotecas auxiliares, query cache, galeria, tipos e metas quantitativas; validar no EP-00. PCE promoção versus localização, feed mínimo, plataforma TV, métodos de recuperação e limites de dispositivos, política de cache, versões exatas, orçamento de desempenho final pendentes. Não há código, testes, galeria ou deploy implementados por este documento. Não antecipar escopo. Alterações futuras registradas no repositório e relacionadas aos IDs.
