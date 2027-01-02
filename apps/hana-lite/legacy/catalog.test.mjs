import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const site=readFileSync(new URL('./index.html',import.meta.url),'utf8')
const part=(a,b)=>site.slice(site.indexOf(a),site.indexOf(b,site.indexOf(a)))
const sample={slug:'obra',url:'https://t.me/c/12345678/51',title:'Uma obra',tags:['Romance'],duration_s:180,summary:'Uma história',source_views:80,source_age_days:2,cover:'covers/51/'+'b'.repeat(64)+'.jpg'}
const sandbox={URL,window:{HANA_CATALOG_ENDPOINT:'https://example.invalid/functions/v1/hana-lite/catalog'},events:[],rows:[{...sample,number:2,cover:null},{...sample,number:1},{...sample,slug:'outra',number:1,cover:'https://example.org/x.jpg',tags:['Drama'],source_views:100,source_age_days:10},{...sample,slug:'unsafe',number:1,url:'javascript:alert(1)'}]}
vm.runInNewContext([
  part('const catalogEndpoint =','\n'),
  part('function parseCatalog','async function refreshCatalog'),
  part('function duration','function trackOpen'),
  part('function renderChannel','function showChapters'),
  `const works=parseCatalog(rows),saved={classList:{toggle(){}}},main={},nav={append(){},replaceChildren(){}},q={value:''},fav=new Set(),document={createElement(){return {}}},fire='',chart='',arrow='',art=()=>'',escapeText=x=>x,matches=()=>true
   let mode='',genre='Todos'
   renderChannel()
   events.push(works.length,works[0].chapters[0].number,works[0].cover,works[1].cover,main.innerHTML)
   works[1].opens7=1;works[1].opens30=1;renderChannel();events.push(main.innerHTML)
   genre='Romance';renderChannel();events.push(main.innerHTML)`
].join('\n'),sandbox)
const [count,first,url,bad,html,local,filtered]=sandbox.events
assert.equal(count,2)
assert.equal(first,1)
assert.ok(url.endsWith(sample.cover))
assert.equal(bad,undefined)
assert.match(html,/Em alta/)
assert.match(html,/Mais populares/)
assert.match(html,/40 por dia/)
assert.match(html,/100 visualizações/)
assert.match(local,/Acessos no HANA/)
assert.doesNotMatch(filtered,/100 visualizações/)
console.log('Catalog grouping, URL validation and ranking OK')
