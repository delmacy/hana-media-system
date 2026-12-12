import test from "node:test";
import assert from "node:assert/strict";
import { initialPceState, reducePceState, resolvePceOutsideAction, type PceSelection } from "@hana/ui/pce";
import { calculateHspTransform } from "@hana/ui/hsp";
import { observeHspArtwork } from "@hana/ui/hsp-dom";

const selection = (workId: string, anchorId = `anchor-${workId}`): PceSelection => ({
  workId, shelfId: "shelf-1", anchorId, index: 2, scrollX: 120, scrollY: 450, focusId: "card-action-2",
});

test("ENG-001 keeps one reversible selection and preserves context through Hub return", () => {
  const first = reducePceState(initialPceState, { type: "select", context: selection("work-1") });
  assert.equal(first.selection?.workId, "work-1");
  const replaced = reducePceState(first, { type: "select", context: selection("work-2") });
  assert.equal(replaced.selection?.workId, "work-2");
  const ready = reducePceState(reducePceState(replaced, { type: "preview-start" }), { type: "preview-ready" });
  assert.equal(ready.preview, "ready");
  const hub = reducePceState(ready, { type: "open-hub" });
  assert.equal(hub.destination, "hub");
  assert.equal(hub.preview, "idle");
  const returned = reducePceState(hub, { type: "return-home" });
  assert.deepEqual(returned.selection, selection("work-2"));
  assert.equal(returned.destination, "home");
});

test("ENG-001 ignores media-ready events without selection and reconciles lost anchors", () => {
  assert.deepEqual(reducePceState(initialPceState, { type: "preview-start" }), initialPceState);
  const selected = reducePceState(initialPceState, { type: "select", context: selection("work-1") });
  assert.deepEqual(reducePceState(selected, { type: "reconcile-catalog", availableAnchorIds: ["anchor-work-1"] }), selected);
  const stale = reducePceState(selected, { type: "reconcile-catalog", availableAnchorIds: [] });
  assert.equal(stale.selection, null);
  assert.equal(stale.preview, "idle");
});

test("ENG-001 collapses before returning one original outside action", () => {
  const selected = reducePceState(initialPceState, { type: "select", context: selection("work-1") });
  const originalAction = { type: "navigate", href: "/buscar" };
  const result = resolvePceOutsideAction(selected, originalAction);
  assert.equal(result.nextState.selection, null);
  assert.equal(result.actionToDispatch, originalAction);
});

test("ENG-002 clamps both axes and guarantees image coverage", () => {
  const start = calculateHspTransform({ progressX: 0, progressY: 0, imageWidth: 100, imageHeight: 150, containerWidth: 100, containerHeight: 150, scale: 1.35 });
  assert.deepEqual([start.translateX, start.translateY], [0, 0]);
  assert.ok(start.renderedWidth >= 100 && start.renderedHeight >= 150);

  const end = calculateHspTransform({ progressX: 1, progressY: 1, imageWidth: 100, imageHeight: 150, containerWidth: 100, containerHeight: 150, scale: 1.35 });
  assert.equal(end.translateX, -(end.renderedWidth - 100));
  assert.equal(end.translateY, -(end.renderedHeight - 150));
  assert.equal(calculateHspTransform({ progressX: -1, progressY: 2, imageWidth: 100, imageHeight: 150, containerWidth: 100, containerHeight: 150, scale: 1.35 }).translateX, 0);
});

test("ENG-002 centers the crop for reduced motion and rejects invalid dimensions", () => {
  const centered = calculateHspTransform({ progressX: 0, progressY: 1, imageWidth: 100, imageHeight: 150, containerWidth: 100, containerHeight: 150, scale: 1.35, reducedMotion: true });
  assert.equal(centered.translateX, -(centered.renderedWidth - 100) / 2);
  assert.equal(centered.translateY, -(centered.renderedHeight - 150) / 2);
  assert.throws(() => calculateHspTransform({ progressX: 0, progressY: 0, imageWidth: 0, imageHeight: 150, containerWidth: 100, containerHeight: 150, scale: 1.35 }), RangeError);
});

test("ENG-002 schedules visible artwork once and restores styles and listeners on cleanup", () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  let scheduled: FrameRequestCallback | undefined;
  const listeners = new Map<string, EventListenerOrEventListenerObject>();
  const motionListeners = new Set<EventListenerOrEventListenerObject>();
  const fakeWindow = {
    innerWidth: 1200,
    innerHeight: 800,
    requestAnimationFrame: (callback: FrameRequestCallback) => { scheduled = callback; return 7; },
    cancelAnimationFrame: () => { scheduled = undefined; },
    addEventListener: (name: string, listener: EventListenerOrEventListenerObject) => listeners.set(name, listener),
    removeEventListener: (name: string) => listeners.delete(name),
    matchMedia: () => ({ matches: false, addEventListener: (_name: string, listener: EventListenerOrEventListenerObject) => motionListeners.add(listener), removeEventListener: (_name: string, listener: EventListenerOrEventListenerObject) => motionListeners.delete(listener) }),
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });

  try {
    const frame = {
      clientWidth: 100,
      clientHeight: 150,
      getBoundingClientRect: () => ({ left: 250, top: 120, width: 100, height: 150 }),
    } as unknown as HTMLElement;
    const image = {
      complete: true,
      naturalWidth: 100,
      naturalHeight: 150,
      style: { width: "", height: "", transform: "" },
      dataset: {} as DOMStringMap,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    } as unknown as HTMLImageElement;
    const cleanup = observeHspArtwork(frame, image, 1.35);
    assert.equal(listeners.size, 2);
    assert.equal(motionListeners.size, 1);
    assert.ok(scheduled);
    scheduled?.(16);
    assert.equal(image.style.width, "135px");
    assert.equal(image.dataset.hanaHspActive, "true");

    cleanup();
    assert.equal(listeners.size, 0);
    assert.equal(motionListeners.size, 0);
    assert.equal(image.style.width, "");
    assert.equal(image.style.height, "");
    assert.equal(image.style.transform, "");
    assert.equal(image.dataset.hanaHspActive, undefined);
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
