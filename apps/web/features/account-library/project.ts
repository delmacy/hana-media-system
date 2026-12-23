import { catalogCards } from "../../api-client/catalog";
import { keys, speeds, type Operation, type Marker } from "./types";

const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function requireField(valid:boolean):asserts valid{if(!valid)throw Error("Invalid library response");}
function obj(value:unknown):asserts value is Record<string,unknown>{
  requireField(typeof value==="object" && value!==null && !Array.isArray(value));
}
function n(value:unknown):number{
  requireField(typeof value==="number" && Number.isSafeInteger(value) && value>=0);
  return value;
}
function bool(value:unknown){requireField(typeof value==="boolean");return value;}
function id(value:unknown){requireField(typeof value==="string" && uuid.test(value));return value;}
function date(value:unknown){
  requireField(typeof value==="string" && Number.isFinite(Date.parse(value)));
  return new Date(value).toISOString();
}
function marker(value:unknown):Marker{
  obj(value);
  const positionMs=n(value.positionMs),durationMs=n(value.durationMs);
  requireField(durationMs>0 && positionMs<=durationMs);
  return {episodeId:id(value.episodeId),positionMs,durationMs,completed:bool(value.completed),updatedAt:date(value.updatedAt)};
}
export function validKeys(op:Operation,body:Record<string,unknown>){
  const extra=op==="settings"&&Object.hasOwn(body,"muted")?1:0;
  return Object.keys(body).length===keys[op].length+extra && keys[op].every(k=>Object.hasOwn(body,k));
}
export async function project(op:Operation,data:Record<string,unknown>){
  switch(op){
    case "library":{
      const {items,next}=data;
      requireField(Array.isArray(items) && items.length<=12 && (next===null||typeof next==="string"&&/^[0-9]+$/.test(next)));
      const rows=items.map(raw=>{
        obj(raw);
        return {workId:id(raw.workId),revision:n(raw.revision),saved:bool(raw.saved),progress:raw.progress===null?null:marker(raw.progress)};
      });
      const {HANA_CATALOG_URL:baseUrl,HANA_CATALOG_SCOPE:scope,HANA_CATALOG_TERRITORY:territory,HANA_CATALOG_CHANNEL:channel}=process.env;
      const cards=baseUrl&&scope&&territory&&channel&&rows.length?await catalogCards({
        baseUrl,context:{scope,territory,channel},signal:AbortSignal.timeout(3500)
      },rows.map(r=>r.workId),rows.flatMap(r=>r.progress?[r.progress.episodeId]:[])).catch(()=>null):null;
      return {next,items:rows.map(row=>{
        const w=cards?.get(row.workId);
        const episodeLabel=w?.episodeId===row.progress?.episodeId?w?.episodeLabel:null;
        return {...row,title:w?.title??null,slug:w?.slug??null,episodeLabel:episodeLabel??null};
      })};
    }
    case "workstate":
      requireField(Array.isArray(data.progress));
      return {revision:n(data.revision),saved:bool(data.saved),progress:data.progress.map(marker)};
    case "favorite":return {saved:bool(data.saved)};
    case "forget":case "checkpoint":return {revision:n(data.revision)};
    case "preferences":case "settings":
      requireField(typeof data.speed==="number" && speeds.includes(data.speed));
      return {muted:data.muted===undefined?false:bool(data.muted),autoplay:bool(data.autoplay),captions:bool(data.captions),speed:data.speed,revision:n(data.revision)};
    case "resume":{
      requireField(typeof data.source==="string");
      const url=new URL(data.source);
      const expiresAt=date(data.expiresAt),durationMs=n(data.durationMs),positionMs=n(data.positionMs);
      const local=url.protocol==="http:" && ["127.0.0.1","localhost","[::1]"].includes(url.hostname);
      requireField(url.origin===process.env.HANA_MEDIA_ORIGIN && (url.protocol==="https:" || local) && !url.username && !url.password
        && Date.parse(expiresAt)>Date.now() && durationMs>positionMs);
      let captionsPtBr:string|undefined;
      if(data.captionsPtBr!==undefined){
        requireField(typeof data.captionsPtBr==="string");
        const track=new URL(data.captionsPtBr);
        requireField(track.origin===url.origin && track.protocol===url.protocol && !track.username && !track.password);
        captionsPtBr=track.href;
      }
      return {source:url.href,captionsPtBr,expiresAt,durationMs,positionMs,revision:n(data.revision)};
    }
  }
}
