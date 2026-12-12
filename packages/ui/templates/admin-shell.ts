import { createElement as h, type ReactNode } from "react";
import { getActiveDestination, type ConsumerDestination } from "@hana/ui/navigation-context";

export type AdminNavigationItem = ConsumerDestination;
export type AdminBreadcrumb = { label: string; href?: string };

/** TPL-002: structural template only; authorization and role filtering belong to its server consumer. */
export function AdminShell({
  pathname,
  title,
  navigation,
  breadcrumbs = [],
  actions,
  pageActions,
  account,
  children,
}: {
  pathname: string;
  title: string;
  navigation: readonly AdminNavigationItem[];
  breadcrumbs?: readonly AdminBreadcrumb[];
  actions?: ReactNode;
  pageActions?: ReactNode;
  account?: ReactNode;
  children?: ReactNode;
}) {
  const active = getActiveDestination(pathname, navigation);
  return h("div", { className: "hana-admin-shell" },
    h("header", { className: "hana-admin-header" },
      h("a", { className: "hana-admin-header__brand", href: "/admin", "aria-label": "HANA — Administração" }, "HANA"),
      h("div", { className: "hana-admin-header__title" }, "Operações"),
      h("div", { className: "hana-admin-header__actions" }, actions),
      account ? h("div", { className: "hana-admin-header__account" }, account) : null,
    ),
    h("div", { className: "hana-admin-layout" },
      h("nav", { className: "hana-admin-nav", "aria-label": "Navegação administrativa" },
        navigation.map(({ id, label, href }) => h("a", {
          key: id,
          href,
          "aria-current": active?.id === id ? "page" : undefined,
          className: active?.id === id ? "is-active" : undefined,
        }, label)),
      ),
      h("main", { className: "hana-admin-main", "aria-labelledby": "hana-admin-page-title" },
        breadcrumbs.length > 0 ? h("nav", { "aria-label": "Caminho" },
          h("ol", { className: "hana-admin-breadcrumbs" }, breadcrumbs.map(({ label, href }, index) => h("li", { key: `${label}-${index}` },
            href && index < breadcrumbs.length - 1 ? h("a", { href }, label) : h("span", { "aria-current": index === breadcrumbs.length - 1 ? "page" : undefined }, label),
          ))),
        ) : null,
        h("div", { className: "hana-admin-main__heading" },
          h("h1", { id: "hana-admin-page-title" }, title),
          pageActions ? h("div", { className: "hana-admin-main__actions" }, pageActions) : null,
        ),
        children,
      ),
    ),
  );
}
