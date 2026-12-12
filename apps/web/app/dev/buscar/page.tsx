import { notFound } from "next/navigation";
import { parseSearchQuery } from "../../../features/search/search-model";
import { SearchExperience } from "../../../features/search/search-experience";

export const dynamic = "force-dynamic";
export const metadata = { title: "Buscar obras · HANA", robots: { index: false, follow: false } };

export default async function DevelopmentSearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const params = await searchParams;
  const query = typeof params.q === "string" ? parseSearchQuery(`?q=${encodeURIComponent(params.q)}`) : "";
  return <SearchExperience initialQuery={query} />;
}
