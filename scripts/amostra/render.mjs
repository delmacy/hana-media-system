// Four original moving landscapes. No imported assets or text tracks.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { writeFile, readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";

const seconds = 12, fps = 24;
export async function fingerprint(path) {
  return createHash("sha256").update(await readFile(path)).digest("hex");
}

// Runs in a blank local Chromium page. All motion is a function of frame time.
function paint({scene, start, fps}) {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const c = canvas.getContext("2d", {alpha:false});
  const {sin,cos,PI} = Math;
  const rnd = i => (sin(134.7*i+37)*8871 % 1 + 1) % 1;
  function fill(color) { c.fillStyle=color; c.fill(); }
  function rect(x,y,w,h,color) { c.fillStyle=color; c.fillRect(x,y,w,h); }
  function oval(x,y,w,h,color,a=0) {
    c.beginPath(); c.ellipse(x,y,w,h,a,0,PI*2); fill(color);
  }
  function poly(color,...pts) {
    c.beginPath();
    for(let i=0;i<pts.length;i+=2) c.lineTo(pts[i],pts[i+1]);
    c.closePath(); fill(color);
  }
  function gradient(y,h,...colors) {
    const g=c.createLinearGradient(0,y,0,y+h);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    rect(0,y,960,h,g);
  }
  function glow(x,y,size,color) {
    const g=c.createRadialGradient(x,y,0,x,y,size);
    g.addColorStop(0,color); g.addColorStop(1,"transparent");
    oval(x,y,size,size,g);
  }
  const palettes=[
    ["#141639","#62447c","#f38a78","#703c68","#34244b","#16172f","#e78e92"],
    ["#26518c","#fd9478","#ffce85","#ab5976","#613963","#15264e","#ffad77"],
    ["#172e58","#447cb3","#ffbfaf","#867ea4","#455587","#172344","#86abd2"],
    ["#7b80b5","#ffb3b3","#ffe4be","#bd8398","#815075","#362448","#f4b2ad"]
  ];
  const [sky,mid,low,far,near,ink,water]=palettes[scene];
  const frames=[];
  for(let f=start;f<start+8;f++){
    const t=f/fps, night=scene===0, winter=scene===2, spring=scene===3;
    gradient(0,340,sky,mid,low);
    const sunX=night?650:spring?570:300, sunY=night?123-2*t:176+4*t;
    glow(sunX,sunY,146,"#ffdda594");
    oval(sunX,sunY,night?39:58,night?39:58,"#fff3cd");
    if(night||winter)for(let i=1;i<=90;i++)
      oval(960*rnd(i),176*rnd(i+130),1,1,"rgba(255,244,211,"+(.5+.45*sin(i+t))+")");
    for(let i=1;i<=24;i++)
      oval((1150*rnd(i)+t*6)%1150-90,73+184*rnd(i+60),20+100*rnd(i+17),1+4*rnd(i+50),"#fff0ce2a");
    for(let j=0;j<2;j++){
      const points=[0,340];
      for(let x=0;x<=960;x+=8){
        const p=x+(j+1)*t*3+scene*91;
        points.push(x,252+j*34+35*sin(p/103+j*2)+13*sin(p/32)+5*sin(p/9)+2*sin(p));
      }
      poly(j?near:far,...points,960,340);
    }
    if(night||winter)for(let i=1;i<=82;i++){
      const x=i*12-t*1.5,h=10+rnd(i)*44;
      rect(x,335-h,13,h,ink);
      for(let k=1;k<h/9;k++)if(rnd(i+11*k)>.45)rect(x+4,338-k*9,4,3,"#ffbf73");
    }
    gradient(335,205,water,near,ink);
    for(let i=1;i<380;i++){
      const x=rnd(i)*960+12*sin(i+t),y=rnd(i+540)*203;
      const lit=Math.abs(x-sunX)<20+0.43*y;
      rect(x,336+y,(lit?32:18)*(.4+rnd(i+80)),1+y/130,lit?"#ffe7ad85":"#fff0cf33");
    }
    if(night){
      for(let i=1;i<=42;i++){
        const size=3+11*rnd(i+48)**3;
        const x=960*rnd(i)+16*sin(i+t*.55)+t*3;
        const y=435-((520*rnd(i+99)+t*(9+size))%520);
        glow(x,y,size*3.6,"#ff883585");
        oval(x,y,size*.88,size*1.13,"#eb6849");
        oval(x,y+2,size*.7,size*.93,"#ffb459");
        rect(x-size*.49,y+size*.92,size,2,"#922d44");
        glow(x,y+size*.52,size,"#fff79d");
      }
      // Pagoda on the near bank.
      for(let j=0;j<3;j++){
        const y=397-57*j,w=118-24*j;
        rect(140-w*.55,y-41,w*1.1,64,ink);
        for(let k=-2;k<=2;k++)rect(137+k*17,y-18,8,23,"#ffb361");
        poly(ink,140-w,y-47,140-w*.65,y-39,140,y-85,140+w*.65,y-39,140+w,y-47,140+w*.74,y-22,140-w*.74,y-22);
      }
      rect(138,161,4,58,ink);
      poly(ink,0,391,165,401,336,458,0,490);
    } else if(scene===1){
      poly(ink,630,375,717,326,960,290,960,430);
      poly("#ffdfb2",748,334,760,193,793,193,806,334);
      poly("#c2474e",752,275,756,231,797,231,801,275);
      poly("#84355377",780,333,780,198,793,198,806,333);
      rect(746,188,60,10,ink); rect(755,159,42,30,ink); rect(762,163,28,21,"#ffef9d");
      poly(ink,741,159,776,131,811,159);
      glow(776,173,32+27*(1+cos(2*t)),"#ffe47dbb");
      for(let i=0;i<6;i++){
        const x=405+22*t+32*i,y=95+i*7+10*sin(i+t);
        const dy=8*sin(4*t+i);
        poly(ink,x-12,y+dy,x,y,x+11,y+dy,x,y+4);
      }
      c.save(); c.translate(130+32*t,407+3*sin(2*t)); c.rotate(.04*sin(1.9*t));
      poly(ink,-70,0,70,-5,46,15,-49,15);rect(-2,-115,3,116,ink);
      poly("#fff4d4",4,-110,52,-13,5,-10);poly("#ee7047",-6,-83,-6,-11,-55,-11);
      c.restore();
    } else if(winter){
      for(let i=0;i<7;i++)rect(i*166-34,316,24,120,ink);
      rect(0,312,960,17,ink);rect(0,310,960,3,"#e4eeff");
      for(let i=0;i<5;i++){
        const x=-125+151*t-i*220;
        rect(x,251,215,58,"#cee3ef");rect(x,286,215,10,"#b24451");
        rect(x,302,215,8,ink);rect(x+4,248,205,4,"#fff");
        for(let k=0;k<8;k++)rect(x+8+k*25,261,18,20,k===7||rnd(i*8+k)>.42?"#ffca81":"#343452");
        if(!i)glow(x+212,294,35,"#ffe699");
      }
      for(let i=0;i<320;i++){
        const size=.6+3*rnd(i+46)**3;
        oval((rnd(i)*960+13*t+8*sin(i+t))%960,(rnd(i+400)*540+t*(19+size*16))%540,size,size,"#ecf7ffbf");
      }
    } else {
      // A footbridge framed by flowering boughs.
      for(let x=0;x<=960;x+=4){
        const y=299+.00071*(x-510)**2;
        rect(x,y,5,20,ink);rect(x,y-32,5,5,"#a33954");
        if(x%32===0)rect(x,y-38,5,40,"#a33954");
      }
      poly(ink,0,417,102,395,146,219,319,88,123,176,0,349);
      poly(ink,0,195,215,81,510,38,218,47,0,104);
      for(let i=1;i<360;i++){
        const x=620*rnd(i)**2,y=195*rnd(i+370)*(1-x/650);
        oval(x+3*sin(i+t),y,8+13*rnd(i+119),10,["#c64e79","#f38799","#ffd0cc","#fff4db"][i%4]);
      }
      for(let i=1;i<99;i++){
        const x=(rnd(i)*960+t*46+16*sin(t+i))%960,y=(rnd(i+170)*540+29*t)%540;
        oval(x,y,3+5*rnd(i+16),2+sin(t+i),i%3?"#ffe0dd":"#ff8498",t+i);
      }
    }
    const vignette=c.createRadialGradient(480,270,170,480,270,580);
    vignette.addColorStop(0,"transparent");vignette.addColorStop(1,"#160d334d");
    rect(0,0,960,540,vignette);
    frames.push(canvas.toDataURL("image/jpeg",.94).split(",")[1]);
  }
  return frames;
}

// Original, wordless plucked tones. No music or voices from a provider.
function score(scene) {
  const rate=44100, data=Buffer.alloc(seconds*rate*2);
  const melody=[[0,7,12,14,16,11,7,4],[0,4,7,12,11,7,9,4],[12,7,3,0,10,7,3,5],[7,9,12,16,14,12,9,4]][scene];
  for(let beat=0;beat<16;beat++){
    const hz=[220,196,247,262][scene]*2**(melody[beat%8]/12);
    for(let i=0;i<rate*3;i++){
      const index=beat*rate*.75+i;
      if(index>=rate*seconds)break;
      const t=i/rate, phase=t*hz*2*Math.PI;
      const shape=Math.exp(-1.7*t)*Math.min(1,50*t,4*(seconds-index/rate),10*(3-t));
      const value=shape*(Math.sin(phase)+.23*Math.sin(2.003*phase)+.31*Math.sin(.5*phase));
      data.writeInt16LE(data.readInt16LE(index*2)+Math.round(4100*value),index*2);
    }
  }
  return data;
}

export async function render(page, directory, scene, slug) {
  const filename=slug+".mp4", poster=slug+".jpg";
  const path=join(directory,filename), audio=path+".pcm";
  await writeFile(audio,score(scene));
  const proc=spawn("ffmpeg",["-loglevel","error","-f","image2pipe","-framerate",String(fps),"-vcodec","mjpeg","-i","pipe:0",
    "-f","s16le","-ar","44100","-ac","1","-i",audio,"-c:v","libx264","-threads","2","-crf","19","-preset","veryfast",
    "-pix_fmt","yuv420p","-movflags","+faststart","-c:a","aac","-b:a","96k",path],{stdio:["pipe","ignore","inherit"]});
  const done=once(proc,"close");
  try {
    for(let start=0;start<seconds*fps;start+=8) {
      const frames=await page.evaluate(paint,{scene,start,fps});
      const chunk=Buffer.concat(frames.map(data=>Buffer.from(data,"base64")));
      if(start===fps*5) await writeFile(join(directory,poster),Buffer.from(frames[0],"base64"));
      if(!proc.stdin.write(chunk)) await once(proc.stdin,"drain");
    }
  } finally {
    proc.stdin.end();
    const [code]=await done;
    await unlink(audio);
    assert.equal(code,0);
  }
  const probe=JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-show_format","-of","json",path]));
  assert.deepEqual(probe.streams.map(s=>s.codec_name),["h264","aac"]);
  const durationMs=Math.round(Number(probe.format.duration)*1000);
  assert.ok(Math.abs(durationMs-seconds*1000)<50);
  return {filename,poster,durationMs,bytes:Number(probe.format.size),checksum:await fingerprint(path)};
}
