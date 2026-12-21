import type { Pool } from "pg";
import type { ChannelMock } from "@hana/integrations";
import { IdentityLoginService } from "./identity-login";
import { PostgresLoginRateLimit } from "./identity-rate-limit";

// The only authorized delivery adapter in this milestone is the in-memory channel.
// No HTTP endpoint can enable it, read the outbox, set the namespace or choose a policy.
export function createPreviewLogin(pool:Pool,channel:ChannelMock,serverKey:Uint8Array,namespace:string) {
  const environment=process.env.NODE_ENV;
  if(environment!=="test" && environment!=="development")throw new Error("Preview login is disabled");
  const policy={
    target:{limit:1,windowMs:60000},
    context:{limit:10,windowMs:60000},
    global:{limit:100,windowMs:60000},
  };
  const request=new PostgresLoginRateLimit(pool,namespace,serverKey,policy);
  const verify=new PostgresLoginRateLimit(pool,namespace,serverKey,{...policy,target:{limit:10,windowMs:60000}});
  const service=new IdentityLoginService(pool,channel,"mock",environment,{
    allow:input=>(input.flow==="request"?request:verify).allow(input)
  },{serverKey,challengeTtlMs:300000,codeDigits:6,maxAttempts:5});
  return {service,namespace};
}
