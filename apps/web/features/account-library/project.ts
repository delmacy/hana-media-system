import { getCatalogWork } from "../../api-client/catalog";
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
async function metadata(workId:string,progress:Marker|null){
  const { HANA_CATALOG_URL:baseUrl,HANA_CATALOG_SCOPE:scope,HANA_CATALOG_TERRITORY:territory,HANA_CATALOG_CHANNEL:channel }=process.env;
  const unavailable={title:null,slug:null,episodeLabel:null};
  if(!baseUrl||!scope||!territory||!channel)return unavailable;
  try{
    const work=await getCatalogWork({id:workId,baseUrl,context:{scope,territory,channel},signal:AbortSignal.timeout(3500)});
    const season=work.seasons.find(s=>s.episodes.some(ep=>ep.id===progress?.episodeId));
    const episode=season?.episodes.find(ep=>ep.id===progress?.episodeId);
    const episodeLabel=episode && season?"T"+season.number+" · E"+episode.number+(episode.title?" · "+episode.title:""):null;
    return work.id===workId && /^[\p{L}\p{N}_.-]+$/u.test(work.slug) && ![".",".."].includes(work.slug)?
      {title:work.title,slug:work.slug,episodeLabel}:unavailable;
  }catch{return unavailable;}
}
export function validKeys(op:Operation,body:Record<string,unknown>){
  return Object.keys(body).length===keys[op].length && keys[op].every(k=>Object.hasOwn(body,k));
}
export async function project(op:Operation,data:Record<string,unknown>){
  switch(op){
    case "library":{
      const {items,next}=data;
      requireField(Array.isArray(items) && items.length<=12 && (next===null||typeof next==="string"&&/^[0-9]+$/.test(next)));
      return {next,items:await Promise.all(items.map(async raw=>{
        obj(raw);
        const workId=id(raw.workId);
        const progress=raw.progress===null?null:marker(raw.progress);
        return {workId,revision:n(raw.revision),saved:bool(raw.saved),progress,...await metadata(workId,progress)};
      }))};
    }
    case "workstate":
      requireField(Array.isArray(data.progress));
      return {revision:n(data.revision),saved:bool(data.saved),progress:data.progress.map(marker)};
    case "favorite":return {saved:bool(data.saved)};
    case "forget":case "checkpoint":return {revision:n(data.revision)};
    case "preferences":case "settings":
      requireField(typeof data.speed==="number" && speeds.includes(data.speed));
      return {autoplay:bool(data.autoplay),captions:bool(data.captions),speed:data.speed,revision:n(data.revision)};
    case "resume":{
      requireField(typeof data.source==="string");
      const url=new URL(data.source);
      const expiresAt=date(data.expiresAt),durationMs=n(data.durationMs),positionMs=n(data.positionMs);
      const local=url.protocol==="http:" && ["127.0.0.1","localhost","[::1]"].includes(url.hostname);
      requireField(url.origin===process.env.HANA_MEDIA_ORIGIN && (url.protocol==="https:" || local) && !url.username && !url.password
        && Date.parse(expiresAt)>Date.now() && durationMs>positionMs);
      return {source:url.href,expiresAt,durationMs,positionMs,revision:n(data.revision)};
    }
  }
}
