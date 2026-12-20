import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes,createHmac,randomUUID} from "node:crypto";
import {Pool} from "pg";
import {migratePostgres} from "@hana/database";
import {ChannelMock} from "@hana/integrations";
import {WhatsAppCloud} from "./whatsapp-cloud";
import {authenticatorCode,provision} from "./operator-mfa";
import {IdentityLoginService} from "./identity-login";
import {readTelegram} from "./telegram-login";

test("WhatsApp uses a single approved authentication template and never follows redirects",async()=>{
  const config={token:randomBytes(32).toString("base64url"),sender:"1555000123",version:"v99.0",template:"hana_test",language:"pt_BR"};
  let calls=0;
  const channel=new WhatsAppCloud(config,async(url,init)=>{
    calls++;
    assert.equal(url,"https://graph.facebook.com/v99.0/1555000123/messages");
    assert.equal(init?.redirect,"error");
    const data=JSON.parse(String(init?.body));
    assert.equal(data.template.name,config.template);
    assert.equal(data.to,"15550101011");
    assert.equal(data.type,"template");
    assert.equal(data.template.components[0].parameters[0].text,data.template.components[1].parameters[0].text);
    assert.ok(!String(init?.body).includes(config.token));
    return Response.json({messages:[{id:"test-message"}]});
  });
  assert.equal((await channel.send("+15550101011","Código de acesso HANA: 123456")).status,"queued");
  await assert.rejects(channel.send("group","Código de acesso HANA: 123456"));
  await assert.rejects(channel.send("+15550101011","free text"));
  assert.equal(calls,1);
  for(const reply of [Response.json({}),new Response(null,{status:429}),new Response(null,{status:500})]){
    const error=new WhatsAppCloud(config,async()=>reply);
    await assert.rejects(error.send("+15550101011","Código de acesso HANA: 123456"),/delivery unavailable/);
  }
  assert.throws(()=>new WhatsAppCloud({...config,token:""}));
  assert.throws(()=>new WhatsAppCloud({...config,version:"../"}));
});

test("Telegram rejects unsigned identity, duplicated fields, other bot, future and stale launches",()=>{
  const token="100001:"+randomBytes(32).toString("base64url");
  const at=new Date("2026-12-20T15:20:00Z");
  const raw=new URLSearchParams({query_id:"q-1",user:JSON.stringify({id:99,first_name:"A + B"}),auth_date:String(at.getTime()/1000)});
  const rows=Array.from(raw).sort(([a],[b])=>a.localeCompare(b)).map(([n,v])=>n+"="+v);
  const secret=createHmac("sha256","WebAppData").update(token).digest();
  raw.append("hash",createHmac("sha256",secret).update(rows.join("\n")).digest("hex"));
  const data=raw.toString();
  assert.equal(readTelegram(data,token,at).subject,"99");
  assert.equal(readTelegram(data,token,at).label,"A + B");
  for(const altered of ["",data.replace("99","88"),data+"&user=x",data+"&hash=x",data+"&query_id=q-1"]){
    assert.throws(()=>readTelegram(altered,token,at));
  }
  assert.throws(()=>readTelegram(data,token+"x",at));
  assert.throws(()=>readTelegram(data,token,new Date(at.getTime()+300000)));
  assert.throws(()=>readTelegram(data,token,new Date(at.getTime()-16000)));
});

test("operator uses a six-digit RFC 6238 code and a unique salt for each provision",async()=>{
  // Published interoperability vector, 20-byte ASCII test seed and t=59 s.
  const seed="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  assert.equal(authenticatorCode(seed,1),"287082");
  const account=randomUUID(),secret=randomBytes(32).toString("hex");
  const first=await provision(account,"test.admin",secret,seed);
  const second=await provision(account,"test.admin",secret,seed);
  assert.notEqual(first.salt,second.salt);
  assert.notEqual(first.verifier,second.verifier);
  assert.ok(!JSON.stringify(first).includes(secret));
  await assert.rejects(provision(account,"test.admin","weak",seed));
});

test("reissue replaces the old challenge and binds the accepted proof to its browser",{skip:!process.env.DATABASE_URL},async()=>{
  const pool=new Pool({connectionString:process.env.DATABASE_URL});
  const id=randomUUID(),channel=new ChannelMock();
  const identity={subject:"+15550009909",recipient:"+15550009909",namespace:randomUUID(),provider:"whatsapp",requestContext:"context-a"};
  try{
    await migratePostgres(process.env.DATABASE_URL!);
    await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')",[id]);
    await pool.query("INSERT INTO identity.external_identities(account_id,provider,provider_namespace,subject,verified_at,status) VALUES($1,'whatsapp',$2,$3,now(),'active')",[id,identity.namespace,identity.subject]);
    const login=new IdentityLoginService(pool,channel,"mock","test",{allow:async()=>true},{serverKey:randomBytes(32),challengeTtlMs:300000,codeDigits:6,maxAttempts:5,replacePrevious:true});
    const a=await login.requestChallenge(identity),b=await login.requestChallenge(identity);
    const old=channel.messages[0].message.slice(-6),code=channel.messages[1].message.slice(-6);
    assert.equal(await login.verifyChallenge({...identity,challengeId:a.challengeId,code:old}),null);
    assert.equal(await login.verifyChallenge({...identity,challengeId:b.challengeId,code,requestContext:"other-browser"}),null);
    assert.equal((await login.verifyChallenge({...identity,challengeId:b.challengeId,code}))?.accountId,id);
    const receipts=await pool.query("SELECT state,octet_length(provider_ref) AS bytes FROM identity.challenge_delivery WHERE challenge_id IN ($1,$2)",[a.challengeId,b.challengeId]);
    assert.equal(receipts.rowCount,2);
    assert.ok(receipts.rows.every(row=>row.state==="accepted"&&row.bytes===32));
  }finally{
    for(const name of ["sessions","auth_challenges","external_identities"])await pool.query("DELETE FROM identity."+name+" WHERE account_id=$1",[id]);
    await pool.query("DELETE FROM identity.accounts WHERE id=$1",[id]);
    await pool.end();
  }
});
