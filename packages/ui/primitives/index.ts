import { createElement, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "icon" | "destructive";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  pending?: boolean;
};

/** BTN-001–BTN-005. Native button semantics are preserved for keyboard and forms. */
export function Button({ variant = "primary", pending = false, disabled = false, type = "button", className = "", children, ...props }: ButtonProps) {
  return createElement("button", {
    ...props,
    type,
    className: ["hana-button", `hana-button--${variant}`, className].filter(Boolean).join(" "),
    disabled: disabled || pending,
    "aria-busy": pending || undefined,
  },
  pending ? createElement("span", { className: "hana-button__spinner", "aria-hidden": true }) : null,
  createElement("span", { className: "hana-button__label" }, children));
}

export type IconButtonProps = Omit<ButtonProps, "variant" | "aria-label"> & { "aria-label": string };

/** BTN-004 requires a name because icon-only controls have no visible text. */
export function IconButton(props: IconButtonProps) {
  return createElement(Button, { ...props, variant: "icon" });
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "id"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
};

function fieldDescriptionIds(id: string, hint?: string, error?: string) {
  return [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
}

function renderField(props: FieldProps, type: InputHTMLAttributes<HTMLInputElement>["type"]) {
  const { id, label, hint, error, className = "", ...inputProps } = props;
  const descriptionIds = fieldDescriptionIds(id, hint, error);
  return createElement("div", { className: "hana-field" },
    createElement("label", { className: "hana-field__label", htmlFor: id }, label),
    createElement("input", {
      ...inputProps,
      id,
      type,
      className: ["hana-input", className].filter(Boolean).join(" "),
      "aria-invalid": error ? true : undefined,
      "aria-describedby": descriptionIds,
    }),
    hint ? createElement("span", { id: `${id}-hint`, className: "hana-field__hint" }, hint) : null,
    error ? createElement("span", { id: `${id}-error`, className: "hana-field__error" }, error) : null,
  );
}

/** INP-001: labelled text entry with optional hint and validation feedback. */
export function TextInput(props: FieldProps) {
  return renderField(props, "text");
}

/** INP-002: search entry. Submission and clearing remain native form behavior. */
export function SearchInput(props: FieldProps) {
  return renderField(props, "search");
}

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children?: ReactNode;
};

/** INP-003: native select keeps platform keyboard and assistive technology behavior. */
export function Select({ id, label, hint, error, className = "", children, ...props }: SelectProps) {
  const descriptionIds = fieldDescriptionIds(id, hint, error);
  return createElement("div", { className: "hana-field" },
    createElement("label", { className: "hana-field__label", htmlFor: id }, label),
    createElement("select", {
      ...props,
      id,
      className: ["hana-input", className].filter(Boolean).join(" "),
      "aria-invalid": error ? true : undefined,
      "aria-describedby": descriptionIds,
    }, children),
    hint ? createElement("span", { id: `${id}-hint`, className: "hana-field__hint" }, hint) : null,
    error ? createElement("span", { id: `${id}-error`, className: "hana-field__error" }, error) : null,
  );
}

type ChoiceProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "id"> & {
  id: string;
  label: string;
  hint?: string;
};

function renderChoice({ id, label, hint, className = "", ...props }: ChoiceProps, type: "checkbox" | "radio" | "switch") {
  return createElement("label", { className: ["hana-choice", `hana-choice--${type}`].join(" "), htmlFor: id },
    createElement("input", {
      ...props,
      id,
      type: type === "switch" ? "checkbox" : type,
      role: type === "switch" ? "switch" : undefined,
      className: ["hana-choice__control", className].filter(Boolean).join(" "),
      "aria-describedby": hint ? `${id}-hint` : undefined,
    }),
    createElement("span", { className: "hana-choice__label" }, label),
    hint ? createElement("span", { id: `${id}-hint`, className: "hana-field__hint" }, hint) : null,
  );
}

/** INP-004 */
export function Checkbox(props: ChoiceProps) { return renderChoice(props, "checkbox"); }
/** INP-005 */
export function Radio(props: ChoiceProps) { return renderChoice(props, "radio"); }
/** INP-006 */
export function Switch(props: ChoiceProps) { return renderChoice(props, "switch"); }

export type FeedbackTone = "success" | "info" | "warning" | "error";

/** ELM-014 base feedback: status is polite; blocking errors are announced assertively. */
export function FeedbackMessage({ tone, children }: { tone: FeedbackTone; children?: ReactNode }) {
  const urgent = tone === "error";
  const toneLabels: Record<FeedbackTone, string> = {
    success: "Sucesso",
    info: "Informação",
    warning: "Aviso",
    error: "Erro",
  };
  const toneMarks: Record<FeedbackTone, string> = { success: "✓", info: "i", warning: "!", error: "×" };
  return createElement("div", {
    className: `hana-feedback hana-feedback--${tone}`,
    role: urgent ? "alert" : "status",
    "aria-live": urgent ? "assertive" : "polite",
  },
  createElement("span", { className: "hana-visually-hidden" }, `${toneLabels[tone]}: `),
  createElement("span", { className: "hana-feedback__mark", "aria-hidden": true }, toneMarks[tone]),
  children);
}
