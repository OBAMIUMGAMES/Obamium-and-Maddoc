// Rounds the numbers of landmark files already exported as game_export.mjs `writeGlb` rounds new ones (PLACES): the same shapes to
// half a millimetre in a smaller package. Safe to run again: a rounded file comes out the same.
//   node tools/landmarks/round_glb.mjs [assets/world/landmarks/<id>.glb ...]
import { readFileSync, writeFileSync, renameSync, readdirSync } from 'node:fs';
import { PLACES } from './game_export.mjs';

const KEYS = { POSITION: PLACES.position, NORMAL: PLACES.normal, TEXCOORD_0: PLACES.uv };
const DIR = 'assets/world/landmarks';
const files = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(DIR).filter((f) => f.endsWith('.glb')).map((f) => `${DIR}/${f}`);
for (const f of files) {
  const b = readFileSync(f), n = b.readUInt32LE(12), doc = JSON.parse(b.subarray(20, 20 + n)), at = 28 + n;
  for (const m of doc.meshes) for (const p of m.primitives) for (const [k, q] of Object.entries(KEYS)) {
    const a = doc.accessors[p.attributes[k]];
    if (!a) continue;
    if (a.componentType !== 5126) throw new Error(`${f}: ${k} is not float`);
    const v = doc.bufferViews[a.bufferView];
    for (let i = at + v.byteOffset; i < at + v.byteOffset + v.byteLength; i += 4) b.writeFloatLE(Math.round(b.readFloatLE(i) * q) / q + 0, i);
  }
  writeFileSync(`${f}.tmp`, b);
  renameSync(`${f}.tmp`, f);
}
console.log(`${files.length} files rounded`);
