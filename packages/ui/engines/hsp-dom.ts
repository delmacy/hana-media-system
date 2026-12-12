import { calculateHspTransform } from "@hana/ui/hsp";

type HspRegistration = { frame: HTMLElement; image: HTMLImageElement; scale: number; visible: boolean };
type HspMeasurement = { registration: HspRegistration; width: number; height: number; x: number; y: number; transform: ReturnType<typeof calculateHspTransform> };

const registrations = new Set<HspRegistration>();
let intersectionObserver: IntersectionObserver | undefined;
let resizeObserver: ResizeObserver | undefined;
let motionPreference: MediaQueryList | undefined;
let frameRequest: number | null = null;

function updateVisibleArtwork() {
  frameRequest = null;
  const visible = [...registrations].filter((registration) => registration.visible && registration.image.complete && registration.image.naturalWidth > 0);
  const measurements: HspMeasurement[] = visible.flatMap((registration) => {
    const { frame, image, scale } = registration;
    const bounds = frame.getBoundingClientRect();
    const width = frame.clientWidth;
    const height = frame.clientHeight;
    if (width <= 0 || height <= 0) return [];
    const x = (window.innerWidth - bounds.left) / (window.innerWidth + bounds.width);
    const y = (window.innerHeight - bounds.top) / (window.innerHeight + bounds.height);
    return [{ registration, width, height, x, y, transform: calculateHspTransform({
      progressX: x,
      progressY: y,
      imageWidth: image.naturalWidth,
      imageHeight: image.naturalHeight,
      containerWidth: width,
      containerHeight: height,
      scale,
      reducedMotion: motionPreference?.matches ?? true,
    }) }];
  });

  // Read all rectangles first; then write all transforms to avoid per-card layout thrashing.
  for (const { registration, transform } of measurements) {
    const { image } = registration;
    image.style.width = `${transform.renderedWidth}px`;
    image.style.height = `${transform.renderedHeight}px`;
    image.style.transform = `translate3d(${transform.translateX}px, ${transform.translateY}px, 0)`;
    image.dataset.hanaHspActive = "true";
  }
}

function scheduleUpdate() {
  if (registrations.size > 0 && frameRequest === null) frameRequest = window.requestAnimationFrame(updateVisibleArtwork);
}

function initializeObservers() {
  if (!intersectionObserver && typeof IntersectionObserver !== "undefined") {
    intersectionObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const registration = [...registrations].find(({ frame }) => frame === entry.target);
        if (registration) {
          registration.visible = entry.isIntersecting;
          if (!entry.isIntersecting) delete registration.image.dataset.hanaHspActive;
        }
      }
      scheduleUpdate();
    }, { rootMargin: "100px" });
  }
  if (!resizeObserver && typeof ResizeObserver !== "undefined") resizeObserver = new ResizeObserver(scheduleUpdate);
  motionPreference ??= window.matchMedia("(prefers-reduced-motion: reduce)");
}

/** Register an opt-in artwork with one shared observer/rAF scheduler; cleanup removes every listener and observer. */
export function observeHspArtwork(frame: HTMLElement, image: HTMLImageElement, scale: number) {
  const registration: HspRegistration = { frame, image, scale, visible: typeof IntersectionObserver === "undefined" };
  const first = registrations.size === 0;
  initializeObservers();
  registrations.add(registration);
  intersectionObserver?.observe(frame);
  resizeObserver?.observe(frame);
  image.addEventListener("load", scheduleUpdate);
  if (first) {
    window.addEventListener("scroll", scheduleUpdate, { passive: true, capture: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    motionPreference?.addEventListener?.("change", scheduleUpdate);
  }
  scheduleUpdate();

  return () => {
    registrations.delete(registration);
    intersectionObserver?.unobserve(frame);
    resizeObserver?.unobserve(frame);
    image.removeEventListener("load", scheduleUpdate);
    delete image.dataset.hanaHspActive;
    image.style.width = "";
    image.style.height = "";
    image.style.transform = "";
    if (registrations.size === 0) {
      if (frameRequest !== null) window.cancelAnimationFrame(frameRequest);
      frameRequest = null;
      window.removeEventListener("scroll", scheduleUpdate, true);
      window.removeEventListener("resize", scheduleUpdate);
      motionPreference?.removeEventListener?.("change", scheduleUpdate);
      intersectionObserver?.disconnect();
      resizeObserver?.disconnect();
      intersectionObserver = undefined;
      resizeObserver = undefined;
      motionPreference = undefined;
    }
  };
}
