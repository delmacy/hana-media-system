import test from 'node:test';
import assert from 'node:assert/strict';
import {validate} from './validate-agent-packet.mjs';
const p = {createPaths:[],id:'EXAMPLE-A',sprint:'EXAMPLE',objective:'example only',baseRef:'origin/main',baseSha:'a'.repeat(40),skill:'hana-frontend-player',references:['AGENTS.md'],acceptance:['example'],tests:['example'],dependencies:[],writePaths:['apps/web/features/playback'],locks:['player'],ports:[3101],budget:{approval:'synthetic example',minutes:10,attempts:1,costLimit:'example'},status:'READY'};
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
  assert.equal(registry.length, 33);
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
    ['apps/api/src/identity-login.ts','backend-identity'],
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

test('the former multi-domain identity skill is retired, including for read-only packets', () => {
  assert.ok(!scopes.has('hana-backend-identity-commerce'));
  assert.ok(validate(packet('backend-identity-commerce', [])).includes('invalid skill'));
});

test('six backend owners and the HTTP layer accept only their own domain', () => {
  const examples = {
    identity: ['identity-login.ts','identity-rate-limit.test.ts','identity/session.ts','session-expiry.test.ts'],
    authorization: ['admin-access.ts','permission-grant.ts','authorization/scoped.test.ts'],
    commerce: ['commercial-offer.ts','pricing.test.ts','commerce/publish.ts'],
    subscriptions: ['subscription-renewal.ts','subscriptions/cancel.test.ts','renewal.ts'],
    payments: ['payment-inbox.ts','payments/amount.test.ts','checkout.ts','refund.test.ts'],
    entitlements: ['entitlement-check.ts','entitlements/check.test.ts','playback-access.ts'],
    api: ['catalog.ts','api-error.filter.ts','http/session.controller.ts','main.ts']
  };
  for(const [owner, examplesForOwner] of Object.entries(examples)) {
    for (const file of examplesForOwner) {
      const target = 'apps/api/src/' + file;
      const matches = [...scopes.keys()].filter(key=>permitted(key,target));
      assert.deepEqual(matches,['hana-backend-'+owner],target);
      for (const role of Object.keys(examples)) {
        const errors=validate(packet('backend-'+role,[target]));
        if(role===owner) assert.deepEqual(errors,[],target);
        else assert.ok(errors.some(e=>e.includes('outside specialist scope')),role+' cannot own '+target);
      }
    }
  }
});

test('a mixed packet, a shared SQL write or an unmapped API file needs separate routing', () => {
  const quote='apps/api/src/commerce/quote.ts';
  const renew='apps/api/src/subscription-renewal.ts';
  const login='apps/api/src/identity-login.ts';
  const mixed=validate(packet('backend-commerce',[quote,renew,login]));
  assert.ok(mixed.includes('outside specialist scope: '+renew));
  assert.ok(mixed.includes('outside specialist scope: '+login));
  for(const file of ['apps/api/src','apps/api/src/payments-old/retry.ts','apps/api/src/unknown-rule.ts']) {
    assert.ok(![...scopes.keys()].some(role=>permitted(role,file)),file);
  }
  for(const [target,owner] of [
    ['packages/database/src/identity-sessions.ts','data-relational'],
    ['packages/database/src/admin-access.ts','data-relational'],
    ['packages/database/src/payment-inbox.ts','data-relational'],
    ['packages/integrations/src/mock.ts','integration-gateways'],
    ['apps/worker/src/notification-dispatch.ts','worker-pipelines']
  ]) assert.deepEqual([...scopes.keys()].filter(s=>permitted(s,target)),['hana-'+owner],target);
});

test('a payments task cannot deliver a local change to playback entitlements', () => {
  const cwd=mkdtempSync(join(tmpdir(),'hana-payments-'));
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'});
  try {
    git('init','-q');
    git('-c','user.name=QA','-c','user.email=test@example.invalid','-c','commit.gpgsign=false',
      'commit','-qm','base','--allow-empty');
    const authorized='apps/api/src/payments/checkout.ts';
    const other='apps/api/src/entitlements/grant.ts';
    const job={...packet('backend-payments',[authorized]),baseSha:git('rev-parse','HEAD').trim()};
    assert.deepEqual(validate(job),[]);
    assert.deepEqual(auditCheckout(job,'--before',cwd),[]);
    mkdirSync(join(cwd,'apps/api/src/payments'),{recursive:true});
    writeFileSync(join(cwd,authorized),'// test');
    assert.deepEqual(auditCheckout(job,'--after',cwd),[]);
    mkdirSync(join(cwd,'apps/api/src/entitlements'),{recursive:true});
    writeFileSync(join(cwd,other),'// outside');
    assert.ok(auditCheckout(job,'--after',cwd).includes('outside packet: '+other));
  } finally {rmSync(cwd,{recursive:true,force:true});}
});

test('planning roles cannot write across responsibilities', () => {
  const paths = ['docs/05-planning/backlog/PRODUCT_BACKLOG.md','docs/05-planning/sprints/SPRINT-001/TASKS.md',
    'docs/05-planning/REQUIREMENTS_TRACEABILITY.md','apps/web/app/prototype-registry.test.ts'];
  ['product-manager','project-manager','documentation-manager','qa','spec-guardian'].forEach((role,i) => {
    paths.forEach((path,j) => {
      const errors = validate({...p,skill:'hana-'+role,writePaths:[path],ports:[],locks:requiredLocks([path])});
      if (i===j) assert.deepEqual(errors, []);
      else assert.ok(errors.some(e=>e.includes('outside specialist')), role+' '+path);
    });
  });
});
test('planning views reflect the work packages and sprint records', () => {
  execFileSync(process.execPath,['scripts/render-planning.cjs','--check'],{cwd:root});
});

import routing from './hana-routing.cjs';

test('routing covers the entire roster with bounded Codex defaults', () => {
  const names = readdirSync(join(root,'.agents/skills')).filter(n=>n.startsWith('hana-'));
  assert.deepEqual(Object.keys(routing.defaults).map(k=>'hana-'+k).sort(), names.sort());
  for(const skill of names) {
    const choice = routing.route({skill});
    assert.equal(choice.model,'gpt-6-luna');
    assert.ok(['low','medium','high','xhigh'].includes(choice.effort));
  }
  assert.equal(routing.route({skill:'hana-project-manager'}).effort,'high');
  assert.equal(routing.route({skill:'hana-architect'}).effort,'xhigh');
  assert.equal(routing.route({skill:'hana-frontend-primitives'}).effort,'low');
});
test('routing requires justified changes, preserves risk floors and rejects overrides', () => {
  const card={skill:'hana-frontend-components'};
  const routine={complexity:'routine',reason:'spacing only'};
  assert.equal(routing.route(card).effort,'medium');
  assert.equal(routing.route({...card,reasoning:routine}).effort,'low');
  assert.equal(routing.route({...card,reasoning:{...routine,risk:'sensitive'}}).effort,'high');
  assert.equal(routing.route({...card,reasoning:{...routine,complexity:'critical'}}).effort,'xhigh');
  assert.equal(routing.route({skill:'hana-backend-payments',reasoning:routine}).effort,'high');
  for (const change of [{skill:'unknown'},{model:'other'},{effort:'max'},{budget:{attempts:3}},
    {reasoning:{complexity:'complex'}},{reasoning:{effort:'max'}},{reasoning:{complexity:'max',reason:'force'}}]) {
    assert.throws(()=>routing.route({...card,...change}));
  }
  const second={...card,attempt:2,budget:{attempts:2},previousFailure:'reasoning',
    reasoning:{escalation:'reasoning',reason:'wrong invariant'}};
  assert.equal(routing.route(second).effort,'high');
  for(const previousFailure of ['connection','dependency',undefined])
    assert.throws(()=>routing.route({...second,previousFailure}));
  assert.throws(()=>routing.route({...second,attempt:3}));
});
test('DAG orders prerequisites and refuses cycles or unregistered dependencies', () => {
  const run = targets=>routing.order(targets,new Set(['BASE']));
  const q='hana-qa';
  assert.deepEqual(run({C:[q,'A','B'],B:[q,'BASE'],A:[q,'BASE']}),['A','B','C']);
  for(const bad of [{A:[q,'B'],B:[q,'A']},{A:[q,'A']},{A:[q,'?']},{A:[q,'BASE','BASE']},{BASE:[q]}])
    assert.throws(()=>run(bad));
});
test('one sprint, two executors and two reserves at full capacity', () => {
  const events=Array.from({length:7},(_,id)=>({id,sprint:'Sprint 003',action:'start'}));
  for(const n of [0,1,2]){
    const w=routing.eligible(events,n,n?['Sprint 003']:[]);
    assert.equal(w.pool.length,4-n);
    assert.equal(w.selectable.length,2-n);
  }
  assert.equal(routing.eligible(events,1,['Sprint 004']).selectable.length,0);
});

import { checkReport, checkDelivery, workerBrief } from './agent-handoff.mjs';

const report = (base, head) => ({provenance:'worker_report',outcome:'succeeded',body:'HANA_GIT '+base+' '+head});
test('new files require explicit permission within the existing write scope', () => {
  const dir = 'packages/integrations/src', file = dir+'/payment-webhook.ts';
  const job = {...packet('integration-gateways',[dir]),createPaths:[file]};
  assert.deepEqual(validate(job),[]);
  assert.match(workerBrief(job),/Crie .*payment-webhook\.ts/);
  assert.match(workerBrief(job),/HANA_GIT/);
  for (const paths of [undefined, 'file', [null], ['apps/api/src/checkout.ts'], [file,file.toUpperCase()],
    [dir+'/../index.ts'], [dir+'/SKILL.md']]) assert.ok(validate({...job,createPaths:paths}).length);
  assert.ok(validate({...job,writePaths:[dir+'/mock.ts']}).length);
  assert.ok(validate({...job,readOnly:true}).length);
  assert.ok(validate({...job,writePaths:[]}).length);
  assert.deepEqual(validate({...job,writePaths:[],createPaths:undefined,readOnly:true}),[]);
});

test('a report needs exact base and head, including read-only reviews and inconsistent summaries', () => {
  const base = p.baseSha, head = 'b'.repeat(40), wrong = head.slice(0,8)+'c'.repeat(32);
  const good = report(base,head);
  assert.deepEqual(checkReport(p,head,good),[]);
  assert.deepEqual(checkReport(p,base,report(base,base)),[]);
  for (const result of [null, {}, report(wrong,head), report(base,wrong), report(base,'main'),
    report(base,head.slice(0,8)), {...good,outcome:'failed'}, {...good,body:'READY'},
    {...good,subject:'READY '+wrong}, {...good,body:good.body+'\n'+good.body}])
    assert.ok(checkReport(p,head,result).length);
});

test('Orca CLI validates new files against Git and a successful native result from stdin', () => {
  const tmp = mkdtempSync(join(tmpdir(),'hana-brief-')), cwd = join(tmp,'repo');
  const git = (...args) => execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
  const prefix = 'packages/integrations/src', old = prefix+'/mock.ts', file = prefix+'/payment-webhook.ts';
  const put = (target,data) => writeFileSync(join(cwd,target),data);
  const frozen = join(tmp,'packet.json'), active = join(tmp,'active.json');
  const cli = (...args) => [join(root,'scripts/validate-agent-packet.mjs'),frozen,active,...args];
  try {
    mkdirSync(join(cwd,prefix),{recursive:true});
    git('init','-q','--object-format=sha1');
    git('config','user.name','Test'); git('config','user.email','test@example.invalid');
    git('config','commit.gpgsign','false');
    put(old,'base\n'); git('add','.'); git('commit','-qm','base');
    const baseSha = git('rev-parse','HEAD');
    const job = {...packet('integration-gateways',[prefix]),baseSha,createPaths:[file]};
    writeFileSync(frozen, JSON.stringify(job)); writeFileSync(active,'[]');
    const before = execFileSync(process.execPath,cli('--before'),{cwd,encoding:'utf8'});
    assert.match(JSON.parse(before).brief,/payment-webhook\.ts/);
    assert.ok(checkDelivery({...job,createPaths:[old]},'--before',null,cwd).errors.length);
    assert.ok(checkDelivery({...job,writePaths:[file],createPaths:[]},'--before',null,cwd).errors.length);
    put(file,'new\n');
    assert.ok(checkDelivery(job,'--after',report(baseSha,baseSha),cwd).errors.length);
    git('add','.'); git('commit','-qm','new');
    const head = git('rev-parse','HEAD'), result = report(baseSha,head);
    const opts = {cwd,encoding:'utf8',stdio:'pipe',input:JSON.stringify(result)};
    const verified = execFileSync(process.execPath,cli('--after','-'),opts);
    assert.equal(JSON.parse(verified).headSha,head);
    assert.throws(()=>execFileSync(process.execPath,cli('--after'),opts));
    assert.throws(()=>execFileSync(process.execPath,cli('--after','-'),{...opts,input:JSON.stringify(report(baseSha,baseSha))}));
    assert.ok(checkDelivery({...job,createPaths:[]},'--after',result,cwd).errors.length);
    assert.ok(checkDelivery({...job,createPaths:[file,prefix+'/missing.ts']},'--after',result,cwd).errors.length);
    assert.ok(checkDelivery({...job,writePaths:[],createPaths:[]},'--after',result,cwd).errors.length);
    put(old,'dirty\n');
    assert.ok(checkDelivery(job,'--after',result,cwd).errors.length);
  } finally { rmSync(tmp,{recursive:true,force:true}); }
});
