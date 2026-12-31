'use strict';
(()=>{
const rows='#MiddleColumn .Message[id^="message-"], .bubbles .bubble[data-mid],main .bubble[data-mid]';
const menus='[role="menuitem"],.btn-menu.active .btn-menu-item,.Menu.open .MenuItem,.Menu .bubble.open .MenuItem';
const blocked=n=>!!n.closest('.is-protected,.no-forwards,.no-forwards-chat,.no-forward,.is-no-forwards,.is-protected-content,.protected-content');
const active=n=>n.getClientRects().length>0&&getComputedStyle(n).visibility!=='hidden';
const send=msg=>chrome.runtime.sendMessage(msg);
let toast,timer,busy=false;
function hint(s){
  if(!toast?.isConnected){
    toast=document.createElement('div');toast.id='hana-down-note';toast.setAttribute('role','status');document.body.append(toast);
  }
  toast.textContent=s;clearTimeout(timer);timer=setTimeout(()=>toast.remove(),6000);
}
function info(n){
  const id=n.dataset.mid||n.id.slice(8);
  if(!/^\d{1,16}$/.test(id))return;
  const channel=location.hash.slice(1).split(/[/?]/)[0].replace(/[^\w-]/g,'').slice(0,60);
  if(!channel)return;
  const txt=n.querySelector('.text-content,.message')||n;
  return {key:location.pathname.split('/')[1]+':'+channel+':'+id,mid:id,title:Hana.title(txt.innerText||txt.textContent)};
}
function visibleOptions(){return [...document.querySelectorAll(menus)].filter(active)}
async function request(n){
  if(busy)return;
  const meta=info(n);
  if(!meta||blocked(n))return hint('Este conteúdo não está disponível para download.');
  busy=true;
  let waiting=false;
  try{
    const previous=new Set(visibleOptions());
    const target=n.querySelector('.message-time,.time,.media-inner,.attachment,.message')||n;
    const rect=target.getBoundingClientRect();
    const x=Math.max(8,Math.min(innerWidth-16,rect.left+12));
    const y=Math.max(8,Math.min(innerHeight-16,rect.bottom-4));
    target.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,view:window,button:2,clientX:x,clientY:y}));
    let choice;
    for(let k=0;k<20&&!choice;k++){
      await new Promise(resolve=>setTimeout(resolve,70));
      choice=Hana.nativeChoice(visibleOptions().filter(el=>!previous.has(el)));
    }
    if(!choice||blocked(n)||!n.isConnected||info(n)?.key!==meta.key)
      return hint('O Telegram não ofereceu Baixar. Confira o menu da mensagem.');
    let result=await send({...meta,op:'arm'});
    if(result.duplicate){
      if(!confirm('Este vídeo já foi baixado pelo HANA. Baixar outra cópia?'))return;
      result=await send({...meta,op:'arm',again:true});
    }
    if(!result.ok)return hint(result.error||'Não foi possível iniciar.');
    waiting=true;
    if(!choice.isConnected||!active(choice)||blocked(n)||info(n)?.key!==meta.key)return;
    choice.click();waiting=false;
    hint('Pedido enviado ao Telegram. Confira o andamento no painel HANA.');
  }catch{hint('Não foi possível iniciar. Atualize o Telegram Web.')}
  finally{if(waiting)await send({...meta,op:'withdraw'}).catch(()=>{});busy=false}
}
function decorate(){
  for(const n of document.querySelectorAll(rows)){
    const old=n.querySelector('[data-hana-down]');
    const media=n.querySelector('video,.message-media-duration,.video-time,.video-play,.video-duration');
    if(!media||blocked(n)||!info(n)){old?.remove();n.querySelector('[data-hana-queue]')?.remove();continue}
    if(old)continue;
    const b=document.createElement('button');b.type='button';b.dataset.hanaDown='';b.innerText='↓ HANA';b.title='Baixar vídeo pelo Telegram';b.setAttribute('aria-label',b.title);
    b.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();if(e.isTrusted)request(n)});
    const host=n.querySelector('.media-inner,.attachment,.video-wrapper,.message-content')||n;
    const q=document.createElement('button');q.type='button';q.dataset.hanaQueue='';q.textContent='+ Fila';
    q.addEventListener('click',e=>{
      e.preventDefault();e.stopPropagation();if(!e.isTrusted||blocked(n))return;
      const m=info(n),hash=location.hash.slice(1).split(/[/?]/)[0],k=location.pathname.startsWith('/k');
      let id=Number(m?.mid),peer='';
      if(k&&id>4294967296)id-=4294967296;
      if(/^@[a-zA-Z]\w{3,31}$/.test(hash))peer=hash.slice(1);
      else if(k&&/^-\d+$/.test(hash))peer='c/'+hash.slice(1);
      else if(!k&&/^-100\d+$/.test(hash))peer='c/'+hash.slice(4);
      const fragment=peer&&id>0&&id<2147483648?new URLSearchParams({src:'https://t.me/'+peer+'/'+id,title:m.title}):'';
      window.open('http://127.0.0.1:17845/#'+fragment,'_blank','noopener,noreferrer');
    });
    host.append(b,q);
  }
}
let scheduled=false;
const schedule=()=>{if(!scheduled){scheduled=true;setTimeout(()=>{scheduled=false;decorate()},220)}};
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true});
window.addEventListener('hashchange',schedule);
schedule();
})();
