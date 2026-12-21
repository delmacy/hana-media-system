import {headers} from "next/headers";
import {notFound} from "next/navigation";
import Telegram from "../../features/identity/telegram";
export const dynamic="force-dynamic";
export default async function MiniApp(){
  if(!process.env.HANA_WEB_ORIGIN||(await headers()).get("host")!==new URL(process.env.HANA_WEB_ORIGIN).host)notFound();
  return <Telegram/>;
}
