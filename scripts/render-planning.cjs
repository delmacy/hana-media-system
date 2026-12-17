// Usage: node scripts/render-planning.cjs [--check]
const fs = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const root = join(__dirname,'../docs/05-planning');
const read = f => fs.readFileSync(join(root,f),'utf8').replaceAll('\r\n','\n');
function emit(f, lines) {
  const content = lines.join('\n')+'\n';
  if (process.argv.includes('--check')) assert.ok(read(f)===content,'Regenerate '+f);
  else fs.writeFileSync(join(root,f), content);
}
const rows = f => read(f).split('\n').filter(l=>l.startsWith('| ')).map(l=>l.split('|').slice(1,-1).map(x=>x.trim()));
const wp = rows('IMPLEMENTATION_PLAN.md').filter(([id])=>/^WP-\d+-\d+$/.test(id));
const ids = new Set(wp.map(r=>r[0]));
assert.ok(ids.size>=60 && ids.size===wp.length,'Missing or duplicate work packages');
function expand(deps) {
  const out = new Set();
  for(const [chunk] of deps.matchAll(/\d{2}-\d{2}(?:(?:\/|\.\.)(?:\d{2}-)?\d{2})*/g)){
    let ep, last;
    for (const [,sep,prefix,n] of chunk.matchAll(/(\/|\.\.|^)(?:(\d{2})-)?(\d{2})/g)){
      ep = prefix || ep;
      const start = sep==='..' ? last+1 : Number(n);
      assert.ok(start<=Number(n),'Invalid range '+chunk);
      for(let i=start;i<=Number(n);i++) out.add('WP-'+ep+'-'+String(i).padStart(2,'0'));
      last = Number(n);
    }
  }
  return [...out];
}
const graph = new Map(wp.map(([id,,deps])=>[id,expand(deps)]));
const done = new Set();
function visit(id, stack=[]) {
  assert.ok(ids.has(id),'Unknown dependency '+id);
  assert.ok(!stack.includes(id),'Dependency cycle '+[...stack,id].join(' / '));
  if(done.has(id)) return;
  for(const dep of graph.get(id)) visit(dep,[...stack,id]);
  done.add(id);
}
ids.forEach(id=>visit(id));
const map = {'ID-01':'04-01','ID-02':'04-02','ID-03':'04-02','PAY-01':'04-04','PAY-02':'04-04','UI-01':'02-03','UI-02':'02-03','UI-03':'02-03','QA-01':'04-09'};
const slices = rows('MVP_01_RECONCILIATION.md').filter(([name])=>/^(ID|PAY|UI|QA)-\d+ /.test(name));
assert.deepEqual(slices.map(([n])=>n.split(' ')[0]).sort(),Object.keys(map).sort());
const title = 'Gerado por `node scripts/render-planning.cjs` a partir do [plano](../IMPLEMENTATION_PLAN.md) e da [reconciliação](../MVP_01_RECONCILIATION.md). Atualizar as fontes e regenerar as duas vistas.';
emit('backlog/PRODUCT_BACKLOG.md', ['# Backlog do produto','',title,'',
  '## Fatias candidatas','',
  'A [Sprint 001](../sprints/SPRINT-001/TASKS.md) detalha ID-01 e UI-01. Refinar identidade administrativa e pagamentos em seguida. UI-02 e UI-03 dependem da resolução dos conflitos do player. QA-01 encerra a jornada simulada apenas com as evidências de todas as dependências. As prioridades são propostas.','',
  '| Fatia | Pacote | Dependência imediata | Resultado verificável |','|---|---|---|---|',
  ...slices.map(([n,d,a])=>{const id=n.split(' ')[0];assert.ok(ids.has('WP-'+map[id]));return '| '+id+' | WP-'+map[id]+' | '+d+' | '+a+' |'}),'',
  '## Inventário de '+wp.length+' pacotes','',
  'A ordem agrupa etapas do plano. Consultar [dependências](DEPENDENCIES.md) e [evidências de escopo](../SCOPE_COMPARISON.md) antes de selecionar trabalho. Um pacote listado pode já ter entregas integradas. Abrir issues apenas para lacunas verificadas.','',
  '| Pacote | Entrega | Fatias mapeadas | Escopo do plano |','|---|---|---|---|',
  ...wp.map(([id,name,,scope])=>'| '+id+' | '+name+' | '+(Object.keys(map).filter(k=>'WP-'+map[k]===id).join(', ')||'—')+' | '+scope+' |')]);
emit('backlog/DEPENDENCIES.md',['# Dependências dos pacotes','',title,'',
  'Referências expandidas ajudam a localizar impactos. A condição original prevalece para dependências parciais, incrementais, decisões e gates. Não usar esta tabela para disparo automático.','',
  '| Pacote | Referências | Condição original |','|---|---|---|',
  ...wp.map(([id,,deps])=>'| '+id+' | '+(graph.get(id).join(', ')||'—')+' | '+deps+' |')]);
const sprint='sprints/SPRINT-001/';
const tasks=rows(sprint+'TASKS.md').filter(([id])=>/^(ID|UI)-01[A-C]$/.test(id));
assert.deepEqual(tasks.map(t=>t[0]).sort(),['ID-01A','ID-01B','UI-01A','UI-01B','UI-01C']);
assert.equal(new Set(tasks.map(t=>t[1])).size,tasks.length);
const seen=new Set();
for(const [id,task,role,dep] of tasks) {
  assert.match(task,/^task_[a-f0-9]+$/);
  assert.match(role,/^hana-[a-z-]+$/);
  assert.ok(fs.existsSync(join(root,'../../.agents/skills',role,'SKILL.md')));
  if(dep!=='—')assert.ok(seen.has(dep),id+' missing or out-of-order dependency');
  seen.add(id);
}
console.log(wp.length+' WPs, '+slices.length+' slices, '+tasks.length+' tasks');
