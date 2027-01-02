'use strict';
const Hana = (() => {
  const scope = "https://web.telegram.org";
  function telegram(raw) {
    try {return new URL(raw).origin === scope} catch {return false}
  }
  function itemMatches(item) {
    if (item.byExtensionId || ![item.finalUrl,item.url].some(telegram)) return false;
    return /^video\//i.test(item.mime || '') || /\.(mp4|webm|mov|mkv|m4v|avi)$/i.test(item.filename || '');
  }
  function title(text) {
    const lines = String(text || '').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    return (lines.find(x=>!/^#hana\b|^(?:\d+[:.,\d]*[mk]?|download.*|baixar|dublado|completa|edited.*)$/i.test(x) && /\p{L}/u.test(x)) || 'Vídeo')
      .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\\/:*?"<>|]/g,' ')
      .replace(/\s+/g,' ').trim().slice(0,72).replace(/[ .]+$/,'') || 'Vídeo';
  }
  function path(meta,item) {
    const match = (item.filename||'').match(/\.(mp4|webm|mov|mkv|m4v|avi)$/i);
    const ext=match?.[1]?.toLowerCase()||({'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov','video/x-matroska':'mkv'}[item.mime]);
    if(!ext||!/^\d{1,16}$/.test(meta.mid)) return null;
    return 'HANA/'+title(meta.title)+' - '+meta.mid+'.'+ext;
  }
  function nativeChoice(rows) {
    return rows.find(el=>/^(download|baixar|salvar como…?|save as…?|save video|salvar vídeo|salvar video|baixar vídeo|download video)$/i.test((el.innerText||el.textContent||el.title||el.getAttribute('aria-label')||'').replace(/[\ue000-\uf8ff]/g,'').trim()) &&
      !el.closest('[class*="tg-dl-"],[data-hana-down]') && !el.disabled && el.getAttribute('aria-disabled')!=='true');
  }
  return {telegram,itemMatches,title,path,nativeChoice};
})();

