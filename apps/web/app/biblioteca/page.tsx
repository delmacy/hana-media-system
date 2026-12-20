import { CinemaRoute, type Query } from "../../features/cinema/server";
import { notFound, redirect } from "next/navigation";

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  if (process.env.HANA_CLASSIC_PREVIEW === "1" && process.env.NODE_ENV === "development") {
    redirect("/dev/biblioteca");
  }
  return <CinemaRoute parts={["biblioteca"]} query={await searchParams} />;
}
