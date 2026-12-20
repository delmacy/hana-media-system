import { notFound } from "next/navigation";

export default async function Editorial({params}:{params:Promise<{path?:string[]}>}) {
  if(process.env.NODE_ENV !== "development" || process.env.HANA_LIVE_CATALOG === "1" || process.env.HANA_IDENTITY_API_URL) notFound();
  const {section}=await import("../../../features/cinema/admin/desk");
  const {Studio}=await import("../../../features/cinema/admin/studio");
  const {demoWorks}=await import("../../../features/cinema/demo");
  const path=(await params).path||[];
  const index=section(path);
  if(index<0)notFound();
  return <Studio key={path.join("/")} index={index} slug={path[1]} works={demoWorks()}/>;
}
