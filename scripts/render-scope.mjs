import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const dir = 'docs/05-planning/';
const data = JSON.parse(readFileSync(resolve(root, dir, 'scope-status.json'), 'utf8'));
const expected = ['FO', 'BO', 'INF'].flatMap((p, i) => Array.from({ length: [13, 11, 9][i] }, (_, n) => `${p}-${String(n + 1).padStart(2, '0')}`));
const statuses = ['ACEITO', 'PARCIAL', 'NAO_INICIADO', 'PENDENTE', 'FORA_MVP'];
const ids = data.items.map(r => r.id);
if (new Set(ids).size !== ids.length || expected.some(id => !ids.includes(id)) || ids.some(id => !expected.includes(id))) throw Error('Inventário FO/BO/INF incompleto ou duplicado');
if (!/^[a-f0-9]{40}$/.test(data.base)) throw Error('Baseline deve ser SHA completo');
for (const row of data.items) {
  for (const field of ['id', 'title', 'scope', 'status', 'expected', 'implemented', 'gap', 'wp']) if (!row[field]?.trim()) throw Error(`Campo ausente: ${row.id}/${field}`);
  if (!statuses.includes(row.status)) throw Error(`Estado inválido: ${row.id}`);
  if (row.status === 'PARCIAL' && !row.evidence.length) throw Error(`Parcial sem evidência: ${row.id}`);
}
for (const row of [...data.items, ...data.gates]) for (const path of row.evidence) {
  if (path.startsWith('https://github.com/delmacy/hana-media-system/')) continue;
  if (path.includes('..') || !existsSync(resolve(root, path))) throw Error(`Evidência ausente/inválida: ${path}`);
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const url = p => p.startsWith('https://') ? p : `https://github.com/delmacy/hana-media-system/blob/${data.base}/${p}`;
const mdLink = p => `[${p.split('/').at(-1)}](${p.startsWith('https://') ? p : '../../' + p})`;
const cell = s => String(s).replaceAll('|', '\\|').replaceAll('\n', ' ');
const intro = `Snapshot de ${data.date}, base ${data.base}. Escopo: MVP_SCOPE; relações: REQUIREMENTS_TRACEABILITY; aceite: documentos de gate. Este retrato compara capacidades, não mede percentual de esforço ou cobertura de testes. PARCIAL inclui previews, mocks e serviços internos: não significa funcionalidade pronta para lançamento. PENDENTE indica decisão de escopo; FORA_MVP indica evolução excluída do lançamento. NAO_INICIADO significa sem evidência de execução da capacidade completa neste snapshot. CI verde comprova somente os testes existentes.`;
const gateTable = '| Gate | Estado | Limite do aceite / falta | Evidência |\n|---|---|---|---|\n' + data.gates.map(r => `| ${r.id} | ${r.status} | ${cell(r.note)} | ${r.evidence.map(mdLink).join('; ')} |`).join('\n');
let md = `# Escopo versus implementação\n\n${intro}\n\nFonte editável: [scope-status.json](scope-status.json). [Painel interativo](SCOPE_DASHBOARD.html) — abrir o arquivo local no navegador; GitHub exibe o código HTML. [Como atualizar](SCOPE_TRACKING.md).\n\n## Gates\n\n${gateTable}\n\n## Capacidades\n\n`;
md = '# HANA · Situação do MVP\n\n' + Object.values(data.executive).map(v=>'- '+cell(v)).join('\n') + '\n\n' + md;
for (const prefix of ['FO', 'BO', 'INF']) {
  md += `### ${prefix}\n\n| ID / capacidade | Escopo / estado | Previsto | Implementado e limite | Falta / próxima ação | WP | Evidências de implementação/testes |\n|---|---|---|---|---|---|---|\n`;
  md += data.items.filter(r => r.id.startsWith(prefix)).map(r => `| ${r.id} — ${cell(r.title)} | ${r.scope} / ${r.status} | ${cell(r.expected)} | ${cell(r.implemented)} | ${cell(r.gap)} | ${r.wp} | ${r.evidence.map(mdLink).join('; ') || 'Sem evidência de implementação'} |`).join('\n') + '\n\n';
}
const cards = data.items.map(r => `<article data-group="${r.id.split('-')[0]}" data-status="${r.status}" data-scope="${esc(r.scope)}"><header><span class="tag">${esc(r.id)} · ${esc(r.scope)}</span><span class="tag">${esc(r.status)}</span></header><h2>${esc(r.title)}</h2><dl><dt>Previsto</dt><dd>${esc(r.expected)}</dd><dt>Implementado</dt><dd>${esc(r.implemented)}</dd><dt>Falta / próxima ação</dt><dd>${esc(r.gap)}</dd></dl><p class="wp">${esc(r.wp)}</p><details><summary>Evidências (${r.evidence.length})</summary><ul>${r.evidence.map(p => `<li><a href="${esc(url(p))}">${esc(p)}</a></li>`).join('') || '<li>Sem evidência de implementação.</li>'}</ul></details></article>`).join('\n');
const summary = Object.entries({last:'Última entrega',now:'Sprint em foco',demo:'Demonstração em teste',gap:'O que impede assistir',next:'Próximo resultado'}).map(([k,label])=>{
  if (!data.executive[k]?.trim()) throw Error('Resumo ausente '+k);
  return '<div><strong>'+label+'</strong><p>'+esc(data.executive[k])+'</p></div>';
}).join('');
const progress = [['FO','Experiência'],['BO','Operação'],['INF','Infraestrutura']].map(([prefix,name])=>{
  const rows=data.items.filter(r=>r.id.startsWith(prefix) && !['PENDENTE','FORA_MVP'].includes(r.status));
  const count=s=>rows.filter(r=>r.status===s).length;
  return '<div><strong>'+name+'</strong><p>'+count('ACEITO')+'/'+rows.length+' aceitas · '+count('PARCIAL')+' parciais</p></div>';
}).join('');
const html = `<!doctype html>
<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HANA · Escopo versus implementação</title>
<style>
*{box-sizing:border-box}body{overflow-wrap:anywhere}article,label{min-width:0}input,select{max-width:100%}:root{color-scheme:dark;font-family:system-ui,sans-serif;background:#111827;color:#e5e7eb}body{max-width:1240px;margin:auto;padding:32px 20px}h1{font-size:clamp(1.8rem,4vw,3rem);margin-bottom:10px}a{color:#93c5fd;overflow-wrap:anywhere}p{line-height:1.6}.muted,.wp{color:#cbd5e1}.controls{display:flex;flex-wrap:wrap;gap:16px;padding:18px 0}label{display:grid;gap:6px}input,select,button{background:#1e293b;color:#fff;border:1px solid #94a3b8;border-radius:6px;padding:10px;font:inherit}button{align-self:end;cursor:pointer}:focus-visible{outline:3px solid #fbbf24;outline-offset:3px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,350px),1fr));gap:16px}article{background:#1e293b;border:1px solid #475569;border-radius:12px;padding:20px}article[hidden]{display:none}article header{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}.tag{font-size:.78rem;color:#bfdbfe}h2{font-size:1.2rem}dt{font-weight:700;margin-top:14px;color:#a7f3d0}dd{margin:5px 0;line-height:1.5}summary{cursor:pointer}li{margin:8px 0}.gate-table{overflow-x:auto}table{border-collapse:collapse;width:100%;min-width:600px}th,td{text-align:left;border-bottom:1px solid #475569;padding:12px}footer{margin-top:32px}@media print{.controls{display:none}:root{color-scheme:light;background:white;color:black}article{background:white;break-inside:avoid}a,.muted,.wp,dt,.tag{color:#222}}
.exec{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px;margin:18px 0}.exec div{padding:16px;border:1px solid #504276;border-radius:14px;background:#1e1834}.exec strong{color:#cbb4ff}.exec p{margin:7px 0 0}
</style>
<body><p class="tag">HANA MEDIA SYSTEM · ACOMPANHAMENTO DE ENGENHARIA</p><h1>HANA · Situação do MVP</h1><p>Atualizado em ${esc(data.date)} · ${data.gates.filter(g=>g.status==='ACEITO').length}/${data.gates.length} marcos aceitos em desenvolvimento</p><section class="exec">${summary}</section><h2>Capacidades com aceite integral</h2><section class="exec">${progress}</section><p>Contagem por área exclui itens indefinidos e fora do MVP. Uma entrega parcial ainda pode ter testes aprovados.</p><h2>Escopo versus implementação</h2><p>${esc(intro)}</p><p>Fonte: <a href="${url('docs/01-product/MVP_SCOPE.md')}">escopo aprovado</a> · <a href="${url('docs/05-planning/REQUIREMENTS_TRACEABILITY.md')}">rastreabilidade</a> · <a href="${esc(data.ci)}">CI do commit base: sucesso verificado em ${esc(data.date)}</a></p>
<details><summary>Quadro de gates — aceites limitados a DEV/CI</summary><div class="gate-table"><table><thead><tr><th>Gate</th><th>Estado</th><th>Limite / falta</th><th>Evidência</th></tr></thead><tbody>${data.gates.map(g => `<tr><td>${g.id}</td><td>${esc(g.status)}</td><td>${esc(g.note)}</td><td>${g.evidence.map(p => `<a href="${esc(url(p))}">${esc(p.split('/').at(-1))}</a>`).join('<br>')}</td></tr>`).join('')}</tbody></table></div></details>
<div class="controls"><label>Buscar requisito ou lacuna<input id="q" type="search" placeholder="Ex.: login, FO-06, PostgreSQL"></label><label>Área<select id="group"><option value="">Todas</option><option>FO</option><option>BO</option><option>INF</option></select></label><label>Estado<select id="status"><option value="">Todos</option>${statuses.map(s => `<option>${s}</option>`).join('')}</select></label><label>Escopo<select id="scope"><option value="">Todos</option>${[...new Set(data.items.map(r => r.scope))].map(s => `<option>${esc(s)}</option>`).join('')}</select></label><button id="reset">Limpar filtros</button></div><p id="count" role="status" aria-live="polite"></p><noscript><p>JavaScript desativado: todas as capacidades estão disponíveis abaixo; filtros exigem JavaScript.</p></noscript><main class="grid">${cards}</main><footer>Snapshot versionado; novas PRs exigem reavaliação. Contagens representam linhas de requisitos, não porcentagem de conclusão. Nenhum aceite de staging ou produção é declarado.</footer>
<script>
const controls=['q','group','status','scope'].map(id=>document.getElementById(id));
const cards=[...document.querySelectorAll('article')];
const normalize=s=>s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();
function filter(){const [q,group,status,scope]=controls.map(e=>e.value);let count=0;for(const card of cards){card.hidden=!(normalize(card.textContent).includes(normalize(q))&&(!group||card.dataset.group===group)&&(!status||card.dataset.status===status)&&(!scope||card.dataset.scope===scope));if(!card.hidden)count++}document.getElementById('count').textContent=count+' de '+cards.length+' capacidades exibidas'+(count?'':': nenhum resultado para estes filtros.');}
controls.forEach(e=>e.addEventListener('input',filter));document.getElementById('reset').addEventListener('click',()=>{controls.forEach(e=>e.value='');filter()});filter();
</script></body></html>\n`;
for (const [file, content] of [['SCOPE_COMPARISON.md', md], ['SCOPE_DASHBOARD.html', html]]) {
  const path = resolve(root, dir, file);
  if (process.argv.includes('--check')) {
    if (!existsSync(path) || readFileSync(path, 'utf8').replaceAll('\r\n', '\n') !== content) throw Error(`Regenerar ${file}: node scripts/render-scope.mjs`);
  } else writeFileSync(path, content);
}
console.log(`Snapshot consistente: ${ids.length} capacidades, ${data.gates.length} gates; base ${data.base.slice(0, 7)}. Não certifica completude funcional.`);
