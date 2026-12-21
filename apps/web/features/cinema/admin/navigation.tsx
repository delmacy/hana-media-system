import Link from "next/link";
import { useState } from "react";

const sections = [
  [0, "/admin", "Central"], [1, "/admin/universos", "Universos"],
  [2, "/admin/obras", "Acervo"], [12, "/admin/perfis", "Profissionais e organizações"],
  [5, "/admin/ingestao", "Ingestão"], [6, "/admin/curadoria", "Curadoria"],
  [7, "/admin/comercial", "Comercial"], [8, "/admin/assinaturas", "Assinaturas"],
  [9, "/admin/financeiro", "Financeiro"], [10, "/admin/usuarios", "Usuários"],
  [11, "/admin/operacao", "Operação"],
] as const;

/** TPL-002 / BLK-101 / BLK-102 — local editorial preview. */
export function AdminNavigation({ index }: { index: number }) {
  const [open, setOpen] = useState(false);
  const active = index === 3 || index === 4 ? 2 : index;
  const title = sections.find(([id]) => id === active)?.[2];
  return <aside className="admin-navigation">
    <Link className="admin-brand" href="/admin">HANA <span>Administração</span></Link>
    <p className="admin-preview">Prévia local</p>
    <button className="admin-menu-toggle" aria-expanded={open} aria-controls="admin-menu" onClick={() => setOpen(!open)}>{title} · Menu</button>
    <nav id="admin-menu" data-open={open} aria-label="Navegação administrativa">
      {sections.map(([id, href, label]) => <Link key={id} href={href} aria-current={id === active ? "page" : undefined} onClick={() => setOpen(false)}>{label}</Link>)}
    </nav>
  </aside>;
}
