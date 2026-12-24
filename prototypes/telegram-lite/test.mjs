import assert from "node:assert/strict"
import {parse} from "./supabase/functions/hana-lite/parse.mjs"
const channel="-1001234567890"
const post={message_id:45,chat:{type:"channel",id:Number(channel)},video:{},caption:"#hana casamento 01\nCasamento por Contrato"}
const expected={slug:"casamento",number:1,title:"Casamento por Contrato",message_id:45,url:"https://t.me/c/1234567890/45"}
assert.deepEqual(parse({channel_post:post},channel),expected)
assert.equal(parse({channel_post:post},"-100999"),null)
assert.equal(parse({channel_post:{...post,video:undefined}},channel),null)
assert.equal(parse({channel_post:{...post,caption:"Aviso"}},channel),null)
assert.equal(parse({channel_post:{...post,caption:"#hana casamento 0\nErro"}},channel),null)
assert.deepEqual(parse({edited_channel_post:{...post,caption:"Remover"}},channel),{remove:45})
assert.equal(parse({edited_channel_post:{...post,caption:"#hana casamento 02\nTítulo"}},channel).number,2)
console.log("7 verificações concluídas")
