import type { Metadata } from "next";

export const metadata: Metadata = { title: "HANA Media System", description: "Foundation workspace" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
