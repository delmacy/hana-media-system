import { NextRequest } from "next/server";
import { gateway } from "../../../../features/identity/gateway";

export async function POST(request:NextRequest,{params}:{params:Promise<{action:string}>}){
  return gateway(request,(await params).action,true);
}
