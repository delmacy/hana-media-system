import { notFound, redirect } from "next/navigation";

/** Route alias for the development preview; production library remains unimplemented. */
export default function LibraryPreviewAlias() {
  if (process.env.NODE_ENV !== "development") notFound();
  redirect("/dev/biblioteca");
}
