import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('./',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('assets/media/manifest.json',root),'utf8'));
const rows=manifest.assets;
assert.ok(rows.length>=60&&rows.length<=90,'fixture library is incomplete: '+rows.length);
const roles={work:0,episode:0,stage:0},paths=new Set(),sources=new Set(),hashes=new Set();
for(const a of rows){
 assert.ok(a.kind in roles);roles[a.kind]++;
 assert.match(a.path,/^assets\/media\/(?:work|episode|stage)-\d{3}\.webp$/);
 assert.ok(!paths.has(a.path)&&!sources.has(a.source_sha1)&&!hashes.has(a.sha256),'duplicate image');paths.add(a.path);sources.add(a.source_sha1);hashes.add(a.sha256);
 assert.ok(a.author&&a.license&&a.source&&a.changes);assert.match(a.license,/^(CC BY(?:-SA)? (?:2\.0|2\.5|3\.0|4\.0)|CC0(?: 1\.0)?|Public domain)$/i);
 assert.match(a.source,/^https:\/\/commons\.wikimedia\.org\//);assert.match(a.license_url,/^https:\/\/(?:creativecommons\.org|commons\.wikimedia\.org)\//);
 const b=await readFile(new URL(a.path,root));assert.equal(b.length,a.bytes);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.equal(createHash('sha256').update(b).digest('hex'),a.sha256);
 assert.ok(a.width>=400&&a.height>=400&&a.bytes<=1000000);const ratio=a.width/a.height;assert.ok(a.kind==='work'?ratio>=.47&&ratio<=.95:a.kind==='stage'?ratio>=1.55:ratio>=1.31);
}
assert.ok(roles.work>=18&&roles.episode>=30&&roles.stage>=9);assert.deepEqual(roles,manifest.counts);
const actual=(await readdir(new URL('assets/media/',root))).filter(f=>f.endsWith('.webp'));assert.equal(actual.length,rows.length);
console.log('Media fixture library validated:',rows.length,roles,'bytes',rows.reduce((s,a)=>s+a.bytes,0));
