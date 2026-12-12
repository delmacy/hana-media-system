# Browser and visual regressions

`consumer-flows.spec.ts` covers fixture journeys. `visual.spec.ts` compares the component gallery's synthetic card and shelf composition at mobile and desktop widths.

Playwright image rendering depends on its host platform, so keep the `win32` and `linux` references separate. The browser CI runs on Linux; on a missing or changed Linux reference, the job uploads `test-results/` for seven days. Review the `*-actual.png` files from that artifact before copying a visual change to the matching `*-linux.png` reference. Run `npx playwright test tests/e2e/visual.spec.ts --update-snapshots` locally to update the Windows references. CI never updates or accepts references automatically.

The screenshot test fixes viewport size and reduced motion, moves the pointer away from interactive content, hides the Next.js development portal, and allows at most 64 changed pixels. It captures only repository-owned synthetic fixtures. Review every image diff with the implementation change.
