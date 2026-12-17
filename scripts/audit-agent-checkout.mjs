import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import { permitted, within } from './agent-scopes.mjs';

// Use a trusted coordinator checkout for the validator and packet.
// cwd is the target checkout, never a path supplied by the worker's output.
export function auditCheckout(packet, phase, cwd = process.cwd()) {
  const git = (...args) => execFileSync('git', ['--no-optional-locks','-c','core.fsmonitor=false',...args],
    {cwd, encoding:'utf8', maxBuffer:16 * 1024 * 1024, windowsHide:true});
  if (!['--before','--after'].includes(phase)) throw Error('unknown checkout phase');
  if (git('rev-parse','--show-prefix').trim()) throw Error('run at the root of the target worktree');
  const head = git('rev-parse','HEAD').trim();
  if (phase === '--before' && head !== packet.baseSha) return ['checkout does not match base SHA'];
  git('merge-base','--is-ancestor',packet.baseSha,head);
  const names = (...args) => git(...args).split('\0').filter(Boolean);
  const diff = (...args) => names('diff','--no-ext-diff','--no-renames','--name-only','-z',...args,'--');
  const changed = new Set([
    ...diff(packet.baseSha, 'HEAD'), ...diff('--cached','HEAD'), ...diff(),
    ...names('ls-files','--others','--exclude-standard','-z','--')
  ]);
  const errors = [];
  if (phase === '--before' && changed.size) errors.push('start with a clean checkout');
  if (names('ls-files','--unmerged','-z').length) errors.push('unresolved merge entries');
  for (const file of changed) {
    if (!permitted(packet.skill, file) || !packet.writePaths.some(root => within(file, root)))
      errors.push('outside packet: ' + file);
  }
  // Inspect declared paths as well as new paths so a link cannot redirect a reservation.
  for (const file of new Set([...packet.writePaths, ...changed])) {
    let cursor = cwd;
    for (const part of file.split('/')) {
      cursor = join(cursor,part);
      const st = lstatSync(cursor,{throwIfNoEntry:false});
      if (!st) break;
      if (st.isSymbolicLink()) { errors.push('symbolic link: ' + file); break; }
    }
  }
  return errors;
}
