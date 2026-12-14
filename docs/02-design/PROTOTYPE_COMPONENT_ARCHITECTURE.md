# Shared prototype architecture — v0.9
Approved direction: all active spectator screens consume shared components; no editing copies. Repository is source of truth. The v0.2 original index remains an immutable historical comparison, not a consumer. Soft Cinematic keeps its conventional navigation intentionally for comparison, but uses the same player, page composition, action dispatcher, base, palette, viewer buttons, cards, filters, forms and related blocks. Spectator Experience and Spatial Navigation Lab use the identical approved spatial runtime and styles. Their only differences are lab title/entrypoint. Future PCE, HSP, player and state work must extend shared files instead of copying HTML.
 
## Layers
- L0: shared/tokens/design-tokens.json — palette, surface, geometry, glow and motion. CSS vars and palette JS generated from JSON.
- L1: shared/primitives/ — markup, viewer buttons, palette and normalized perimeter renderer, common visual CSS. Gallery and viewer share tokens, button markup and progress geometry; separate visual treatments are explicit variants.
- L2: shared/components/ — filters, search/forms, toast.
- L3: shared/blocks/ and shared/engines/ — cards/shelves, Work Hub, player, spatial dock, navigation and playback.
- L4: shared/templates/, shared/pages/, shared/labs/, sources/ — page composition and review-only laboratory fixtures. Conventional comparison runtime overrides only its navigation and shell events; common page/action/player modules are shared.
- shared/fixtures/ — fictional data and state.
 
Edit shared sources and run `node prototypes/hana/build-prototypes.mjs`. All six active HTMLs are deterministic generated standalone artifacts, no external dependencies or runtime fetch; original index.html remains untouched and published as legacy.html. CI refuses stale generated files, runs cross-gallery shared-token checks and every existing browser smoke before Pages. Do not directly edit generated HTMLs. Experimental variants use explicit profile or local override; accepted common change belongs in shared source. This is prototype architecture, not production component implementation. Codex must map to canonical DS/CMP/ENG IDs and implement React components in scoped app PRs. No changes to main, deployment protections or production.
