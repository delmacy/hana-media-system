import assert from "node:assert/strict"
import {load} from "cheerio/slim"
import {readFileSync} from "node:fs"
import {createHash,timingSafeEqual} from "node:crypto"
import {locate,check,extract,Problem,payload} from "./core.mjs"
const allowed=['media.example.org','@canalteste','-10012345678']
const source='https://media.example.org/chapter'
const page=load('<meta property="og:title" content="A novela"><meta name="description" content="Romance"><video src="/01.mp4"></video><a href="/02.mp4">2</a><a href="https://site.test/03.mp4">3</a>')
const data=extract(page,locate(source,allowed),allowed)
assert.equal(data.title,'A novela')
assert.deepEqual(data.links,['https://media.example.org/01.mp4','https://media.example.org/02.mp4'])
assert.equal(locate('https://t.me/c/12345678/42',allowed).from,'-10012345678')
assert.equal(locate('https://t.me/CanalTeste/1',allowed).from,'@canalteste')
for(const u of ['http://media.example.org/1.mp4','https://media.example.org:8443/','https://media.example.org@localhost/','https://media.example.org/1.mp4?token=abc','https://t.me/outro/1','https://127.0.0.1/'])assert.throws(()=>locate(u,allowed))
const body={...data,permit:true,first:1,slug:'teste',tags:'A,B,A',license:'CC BY',credit:'Teste',source}
const jobs=payload(body,allowed)
assert.equal(jobs[1].number,2)
assert.deepEqual(jobs[0].tags,['A','B'])
assert.throws(()=>payload({...body,permit:false},allowed))
assert.throws(()=>payload({...body,links:[data.links[0],data.links[0]]},allowed))
const src=readFileSync(new URL('./index.js',import.meta.url),'utf8').replace(/^import .*$/gm,'')
const mock=(outcome)=>{
 const row={...jobs[0],id:1,status:'pending'},saved=[]
 const db={from:table=>{
  let patch
  const q={select(){return this},eq(){return this},order(){return this},limit(){return {data:table==='hana_imports'?[row]:[]}},update(p){patch=p;return this},then(cb){Object.assign(row,patch);cb({data:[row]})},upsert(p){saved.push(p);return {data:[p]}}}
  return q
 }}
 let handler
 const Deno={env:{get:k=>({HANA_SOURCES:allowed.join(',')+',interactive-examples.mdn.mozilla.net',HANA_ADMIN_KEY:'a'.repeat(32),HANA_BOT_TOKEN:'fake',HANA_CHANNEL_ID:'-10090000000',SUPABASE_SERVICE_ROLE_KEY:'fake'}[k])},serve:f=>handler=f}
 const fetch=async(url,options)=>{
  if(url==='https://interactive-examples.mdn.mozilla.net/pages/tabbed/video.html')return new Response('<div id="html-editor"><pre><code>&lt;video>&lt;source src="/media/cc0-videos/flower.mp4"/>&lt;/video></code></pre></div>',{headers:{'Content-Type':'text/html'}})
  if(options.method==='HEAD')return new Response(null,{headers:{'Content-Type':'video/mp4','Content-Length':outcome==='large'?'40000000':'1000'}})
  if(url.endsWith('/getMe'))return Response.json({ok:true,result:{id:2,username:'HanaMedia_bot'}})
  if(url.endsWith('/getChatMember'))return Response.json({ok:true,result:{can_post_messages:true}})
  assert.ok(url.endsWith('/sendVideo'))
  if(outcome==='timeout')throw Error()
  return Response.json({ok:true,result:{message_id:8,video:{}}})
 }
 const run=new Function('Deno','createClient','createHash','timingSafeEqual','check','locate','payload','extract','Problem','load','fetch',src+';return run')(Deno,()=>db,createHash,timingSafeEqual,check,locate,payload,extract,Problem,load,fetch)
 return {row,saved,run,handler}
}
for(const [scenario,expected] of [['ok','published'],['timeout','review'],['large','failed']]){
 const m=mock(scenario)
 assert.equal((await m.handler(new Request('https://example.org/list',{method:'POST'}))).status,403)
 await m.run()
 assert.equal(m.row.status,expected)
 assert.equal(m.saved.length,scenario==='ok'?1:0)
}
const m=mock('ok')
const response=await m.handler(new Request('https://example.org/preview',{method:'POST',headers:{'x-hana-admin':'a'.repeat(32)},body:JSON.stringify({source:'https://interactive-examples.mdn.mozilla.net/pages/tabbed/video.html'})}))
assert.deepEqual((await response.json()).links,['https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'])
console.log('Import gateway checks passed.')
