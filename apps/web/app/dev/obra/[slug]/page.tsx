import { notFound } from "next/navigation";
import { getWorkHubFixture, getSafeWorkHubReturnPath, canOpenFixturePlayback } from "../../../../features/work-hub/work-hub-model.ts";
import { WorkHubExperience } from "../../../../features/work-hub/work-hub-experience";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const work = getWorkHubFixture(slug);
  return { title: work ? `${work.work.title} · HANA` : "Obra não encontrada · HANA", robots: { index: false, follow: false } };
}

export default async function DevelopmentWorkHubPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (process.env.NODE_ENV !== "development") notFound();
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const work = getWorkHubFixture(slug);
  if (!work) notFound();
  const returnTo = typeof query.returnTo === "string" ? query.returnTo : undefined;
  const backHref = getSafeWorkHubReturnPath(returnTo);
  return <WorkHubExperience work={work} backHref={backHref} canPlay={canOpenFixturePlayback(work)} />;
}
