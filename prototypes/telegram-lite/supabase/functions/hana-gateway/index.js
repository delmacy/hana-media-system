import {createClient} from "npm:@supabase/supabase-js@2"
import {load} from "npm:cheerio@1.0.0/slim"
import {timingSafeEqual,createHash} from "node:crypto"
import {check,locate,payload,extract,Problem} from "./core.mjs"
const env=k=>Deno.env.get(k)||""
const allowed=env('HANA_SOURCES').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean)
const token=env('HANA_BOT_TOKEN'), admin=env('HANA_ADMIN_KEY')
const dest=env('HANA_CHANNEL_ID')
const missing=[!/^-100[1-9]\d+$/.test(dest)&&'HANA_CHANNEL_ID',!token&&'HANA_BOT_TOKEN',!allowed.length&&'HANA_SOURCES'].filter(Boolean)
const cors={'Access-Control-Allow-Origin':'https://delmacy.github.io','Access-Control-Allow-Headers':'content-type,x-hana-admin','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'}
const send=(data,status=200)=>Response.json(data,{status,headers:cors})
const hash=v=>createHash('sha256').update(v).digest()
const db=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY")||JSON.parse(env("SUPABASE_SECRET_KEYS")||"{}").default,{auth:{persistSession:false}})
async function read(q){const {data,error}=await q;if(error)throw Error('database');return data}
async function preview(source){
 const src=locate(source,allowed)
 if(src.mp4||src.from)return {links:[src.url]}
 const r=await fetch(src.url,{redirect:'manual',headers:{Accept:'text/html'},signal:AbortSignal.timeout(9000)})
 check(r.ok&&r.headers.get('content-type')?.includes('text/html'),'Página HTML não disponível. Use a URL final pública.')
 const dec=new TextDecoder()
 let html='',n=0
 for await(const chunk of r.body){
  n+=chunk.length;check(n<=1500000,'Página maior que 1,5 MB.')
  html+=dec.decode(chunk,{stream:true})
 }
 return extract(load(html+dec.decode()),src,allowed)
}
async function telegram(method,args){
 const response=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(32000)})
 const body=await response.json()
 if(body.ok!==true&&response.status>=400&&response.status<500)throw new Problem('Telegram recusou a operação ('+response.status+'). Verifique a fonte, tamanho, bot e permissões.')
 if(!body.ok)throw Error('Telegram')
 return body.result
}
async function checkBot(){
 const me=await telegram('getMe',{})
 check(me.username?.toLowerCase()==='hanamedia_bot','O token deve pertencer ao @HanaMedia_bot.')
 const member=await telegram('getChatMember',{chat_id:dest,user_id:me.id})
 check(member.can_post_messages,'Ative Publicar mensagens no canal de destino.')
}
const jobs=()=>db.from('hana_imports')
async function run(){
 const [pending]=await read(jobs().select('id').eq('status','pending').order('created_at').order('number').limit(1))
 if(!pending)return
 const [job]=await read(jobs().update({status:'working',updated_at:new Date()}).eq('id',pending.id).eq('status','pending').select())
 if(!job)return
 const save=(status,note='',message_id=null)=>read(jobs().update({status,note,message_id,updated_at:new Date()}).eq('id',job.id))
 let sent=false,mid=null
 try{
  check(!missing.length,'Configuração incompleta.')
  locate(job.source_url,allowed)
  const media=locate(job.media_url,allowed)
  const [exists]=await read(db.from('hana_lite_chapters').select('message_id').eq('channel',dest).eq('slug',job.slug).eq('number',job.number).limit(1))
  check(!exists,'Capítulo já cadastrado no canal.')
  check(media.from!==dest,'Origem e destino são o mesmo canal.')
  await checkBot()
  if(!media.from){
   const h=await fetch(media.url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(7000)})
   check(h.ok&&h.headers.get('content-type')?.toLowerCase().startsWith('video/mp4'),'MP4 não disponível diretamente.')
   const bytes=Number(h.headers.get('content-length'))
   check(bytes>0&&bytes<=20000000,'O link precisa informar tamanho de até 20 MB.')
  }
  await save('sending');sent=true
  const post=media.from ? await telegram('forwardMessage',{chat_id:dest,from_chat_id:media.from,message_id:media.id}) :
   await telegram('sendVideo',{chat_id:dest,video:media.url,caption:'#hana '+job.slug+' '+job.number+'\n'+job.title+'\n\n'+job.credit,supports_streaming:true})
  mid=post.message_id
  if(!post.video&&!post.document?.mime_type?.startsWith('video/'))return await save('review','Mensagem encaminhada sem vídeo. Confira o canal.',mid)
  await read(db.from('hana_lite_chapters').upsert({channel:dest,message_id:mid,slug:job.slug,number:job.number,title:job.title,url:'https://t.me/c/'+dest.slice(4)+'/'+mid},{onConflict:'channel,message_id'}))
  await save('published','',mid)
 }catch(e){
  if(e instanceof Problem)await save('failed',e.message)
  else if(sent)await save('review','Confirme no canal antes de reenviar.',mid)
  else await save('failed','Não foi possível verificar a origem ou o bot.')
 }
}
Deno.serve(async req=>{
 try{
  if(req.method==='OPTIONS')return new Response(null,{headers:cors})
  if(req.method!=='POST')return send({error:'Use POST.'},405)
  const route=new URL(req.url).pathname.split('/').pop()
  if(route==='run'){
   const ticket=req.headers.get('x-hana-ticket')||''
   if(!/^[a-f0-9-]{36}$/.test(ticket))return send({},403)
   const ok=await read(db.from('hana_ticks').delete().eq('ticket',ticket).gt('valid_until',new Date().toISOString()).select('ticket'))
   if(!ok.length)return send({},403)
   await run();return send({ok:true})
  }
  if(admin.length<32)return send({error:'Configure HANA_ADMIN_KEY no Supabase com 32 ou mais caracteres.'},503)
  if(!timingSafeEqual(hash(admin),hash(req.headers.get('x-hana-admin')||'')))return send({error:'Chave inválida.'},403)
  if(route==='list')return send({ready:!missing.length,missing,sources:allowed,rows:await read(jobs().select('title,number,tags,auto_tags,status,note').order('created_at',{ascending:false}).order('number').limit(100))})
  if(Number(req.headers.get('content-length'))>240000)return send({},413)
  const body=await req.json()
  if(route==='preview')return send(await preview(body.source))
  if(route==='enqueue'){
   check(!missing.length,'Configuração pendente: '+missing.join(', '))
   const batch=payload(body,allowed)
   await checkBot()
   const {error}=await jobs().insert(batch)
   if(error?.code==='23505')return send({error:'Capítulo já publicado ou em processamento. Confira a fila.'},409)
   if(error)throw Error()
   return send({count:batch.length})
  }
  return send({},404)
 }catch(e){return send({error:e instanceof Problem?e.message:'Falha ao consultar serviço ou origem. Revise o endereço.'},e instanceof Problem?400:502)}
})