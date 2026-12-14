# Evidências — filtros de catálogo e busca

Capturas feitas em 14/12/2026 nas prévias locais `/dev/catalogo` e `/dev/buscar`, usando somente dados sintéticos do repositório. As dimensões indicam o viewport de revisão. O painel segue o padrão acordado: folha inferior em mobile e drawer lateral a partir de 768 px.

| Página | Viewport | Estado | Captura |
|---|---:|---|---|
| PG-002 Catálogo | 390 × 844 | Filtros recolhidos e prateleira visível | [pg-002-mobile-closed.png](pg-002-mobile-closed.png) |
| PG-002 Catálogo | 390 × 844 | Folha de filtros aberta | [pg-002-mobile-sheet.png](pg-002-mobile-sheet.png) |
| PG-002 Catálogo | 768 × 1024 | Drawer lateral aberto | [pg-002-tablet-drawer.png](pg-002-tablet-drawer.png) |
| PG-002 Catálogo | 1280 × 900 | Drawer lateral aberto | [pg-002-desktop-drawer.png](pg-002-desktop-drawer.png) |
| PG-005 Busca | 390 × 844 | Busca compacta, sem filtros ativos | [pg-005-mobile-search.png](pg-005-mobile-search.png) |

Verificação de interação automatizada: `tests/e2e/button-interactions.spec.ts`. A comparação foi feita com [SCREEN_SPECIFICATIONS.md](../../SCREEN_SPECIFICATIONS.md) e [UI_UX_REVIEW.md](../../UI_UX_REVIEW.md); a consulta visual ao Figma segue indisponível pelo limite do MCP Starter já reportado no PR.
