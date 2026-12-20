import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {Script} from 'node:vm';
const root=fileURLToPath(new URL('.',import.meta.url));
const read=p=>readFile(path.join(root,p),'utf8');
const tokens=JSON.parse(await read('shared/tokens/design-tokens.json'));
const media=JSON.parse(await read('assets/media/manifest.json'));
const typography=(await read('shared/tokens/typography.css')).trimEnd();
const safeJSON=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const mediaIndex=Object.fromEntries(['work','episode','stage'].map(k=>[k,media.assets.filter(a=>a.kind===k).map(({path,country,width,height})=>({path,country,width,height}))]));
const mediaJS='const HANA_MEDIA='+safeJSON(mediaIndex)+';';
const mediaCatalogJS='const MEDIA_CATALOG='+safeJSON(media)+';';
const primary=tokens.palette.find(t=>t.id==='primary');
const rgb=primary.end.slice(1).match(/../g).map(x=>parseInt(x,16)).join(' ');
const vars={...tokens.surface,'primary-start':primary.start,'primary-end':primary.end,'primary-ink':primary.ink,'primary-rgb':rgb,touch:tokens.geometry.touch+'px','button-radius':tokens.geometry.buttonRadius+'px','badge-radius':tokens.geometry.badgeRadius+'px','badge-square-radius':tokens.geometry.badgeSquareRadius+'px','card-radius':tokens.geometry.cardRadius+'px','panel-radius':tokens.geometry.panelRadius+'px','compact-dock':tokens.geometry.compactDock+'px','dock-ms':tokens.motion.dockMs+'ms','dock-ease':tokens.motion.dockEase,...Object.fromEntries(Object.entries(tokens.glow).map(([k,v])=>['glow-'+k,v]))};
const tokenCSS=':root{'+Object.entries(vars).map(([k,v])=>'--hana-'+k+':'+v).join(';')+'}'+':where(.tone,.btn,.iconbtn,.timed,.cancel-button){'+Object.entries(tokens.glow).map(([k,v])=>'--hana-glow-'+k+':'+v).join(';')+'}';
const tokenJS='const tones='+JSON.stringify(tokens.palette.map(t=>[t.id,t.label,t.start,t.end,t.ink,t.action,t.icon,t.badge]))+';';
// Filter before resolving includes. The client never loads the editor modules.
function project(source,edition){
 const out=source.replace(/\/\* @(editor|client) \*\/([\s\S]*?)\/\* @end-\1 \*\//g,
  (_,scope,body)=>(edition==="client")===(scope==="client")?body:"");
 if(/\/\* @(end-)?(editor|client) \*\//.test(out))throw Error("Invalid edition boundary");
 return out;
}
async function expand(source,stack=[],edition="studio"){let out=project(source,edition).replaceAll('/* @tokens-css */',()=>tokenCSS).replaceAll('/* @tokens-js */',()=>tokenJS).replaceAll('/* @media-index */',()=>mediaJS).replaceAll('/* @media-catalog */',()=>mediaCatalogJS);const re=/\/\* @include (shared\/[a-zA-Z0-9_./-]+) \*\//g;for(const m of [...out.matchAll(re)]){if(m[1].includes('..')||stack.includes(m[1]))throw Error('Invalid or cyclic include: '+m[1]);out=out.replace(m[0],()=>{return '__HANA_INCLUDE_PENDING__'+m[1]+'__'});}const pending=/__HANA_INCLUDE_PENDING__(shared\/[a-zA-Z0-9_./-]+)__/g;for(const m of [...out.matchAll(pending)]){const fragment=await expand(await read(m[1]),[...stack,m[1]],edition);out=out.replace(m[0],()=>fragment.trimEnd())}return out}
// Compose the review surface from the same viewer, including its device and route controls.
async function previewSource(){
 const viewer=await read('sources/spectator-experience.html');
 return viewer.replace(/<title>.*?<\/title>/,'<title>HANA · Preview integrado</title>')
  .replace('</style>','/* @include shared/tokens/typography-alternatives.css */\n/* @include shared/labs/preview.css */\n</style>')
  .replace(/<strong>HANA .*?<\/small>/,()=>toolbar)
  .replace('<main class="stage">',()=>panel+'<main class="stage">')
  .replace('</script>','/* @include shared/labs/preview.js */\n</script>');
}
const references={
 'typography-lab':'Tipografia','card-anatomy-lab':'Cards','glow-color-lab':'Cores e brilho',
 'timed-interaction-lab':'Temporizadores','media-library':'Acervo'
};
const links=Object.entries(references).map(([id,name])=>'<a href="'+id+'.html" target="_blank" rel="noopener">'+name+'</a>').join(' ');
const toolbar=await read('sources/preview-toolbar.html');
const panel=await read('sources/preview-panel.html');
async function adminCatalogSource(edition){
 const viewer=await read('sources/spectator-experience.html');
 return viewer.replace(/<title>.*?<\/title>/,edition==="client"?'<title>HANA · Cliente</title>':'<title>HANA · Catálogo com administração</title>')
  .replace('</style>','/* @include shared/admin/consumer-admin.css */\n</style>')
  .replace(/<header class="lab">.*?<\/header>/,'<header class="lab" hidden><select id="route-picker" hidden></select></header>')
  .replace('/* @include shared/templates/spectator-init.js */','/* @include shared/admin/consumer-admin.js */');
}
const names=["admin","client","admin-catalog","preview","spatial-navigation-lab","soft-cinematic","spectator-experience","glow-color-lab","timed-interaction-lab","card-anatomy-lab","media-library","typography-lab","admin-work-media","pages-index"];
for(const n of names){const source=["admin","client"].includes(n)?await adminCatalogSource(n):n==="preview"?await previewSource():await read('sources/'+n+'.html');const expanded=await expand(source.replace('<!-- references -->',links),[],n);const output=(n==="preview"?expanded.replace(/[ \t]+$/gm,""):expanded).replace('</style>',()=> '\n'+typography+'\n</style>').replace('<!doctype html>','<!doctype html>\n<!-- GENERATED by build-prototypes.mjs; edit sources/ or shared/, not this output. -->');if(/@include |@tokens-|@media-(?:index|catalog)|__HANA_INCLUDE_PENDING__/.test(output))throw Error('Unresolved reference: '+n);const js=output.match(/<script>([\s\S]*?)<\/script>/)?.[1];if(js)new Script(js);if(process.argv.includes('--check')){if(await read(n+'.html')!==output)throw Error('Generated output stale: '+n+'; run node prototypes/hana/build-prototypes.mjs')}else await writeFile(path.join(root,n+'.html'),output);}
console.log('HANA prototype build: '+names.length+' standalone generated pages '+(process.argv.includes('--check')?'verified':'built'));
