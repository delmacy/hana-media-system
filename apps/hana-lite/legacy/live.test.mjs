import assert from 'node:assert/strict'
import {parse,describe} from './supabase/functions/hana-lite/parse.mjs'
const channel='-1001234567890'
const msg={message_id:18,chat:{type:'channel',id:Number(channel)},video:{duration:123},caption:'#hana\nCoração de Mãe\nUma história.\nSegunda linha.\nGêneros: Drama, Família'}
const row=parse({channel_post:msg},channel)
assert.equal(row.slug,'coracao-de-mae')
assert.equal(row.number,1)
const info=describe(msg,row.title)
assert.equal(info.description,'Uma história.\nSegunda linha.')
assert.deepEqual(info.genres,['Drama','Família'])
assert.equal(info.duration_s,123)
assert.deepEqual(describe({...msg,caption:'#hana amor 1\nAmor por Contrato'},'Amor por Contrato').suggestions,['Romance','Casamento por contrato'])
assert.equal(parse({channel_post:{...msg,caption:'Vídeo interno'}},channel),null)
assert.equal(parse({edited_channel_post:msg},channel).slug,row.slug)
assert.equal(parse({channel_post:msg},'-100777'),null)
assert.equal(describe({...msg,caption:'#hana\nObra\nTags: <script>'},'Obra').genres,null)
