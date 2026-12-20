import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { call, explain, LibraryError } from "./client";
import type { Preferences, Resume } from "./types";

export type Playback={access:Resume;settings:Preferences;episodeId:string;workId:string};
type Point={positionMs:number;completed:boolean};

// One outstanding request per player. Collapse bursts of seeks to their last position.
// The revision is a server value, never a comparison between device clocks.
export function createWriter(playback:Playback,fail:(error:unknown)=>void) {
  const {workId,episodeId,access}=playback;
  const eventId=crypto.randomUUID();
  let sequence=0,revision=access.revision;
  let sent:Point={positionMs:access.positionMs,completed:false};
  let queued:Point|undefined;
  let running:Promise<boolean>|undefined;
  let blocked=false;
  async function drain(){
    try{
      while(queued && !blocked){
        const item=queued;
        queued=undefined;
        if(sent.positionMs===item.positionMs && sent.completed===item.completed)continue;
        const payload={workId,episodeId,revision,eventId,sequence:++sequence,...item};
        let next;
        try{next=await call<{revision:number}>("checkpoint",payload);}
        catch(error){
          if(error instanceof LibraryError && error.status<500)throw error;
          next=await call<{revision:number}>("checkpoint",payload);
        }
        revision=next.revision;sent=item;
      }
      return !blocked;
    }catch(error){
      blocked=true;fail(error);
      return false;
    }
  }
  return {
    push(point:Point){
      if(blocked)return Promise.resolve(false);
      if(!running && sent.positionMs===point.positionMs && sent.completed===point.completed)return Promise.resolve(true);
      queued=point;
      if(!running)running=drain().finally(()=>{running=undefined;});
      return running;
    },
    stop(){blocked=true;queued=undefined;}
  };
}

export function useSync(video:RefObject<HTMLVideoElement|null>,playback?:Playback){
  const [warning,warn]=useState("");
  const [settings,set]=useState(playback?.settings);
  const [saving,busy]=useState(false);
  const writer=useRef<ReturnType<typeof createWriter>|null>(null);
  const active=useRef(false);
  const started=useRef(false);
  const restored=useRef(false);
  const stop=useCallback((error:unknown)=>{
    writer.current?.stop();
    if(!active.current)return;
    video.current?.pause();
    warn(explain(error));
  },[video]);
  const flush=useCallback((ended=false)=>{
    const el=video.current;
    if(!playback||!el||!writer.current||!restored.current||!Number.isFinite(el.duration))return Promise.resolve(true);
    const {durationMs,positionMs}=playback.access;
    const position=Math.min(durationMs,Math.max(0,Math.round(el.currentTime*1000)));
    if(!started.current && !ended && Math.abs(position-positionMs)<20)return Promise.resolve(true);
    started.current=true;
    return writer.current.push({positionMs:ended?durationMs:position,completed:ended});
  },[playback,video]);

  useEffect(()=>{
    if(!playback)return;
    active.current=true;
    const el=video.current!;
    writer.current=createWriter(playback,stop);
    const expires=setTimeout(()=>stop(new LibraryError(403)),Math.max(0,Date.parse(playback.access.expiresAt)-Date.now()));
    const heartbeat=setInterval(()=>{if(!el.paused && !el.seeking)void flush();},15000);
    const leave=()=>{if(!el.seeking)void flush(el.ended);};
    const visibility=()=>{if(document.hidden)leave();};
    const channel="BroadcastChannel" in window?new BroadcastChannel("hana.session"):null;
    if(channel)channel.onmessage=()=>stop(new LibraryError(401));
    window.addEventListener("pagehide",leave);
    document.addEventListener("visibilitychange",visibility);
    return ()=>{
      if(restored.current && !el.seeking && Number.isFinite(el.duration)){
        const ms=el.ended?playback.access.durationMs:Math.min(playback.access.durationMs,Math.round(el.currentTime*1000));
        if(started.current || Math.abs(ms-playback.access.positionMs)>=20)void writer.current?.push({positionMs:ms,completed:el.ended});
      }
      active.current=false;clearInterval(heartbeat);clearTimeout(expires);channel?.close();
      window.removeEventListener("pagehide",leave);
      document.removeEventListener("visibilitychange",visibility);
    };
  },[playback,video,stop,flush]);

  function restore(){
    if(!playback||!video.current)return;
    const el=video.current;
    if(playback.access.positionMs>0)el.currentTime=Math.min(playback.access.positionMs/1000,Math.max(0,el.duration-.05));
    restored.current=true;
  }
  async function change(patch:Partial<Preferences>){
    if(!settings||saving)return;
    busy(true);
    try{set(await call<Preferences>("settings",{...settings,...patch}));}
    catch(error){stop(error);}
    finally{busy(false);}
  }
  return {warning,settings,saving,change,restore,flush};
}
