'use strict';
// HANA, host Orca + Codex. Decisions are derived from the approved packet only.
const levels = ['low', 'medium', 'high', 'xhigh'];
const model = 'gpt-6-luna';
const defaults = Object.freeze({
  'frontend-primitives': 'low',
  'frontend-components': 'medium', 'frontend-design-system': 'medium',
  'frontend-interactions': 'medium', 'frontend-journeys': 'medium',
  'frontend-player': 'high', 'frontend-state': 'high',
  'frontend-api': 'medium', 'frontend-visual-qa': 'medium',
  'backend-api': 'medium', 'backend-authorization': 'high',
  'backend-identity': 'high', 'backend-commerce': 'medium',
  'backend-payments': 'high', 'backend-subscriptions': 'high',
  'backend-entitlements': 'high', 'data-relational': 'high', 'data-graph': 'high',
  'integration-gateways': 'medium', 'worker-pipelines': 'high',
  'devops': 'medium', 'infrastructure': 'high', 'observability': 'medium',
  'recovery': 'high', 'qa': 'medium', 'code-security-review': 'xhigh',
  'product-manager': 'high', 'project-manager': 'high', 'architect': 'xhigh',
  'context-manager': 'medium', 'spec-guardian': 'high',
  'engineering-coordinator': 'medium', 'documentation-manager': 'medium'
});
const valid = (value, message) => { if (!value) throw Error(message); };
const baseLevel = skill => {
  valid(typeof skill === 'string' && skill.startsWith('hana-') &&
    Object.hasOwn(defaults, skill.slice(5)), 'unknown-specialist');
  return defaults[skill.slice(5)];
};
function route(packet) {
  const {skill, reasoning = {}} = packet;
  const base = baseLevel(skill);
  valid(reasoning && typeof reasoning === 'object' && !Array.isArray(reasoning) &&
    Object.keys(reasoning).every(k => ['complexity','risk','reason','escalation'].includes(k)), 'reasoning-fields');
  const {complexity = 'default', risk = 'normal', escalation = 'none'} = reasoning;
  const complexityLevels = {default: base, routine:'low', standard:'medium', complex:'high', critical:'xhigh'};
  const riskLevels = {normal:0, sensitive:2, critical:3};
  valid(typeof complexity === 'string' && typeof risk === 'string' && Object.hasOwn(complexityLevels,complexity) && Object.hasOwn(riskLevels,risk), 'classification');
  valid(['none','reasoning'].includes(escalation), 'escalation');
  valid((complexity === 'default' && risk === 'normal' && escalation === 'none') ||
    (typeof reasoning.reason === 'string' && reasoning.reason.trim().length > 0), 'missing-reason');
  // Sensitive profiles never drop below their baseline. A technical retry cannot raise effort.
  const floor = Math.max(riskLevels[risk], levels.indexOf(base) >= 2 ? levels.indexOf(base) : 0);
  let index = Math.max(floor, levels.indexOf(complexityLevels[complexity]));
  if (escalation === 'reasoning') {
    valid(packet.budget?.attempts === 2 && packet.attempt === 2 &&
      packet.previousFailure === 'reasoning', 'unverified-retry');
    index = Math.min(index + 1, levels.length - 1);
  }
  const effort = levels[index];
  valid([undefined,model].includes(packet.model) && [undefined,effort].includes(packet.effort) &&
    packet.model_reasoning_effort === undefined, 'effort-override');
  if (packet.budget) valid([1,2].includes(packet.budget.attempts) &&
    [1,2].includes(packet.attempt ?? 1) && (packet.attempt ?? 1) <= packet.budget.attempts, 'attempt-limit');
  return {model, effort, base, complexity, risk, escalation};
}
// Directed edges point from prerequisites to dependents. Never treat an unknown ID as satisfied.
function order(targets, roots) {
  const visited = new Set(), path = new Set(), sorted = [];
  function visit(id) {
    if (roots.has(id)) { valid(!Object.hasOwn(targets,id),'root-collision'); return; }
    valid(Object.hasOwn(targets,id),'unknown-dependency-' + id);
    if (visited.has(id)) return;
    valid(!path.has(id),'cycle-' + id);
    path.add(id);
    const [skill,...deps] = targets[id];
    baseLevel(skill);
    valid(new Set(deps).size === deps.length,'duplicate-dependency');
    for (const dep of deps) visit(dep);
    path.delete(id);
    visited.add(id);
    sorted.push(id);
  }
  for (const id of Object.keys(targets)) visit(id);
  return sorted;
}
function eligible(events, active, activeSprints) {
  const starts = events.filter(e => e.action === 'start');
  const sprints = new Set([...activeSprints,...starts.map(e=>e.sprint)]);
  const free = Math.max(0,4-active);
  const pool = sprints.size > 1 ? [] : starts.slice(0, free);
  const selectable = active < 2 ? pool.slice(0, 2-active) : [];
  return {held: sprints.size > 1, pool, selectable};
}
module.exports = {route,defaults,order,eligible,model};

// Print a recommendation only. The coordinator still validates the actual packet and inventory.
if (require.main === module) {
  const fs = require('node:fs');
  if (process.argv.length !== 3) throw Error('usage: node scripts/hana-routing.cjs packet.json');
  const packet = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
  const choice = route(packet);
  console.log(JSON.stringify({decision:choice,dispatch:false}));
}
