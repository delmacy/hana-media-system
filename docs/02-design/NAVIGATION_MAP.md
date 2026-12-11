# HANA Navigation Map
**ID:** NAV-001 | **Versão:** 0.1.0 | **Data:** 2026-12-11
**Status:** baseline de navegação revisável.
**Referências:** DESIGN_SYSTEM.md, INTERACTION_SPEC.md, SCREEN_SPECIFICATIONS.md, COMPONENT_REGISTRY.md, ../01-product/MVP_SCOPE.md.

## 1. Estrutura espacial
TPL-001 ConsumerShell: Home central, Progressive Universe Dock à esquerda (BLK-006), Feed à direita (BLK-016, extensão MVP pendente), AppHeader (BLK-001) e BottomNavigation (BLK-002). A barra convencional apresenta Início, Descobrir se habilitado, Buscar, Meu HANA. Radar no cabeçalho quando habilitado; comunicação operacional não depende de Radar editorial. Gerenciamento no dock quando aplicável e acessível também por conta. Em telas maiores adaptar menu e densidade; navegação explícita sempre disponível. MVP um universo Doramas: não mostrar universos inexistentes, menu multiuniverso completo POST-MVP.

## 2. Mapa de rotas do consumidor
| ID | Rota | Tela | Classificação |
|---|---|---|---|
| PG-001 | / | Home | MVP |
| PG-002 | /catalogo/:universe | Catálogo | MVP |
| PG-003 | /obra/:slug | Work Hub | MVP |
| PG-004 | /assistir/:obra/:episodio | Player | MVP |
| PG-005 | /buscar | Busca local | MVP |
| PG-006 | /biblioteca | Meu HANA | MVP |
| PG-007 | /login | Login | MVP |
| PG-008 | /vincular | Vinculação de identidade/dispositivo | MVP conforme canal homologado |
| PG-009 | /conta | Conta | MVP |
| PG-010 | /conta/assinatura | Assinatura e oferta | MVP |
| PG-011 | /conta/dispositivos | Sessões/dispositivos | MVP |
| PG-012 | /descobrir | Feed | extensão mínima pendente, avançado POST-MVP |
| PG-013 | /radar | Radar editorial | POST-MVP |
| PG-014 | /artista/:slug | Perfil de artista aprofundado | POST-MVP |
| PG-015 | /ost/:slug | Central OST | POST-MVP |
| PG-016 | /ler/:obra/:capitulo | Leitor | FUTURE |
| PG-017 | /cultura/:slug | Cultura | FUTURE |
| PG-018 | /colecao/:slug | Coleções avançadas | POST-MVP/FUTURE conforme tipo |
| PG-019 | /conta/assinatura/retorno | Retorno de checkout | MVP, se fornecedor usar |
A sintaxe acima é conceitual; Next.js App Router usa segmentos dinâmicos [slug] etc. /catalogo/:universe?pais=KR&layout=grid como exemplo de estado compartilhável. Não exigir páginas de placeholder navegáveis para funcionalidades adiadas. Identificadores de rotas são estáveis, URLs podem evoluir com redirects.

## 3. Mapa do Backoffice
TPL-002 AdminShell: menu lateral/topo, breadcrumbs, ações e conteúdo; não usar navegação imersiva.
| ID | Rota proposta | Tela | Classificação |
|---|---|---|---|
| PG-101 | /admin | Central operacional / atalhos | MVP, não dashboard analítico |
| PG-102 | /admin/universos | Universos | MVP |
| PG-103 | /admin/obras | Obras | MVP |
| PG-104 | /admin/obras/:id | Ficha editorial e direitos | MVP |
| PG-105 | /admin/obras/:id/episodios | Temporadas/episódios | MVP |
| PG-106 | /admin/ingestao | Lotes e mídia | MVP |
| PG-107 | /admin/curadoria | Prateleiras e publicação | MVP |
| PG-108 | /admin/comercial | HANA Commercial Manager | MVP |
| PG-109 | /admin/assinaturas | Assinaturas | MVP |
| PG-110 | /admin/financeiro | Transações e conciliação | MVP |
| PG-111 | /admin/usuarios | Usuários/suporte | MVP |
| PG-112 | /admin/operacao | Falhas, jobs e auditoria essencial | MVP |
| PG-113 | /admin/dashboard | BI e dashboards | POST-MVP |
| PG-114 | /admin/demanda | Search & Demand Intelligence | POST-MVP |
| PG-115 | /admin/aquisicao | Acquisition Intelligence | POST-MVP |

## 4. Fluxos
```mermaid
flowchart TD
 Home[PG-001 Home] --> Cat[PG-002 Catálogo]
 Home --> Search[PG-005 Busca]
 Home --> Hub[PG-003 Work Hub]
 Cat --> Hub
 Search --> Hub
 Lib[PG-006 Biblioteca] --> Hub
 Feed[PG-012 Feed se habilitado] --> Hub
 Hub --> Access{Acesso válido?}
 Access -->|Sim| Player[PG-004 Player]
 Access -->|Não autenticado| Login[PG-007 Login]
 Access -->|Sem direito| Pass[PG-010 Assinatura]
 Login --> Access
 Pass --> Verify[Confirmação backend]
 Verify --> Access
 Player --> Hub
```
Home -> PCE -> Hub -> Player; PCE é estado contextual, não página própria. Login e contratação preservam destino seguro (allowlist de rotas internas, impedir open redirect). Retorno de checkout não prova pagamento; consultar estado do backend. Se acesso negado, preservar intenção sem expor URL de mídia. Work Hub sem mídia continua navegável se publicado. Conta e biblioteca podem solicitar login. Admin requer papel e autorização do backend por ação.

## 5. Estado e continuidade
Persistir em URL o estado compartilhável (obra, universo, país, modo, consulta quando apropriado); estado efêmero em store/contexto por rota/sessão (scroll vertical/horizontal por shelfId, foco, PCE, feed item/posição, dock). Estado durável de usuário no backend (progresso, biblioteca, preferências aplicáveis). Não inserir credenciais, dados pessoais ou tokens de mídia em parâmetros compartilháveis. Restauração por IDs/âncoras com fallback se catálogo mudou. Retorno de Hub/player/feed não reinicia Home. Back/refresh/deep link funcionam mesmo sem store prévio. Fullscreen usa controle de retorno; não interferir no histórico nativo. Estado de sessão revogada deve redirecionar de modo seguro sem loop.

## 6. Layouts e plataformas
TPL-001 ConsumerShell, TPL-002 AdminShell, TPL-003 ImmersiveShell (Hub/player), TPL-004 AuthShell. Web/PWA, Telegram Mini App e links WhatsApp usam mesma base e adaptadores; não presumir controle de WebView WhatsApp. TV e device code/QR condicionados à homologação. Rotas e permissão não mudam por preferência visual. Páginas futuras não são autorização de implementação. Testar rotas sem contexto, teclado, foco, back, mudança de tamanho, erro, autenticação e entitlement.
