import test from 'node:test';
import assert from 'node:assert/strict';
import {validate} from './validate-agent-packet.mjs';
const p = {id:'EXAMPLE-A',sprint:'EXAMPLE',objective:'example only',baseRef:'origin/main',baseSha:'a'.repeat(40),skill:'hana-frontend-player',references:['AGENTS.md'],acceptance:['example'],tests:['example'],dependencies:[],writePaths:['apps/web/features/playback'],locks:['player'],ports:[3101],budget:{approval:'synthetic example',minutes:10,attempts:1,costLimit:'example'},status:'READY'};
test('valid packet',()=>assert.deepEqual(validate(p),[]));
test('invalid base, unready, traversal, missing evidence',()=>assert.ok(validate({...p,baseSha:'main',status:'BACKLOG',writePaths:['../x'],dependencies:[{id:'a',status:'PENDING'}]}).length>=4));
test('path parent, lock and port collisions',()=>assert.ok(validate(p,[{id:'B',writePaths:['apps/web/features'],locks:['PLAYER'],ports:[3101]}]).length>=4));
test('capacity and duplicate',()=>assert.ok(validate(p,[{...p,ports:[]},{id:'C',writePaths:[],locks:[],ports:[]}]).some(e=>e.includes('capacity'))));
test('independent read-only task',()=>assert.deepEqual(validate({...p,ports:[],locks:[],writePaths:[]},[{id:'B',writePaths:['packages/ui'],locks:['ui'],ports:[]}]),[]));

// Keep the dispatch roster, documentation and local Codex discovery in sync.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(join(root, file), 'utf8');

test('every documented route has a discoverable specialist and valid context', () => {
  const model = read('docs/05-planning/AGENT_OPERATING_MODEL.md');
  const registry = [...model.matchAll(/^- `(hana-[a-z-]+)`: (.+)$/gm)];
  const dirs = readdirSync(join(root, '.agents/skills')).filter(x => x.startsWith('hana-'));
  assert.equal(registry.length, 26);
  assert.deepEqual(registry.map(m => m[1]).sort(), dirs.sort());
  for (const [, name, role] of registry) {
    const body = read('.agents/skills/' + name + '/SKILL.md').replaceAll('\r\n', '\n');
    const header = body.match(/^---\nname: ([a-z-]+)\ndescription: ("[^\n]+")\n---\n/);
    assert.equal(header?.[1], name);
    assert.ok(JSON.parse(header[2]).trim(), name);
    assert.ok(body.includes('# ' + role.split(' / ')[0]), name);
    for (const ref of body.match(/docs\/[\w/-]+\.md/g) || []) {
      assert.ok(existsSync(join(root, ref)), name + ': ' + ref);
    }
    const readOnly = {...p,skill:name,ports:[],locks:[],writePaths:[]};
    assert.deepEqual(validate(readOnly), [], name);
    const playback = validate({...p, skill:name});
    if (name === 'hana-frontend-player') assert.deepEqual(playback, []);
    else assert.ok(playback.some(x=>x.includes('outside specialist')),name);
    const rule = scopes.get(name);
    for(const target of [...rule.roots, ...rule.files]) {
      assert.deepEqual(validate({...readOnly,writePaths:[target],locks:requiredLocks([target])}), [], target);
    }
  }
});

test('reject missing skill, self dependency and a repeated dependency', () => {
  const dep = {id:'PR-1',status:'ACCEPTED',evidence:'fixture'};
  assert.deepEqual(validate({...p, dependencies:[dep]}), []);
  assert.ok(validate({...p, skill:'hana-nonexistent'}).length);
  assert.ok(validate({...p, dependencies:[{...dep,id:p.id}]}).length);
  assert.ok(validate({...p, dependencies:[dep, dep]}).length);
});

test('do not start two service packets even on different ports', () => {
  assert.ok(validate(p, [{id:'B',writePaths:[],locks:[],ports:[3201]}]).some(x=>x.includes('service')));
});

test('invalid inventory and ambiguous path aliases fail closed', () => {
  assert.ok(validate(p, [{}]).length);
  for(const dir of ['src/.git/config','src/dir./x','docs/file ', 'src/../agent']) {
    assert.ok(validate({...p,writePaths:[dir]}).length,dir);
  }
});

import { mkdtempSync, rmSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { scopes, permitted, validPath, requiredLocks } from './agent-scopes.mjs';
import { auditCheckout } from './audit-agent-checkout.mjs';

const packet = (role, writePaths, locks=[]) => ({...p,skill:'hana-'+role,writePaths,locks,ports:[]});
test('every skill has a policy and each reserved subtree belongs to one role', () => {
  const dirs = readdirSync(join(root,'.agents/skills')).filter(x=>x.startsWith('hana-'));
  assert.deepEqual([...scopes.keys()].sort(),dirs.sort());
  const paths = [];
  for (const [owner,rule] of scopes) {
    for (const path of [...rule.roots,...rule.files]) {
      assert.ok(permitted(owner,path),path);
      for (const [other,prefix] of paths) {
        if (other !== owner) assert.ok(path !== prefix && !path.startsWith(prefix+'/') && !prefix.startsWith(path+'/'),path);
      }
      paths.push([owner,path]);
    }
  }
});

test('component owner cannot edit endpoints, pages, state, player, database, primitives or CI', () => {
  const allowed='packages/ui/composites/cards.ts';
  const check = path => validate(packet('frontend-components',[path]));
  assert.deepEqual(check(allowed),[]);
  for(const path of ['packages/ui','packages/ui/primitives/index.ts','packages/ui/engines/playback.ts',
    'apps/web/app/page.tsx','apps/web/app/api/dev/player-fixture/route.ts','packages/database/src/identity-sessions.ts',
    'apps/web/features/search/search-model.ts','packages/ui/composites-other/cards.ts','.github/workflows/pr-checks.yml']) {
    assert.ok(check(path).some(x=>x.includes('outside specialist')),path);
  }
  for(const path of ['packages/ui/composites/.env','packages/ui/composites/CON.txt',
    'packages/ui/composites/../tokens/a','packages/ui/composites/AGENTS.md']) assert.equal(validPath(path),false);
});

test('route client, server, store and playback tasks to separate owners', () => {
  for (const [path,role] of [
    ['apps/web/app/dev/obra/[slug]/page.tsx','frontend-journeys'],
    ['apps/web/app/api/dev/player-fixture/route.ts','backend-api'],
    ['apps/web/features/search/search-model.ts','frontend-state'],
    ['apps/web/api-client/search.ts','frontend-api'],
    ['packages/ui/engines/playback.ts','frontend-player'],
    ['apps/api/src/identity-login.ts','backend-identity-commerce'],
    ['packages/database/src/catalog-projection.ts','data-graph'],
    ['packages/database/src/identity-sessions.ts','data-relational']
  ]) assert.deepEqual([...scopes.keys()].filter(name=>permitted(name,path)),['hana-'+role],path);
});

test('delivery, infrastructure, monitoring and recovery ownership are mutually exclusive', () => {
  const paths = new Map([['devops','.github/workflows/pr-checks.yml'],['infrastructure','compose.yaml'],
    ['observability','infra/observability/alerts.yml'],['recovery','docs/04-infrastructure/DISASTER_RECOVERY.md']]);
  for(const role of paths.keys()) for(const [owner,path] of paths) {
    assert.equal(validate(packet(role,[path],['ci'])).length===0, role===owner,role+' '+path);
  }
  const workflow = paths.get('devops');
  assert.ok(validate(packet('devops',[workflow])).includes('missing lock: ci'));
  assert.ok(validate(packet('devops',[workflow],['ci']),[{id:'other',writePaths:[],locks:['CI'],ports:[]}]).some(x=>x.includes('lock overlap')));
  assert.ok(validate(packet('context-manager',['compose.yaml'])).length);
  assert.deepEqual(validate(packet('context-manager',[])),[]);
});

test('checkout guard catches new, indexed, committed and renamed paths, even from a narrower task', () => {
  const cwd=mkdtempSync(join(tmpdir(),'hana-boundaries-'));
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'});
  try {
    git('init','-q');
    git('config','user.name','Synthetic scope test');
    git('config','user.email','test@example.invalid');
    git('config','commit.gpgsign','false');
    git('config','core.autocrlf','false');
    mkdirSync(join(cwd,'packages/ui/composites'),{recursive:true});
    const allowed='packages/ui/composites/cards.ts',extra='packages/ui/composites/other.ts';
    const put=(name,data)=>writeFileSync(join(cwd,name),data);
    put(allowed,'A\n');git('add','.');git('commit','-qm','base');
    const job={...packet('frontend-components',[allowed]),baseSha:git('rev-parse','HEAD').trim()};
    const check=phase=>auditCheckout(job,phase,cwd);
    assert.deepEqual(check('--before'),[]);
    put(allowed,'B\n');
    assert.ok(check('--before').length);
    assert.deepEqual(check('--after'),[]);
    assert.ok(auditCheckout({...job,writePaths:[]},'--after',cwd).length);
    put(extra,'C\n');
    assert.ok(check('--after').includes('outside packet: '+extra));
    git('add','.');assert.ok(check('--after').length);
    git('commit','-qm','unapproved file');
    assert.ok(check('--after').includes('outside packet: '+extra));
    assert.ok(check('--before').length);
    renameSync(join(cwd,allowed),join(cwd,'compose.yaml'));
    assert.ok(check('--after').includes('outside packet: compose.yaml'));
  } finally { rmSync(cwd,{recursive:true,force:true}); }
});
