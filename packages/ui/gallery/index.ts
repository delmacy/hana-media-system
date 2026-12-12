"use client";

import { createElement as h, useState } from "react";
import { Button, Checkbox, FeedbackMessage, IconButton, Radio, SearchInput, Select, Switch, TextInput } from "@hana/ui/primitives";
import { AdminShell } from "@hana/ui/admin-shell";
import { ContentShelf, EpisodeCard, ResumeCard, WorkCard } from "@hana/ui/cards";

const previewAdminNavigation = [
  { id: "works", label: "Obras", href: "/admin/obras" },
  { id: "ingestion", label: "Ingestão", href: "/admin/ingestao" },
  { id: "operations", label: "Operação", href: "/admin/operacao" },
];

function fieldExamples(prefix: string) {
  return h("div", { className: "hana-gallery__field-grid" },
    h(TextInput, { id: `${prefix}-name`, label: "Nome", hint: "Campo de texto padrão" }),
    h(TextInput, { id: `${prefix}-invalid`, label: "E-mail", value: "email inválido", error: "Informe um endereço válido", readOnly: true }),
    h(SearchInput, { id: `${prefix}-search`, label: "Buscar catálogo", placeholder: "Título ou pessoa" }),
    h(Select, { id: `${prefix}-country`, label: "País" }, h("option", { value: "jp" }, "Japão"), h("option", { value: "kr" }, "Coreia do Sul")),
  );
}

function controlExamples(prefix: string) {
  return h("div", { className: "hana-gallery__choice-grid" },
    h(Checkbox, { id: `${prefix}-checkbox`, label: "Lembrar seleção" }),
    h(Radio, { id: `${prefix}-radio`, name: `${prefix}-plan`, label: "Plano mensal", defaultChecked: true }),
    h(Switch, { id: `${prefix}-switch`, label: "Notificações", defaultChecked: true }),
  );
}

function buttonExamples(onExampleAction: (label: string) => void) {
  return h("div", { className: "hana-gallery__button-grid" },
    h(Button, { variant: "primary", onClick: () => onExampleAction("BTN-001") }, "BTN-001 Primário"),
    h(Button, { variant: "secondary", onClick: () => onExampleAction("BTN-002") }, "BTN-002 Secundário"),
    h(Button, { variant: "ghost", onClick: () => onExampleAction("BTN-003") }, "BTN-003 Ghost"),
    h(IconButton, { "aria-label": "Exemplo de ação de ícone", onClick: () => onExampleAction("BTN-004") }, "♡"),
    h(Button, { variant: "destructive", onClick: () => onExampleAction("BTN-005") }, "BTN-005 Destrutivo"),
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

function viewportSample(name: string, width: number, className: string, onExampleAction: (label: string) => void) {
  return h("section", {
    className: `hana-gallery__viewport ${className}`,
    "aria-labelledby": `gallery-viewport-${name}`,
    "data-viewport": `${width}px`,
  },
    h("h2", { id: `gallery-viewport-${name}` }, `${name} · ${width}px`),
    h("p", { className: "hana-gallery__hint" }, "Exemplo redimensionável para inspeção de layout e toque."),
    buttonExamples(onExampleAction), fieldExamples(`gallery-${name.toLowerCase()}`), controlExamples(`gallery-${name.toLowerCase()}`), compositionExamples(),
  );
}

function cardExamples(onExampleAction: (label: string) => void) {
  const fixtureWorks = [
    { id: "fixture-work-a", title: "Fixture: Obra de exemplo A" },
    { id: "fixture-work-b", title: "Fixture: Obra de exemplo B" },
  ];
  return h("section", { className: "hana-gallery__cards", "aria-labelledby": "gallery-cards-heading" },
    h("h2", { id: "gallery-cards-heading" }, "Cards e prateleira · fixtures sintéticas"),
    h("div", { className: "hana-gallery__card-grid" },
      h(WorkCard, { workId: "fixture-work", title: "Fixture sintética — obra demonstrativa", metadata: ["Japão", "2026"], status: "Prévia", variant: "poster", onSelect: () => onExampleAction("CARD-001 seleção"), onSave: (_id, saved) => onExampleAction(saved ? "CARD-001 salvo (prévia)" : "CARD-001 removido (prévia)") }),
      h(EpisodeCard, { episodeId: "fixture-episode", number: 1, title: "Fixture sintética — episódio demonstrativo", durationLabel: "24 min", status: "available", progressPercent: 35, onPlay: () => onExampleAction("CARD-002 solicitar reprodução (prévia)") }),
      h(ResumeCard, { workId: "fixture-work", episodeId: "fixture-episode", title: "Fixture sintética — continuar", episodeLabel: "Episódio 1", positionSeconds: 450, durationSeconds: 1440, onResume: () => onExampleAction("CARD-003 retomar (prévia)") }),
    ),
    ContentShelf({
      shelfId: "gallery-synthetic-fixtures",
      title: "BLK-004 · Prateleira demonstrativa",
      items: fixtureWorks,
      getKey: (work: typeof fixtureWorks[number]) => work.id,
      layout: "carousel",
      renderItem: (work: typeof fixtureWorks[number]) => h(WorkCard, { workId: work.id, title: work.title, variant: "carousel", onSelect: () => onExampleAction(`${work.id} aberto na prévia`) }),
    }),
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
  const [lastAction, setLastAction] = useState("Nenhuma ação de prévia acionada.");
  const onExampleAction = (label: string) => setLastAction(`${label}: nenhuma operação externa foi executada.`);
  return h("main", { className: "hana-gallery" },
    h("header", { className: "hana-gallery__header" },
      h("p", { className: "hana-gallery__eyebrow" }, "HANA Design System · CMP-001"),
      h("h1", null, "Component Gallery"),
      h("p", null, "Prévia local de variantes e estados registrados. Use Tab para inspecionar o foco; os controles preservam o comportamento nativo do navegador."),
      h("p", { "aria-live": "polite" }, lastAction),
    ),
    h("section", { className: "hana-gallery__catalog", "aria-labelledby": "gallery-catalog-heading" },
      h("h2", { id: "gallery-catalog-heading" }, "Componentes disponíveis"),
      h("p", null, "BTN-001–005 · INP-001–006 · ELM-014 (base de mensagem; ciclo completo de toast ainda não implementado). Cards e blocos elaborados serão adicionados à galeria quando suas fontes forem implementadas nos pacotes dependentes."),
    ),
    h("div", { className: "hana-gallery__viewports", "aria-label": "Amostras de viewport" },
      viewportSample("Mobile", 360, "hana-gallery__viewport--mobile", onExampleAction),
      viewportSample("Tablet", 768, "hana-gallery__viewport--tablet", onExampleAction),
      viewportSample("Desktop", 1280, "hana-gallery__viewport--desktop", onExampleAction),
    ),
    cardExamples(onExampleAction),
    adminShellExample(),
  );
}
