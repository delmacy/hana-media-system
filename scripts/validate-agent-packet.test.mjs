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
  assert.equal(registry.length, 17);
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
    assert.deepEqual(validate({...p, skill: name}), []);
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
