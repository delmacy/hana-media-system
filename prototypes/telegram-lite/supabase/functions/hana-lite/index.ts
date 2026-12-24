import { parse } from "./parse.mjs"
import { createClient } from "npm:@supabase/supabase-js@2"
import { createHash, timingSafeEqual } from "node:crypto"

const env = (key:string) => Deno.env.get(key) || ""
const channel = env("HANA_CHANNEL_ID")
const fingerprint = env("HANA_WEBHOOK_SHA256") || (env("HANA_WEBHOOK_SECRET").length>=32 ? createHash("sha256").update(env("HANA_WEBHOOK_SECRET")).digest("hex") : "")
const headers = {"Access-Control-Allow-Origin":"*", "Cache-Control":"no-store"}
const reply = (data:unknown,status=200) => Response.json(data,{status,headers})
const bytes = (s:string)=>new TextEncoder().encode(s)

Deno.serve(async req=>{
  if (!/^-100[1-9]\d+$/.test(channel)) return reply(null,503)
  const path = new URL(req.url).pathname
  const read = req.method==="GET" && path.endsWith("/catalog")
  if (!read) {
    if (req.method!=="POST" || !path.endsWith("/telegram")) return reply(null,404)
    const supplied = req.headers.get("X-Telegram-Bot-Api-Secret-Token") || ""
    if (!supplied || !/^[a-f0-9]{64}$/.test(fingerprint) || !timingSafeEqual(bytes(createHash("sha256").update(supplied).digest("hex")),bytes(fingerprint))) return reply(null,403)
  }
  const key = env("SUPABASE_SERVICE_ROLE_KEY") || JSON.parse(env("SUPABASE_SECRET_KEYS")||"{}").default
  const db = createClient(env("SUPABASE_URL"),key,{auth:{persistSession:false}})
  const table = () => db.from("hana_lite_chapters")
  if (read) {
    const rows = []
    let last=0
    for (;;) {
      const {data,error}=await db.from("hana_lite_feed").select("message_id,slug,number,title,url,summary,tags,auto_tags")
        .eq("channel",channel).gt("message_id",last).order("message_id").limit(500)
      if (error) return reply(null,503)
      if (!data?.length) break
      rows.push(...data)
      last=data[data.length-1].message_id
      if(data.length<500)break
    }
    const seen=new Set()
    return reply(rows.reverse().filter(row=>{
      const id=row.slug+":"+row.number
      if(seen.has(id))return false
      seen.add(id);return true
    }).map(({slug,number,title,url,summary,tags,auto_tags})=>({slug,number,title,url,summary,tags:[...new Set([...(tags||[]),...(auto_tags||[])])]})))
  }
  const row = parse(await req.json().catch(()=>({})) || {},channel)
  if (!row) return reply(true)
  const result = row.remove
    ? await table().delete().eq("channel",channel).eq("message_id",row.remove)
    : await table().upsert({...row,channel},{onConflict:"channel,message_id"})
  return result.error ? reply(null,503) : reply(true)
})
