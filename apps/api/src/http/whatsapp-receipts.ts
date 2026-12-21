import {BadRequestException,Controller,ForbiddenException,Get,HttpCode,NotFoundException,Post,Req,Res,ServiceUnavailableException,type OnModuleDestroy} from "@nestjs/common";
import {createHmac,timingSafeEqual} from "node:crypto";
import type {IncomingMessage,ServerResponse} from "node:http";
import {Pool} from "pg";

function config(){
  const env=process.env;
  if(env.HANA_WHATSAPP_RECEIPTS_ENABLED!=="1")throw new NotFoundException();
  const {HANA_META_APP_SECRET:secret,HANA_META_VERIFY_TOKEN:verification,HANA_LOGIN_KEY:key,
    HANA_WHATSAPP_SENDER_ID:sender,HANA_WHATSAPP_BUSINESS_ID:business}=env;
  if(!secret||!verification||!sender||!business||!key||secret.length<24||verification.length<24||
    new Set([secret,verification,key,env.HANA_WHATSAPP_TOKEN]).size!==4||!/^[A-Za-z0-9_-]{43}$/.test(key))throw new ServiceUnavailableException();
  return {secret,verification,sender,business,key:Buffer.from(key,"base64url")};
}
function equal(a:string,b:string){
  return Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
}
@Controller("api/webhooks/whatsapp")
export class WhatsAppReceipts implements OnModuleDestroy{
  private readonly pool=process.env.DATABASE_URL?new Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:3000,statement_timeout:5000}):null;
  async onModuleDestroy(){await this.pool?.end();}
  @Get()
  verify(@Req() req:IncomingMessage,@Res() res:ServerResponse){
    const {verification}=config();
    const params=new URL(req.url??"/","https://local.invalid").searchParams;
    const challenge=params.get("hub.challenge")??"";
    if(params.get("hub.mode")!=="subscribe"||!equal(params.get("hub.verify_token")??"",verification)||!/^\d{1,64}$/.test(challenge))throw new ForbiddenException();
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Content-Type","text/plain");
    res.end(challenge);
  }
  @Post()
  @HttpCode(200)
  async notify(@Req() req:IncomingMessage){
    const {secret,sender,business,key}=config();
    if(!this.pool)throw new ServiceUnavailableException();
    const signature=req.headers["x-hub-signature-256"];
    if(typeof signature!=="string"||!/^sha256=[0-9a-f]{64}$/.test(signature))throw new ForbiddenException();
    if(!req.headers["content-type"]?.toLowerCase().startsWith("application/json")||req.headers["content-encoding"])throw new BadRequestException();
    let size=0;
    const chunks:Buffer[]=[];
    for await(const chunk of req){
      size+=chunk.length;
      if(size>262144)throw new BadRequestException();
      chunks.push(chunk);
    }
    const raw=Buffer.concat(chunks);
    if(!equal(signature,"sha256="+createHmac("sha256",secret).update(raw).digest("hex")))throw new ForbiddenException();
    const events:{ref:Buffer;status:string}[]=[];
    try{
      const payload=JSON.parse(raw.toString("utf8"));
      if(payload.object!=="whatsapp_business_account"||!Array.isArray(payload.entry))throw new Error();
      for(const entry of payload.entry){
        if(entry.id!==business)throw new ForbiddenException();
        for(const change of entry.changes){
          if(change.field!=="messages")continue;
          if(change.value.metadata.phone_number_id!==sender)throw new ForbiddenException();
          for(const item of change.value.statuses??[]){
            if(!["sent","delivered","read","failed"].includes(item.status))continue;
            if(typeof item.id!=="string"||!item.id.length||item.id.length>512||events.length>=500)throw new Error();
            events.push({ref:createHmac("sha256",key).update("delivery").update("\0").update(item.id).digest(),status:item.status});
          }
        }
      }
    }catch(err){if(err instanceof ForbiddenException)throw err;throw new BadRequestException();}
    if(!events.length)return {received:true};
    const c=await this.pool.connect();
    try{
      await c.query("BEGIN");
      await c.query(`INSERT INTO identity.delivery_event(provider_ref,status)
        SELECT * FROM unnest($1::bytea[],$2::text[]) ORDER BY 1,2 ON CONFLICT DO NOTHING`,[events.map(e=>e.ref),events.map(e=>e.status)]);
      const failed=events.filter(e=>e.status==="failed");
      if(failed.length)await c.query(`UPDATE identity.auth_challenges ch SET consumed_at=clock_timestamp()
        FROM identity.challenge_delivery d WHERE d.challenge_id=ch.id AND d.provider_ref=ANY($1::bytea[]) AND ch.consumed_at IS NULL`,[failed.map(e=>e.ref)]);
      await c.query("COMMIT");return {received:true};
    }catch(error){await c.query("ROLLBACK");throw error;}finally{c.release();}
  }
}
