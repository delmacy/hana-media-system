import { useEffect, useRef, type RefObject } from "react";

export function Gesture({video,light,volume,adjust,brightness,toggle,seek,notice}:{
  video:RefObject<HTMLVideoElement|null>;light:number;volume:number;
  adjust:(n:number)=>void;brightness:(n:number)=>void;toggle:()=>void;
  seek:(n:number)=>void;notice:(text:string)=>void;
}){
  const press=useRef<{x:number;y:number;vol:number;light:number;rate:number;moving:boolean;fast:boolean}|null>(null);
  const hold=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const tap=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const last=useRef({at:0,side:0,amount:0});
  function release(){
    clearTimeout(hold.current);
    const p=press.current;
    if(p?.fast && video.current) {video.current.playbackRate=p.rate;notice("");}
    press.current=null;
  }
  useEffect(()=>{
    const v=video.current;
    function reset(){release();clearTimeout(tap.current);last.current.at=0;}
    window.addEventListener("blur",reset);
    document.addEventListener("visibilitychange",reset);
    v?.addEventListener("pause",release);
    return ()=>{reset();window.removeEventListener("blur",reset);document.removeEventListener("visibilitychange",reset);v?.removeEventListener("pause",release);};
  },[video]);
  return <div className="gesture" onContextMenu={e=>e.preventDefault()} onPointerDown={e=>{
    if(!e.isPrimary || !video.current)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current={x:e.clientX,y:e.clientY,vol:volume,light,rate:video.current.playbackRate,moving:false,fast:false};
    if(e.clientX>innerWidth*.62) hold.current=setTimeout(()=>{
      const p=press.current;
      if(!p || p.moving || !video.current || video.current.paused)return;
      p.fast=true;video.current.playbackRate=2;notice("2× ▶▶");
    },400);
  }} onPointerMove={e=>{
    const p=press.current;
    if(!p || p.fast || !video.current)return;
    const dy=p.y-e.clientY;
    if(Math.hypot(dy,p.x-e.clientX)<12)return;
    p.moving=true;
    if(Math.abs(dy)<Math.abs(p.x-e.clientX))return;
    const delta=dy/Math.min(innerHeight,360);
    if(p.x<innerWidth/2){
      const n=Math.max(20,Math.min(150,Math.round(p.light+delta*100)));
      brightness(n);notice("Brilho "+n+"%");
    }else{
      const n=Math.max(0,Math.min(1,p.vol+delta));
      adjust(n);video.current.volume=n;notice("Volume "+Math.round(n*100)+"%");
    }
  }} onPointerUp={e=>{
    const p=press.current;
    release();
    if(!p || p.fast || p.moving)return;
    const side=e.clientX<innerWidth*.38?-10:e.clientX>innerWidth*.62?10:0;
    clearTimeout(tap.current);
    if(!side){last.current.at=0;toggle();return;}
    const now=Date.now();
    const prev=last.current;
    const amount=prev.side===side && now-prev.at<(prev.amount?600:300)?prev.amount+side:0;
    last.current={side,at:now,amount};
    if(amount){seek(side);notice((amount>0?"+":"")+amount+" s");}
    else tap.current=setTimeout(toggle,300);
  }} onPointerCancel={release}/>;
}
