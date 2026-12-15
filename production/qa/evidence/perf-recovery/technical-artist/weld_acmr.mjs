// Shipped pack, COUNTS only: (1) vertex records that are byte-identical (position, normal, uv, colour) inside one mesh = a lossless weld;
// (2) average cache miss ratio (FIFO cache of 16 and 32) of the shipped index order, after the weld, and after meshopt's reorderMesh;
// (3) LOD0 / LOD1 triangles by texture layer (the vertex colour's alpha).
import { readFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready;
const R = '/home/user/Obamium-and-Maddoc/assets/world/villages/ta_koro/';
const meta = JSON.parse(readFileSync(R + 'village.json', 'utf8')), bytes = new Uint8Array(readFileSync(R + 'village.glb'));
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), jl = dv.getUint32(12, true);
const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl))), bin = bytes.subarray(20 + jl + 8);
const read = (a) => { const acc = doc.accessors[a], view = doc.bufferViews[acc.bufferView], T = TYPES[acc.componentType], w = WIDTH[acc.type], eb = w * T.BYTES_PER_ELEMENT, stride = view.byteStride || eb, start = (view.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new T(acc.count * w), dst = new Uint8Array(out.buffer); if (stride === eb) dst.set(bin.subarray(start, start + acc.count * eb)); else for (let e = 0, s = start, d = 0; e < acc.count; e++, s += stride) for (let b = 0; b < eb; b++) dst[d++] = bin[s + b]; return out; };
const mesh = new Map(); for (const n of doc.nodes) if (n.mesh !== undefined && n.name.startsWith('cell_')) { const p = doc.meshes[n.mesh].primitives[0], a = p.attributes; mesh.set(n.name, { pos: read(a.POSITION), nor: read(a.NORMAL), uv: read(a.TEXCOORD_0), col: read(a.COLOR_0), idx: read(p.indices) }); }
const acmr = (idx, size) => { const c = new Int32Array(size).fill(-1); let miss = 0, h = 0; for (let i = 0; i < idx.length; i++) { const v = idx[i]; let hit = false; for (let k = 0; k < size; k++) if (c[k] === v) { hit = true; break; } if (!hit) { miss++; c[h] = v; h = (h + 1) % size; } } return miss / (idx.length / 3); };
const NL = meta.lodFar.length, layers = {};
let reorderOk = typeof MeshoptEncoder.reorderMesh === 'function';
for (let l = 0; l < NL; l++) {
  let nv = 0, nu = 0, nt = 0, m16 = 0, m32 = 0, w16 = 0, w32 = 0, r16 = 0, r32 = 0, rn = 0, loose = 0;
  for (const c of meta.cells) {
    const m = mesh.get(`${c.name}__lod${l}`); if (!m) continue;
    const n = m.pos.length / 3, key = new Map(), remap = new Uint32Array(n), row = new Uint8Array(17);
    for (let v = 0; v < n; v++) { row.set(new Uint8Array(m.pos.buffer, v * 6, 6), 0); row.set(new Uint8Array(m.nor.buffer, v * 3, 3), 6); row.set(new Uint8Array(m.uv.buffer, v * 4, 4), 9); row.set(m.col.subarray(v * 4, v * 4 + 4), 13);
      const k = String.fromCharCode(...row); let id = key.get(k); if (id === undefined) { id = key.size; key.set(k, id); } remap[v] = id; }
    const idx = Uint32Array.from(m.idx, (v) => remap[v]), tris = idx.length / 3; nv += n; nu += key.size; nt += tris;
    const used = new Uint8Array(n); for (const i of m.idx) used[i] = 1; for (const u of used) if (!u) loose++;
    m16 += acmr(m.idx, 16) * tris; m32 += acmr(m.idx, 32) * tris; w16 += acmr(idx, 16) * tris; w32 += acmr(idx, 32) * tris;
    if (reorderOk) { try { const cp = Uint32Array.from(idx); const [, uniq] = MeshoptEncoder.reorderMesh(cp, true, false); r16 += acmr(cp, 16) * tris; r32 += acmr(cp, 32) * tris; rn += uniq; } catch (e) { reorderOk = false; console.log('reorderMesh failed:', e.message); } }
    if (l <= 1) for (let t = 0; t < tris; t++) { const a = m.col[m.idx[t * 3] * 4 + 3]; const k = `L${l}:${a}`; layers[k] = (layers[k] || 0) + 1; }
  }
  console.log(`LOD${l}: vertices ${nv} -> ${nu} unique records (${(100 * (nv - nu) / nv).toFixed(1)} % are byte-identical copies); triangles ${nt}; unreferenced vertices ${loose}; ACMR FIFO16 / FIFO32: shipped ${(m16 / nt).toFixed(3)} / ${(m32 / nt).toFixed(3)}, welded ${(w16 / nt).toFixed(3)} / ${(w32 / nt).toFixed(3)}${reorderOk ? `, welded + meshopt reorder ${(r16 / nt).toFixed(3)} / ${(r32 / nt).toFixed(3)} (unique ${rn})` : ''}; vertex-shader invocations at a FIFO32 cache: shipped ~${Math.round(m32 * 1)} welded ~${Math.round(w32)}${reorderOk ? ` reordered ~${Math.round(r32)}` : ''}`);
}
const names = { 0: 'rock', 1: 'cliff', 2: 'blocks', 3: 'paving', 4: 'trim', 5: 'iron', 6: 'timber', 7: 'cloth', 254: 'plain', 255: 'glow' };
for (const L of ['L0', 'L1']) { const t = Object.entries(layers).filter(([k]) => k.startsWith(L + ':')).map(([k, v]) => [names[k.split(':')[1]] || k, v]).sort((a, b) => b[1] - a[1]); const s = t.reduce((x, y) => x + y[1], 0); console.log(`${L} triangles by layer (${s}): ${t.map(([k, v]) => `${k} ${v} (${(100 * v / s).toFixed(0)} %)`).join(', ')}`); }
