import type { Pool } from "pg";
import type { ChannelMock } from "@hana/integrations";
import { IdentityLoginService } from "./identity-login";
import { PostgresLoginRateLimit } from "./identity-rate-limit";

import { WhatsAppCloud } from "./whatsapp-cloud";
// Preview delivery is strictly isolated from the production adapter.
// No HTTP endpoint can enable it, read the outbox, set the namespace or choose a policy.
export function createPreviewLogin(pool:Pool,channel:ChannelMock,serverKey:Uint8Array,namespace:string) {
  const environment=process.env.NODE_ENV;
  if(process.env.APP_ENV==="production" || (environment!=="test" && environment!=="development"))throw new Error("Preview login is disabled");
  return build(pool,channel,serverKey,namespace,environment);
}
function build(pool:Pool,channel:ChannelMock|WhatsAppCloud,serverKey:Uint8Array,namespace:string,environment:"test"|"development"|"production"){
  const policy={
    target:{limit:1,windowMs:60000},
    context:{limit:10,windowMs:60000},
    global:{limit:100,windowMs:60000},
  };
  const request=new PostgresLoginRateLimit(pool,namespace,serverKey,policy);
  const verify=new PostgresLoginRateLimit(pool,namespace,serverKey,{...policy,target:{limit:10,windowMs:60000}});
  const service=new IdentityLoginService(pool,channel,channel instanceof WhatsAppCloud?"whatsapp-cloud":"mock",environment,{
    allow:input=>(input.flow==="request"?request:verify).allow(input)
  },{serverKey,challengeTtlMs:300000,codeDigits:6,maxAttempts:5,replacePrevious:true,previewRegistration:environment!=="production"});
  return {service,namespace,registration:environment!=="production"};
}

export function configuredLogin(pool:Pool){
  const env=process.env;
  if(env.HANA_WHATSAPP_ENABLED!=="1")return null;
  const key=env.HANA_LOGIN_KEY??"";
  const namespace=env.HANA_WHATSAPP_NAMESPACE??"";
  if(!/^[A-Za-z0-9_-]{43}$/.test(key)||key===env.HANA_WEB_API_SECRET||key===env.HANA_OPERATOR_API_SECRET||
    !/^[a-z0-9][a-z0-9:-]{0,95}$/.test(namespace))throw new Error("Invalid identity channel configuration");
  const channel=new WhatsAppCloud({sender:env.HANA_WHATSAPP_SENDER_ID??"",version:env.HANA_WHATSAPP_GRAPH_VERSION??"",
    token:env.HANA_WHATSAPP_TOKEN??"",language:env.HANA_WHATSAPP_LANGUAGE??"",template:env.HANA_WHATSAPP_TEMPLATE??""});
  return build(pool,channel,Buffer.from(key,"base64url"),namespace,"production");
}
