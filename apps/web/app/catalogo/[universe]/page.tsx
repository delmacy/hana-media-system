import { CinemaRoute, type Query } from "../../../features/cinema/server";
import { notFound, redirect } from "next/navigation";

export default async function Page({ params, searchParams }: { params: Promise<{ universe: string }>; searchParams: Promise<Query> }) {
  const { universe } = await params;
  if (universe !== "doramas") notFound();
  if (process.env.HANA_CLASSIC_PREVIEW === "1" && process.env.NODE_ENV === "development") {
    redirect("/dev/catalogo");
  }
  return <CinemaRoute parts={["catalogo","doramas"]} query={await searchParams} />;
}
