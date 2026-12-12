import { createElement as h } from "react";
import { Button, Checkbox, FeedbackMessage, IconButton, Radio, SearchInput, Select, Switch, TextInput } from "@hana/ui/primitives";
import { AdminShell } from "@hana/ui/admin-shell";

const previewAdminNavigation = [
  { id: "works", label: "Obras", href: "/admin/obras" },
  { id: "ingestion", label: "Ingestão", href: "/admin/ingestao" },
  { id: "operations", label: "Operação", href: "/admin/operacao" },
];

function fieldExamples() {
  return h("div", { className: "hana-gallery__field-grid" },
    h(TextInput, { id: "gallery-name", label: "Nome", hint: "Campo de texto padrão" }),
    h(TextInput, { id: "gallery-invalid", label: "E-mail", value: "email inválido", error: "Informe um endereço válido", readOnly: true }),
    h(SearchInput, { id: "gallery-search", label: "Buscar catálogo", placeholder: "Título ou pessoa" }),
    h(Select, { id: "gallery-country", label: "País" }, h("option", { value: "jp" }, "Japão"), h("option", { value: "kr" }, "Coreia do Sul")),
  );
}

function controlExamples() {
  return h("div", { className: "hana-gallery__choice-grid" },
    h(Checkbox, { id: "gallery-checkbox", label: "Lembrar seleção" }),
    h(Radio, { id: "gallery-radio", name: "gallery-plan", label: "Plano mensal", defaultChecked: true }),
    h(Switch, { id: "gallery-switch", label: "Notificações", defaultChecked: true }),
  );
}

function buttonExamples() {
  return h("div", { className: "hana-gallery__button-grid" },
    h(Button, { variant: "primary" }, "BTN-001 Primário"),
    h(Button, { variant: "secondary" }, "BTN-002 Secundário"),
    h(Button, { variant: "ghost" }, "BTN-003 Ghost"),
    h(IconButton, { "aria-label": "Salvar item" }, "♡"),
    h(Button, { variant: "destructive" }, "BTN-005 Destrutivo"),
    h(Button, { pending: true }, "Salvando"),
    h(Button, { disabled: true }, "Desabilitado"),
  );
}

function compositionExamples() {
  return h("div", { className: "hana-gallery__feedback-grid" },
    h(FeedbackMessage, { tone: "success" }, "Alterações salvas."),
    h(FeedbackMessage, { tone: "info" }, "Você está vendo uma prévia local."),
    h(FeedbackMessage, { tone: "warning" }, "Revise os dados antes de continuar."),
    h(FeedbackMessage, { tone: "error" }, "Não foi possível concluir a ação."),
  );
}

function viewportSample(name: string, width: number, className: string) {
  return h("section", {
    className: `hana-gallery__viewport ${className}`,
    "aria-labelledby": `gallery-viewport-${name}`,
    "data-viewport": `${width}px`,
  },
    h("h2", { id: `gallery-viewport-${name}` }, `${name} · ${width}px`),
    h("p", { className: "hana-gallery__hint" }, "Exemplo redimensionável para inspeção de layout e toque."),
    buttonExamples(), fieldExamples(), controlExamples(), compositionExamples(),
  );
}

function adminShellExample() {
  return h("section", { "aria-labelledby": "gallery-admin-heading" },
    h("h2", { id: "gallery-admin-heading" }, "TPL-002 · Admin Shell"),
    h(AdminShell, {
      pathname: "/admin/operacao",
      title: "Operação",
      navigation: previewAdminNavigation,
      breadcrumbs: [{ label: "Administração", href: "/admin" }, { label: "Operação" }],
    }, h("p", null, "Prévia estrutural. Dados, ações e permissões são fornecidos pelas features autenticadas.")),
  );
}

/** Development-only component catalogue; production routes guard access. */
export function ComponentGallery() {
  return h("main", { className: "hana-gallery" },
    h("header", { className: "hana-gallery__header" },
      h("p", { className: "hana-gallery__eyebrow" }, "HANA Design System · CMP-001"),
      h("h1", null, "Component Gallery"),
      h("p", null, "Prévia local de variantes e estados registrados. Use Tab para inspecionar o foco; os controles preservam o comportamento nativo do navegador."),
    ),
    h("section", { className: "hana-gallery__catalog", "aria-labelledby": "gallery-catalog-heading" },
      h("h2", { id: "gallery-catalog-heading" }, "Componentes disponíveis"),
      h("p", null, "BTN-001–005 · INP-001–006 · ELM-014 (base de mensagem; ciclo completo de toast ainda não implementado). Cards e blocos elaborados serão adicionados à galeria quando suas fontes forem implementadas nos pacotes dependentes."),
    ),
    h("div", { className: "hana-gallery__viewports", "aria-label": "Amostras de viewport" },
      viewportSample("Mobile", 360, "hana-gallery__viewport--mobile"),
      viewportSample("Tablet", 768, "hana-gallery__viewport--tablet"),
      viewportSample("Desktop", 1280, "hana-gallery__viewport--desktop"),
    ),
    adminShellExample(),
  );
}
