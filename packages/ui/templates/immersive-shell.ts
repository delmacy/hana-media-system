import { createElement as h, type ReactNode, type SyntheticEvent } from "react";

/** TPL-003 shared shell for immersive work and playback views. */
export function ImmersiveShell({ title, backHref, onBack, children }: { title: string; backHref: string; onBack?: () => void; children?: ReactNode }) {
  return h("div", { className: "hana-immersive-shell" },
    h("header", { className: "hana-immersive-shell__header" },
      h("a", { href: backHref, onClick: (event: SyntheticEvent<HTMLAnchorElement>) => { if (onBack) { event.preventDefault(); onBack(); } }, "aria-label": "Voltar à origem" }, "← Voltar"),
      h("span", { className: "hana-immersive-shell__title" }, title),
      h("a", { className: "hana-immersive-shell__brand", href: "/", "aria-label": "HANA — início" }, "HANA"),
    ),
    h("main", { className: "hana-immersive-shell__content", "aria-label": title }, children),
  );
}
