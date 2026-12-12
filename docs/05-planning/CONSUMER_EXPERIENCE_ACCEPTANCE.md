# EP-02 Consumer Experience Acceptance

**Plan:** [PLN-001](IMPLEMENTATION_PLAN.md)  
**Gate:** GATE-02A  
**Assessment:** Accepted  
**Evidence reviewed:** 2026-12-12

## Acceptance evidence

| Package | Evidence | Result |
|---|---|---|
| WP-02-01 — Home/Catalog | [PR #12](https://github.com/delmacy/hana-media-system/pull/12); [`catalog.test.ts`](../../apps/web/app/catalog.test.ts), [`page.test.ts`](../../apps/web/app/page.test.ts). | Home/catalog previews use synthetic works, URL-backed filters/layouts and no unpublished works. |
| WP-02-02 — Work Hub | [PR #13](https://github.com/delmacy/hana-media-system/pull/13); [`work-hub.test.ts`](../../apps/web/app/work-hub.test.ts). | Fixture details keep production state, HANA availability, rights and ratings separate; unsafe return destinations are rejected. |
| WP-02-03 — Universal Player | [PR #14](https://github.com/delmacy/hana-media-system/pull/14); [`playback.test.ts`](../../apps/web/app/playback.test.ts); synthetic [MP4](../../apps/web/features/playback/fixtures/synthetic-sample.mp4) and [captions](../../apps/web/features/playback/fixtures/synthetic-sample.pt-BR.vtt). | Local sample is served through the development-only route, outside the public asset directory. It exercises accessible playback controls and captions. Unsupported next-episode behavior stays disabled. |
| WP-02-04 — Local Search | [PR #15](https://github.com/delmacy/hana-media-system/pull/15); [`search.test.ts`](../../apps/web/app/search.test.ts). | Local title/alias search, filters, URL state and empty results are covered. |
| WP-02-05 — Library/Resume | [PR #16](https://github.com/delmacy/hana-media-system/pull/16); [`library.test.ts`](../../apps/web/app/library.test.ts). | Save/removal and resume previews use local fixtures; saving a work never grants playback. |
| Integrated browser regressions | [PR #24](https://github.com/delmacy/hana-media-system/pull/24); [`consumer-flows.spec.ts`](../../tests/e2e/consumer-flows.spec.ts). | Search-to-Hub return, library-to-rights-blocked Hub, and local player controls are exercised end to end. |

All six `/dev` routes are runtime-gated to development and return not-found outside it, as asserted by [`catalog.test.ts`](../../apps/web/app/catalog.test.ts). The Home, catalog, Hub, search and library fixture journeys do not call product APIs or persist account state. The local player plays repository-owned synthetic media and makes no external provider request.

Playback from fixture catalog works requires both verified publication availability and verified rights; current catalog fixtures have neither. Tests assert that saving a fixture does not enable playback and that the resume route still lands on a rights-blocked Hub.

## CI and local verification

- Post-merge Actions run [48961883960](https://github.com/delmacy/hana-media-system/actions/runs/48961883960) passed lint/typecheck/build/tests, browser E2E, Compose, and the required-check aggregate on `main`.
- Local `npm run typecheck:e2e`, `npm run test:e2e` (5 passed) and `npm run check` passed during the GATE-01 verification. Four DB integration tests were skipped locally because the host has no database services; this does not affect the fixture-only GATE-02A journeys.

## Boundaries and gate decision

These are development previews, not integrated account or catalog features. No real subscription, payment, synced progress, licensed catalog media, authorization, or premium access is claimed. EP-03/04 API and domain integration remains GATE-02B. WP-02-06 is conditional on the unresolved minimum FO-07 discovery decision; advanced feed and recommendations remain out of scope. GATE-02A is accepted: the frontend is navigable with fixtures and the local synthetic player, without implying an active subscription.
