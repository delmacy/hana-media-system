import { notFound } from "next/navigation";

export default async function OperatorLogin(){
  if(process.env.HANA_OPERATIONS_ENABLED!=="1" || !process.env.HANA_IDENTITY_API_URL)notFound();
  const { OperationsConsole }=await import("../../features/cinema/admin/console");
  return <OperationsConsole index={0} persistentCatalog={process.env.HANA_PERSISTENT_ADMIN==="1"}/>;
}
export const dynamic="force-dynamic";
