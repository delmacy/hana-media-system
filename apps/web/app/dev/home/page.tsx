import { notFound } from "next/navigation";
import { ConsumerShell } from "@hana/ui/consumer-shell";
import { CatalogExperience } from "../../../features/catalog/catalog-experience";

export const metadata = { title: "Home demonstrativa · HANA" };
export const dynamic = "force-dynamic";

export default function DevelopmentHomePage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <ConsumerShell pathname="/">
    <CatalogExperience mode="home" />
  </ConsumerShell>;
}
