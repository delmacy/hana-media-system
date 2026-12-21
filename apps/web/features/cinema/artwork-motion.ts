import { useEffect, useRef } from "react";

// Match the Pages artwork layers. Captions, controls and hit areas remain fixed.
export function useArtworkMotion() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const fine = matchMedia("(hover:hover) and (pointer:fine)");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const targets = "#v2 .vface,#v2 .vhero";
    let frame = 0;
    let pointed: HTMLElement | null = null;
    const leave = () => {
      pointed?.removeAttribute("data-art-hover");
      pointed?.style.removeProperty("--hana-hover-x");
      pointed?.style.removeProperty("--hana-hover-y");
      pointed = null;
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !fine.matches || reduced.matches || event.buttons) return;
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(targets) : null;
      if (target !== pointed) { leave(); pointed = target; }
      if (!pointed) return;
      const box = pointed.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const axis = (n: number) => (Math.max(-1, Math.min(1, 1 - 2 * n)) * 100).toFixed(2) + "%";
      pointed.setAttribute("data-art-hover", "");
      pointed.style.setProperty("--hana-hover-x", axis((event.clientX - box.left) / box.width));
      pointed.style.setProperty("--hana-hover-y", axis((event.clientY - box.top) / box.height));
    };
    const out = (event: PointerEvent) => {
      if (!(event.relatedTarget instanceof Node) || !pointed?.contains(event.relatedTarget)) leave();
    };
    const draw = () => {
      frame = 0;
      if (reduced.matches) return;
      const writes: [HTMLElement, string, string][] = [];
      for (const cover of root.querySelectorAll<HTMLElement>(targets)) {
        const r = cover.getBoundingClientRect();
        if (!r.width || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
        const rail = cover.closest(".vtrack:not(.vlist,.vgrid)");
        const list = cover.closest(".vlist");
        const offset = (innerHeight - r.top - r.bottom) / 2;
        let vertical = offset * 2 / (innerHeight + r.height), horizontal = 0;
        if (fine.matches) vertical = Math.tanh(offset / (list ? r.height * .60 : Math.max(r.height * .95, innerHeight * .15)));
        else if (list) vertical = Math.tanh(offset / Math.max(r.height * .82, innerHeight * .12));
        if (rail) {
          const box = rail.getBoundingClientRect();
          if (r.right < box.left || r.left > box.right) continue;
          horizontal = (box.left + box.right - r.left - r.right) / (box.width + r.width);
          if (fine.matches) horizontal = Math.tanh(horizontal * 2.1);
        }
        writes.push([cover, "--hana-base-y", (vertical * (rail ? 10 : list ? 16 : 15)).toFixed(2) + "%"],
          [cover, "--hana-base-x", (horizontal * 16).toFixed(2) + "%"],
          [cover, "--travel", ((rail ? horizontal : vertical) * 22).toFixed(2) + "%"]);
      }
      for (const [element, key, value] of writes) element.style.setProperty(key, value);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const change = () => { leave(); schedule(); };
    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerout", out);
    root.addEventListener("pointerleave", leave);
    root.addEventListener("pointercancel", leave);
    root.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("blur", leave);
    fine.addEventListener("change", change);
    reduced.addEventListener("change", change);
    const observer = new MutationObserver(schedule);
    observer.observe(root, { childList: true, subtree: true });
    schedule();
    return () => {
      cancelAnimationFrame(frame); observer.disconnect(); leave();
      root.removeEventListener("pointermove", move); root.removeEventListener("pointerout", out);
      root.removeEventListener("pointerleave", leave); root.removeEventListener("pointercancel", leave);
      root.removeEventListener("scroll", schedule, true); window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule); window.removeEventListener("blur", leave);
      fine.removeEventListener("change", change); reduced.removeEventListener("change", change);
    };
  }, []);
  return ref;
}
