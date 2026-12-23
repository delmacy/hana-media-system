import { ForbiddenException,BadRequestException, HttpException, ServiceUnavailableException } from "@nestjs/common";
import { isHanaId } from "@hana/contracts";
import { checkpoint, favorite, forgetWork, libraryPage, LibraryFailure, patchPreferences,
  preferences, resumeEpisode, workLibrary, type LibraryMode, type LibraryActor } from "@hana/database";
import type { Pool } from "pg";

const inputs={
  library:["mode","cursor"], workstate:["workId"], favorite:["workId","saved"],
  forget:["workId","revision"], preferences:[], settings:["autoplay","captions","speed","revision"],
  resume:["workId","episodeId"],
  checkpoint:["workId","episodeId","positionMs","completed","revision","eventId","sequence"]
} as const;
export type LibraryAction=keyof typeof inputs;
export function libraryAction(action:string):action is LibraryAction{return Object.hasOwn(inputs,action);}

// Implemented by the media delivery adapter. A reservation alone is never a signed URL.
export type Delivery=(actor:LibraryActor,episodeId:string,expiresAt:Date)=>Promise<string|{video:string;captionsPtBr:string}|null>;
export async function serveLibrary(pool:Pool,actor:LibraryActor,action:LibraryAction,
  input:Record<string,unknown>,delivery:Delivery|null,authorize?:(episodeId:string)=>Promise<void>,revalidate?:(episodeId:string)=>Promise<Date>){
  const expected=action==="settings" && Object.hasOwn(input,"muted")?[...inputs.settings,"muted"]:inputs[action];
  if(expected.length!==Object.keys(input).length || expected.some(k=>!Object.hasOwn(input,k)))throw new BadRequestException();
  for(const key of ["workId","episodeId","eventId"]){
    if(Object.hasOwn(input,key) && (typeof input[key]!=="string"||!isHanaId(input[key])))throw new BadRequestException();
  }
  const {accountId}=actor;
  const workId=input.workId as string, episodeId=input.episodeId as string;
  try{
    switch(action){
      case "library":
        if(typeof input.cursor!=="string"||typeof input.mode!=="string")throw new BadRequestException();
        return await libraryPage(pool,accountId,input.mode as LibraryMode,input.cursor);
      case "workstate":return await workLibrary(pool,accountId,workId);
      case "favorite":return await favorite(pool,accountId,workId,input.saved as boolean);
      case "forget":return await forgetWork(pool,accountId,workId,input.revision as number);
      case "preferences":return await preferences(pool,accountId);
      case "settings":return await patchPreferences(pool,accountId,{
        muted:input.muted as boolean|undefined,captions:input.captions as boolean,autoplay:input.autoplay as boolean,
        revision:input.revision as number,speed:input.speed as number});
      case "checkpoint":
        if(!revalidate)throw new ForbiddenException();
        await revalidate(episodeId);
        return await checkpoint(pool,actor,{workId,episodeId,revision:input.revision as number,
        eventId:input.eventId as string,sequence:input.sequence as number,completed:input.completed as boolean,
        positionMs:input.positionMs as number});
      case "resume":{
        let resume;
        try{resume=await resumeEpisode(pool,actor,workId,episodeId);}
        catch(error){
          if(!(error instanceof LibraryFailure) || error.status!==403 || !delivery || !authorize)throw error;
          const match=await pool.query(`SELECT 1 FROM catalog_episode_ref e JOIN catalog_season_ref s ON s.season_id=e.season_id
            WHERE e.episode_id=$1 AND s.work_id=$2 AND e.tombstoned_at IS NULL AND s.tombstoned_at IS NULL`,[episodeId,workId]);
          if(!match.rowCount)throw error;
          await authorize(episodeId);
          resume=await resumeEpisode(pool,actor,workId,episodeId);
        }
        if(!revalidate)throw new ForbiddenException();
        const validUntil=await revalidate(episodeId);
        const expiresAt=new Date(Math.min(validUntil.getTime(),resume.expiresAt.getTime()));
        if(expiresAt.getTime()<=Date.now())throw new ForbiddenException();
        const source=await delivery?.(actor,episodeId,expiresAt);
        if(!source)throw new ServiceUnavailableException();
        return typeof source==="string"?{...resume,expiresAt,source}:
          {...resume,expiresAt,source:source.video,captionsPtBr:source.captionsPtBr};
      }
    }
  }catch(error){
    if(error instanceof LibraryFailure)throw new HttpException("Library unavailable",error.status);
    if(error instanceof HttpException)throw error;
    throw new ServiceUnavailableException();
  }
}
