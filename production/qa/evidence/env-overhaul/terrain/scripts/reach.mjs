// Per category, the distances at which each prop changes representation (propsData.js fadeEdges), for the current
// config and for a proposed one: every instance of the island, as the game works them out.
import { loadIsland } from '../../../../../../tools/matanui/traversecheck.mjs';
import { parseKit, fadeEdges, farReach, kindOf, KIND, modelExtent, detailKinds } from '../../../../../../src/js/world/propsData.js';
import { CONFIG } from '../../../../../../src/js/config.js';
import { existsSync, readFileSync } from 'node:fs';
const isl = loadIsland(), P = isl.props, M = isl.meta.props.models;
const kits = new Map();
const info = M.map((m) => {
  if (!kits.has(m.kit)) { const p = new URL(`../../../../../../assets/world/kits/${m.kit}.glb`, import.meta.url); kits.set(m.kit, existsSync(p) ? parseKit(new Uint8Array(readFileSync(p))) : null); }
  const src = kits.get(m.kit) && kits.get(m.kit).get(m.name); if (!src) return null;
  const coarsest = src.lods[3] || src.lods[2] || src.lods[0];
  const tris = (l) => (l || []).reduce((t, p) => t + p.index.length / 3, 0);
  return { m, span: modelExtent(src).span, kind: kindOf(m), coarseTris: tris(coarsest), tris: [0, 1, 2, 3].map((i) => tris(src.lods[i])) };
});
const base = CONFIG.matanui.props;
const cfgs = JSON.parse(process.argv[2] || '{}');
const variants = { 'old (0.27.0)': { ...base, detail: { fine: [1.5, 10, 36], near: [6, 60, 240] } }, 'new': base, ...Object.fromEntries(Object.entries(cfgs).map(([k, v]) => [k, { ...base, ...v, detail: { ...base.detail, ...(v.detail || {}) }, fade: { ...base.fade, ...(v.fade || {}) } }])) };
const cat = (I, s) => I.kind === KIND.PLANT ? 'small vegetation' : I.kind === KIND.TREE ? 'trees' : I.kind === KIND.BARE ? (s >= 4 ? 'trees' : 'small props') : (s >= 4 ? 'large rocks' : 'small props');
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
for (const [name, c] of Object.entries(variants)) {
  const rule = { fine: c.detail.fine, near: c.detail.near, kinds: detailKinds(c.detail), mid: c.mid, far: c.far, reach: c.reach, plantReach: c.fade.plantReach, unit: c.fade.unit };
  const by = new Map(), e = new Float32Array(5);
  for (let i = 0; i < P.count; i++) {
    const I = info[P.model(i)]; if (!I) continue;
    const s = I.span * P.size(i), goneK = farReach(c.reach, I.coarseTris, c.farFaces), midK = c.midFaces ? farReach(Infinity, I.coarseTris, [c.farFaces[0], c.midFaces]) : Infinity;
    fadeEdges(s, I.kind, rule, e, goneK, midK);
    const k = cat(I, s); if (!by.has(k)) by.set(k, { n: 0, span: [], fine: [], inst: [], mid: [], gone: [] });
    const B = by.get(k); B.n++; B.span.push(s); B.fine.push(e[0]); B.inst.push(e[1]); B.mid.push(e[2]); B.gone.push(e[4] || e[3] || e[2]);
  }
  console.log(`== ${name}`);
  for (const [k, B] of [...by].sort()) {
    const f = (a) => `${q(a, 0.1).toFixed(0)}/${q(a, 0.5).toFixed(0)}/${q(a, 0.9).toFixed(0)}`;
    console.log(`${k.padEnd(17)} n ${String(B.n).padStart(6)} span ${q(B.span, .1).toFixed(1)}/${q(B.span, .5).toFixed(1)}/${q(B.span, .9).toFixed(1)} m | finest to ${f(B.fine)} | instance (full mesh) to ${f(B.inst)} | masses to ${f(B.mid)} | drawn to ${f(B.gone)} m (p10/p50/p90)`);
  }
}
