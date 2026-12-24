// The coarser levels of Po-Koro's pieces, from their finest (po/game.py): po_<piece>_LOD1.glb and _LOD2.glb.
//
//   node tools/landmarks/po/lods.mjs [--only=po_goal,po_field]
//   node tools/landmarks/po/lods.mjs --prefix=le [--only=le_hut]       (Le-Koro's, on their one trim sheet)
//
//   node tools/landmarks/po/lods.mjs --prefix=ta --only=ta_life_square,ta_statue --fine      (what stands about in Ta-Koro, ta/ta_game.py: `--fine`
//                                                                                             thins the finest level first, by what no eye finds)
//
// meshoptimizer's simplifier: a point is let go where neither the shape, nor its shading, nor its tone is missed. What the town is cut into
// (its ground, its cliffs, the quarry) keeps its borders, so that a field drawn coarser still meets its neighbour. From the second level on
// what is small is of one material, its pictures' mean colour in its corners: one draw a kind.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { primitives, writeGlb } from '../game_export.mjs';

const arg = (n, d = '') => (process.argv.find((a) => a.startsWith(`--${n}=`)) || `--${n}=${d}`).slice(n.length + 3);
const only = arg('only'), PRE = arg('prefix', 'po'), PLAINED = `${PRE}_plain`;
const CAND = 'production/landmarks/candidates', PICS = `${CAND}/${PRE}_masonry`;
const FINE = process.argv.includes('--fine');
const PIC = PRE !== 'po' ? {} : { po_dome: 'dome', po_rock: 'rock', po_shard: 'rock', po_slab: 'slab', po_head: 'slab', po_block: 'block', po_sand: 'sand', po_cut: 'cut', po_wood: 'wood', po_rope: 'rope', po_weave: 'weave' };
const LIFT = 2.4;                                         // (the tones are stored over it; the picture's mean, where there is none, too)
const FIELD = /^po_(ground|cliffs|quarry|gorge|road)_\d+$/, PLAIN = /^po_(goods|mstall|mast2|sail|derrick|tripod|staging|sledge|ladder|barrow|tools_yard|well2|pen2|stack|lamp)/;
// [how much is kept, how far off it may lie as a part of the piece's size] of the second and the third level
const KEEP = PRE !== 'po' ? [[/_hut|_matau|_nokama|_watch/, [0.36, 0.008], [0.10, 0.04]], [/_glow/, [0.5, 0.004], [0.25, 0.01]], [/_city/, [0.36, 0.003], [0.10, 0.02]], [/./, [0.36, 0.01], [0.10, 0.05]]] : [
  [/^po_(letter_wall|word)/, [0.7, 0.0008], [0.45, 0.002]],                // (the letters are cut in it: read from afar, and there is one of it)
  [/^po_(ground)/, [0.34, 0.004], [0.08, 0.02]], [FIELD, [0.36, 0.006], [0.09, 0.025]], [/^po_hut/, [0.34, 0.006], [0.10, 0.03]],
  [/^po_(gate|gate_head|road_head|toa|stand)/, [0.36, 0.006], [0.11, 0.025]], [/^po_(goods|mstall)/, [0.22, 0.03], [0.045, 0.12]], [/./, [0.30, 0.012], [0.08, 0.06]],
];
const mean = {}, TA = { ta_slab: 3, ta_pave: 3, po_wood: 1, po_rope: 1, po_weave: 1 };       // (Ta-Koro's: its stone is stored so many times darker than the plain colours)
async function meanOf(file) {
  const { data } = await sharp(file).resize(256, 256).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const s = [0, 0, 0];
  for (let i = 0; i < data.length; i++) { const c = data[i] / 255; s[i % 3] += c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
  return s.map((v) => v / (data.length / 3));
}
for (const k of new Set(Object.values(PIC))) mean[k] = await meanOf(`${PICS}/po_${k}_basecolor.jpg`);
if (PRE === 'ta') for (const [k, by] of Object.entries(TA)) { PIC[k] = k; mean[k] = (await meanOf(`${CAND}/${k.slice(0, 2)}_masonry/${k}_basecolor.jpg`)).map((v) => v * by); }
// a trim sheet's own mean, strip by strip: 64 across, all it is long
const SHEET = existsSync(`${PICS}/${PRE}_trim_basecolor.jpg`) ? await sharp(`${PICS}/${PRE}_trim_basecolor.jpg`).resize(64, 1, { fit: 'fill' }).removeAlpha().raw().toBuffer() : null;
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
await MeshoptSimplifier.ready;

/** One point a place: its shading and tone the mean of its corners'. A picture's seam (`uv`) stays two points. */
function joined(p) {
  const n = p.position.length / 3, to = new Uint32Array(n), at = new Map(), first = [];
  for (let i = 0; i < n; i++) {
    const k = [0, 1, 2].map((c) => Math.round(p.position[i * 3 + c] * 1000)).join() + (p.uv ? `,${Math.round(p.uv[i * 2] * 200)},${Math.round(p.uv[i * 2 + 1] * 200)}` : '');
    // (--fine: where two colours meet - a red strip woven into a pale cloth - the point is one of each colour's, not of their mean)
    let q = k;
    for (let t = 1; FINE && p.color && at.has(q) && [0, 1, 2].reduce((d, c) => d + Math.abs(p.color[first[at.get(q)] * 4 + c] - p.color[i * 4 + c]), 0) > 60; t++) q = `${k}/${t}`;
    if (!at.has(q)) { at.set(q, first.length); first.push(i); }
    to[i] = at.get(q);
  }
  const m = first.length, w = p.uv ? 9 : 7, attr = new Float32Array(m * w), position = new Float32Array(m * 3), count = new Float32Array(m), wedges = Array.from({ length: m }, () => []);
  for (let i = 0; i < n; i++) {
    const j = to[i]; count[j]++; wedges[j].push(i);
    for (let c = 0; c < 3; c++) { attr[j * w + c] += p.normal[i * 3 + c]; attr[j * w + 3 + c] += p.color ? p.color[i * 4 + c] / 255 : 1; position[j * 3 + c] = p.position[i * 3 + c]; }
    attr[j * w + 6] += p.color ? p.color[i * 4 + 3] / 255 : 1;
    if (p.uv) { attr[j * w + 7] += p.uv[i * 2]; attr[j * w + 8] += p.uv[i * 2 + 1]; }
  }
  for (let j = 0; j < m; j++) { for (let c = 0; c < w; c++) attr[j * w + c] /= count[j]; const l = Math.hypot(attr[j * w], attr[j * w + 1], attr[j * w + 2]) || 1; for (let c = 0; c < 3; c++) attr[j * w + c] /= l; }
  const index = [];
  for (let t = 0; t < p.index.length; t += 3) { const q = [to[p.index[t]], to[p.index[t + 1]], to[p.index[t + 2]]]; if (q[0] !== q[1] && q[1] !== q[2] && q[0] !== q[2]) index.push(...q); }
  return { index: Uint32Array.from(index), position, attr, w, wedges };
}
function thinned(p, share, error, field, fades, metres = false) {     // (`metres`: the error is metres, and never more of it: a quarter of a city is no measure for its jars)
  const g = joined(p), want = Math.max(12, Math.floor((p.index.length / 3) * share)) * 3;
  const hue = metres ? 4 : 0.25;                                               // (a red cloth's pale hem is no reason to make it all pale)
  const weights = [0.35, 0.35, 0.35, hue, hue, hue, fades ? 3 : 0.3, ...(p.uv ? [0.02, 0.02] : [])], flags = [...(field ? ['LockBorder'] : p.index.length > 9000 ? ['Prune'] : []), ...(metres ? ['ErrorAbsolute'] : [])];
  const by = metres ? 0.05 / MeshoptSimplifier.getScale(g.position, 3) : 1;      // (a shading wholly off weighs as 5 cm of shape, whatever the size of the whole)
  let index = g.index;
  for (const k of fades || metres ? [1] : [1, 3, 8]) {                             // (till it is as light as it is wanted: what is far may lie further off)
    [index] = MeshoptSimplifier.simplifyWithAttributes(g.index, g.position, 3, g.attr, g.w, weights.map((v) => (v * by) / k), null, Math.min(want, g.index.length), metres ? error : Math.min(1, error * k), k > 1 && p.uv ? [...flags, 'Permissive'] : flags);
    if (index.length <= want * 1.25) break;
  }
  // its shading: at each corner the finest level's own there that looks nearest the way the new face does, or the face's
  const pos = [], nor = [], uv = [], col = [], at = new Map(), out = [];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((q) => g.position[index[t + k] * 3 + q]));
    const u = b.map((v, q) => v - a[q]), v = c.map((e, q) => e - a[q]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...f);
    if (l < 1e-9) continue;
    for (let k = 0; k < 3; k++) {
      const j = index[t + k];
      let best = 0.72, n = f.map((e) => e / l);
      for (const i of g.wedges[j]) { const d = (p.normal[i * 3] * f[0] + p.normal[i * 3 + 1] * f[1] + p.normal[i * 3 + 2] * f[2]) / l; if (d > best) { best = d; n = [p.normal[i * 3], p.normal[i * 3 + 1], p.normal[i * 3 + 2]]; } }
      const key = `${j},${n.map((e) => Math.round(e * 60)).join()}`;
      if (!at.has(key)) {
        at.set(key, pos.length / 3);
        for (let q = 0; q < 3; q++) { pos.push(g.position[j * 3 + q]); nor.push(n[q]); }
        for (let q = 0; q < 4; q++) col.push(Math.round(g.attr[j * g.w + 3 + q] * 255));
        if (p.uv) uv.push(g.attr[j * g.w + 7], g.attr[j * g.w + 8]);
      }
      out.push(at.get(key));
    }
  }
  return { material: p.material, position: Float32Array.from(pos), normal: Float32Array.from(nor), uv: p.uv ? Float32Array.from(uv) : null, color: Uint8Array.from(col), index: Uint32Array.from(out) };
}
function plain(parts) {
  const n = parts.reduce((s, p) => s + p.position.length / 3, 0), ni = parts.reduce((s, p) => s + p.index.length, 0);
  const o = { material: PLAINED, position: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: null, color: new Uint8Array(n * 4), index: new Uint32Array(ni) };
  let v = 0, i = 0;
  for (const p of parts) {
    const m = PIC[p.material] ? mean[PIC[p.material]] : [1, 1, 1];
    o.position.set(p.position, v * 3); o.normal.set(p.normal, v * 3);
    for (let k = 0; k < p.position.length / 3; k++) { const at = SHEET && p.uv ? Math.min(63, Math.max(0, Math.floor(p.uv[k * 2] * 64))) * 3 : -1; for (let c = 0; c < 3; c++) o.color[(v + k) * 4 + c] = Math.min(255, Math.round(p.color[k * 4 + c] * (at < 0 ? m[c] : lin(SHEET[at + c] / 255)))); o.color[(v + k) * 4 + 3] = 255; }
    for (let k = 0; k < p.index.length; k++) o.index[i + k] = p.index[k] + v;
    v += p.position.length / 3; i += p.index.length;
  }
  return o;
}
const total = [0, 0, 0];
for (const d of readdirSync(CAND).filter((q) => q.startsWith(`${PRE}_`)).sort()) {
  const f = (k) => `${CAND}/${d}/${d}_LOD${k}.glb`;
  if (!existsSync(f(0)) || (only && !only.split(',').includes(d))) continue;
  let parts = primitives(f(0)).parts.filter((p) => !p.material.endsWith('_solid'));
  if (FINE) {
    parts = parts.map((p) => (p.material === 'ta_glow' ? p : thinned(p, 0.3, 0.0025, false, false, true)));
    writeFileSync(f(0), writeGlb(parts.map((p) => ({ name: p.material, ...p }))));
  }
  const rule = KEEP.find(([r]) => r.test(d));
  const count = (q) => q.reduce((s, p) => s + p.index.length / 3, 0), told = [count(parts)];
  for (const k of [1, 2]) {
    const glows = (p) => p.material === `${PRE}_glow` || p.material === `${PRE}_leaf` || !p.material.startsWith(PRE);   // (its own light; a skin far wider than a sheet's strip; another place's stone)
    // (Ta-Koro's: at the second level the stone and the wood keep their pictures, at the third all is one)
    const keeps = (p) => p.material === 'ta_glow' || p.material === 'ta_plain' || (k === 1 && /^ta_(slab|pave|gold)$|^po_wood$/.test(p.material)), rest = parts.filter((p) => !keeps(p) || p.material === 'ta_plain');
    const src = PRE === 'ta' ? [...parts.filter((p) => keeps(p) && p.material !== 'ta_plain'), ...(rest.length ? [plain(rest)] : [])] : SHEET ? (k === 1 ? parts : [...parts.filter(glows), ...(parts.some((p) => !glows(p)) ? [plain(parts.filter((p) => !glows(p)))] : [])]) : PLAIN.test(d) ? [...parts.filter((p) => p.material === 'po_glow'), plain(parts.filter((p) => p.material !== 'po_glow'))] : parts;
    const out = src.map((p) => (p.material === 'po_glow' || (p.material === 'ta_glow' && k === 1) ? p : PRE === 'ta' ? thinned(p, ...[, [0.22, 0.03], [0.08, 0.07]][k], false, false, true) : thinned(p, ...rule[k], FIELD.test(d), p.material === 'po_edge'))).filter((p) => p.index.length);
    writeFileSync(f(k), writeGlb(out.map((p) => ({ name: p.material, ...p }))));
    told.push(count(out));
  }
  told.forEach((t, k) => { total[k] += t; });
  console.log(d, told.join(' / '));
}
console.log('all', total.join(' / '));
