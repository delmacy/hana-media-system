import { parse } from "./parse.mjs"
import { createClient } from "npm:@supabase/supabase-js@2"
import { createHash, timingSafeEqual } from "node:crypto"

const env = (key:string) => Deno.env.get(key) || ""
const channel = env("HANA_CHANNEL_ID")
const fingerprint = env("HANA_WEBHOOK_SHA256") || (env("HANA_WEBHOOK_SECRET").length>=32 ? createHash("sha256").update(env("HANA_WEBHOOK_SECRET")).digest("hex") : "")
const headers = {"Access-Control-Allow-Origin":"*", "Cache-Control":"no-store"}
const reply = (data:unknown,status=200) => Response.json(data,{status,headers})
const bytes = (s:string)=>new TextEncoder().encode(s)

import { Buffer } from "node:buffer"
const token=env("HANA_BOT_TOKEN")
async function bot(method:string,body={}) {
  const res=await fetch("https://api.telegram.org/bot"+token+"/"+method,{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),
    redirect:"error",signal:AbortSignal.timeout(7000)
  })
  const data=await res.json()
  if(!data.ok)throw Error("Telegram unavailable")
  return data.result
}
Deno.serve(async req=>{
  if (!/^-100[1-9]\d+$/.test(channel)) return reply(null,503)
  const path = new URL(req.url).pathname
  const read = req.method==="GET" && path.endsWith("/catalog")
  const image=req.method==="GET" && path.match(/\/covers\/([1-9]\d{0,12})\/([a-f0-9]{64})\.jpg$/)
  const supplied=req.headers.get("X-Telegram-Bot-Api-Secret-Token")||""
  if (!read && !image) {
    if (req.method!=="POST" || !["/telegram","/configure","/check","/cover"].some(p=>path.endsWith(p))) return reply(null,404)
    if (fingerprint.length!==64 || !supplied || !timingSafeEqual(bytes(createHash("sha256").update(supplied).digest("hex")),bytes(fingerprint))) return reply(null,403)
  }
  const key = env("SUPABASE_SERVICE_ROLE_KEY") || JSON.parse(env("SUPABASE_SECRET_KEYS")||"{}").default
  const db = createClient(env("SUPABASE_URL"),key,{auth:{persistSession:false}})
  const table = () => db.from("hana_lite_chapters")
  const covers=()=>db.from("hana_lite_covers")
  if(image){
    const {data,error}=await covers().select("jpeg").eq("channel",channel).eq("message_id",image[1]).eq("digest",image[2]).maybeSingle()
    if(!data)return reply(null,error?503:404)
    return new Response(new Uint8Array(Buffer.from(data.jpeg,"base64")),{headers:{...headers,"Content-Type":"image/jpeg","Cache-Control":"public,max-age=86400,immutable","X-Content-Type-Options":"nosniff"}})
  }
  async function save(id:number,jpg:Uint8Array,origin:string){
    if(jpg.length>300000||jpg[0]!==255||jpg[1]!==216||jpg[2]!==255)return false
    const digest=createHash("sha256").update(jpg).digest("hex")
    const {error}=await covers().upsert({channel,message_id:id,digest,jpeg:Buffer.from(jpg).toString("base64"),origin},
      {onConflict:"channel,message_id",ignoreDuplicates:origin==="telegram"})
    return !error
  }
  if(path.endsWith("/cover")){
    const id=Number(new URL(req.url).searchParams.get("message_id"))
    if(!Number.isSafeInteger(id)||id<1||req.headers.get("content-type")!=="image/jpeg"||Number(req.headers.get("content-length"))>300000)return reply(null,400)
    return await save(id,new Uint8Array(await req.arrayBuffer()),"curated")?reply(true):reply(false,422)
  }
  if(path.endsWith("/configure")||path.endsWith("/check")){
    try{
      const url=env("SUPABASE_URL")+"/functions/v1/hana-lite/telegram"
      const [me,info]=await Promise.all([bot("getMe"),bot("getWebhookInfo")])
      const previous=!info.url?"empty":info.url===url?"same":"other"
      if(path.endsWith("/configure")){
        if(previous==="other"||me.username.toLowerCase()!=="hanamedia_bot")return reply({previous,bot:me.username},409)
        const updates=["channel_post","edited_channel_post"]
        await bot("setWebhook",{url,secret_token:supplied,allowed_updates:info.url&&!info.allowed_updates?.length?[]:[...new Set([...(info.allowed_updates||[]),...updates])],max_connections:1,drop_pending_updates:false})
      }
      const after=await bot("getWebhookInfo")
      return reply({previous,bot:me.username,verified:after.url===url,allowed:after.allowed_updates,pending:after.pending_update_count,lastErrorAt:after.last_error_date})
    }catch{return reply(false,502)}
  }
  if (read) {
    const rows = []
    let last=0
    for (;;) {
      const {data,error}=await db.from("hana_lite_feed").select("message_id,slug,number,title,url,summary,tags,auto_tags")
        .eq("channel",channel).gt("message_id",last).order("message_id").limit(500)
      if (error) return reply(null,503)
      if (!data?.length) break
      const {data:images,error:failed}=await covers().select("message_id,digest").eq("channel",channel).gt("message_id",last).lte("message_id",data[data.length-1].message_id)
      if(failed)return reply(null,503)
      const lookup=new Map(images?.map(x=>[x.message_id,"covers/"+x.message_id+"/"+x.digest+".jpg"]))
      rows.push(...data.map(row=>({...row,cover:lookup.get(row.message_id)})))
      last=data[data.length-1].message_id
      if(data.length<500)break
    }
    const seen=new Set()
    return reply(rows.reverse().filter(row=>{
      const id=row.slug+":"+row.number
      if(seen.has(id))return false
      seen.add(id);return true
    }).map(({cover,slug,number,title,url,summary,tags,auto_tags})=>({cover,slug,number,title,url,summary,tags:[...new Set([...(tags||[]),...(auto_tags||[])])]})))
  }
  const update=await req.json().catch(()=>({})) || {}
  const row = parse(update,channel)
  if (!row) return reply(true)
  const result = row.remove
    ? await table().delete().eq("channel",channel).eq("message_id",row.remove)
    : await table().upsert({...row,channel},{onConflict:"channel,message_id"})
  if(result.error)return reply(null,503)
  if(!row.remove){
    const msg=update.channel_post??update.edited_channel_post
    const media=msg.video??msg.document
    const options=[...(media.cover||[])].reverse().concat(media.thumbnail||[])
    for(const photo of options){
      if(!photo.file_id||photo.file_size>300000)continue
      try{
        const f=await bot("getFile",{file_id:photo.file_id})
        if(!f.file_path||f.file_size>300000)continue
        const res=await fetch("https://api.telegram.org/file/bot"+token+"/"+f.file_path,{redirect:"error",signal:AbortSignal.timeout(6000)})
        if(res.ok&&await save(row.message_id,new Uint8Array(await res.arrayBuffer()),"telegram"))break
      }catch{continue}
    }
  }
  return reply(true)
})

