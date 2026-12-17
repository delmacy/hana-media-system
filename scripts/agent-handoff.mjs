import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import { permitted, validPath, within } from './agent-scopes.mjs';

export function validateCreation(packet) {
  const { writePaths, createPaths } = packet;
  if (packet.readOnly === true && writePaths.length) return ['read-only packet cannot write'];
  if (!writePaths.length && createPaths === undefined) return [];
  if (!Array.isArray(createPaths)) return ['createPaths must list new files, use [] for edits only'];
  const errors = [];
  const names = new Set();
  for (const file of createPaths) {
    if (!validPath(file) || !permitted(packet.skill, file) || !writePaths.some(root => within(file, root))) {
      errors.push('new file outside packet or specialist scope');
      continue;
    }
    const key = file.toLowerCase();
    if (names.has(key)) errors.push('duplicate new file: ' + file);
    names.add(key);
  }
  return errors;
}

export function workerBrief(packet) {
  const create = packet.createPaths ?? [];
  return [
    create.length ? 'Crie estes arquivos novos, ausentes na base: ' + JSON.stringify(create) :
      'Nenhum arquivo novo autorizado.',
    packet.writePaths.length ? 'Implemente, teste e faça commit local no escopo permitido. Não faça push.' :
      'Somente leitura. Mantenha o checkout intacto.',
    'Conclua com uma única linha no corpo do resultado: HANA_GIT ' + packet.baseSha +
      ' <HEAD>. Substitua <HEAD> pela saída completa de git rev-parse HEAD. ' +
      'Use SHAs completos apenas para a base, o HEAD ou a fonte declarada.'
  ].join('\n');
}

export function checkReport(packet, head, result) {
  if (result?.provenance !== 'worker_report' || result.outcome !== 'succeeded' || typeof result.body !== 'string')
    return ['missing successful Orca worker report'];
  const lines = result.body.split(/\r?\n/).map(line => line.trim()).filter(line => /^HANA_GIT\b/.test(line));
  const match = lines.length === 1 && /^HANA_GIT[ \t]+([a-f0-9]{40})[ \t]+([a-f0-9]{40})$/i.exec(lines[0]);
  if (!match) return ['expected one HANA_GIT line with two full SHAs'];
  const base = packet.baseSha.toLowerCase();
  if (match[1].toLowerCase() !== base) return ['reported base SHA mismatch'];
  if (match[2].toLowerCase() !== head) return ['reported HEAD SHA mismatch'];
  const known = new Set([base, head, packet.sourceSha?.toLowerCase()]);
  const text = [result.subject, result.body].join('\n');
  const hashes = text.match(/\b[a-f0-9]{40}\b/gi) ?? [];
  if (hashes.some(hash => !known.has(hash.toLowerCase()))) return ['conflicting SHA in report'];
  return [];
}

// Call only after structural and scope validation. All revisions come from Git or the frozen packet.
export function checkDelivery(packet, phase, result, cwd = process.cwd()) {
  const git = (...args) => execFileSync('git', ['--no-optional-locks','-c','core.fsmonitor=false',...args],
    { cwd, encoding:'utf8', maxBuffer:16 * 1024 * 1024, windowsHide:true });
  const head = git('rev-parse','HEAD').trim();
  const base = packet.baseSha.toLowerCase();
  const create = new Set(packet.createPaths ?? []);
  const errors = [];
  if (packet.writePaths.length) {
    const tree = new Set(git('ls-tree','-r','-t','--name-only','-z',base).split('\0').filter(Boolean));
    const folded = new Set([...tree].map(p => p.toLowerCase()));
    for (const file of create) {
      if (folded.has(file.toLowerCase())) errors.push('new file already in base: ' + file);
      if (phase === '--before' && lstatSync(join(cwd,file),{throwIfNoEntry:false}))
        errors.push('new file exists in checkout: ' + file);
    }
    for (const target of packet.writePaths) {
      if (!tree.has(target) && ![...create].some(file => within(file,target)))
        errors.push('path absent from base, declare new file in createPaths: ' + target);
    }
    if (phase === '--after') {
      const added = new Set(git('diff','--no-renames','--diff-filter=A','--name-only','-z',base,head,'--').split('\0').filter(Boolean));
      for (const file of added) if (!create.has(file)) errors.push('undeclared new file: ' + file);
      for (const file of create) {
        if (!added.has(file) || !lstatSync(join(cwd,file),{throwIfNoEntry:false})?.isFile())
          errors.push('declared file not delivered: ' + file);
      }
    }
  }
  if (phase === '--after') {
    if (git('status','--porcelain','--untracked-files=all')) errors.push('uncommitted delivery');
    if (!packet.writePaths.length && head !== base) errors.push('read-only HEAD changed');
    if (packet.writePaths.length && !git('diff','--no-ext-diff','--name-only','-z',base,head,'--'))
      errors.push('empty implementation');
    errors.push(...checkReport(packet,head,result));
  }
  return {head, errors};
}
