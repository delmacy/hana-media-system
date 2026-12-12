import { createElement as h, type ReactNode } from "react";
import { getActiveDestination, type ConsumerDestination } from "@hana/ui/navigation-context";

const destinations: readonly ConsumerDestination[] = [
  { id: "home", label: "Início", href: "/" },
  { id: "search", label: "Buscar", href: "/buscar" },
  { id: "library", label: "Meu HANA", href: "/biblioteca" },
];

/** TPL-001 foundation: one published universe; Discovery stays hidden until enabled. */
export function ConsumerShell({ pathname, children }: { pathname: string; children?: ReactNode }) {
  const active = getActiveDestination(pathname, destinations);
  return h("div", { className: "hana-consumer-shell", "data-universe": "doramas" },
    h("header", { className: "hana-app-header" },
      h("a", { className: "hana-app-header__brand", href: "/", "aria-label": "HANA — Início" }, "HANA"),
      h("nav", { className: "hana-app-header__actions", "aria-label": "Atalhos da conta" },
        h("a", { href: "/buscar" }, "Buscar"),
        h("a", { href: "/conta" }, "Conta"),
      ),
    ),
    h("div", { className: "hana-consumer-shell__content" }, children),
    h("nav", { className: "hana-bottom-navigation", "aria-label": "Navegação principal" },
      destinations.map(({ id, label, href }) => h("a", {
        key: id,
        href,
        "aria-current": active?.id === id ? "page" : undefined,
        className: active?.id === id ? "is-active" : undefined,
      }, label)),
    ),
  );
}
