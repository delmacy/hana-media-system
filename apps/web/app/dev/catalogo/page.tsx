import { notFound } from "next/navigation";
import { ConsumerShell } from "@hana/ui/consumer-shell";
import { CatalogExperience } from "../../../features/catalog/catalog-experience";

export const metadata = { title: "Catálogo demonstrativo · HANA" };
export const dynamic = "force-dynamic";

export default async function DevelopmentCatalogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(key, value);
    else if (Array.isArray(value)) for (const entry of value) query.append(key, entry);
  }
  return <ConsumerShell pathname="/catalogo/doramas">
    <CatalogExperience mode="catalog" initialSearch={`?${query.toString()}`} />
  </ConsumerShell>;
}
