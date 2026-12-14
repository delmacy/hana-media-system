import { createElement as h, type ReactNode } from "react";
import { Clapperboard, House, Library, Search, type LucideIcon } from "lucide-react";
import { getActiveDestination, type ConsumerDestination } from "@hana/ui/navigation-context";

type ConsumerNavItem = ConsumerDestination & { icon: LucideIcon };

const destinations: readonly ConsumerNavItem[] = [
  { id: "home", label: "Início", href: "/", icon: House },
  { id: "catalog", label: "Catálogo", href: "/catalogo/doramas", icon: Clapperboard },
  { id: "search", label: "Buscar", href: "/buscar", icon: Search },
  { id: "library", label: "Meu HANA", href: "/biblioteca", icon: Library },
];

/** TPL-001: one responsive navigation for the approved Home, catalog, search and library destinations. */
export function ConsumerShell({ pathname, children }: { pathname: string; children?: ReactNode }) {
  const active = getActiveDestination(pathname, destinations);
  return h("div", { className: "hana-consumer-shell", "data-universe": "doramas" },
    h("header", { className: "hana-app-header" },
      h("a", { className: "hana-app-header__brand", href: "/", "aria-label": "HANA — Início" }, "HANA"),
      h("nav", { className: "hana-bottom-navigation", "aria-label": "Navegação principal" },
        destinations.map(({ id, label, href, icon: Icon }) => h("a", {
          key: id,
          href,
          "aria-label": label,
          "aria-current": active?.id === id ? "page" : undefined,
          className: active?.id === id ? "is-active" : undefined,
        },
        h(Icon, { size: 20, strokeWidth: 1.8, "aria-hidden": true, focusable: false }),
        h("span", { className: "hana-bottom-navigation__label" }, label),
        )),
      ),
    ),
    h("div", { className: "hana-consumer-shell__content" }, children),
  );
}
