import {cookies,headers} from "next/headers";
import {notFound,redirect} from "next/navigation";
import {safeDestination} from "../../features/cinema/model";

export const dynamic="force-dynamic";
// A channel link carries navigation only. The destination still checks the consumer session.
export default async function WhatsAppEntry({searchParams}:{searchParams:Promise<{voltar?:string|string[]}>}){
  const client=process.env.HANA_WEB_ORIGIN;
  if(!client||(await headers()).get("host")!==new URL(client).host)notFound();
  const {voltar}=await searchParams;
  const target=safeDestination(typeof voltar==="string"?voltar:undefined);
  if((await cookies()).has("__Host-hana"))redirect(target==="/"?"/conta":target);
  redirect(target==="/"?"/login":"/login?voltar="+encodeURIComponent(target));
}
