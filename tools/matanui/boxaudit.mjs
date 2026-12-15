// MATA NUI - which of the island's prop models are drawn as a plain box (the corrective pass, spec section 10: no
// textured cube stands in for natural geometry; production/env-overhaul/corrective/rocks.md).
//
//   node tools/matanui/boxaudit.mjs
//
// For every model the island places (island.json props.models), at every level, the planes its solid faces lie on
// (leaves and cards, drawn from both sides, left out): it lists each level whose faces lie on six planes or fewer, and
// calls a level A BOX when they are six planes in three square pairs. The villages' kits (koro_*, kini_nui), which are
// built things, are listed for their nearest level. Observations only: it lists, it judges nothing.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const { parseKit, CROWN_LIT } = await import(`${ROOT}/src/js/world/propsData.js`);
const island = JSON.parse(readFileSync(`${ROOT}/assets/world/matanui/island.json`, 'utf8'));
const cache = new Map();
const kit = (k) => { if (!cache.has(k)) cache.set(k, parseKit(new Uint8Array(readFileSync(`${ROOT}/assets/world/kits/${k}.glb`)))); return cache.get(k); };
function planes(parts) {
  const P = [];
  let tris = 0;
  for (const p of parts) {
    if (CROWN_LIT.has(p.material)) continue;
    const X = p.position, I = p.index;
    for (let t = 0; t + 2 < I.length; t += 3) {
      const c = [0, 1, 2].map((k) => [X[I[t + k] * 3], X[I[t + k] * 3 + 1], X[I[t + k] * 3 + 2]]);
      const e1 = c[1].map((v, i) => v - c[0][i]), e2 = c[2].map((v, i) => v - c[0][i]);
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const l = Math.hypot(...n); if (l < 1e-9) continue;
      const u = n.map((v) => v / l), d = u[0] * c[0][0] + u[1] * c[0][1] + u[2] * c[0][2];
      tris++;
      if (!P.some((q) => q.n[0] * u[0] + q.n[1] * u[1] + q.n[2] * u[2] > 0.999 && Math.abs(q.d - d) < 0.02)) P.push({ n: u, d });
    }
  }
  return { tris, P };
}
const isBox = (P) => P.length === 6 && P.every((a) => P.filter((b) => Math.abs(a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2]) < 0.01).length === 4);
const rows = [];
for (const m of island.props.models) {
  const model = kit(m.kit).get(m.name);
  if (!model) { rows.push(`${m.kit}/${m.name}: NOT IN KIT`); continue; }
  model.lods.forEach((parts, lod) => {
    const { tris, P } = planes(parts || []);
    if (!tris) return;
    if (isBox(P) || P.length <= 6) rows.push(`${m.kit}/${m.name} lod${lod}: ${tris} tris on ${P.length} planes${isBox(P) ? ' - A BOX' : ''}`);
  });
}
console.log(`island models: ${island.props.models.length}; levels on 6 planes or fewer:`);
console.log(rows.length ? rows.join('\n') : '  none');
// the structure kits (built things), for information
for (const f of readdirSync(`${ROOT}/assets/world/kits`).filter((f) => /^(koro_|kini)/.test(f) && f.endsWith('.glb'))) {
  const k = parseKit(new Uint8Array(readFileSync(`${ROOT}/assets/world/kits/${f}`)));
  const boxes = [];
  for (const [name, { lods }] of k) { const { P } = planes(lods[0] || []); if (isBox(P)) boxes.push(name); }
  console.log(`${f}: ${k.size} models, lod0 boxes: ${boxes.length ? boxes.join(', ') : 'none'}`);
}
