"use client";

import { useRef, useState, type MouseEvent } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import type { CatalogLayout } from "../catalog/catalog-model";
import styles from "./catalog-filter-drawer.module.css";

type CatalogFilterDrawerProps = {
  countries: readonly string[];
  genres: readonly string[];
  country: string;
  genre: string;
  resultCount: number;
  onCountryChange: (country: string) => void;
  onGenreChange: (genre: string) => void;
  onClear: () => void;
  layout?: CatalogLayout;
  onLayoutChange?: (layout: CatalogLayout) => void;
};

const layouts: readonly { value: CatalogLayout; label: string }[] = [
  { value: "carousel", label: "Carrossel" },
  { value: "grid", label: "Grade" },
  { value: "list", label: "Lista" },
];

export function CatalogFilterDrawer({
  countries,
  genres,
  country,
  genre,
  resultCount,
  onCountryChange,
  onGenreChange,
  onClear,
  layout,
  onLayoutChange,
}: CatalogFilterDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const activeCount = Number(country !== "all") + Number(genre !== "all");

  function showFilters() {
    if (dialogRef.current && !dialogRef.current.open) {
      if (typeof dialogRef.current.showModal === "function") dialogRef.current.showModal();
      else dialogRef.current.setAttribute("open", "");
      setOpen(true);
    }
  }

  function closeFilters() {
    if (dialogRef.current?.open) {
      if (typeof dialogRef.current.close === "function") dialogRef.current.close();
      else dialogRef.current.removeAttribute("open");
    }
    setOpen(false);
  }

  function clearFilters() {
    onClear();
  }

  function removeActiveFilter(onChange: (value: string) => void) {
    onChange("all");
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  }

  function closeFromBackdrop(event: MouseEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    if (!dialog || event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeFilters();
  }

  function choices(label: string, values: readonly string[], selected: string, onChange: (value: string) => void) {
    return <fieldset className={styles.group}>
      <legend>{label}</legend>
      <div className={styles.options}>
        {[{ value: "all", label: "Todos" }, ...values.map((value) => ({ value, label: value }))].map((option) => (
          <button key={option.value} type="button" aria-pressed={selected === option.value} onClick={() => onChange(option.value)}>{option.label}</button>
        ))}
      </div>
    </fieldset>;
  }

  return <div className={styles.toolbar}>
    <button
      type="button"
      ref={triggerRef}
      className={styles.trigger}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls="hana-catalog-filter-dialog"
      onClick={showFilters}
    >
      <SlidersHorizontal size={18} aria-hidden="true" />
      <span>Filtros</span>
      {activeCount > 0 && <span className={styles.count} aria-label={`${activeCount} ${activeCount === 1 ? "filtro ativo" : "filtros ativos"}`}>{activeCount}</span>}
    </button>

    {activeCount > 0 && <div className={styles.active} aria-label="Filtros ativos">
      {country !== "all" && <button type="button" aria-label={`Remover filtro País de origem: ${country}`} onClick={() => removeActiveFilter(onCountryChange)}>
        {country}<X size={14} aria-hidden="true" />
      </button>}
      {genre !== "all" && <button type="button" aria-label={`Remover filtro Gênero: ${genre}`} onClick={() => removeActiveFilter(onGenreChange)}>
        {genre}<X size={14} aria-hidden="true" />
      </button>}
    </div>}

    <dialog
      ref={dialogRef}
      id="hana-catalog-filter-dialog"
      className={styles.dialog}
      aria-labelledby="hana-catalog-filter-title"
      onClose={() => setOpen(false)}
      onClick={closeFromBackdrop}
    >
      <div className={styles.panel}>
        <header className={styles.header}>
          <div>
            <p>REFINE OS RESULTADOS</p>
            <h2 id="hana-catalog-filter-title">Filtrar obras</h2>
          </div>
          <button type="button" className={styles.iconButton} aria-label="Fechar filtros" onClick={closeFilters}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className={styles.groups}>
          {choices("País de origem", countries, country, onCountryChange)}
          {choices("Gênero", genres, genre, onGenreChange)}
          {layout && onLayoutChange && <fieldset className={styles.group}>
            <legend>Modo de visualização</legend>
            <div className={styles.options}>
              {layouts.map((option) => <button key={option.value} type="button" aria-pressed={layout === option.value} onClick={() => onLayoutChange(option.value)}>{option.label}</button>)}
            </div>
          </fieldset>}
        </div>

        <footer className={styles.footer}>
          <button type="button" className={styles.clear} onClick={clearFilters}>Limpar filtros</button>
          <button type="button" className={styles.done} onClick={closeFilters}>Ver {resultCount} {resultCount === 1 ? "resultado" : "resultados"}</button>
        </footer>
      </div>
    </dialog>
  </div>;
}
