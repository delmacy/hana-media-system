// Only explicit, tagged video captions from the configured private channel.
export function parse(update, channel) {
  const message = update.channel_post ?? update.edited_channel_post
  if (!/^-100[1-9]\d+$/.test(channel) || message?.chat?.type !== "channel" ||
      String(message.chat.id) !== channel || !Number.isSafeInteger(message.message_id) ||
      message.message_id < 1) return null
  if (!message.video && !message.document?.mime_type?.startsWith("video/")) return null
  const lines = (message.caption ?? "").trim().split(/\r?\n/).map(x=>x.trim())
  if(/^#hana$/i.test(lines[0]) && lines[1]){
    const slug=key(lines[1]).replace(/[^a-z0-9]+/g,"-").slice(0,48).replace(/^-|-$/g,"")
    if(slug)lines[0]="#hana "+slug+" 1"
  }
  const match = /^#hana\s+([a-z0-9_-]{1,48})\s+([1-9]\d{0,3}|0+[1-9]\d{0,2})$/i.exec(lines[0])
  if (!match || !lines[1] || lines[1].length > 120 || lines[0].length > 64) {
    // Removing the tag from an edited post removes that message from the catalog.
    return update.edited_channel_post ? {remove:message.message_id} : null
  }
  return {slug:match[1].toLowerCase(), number:Number(match[2]), title:lines[1],
    message_id:message.message_id, url:"https://t.me/c/"+channel.slice(4)+"/"+message.message_id}
}

function key(text){
  return text.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase()
}

export function describe(msg,title) {
  const lines=msg.caption.trim().split(/\r?\n/).slice(2)
  const description=lines.filter(x=>!/^g[eê]neros?:|^tags?:/i.test(x.trim())).join("\n").trim()
  const tags=lines.filter(x=>/^(g[eê]neros?|tags?):/i.test(x.trim()))
    .flatMap(x=>x.slice(x.indexOf(":")+1).split(/[,;|]/))
    .map(s=>s.trim()).filter(x=>/^[\p{L}\p{N} &-]{2,32}$/u.test(x)).slice(0,8)
  const s=key(title+" "+description)
  const rules=[
    ["Romance",/amor|beij|casam|casad|romance|noiv|marido|esposa|paixao/],
    ["Casamento por contrato",/casamento por contrato|amor por contrato/],
    ["Máfia",/mafia|mafioso|mafiosa/],
    ["Fantasia",/fantasia|dragao|rainha alfa|lobisomem|reencarn|sobrenatural/],
    ["Família",/\bmae\b|filh[oa]|irmao|irma\b|familia|padrasto/],
    ["Ação",/guerreir|espada|agente secret|combate|artes marciais/],
    ["Vingança",/vinganca|acertar as contas|trai[cd]|revanche/],
    ["Suspense",/misterio|suspense|assassin|sequestr/],
    ["Comédia",/comedia|humor/],
    ["Drama",/\bdrama\b|herdeira|abandono/]
  ]
  const inferred=rules.filter(([,rx])=>rx.test(s)).map(([label])=>label)
  const seconds=(msg.video||msg.document)?.duration
  return {description:description||null,genres:tags.length?[...new Set(tags)]:null,
    suggestions:inferred.length?inferred:["Webnovela"],
    ...(Number.isInteger(seconds)&&seconds>0?{duration_s:seconds}:{})}
}
