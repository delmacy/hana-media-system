'use strict';
importScripts('shared.js');
const db=chrome.storage.local,session=chrome.storage.session;
let sequence=Promise.resolve();
function serial(fn){
  const p=sequence.then(fn,fn);sequence=p.catch(()=>{});return p;
}
async function pending(){
  const {armed}=await session.get('armed');
  if(!armed||Date.now()-armed.started>2*60*60*1000)return null;
  return armed;
}
async function readList(){
  const {list=[]}=await db.get('list');
  return list;
}
async function state(){
  const list=await readList();
  for(const entry of list.filter(x=>x.state==='in_progress')){
    const [item]=await chrome.downloads.search({id:entry.id});
    if(!item) {entry.state='unknown';continue}
    Object.assign(entry,{bytes:item.bytesReceived,total:item.totalBytes,state:item.state,paused:item.paused});
  }
  return {list,armed:await pending()};
}
async function command(msg,sender) {
  if(msg.op==='arm'){
    if(!Hana.telegram(sender.url)||!/^[-\w:.]{1,100}$/.test(msg.key)||!/^\d{1,16}$/.test(msg.mid))return {error:'Origem inválida'};
    const {list,armed}=await state();
    if(armed||list.some(x=>x.state==='in_progress'))return {error:'Já existe um pedido. Confira o painel HANA.'};
    if(list.some(x=>x.key===msg.key&&x.state==='complete')&&!msg.again)return {duplicate:true};
    await session.set({armed:{mid:msg.mid,key:msg.key,title:Hana.title(msg.title),started:Date.now(),tab:sender.tab?.id}});
    return {ok:true};
  }
  if(msg.op==='withdraw'){
    const a=await pending();
    if(a&&a.tab===sender.tab?.id&&a.key===msg.key)await session.remove('armed');
    return {ok:true};
  }
  if(!sender.url?.startsWith(chrome.runtime.getURL('panel.html')))return {error:'Ação indisponível'};
  if(msg.op==='reset')await session.remove('armed');
  if(msg.op==='clear')await db.set({list:(await state()).list.filter(x=>x.state==='in_progress')});
  if(msg.op==='show'&&(await readList()).some(x=>x.id===msg.id))await chrome.downloads.show(msg.id);
  return state();
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  serial(()=>command(msg,sender)).then(reply,()=>reply({error:'Falha ao ler o estado do Edge.'}));
  return true;
});
chrome.downloads.onDeterminingFilename.addListener((item,suggest)=>{
  if(!Hana.itemMatches(item)){suggest();return}
  serial(async()=>{
    const a=await pending();
    if(!a)return;
    const path=Hana.path(a,item);
    if(!path)return;
    const list=await readList();
    list.unshift({id:item.id,key:a.key,title:a.title,started:a.started,state:'in_progress',bytes:0,total:item.totalBytes});
    await db.set({list:list.slice(0,200)});
    await session.remove('armed');
    return {filename:path,conflictAction:'uniquify'};
  }).then(x=>x?suggest(x):suggest(),()=>suggest());
  return true;
});
chrome.downloads.onChanged.addListener(delta=>{
  if(!delta.state)return;
  serial(async()=>{
    const list=await readList(),row=list.find(x=>x.id===delta.id);
    if(!row)return;
    const [d]=await chrome.downloads.search({id:row.id});
    Object.assign(row,{state:delta.state.current,bytes:d?.bytesReceived,total:d?.totalBytes,ended:Date.now()});
    await db.set({list});
  });
});
