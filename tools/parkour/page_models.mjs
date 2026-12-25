#!/usr/bin/env node
/** The fighters for the parkour review page: the game's own GLBs without their clips (and Tonua's exported one).
 *   node tools/parkour/page_models.mjs <tonua.glb> <out dir> */
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
const [tonua, out] = process.argv.slice(2);
if (!out) { console.error('usage: node tools/parkour/page_models.mjs <tonua.glb> <out dir>'); process.exit(1); }
const FLOATS = new Set(['animations']);
for (const who of ['toaku', 'tahu', 'dreadnought']) {
  // The buffer is rewritten with only the views the mesh, the skin and the pictures use.
  const b = readFileSync(`assets/models/${who}.glb`), n = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  for (const k of FLOATS) delete j[k];
  const acc = new Map(), views = new Map(), parts = []; let at = 0;
  const A = (i) => { if (!acc.has(i)) acc.set(i, acc.size); return acc.get(i); };
  for (const m of j.meshes) for (const p of m.primitives) { p.indices = A(p.indices); for (const k in p.attributes) p.attributes[k] = A(p.attributes[k]); }
  for (const s of j.skins || []) s.inverseBindMatrices = A(s.inverseBindMatrices);
  const V = (i) => {
    if (views.has(i)) return views.get(i);
    const v = structuredClone(j.bufferViews[i]), c = v.extensions?.EXT_meshopt_compression, src = c || v;
    const d = bin.subarray(src.byteOffset || 0, (src.byteOffset || 0) + src.byteLength);
    src.byteOffset = at; parts.push(d); at += d.length; const pad = -at & 7; parts.push(Buffer.alloc(pad)); at += pad;
    const k = kept.push(v) - 1; views.set(i, k); return k;
  }, kept = [];
  j.accessors = [...acc.keys()].map((i) => { const a = j.accessors[i]; if (a.bufferView !== undefined) a.bufferView = V(a.bufferView); return a; });
  for (const im of j.images || []) im.bufferView = V(im.bufferView);
  j.bufferViews = kept;
  let fall = 0;                                                       // (the fallback buffer holds nothing: its views only need to lie inside it)
  for (const v of kept) if (v.extensions?.EXT_meshopt_compression) { v.byteOffset = fall; fall += (v.byteLength + 7) & ~7; }
  j.buffers = j.buffers.length > 1 ? [{ byteLength: at }, { byteLength: fall, extensions: { EXT_meshopt_compression: { fallback: true } } }] : [{ byteLength: at }];
  let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc(-t.length & 3, 32)]);
  const body = Buffer.concat(parts), h = Buffer.alloc(20), c = Buffer.alloc(8);
  h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + t.length + body.length, 8); h.writeUInt32LE(t.length, 12); h.write('JSON', 16);
  c.writeUInt32LE(body.length, 0); c.write('BIN\0', 4);
  writeFileSync(`${out}/${who}.glb`, Buffer.concat([h, t, c, body]));
}
copyFileSync(tonua, `${out}/tonua.glb`);
console.log(execFileSync('ls', ['-la', out]).toString());
