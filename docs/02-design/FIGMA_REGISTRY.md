# HANA Media System — Registro histórico do Figma

**ID:** FIG-001 | **Revisão:** 2026-12-14 | **Status:** histórico; referência visual substituída por PROTO-001

> Os protótipos interativos `design/hana-interactive-prototypes` em [`PROTOTYPE_REGISTRY.md`](./PROTOTYPE_REGISTRY.md) são a referência visual e de interação ativa. Este documento preserva a consulta `get_metadata` e os Node IDs previamente registrados. Não exija nova consulta ao Figma para desenvolver as telas; confira sempre requisitos e comportamento neste repositório.

**Arquivo consultado:** [HANA · Wireframes](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/)

**Página Figma:** `0:1` — HANA · Wireframes
**Fonte funcional canônica:** este repositório, em especial `NAVIGATION_MAP.md`, `SCREEN_SPECIFICATIONS.md`, `COMPONENT_REGISTRY.md`, `MVP_SCOPE.md` e ADRs aprovados.

## Como interpretar este registro

O MCP Figma `get_metadata` identificou 42 frames de tela editáveis para 34 IDs PG, além do índice e do frame de componentes. Os wireframes são preliminares. Nomes, placeholders, exemplos de conteúdo, dimensões e posições são referências visuais; não aprovam novos requisitos nem alteram escopo ou comportamento. As classificações abaixo vêm das especificações do repositório. Para atender à classificação binária solicitada, páginas marcadas `FUTURE` ou `POST-MVP/FUTURE` em `NAVIGATION_MAP.md` aparecem como `POST-MVP`, com essa nuance indicada.

Em **componentes**, “spec” indica composição prescrita em `SCREEN_SPECIFICATIONS.md`; a listagem de metadata só expõe IDs de instâncias/símbolos encontrados no frame, que podem ser parciais. Um componente não listado como nó visível do frame não deve ser presumido como instância Figma.

### Frames de referência

| Frame | Node ID | Link direto |
|---|---|---|
| Página do arquivo | `0:1` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=0-1) |
| 00 · Componentes de wireframe | `1:2` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-2) |
| HANA / Índice do arquivo · v0.1 | `4:677` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=4-677) |

## Front Office — mobile

| ID (PG) | Nome da página | Node ID | Link direto | Variante | Componentes reutilizáveis (COMPONENT_REGISTRY) | Classificação |
|---|---|---|---|---|---|---|
| PG-001 | Home | `1:30` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-30) | Mobile | Figma: CARD-001, CARD-003, BLK-002. Spec: TPL-001; BLK-001/002/003/004/005; CARD-001/003; OVL-002. | MVP |
| PG-002 | Catálogo | `1:97` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-97) | Mobile | Figma: CARD-001, INP genérico, BLK-002. Spec: TPL-001; BLK-001/002/005/007/008; CARD-001. | MVP |
| PG-003 | Work Hub | `1:165` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-165) | Mobile | Figma: BTN primário, INP genérico. Spec: TPL-003; BLK-009/010/011/012/013/017/018; CARD-001/002/004. | MVP |
| PG-004 | Universal Player | `1:206` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-206) | Mobile · contextual | Spec: TPL-003; BLK-014/015; ENG-004; OVL-003/004; CARD-002. | MVP |
| PG-005 | Busca local | `1:250` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-250) | Mobile | Figma: CARD-001, BLK-002, BTN primário, INP genérico. Spec: TPL-001; BLK-019/007/008; CARD-001. | MVP |
| PG-006 | Meu HANA | `1:311` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-311) | Mobile | Figma: CARD-001/003, BLK-002. Spec: TPL-001; BLK-020/004; CARD-001/003. | MVP |
| PG-007 | Login | `1:372` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-372) | Mobile | Figma: BTN primário, INP genérico. Spec: TPL-004; BLK-021; INP-007. | MVP |
| PG-008 | Vincular dispositivo | `1:399` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-399) | Mobile | Figma: BTN primário. Spec: TPL-004; BLK-022. | MVP · conforme canal homologado |
| PG-009 | Conta | `1:416` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-416) | Mobile | Figma: BLK-002. Spec: TPL-001; BLK-023. | MVP |
| PG-010 | Assinatura | `1:451` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-451) | Mobile | Figma: BTN primário, BLK-002. Spec: TPL-001/004; BLK-025/026/027; CARD-005/009. | MVP |
| PG-011 | Dispositivos | `1:477` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-477) | Mobile | Figma: BLK-002. Spec: TPL-001; BLK-024. | MVP |
| PG-012 | Discovery Feed | `1:506` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-506) | Mobile | Figma: BTN primário, BLK-002. Spec: TPL-001/003; BLK-016; CARD-007; OVL-005. | MVP · somente extensão mínima; avançado POST-MVP |
| PG-019 | Retorno do checkout | `1:526` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-526) | Mobile | Figma: BTN primário. Spec: TPL-001/004; BLK-027. | MVP · se usado pelo fornecedor |
| PG-001 | Home — PCE expandido / promoção ao palco | `1:541` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-541) | Mobile · estado alternativo | Figma: BTN primário, CARD-001/003, BLK-002. Spec: TPL-001; BLK-001/002/003/004/005; OVL-002. Estado PCE promocional permanece experimental conforme o registro. | MVP · estado experimental |
| PG-004 | Player — modo puro, controles ocultos | `1:597` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-597) | Mobile · estado alternativo | Spec: TPL-003; BLK-014/015; ENG-004; OVL-003/004; CARD-002. | MVP |

## Backoffice — desktop

Todas as páginas desta tabela compartilham a composição administrativa de `SCREEN_SPECIFICATIONS.md`: `TPL-002`, `BLK-101/102/103/104/105`. A coluna de componentes inclui ainda a composição específica da página. O metadata Figma encontrou `TPL-002 / AdminShell` como instância nos frames.

| ID (PG) | Nome da página | Node ID | Link direto | Variante | Componentes reutilizáveis (COMPONENT_REGISTRY) | Classificação |
|---|---|---|---|---|---|---|
| PG-101 | Central operacional | `2:198` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-198) | Desktop | Figma: TPL-002. Spec: BLK-106. | MVP |
| PG-102 | Gestão de universos | `2:265` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-265) | Desktop | Figma: TPL-002. Spec: BLK-107; CARD-006. | MVP |
| PG-103 | Acervo — obras | `2:331` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-331) | Desktop | Figma: TPL-002. Spec: BLK-108/103. | MVP |
| PG-104 | Ficha editorial e direitos | `2:411` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-411) | Desktop | Figma: TPL-002. Spec: BLK-109/110. | MVP |
| PG-105 | Temporadas e episódios | `2:475` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-475) | Desktop | Figma: TPL-002. Spec: BLK-111. | MVP |
| PG-106 | Central de ingestão | `2:556` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-556) | Desktop | Figma: TPL-002. Spec: BLK-112/113; CARD-008. | MVP |
| PG-107 | Curadoria e publicação | `2:621` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-621) | Desktop | Figma: TPL-002. Spec: BLK-114/115. | MVP |
| PG-108 | HANA Commercial Manager | `2:682` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-682) | Desktop | Figma: TPL-002. Spec: BLK-116; CARD-005. | MVP |
| PG-109 | Assinaturas | `2:751` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-751) | Desktop | Figma: TPL-002. Spec: BLK-117; CARD-009. | MVP |
| PG-110 | Financeiro e conciliação | `2:827` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-827) | Desktop | Figma: TPL-002. Spec: BLK-118/119; CARD-010. | MVP |
| PG-111 | Usuários e suporte | `2:908` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-908) | Desktop | Figma: TPL-002. Spec: BLK-120; BLK-024. | MVP |
| PG-112 | Operação e auditoria | `2:980` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-980) | Desktop | Figma: TPL-002. Spec: BLK-121/122. | MVP |

## Front Office — desktop

| ID (PG) | Nome da página | Node ID | Link direto | Variante | Componentes reutilizáveis (COMPONENT_REGISTRY) | Classificação |
|---|---|---|---|---|---|---|
| PG-001 | Home — desktop | `3:406` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-406) | Desktop | Figma: CARD-001/003, BTN primário. Spec: TPL-001; BLK-001/002/003/004/005; OVL-002. | MVP |
| PG-002 | Catálogo — desktop | `3:484` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-484) | Desktop | Figma: CARD-001, INP genérico. Spec: TPL-001; BLK-001/002/005/007/008. | MVP |
| PG-003 | Work Hub — desktop | `3:570` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-570) | Desktop | Figma: CARD-002, BTN primário. Spec: TPL-003; BLK-009/010/011/012/013/017/018; CARD-001/002/004. | MVP |
| PG-004 | Universal Player — desktop | `3:625` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-625) | Desktop · contextual | Spec: TPL-003; BLK-014/015; ENG-004; OVL-003/004; CARD-002. | MVP |
| PG-005 | Busca local — desktop | `3:667` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-667) | Desktop | Figma: CARD-001, BTN primário, INP genérico. Spec: TPL-001; BLK-019/007/008. | MVP |
| PG-006 | Meu HANA — desktop | `3:750` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-750) | Desktop | Figma: CARD-001/003. Spec: TPL-001; BLK-020/004. | MVP |

## Evolução — Front Office mobile

| ID (PG) | Nome da página | Node ID | Link direto | Variante | Componentes reutilizáveis (COMPONENT_REGISTRY) | Classificação |
|---|---|---|---|---|---|---|
| PG-013 | Radar editorial — evolução | `3:823` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-823) | Mobile | Spec: componentes de Radar reservados; CARD-011 quando aplicável. | POST-MVP |
| PG-014 | Perfil de artista — evolução | `3:858` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-858) | Mobile | Figma: CARD-001. Spec: perfil aprofundado fora do MVP; CARD-004 básico permanece no Work Hub. | POST-MVP |
| PG-015 | Central OST — evolução | `3:905` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-905) | Mobile | Spec: links oficiais de OST podem aparecer no Work Hub; central dedicada fora do MVP. | POST-MVP |
| PG-016 | Leitor — evolução | `3:930` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-930) | Mobile | Sem componente MVP aprovado para leitor. | POST-MVP · classificado FUTURE no mapa de navegação |
| PG-017 | Cultura — evolução | `3:943` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-943) | Mobile | Figma: CARD-001; não implica a criação de página de cultura no MVP. | POST-MVP · classificado FUTURE no mapa de navegação |
| PG-018 | Coleções — evolução | `3:963` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-963) | Mobile | Figma: BTN primário; coleções avançadas e CARD-001 conforme tipo futuro. | POST-MVP · alguns tipos classificados FUTURE |

## Evolução — Backoffice desktop

Composição administrativa comum: `TPL-002`, `BLK-101/102/103/104/105`.

| ID (PG) | Nome da página | Node ID | Link direto | Variante | Componentes reutilizáveis (COMPONENT_REGISTRY) | Classificação |
|---|---|---|---|---|---|---|
| PG-113 | Dashboard BI — evolução | `3:990` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-990) | Desktop | Figma: TPL-002. Dashboard analítico não faz parte da operação básica. | POST-MVP |
| PG-114 | Demanda — evolução | `3:1034` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-1034) | Desktop | Figma: TPL-002, INP genérico, BTN primário. | POST-MVP |
| PG-115 | Aquisição — evolução | `3:1076` | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=3-1076) | Desktop | Figma: TPL-002, INP genérico, BTN primário; decisão de aquisição permanece humana e fora do MVP. | POST-MVP |

## Componentes reutilizáveis identificados no Figma

Os símbolos abaixo aparecem no frame `00 · Componentes de wireframe` (`1:2`). Seus IDs de sistema são os já registrados em `COMPONENT_REGISTRY.md`; nomes de camada genéricos não são contratos de API.

| Node ID | Componente Figma | Mapeamento no repositório | Link direto |
|---|---|---|---|
| `1:5` | CARD-001 / WorkCard · poster | CARD-001 — WorkCard | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-5) |
| `1:9` | CARD-002 / EpisodeCard | CARD-002 — EpisodeCard | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-9) |
| `1:13` | CARD-003 / ResumeCard | CARD-003 — ResumeCard | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-13) |
| `1:17` | CARD-004 / ArtistCard | CARD-004 — ArtistCard | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-17) |
| `1:20` | BTN / primary | BTN-001 — PrimaryButton | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-20) |
| `1:22` | INP / field | INP-001…INP-010 conforme o contrato funcional; tipo não especificado no wireframe | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-22) |
| `1:24` | BLK-002 / BottomNavigation | BLK-002 — BottomNavigation | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=1-24) |
| `2:178` | TPL-002 / AdminShell | TPL-002 — AdminShell | [abrir](https://www.figma.com/design/uSjzRrxcmgP7Hf9w12C8pY/?node-id=2-178) |

## Protocolo para futuras implementações de página

1. Ler a especificação da página em `SCREEN_SPECIFICATIONS.md`, requisitos de produto aplicáveis, mapa de navegação e decisões aprovadas antes de alterar código.
2. Consultar `get_design_context` usando o Node ID exato registrado acima e a sessão MCP da tarefa; adaptar a referência ao projeto, sem copiar estrutura visual como contrato funcional.
3. Capturar `get_screenshot` do mesmo frame e conferir layout e hierarquia. Para variantes desktop/mobile, verificar cada frame correspondente. O screenshot é evidência visual, não nova fonte de requisitos.
4. Relacionar componentes Figma aos IDs existentes em `COMPONENT_REGISTRY.md`. Preferir fonte compartilhada e composição por feature/template; não criar páginas monolíticas nem duplicar componentes.
5. Implementar com Next.js e TypeScript, estilos Tailwind integrados aos tokens HANA e componentes compartilhados. Não adicionar biblioteca ou dependência visual sem necessidade aprovada.
6. Criar testes unitários/composição e E2E/regressão pertinentes. Comparar a tela implementada com o screenshot do wireframe nas variantes afetadas e registrar diferenças necessárias por acessibilidade, conteúdo real ou requisitos canônicos.
7. Atualizar este registro e o `COMPONENT_REGISTRY.md` quando IDs, mapeamentos ou componentes reutilizáveis realmente mudarem.

Esta entrega consultou apenas `get_metadata` para inventariar páginas, frames e instâncias de componentes. Não implementou página nem alterou o arquivo Figma; `get_design_context` e `get_screenshot` ficam para a implementação de cada página, conforme o protocolo acima.
