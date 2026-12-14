import { notFound } from "next/navigation";
import { ConsumerShell } from "@hana/ui/consumer-shell";
import { LibraryExperience } from "../../../features/library/library-experience";

export const dynamic = "force-dynamic";
export const metadata = { title: "Meu HANA · HANA", robots: { index: false, follow: false } };

export default function DevelopmentLibraryPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <ConsumerShell pathname="/biblioteca">
    <LibraryExperience />
  </ConsumerShell>;
}
