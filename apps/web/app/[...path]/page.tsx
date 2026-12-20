import { CinemaRoute, type Query } from "../../features/cinema/server";

export default async function Page({params,searchParams}: {params: Promise<{path:string[]}>; searchParams: Promise<Query>}) {
  return <CinemaRoute parts={(await params).path} query={await searchParams} />;
}
