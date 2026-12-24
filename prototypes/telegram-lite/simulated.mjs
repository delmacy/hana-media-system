import {stripTypeScriptTypes} from 'node:module'
import {readFileSync} from 'node:fs'
import {createHash,timingSafeEqual} from 'node:crypto'
import {parse} from './supabase/functions/hana-lite/parse.mjs'
import assert from 'node:assert/strict'
const secret='x'.repeat(64)
let handler
let rows=[]
let Deno={env:{get:key=>({HANA_CHANNEL_ID:"-1001234567890",HANA_WEBHOOK_SECRET:secret,SUPABASE_SERVICE_ROLE_KEY:'fake'})[key]},serve:f=>handler=f}
let createClient=()=>({from:()=>({
 upsert:row=>{rows=rows.filter(r=>r.message_id!==row.message_id).concat(row);return {}},
 select(){return this},eq(){return this},gt(k,v){this.last=v;return this},order(){return this},limit(){return {data:rows.filter(r=>r.message_id>this.last)}}
})})
eval(stripTypeScriptTypes(readFileSync('supabase/functions/hana-lite/index.ts','utf8').replace(/^import .*$/gm,'')))
const post=(message_id,caption,s=secret)=>handler(new Request('https://example.com/telegram',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':s},body:JSON.stringify({channel_post:{message_id,chat:{type:'channel',id:-1001234567890},video:{},caption}})}))
const get=async()=>await(await handler(new Request('https://example.com/catalog'))).json()
const title='#hana teste 1\nTítulo'
assert.equal((await post(5,title,'invalid')).status,403)
assert.equal((await post(5,title,'z'.repeat(64))).status,403)
assert.deepEqual(await get(),[])
for(let i of [5,5,6])assert.equal((await post(i,title)).status,200)
assert.equal(rows.length,2)
assert.deepEqual(await get(),[{slug:'teste',title:'Título',number:1,url:'https://t.me/c/1234567890/6'}])
console.log('Webhook simulation passed')
