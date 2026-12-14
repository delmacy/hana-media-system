import { notFound, redirect } from "next/navigation";

/** Route alias for the single Doramas development preview; no other universe is exposed. */
export default async function CatalogPreviewAlias({ params }: { params: Promise<{ universe: string }> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { universe } = await params;
  if (universe !== "doramas") notFound();
  redirect("/dev/catalogo");
}
