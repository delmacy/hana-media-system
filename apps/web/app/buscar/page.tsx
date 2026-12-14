import { notFound, redirect } from "next/navigation";

/** Route alias for the development preview; production search remains unimplemented. */
export default function SearchPreviewAlias() {
  if (process.env.NODE_ENV !== "development") notFound();
  redirect("/dev/buscar");
}
