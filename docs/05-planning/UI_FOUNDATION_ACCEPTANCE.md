# EP-01 Visual Foundation Acceptance

**Plan:** [PLN-001](IMPLEMENTATION_PLAN.md)  
**Gate:** GATE-01  
**Assessment:** Accepted  
**Evidence reviewed:** 2026-12-12

## Acceptance evidence

| Package | Evidence | Result |
|---|---|---|
| WP-01-01 — Design Tokens | [PR #4](https://github.com/delmacy/hana-media-system/pull/4); token tests in [`tokens.test.ts`](../../apps/web/app/tokens.test.ts). | Semantic themes, palette and motion tokens demonstrated and tested. |
| WP-01-02 — Primitives | [PR #5](https://github.com/delmacy/hana-media-system/pull/5); [`primitives.test.ts`](../../apps/web/app/primitives.test.ts). | Native semantics, visible keyboard focus, reduced motion and touch target sizing covered. |
| WP-01-03 — Component Gallery | [PR #6](https://github.com/delmacy/hana-media-system/pull/6); [`gallery.test.ts`](../../apps/web/app/gallery.test.ts). | Development-only gallery indexes current IDs, states and mobile/tablet/desktop samples. |
| WP-01-04 — Consumer Shell | [PR #7](https://github.com/delmacy/hana-media-system/pull/7); navigation assertions in [`shell.test.ts`](../../apps/web/app/shell.test.ts). | Doramas-only shell and active route context are demonstrated. |
| WP-01-05 — Admin Shell | [PR #8](https://github.com/delmacy/hana-media-system/pull/8); admin shell preview in the gallery and [`gallery.test.ts`](../../apps/web/app/gallery.test.ts). | Role-aware shell structure is demonstrated; no dashboard or authentication behavior is claimed. |
| WP-01-06 — Content Cards and Shelves | [PR #9](https://github.com/delmacy/hana-media-system/pull/9); [`cards.test.ts`](../../apps/web/app/cards.test.ts), [`catalog.test.ts`](../../apps/web/app/catalog.test.ts). | CARD-001/002/003, BLK-004 states, variants and responsive behavior have regressions. |
| WP-01-07 — Interaction Engines | [PR #10](https://github.com/delmacy/hana-media-system/pull/10), [PR #11](https://github.com/delmacy/hana-media-system/pull/11); [`engines.test.ts`](../../apps/web/app/engines.test.ts), [`work-hub.test.ts`](../../apps/web/app/work-hub.test.ts), [`gallery.test.ts`](../../apps/web/app/gallery.test.ts). | PCE context/return and HSP geometry/reduced motion have tests. Both PCE alternatives remain experimental. |
| Controlled visual regression | [PR #30](https://github.com/delmacy/hana-media-system/pull/30); mobile [`Linux`](../../tests/e2e/visual.spec.ts-snapshots/gallery-cards-mobile-linux.png) / [`Windows`](../../tests/e2e/visual.spec.ts-snapshots/gallery-cards-mobile-win32.png), desktop [`Linux`](../../tests/e2e/visual.spec.ts-snapshots/gallery-cards-desktop-linux.png) / [`Windows`](../../tests/e2e/visual.spec.ts-snapshots/gallery-cards-desktop-win32.png). | Synthetic card/shelf composition is checked at 390×844 and 1280×900 with reviewed, platform-specific references. |

## CI and local verification

- PR run [48961242299](https://github.com/delmacy/hana-media-system/actions/runs/48961242299) passed visual browser E2E, lint/type/test/build, Compose, documentation links and `required-checks`.
- Post-merge run [48961407966](https://github.com/delmacy/hana-media-system/actions/runs/48961407966) passed after integration to `main`.
- Local `npm run typecheck:e2e`, `npm run test:e2e` (5 passed) and `npm run check` passed. The four database integration tests were skipped locally because PostgreSQL and Neo4j were unavailable on this host; [GATE-00 evidence](FOUNDATION_ACCEPTANCE.md) records their successful CI execution.
- The first visual CI run [48960873086](https://github.com/delmacy/hana-media-system/actions/runs/48960873086) had no Linux references yet and uploaded actual screenshots; those images were reviewed and committed as the Linux baselines. CI does not update snapshots automatically.

## Boundaries and gate decision

The gallery and shells are development previews using synthetic fixtures. They do not claim authenticated admin access or integrated production catalog behavior. The final PCE variant and HSP artwork/parameters remain open as required by the design specifications. GATE-01 is accepted: the living component library, navigable shells and essential components are demonstrated and covered by automated tests, including controlled visual comparisons.
