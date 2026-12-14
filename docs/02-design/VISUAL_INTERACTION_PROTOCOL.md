# HANA — Visual interaction protocol
**ID proposed:** VIS-PRO-001 · **Revision:** 0.6 · **Status:** design review / implementation handoff
**Date:** 2026-12-14

Reference: [Soft Cinematic](SOFT_CINEMATIC_SPEC.md), [Glow & Color Lab](../../prototypes/hana/glow-color-lab.html), [Timed Interaction Lab](../../prototypes/hana/timed-interaction-lab.html). Read AGENTS.md, DS-001, CMP-001, UX-001, SCR-001 and QA-001 before implementation. This branch is a design reference, not a replacement for current main. No wholesale merge. Preserve existing component IDs and contracts; VIS-PRO-001 is a proposed review ID.

## 1. Composition contract
One shared primitive per component family. Independent axes:
- intent: primary, success, danger, warning, info, neutral; thematic accents only via universe tokens.
- treatment: gradient, soft, outline, ghost; size and icon placement independent.
- glow: none, soft, medium, strong; default soft selectively on primary/selected; strong review only.
- state: idle, hover, pressed, focused, selected, loading, disabled; do not conflate focus, selection and progress.
- progress: none, bottom, fill, outline (static outline + bottom bar), perimeter. Perimeter aliases outline-reveal and outline-drain express opposite directions, not separate renderers.
- semantic progress value is visible fraction 0..100, clamped; direction increasing/decreasing belongs to owner, not an additional inversion in renderer. At 0 no active stroke; 100 complete. Optional countdown is separately provided as remainingSeconds. No fabricated percent or seconds.

Conceptual TypeScript (adapt to existing contracts):
```ts
type ProgressVisual = {
  appearance: 'bottom' | 'fill' | 'outline' | 'perimeter';
  value: number;
  direction: 'increasing' | 'decreasing';
  remainingSeconds?: number;
  track?: 'none' | 'subtle';
};
```
A presentational component receives progress, does not run its own timer or execute business actions on completion. Button continues to use native button semantics and accessible name. For standalone progress status use appropriate progressbar semantics, not a nested interactive control. Never announce every frame.

## 2. Perimeter geometry and styling
Default track none, transparent reserved border so dimensions remain stable. Optional subtle track only by explicit variant; user requested truly borderless start/end. Draw a single closed rounded-rectangle SVG path with pathLength=100; begin at top center and proceed clockwise. Use actual measured dimensions (ResizeObserver or equivalent) with inset for 2px stroke, corner geometry matching component radius. No aspect-ratio stretching, no independent edge segments, no duplicated corners. Gradient follows global color coordinates; SVG gradient IDs unique per instance. Layer pointer-events:none, aria-hidden, not focusable; text and focus ring independent. Render active fraction as stroke-dasharray "${p} ${100-p}", explicit hide at p=0 and solid closed stroke at p=100; never draw a residual dot. Use clamped visible fraction only once. Glow follows active stroke, not the complete invisible outline. No perpetual animation or color-only signaling. Reduced motion discrete updates. Preserve 48px target and stable layout even when no stroke. No clipping/overflow on small widths.
- Reveal: p=elapsed/total*100, starts at 0, forms border up to 100.
- Drain: p=remaining/total*100, starts at 100, consumes border down to 0.
- Direction and start point can be extended only after review; do not introduce unneeded knobs.

## 3. Ownership and lifecycle
| Interaction | Progress | Owner / completion |
|---|---|---|
| Skip intro / recap | perimeter drain or bottom | actual valid media markers; expiry hides; only explicit click skips |
| Next episode | drain | current playback + preference + authorization; cancel stops auto-next; no unauthorized transition |
| Transient player menu | drain | inactivity; pause on focus/interaction, reset on activity; Escape restores focus |
| Hold to confirm | reveal | explicit hold; cancel on release, blur, pointer cancel, lost capture, visibility loss, route change; accessible click alternative |
| Undo window | drain | explicit undo before expiry; original action governed by its own confirmation |
| Real loading/upload | reveal or bottom | actual known completion; otherwise indeterminate |
| OTP resend | drain | verified server cooldown; no local clock bypass |
All playback actions and their overlays remain within video surface. Playlist can be outside, independent. No time-limited ordinary navigation, critical dialogs or forms. No automatic destructive execution, purchasing, authorization bypass or hidden side effects. Demo intervals 5/8/12s, hold 2s; not production business defaults.

## 4. Engineering and test gates
- Reuse theme tokens and shared progress renderer across button and transient menu; use bounded clock/actual media position, cleanup at unmount, stable IDs, no per-frame React tree-wide render or animation on offscreen shelves. Background tab handling explicit. No extra runtime dependency unless justified.
- Preserve all previously approved visual constraints (glow, gradient, nine palette tones, badges, accessibility, state matrix). Badge is informational; do not turn it into timed button by default.
- Geometry fixtures at 0/25/50/75/100, both directions and all tones, no stray stroke at zero, no distortion at 320/360/390/430/768/1280, long labels, 200% zoom, reduced motion, keyboard and touch. Verify fill mode switch, unique gradient IDs and independent focus visibility. Compare same progress values deterministically; no timing-sensitive screenshot baseline.
- Timer scenarios independently test expire/manual click/cancel, opt-in auto-next, pause/reset of menu, hold cancel + accessible alternative. No skip/weakening checks to pass CI. Actual product tests for seek/pause/rate/buffering and rights; gallery tests are not proof of real media integration.
- Attach screenshots, commit SHA, test run and outstanding deviations. User review before adopting design into canonical application.

## 5. Codex handoff
Fetch `origin/design/hana-interactive-prototypes`; read this protocol, related specification and HTML labs using git show or separate worktree. Inspect current app and any ongoing local work. Reconcile accepted design direction with canonical registry via a scoped PR, not bulk copying HTML or merging historical branch. Map tasks to VIS-087-02 (shared primitive), VIS-087-04 (transient menu), VIS-087-07 (player), VIS-087-08 (evidence). Implement small changes with required tests and no unrelated features. Record conflicts and propose resolution; don't silently override existing contracts. No direct deploy or production changes.

## 6. Evidence
Previous timed gallery run [49391905462](https://github.com/delmacy/hana-media-system/actions/runs/49391905462) failed because two independently started countdowns were asserted as expiring together. Earlier galleries passed. New test independently awaits each expiry within a bound, preserves the expected status, and adds perimeter endpoint and mode checks. HTML syntax verified. New run must be checked before asserting pass; visual acceptance and actual app integration remain pending.
