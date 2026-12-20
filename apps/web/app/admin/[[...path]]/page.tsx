import { cookies,headers } from "next/headers";
import { notFound } from "next/navigation";

export default async function Editorial({params}:{params:Promise<{path?:string[]}>}) {
  if(process.env.HANA_OPERATIONS_ENABLED==="1" && process.env.HANA_IDENTITY_API_URL){
    const {checkOperator,operatorHost}=await import("../../../features/identity/gateway");
    if(!operatorHost((await headers()).get("host")))notFound();
    const {OperationsConsole}=await import("../../../features/cinema/admin/console");
    const path=(await params).path||[];
    const {section}=await import("../../../features/cinema/admin/desk");
    const index=section(path);
    if(index<0)notFound();
    const access=await checkOperator((await cookies()).get("__Host-hana-operator")?.value,path);
    if(!access)notFound();
    return <OperationsConsole key={path.join("/")} index={index} selection={access.selection}/>;
  }
  if(process.env.NODE_ENV !== "development" || process.env.HANA_LIVE_CATALOG === "1" || process.env.HANA_IDENTITY_API_URL) notFound();
  const {section}=await import("../../../features/cinema/admin/desk");
  const {Studio}=await import("../../../features/cinema/admin/studio");
  const {demoWorks}=await import("../../../features/cinema/demo");
  const path=(await params).path||[];
  const index=section(path);
  if(index<0)notFound();
  return <Studio key={path.join("/")} index={index} slug={path[1]} works={demoWorks()}/>;
}
