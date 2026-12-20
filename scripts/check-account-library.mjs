import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { reservePlaybackSession } from "@hana/database";

const workId=randomUUID(),seasonId=randomUUID(),episodeId=randomUUID();
const work={id:workId,slug:"obra-biblioteca",title:"Minha obra de teste",seasons:[
  {id:seasonId,number:"1",title:null,episodes:[{id:episodeId,number:"1",title:"Episódio integrado",durationMs:null}]}
]};

// The browser downloads the repository's synthetic clip directly from this loopback fixture.
// Only catalog metadata and the media origin are stubbed. All private data uses Nest and SQL.
export async function fixture(){
  const video=await readFile(new URL("../apps/web/features/playback/fixtures/synthetic-sample.mp4",import.meta.url));
  const server=createServer((req,res)=>{
    const path=req.url.split("?")[0];
    if(path==="/api/v1/catalog/works/"+workId){
      res.setHeader("Content-Type","application/json");res.end(JSON.stringify(work));return;
    }
    if(path!=="/synthetic.mp4"){res.writeHead(404);res.end();return;}
    const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||"");
    const start=m?Number(m[1]):0,end=Math.min(video.length-1,m?.[2]?Number(m[2]):video.length-1);
    if(start>end){res.writeHead(416);res.end();return;}
    res.setHeader("Accept-Ranges","bytes");res.setHeader("Content-Type","video/mp4");
    if(m)res.setHeader("Content-Range","bytes "+start+"-"+end+"/"+video.length);
    res.setHeader("Content-Length",end-start+1);
    res.writeHead(m?206:200);res.end(video.subarray(start,end+1));
  });
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port;
  return {base,close:()=>server.close(),delivery:async(_,id)=>id===episodeId?base+"/synthetic.mp4":null};
}
async function request(page,action,body={}){
  return page.evaluate(async({action,body})=>{
    const r=await fetch("/api/library/"+action,{method:"POST",headers:{"Content-Type":"application/json","X-Hana-Request":"1"},body:JSON.stringify(body)});
    return {status:r.status,data:await r.json()};
  },{action,body});
}
const button=(page,name)=>page.getByRole("button",{name,exact:true});
const link=(page,name)=>page.getByRole("link",{name,exact:true});
const waitFor=(page,action,status=200)=>page.waitForResponse(r=>r.url().endsWith("/api/library/"+action)&&r.status()===status,{timeout:10000});

export async function exercise({page,remote,outsider,origin,account,other,firstId,secondId,pool,base}){
  for(const p of [page,remote,outsider])p.setDefaultTimeout(10000);
  const ids=[account,other];
  const duration=await page.evaluate(url=>new Promise((resolve,reject)=>{
    const video=document.createElement("video");
    video.onloadedmetadata=()=>resolve(Math.round(video.duration*1000));video.onerror=()=>reject(Error("fixture"));
    video.src=url;
  }),base+"/synthetic.mp4");
  assert.ok(duration>1000);
  try{
    await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,1)",[workId]);
    await pool.query("INSERT INTO catalog_season_ref(season_id,work_id,source_revision) VALUES($1,$2,1)",[seasonId,workId]);
    await pool.query("INSERT INTO catalog_episode_ref(episode_id,season_id,source_revision) VALUES($1,$2,1)",[episodeId,seasonId]);
    await pool.query("INSERT INTO media_asset(id,episode_id,media_kind,provider,status,duration_ms,is_active) VALUES($1,$2,'episode-video','mock','ready',$3,true)",[randomUUID(),episodeId,duration]);
    assert.equal((await request(page,"resume",{workId,episodeId})).status,403);
    assert.equal((await request(page,"favorite",{workId,saved:true,accountId:other})).status,400);
    for(const id of [firstId,secondId]){
      const result=await reservePlaybackSession(pool,{consumerSessionId:id,accountId:account,episodeId,slotLimit:3,
        now:new Date(),expiresAt:new Date(Date.now()+120000)});
      assert.equal(result.status,"reserved");
    }
    assert.equal((await request(outsider,"resume",{workId,episodeId})).status,403);
    await page.goto(origin+"/conta/configuracoes");
    for(const label of ["Legendas","Próximo automático"]){
      const saved=waitFor(page,"settings");await page.getByLabel(label).uncheck();await saved;
    }
    const settings=waitFor(page,"settings");
    await page.getByLabel("Velocidade padrão").selectOption("1.25");await settings;
    assert.equal((await request(remote,"preferences")).data.speed,1.25);
    assert.equal((await request(outsider,"preferences")).data.speed,1);
    await page.goto(origin+"/obra/"+work.slug+"?id="+workId);
    await button(page,"Minha lista").click();await button(page,"Remover da lista").waitFor();
    await remote.goto(origin+"/biblioteca");await link(remote,work.title).waitFor();
    assert.equal((await request(outsider,"library",{mode:"saved",cursor:""})).data.items.length,0);
    console.log("Library: private favorites, preferences and reservation checks passed");
    await button(page,"Episódio integrado").click();
    await page.waitForFunction(()=>document.querySelector("video")?.readyState>=1);
    const target=Math.floor(duration*0.42);
    const first=waitFor(page,"checkpoint");
    await page.locator("video").evaluate((video,ms)=>{video.currentTime=ms/1000;},target);await first;
    await button(remote,"Continuar").click();await link(remote,"Continuar assistindo").click();
    await remote.waitForFunction(ms=>Math.abs(document.querySelector("video")?.currentTime*1000-ms)<30,target);
    assert.equal(await remote.locator("video").evaluate(v=>v.playbackRate),1.25);
    await button(remote,"Configurações").click();
    assert.equal(await remote.getByLabel("Legendas").isChecked(),false);
    assert.equal(await remote.getByLabel("Próximo automático").isChecked(),false);
    await button(remote,"Fechar").click();
    const back=waitFor(remote,"checkpoint");
    await remote.locator("video").evaluate((v,ms)=>{v.currentTime=ms/2000;},target);await back;
    const stale=waitFor(page,"checkpoint",409);
    await page.locator("video").evaluate(v=>{v.currentTime=v.duration*.75;});await stale;
    await page.getByText(/Outro aparelho atualizou/).waitFor();
    await button(page,"Recarregar").click();
    await page.waitForFunction(ms=>Math.abs(document.querySelector("video")?.currentTime*1000-ms/2)<30,target);
    console.log("Library: exact resume, rewind and stale browser rejection passed");
    const end=remote.waitForResponse(r=>r.url().endsWith("/api/library/checkpoint") && r.request().postDataJSON().completed===true && r.ok());
    await remote.locator("video").evaluate(async v=>{v.currentTime=Math.max(0,v.duration-.3);await v.play();});await end;
    await page.goto(origin+"/biblioteca");await button(page,"Concluídos").click();await link(page,"Reassistir").waitFor();
    await button(page,"Remover do histórico").click();await button(page,"Confirmar remoção").click();
    await page.getByText("Ainda não há obras aqui.").waitFor();
    const after=await request(remote,"workstate",{workId});
    assert.equal(after.data.saved,true);assert.deepEqual(after.data.progress,[]);
    await button(page,"Minha lista").click();await button(page,"Remover da lista").click();
    await page.getByText("Ainda não há obras aqui.").waitFor();
    assert.equal((await request(remote,"library",{mode:"saved",cursor:""})).data.items.length,0);
    assert.equal((await request(outsider,"library",{mode:"history",cursor:""})).data.items.length,0);
    await remote.goto(origin+"/");await page.goto(origin+"/conta/dispositivos");
    console.log("Library: completion, history deletion and independent removal of favorites passed");
  }finally{
    await pool.query("DELETE FROM access.playback_session WHERE episode_id=$1",[episodeId]);
    await pool.query("DELETE FROM engagement.library_item WHERE account_id=ANY($1::uuid[])",[ids]);
    await pool.query("DELETE FROM media_asset WHERE episode_id=$1",[episodeId]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id=$1",[episodeId]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id=$1",[seasonId]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id=$1",[workId]);
  }
}
