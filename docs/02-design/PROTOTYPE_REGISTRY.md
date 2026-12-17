# PROTO-001 · Inventário das telas do HANA

Revisão de 17/12/2026 · [UI-01](https://github.com/delmacy/hana-media-system/issues/114) · [Base da aplicação](https://github.com/delmacy/hana-media-system/commit/b4c73338cadb0cdf267b0a59e9455b23239a8098)

## Como conferir uma tela

1. O [portal do GitHub Pages](https://delmacy.github.io/hana-media-system/) reúne os laboratórios atuais. A matriz de 34 rotas fica em `legacy.html`. Abra os links da tabela em uma nova aba para iniciar o protótipo na rota indicada. O painel administrativo do portal tem navegação própria.
2. Compare a interface à [navegação](NAVIGATION_MAP.md), às [especificações](SCREEN_SPECIFICATIONS.md) e aos [componentes](COMPONENT_REGISTRY.md). O repositório continua sendo autoridade para escopo, regras e segurança. Os dados do protótipo são exemplos.
3. Confira o [código-fonte usado na revisão](https://github.com/delmacy/hana-media-system/blob/358b4250e3ccfc766d1af50996e3a025d7cc32b0/prototypes/hana/index.html) e a [publicação](https://github.com/delmacy/hana-media-system/actions/runs/49711412336/job/153133166191). A página publicada pode evoluir. Para atualizar o inventário, repita a comparação com o commit publicado e registre a evidência.

## Rotas e cobertura

A classe vem de NAV-001. PG-012 aguarda decisão sobre a extensão mínima. PG-018 admite classificações diferentes conforme o tipo da coleção. Os nomes na coluna visual vêm do protótipo. A coluna de evidência lista testes relacionados ou lacunas. Um teste listado não comprova a entrega da página.

| ID | Referência visual | Rota da aplicação | Escopo | Componentes previstos | Cobertura e divergências | Evidência relacionada |
|---|---|---|---|---|---|---|
| PG-001 | [Home](https://delmacy.github.io/hana-media-system/legacy.html#PG-001) | `/` | MVP | TPL-001; BLK-001–005; CARD-001/003; OVL-002 | Dev preview parcial; layout e jornada existem, comparar PCE e navegação antes de homologar. | `catalog.test.ts`, `consumer-flows.spec.ts` |
| PG-002 | [Catálogo](https://delmacy.github.io/hana-media-system/legacy.html#PG-002) | `/catalogo/:universe` | MVP | TPL-001; BLK-001/002/005/007/008; CARD-001 | Dev preview parcial; filtros, layouts e estado de PCE devem preservar contratos canônicos. | `catalog.test.ts`, `catalog-experience.test.ts` |
| PG-003 | [Work Hub](https://delmacy.github.io/hana-media-system/legacy.html#PG-003) | `/obra/:slug` | MVP | TPL-003; BLK-009–013/017/018; CARD-001/002/004 | Dev preview parcial; Hub de fixture, sem assumir metadados fictícios como requisito. | `catalog.test.ts`, `consumer-flows.spec.ts` |
| PG-004 | [Universal Player](https://delmacy.github.io/hana-media-system/legacy.html#PG-004) | `/assistir/:obra/:episodio` | MVP | TPL-003; BLK-014/015; ENG-004; OVL-003/004; CARD-002 | Prévia parcial. O overlay e a playlist independente são propostas da #82. Esta revisão não incorpora controles, autorização ou persistência. | `playback.test.ts`, `consumer-flows.spec.ts` |
| PG-005 | [Busca](https://delmacy.github.io/hana-media-system/legacy.html#PG-005) | `/buscar` | MVP | TPL-001; BLK-019/007/008; CARD-001 | Dev preview parcial, busca local com navegação de retorno. | `catalog.test.ts`, `consumer-flows.spec.ts` |
| PG-006 | [Meu HANA](https://delmacy.github.io/hana-media-system/legacy.html#PG-006) | `/biblioteca` | MVP | TPL-001; BLK-020/004; CARD-001/003 | Dev preview parcial com estado de sessão de teste; não representa persistência de conta. | `catalog.test.ts`, `consumer-flows.spec.ts` |
| PG-007 | [Login](https://delmacy.github.io/hana-media-system/legacy.html#PG-007) | `/login` | MVP | TPL-004; BLK-021; INP-007 | Sem página da aplicação; implementar segundo especificação de identidade e canal homologado. | Sem teste de página |
| PG-008 | [Vincular dispositivo](https://delmacy.github.io/hana-media-system/legacy.html#PG-008) | `/vincular` | MVP conforme canal homologado | TPL-004; BLK-022 | Sem página; condicionada à homologação do canal. | Sem teste de página |
| PG-009 | [Conta](https://delmacy.github.io/hana-media-system/legacy.html#PG-009) | `/conta` | MVP | TPL-001; BLK-023 | Sem página da aplicação. | Sem teste de página |
| PG-010 | [Assinatura](https://delmacy.github.io/hana-media-system/legacy.html#PG-010) | `/conta/assinatura` | MVP | TPL-001/004; BLK-025/026/027; CARD-005/009 | Sem página da aplicação; preço e entitlement somente de backend. | Sem teste de página |
| PG-011 | [Dispositivos](https://delmacy.github.io/hana-media-system/legacy.html#PG-011) | `/conta/dispositivos` | MVP | TPL-001; BLK-024 | Sem página da aplicação. | Sem teste de página |
| PG-012 | [Discovery](https://delmacy.github.io/hana-media-system/legacy.html#PG-012) | `/descobrir` | extensão mínima pendente, avançado POST-MVP | TPL-001/003; BLK-016; CARD-007; OVL-005 | Sem página da aplicação; avançado POST-MVP. | Sem teste de página |
| PG-013 | [Radar](https://delmacy.github.io/hana-media-system/legacy.html#PG-013) | `/radar` | POST-MVP | Radar editorial; CARD-011 quando aplicável | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-014 | [Artista](https://delmacy.github.io/hana-media-system/legacy.html#PG-014) | `/artista/:slug` | POST-MVP | CARD-004 apenas em composição básica do Hub; perfil aprofundado futuro | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-015 | [OST](https://delmacy.github.io/hana-media-system/legacy.html#PG-015) | `/ost/:slug` | POST-MVP | Links oficiais possíveis no Hub; central dedicada futura | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-016 | [Leitor](https://delmacy.github.io/hana-media-system/legacy.html#PG-016) | `/ler/:obra/:capitulo` | FUTURE | Sem componente MVP aprovado | Não iniciada; FUTURE no mapa. | N/A — escopo futuro |
| PG-017 | [Cultura](https://delmacy.github.io/hana-media-system/legacy.html#PG-017) | `/cultura/:slug` | FUTURE | Sem componente MVP aprovado para a rota | Não iniciada; FUTURE no mapa. | N/A — escopo futuro |
| PG-018 | [Coleções](https://delmacy.github.io/hana-media-system/legacy.html#PG-018) | `/colecao/:slug` | POST-MVP/FUTURE conforme tipo | Composição futura; tipos variam | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-019 | [Retorno checkout](https://delmacy.github.io/hana-media-system/legacy.html#PG-019) | `/conta/assinatura/retorno` | MVP, se fornecedor usar | TPL-001/004; BLK-027 | Sem página da aplicação; retorno nunca confirma pagamento sem backend. | Sem teste de página |
| PG-101 | [Central](https://delmacy.github.io/hana-media-system/legacy.html#PG-101) | `/admin` | MVP, não dashboard analítico | TPL-002; BLK-101–106 | Sem página operacional; existe template administrativo compartilhado. | Sem teste de página |
| PG-102 | [Universos](https://delmacy.github.io/hana-media-system/legacy.html#PG-102) | `/admin/universos` | MVP | TPL-002; BLK-101–105/107; CARD-006 | Sem página operacional; não antecipar gestão multiuniverso no consumidor. | Sem teste de página |
| PG-103 | [Obras](https://delmacy.github.io/hana-media-system/legacy.html#PG-103) | `/admin/obras` | MVP | TPL-002; BLK-101–105/108/103 | Sem página operacional. | Sem teste de página |
| PG-104 | [Ficha editorial](https://delmacy.github.io/hana-media-system/legacy.html#PG-104) | `/admin/obras/:id` | MVP | TPL-002; BLK-101–105/109/110 | Sem página operacional. | Sem teste de página |
| PG-105 | [Episódios](https://delmacy.github.io/hana-media-system/legacy.html#PG-105) | `/admin/obras/:id/episodios` | MVP | TPL-002; BLK-101–105/111 | Sem página operacional. | Sem teste de página |
| PG-106 | [Ingestão](https://delmacy.github.io/hana-media-system/legacy.html#PG-106) | `/admin/ingestao` | MVP | TPL-002; BLK-101–105/112/113; CARD-008 | Sem página operacional. | Sem teste de página |
| PG-107 | [Curadoria](https://delmacy.github.io/hana-media-system/legacy.html#PG-107) | `/admin/curadoria` | MVP | TPL-002; BLK-101–105/114/115 | Sem página operacional. | Sem teste de página |
| PG-108 | [Comercial](https://delmacy.github.io/hana-media-system/legacy.html#PG-108) | `/admin/comercial` | MVP | TPL-002; BLK-101–105/116; CARD-005 | Sem página operacional. | Sem teste de página |
| PG-109 | [Assinaturas](https://delmacy.github.io/hana-media-system/legacy.html#PG-109) | `/admin/assinaturas` | MVP | TPL-002; BLK-101–105/117; CARD-009 | Sem página operacional. | Sem teste de página |
| PG-110 | [Financeiro](https://delmacy.github.io/hana-media-system/legacy.html#PG-110) | `/admin/financeiro` | MVP | TPL-002; BLK-101–105/118/119; CARD-010 | Sem página operacional. | Sem teste de página |
| PG-111 | [Usuários](https://delmacy.github.io/hana-media-system/legacy.html#PG-111) | `/admin/usuarios` | MVP | TPL-002; BLK-101–105/120/024 | Sem página operacional. | Sem teste de página |
| PG-112 | [Operação](https://delmacy.github.io/hana-media-system/legacy.html#PG-112) | `/admin/operacao` | MVP | TPL-002; BLK-101–105/121/122 | Sem página operacional. | Sem teste de página |
| PG-113 | [Dashboard BI](https://delmacy.github.io/hana-media-system/legacy.html#PG-113) | `/admin/dashboard` | POST-MVP | TPL-002; composição analítica futura | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-114 | [Demanda](https://delmacy.github.io/hana-media-system/legacy.html#PG-114) | `/admin/demanda` | POST-MVP | TPL-002; Search & Demand Intelligence futura | Não iniciada; fora do MVP. | N/A — escopo futuro |
| PG-115 | [Aquisição](https://delmacy.github.io/hana-media-system/legacy.html#PG-115) | `/admin/aquisicao` | POST-MVP | TPL-002; decisão continua humana e fora do MVP | Não iniciada; fora do MVP. | N/A — escopo futuro |

## Limites da revisão

O inventário recupera os mapeamentos da [proposta #82](https://github.com/delmacy/hana-media-system/pull/82) sem incorporar o código do player. Os controles, o bloqueio acessível e os testes de responsividade pertencem a UI-02. A amostra opcional da #78 pertence a UI-03. A validação automatizada local cobre IDs, duplicidades, links, rotas e classificação. A publicação é conferida separadamente.

O [registro histórico](FIGMA_REGISTRY.md) conserva os identificadores antigos. A verificação e o desenvolvimento usam o GitHub Pages e os contratos versionados.
