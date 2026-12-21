import { headers } from "next/headers";
import { operatorHost } from "../../features/identity/gateway";
import { notFound } from "next/navigation";

export default async function OperatorLogin(){
  if(!operatorHost((await headers()).get("host")) || !process.env.HANA_IDENTITY_API_URL)notFound();
  const { OperationsConsole }=await import("../../features/cinema/admin/console");
  return <OperationsConsole index={0} persistentCatalog={process.env.HANA_PERSISTENT_ADMIN==="1"}/>;
}
export const dynamic="force-dynamic";
