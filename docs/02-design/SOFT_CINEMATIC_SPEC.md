# HANA — Soft Cinematic visual specification

**Revision:** 0.3.1 | **Date:** 2026-12-14 | **Scope:** visual baseline for review and incremental implementation
**Source:** PR #87 evidence at `92ab9e3f82ab03c2d30883d93fd13cdad6b18f1b`; [prototype](../../prototypes/hana/soft-cinematic.html); [browser checks](../../prototypes/hana/soft-cinematic.smoke.mjs).
**Governance:** DS-001, UX-001, NAV-001, SCR-001, CMP-001 and QA-001 remain canonical. User approved the visual direction (gradient purple active states, delicate sizing and spacing, content-first mobile); exact measurements below are proposed implementation defaults, to be reconciled with current main by an approved PR. No scope expansion. Do not merge the old design branch wholesale or copy monolithic HTML into Next.js.

## 1. Visual hierarchy and theme

Media artwork is the primary visual element. Controls support discovery and playback; avoid marketing hero copy in authenticated Home, decorative text, excessive borders, multiple competing primary CTAs and gratuitous shadows. Development indicators remain visible but compact, outside the primary content hierarchy. No licensed artwork required for fixtures. Do not create real media, accounts, payment or integration calls in tests.

| Semantic token | Doramas |
|---|---|
| canvas | #0D0B12 |
| surface | #15111D |
| elevated | #211B2A |
| interactive | #30263E |
| border | #3C3449 |
| text-primary | #EDE9F5 |
| text-secondary | #AAA3B5 |
| accent-start | #C4B5FD |
| accent-end | #9770E6 |
| accent-foreground | #120B1D |
| gradient-primary / selected | linear-gradient(135deg, #C4B5FD, #9770E6) |
| gradient-nav | linear-gradient(135deg, rgb(196 181 253 / 16%), rgb(151 112 230 / 8%)) |
| focus | #C4B5FD |
| player-canvas | #000000 |

Add semantic custom properties to existing token namespace, not a parallel design system. Keep universe-specific palette; define neutral fallback and explicit Doramas override. Preserve other universes' accent policy; don't apply purple globally to every universe. Keep existing danger, warning and success semantics. Verify WCAG 2.2 AA contrast for text/control/focus across entire gradient and composited backgrounds; do not rely on color alone. Gradient ink dark, not white by default. Selected controls have aria-pressed / aria-selected / aria-current as appropriate; selected state distinct from hover, press, focus, pending and disabled. Native button/input semantics; visible keyboard focus. No new typeface download needed.

## 2. Geometry and spacing

Scale rem-based 4/8/12/16/20/24/32/48/64 px at 16px root; add missing `--hana-space-5: 1.25rem`. Audit every CSS variable reference for a defined value or deliberate fallback. Preserve minimum 48px interactive hit target from DS-001, including compact icons and chips (visual pill can be 32–36px with larger hit region and no overlapping hit areas). No shrinking touch targets at narrow widths; adapt label, layout or disclosure instead.

| Metric | Mobile 320–639 | Tablet 640–1023 | Desktop >=1024 |
|---|---|---|---|
| Page gutter | 12–16px, default 14 | 24px | 32px |
| Page title | 22–24px / 1.2 / 600–650 | 26px | 28–32px |
| Hero title | 24–28px / 1.15 | 30–36px | 36–42px |
| Section title | 17–19px / 1.25 | 20px | 22px |
| Body / form | 14–16px | 15–16px | 16px |
| Card title | 13–14px / max 2 lines | 14px | 14–16px |
| Metadata | 11–12px | 12px | 12–13px |
| Header | 56px + safe area where applicable | 56–64px | 64px |
| Mobile bottom nav | 64px + safe area | shell breakpoint per NAV-001 | top nav |
| Icon primary / util | 20–22 / 16–18px | same | same |
| Card gap | 8–10px | 12px | 12–16px |
| Shelf separation | 20–24px | 24px | 24–32px |
| Control radius | 10–12px | same | same |
| Media radius | 8–10px | same | same |
| Panel radius | 16–20px | same | same |

Do not overwrite display typography globally; separate commercial landing title from in-app page title. Truncate visual card title to two lines without truncating accessible name. Reserve layout for metadata; long PT-BR titles, loading/empty/error and 200% text/zoom must remain usable. Avoid page-level horizontal overflow; horizontal shelves intentionally scroll.

## 3. BTN and navigation states

BTN-001 primary: full gradient, dark foreground, 600–650 weight, 48px target, subtle optional shadow. BTN-002 secondary: dark elevated surface, 1px subtle border. BTN-003 ghost: transparent default, light hover/focus. BTN-004 icon: icon in 48px target, no text for utility, accessible label and tooltip for keyboard/pointer; critical action text remains explicit. BTN-005 destructive: semantic danger color, explicit label, preserve confirmation. Pending: retain width, spinner plus existing label and aria-busy; disabled prevents action, neutral surface and readable label, no misleading selected gradient. Pressed transient distinct from persistent selected. Do not change BTN identities without registry reconciliation.

Consumer shell BLK-001/002: four main tabs Início/Catálogo/Buscar/Meu HANA, compact label 10–11px and 20–22px icon, active gradient only around icon capsule and brighter label. Preserve aria-current, focus, scroll restoration, safe-area, bottom content clearance. No entire tab-sized vivid rectangle. Desktop header icon + label, keep current shell breakpoints unless approved change. Dock ENG-003 closed/63px compact/expanded ~82% as UX-001; gestures must not steal shelf or video interactions. Admin rail compact/expanded; preserve all MVP routes. No menu expansion just because icon clicked if action is navigational.

## 4. Page recipes and acceptance

### PG-001 Home
Header -> editorial stage immediately -> country chips -> Continue assistindo -> Novidades -> other curated shelves. Remove permanent large marketing H1 and explanatory development copy from in-app content; keep discrete DEV indicator. Mobile stage 240–280px at 390 width (art-first, no fixed height causing text crop); title, short metadata, primary explicit action and icon utilities. Continue shelf starts around y=400–460 at 390×844; aim for visible media before y=650. Preserve existing country/genre state scope and empty handling, no silent change to filter semantics. PCE selected card moves to stage once, restores origin and focus/scroll on collapse, no double activation, no trailer autoplay without supported policy; HSP separate implementation per UX-001.

### PG-002 Catalog
Compact heading (Doramas/Catálogo), filter button with active count, segmented icon layout selector; no duplicate explanatory text. Keep carousel/grid/list. For default no active filter and collapsed PCE at 390×844, first poster top <=200px relative to viewport (header included); if dev banner needed compact and report separate geometry. Three columns in mobile grid: at 390px with 14px gutters, 9px gaps, card width ~115px, art height ~172px at 2:3. At 320, adapt labels and 2/3 columns based on legibility; avoid hardcoding 3 if unusable. Carousel show ~2.7–3.2 posters at 390px and partial next when applicable; full catalog navigable by keyboard, swipe and explicit control where appropriate. Resume 16:9; ~2 cards visible, progress line 3–4px. No new search/provider feature.

### Shared filter drawer
Native dialog or existing accessible modal primitive; no backdrop opacity on the panel itself. Solid #191421 or semantic elevated equivalent. Mobile bottom sheet, tablet/desktop side drawer at existing 768px boundary. Header 20px horizontal, body 20px, section gap 14–20px, footer 12–20px and safe area. Close icon target 48px. Separate backdrop blur from surface. Header title 22px; no duplicate eyebrow. Body scroll only, sticky footer; small viewport + keyboard + safe area never hides actions. Chips use selected gradient, aria-pressed, and visible labels; layout choices use icon + label. Show result count; clearing and live application preserve current model semantics. Escape/backdrop/close returns focus to original trigger; dialog focus contained; no background clicks/scroll. Handle visual only unless drag behavior implemented. Remove opacity entry animation or capture only after stable; reduced-motion support. Test actual computed padding and opacity, not just classes. Fix missing spacing variable before page patches.

### PG-005 Search
Heading compact; single row search field with submit icon and optional clear, filter icon separate, accessible label, Enter submits; no duplicate full-width CTA or helper paragraph. Existing query semantics and backend contracts unchanged. Show clear empty, loading, error, no-match and result states. Prototype suggested local fixture items are optional design concept; do not implement recommendations or fabricate results in real app without scope approval. Results grid/list consistent with shared cards; filters reusable. Remove nested redundant padding.

### PG-003 Work Hub / PG-004 Player
Follow SCR/UX; no feature expansion. Work Hub artwork, title, availability, primary Assistir and icon bookmark/share; tabs compact, no duplicated information. Player ALL playback controls within video surface: top back/title/lock, center -10s/play/pause/+10s, bottom seek/time/volume/captions/settings/playlist/fullscreen, settings overlay inside. Modes pure/contextual/locked retained. Contextual playlist beside desktop and below portrait, not hosting playback controls. Preserve video node on playlist toggles, progress and current play state; no fake production playback. At narrow/landscape sizes use adaptive overflow menu or two overlay rows within surface, preserve 48px targets. Validate actual video bounding boxes, keyboard/gesture/reduced motion/fullscreen supported fallback. No unverified media/DRM claims. Work Hub and player were not in PR87 screenshot evidence; this section is inherited design constraint, not observed defect.

## 5. Work packets for Codex

| ID | Change | Acceptance |
|---|---|---|
| VIS-087-01 | Audit current branch, specs, CSS tokens, UI-087 findings; add missing token and test unresolved vars | No undefined used tokens; targeted CSS audit + existing tests |
| VIS-087-02 | Gradient tokens and BTN state variants | Gallery 320/360/390/430/768/1280; contrast, disabled/pending/focus/pressed/selected and hit regions |
| VIS-087-03 | Filter modal/shared search/catalog controls | Opaque stable dialog, padded body, Escape/close/backdrop + focus, no overflow |
| VIS-087-04 | Shell and typography density | Same nav routes, icons, keyboard focus, safe area; no clipping |
| VIS-087-05 | Home/catalog cards and shelves | First poster <=200px under specified conditions; 2:3 / 16:9; PCE reversible; no data regressions |
| VIS-087-06 | Search | One compact row, Enter, clear, filter, correct loading/empty/errors/results |
| VIS-087-07 | Work Hub/player refinement | Existing player controls remain inside surface; retain video/progress; no premature future scope |
| VIS-087-08 | Evidence and canonical reconciliation | Before/after captures; specs and registry update in PR, test evidence; human review |

VIS IDs track this review only; link each to canonical FO/PG/BLK/BTN/ENG/WP and QA-R families. Coordinate shared changes to avoid duplicate PR edits. Use latest app branch, not historical PR87 base, and identify already implemented fixes. Do not merge design branch wholesale. Preserve local changes, branch protections and all app workflows; no direct deploy.

## 6. Evidence and test matrix

Capture actual viewport 320×640, 360×800, 390×844, 430×932, 768×1024 and 1280×900 plus mobile landscape; 200% zoom/text, reduced motion, keyboard and real touch where available. Browser screenshots after stable fonts, data and transitions; no arbitrary sleep as a substitute for explicit readiness. Compare same dataset, theme, state and viewport against PR87, add focused/selected/pending/disabled/error fixtures; drawer open and closed, selected filters and footer, search no results, PCE and player. Measure geometry from DOM and report safe area and visible region, not estimate from screenshot. Automated: component tests, accessibility checks, E2E Playwright, visual comparison with human approval of intended deltas; no automatic blanket rebaseline. Failures block acceptance; never weaken assertion or skip critical checks to make CI pass. Include commit SHA, run link, environment and evidence path. Tests of isolated HTML are not production validation.

## 7. Known limitations and status

Design v0.3.0 smoke at commit 0528d7de6777cdee15b192747d4217793908e2d4: [run 49384004850](https://github.com/delmacy/hana-media-system/actions/runs/49384004850) failed on focus return after Escape; v0.2 browser smoke passed in same run. Corrected cancel/close handlers in 2afa28a1be4f60c3763f4e27245e5b68b27f98dd and bounded eventual focus assertion in 99f302f845585b8af95441ca78fa3c1133b1f1ca; subsequent Chromium smoke passed in [run 49389757053](https://github.com/delmacy/hana-media-system/actions/runs/49389757053). Prototype is not app implementation or final UX/accessibility/device homologation. Remaining: production DOM geometry, cross-browser/mobile tests, PCE focus restoration, HSP, actual licensed artwork and player overlay at small widths, canonical reconciliation. No modifications to main or PR87 in this change.

## 8. Glow and semantic variants — visual review v0.4

Reference: [Glow & Color Lab](../../prototypes/hana/glow-color-lab.html). Proposed extension, not a change to the canonical production registry. Use independent axes: intent (primary/success/danger/warning/info/neutral), universe accent, treatment (gradient/soft/outline/ghost), interaction state (normal/hover/pressed/focus/selected/loading/disabled) and glow (none/soft/medium/strong). Keep existing BTN IDs; no component proliferation. Pink/orange/teal and universe colors are categorical accents, not interchangeable semantic states. Theme tokens must be reusable and scoped to universe; semantic danger/success/warning/info stay stable across universes.

| Tone | Start | End | Gradient ink | Use |
|---|---|---|---|---|
| Primary | #C4B5FD | #9770E6 | #120B1D | Doramas main action, selection |
| Success | #A7F3D0 | #52C99A | #09251D | Confirm positive action, verified |
| Danger | #FDA4AF | #F87185 | #290B15 | Destructive or cancellation |
| Warning | #FDE68A | #EAC66B | #302006 | Review, pending caution |
| Info | #BFDBFE | #76B9F4 | #0C2037 | Information, processing |
| Neutral | #D4CCD9 | #A9A0B7 | #201926 | Neutral actions; prefer soft |
| Pink | #FBCFE8 | #F18DBE | #300D24 | Minidoramas / thematic |
| Orange | #FED7AA | #FB9D55 | #321708 | Anime / thematic |
| Teal | #99F6E4 | #54CDBE | #092923 | Culture / thematic |

Gradient 135deg. Dark ink endpoint contrast minimum calculated 5.29:1 for primary; all nine listed pairs exceed 4.5:1 at both endpoints. Still test rendered/composited colors, intermediate stops, outlines, focus, hover/pressed/loading and muted/disabled states; not a WCAG certification. Soft uses 12% tone background, 28% border and start-color foreground; outline transparent with 55% tone border; no permanent glow on these treatments except explicit selection. Keep visible focus ring distinct from decorative glow.

Glow uses two shadows from end-color RGB: none; soft 0 0 14px / 22% + 0 3px 9px / 10%; medium 0 0 19px / 34% + 0 4px 14px / 16%; strong 0 0 28px / 48% + 0 5px 16px / 24%. Default soft for primary and selected controls; medium for a single contextual emphasis; strong experimental only, not default. No perpetual pulse, no glow on disabled, loading or ordinary metadata; avoid clipping and overlapping hit regions. No animated blur on shelves or playback. Preserve reduced motion; no loss of contrast or accessibility if shadow unsupported.

Cancel (dismiss/return) uses soft red or neutral, per context; a red outline is also allowed. Destructive confirmed action (delete/discard/cancel subscription) uses explicit text and danger, distinct from reversible dismiss. Subscription cancellation requires existing business policy, consequences and confirmation, not immediate destructive execution. Never treat all Cancel actions as irreversible. Gallery actions are demonstrative.

Badges: informational status labels, default tinted surface with matching readable foreground, subtle border, optional dot or icon + text. No reliance on color alone. Available green, pending amber, failed rose/red, processing blue, unavailable neutral, premium violet, universe categories mapped to theme. Preserve existing universe assignments (anime orange, manga blue, webnovel yellow, films red, culture teal); use explicit labels so red category cannot be confused with error. Metadata HD/16+/year neutral, editorial NEW optional solid gradient. 11–12px type, 5px vertical / 9px horizontal padding, pill or compact 6px corner. Static badges are not buttons; interactive filter chips still require 48px hit target, aria-pressed and keyboard focus. Do not use glow on every badge or card.

Acceptance: gallery all nine tones, gradient/soft/outline/icon, glow levels and four simulated interaction states; validate button semantics, no side effects, viewport 320/390/768/1280, no page overflow, contrast and keyboard focus. Integrate via VIS-087-02 then shared controls, not page-specific CSS. Prototype review only; production unchanged.

## 9. Timed interaction variants — visual review v0.5

Reference: [Timed Interaction Lab](../../prototypes/hana/timed-interaction-lab.html). User requested timer/progress styling on buttons and menus, inspired by skip-intro controls. Reuse BTN variants, ENG-004 player interaction and existing overlay/navigation primitives. Do not introduce new canonical IDs until registry reconciliation. Separate semantic tone, treatment, glow, progress direction and timing policy. Progress is an independent visual layer, not a color state or a new button type.

- Visual: thin bottom progress 3–4px (default); translucent internal fill (optional); outline with bottom progress (optional). Rounded corners follow component; no layout shifts, text must remain readable over every fill percentage. Same nine palette tones and four glow levels as section 8. Menu timer appears in footer; static badges remain non-interactive. Progress decreases from 100 to 0 for remaining time; increases from 0 to 100 for elapsed/hold. Keep explicit text and optional seconds. No decorative pulsing, no flashing. Reduced motion uses discrete updates rather than continuous animated interpolation.
- Intro/recap: derive availability and remaining fraction from actual media position and valid start/end markers, not a wall-clock timeout; pause, seek, playback-rate changes and buffering must be reflected. Visible only in valid interval, manual click seeks to authorized end; expiry hides control without skipping. If markers absent/invalid, omit. Position inside video overlay, independent of contextual playlist; no overlap with seek, captions or safe area.
- Next episode: countdown may execute only when auto-next preference enabled and next episode available/authorized. Explicit Play now / Cancel controls; cancellation stops automatic progression, not current playback. Revalidate rights/entitlement, next episode, session, and current playback state before executing. No automatic purchases or destructive operations. Demo durations 5/8/12 seconds are provisional and not actual media marker values.
- Transient menu: optional inactivity timer, reset on interaction; pause while pointer/focus within menu or interaction ongoing. Escape/close restores trigger focus where appropriate. Touch interactions must not unexpectedly close controls. Disable auto-dismiss for dialogs, forms, critical decisions, keyboard focus or accessibility need. Use existing UI state machine.
- Hold: optional positive progress for deliberate confirmation; early release, pointer cancel, lost capture, blur, visibility loss or route change cancels; never the only confirmation path. Provide explicit click/keyboard alternative. Demo 2 seconds; no external effects. Real sensitive actions still require existing confirmation, authorization and validation; timer cannot bypass them. No destructive action at timeout without explicit authorization.
- Timing engine: derive progress from monotonic time or media position; use a single bounded animation update mechanism, cancel on unmount/route change and avoid duplicate completions. Background tab behavior explicit: pause UI demo clocks; media rules follow real player. For a real network operation show determinate progress only if known; otherwise indeterminate, never a fabricated countdown.
- Accessibility: 48px hit regions, visible focus, readable contrast over every progress level, accessible button name, no per-frame live announcements. Announce meaningful state transitions once, provide ability to pause/disable/extend nonessential time limits. Keep player controls within video area on mobile and desktop. Do not apply automatic time limits to ordinary navigation menus by default.
- Tests: deterministic expiry and manual action, no auto-skip, next cancel/default no-autoplay and opt-in, menu focus/pointer/keyboard behavior, hold release/cancel and alternate click, reduced motion, all tones and finish modes, geometry 320/390/768/1280, no requests or real effects. Integrate app work under VIS-087-02/04/07 with QA-R01/07/08 as applicable. Lab does not implement HLS, real markers or production actions. Review only.

## 10. Perimeter reveal/drain — v0.6

See [Visual Interaction Protocol](VISUAL_INTERACTION_PROTOCOL.md) for the shared progress contract, responsive perimeter geometry, borderless endpoints, glow restricted to visible stroke, owner-specific timing and acceptance. The [Timed Interaction Lab](../../prototypes/hana/timed-interaction-lab.html) now includes perimeter appearance and paired reveal/drain demonstrations with a manual scrubber. Both share one visible-fraction renderer. Existing bottom/fill/outline remain available. No change to production.
