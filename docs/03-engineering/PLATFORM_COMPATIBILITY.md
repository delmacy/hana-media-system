# HANA Media System — Platform Compatibility

**ID:** ARQ-10
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** baseline de engenharia multiplataforma; matriz de capacidades esperadas, não certificação ou resultados de homologação.
**Referências:** [MVP Scope](../01-product/MVP_SCOPE.md), [System Architecture](SYSTEM_ARCHITECTURE.md), [Frontend Architecture](FRONTEND_ARCHITECTURE.md), [Media Architecture](MEDIA_ARCHITECTURE.md), [Identity and Access](IDENTITY_AND_ACCESS.md), [Channel Gateway](CHANNEL_GATEWAY.md), [Payment Architecture](PAYMENT_ARCHITECTURE.md), [Design System](../02-design/DESIGN_SYSTEM.md), [Interaction Spec](../02-design/INTERACTION_SPEC.md), [Navigation Map](../02-design/NAVIGATION_MAP.md), [Component Registry](../02-design/COMPONENT_REGISTRY.md), [Deployment](../04-infrastructure/DEPLOYMENT.md).

## 1. Objetivo e invariantes

Uma base Next.js/React/TypeScript para Front Office e Backoffice, com componentes, blocos, templates, engines e contratos compartilhados. Não construir cinco frontends independentes nem prometer identidade visual/funcional absoluta em ambientes diferentes. Web mobile/desktop prioritários; PWA, Telegram Mini App e WhatsApp links conforme homologação. Smart TV por capacidade e dispositivo real, não condição indiscriminada do MVP. Apps nativos posteriores. Backend é autoridade única de identidade, autorização, assinatura, catálogo, direitos e progresso. Bunny entrega mídia diretamente ao cliente autorizado. Não copiar lógica de negócio entre plataformas nem enfraquecer segurança para compatibilidade. Conteúdo próprio/licenciado e direitos por canal/território/período.

Separar ambiente de execução (browser, standalone PWA, Telegram WebView, navegador aberto por WhatsApp, TV), viewport/layout e modalidade de entrada (touch, pointer, keyboard, remote). São dimensões independentes. Detectar capacidades, não apenas user agent, resolução ou presença de objeto global. Fallback explícito, sem botão inoperante. Não confundir canal de aquisição com plataforma de execução, dispositivo ou identidade.

## 2. Escopo e prioridade

| ID proposto | Plataforma | Escopo |
|---|---|---|
| PLT-001 | Web mobile | MVP prioritário |
| PLT-002 | Web desktop/tablet | MVP prioritário |
| PLT-003 | PWA instalável | MVP conforme homologação, sem obrigação de offline audiovisual |
| PLT-004 | Telegram Mini App | MVP conforme integração/capacidade homologadas |
| PLT-005 | WhatsApp via link | MVP conforme gateway oficial homologado; browser/WebView não controlado |
| PLT-006 | Smart TV web | condicional à homologação, não bloqueador universal |
| PLT-007 | Media Station X ou outro shell TV | candidato experimental, dependente de compatibilidade e políticas |
| PLT-008 | Apps nativos/mobile/TV | FUTURE, decisão por demanda |

IDs PLT são propostos, não substituem INF/FO/PG/CS. Backoffice web desktop prioritário, mobile responsivo para operações leves; upload em lote e tarefas complexas podem exigir desktop. Não disponibilizar administração em TV ou menus públicos de mensageiros. Acesso administrativo seguro independente de esconder interface. Não publicar apps em lojas nesta etapa.

## 3. Arquitetura de adaptação

```mermaid
flowchart TD
 CORE[Pages / Features / Components] --> CONT[Controllers and interaction engines]
 CONT --> PORT[Platform capabilities and ports]
 PORT --> WEB[Web adapter]
 PORT --> PWA[PWA adapter]
 PORT --> TG[Telegram Mini App adapter]
 PORT --> WA[External link browser context]
 PORT --> TV[TV adapter if homologated]
 CONT --> API[HANA API]
 API --> CDN[Bunny authorization]
 WEB --> MEDIA[Playback engine]
 PWA --> MEDIA
 TG --> MEDIA
 WA --> MEDIA
 TV --> MEDIA
```

Platform adapters encapsulam diferenças de SDK, lifecycle, viewport, fullscreen, orientação, compartilhamento, navegação, entrada e instalação. UI recebe capabilities e callbacks; não importar SDK Telegram em cada card nem ramificar regras financeiras por user agent. Adapter de WhatsApp representa contexto de link/browser, não SDK para controlar o app. PWA pode estender WebAdapter; TV pode reutilizar web quando compatível. Selecionar runtime após hidratação quando necessário; não acessar window/document em server component; SSR com layout seguro e sem hydration mismatch. Nenhum adapter concede direito comercial. Feature flags server-side por disponibilidade/homologação, não segurança por ocultação.

Estrutura proposta em apps/web/src/platforms/{core,web,pwa,telegram,whatsapp,smart-tv}; engines compartilhados conforme ARQ-02. Não criar adapter vazio para toda plataforma futura. Implementar por demanda; contrato central, testes de capacidade/fallback. Não duplicar página para cada canal; slots/layout variants quando responsabilidade visual realmente diferente.

## 4. Contrato de capacidades

Exemplo TypeScript indicativo, não contrato final:
```typescript
type PlatformContext = {
  runtime: "web" | "pwa" | "telegram" | "tv" | "unknown";
  entryChannel?: "web" | "whatsapp" | "telegram";
  inputModes: Array<"touch" | "pointer" | "keyboard" | "remote">;
  capabilities: {
    nativeHls: boolean;
    msePlayback: boolean;
    fullscreen: boolean;
    orientationLock: boolean;
    pictureInPicture: boolean;
    programmaticVolume: boolean;
    nativeShare: boolean;
    installPrompt: boolean;
    hostBackButton: boolean;
    hostSafeArea: boolean;
  };
};
```

Capacidade pode ser unavailable/unknown/available com motivo; boolean simplificado no exemplo. Detectar APIs, suporte de MIME/codecs, permissões, versão/feature SDK, viewport e pointer media queries; tentar operação somente em contexto permitido, tratar rejeição e atualizar estado. Presença de API não garante execução, suporte de codec ou DRM. Não usar capacidade declarada pelo cliente para autorizar sessão ou entitlement. Host environment alegado sem prova não autentica Telegram. Contexto de canal não deve confiar em referrer como identidade. Telemetria mínima de runtime/capabilities efetivas, sem fingerprint invasivo ou dados pessoais excessivos.

Portas propostas: request/exitFullscreen, requestOrientation (opcional), request/exitPiP, getSafeArea/subscribeViewport, setHostBackAction, share, requestInstall, subscribeVisibility, openExternalAllowed. Cada operação retorna resultado supported/success/denied/failed; fallback tratado no controller. Limpar listeners ao desmontar. Não expor recursos nativos inexistentes, não contornar política de host.

## 5. Matriz de funcionalidades esperadas

Legenda: B = baseline alvo; A = adaptação/fallback; H = condicionada à homologação; N = não prevista inicialmente. Nenhuma célula equivale a teste executado.

| Funcionalidade | Web mobile/desktop | PWA | Telegram Mini App | WhatsApp link | TV web |
|---|---|---|---|---|---|
| Catálogo/Work Hub | B | B | B | B no browser | H |
| Busca local/biblioteca | B | B | B | B no browser | H, teclado/remote |
| PCE/HSP | B/A | B/A | A | A | H, versão reduzida |
| Login HANA | B | B | A, initData validado | A, desafio/link | H, device code |
| Assinatura/gerenciamento | B | B | A, política do canal | A, política do canal | H, preferir celular |
| HLS/ABR | B/A | B/A | H | H | H |
| Qualidade manual | A | A | H | H | H |
| Legendas/áudio | A | A | H | H | H |
| Fullscreen | A | A | A/H | A/H | H |
| Bloqueio de orientação | A | A | A/H | A/H | N |
| PiP | A | A | H | H | N |
| Volume programático | A | A | A/H | A/H | N, controle nativo |
| Progresso/retomada | B | B | B/H | B/H | H |
| Instalação | A | já em modo standalone quando detectado | N como obrigação | N como obrigação | H, shell específico |
| Offline de mídia premium | N | N | N | N | N |
| DRM | H se licença exigir | H | H | H | H |
| Backoffice | B desktop, A mobile | A | N como ambiente alvo | N como ambiente alvo | N |

B representa requisito funcional dentro do escopo homologado, não garantia de browser arbitrário. Recursos opcionais ausentes não bloqueiam consumo básico. Se requisito de segurança/licença não suportado, negar mídia afetada e oferecer dispositivo compatível; não usar fallback desprotegido.

## 6. Web responsivo e PWA

Web HTTPS, mesma origem /api/v1, URLs canônicas e deep links conforme NAVIGATION_MAP. Mobile first, breakpoints DS-001, viewport dinâmico, env(safe-area-inset-*) quando apropriado, teclado virtual e zoom. Desktop adapta densidade, pointer/keyboard e playlist contextual. Tablets e foldables se adaptam a viewport, não classificação fixa. Touch target 48 CSS px como alvo, foco visível, teclado, leitores de tela e reduced motion. HSP/PCE adaptam-se ao viewport e orçamento; desligar movimento não essencial quando indicado.

PWA: manifest com name/short_name, start_url, scope, icons normais/maskable, theme/background, display standalone com fallback, HTTPS. Instalação depende de browser/OS; não prometer prompt universal nem detectar com certeza instalação. Usar instruções contextuais quando API indisponível, sem impedir web normal. Service worker somente se benefício de cache/instalação justificar; não pressupor necessidade universal para instalabilidade. Se adotado: versionar assets, controlar atualização, fallback offline informativo; não cachear respostas privadas, checkout, desafios, sessões, URLs assinadas, playlists/segmentos premium ou dados administrativos; network-only para API sensível. Limpar caches privados/transitórios no logout/troca de conta e evitar conteúdo antigo após revogação. Não implementar download offline ou playback premium offline no MVP. Evitar service worker global interferir em deploy/rollbacks; preservar compatibilidade entre versão ativa e API, atualização controlada. Web push POST-MVP salvo aprovação; não depender dele para notificações essenciais.

## 7. Telegram Mini App

Adapter Telegram inicializa SDK oficial somente no contexto necessário; verificar versão/capacidades. initData bruto enviado ao backend, validação oficial de assinatura/auth_date/contexto e replay conforme ARQ-07; initDataUnsafe não é prova. Troca por sessão HANA; cookie/WebView homologado, não presumir sessão compartilhada com navegador externo. Usuário sem vínculo segue cadastro/vinculação explícita. Preservar conta única, progresso e entitlement.

Integrar ready/expand, viewport/viewportStableHeight, safe area/content safe area, BackButton, eventos activated/deactivated e fullscreen quando suportados. requestFullscreen/exitFullscreen e disableVerticalSwipes somente quando disponíveis e justificadas, tratar falha e restaurar comportamento do host ao sair do player. Não impedir usuário fechar Mini App, usar gestos de sistema ou back. CSS immersive layout como fallback, sem declarar fullscreen real. Reagir a resize/teclado/rotação; não depender de 100vh fixo. Ações de compartilhamento/links externos respeitam APIs e políticas. Player não deve continuar oculto inadvertidamente ao suspender host; persistir progresso best effort e pausar conforme regra. Auto-next/autoplay sujeito a user gesture e suporte; nunca presumir áudio automático.

Venda digital dentro do bot/Mini App sujeita a regras Telegram Stars atuais; não criar fluxo de checkout externo para evasão. Validar uso de assinatura adquirida independentemente e gerenciamento conforme política vigente; se incompatível, desabilitar venda no canal ou adotar alternativa oficial aprovada. ARQ-08/09. Não afirmar homologação comercial.

## 8. WhatsApp como canal de entrada

Cloud API oficial trata comando, OTP/link e notificações; abre URL HANA em navegador/WebView segundo cliente e SO. Não existe requisito de WhatsApp Mini App genérico equivalente ao Telegram. Flows, quando pertinentes, não substituem livremente frontend/player. Não presumir acesso a SDK de fullscreen, orientation, navegação, cookies, autoplay ou identidade nativa do WhatsApp em página web. Link não autentica sozinho: magic link com confirmação e troca única; preview não consome. Se navegador interno não suporta reprodução ou sessão, oferecer ação/instrução para abrir navegador compatível, sem repassar tokens duráveis. Se necessário, novo desafio seguro. Não forçar instalação, não tentar controlar cliente WhatsApp por automação não oficial. Exibir canal somente homologado. Regras comerciais, templates, consentimento e custos em ARQ-08/09.

## 9. Smart TV e experiência 10-foot

Candidatos: navegador da TV, shell web (Media Station X se compatível/permitido), aplicativo web empacotado Tizen/webOS ou Android/Google TV nativo futuro. São ambientes distintos, não equivalentes. Media Station X é hipótese de avaliação, não seleção nem garantia de distribuição comercial, suporte de login, HLS, DRM ou lojas. Verificar documentação e termos antes de adaptar. Não desenvolver app para loja antes da necessidade demonstrada.

Priorizar experiência de leitura a distância, densidade menor, contraste/foco forte, navegação D-pad por setas/OK/Back, ações previsíveis. TPL-001 variante TV, TPL-003 player TV; reutilizar CARD-001/002/003, BLK-003/004/012/014/015 com variantes e foco. Sem obrigatoriedade de swipe, hover, pinch ou HSP contínuo. PCE simplificado com foco/seleção explícita; não autoabrir obra ou iniciar preview só por passar foco. Controle remoto com spatial navigation deterministic: manter último foco por shelf/route, foco inicial claro, rolagem para item, evitar focus trap indevido, respeitar back/exit host. Botões grandes, texto legível no contexto físico, testar overscan/safe area. Controle de volume nativo; sem pretender alterar brilho hardware. Configuração de texto/escala para TV a homologar.

Login preferencial device code/QR (ARQ-07), usuário confirma em dispositivo autenticado; QR não contém token de sessão. Compra/gerenciamento por fluxo oficial no dispositivo compatível, sem obrigar digitação longa na TV. Não expor Backoffice. Testar codec, HLS tags, native engine/MSE, audio/subtitles, DRM, HTTPS/TLS/certificados, cookies, memória, JavaScript/CSS e remote por modelo/ano/firmware. Se plataforma exigir API player proprietária, adaptar interface PlaybackEngine, não reescrever catálogo ou regras. Não adotar polyfills pesados ou bundle legado geral sem medição; build/adapter específico apenas se demanda justificar. Emulador/simulador não substitui hardware real. Lista de modelos suportados publicada somente após evidência.

## 10. Universal Player e fallback

BLK-014 UniversalPlayer, ENG-004, ELM-019, OVL-003/004, BLK-015. Engine seleciona HLS nativo quando adequado ou hls.js/MSE/MMS compatível; não assumir suporte só por resolução/UA. MP4 fallback apenas se autorizado, protegido, compatível com direitos e fornecedor; nunca liberar original privado para resolver incompatibilidade. H.264/AAC e HLS como referência ARQ-05; WebVTT/faixas conforme suporte. Testar manifest/segments/token renewal, codec, duração/seek, ABR e DRM quando exigido. CORS, HTTPS e proteção CDN em todos recursos. Não retransmitir vídeo pela Hostinger. Preservar identidade do episódio, progresso e autorização por conta.

| Capacidade indisponível | Fallback |
|---|---|
| Fullscreen | layout imersivo CSS / player inline |
| Orientation lock | adaptar portrait/landscape; orientação manual |
| PiP | reprodução normal; ocultar botão |
| Controle de volume programático | controles do sistema |
| Controle de brilho | overlay visual opcional, sem hardware |
| Seleção manual ABR | automático, se engine suportar ABR |
| Autoplay | CTA explícito de reprodução |
| Gestos | controles visíveis, keyboard/remote |
| Share API | copiar link canônico permitido |
| Instalação PWA | web normal e instrução de instalação quando aplicável |
| HSP/motion | imagem estática/focal point, transição reduzida |
| Codec/DRM incompatível | mensagem clara e cliente compatível, sem bypass |
| Cookie/WebView incompatível | abrir navegador homologado e autenticar com segurança |
| HLS sem suporte | fallback protegido se autorizado e homologado, caso contrário indisponível |

Não aplicar fallback que viole licença, política de canal ou controle de acesso. Botão de reprodução não inicia automaticamente após falha de permissão sem ação válida. Player preserva posição em troca de engine quando compatível e segura. Cleanup de timers/listeners/buffers; lifecycle visibility/pagehide/host events best effort, envio periódico do progresso. Não prometer reprodução em segundo plano, PiP, áudio ou orientação em todos browsers.

## 11. Layout e composição

| Perfil | Adaptação de composição |
|---|---|
| Mobile portrait | TPL-001, BLK-001/002, shelves horizontais, player acima/painel abaixo |
| Mobile landscape | TPL-003 imersivo, controles e playlist contextual conforme espaço |
| Desktop | shell/nav adaptado, grade/carrossel/lista, player contextual ~3/4 e painel lateral |
| Telegram | mesmas páginas/blocos, safe areas e host back/fullscreen adaptados |
| PWA | mesmas páginas, chrome reduzido e safe areas conforme display mode |
| TV | variante 10-foot, foco remote, menos densidade/motion, sem menu dependente de swipe |

IDs e props de componentes preservados; variantes por responsabilidade, não duplicação de página por plataforma. Tamanho da tela não implica tipo de dispositivo. ENG-007 Navigation Context restaura universe/country/layout/scroll/focus/feed/episode conforme rota e sessão. URL compartilhável não inclui segredo. Estado durável backend, UI efêmera por cliente. Troca de dispositivo preserva biblioteca/progresso, não pressupor transferência automática de sessão, transmissão/casting ou controle remoto de reprodução. Casting e sincronização ao vivo entre telas FUTURE se aprovados.

## 12. Matriz de homologação e política de suporte

Proposta de primeira amostra, não garantia ou versões mínimas aprovadas:
| Grupo | Ambiente real a testar | Jornada mínima |
|---|---|---|
| Web Android | Chrome em aparelho intermediário + aparelho limitado | login, catálogo, HLS, fullscreen, retorno, retomada |
| Web iOS | Safari em iPhone/iPad representativos | HLS nativo, autoplay, cookies, orientação, legenda |
| Desktop | Chrome/Edge/Firefox em Windows/Linux; Safari macOS quando disponível | teclado, layout, playback e gestão; Backoffice |
| PWA | Android e iOS, instalações compatíveis | instalar/abrir, update, logout, sessão, cache e offline informativo |
| Telegram | Mini App em Android/iOS/desktop representativos | initData, viewport, back, fullscreen, suspender/retomar, política comercial |
| WhatsApp | links reais em Android/iOS e desktop quando aplicável | login/link, preview, browser interno/externo e playback |
| TV | modelo/ano/firmware Tizen, webOS e Android/Google TV conforme acesso | remote, device flow, HLS, legenda, seek, token e memória |
| Acessibilidade | teclado, leitor de tela, zoom, reduced motion, contraste | jornada sem gesto obrigatório |

Versões reais registradas no momento do teste (SO/browser/host/firmware, modelo, viewport, engine, rede, bitrate, build commit/digest). Não declarar "todos Android/iOS/TV" a partir de amostra. Suporte inicial por versões e dispositivos comprovados, com critérios de fallback e comunicação. Selecionar mínimos após levantamento de público e capacidade técnica. Atualizações de browser/SDK/OS podem exigir regressão. CI Playwright nos engines Chromium/WebKit/Firefox quando compatíveis; device emulation valida layout, não codec/hardware/SDK real. Acessibilidade automática complementada por teste manual. BrowserStack ou laboratório remoto opcionais, não contratados. Dispositivos de TV reais podem não estar disponíveis; registrar bloqueio e adiar suporte em vez de simular aprovação.

## 13. Testes de compatibilidade e evidências

Cada caso referencia PG/BLK/CARD/ENG/CS e plataforma PLT; estados normal/loading/error/disabled, capability ausente, rejeição da API, touch/keyboard/remote, resize, orientation, host suspend/resume, back, deep link, cookie, logout, troca de conta, vídeo em rede lenta, token expiry/renewal, direitos revogados, captions, ABR e progresso. Não testar compatibilidade só renderizando Home. E2E: descobrir -> login -> assinatura mock/sandbox conforme canal -> autorização -> assistir -> retomar em outro cliente. Testar proteção de manifest e segmentos e ausência de conteúdo premium em cache offline. PWA update/rollback e caches antigos; Telegram initData inválido/expirado; WhatsApp link preview; TV foco/device code e codec.

Status por combinação: NOT_TESTED, PASS, PASS_WITH_FALLBACK, FAIL, BLOCKED, NOT_APPLICABLE. PASS_WITH_FALLBACK somente se jornada essencial e requisitos de segurança/direitos atendidos; registrar limitação e evidência. PASS em mock não comprova produção. Ficha de homologação: build/version, ambiente, device/runtime, scenario, expected/actual, logs/screenshot redigidos, data, responsável, issue/retest. Nunca usar dados reais, tokens, mídia sem direitos ou segredos em evidência pública. Não marcar plataforma como homologada sem evidência real. CI e staging conforme DEPLOYMENT.

## 14. Performance e observabilidade

DS-001/ARQ-02/05 metas preliminares: LCP p75 <=2.5s, INP p75 <=200ms, CLS <=0.1, 60fps quando compatível; validar por dispositivo, rede e jornada. TV/WebView podem ter menor memória/CPU; limitar imagens, previews simultâneos, virtualização e prefetch por evidência; preferir progressive enhancement e carregamento sob demanda. Sem requisição por frame de gesto. Não carregar SDK Telegram ou TV em todos clientes. Dados de QoE (startup, rebuffer, erros, bitrate, token), falhas de host APIs, atualização PWA e compatibilidade por runtime/version agrupados e minimizados; não fingerprint invasivo. Não inferir desempenho a partir de emulador. Limites finais em PERFORMANCE_BUDGET. Monitoramento essencial MVP, analytics avançado depois.

## 15. Gates e sequência de implementação

EP-00 contratos de plataforma, fixtures, CI e ambientes; EP-01/02 Web mobile/desktop, componentes e player local, PCE/HSP com fallback; EP-03 Backoffice e acervo; EP-04 login/assinatura/canais mockados; EP-05 PWA, Telegram, WhatsApp e Bunny reais conforme prioridade e elegibilidade; EP-06 homologação de dispositivos e release gates; EP-07 produção. PWA shell pode iniciar antes se necessário; sequência não waterfall rígido. TV após prova de conceito e prioridade aprovada, apps nativos futuros. Não desenvolver todos adapters de uma vez. Gate web: jornadas essenciais, segurança, mídia real, UX e testes. Gate por canal: integração, identidade, política, compatibilidade e custos comprovados. Gate TV: modelo real, remote, login, mídia, direitos/DRM e desempenho. Plataforma não homologada não anunciada como suportada; desabilitar capacidade, manter web compatível quando possível. Não bloquear MVP por TV/nativo não aprovados.

## 16. Referências e decisões

Referências consultadas em 2026-12-11, revalidar ao implementar:
- Telegram Mini Apps: https://core.telegram.org/bots/webapps
- Telegram web events: https://core.telegram.org/api/web-events
- MDN PWA installability: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- MDN standalone display: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Create_a_standalone_app
- MDN Picture-in-Picture: https://developer.mozilla.org/en-US/docs/Web/API/Picture-in-Picture_API
- Samsung TV web engine: https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html
- Samsung TV simulator: https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-simulator.html
- LG webOS streaming protocol/DRM: https://webostv.developer.lge.com/develop/specifications/streaming-protocol-drm

Aprovado/consolidado: base frontend única por componentes/blocos, arquitetura universal, web prioritária, Telegram Mini App e WhatsApp links, player compartilhado, identidade/progresso centralizados, TV condicionada à homologação, nativos posteriores. Propostos: IDs PLT, contrato de capabilities, estrutura de adapters, PWA/cache, variantes TV, amostra de teste e estados de homologação. Pendentes: versões mínimas, dispositivos reais, política de suporte, disponibilidade de SDK/canais, cookies, instalação, compatibilidade HLS/DRM, fullscreen/PiP/orientation, Media Station X, orçamento de performance e política de venda digital. Nenhuma plataforma foi homologada, nenhum aplicativo/adapter ou teste foi implementado por este documento.
