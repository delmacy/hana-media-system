export class Problem extends Error {}
export function check(ok,msg){ if(!ok)throw new Problem(msg) }
export function locate(raw,allowed){
 check(typeof raw==='string'&&raw.length<=2048&&raw.startsWith('https://'),'Use uma URL HTTPS.')
 let u;try{u=new URL(raw)}catch{throw new Problem('Endereço inválido.')}
 check(!u.username&&!u.password&&!u.port&&!u.search&&!u.hash,'Use um link direto, sem credenciais, parâmetros ou fragmentos.')
 if(u.hostname==='t.me'){
  const parts=/^\/(?:c\/([1-9]\d{5,14})|([a-z][a-z0-9_]{3,31}))\/([1-9]\d{0,9})$/i.exec(u.pathname)
  check(parts,'Indique o link da mensagem, não um convite.')
  const from=parts[1]?'-100'+parts[1]:'@'+parts[2].toLowerCase()
  check(allowed.includes(from),'Canal não habilitado em HANA_SOURCES.')
  return {from,id:Number(parts[3]),url:u.href}
 }
 check(/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname)&&!/\.(?:local|internal|localhost|lan|home|test|invalid)$/.test(u.hostname)&&allowed.includes(u.hostname),'Domínio não habilitado em HANA_SOURCES.')
 return {url:u.href,mp4:/\.mp4$/i.test(u.pathname)}
}
const line=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max&&!/[\n\r\0]/.test(value)
export function payload(b,allowed){
 check(b.permit===true&&line(b.license,300)&&b.license.trim().length>=4&&line(b.credit,500),'Registre a autorização e os créditos.')
 check(line(b.title,120)&&line(b.slug,48)&&/^[a-z0-9_-]+$/.test(b.slug),'Revise título e código da obra.')
 check(typeof b.summary==='string'&&b.summary.length<=1500&&typeof b.tags==='string'&&b.tags.length<=350,'Revise a sinopse e as tags.')
 check(Array.isArray(b.links)&&b.links.length&&b.links.length<=100,'Informe de 1 a 100 capítulos por lote.')
 const source=locate(b.source,allowed)
 const first=Number(b.first)
 check(Number.isInteger(first)&&first>=1&&first+b.links.length<=10000,'Numeração inválida.')
 const tags=[...new Set(b.tags.split(',').map(t=>t.trim()).filter(Boolean))]
 check(tags.length<=16&&tags.every(t=>line(t,40)),'Use até 16 tags de até 40 caracteres.')
 const jobs=b.links.map((raw,i)=>{
  const media=locate(raw,allowed)
  check(media.from||media.mp4,'Cada capítulo deve ser um MP4 direto ou uma mensagem autorizada.')
  return {source_url:source.url,media_url:media.url,slug:b.slug,number:first+i,title:b.title.trim(),summary:b.summary,tags,credit:b.credit.trim(),license:b.license.trim()}
 })
 check(new Set(jobs.map(x=>x.media_url)).size===jobs.length,'Há links repetidos no lote.')
 return jobs
}
export function extract($,source,allowed){
 const meta=k=>$('meta[property="'+k+'"],meta[name="'+k+'"]').first().attr('content')||''
 const links=new Set()
 function add(s){
  if(!s||links.size>=100)return
  try{const m=locate(new URL(s,source.url).href,allowed);if(m.mp4)links.add(m.url)}catch{}
 }
 for(const k of ['og:video:secure_url','og:video:url','og:video','twitter:player:stream'])add(meta(k))
 $('video[src],video source[src],a[href]').each((_,node)=>add($(node).attr('src')||$(node).attr('href')))
 let title=meta('og:title')||$('h1').first().text()||$('title').first().text()
 let summary=meta('og:description')||meta('description')
 $('script[type="application/ld+json"]').each((_,node)=>{
  try{
   const data=JSON.parse($(node).text())
   for(const item of [].concat(data['@graph']||data)){
    if(!['VideoObject','Movie','TVSeries','TVEpisode'].includes(item['@type']))continue
    add(item.contentUrl);add(item.video?.contentUrl)
    title=meta('og:title')||item.name||title;summary=summary||item.description
   }
  }catch{}
 })
 return {title:String(title||'').replace(/\s+/g,' ').trim().slice(0,120),summary:String(summary||'').trim().slice(0,1500),links:[...links]}
}