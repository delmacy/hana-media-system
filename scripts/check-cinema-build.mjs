import { spawn } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";

const cwd=new URL("../apps/web/",import.meta.url);
const bundle=new URL(".next/standalone/",cwd);
const output=existsSync(new URL("apps/web/server.js",bundle)) ? new URL("apps/web/",bundle) : bundle;
const entry=new URL("server.js",output);
assert.ok(existsSync(entry),"Next standalone entry point missing");
for(const folder of ["public",".next/static"]){
  cpSync(new URL(folder,cwd),new URL(folder,output),{recursive:true});
}
const item={id:"11111111-1111-4111-8111-111111111111",slug:"obra-ci",title:"Exemplo publicado CI"};
let curated=false;
const stub=createServer((req,res)=>{
  const url=new URL(req.url,"http://localhost");
  assert.equal(url.searchParams.get("territory"),"BR");
  assert.equal(url.searchParams.get("scope"),"doramas");
  assert.equal(url.searchParams.get("channel"),"web");
  res.setHeader("Content-Type","application/json");
  if(url.pathname==="/api/v1/catalog/home"){
    res.end(JSON.stringify(curated?{stage:[item],shelves:[{title:"Seleção da semana",items:[item]}]}:{stage:[],shelves:[]}));return;
  }
  res.end(JSON.stringify(url.pathname==="/api/v1/search"?{items:[item],nextCursor:null}:{...item,summary:"Sinopse editorial publicada",year:"2026",cast:"Pessoa A, Pessoa B",seasons:[]}));
});
stub.listen(0,"127.0.0.1");
await once(stub,"listening");
const server=spawn(process.execPath,[fileURLToPath(entry)],
  {cwd:output,stdio:"inherit",env:{...process.env,HOSTNAME:"127.0.0.1",PORT:"3197",NODE_ENV:"production",HANA_CLASSIC_PREVIEW:"1",
    HANA_CATALOG_URL:"http://127.0.0.1:"+stub.address().port,HANA_CATALOG_SCOPE:"doramas",HANA_CATALOG_CHANNEL:"web",HANA_CATALOG_TERRITORY:"BR"}});
const get=path=>fetch("http://127.0.0.1:3197"+path,{redirect:"manual",signal:AbortSignal.timeout(12000)});
try {
  for(let i=0;i<60;i++){try{await get("/");break;}catch{await wait(250);}}
  assert.equal((await get("/cinema/fonts/inter.ttf")).status,200);
  for(const path of ["/admin","/admin/obras","/dev/home","/api/dev/cinema/blossom.webp","/api/dev/player-fixture?asset=video","/catalogo/animes"]){
    assert.equal((await get(path)).status,404,path);
  }
  for(const path of ["/","/login","/conta/pagamentos","/assistir/obra-ci/t1e1","/buscar?q=teste","/obra/obra-ci?id="+item.id]){
    const response=await get(path);
    assert.equal(response.status,200,path);
    const html=await response.text();
    assert.doesNotMatch(html,/Quando Floresce|Central editorial|Editar obra|Simular aprovação|<video|123456/,path);
    if(path.startsWith("/buscar")||path.startsWith("/obra")) assert.ok(html.includes(item.title),path);
    if(path==="/") {
      assert.ok(html.includes("<title>HANA Media System</title>"));
      assert.ok(html.includes('<h1 id="home-title">Doramas</h1>'));
      assert.ok(html.includes("Obras publicadas aparecerão aqui"));
      const scripts=[...html.matchAll(/<script[^>]* src="([^"]+)"/g)];
      assert.ok(scripts.length);
      for(const [,src] of scripts) {
        const script=await get(src);
        assert.equal(script.status,200,src);
        assert.doesNotMatch(await script.text(),/Central editorial|Editar obra|Registrar atendimento|hana.preview.studio/,src);
      }
    }
  }
  curated=true;
  for(const path of ["/","/catalogo/doramas","/obra/obra-ci","/obra/"+item.id]){
    const response=await get(path);
    assert.equal(response.status,200,path);
    const html=await response.text();
    assert.ok(html.includes(item.title),path);
    assert.ok(!html.includes("Obra indisponível"),path);
    if(path==="/")assert.ok(html.includes("Seleção da semana"));
    if(path.startsWith("/obra/"))assert.ok(html.includes("Sinopse editorial publicada"),path);
  }
  const map=await (await get("/mapa")).text();
  for(const path of ["/nao-encontrada","/privacidade","/termos"])
    assert.ok(!map.includes('href="'+path+'"'),path);
  for(const path of ["/conta/pagamentos","/conta/regularizar","/ajuda/relatar","/vincular"])
    assert.ok(map.includes('href="'+path+'"'),path);
  console.log("Cinema production checks passed");
} finally {server.kill();stub.close();}
