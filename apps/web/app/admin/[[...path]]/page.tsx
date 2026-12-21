import { notFound } from "next/navigation";

export default async function Editorial({params,searchParams}:{params:Promise<{path?:string[]}>;searchParams:Promise<{preview?:string}>}) {
  const path=(await params).path||[];
  const preview=(await searchParams).preview==="1"&&process.env.NODE_ENV==="development";
  if(process.env.HANA_PERSISTENT_ADMIN==="1"&&!preview){
    const {PersistentStudio}=await import("../../../features/cinema/admin/persistent-studio");
    const {section}=await import("../../../features/cinema/admin/desk");
    const index=section(path);if(index<0)notFound();
    return <PersistentStudio key={path.join("/")} index={index} workId={index===3?path[1]:undefined}/>;
  }
  if(process.env.NODE_ENV !== "development" || process.env.HANA_LIVE_CATALOG === "1") notFound();
  const {section}=await import("../../../features/cinema/admin/desk");
  const {Studio}=await import("../../../features/cinema/admin/studio");
  const {demoWorks}=await import("../../../features/cinema/demo");
  const index=section(path);
  if(index<0)notFound();
  return <Studio key={path.join("/")} index={index} slug={path[1]} works={demoWorks()}/>;
}
