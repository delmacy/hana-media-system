import { notFound } from "next/navigation";
import { ComponentGallery } from "@hana/ui/gallery";
import "@hana/ui/gallery.css";

export const metadata = { title: "Component Gallery · HANA" };
export const dynamic = "force-dynamic";

export default function ComponentGalleryPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <ComponentGallery />;
}
