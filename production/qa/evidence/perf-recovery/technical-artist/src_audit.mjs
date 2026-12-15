// SOURCE GLB AUDIT (counts only; reads the repo's source GLB, writes nothing): inventory, instancing candidates (same shape under another
// transform/uniform scale: sorted normalised edge lengths), exact duplicates, back-to-back faces, degenerates, loose vertices and components,
// faces covered by a coincident opposite-facing face (contact faces, architecture classes only), faces under the island's ground.
import { readFileSync } from 'node:fs';
import { readSource } from '/home/user/Obamium-and-Maddoc/tools/villages/lib/source.mjs';
import { decodeHeights } from '/home/user/Obamium-and-Maddoc/src/js/world/heightfield.js';
const ROOT = '/home/user/Obamium-and-Maddoc/';
const cfg = JSON.parse(readFileSync(ROOT + 'tools/villages/ta_koro.json', 'utf8'));
const T0 = Date.now(), lap = (s) => console.log(`   [${((Date.now() - T0) / 1000).toFixed(1)} s] ${s}`);
const { parts, materials, images } = await readSource(ROOT + cfg.source);
lap('read');
const rules = cfg.classes.map((r) => ({ ...r, re: new RegExp(r.match) }));
let NT = 0, NV = 0;
for (const p of parts) {
  const mat = materials[p.material] || { name: '?' }, rule = rules.find((r) => r.re.test(p.node)), byMat = cfg.materialClasses[mat.name];
  let cls = rule ? rule.class : 'arch'; if (cls !== 'skip' && byMat) cls = byMat;
  p.cls = cls; p.mat = mat; p.tris = p.index.length / 3; NT += p.tris; NV += p.position.length / 3;
}
const fam = (n) => n.replace(/\s*[·\-]\s*\d+$/, '');
console.log(`SOURCE: ${parts.length} primitives, ${new Set(parts.map((p) => p.node)).size} node names, ${new Set(parts.map((p) => p.mesh)).size} glTF meshes, ${NT} triangles, ${NV} vertices, ${materials.length} materials, ${images.length} images`);
const byCls = {}; for (const p of parts) byCls[p.cls] = (byCls[p.cls] || 0) + p.tris;
console.log('triangles by class (the import\'s rules):', JSON.stringify(byCls));
console.log('MATERIALS (name | alphaMode | doubleSided | triangles | emissive):');
materials.forEach((m, i) => console.log(`  ${m.name} | ${m.alphaMode} | ${m.doubleSided} | ${parts.filter((p) => p.material === i).reduce((s, p) => s + p.tris, 0)} | ${m.emissive.some((v) => v > 0) ? 'yes' : 'no'}`));
let sharp = null; try { sharp = (await import(ROOT + 'node_modules/sharp/lib/index.js')).default; } catch (e) { console.log('(sharp unavailable)'); }
console.log('IMAGES (name | mime | KB | WxH):');
for (const im of images) { let wh = '?'; if (sharp) { try { const m = await sharp(Buffer.from(im.bytes)).metadata(); wh = `${m.width}x${m.height}`; } catch (e) { wh = 'err'; } } console.log(`  ${im.name} | ${im.mimeType} | ${(im.bytes.length / 1024).toFixed(0)} | ${wh}`); }
// families
const F = new Map(); for (const p of parts) { const k = fam(p.node); const o = F.get(k) || { nodes: new Set(), tris: 0, cls: p.cls }; o.nodes.add(p.node); o.tris += p.tris; F.set(k, o); }
console.log('TOP FAMILIES by triangles (family | node instances | triangles | class):');
[...F].sort((a, b) => b[1].tris - a[1].tris).slice(0, 14).forEach(([k, o]) => console.log(`  ${k} | ${o.nodes.size} | ${o.tris} | ${o.cls}`));
// glTF-level sharing
const meshNodes = new Map(); for (const p of parts) { const s = meshNodes.get(p.mesh) || new Set(); s.add(p.node); meshNodes.set(p.mesh, s); }
console.log(`glTF-level instancing: meshes used by more than one node: ${[...meshNodes.values()].filter((s) => s.size > 1).length} of ${meshNodes.size}`);
// ---- instancing candidates: the same shape under another rigid motion / uniform scale ----
const drawn = new Set(['arch', 'brazier', 'prop', 'banner']);
const buckets = new Map();
for (const p of parts) { if (!drawn.has(p.cls) || p.tris < 12) continue; const k = `${p.tris}|${p.position.length / 3}|${p.material}`; (buckets.get(k) || buckets.set(k, []).get(k)).push(p); }
const sigOf = (p) => { const e = [], P = p.position, I = p.index; for (let t = 0; t < I.length; t += 3) for (let c = 0; c < 3; c++) { const a = I[t + c] * 3, b = I[t + (c + 1) % 3] * 3; e.push(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2])); } const s = e.reduce((x, y) => x + y, 0) / e.length; return { n: Float64Array.from(e, (v) => v / s).sort(), s }; };
const same = (a, b) => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 2e-3) return false; return true; };
const clusters = [];
for (const list of buckets.values()) { if (list.length < 2) continue; const cl = []; for (const p of list) { const sg = sigOf(p); const c = cl.find((q) => same(q.sig.n, sg.n)); if (c) c.m.push({ p, s: sg.s }); else cl.push({ sig: sg, m: [{ p, s: sg.s }] }); } for (const c of cl) if (c.m.length > 1) clusters.push(c); }
const drawnTris = parts.filter((p) => drawn.has(p.cls)).reduce((s, p) => s + p.tris, 0);
const instSave = clusters.reduce((s, c) => s + (c.m.length - 1) * c.m[0].p.tris, 0), instParts = clusters.reduce((s, c) => s + c.m.length, 0);
console.log(`INSTANCING CANDIDATES (primitives of 12+ triangles, architecture+props, same topology and the same edge-length multiset within 0.2 %, uniform scale allowed): ${clusters.length} clusters holding ${instParts} primitives; triangles that instancing would remove: ${instSave} = ${(100 * instSave / drawnTris).toFixed(1)} % of the ${drawnTris} architecture/prop/banner triangles`);
clusters.sort((a, b) => (b.m.length - 1) * b.m[0].p.tris - (a.m.length - 1) * a.m[0].p.tris).slice(0, 10).forEach((c) => { const s = c.m.map((x) => x.s / c.m[0].s); console.log(`  ${fam(c.m[0].p.node)} / ${c.m[0].p.mat.name}: x${c.m.length}, ${c.m[0].p.tris} tris each, scale ${Math.min(...s).toFixed(2)}..${Math.max(...s).toFixed(2)}`); });
lap('instancing');
// ---- the triangle table (all parts), corners welded to 1 mm ----
const V = new Float64Array(NT * 9), N = new Float64Array(NT * 3), A = new Float64Array(NT), PI = new Int32Array(NT), W = new Int32Array(NT * 3), flags = new Uint8Array(NT);
const weld = new Map(); let t = 0;
parts.forEach((p, pi) => { const P = p.position, I = p.index; for (let k = 0; k < I.length; k += 3, t++) {
  for (let c = 0; c < 3; c++) { const v = I[k + c] * 3, x = P[v], y = P[v + 1], z = P[v + 2]; V[t * 9 + c * 3] = x; V[t * 9 + c * 3 + 1] = y; V[t * 9 + c * 3 + 2] = z; const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`; let id = weld.get(key); if (id === undefined) { id = weld.size; weld.set(key, id); } W[t * 3 + c] = id; }
  const b = t * 9, ux = V[b + 3] - V[b], uy = V[b + 4] - V[b + 1], uz = V[b + 5] - V[b + 2], vx = V[b + 6] - V[b], vy = V[b + 7] - V[b + 1], vz = V[b + 8] - V[b + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
  A[t] = l / 2; if (l > 0) { N[t * 3] = nx / l; N[t * 3 + 1] = ny / l; N[t * 3 + 2] = nz / l; } PI[t] = pi; } });
// degenerate, exact duplicates (same corners, same winding), back-to-back (same corners, opposite winding)
const canon = (a, b, c) => (a <= b && a <= c ? [a, b, c] : b <= a && b <= c ? [b, c, a] : [c, a, b]);
const seen = new Map(); let degen = 0, dup = 0, dupCross = 0;
for (let i = 0; i < NT; i++) {
  const a = W[i * 3], b = W[i * 3 + 1], c = W[i * 3 + 2];
  if (a === b || b === c || a === c || A[i] < 1e-9) { flags[i] |= 1; degen++; continue; }
  const k = canon(a, b, c).join(',');
  if (seen.has(k)) { flags[i] |= 2; dup++; if (PI[seen.get(k)] !== PI[i]) dupCross++; } else seen.set(k, i);
}
let b2b = 0, b2bCross = 0, b2bDouble = 0;
for (const [k, i] of seen) { const a = W[i * 3], b = W[i * 3 + 1], c = W[i * 3 + 2], rk = canon(a, c, b).join(','); if (rk !== k && seen.has(rk) && k < rk) { b2b++; const j = seen.get(rk); if (PI[i] !== PI[j]) b2bCross++; if (parts[PI[i]].mat.doubleSided || parts[PI[j]].mat.doubleSided) b2bDouble++; } }
console.log(`EXACT (1 mm) over all ${NT} triangles: degenerate ${degen}; duplicates (extra copies, same winding) ${dup} (${dupCross} across two primitives); back-to-back pairs ${b2b} (${b2bCross} across two primitives, ${b2bDouble} touching a double-sided material) = ${2 * b2b} triangles`);
lap('duplicates');
// loose: unreferenced vertices, components per primitive
let loose = 0, comps = 0, multi = 0; const hist = { le2: 0, le12: 0, le50: 0, more: 0 };
for (const p of parts) {
  const used = new Uint8Array(p.position.length / 3); for (const i of p.index) used[i] = 1; for (const u of used) if (!u) loose++;
  const idOf = new Map(), par = []; const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const vid = (i) => { const P = p.position, k = `${Math.round(P[i * 3] * 1000)},${Math.round(P[i * 3 + 1] * 1000)},${Math.round(P[i * 3 + 2] * 1000)}`; let v = idOf.get(k); if (v === undefined) { v = par.length; par.push(v); idOf.set(k, v); } return v; };
  const tv = []; for (let k = 0; k < p.index.length; k += 3) { const a = vid(p.index[k]), b = vid(p.index[k + 1]), c = vid(p.index[k + 2]); tv.push(a); par[find(b)] = find(a); par[find(c)] = find(a); }
  const cnt = new Map(); for (const a of tv) { const r = find(a); cnt.set(r, (cnt.get(r) || 0) + 1); }
  comps += cnt.size; if (cnt.size > 1) multi++; for (const n of cnt.values()) { if (n <= 2) hist.le2++; else if (n <= 12) hist.le12++; else if (n <= 50) hist.le50++; else hist.more++; }
}
console.log(`LOOSE: unreferenced vertices ${loose}; connected pieces per primitive: ${comps} pieces in ${parts.length} primitives (${multi} primitives hold more than one); pieces by triangles: <=2 ${hist.le2}, 3-12 ${hist.le12}, 13-50 ${hist.le50}, >50 ${hist.more}`);
// ---- contact faces: a triangle whose 4 sample points all lie on another triangle with the opposite normal (within 1.5 cm) ----
const arch = (pi) => ['arch', 'brazier', 'prop'].includes(parts[pi].cls) && !parts[pi].mat.doubleSided;
const CS = 2, gk = (i, j, k) => ((i + 2048) * 4096 + (j + 2048)) * 4096 + (k + 2048), grid = new Map(), big = [];
for (let i = 0; i < NT; i++) {
  if (!arch(PI[i]) || (flags[i] & 1)) continue;
  const b = i * 9, xs = [V[b], V[b + 3], V[b + 6]], ys = [V[b + 1], V[b + 4], V[b + 7]], zs = [V[b + 2], V[b + 5], V[b + 8]];
  const i0 = Math.floor(Math.min(...xs) / CS), i1 = Math.floor(Math.max(...xs) / CS), j0 = Math.floor(Math.min(...ys) / CS), j1 = Math.floor(Math.max(...ys) / CS), k0 = Math.floor(Math.min(...zs) / CS), k1 = Math.floor(Math.max(...zs) / CS);
  if ((i1 - i0 + 1) * (j1 - j0 + 1) * (k1 - k0 + 1) > 4096) { big.push(i); continue; }
  for (let a = i0; a <= i1; a++) for (let c = j0; c <= j1; c++) for (let d = k0; d <= k1; d++) { const key = gk(a, c, d); let l = grid.get(key); if (!l) grid.set(key, l = []); l.push(i); }
}
const inside = (s, x, y, z) => { const b = s * 9, v0x = V[b + 3] - V[b], v0y = V[b + 4] - V[b + 1], v0z = V[b + 5] - V[b + 2], v1x = V[b + 6] - V[b], v1y = V[b + 7] - V[b + 1], v1z = V[b + 8] - V[b + 2], v2x = x - V[b], v2y = y - V[b + 1], v2z = z - V[b + 2];
  const d00 = v0x * v0x + v0y * v0y + v0z * v0z, d01 = v0x * v1x + v0y * v1y + v0z * v1z, d11 = v1x * v1x + v1y * v1y + v1z * v1z, d20 = v2x * v0x + v2y * v0y + v2z * v0z, d21 = v2x * v1x + v2y * v1y + v2z * v1z;
  const den = d00 * d11 - d01 * d01; if (den < 1e-18) return false; const u = (d11 * d20 - d01 * d21) / den, v = (d00 * d21 - d01 * d20) / den; return u >= -1e-3 && v >= -1e-3 && u + v <= 1.001; };
const SAMPLES = [[1 / 3, 1 / 3, 1 / 3], [0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.1, 0.1, 0.8]];
const covered = (i) => {
  const b = i * 9;
  for (const [u, v, w] of SAMPLES) {
    const x = V[b] * u + V[b + 3] * v + V[b + 6] * w, y = V[b + 1] * u + V[b + 4] * v + V[b + 7] * w, z = V[b + 2] * u + V[b + 5] * v + V[b + 8] * w;
    let ok = false;
    for (const list of [grid.get(gk(Math.floor(x / CS), Math.floor(y / CS), Math.floor(z / CS))), big]) { if (!list || ok) continue; for (const s of list) {
      if (s === i || N[s * 3] * N[i * 3] + N[s * 3 + 1] * N[i * 3 + 1] + N[s * 3 + 2] * N[i * 3 + 2] > -0.99) continue;
      const sb = s * 9, d = N[s * 3] * (x - V[sb]) + N[s * 3 + 1] * (y - V[sb + 1]) + N[s * 3 + 2] * (z - V[sb + 2]);
      if (Math.abs(d) <= 0.015 && inside(s, x, y, z)) { ok = true; break; } } }
    if (!ok) return false;
  }
  return true;
};
let contact = 0, contactArea = 0, down = 0, downContact = 0, archTris = 0;
for (let i = 0; i < NT; i++) { if (!arch(PI[i]) || (flags[i] & 1)) continue; archTris++; const dn = N[i * 3 + 1] < -0.5; if (dn) down++; if (covered(i)) { flags[i] |= 4; contact++; contactArea += A[i]; if (dn) downContact++; } }
console.log(`CONTACT FACES (architecture/brazier/prop, single-sided; ${archTris} triangles): covered by a coincident opposite-facing face ${contact} (${(100 * contact / archTris).toFixed(1)} %; ${contactArea.toFixed(0)} m2), of them facing down ${downContact}; all facing down (normal.y < -0.5) ${down} (${(100 * down / archTris).toFixed(1)} %); ${big.length} big triangles handled apart`);
lap('contact');
// ---- under the island's ground (as the terrain step left it) ----
const isl = JSON.parse(readFileSync(ROOT + 'assets/world/matanui/island.json', 'utf8')), g = isl.grid;
const ih = decodeHeights(new Uint8Array(readFileSync(ROOT + 'assets/world/matanui/height.bin')), g.nx, g.nz, isl.height.min, isl.height.step);
const PL = cfg.place, pc = Math.cos(PL.yaw), ps = Math.sin(PL.yaw);
const groundW = (wx, wz) => { const gx = (wx - g.x0) / g.cell, gz = (wz - g.z0) / g.cell, i = Math.floor(gx), k = Math.floor(gz); if (i < 0 || k < 0 || i + 1 >= g.nx || k + 1 >= g.nz) return -Infinity; const fx = gx - i, fz = gz - k, h = (a, b) => ih[b * g.nx + a]; return (h(i, k) * (1 - fx) + h(i + 1, k) * fx) * (1 - fz) + (h(i, k + 1) * (1 - fx) + h(i + 1, k + 1) * fx) * fz; };
const rows = {};
for (const c of ['rock', 'arch', 'brazier', 'prop', 'banner']) rows[c] = { n: 0, degen: 0, dup: 0, contact: 0, buried: 0, union: 0, area: 0 };
for (let i = 0; i < NT; i++) {
  const cls = parts[PI[i]].cls; if (!rows[cls]) continue;
  let buried = true; for (let c = 0; c < 3 && buried; c++) { const x = V[i * 9 + c * 3], y = V[i * 9 + c * 3 + 1], z = V[i * 9 + c * 3 + 2]; if (y + PL.y >= groundW(PL.at[0] + x * pc + z * ps, PL.at[1] - x * ps + z * pc) - 0.25) buried = false; }
  if (buried) flags[i] |= 8;
  const r = rows[cls]; r.n++; if (flags[i] & 1) r.degen++; if (flags[i] & 2) r.dup++; if (flags[i] & 4) r.contact++; if (flags[i] & 8) r.buried++; if (flags[i] & 15) { r.union++; r.area += A[i]; }
}
console.log('NEVER-VISIBLE LOWER BOUND by class (source triangles | degenerate | duplicate extra | contact-covered | all 3 corners > 0.25 m under the island ground | union of the four | union area m2); contact is tested for arch/brazier/prop only, rock is reshaped by the import and is shown for the ground test only:');
let un = 0, tot = 0; for (const [c, r] of Object.entries(rows)) { console.log(`  ${c}: ${r.n} | ${r.degen} | ${r.dup} | ${r.contact} | ${r.buried} | ${r.union} (${(100 * r.union / r.n).toFixed(1)} %) | ${r.area.toFixed(0)}`); un += r.union; tot += r.n; }
console.log(`  ALL DRAWN CLASSES: ${tot} triangles, union ${un} (${(100 * un / tot).toFixed(1)} %)`);
lap('done');
