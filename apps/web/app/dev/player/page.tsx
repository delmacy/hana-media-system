import { notFound } from "next/navigation";
import { UniversalPlayer } from "../../../features/playback/universal-player";

export const metadata = { title: "Player de desenvolvimento · HANA", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function DevelopmentPlayerPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <UniversalPlayer />;
}
