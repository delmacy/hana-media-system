import {
  BadRequestException, Controller, DynamicModule, ForbiddenException, HttpCode, Inject, Module,
  NotFoundException, Param, Post, Req, Res, ServiceUnavailableException, UnauthorizedException,
  type OnModuleDestroy
} from "@nestjs/common";
import { serveAccount,type HostedCheckout } from "../service-account";
import { configuredLogin } from "../web-login";
import { configuredTelegram,telegramLogin } from "../telegram-login";
import { operate } from "../operator";
import { timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Pool } from "pg";
import { isHanaId } from "@hana/contracts";
import { validPreviewEmail, type LoginChannelIdentity, type IdentityLoginService } from "../identity-login";
import { resolveConsumerSession } from "../session-consumer";
import { consumerGrants, listSessions, permits, revokeSessions } from "../web-sessions";

export type WebLogin = {
  readonly namespace:string;
  readonly registration?:boolean;
  readonly service:Pick<IdentityLoginService,"requestChallenge"|"verifyChallenge">;
};
import { PlaybackAuthorizationService, PlaybackModule, type SyntheticPlaybackRouteConfig } from "./playback";
import { libraryAction, serveLibrary, type Delivery } from "./library";
const CHECKOUT=Symbol("hosted-checkout");
const DELIVERY=Symbol("web-media-delivery");
const LOGIN=Symbol("web-login");
type Input = Record<string,unknown>;

function fields(input:Input,...names:string[]) {
  if(Object.keys(input).length!==names.length || names.some(n=>!Object.hasOwn(input,n)))
    throw new BadRequestException();
}
function authenticateWeb(req:IncomingMessage,operator:boolean) {
  const expected=operator?process.env.HANA_OPERATOR_API_SECRET:process.env.HANA_WEB_API_SECRET;
  if(operator&&expected===process.env.HANA_WEB_API_SECRET)throw new ForbiddenException();
  if(!expected || !/^[A-Za-z0-9_-]{43,128}$/.test(expected)) throw new ServiceUnavailableException();
  const supplied=req.headers["x-hana-web-key"];
  const seen=new Set<string>();
  for(let i=0;i<req.rawHeaders.length;i+=2){
    const key=req.rawHeaders[i].toLowerCase();
    if(seen.has(key))throw new ForbiddenException();
    seen.add(key);
  }
  if(typeof supplied!=="string" || Buffer.byteLength(supplied)!==Buffer.byteLength(expected)
    || !timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)) || req.headers.cookie || req.headers.origin)
    throw new ForbiddenException();
}
async function json(req:IncomingMessage,limit:number):Promise<Input> {
  const length=Number(req.headers["content-length"]);
  if(req.url?.includes("?") || req.headers["content-type"]!=="application/json" ||
    req.headers["transfer-encoding"] || !Number.isInteger(length) || length<2 || length>limit)
    throw new BadRequestException();
  const chunks:Buffer[]=[];
  let size=0;
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>limit)throw new BadRequestException();
    chunks.push(chunk);
  }
  if(size!==length)throw new BadRequestException();
  try{
    const value=JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if(value && typeof value==="object" && !Array.isArray(value))return value;
  }catch{/* Malformed JSON is never reflected. */}
  throw new BadRequestException();
}
function identify(input:Input,namespace:string,req:IncomingMessage):LoginChannelIdentity {
  const phone=input.phone;
  if(typeof phone!=="string" || !/^\+[1-9][0-9]{7,14}$/.test(phone))throw new BadRequestException();
  const context=req.headers["x-hana-context"];
  if(typeof context!=="string" || !/^[a-zA-Z0-9_-]{43}$/.test(context))throw new BadRequestException();
  return {provider:"whatsapp",namespace,subject:phone,recipient:phone,requestContext:context};
}
@Controller("api/v1/web-identity")
class WebIdentityController implements OnModuleDestroy {
  private readonly pool=process.env.DATABASE_URL?new Pool({connectionString:process.env.DATABASE_URL,
    max:5,connectionTimeoutMillis:3000,statement_timeout:5000}):undefined;
  private readonly cloud=this.pool?configuredLogin(this.pool):null;
  constructor(@Inject(CHECKOUT) private readonly checkout:HostedCheckout|null,@Inject(LOGIN) private readonly login:WebLogin|null,@Inject(DELIVERY) private readonly delivery:Delivery|null,
    private readonly playback:PlaybackAuthorizationService){}
  async onModuleDestroy(){await this.pool?.end();}

  @Post(":action")
  @HttpCode(200)
  async handle(@Req() req:IncomingMessage,@Res({passthrough:true}) response:ServerResponse,@Param("action") action:string){
    response.setHeader("Cache-Control","private, no-store");
    response.statusCode=200;
    authenticateWeb(req,action==="operator");
    if(!this.pool)throw new ServiceUnavailableException();
    const input=await json(req,["telegram","challenge","verify"].includes(action)?8192:1024);
    const at=new Date();
    if(action==="operator"){
      if(process.env.HANA_OPERATIONS_ENABLED!=="1")throw new NotFoundException();
      if(input.op==="signin")throw new ForbiddenException();
      const context=req.headers["x-hana-context"];
      return operate(this.pool,/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization??"")?.[1],input,typeof context==="string"?context:"",this.checkout);
    }
    if(action==="methods" || action==="challenge" || action==="verify" || action==="telegram"){
      const login=this.login??this.cloud;
      const email=(action==="challenge" || action==="verify") && (input.intent==="recover" || input.intent==="enroll");
      if(req.headers.authorization!==undefined && !(email && input.intent==="enroll"))throw new BadRequestException();
      if(action==="methods"){
        fields(input);
        return {whatsapp:!!login,registration:login?.registration===true,telegram:process.env.HANA_TELEGRAM_ENABLED==="1"&&!!process.env.HANA_TELEGRAM_BOT_TOKEN};
      }
      if(action==="telegram"){
        fields(input,"initData");
        const context=req.headers["x-hana-context"];
        if(typeof context!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(context))throw new BadRequestException();
        return telegramLogin(this.pool,configuredTelegram(input.initData,at),context);
      }
      if(!login)throw new ServiceUnavailableException();
      const link=Object.hasOwn(input,"linkTelegram");
      const register=!email && Object.hasOwn(input,"intent");
      if(register && (input.intent!=="register" || link || !login.registration))throw new BadRequestException();
      const extra=register||email?["intent"]:link?["linkTelegram"]:[];
      let identity:LoginChannelIdentity;
      if(email){
        const context=req.headers["x-hana-context"];
        if(!login.registration || link || !validPreviewEmail(input.email) ||
            typeof context!=="string" || !/^[a-zA-Z0-9_-]{43}$/.test(context))throw new BadRequestException();
        const token=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization??"")?.[1];
        const proof=input.intent==="recover"?"recover":token && await resolveConsumerSession(this.pool,token,at);
        if(!proof)throw new UnauthorizedException();
        identity={provider:"email",namespace:login.namespace,subject:input.email,recipient:input.email,
          emailProof:proof,requestContext:context};
      }else identity={...identify(input,login.namespace,req),...(register?{register:true as const}:{}),...(link?{telegramLink:configuredTelegram(input.linkTelegram,at)}:{})};
      if(action==="challenge"){
        fields(input,email?"email":"phone",...extra);
        return login.service.requestChallenge(identity,at);
      }
      fields(input,email?"email":"phone","challengeId","code",...extra);
      const {challengeId,code}=input;
      if(typeof challengeId!=="string" || !isHanaId(challengeId) || typeof code!=="string" || !/^\d{6}$/.test(code))
        throw new BadRequestException();
      const session=await login.service.verifyChallenge({...identity,challengeId,code},at);
      if(!session)throw new UnauthorizedException();
      // This response is internal. Only Next receives the opaque credential.
      return {token:session.token,expiresAt:session.expiresAt.toISOString()};
    }
    const auth=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization??"");
    const principal=auth && await resolveConsumerSession(this.pool,auth[1],at);
    if(!principal)throw new UnauthorizedException();
    if(!permits(action,consumerGrants))throw new ForbiddenException();
    if(action==="service"||action==="serviceChange")return serveAccount(this.pool,principal,action,input,this.checkout);
    if(libraryAction(action))return serveLibrary(this.pool,principal,action,input,this.delivery,
      this.playback.configured && auth ? async episodeId=>{
        try{await this.playback.authorize(auth[1],episodeId);}
        catch{throw new ForbiddenException();}
      }:undefined,this.playback.configured && auth ? async episodeId=>{
        try{return await this.playback.revalidate(auth[1],episodeId);}
        catch{throw new ForbiddenException();}
      }:undefined);
    fields(input,...(action==="revoke"?["sessionId"]:[]));
    if(action==="session")return {kind:"consumer",permissions:consumerGrants};
    if(action==="sessions")return {sessions:await listSessions(this.pool,principal,at)};
    const target=input.sessionId;
    if(action==="revoke" && (typeof target!=="string" || !isHanaId(target)))throw new BadRequestException();
    const count=await revokeSessions(this.pool,principal,action,typeof target==="string"?target:undefined,at);
    if(action==="revoke" && !count)throw new NotFoundException();
    return {signedOut:action==="all" || action==="logout" || target===principal.sessionId};
  }
}

@Module({})
export class WebIdentityModule {
  static register(login?:WebLogin,delivery?:Delivery,playbackConfig?:SyntheticPlaybackRouteConfig,checkout?:HostedCheckout):DynamicModule {
    if(login && !["test","development"].includes(process.env.NODE_ENV??""))throw new Error("Preview delivery is disabled");
    return {module:WebIdentityModule,imports:[PlaybackModule.register(playbackConfig)],controllers:[WebIdentityController],providers:[{provide:CHECKOUT,useValue:checkout??null},{provide:DELIVERY,useValue:delivery??null},{provide:LOGIN,useValue:login??null}]};
  }
}
