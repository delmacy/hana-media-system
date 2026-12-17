import { validateCreation, workerBrief, checkDelivery } from './agent-handoff.mjs';
import routing from './hana-routing.cjs';
import { permitted, validPath as pathOK, scopes, requiredLocks } from './agent-scopes.mjs';
import { auditCheckout } from './audit-agent-checkout.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const skillRoot = new URL('../.agents/skills/', import.meta.url);
const roster = new Set(fs.readdirSync(skillRoot).filter(name => /^hana-[a-z0-9-]+$/.test(name) && fs.existsSync(new URL(name + '/SKILL.md', skillRoot))));
const REQUIRED = ['id','sprint','objective','baseRef','baseSha','skill','references','acceptance','tests','dependencies','writePaths','locks','ports','budget'];
const text = x => typeof x === 'string' && x.trim().length > 0;
const arr = x => Array.isArray(x);
const overlap = (a,b) => { a=a.toLowerCase(); b=b.toLowerCase(); return a===b || a.startsWith(b+'/') || b.startsWith(a+'/'); };
const validPort = p => Number.isInteger(p) && p>=3100 && p<=3399;
export function validate(packet, active=[]) {
  const errors=[];
  if (!packet || typeof packet!=='object' || Array.isArray(packet)) return ['packet must be an object'];
  if (!Array.isArray(active)) return ['active must be an array'];
  for (const k of REQUIRED) if (!(k in packet)) errors.push('missing '+k);
  for (const k of ['id','sprint','objective','baseRef']) if(!text(packet[k])) errors.push('invalid '+k);
  if (!/^[a-f0-9]{40}$/i.test(packet.baseSha || '')) errors.push('baseSha must be full hex SHA');
  try { routing.route(packet); } catch (e) { errors.push('routing: '+e.message); }
  if (!roster.has(packet.skill)) errors.push('invalid skill');
  for (const k of ['references','acceptance','tests']) if(!arr(packet[k]) || !packet[k].length || !packet[k].every(text)) errors.push('nonempty text array required: '+k);
  if(packet.status !== 'READY') errors.push('status must be READY');
  if(!arr(packet.dependencies) || !packet.dependencies.every(d=>d && text(d.id) && d.status==='ACCEPTED' && text(d.evidence))) errors.push('dependencies must be accepted with evidence');
  if (arr(packet.dependencies)) {
    const ids = packet.dependencies.map(d => d?.id);
    if (ids.includes(packet.id) || new Set(ids).size !== ids.length) errors.push('self or duplicate dependency');
  }
  if(!arr(packet.writePaths) || !packet.writePaths.every(pathOK)) errors.push('writePaths must be literal repo-relative paths');
  if(!arr(packet.locks) || !packet.locks.every(text)) errors.push('locks must be text array');
  if(!arr(packet.ports) || !packet.ports.every(validPort) || new Set(packet.ports).size!==packet.ports.length) errors.push('ports must be unique integers in 3100-3399');
  if(!packet.budget || !text(packet.budget.approval) || !Number.isFinite(packet.budget.minutes) || packet.budget.minutes<=0 || !Number.isInteger(packet.budget.attempts) || packet.budget.attempts<1 || !text(packet.budget.costLimit)) errors.push('budget requires approval, minutes, attempts, costLimit');
  if (arr(packet.writePaths) && packet.writePaths.every(pathOK)) {
    errors.push(...validateCreation(packet));
    for (const target of packet.writePaths) {
      if (!permitted(packet.skill, target)) errors.push('outside specialist scope: ' + target);
    }
    const locks = Array.isArray(packet.locks) ? packet.locks.filter(text).map(l=>l.toLowerCase()) : [];
    for (const lock of requiredLocks(packet.writePaths)) {
      if (!locks.includes(lock)) errors.push('missing lock: ' + lock);
    }
  }
  if(active.length>=2) errors.push('pilot worker capacity reached');
  for(const a of active){
    if(!a || !text(a.id) || !arr(a.writePaths) || !a.writePaths.every(pathOK) || !arr(a.locks) || !a.locks.every(text) || !arr(a.ports) || !a.ports.every(validPort)){errors.push('invalid active packet; reconcile inventory'); continue;}
    if(a.id===packet.id) errors.push('duplicate active task '+a.id);
    for(const p of (arr(packet.writePaths)?packet.writePaths:[])) if(pathOK(p)&&a.writePaths.some(q=>overlap(p,q))) errors.push('write overlap with '+a.id+': '+p);
    for(const l of (arr(packet.locks)?packet.locks:[])) if(typeof l==='string'&&a.locks.some(q=>q.toLowerCase()===l.toLowerCase())) errors.push('lock overlap with '+a.id+': '+l);
    for(const p of (arr(packet.ports)?packet.ports:[])) if(a.ports.includes(p)) errors.push('port overlap with '+a.id+': '+p);
    if(arr(packet.ports)&&packet.ports.length && a.ports.length) errors.push('pilot allows one local service-running packet at a time');
  }
  return [...new Set(errors)];
}
if (process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const phase=process.argv[4], source=process.argv[5];
    if(!process.argv[2] || !process.argv[3] || process.argv.length > 6 ||
       (phase !== undefined && !['--before','--after'].includes(phase)) ||
       (phase === '--after' ? !source : source !== undefined))
      throw Error('usage: node scripts/validate-agent-packet.mjs <packet.json> <active-packets.json> [--before | --after <result.json|->]');
    const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
    const packet=read(process.argv[2]);
    const errors=validate(packet,read(process.argv[3]));
    let headSha;
    if (!errors.length && phase) errors.push(...auditCheckout(packet, phase));
    if (!errors.length && phase) {
      const result = phase === '--after' ? read(source === '-' ? 0 : source) : null;
      const delivery = checkDelivery(packet,phase,result);
      headSha = delivery.head;
      errors.push(...delivery.errors);
    }
    if(errors.length){console.error(JSON.stringify({ok:false,errors},null,2)); process.exitCode=1;}
    else console.log(JSON.stringify({ok:true,task:packet.id,phase:phase || 'structure',headSha,
      brief:phase === '--before' ? workerBrief(packet) : undefined,
      note:'Confirm live inventory, approvals, intended behavior and test evidence separately.'}));
  }catch(e){console.error(e.message);process.exitCode=1;}
}
