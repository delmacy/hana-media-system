import { CinemaRoute, type Query } from "../features/cinema/server";
import { redirect } from "next/navigation";

export default async function Home({ searchParams }: { searchParams: Promise<Query> }) {
  if (process.env.HANA_CLASSIC_PREVIEW !== "1" || process.env.NODE_ENV !== "development") {
    return <CinemaRoute parts={[]} query={await searchParams} />;
  }
  redirect("/dev/home");
}