import type { Metadata } from "next";
import "./tailwind.css";
import "@hana/ui/tokens.css";
import "@hana/ui/primitives.css";
import "@hana/ui/consumer-shell.css";
import "@hana/ui/admin-shell.css";
import "@hana/ui/immersive-shell.css";
import "../features/cinema/cinema.css";
import "@hana/ui/cards.css";
import "../features/catalog/catalog.css";
import "../features/work-hub/work-hub.css";
import "../features/playback/playback.css";
import "../features/search/search.css";
import "../features/library/library.css";

export const metadata: Metadata = { title: "HANA Media System", description: "Doramas, histórias e episódios no HANA" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR" data-universe="doramas"><body>{children}</body></html>;
}
