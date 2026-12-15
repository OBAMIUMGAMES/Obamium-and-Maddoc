// WHAT-IF ON THE CELL PARTITION: counts only. Re-cuts the shipped LOD meshes (village.glb) at a regular grid in the model's plan
// (triangles split at the grid lines, so the picture is unchanged), then applies village.js's own rules (cellDistance to the LOD0 box,
// villageLevel, 2x2 villageGroups, groupLevel) and three.js Frustum against each mesh's bounding SPHERE (centre = box centre, radius =
// farthest vertex, as BufferGeometry.computeBoundingSphere) for the main camera and the sun's shadow camera (ortho 60 x 60, near 1, far 240,
// light 120 m from the focus). The viewer and the shadow focus are the PLAYER (main.js:1069, 2350 -> matanui.js:209-246).
import { readFileSync } from 'node:fs';
import * as THREE from '/home/user/Obamium-and-Maddoc/node_modules/three/build/three.module.js';
const ROOT = '/home/user/Obamium-and-Maddoc/', R = ROOT + 'assets/world/villages/ta_koro/', W = ROOT + 'production/ta-koro-overhaul/walk/';
const meta = JSON.parse(readFileSync(R + 'village.json', 'utf8'));
const glb = new Uint8Array(readFileSync(R + 'village.glb'));
// ---- copies of village.js's pure functions (parseVillageGlb, villageLevel, cellDistance, villageGroups, groupLevel) ----
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function parseVillageGlb(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLen = dv.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));
  const bin = bytes.subarray(20 + jsonLen + 8);
  const read = (a) => {
    if (a === undefined) return null;
    const acc = doc.accessors[a], view = doc.bufferViews[acc.bufferView], T = TYPES[acc.componentType], w = WIDTH[acc.type];
    const eb = w * T.BYTES_PER_ELEMENT, stride = view.byteStride || eb, start = (view.byteOffset || 0) + (acc.byteOffset || 0);
    const out = new T(acc.count * w), dst = new Uint8Array(out.buffer);
    if (stride === eb) dst.set(bin.subarray(start, start + acc.count * eb));
    else for (let e = 0, s = start, d = 0; e < acc.count; e++, s += stride) for (let b = 0; b < eb; b++) dst[d++] = bin[s + b];
    return out;
  };
  const out = new Map();
  for (const node of doc.nodes || []) {
    if (node.mesh === undefined) continue;
    const p = doc.meshes[node.mesh].primitives[0];
    out.set(node.name, { position: read(p.attributes.POSITION), index: read(p.indices), translation: node.translation || [0, 0, 0], scale: node.scale || [1, 1, 1] });
  }
  return out;
}
function villageLevel(d, far, now, hysteresis = 0) {
  if (now >= 0 && now < far.length) { const lo = now > 0 ? far[now - 1] * (1 - hysteresis) : -Infinity, hi = far[now] * (1 + hysteresis); if (d >= lo && d < hi) return now; }
  for (let l = 0; l < far.length; l++) if (d < far[l]) return l;
  return -1;
}
function cellDistance(x, y, z, c) {
  const dx = Math.max(c.lo[0] - x, 0, x - c.hi[0]), dy = Math.max(c.lo[1] - y, 0, y - c.hi[1]), dz = Math.max(c.lo[2] - z, 0, z - c.hi[2]);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
function villageGroups(cells, n) {
  const by = new Map();
  cells.forEach((c, i) => { const [a, b] = c.key.split('_').map(Number); const k = `${Math.floor(a / n)}_${Math.floor(b / n)}`; if (!by.has(k)) by.set(k, []); by.get(k).push(i); });
  return [...by.values()];
}
function groupLevel(members, from) {
  if (members.length < 2) return -1;
  let l = Infinity;
  for (const c of members) { if (c.raw < from) return -1; if (c.raw < l) l = c.raw; }
  return l;
}
// ---- the pack's meshes in the model's frame ----
const NL = meta.lodFar.length, far = meta.lodFar, FROM = 1, P = meta.place, cy = Math.cos(P.yaw), sy = Math.sin(P.yaw);
const meshes = parseVillageGlb(glb), posCache = new Map();
function pos(name) {
  let p = posCache.get(name);
  if (!p) { const m = meshes.get(name), n = m.position.length / 3; p = new Float64Array(n * 3); for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) p[i * 3 + a] = m.position[i * 3 + a] * m.scale[a] + m.translation[a]; posCache.set(name, p); }
  return p;
}
function boxSphere(arrs) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const a of arrs) for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { const v = a[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
  let r2 = 0;
  for (const a of arrs) for (let i = 0; i < a.length; i += 3) { const dx = a[i] - c[0], dy = a[i + 1] - c[1], dz = a[i + 2] - c[2], d = dx * dx + dy * dy + dz * dz; if (d > r2) r2 = d; }
  return { c, r: Math.sqrt(r2), lo, hi };
}
function current() {
  return meta.cells.map((c) => ({ key: c.key, name: c.name, lo: c.lo, hi: c.hi, lods: c.lods.map((t, l) => {
    const name = `${c.name}__lod${l}`, m = t ? meshes.get(name) : null;
    if (!m) return null;
    const p = pos(name);
    return { tris: m.index.length / 3, verts: m.position.length / 3, pts: [p], sphere: boxSphere([p]) };
  }) }));
}
function clipHalf(poly, axis, v, sgn) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = sgn * (a[axis] - v), db = sgn * (b[axis] - v);
    if (da >= 0) out.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
  }
  return out;
}
function polyArea(p) {
  let s = 0;
  for (let i = 1; i + 1 < p.length; i++) {
    const ux = p[i][0] - p[0][0], uy = p[i][1] - p[0][1], uz = p[i][2] - p[0][2], vx = p[i + 1][0] - p[0][0], vy = p[i + 1][1] - p[0][1], vz = p[i + 1][2] - p[0][2];
    s += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  return s;
}
/** The shipped meshes re-cut at a grid of S m in the model's plan: triangles straddling a line are split (convex clipping, fan). */
function recut(S, L = 0) {
  const map = new Map(), st = { orig: [0, 0, 0, 0], split: [0, 0, 0, 0], tris: [0, 0, 0, 0], pieceVerts: [0, 0, 0, 0] };
  const get = (a, b) => { const k = `${a}_${b}`; let c = map.get(k); if (!c) { c = { key: k, name: `r${S}_${k}`, lv: Array.from({ length: NL }, () => ({ ids: new Set(), extra: 0, tris: 0, pts: [] })) }; map.set(k, c); } return c; };
  let gid = 0;
  meta.cells.forEach((c) => {
    for (let l = 0; l < NL; l++) {
      const name = `${c.name}__lod${l}`, m = c.lods[l] ? meshes.get(name) : null;
      if (!m) continue;
      const p = pos(name), idx = m.index, base = gid; gid += m.position.length / 3;
      for (let t = 0; t < idx.length; t += 3) {
        st.orig[l]++;
        const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
        const x0 = p[i0 * 3], y0 = p[i0 * 3 + 1], z0 = p[i0 * 3 + 2], x1 = p[i1 * 3], y1 = p[i1 * 3 + 1], z1 = p[i1 * 3 + 2], x2 = p[i2 * 3], y2 = p[i2 * 3 + 1], z2 = p[i2 * 3 + 2];
        const minx = Math.min(x0, x1, x2), maxx = Math.max(x0, x1, x2), minz = Math.min(z0, z1, z2), maxz = Math.max(z0, z1, z2);
        const ix0 = Math.floor(minx / S + 1e-9), ix1 = Math.max(ix0, Math.floor(maxx / S - 1e-9)), iz0 = Math.floor(minz / S + 1e-9), iz1 = Math.max(iz0, Math.floor(maxz / S - 1e-9));
        if (L > 0 && Math.max(maxx - minx, maxz - minz) <= L && !(ix0 === ix1 && iz0 === iz1)) {
          const a = Math.floor((x0 + x1 + x2) / 3 / S), b = Math.floor((z0 + z1 + z2) / 3 / S), Lv = get(a, b).lv[l];
          Lv.ids.add(base + i0); Lv.ids.add(base + i1); Lv.ids.add(base + i2); Lv.tris++; st.tris[l]++; Lv.pts.push(x0, y0, z0, x1, y1, z1, x2, y2, z2); continue;
        }
        if (ix0 === ix1 && iz0 === iz1) { const L = get(ix0, iz0).lv[l]; L.ids.add(base + i0); L.ids.add(base + i1); L.ids.add(base + i2); L.tris++; st.tris[l]++; L.pts.push(x0, y0, z0, x1, y1, z1, x2, y2, z2); continue; }
        st.split[l]++;
        const poly = [[x0, y0, z0], [x1, y1, z1], [x2, y2, z2]];
        for (let a = ix0; a <= ix1; a++) {
          const pa = clipHalf(clipHalf(poly, 0, a * S, 1), 0, (a + 1) * S, -1);
          if (pa.length < 3) continue;
          for (let b = iz0; b <= iz1; b++) {
            const pb = clipHalf(clipHalf(pa, 2, b * S, 1), 2, (b + 1) * S, -1);
            if (pb.length < 3 || polyArea(pb) < 1e-9) continue;
            const L = get(a, b).lv[l];
            L.extra += pb.length; L.tris += pb.length - 2; st.tris[l] += pb.length - 2; st.pieceVerts[l] += pb.length;
            for (const q of pb) L.pts.push(q[0], q[1], q[2]);
          }
        }
      }
    }
  });
  const cells = [...map.values()].map((c) => {
    const lods = c.lv.map((L) => (L.tris ? { tris: L.tris, verts: L.ids.size + L.extra, pts: [L.pts], sphere: boxSphere([L.pts]) } : null));
    const ref = lods.find(Boolean);
    return { key: c.key, name: c.name, lo: ref ? (lods[0] || ref).sphere.lo.map((v) => Math.floor(v * 100) / 100) : [0, 0, 0], hi: ref ? (lods[0] || ref).sphere.hi.map((v) => Math.ceil(v * 100) / 100) : [0, 0, 0], lods };
  });
  return { cells, st };
}
function buildGroups(cells, n) {
  return villageGroups(cells, n).map((g) => {
    const members = g.map((i) => cells[i]), lods = new Array(NL).fill(null);
    if (members.length > 1) for (let l = FROM; l < NL; l++) {
      const parts = members.filter((c) => c.lods[l]);
      if (parts.length < 2) continue;
      const pts = parts.flatMap((c) => c.lods[l].pts);
      lods[l] = { tris: parts.reduce((s, c) => s + c.lods[l].tris, 0), verts: parts.reduce((s, c) => s + c.lods[l].verts, 0), pts, sphere: boxSphere(pts) };
    }
    return { members, lods, whole: lods.some(Boolean) };
  });
}
function totals(cells, groups) {
  const z = () => ({ meshes: 0, tris: 0, verts: 0, bytes: 0 }), a = z(), g = z();
  const add = (o, m) => { o.meshes++; o.tris += m.tris; o.verts += m.verts; o.bytes += m.verts * 17 + m.tris * 3 * (m.verts > 65535 ? 4 : 2); };
  for (const c of cells) for (const m of c.lods) if (m) add(a, m);
  for (const gr of groups) for (const m of gr.lods) if (m) add(g, m);
  return { a, g };
}
// ---- views ----
const wj = JSON.parse(readFileSync(W + 'walk-ta_koro-toaku.json', 'utf8')).plan, wb = readFileSync(W + 'walk-ta_koro-toaku.bin'), wa = new Int16Array(Uint8Array.from(wb).buffer);
const floorAt = (x, z) => { const i = Math.round((x - wj.x0) / wj.lattice), k = Math.round((z - wj.z0) / wj.lattice), top = wa[(k * wj.nx + i) * 2]; return top === -32768 ? 0.2 : top / 100 - wj.y; };
const toWorld = (x, y, z) => new THREE.Vector3(P.at[0] + x * cy + z * sy, y + P.y, P.at[1] - x * sy + z * cy);
const frustumOf = (cam) => { cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); const f = new THREE.Frustum(); f.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); return f; };
const SUN = [25, 42, 75];
function mkView(name, viewer, eyeW, tgtW) {
  const cam = new THREE.PerspectiveCamera(58, 1027 / 642, 0.4, 9500); cam.position.copy(eyeW); cam.lookAt(tgtW);
  const focus = toWorld(...viewer), h = Math.hypot(0.67, 0.31);
  const shadows = SUN.map((el) => {
    const e = (el * Math.PI) / 180, dir = new THREE.Vector3(Math.cos(e) * (-0.67 / h), Math.sin(e), Math.cos(e) * (0.31 / h));
    const sc = new THREE.OrthographicCamera(-30, 30, 30, -30, 1, 240); sc.position.copy(focus).addScaledVector(dir, 120); sc.lookAt(focus);
    return frustumOf(sc);
  });
  return { name, viewer, frustum: frustumOf(cam), shadows };
}
function chase(name, pl, look) {
  const y = floorAt(pl[0], pl[1]), dx = look[0] - pl[0], dz = look[1] - pl[1], n = Math.hypot(dx, dz), fx = dx / n, fz = dz / n;
  return mkView(name, [pl[0], y, pl[1]], toWorld(pl[0] - fx * 9.5, y + 4.6, pl[1] - fz * 9.5), toWorld(pl[0], y + 2.2, pl[1]));
}
const beachEye = new THREE.Vector3(936, 14, -135), bdx = beachEye.x - P.at[0], bdz = beachEye.z - P.at[1];
const views = [chase('court', [5, 20], [0, -30]), chase('gate', [22, 84], [22, 50]), chase('bridge', [22, 110], [22, 60]),
  mkView('beach', [bdx * cy - bdz * sy, 3.5 - P.y, bdx * sy + bdz * cy], beachEye, new THREE.Vector3(858.4, 34, 103.6))];
console.log('floor y (model) under the players:', views.slice(0, 3).map((v) => `${v.name} ${v.viewer[1].toFixed(2)}`).join(', '));
const inFrustum = (f, s) => f.intersectsSphere(new THREE.Sphere(toWorld(s.c[0], s.c[1], s.c[2]), s.r));
function simulate(cells, groups, view) {
  const [vx, vy, vz] = view.viewer;
  for (const c of cells) c.raw = villageLevel(cellDistance(vx, vy, vz, c), far, -1, 0);
  const main = { d: 0, t: 0, v: 0 }, pre = { d: 0, t: 0 }, casters = [];
  const draw = (m, isCell, level) => { pre.d++; pre.t += m.tris; if (inFrustum(view.frustum, m.sphere)) { main.d++; main.t += m.tris; main.v += m.verts; } if (isCell && level === 0) casters.push(m); };
  for (const g of groups) {
    let w = g.whole ? groupLevel(g.members, FROM) : -1;
    if (w >= 0 && !g.lods[w]) w = -1;
    if (w >= 0) draw(g.lods[w], false, w);
    for (const c of g.members) { let l = w >= 0 ? -1 : c.raw; while (l >= 0 && !c.lods[l]) l = l + 1 < NL ? l + 1 : -1; if (l >= 0) draw(c.lods[l], true, l); }
  }
  const shadow = view.shadows.map((f) => { const s = { d: 0, t: 0, v: 0 }; for (const m of casters) if (inFrustum(f, m.sphere)) { s.d++; s.t += m.tris; s.v += m.verts; } return s; });
  return { main, pre, shadow, casters: casters.length };
}
const f0 = (n) => Math.round(n).toLocaleString('en-US');
const cur = current();
const configs = [{ name: 'CURRENT 32 m + 2x2 groups (as shipped)', cells: cur, groups: buildGroups(cur, 2) }];
const ext0 = (cells) => cells.map((c) => Math.max(c.hi[0] - c.lo[0], c.hi[2] - c.lo[2])).sort((a, b) => a - b);
{ const e = ext0(cur); console.log(`current: LOD0 box horizontal extent median ${e[e.length >> 1].toFixed(0)} m, max ${e[e.length - 1].toFixed(0)} m`); }
for (const [S, L] of [[32, 8], [32, 16], [24, 8], [24, 16], [16, 8]]) {
  const r = recut(S, L), e = ext0(r.cells);
  console.log(`targeted: grid ${S} m, only triangles wider than ${L} m split, the rest whole to the cell of their centroid: cells ${r.cells.length}; split tris per level ${r.st.split.map(f0).join(' / ')}; triangles after ${r.st.tris.map(f0).join(' / ')} (shipped 154,437 / 77,337 / 34,326 / 18,526); vertices after ${[0, 1, 2, 3].map((l) => f0(r.cells.reduce((s, c) => s + (c.lods[l] ? c.lods[l].verts : 0), 0))).join(' / ')} (shipped 262,742 / 138,088 / 64,154 / 34,031); LOD0 box extent median ${e[e.length >> 1].toFixed(0)} max ${e[e.length - 1].toFixed(0)} m, cells wider than ${S * 1.5} m: ${e.filter((v) => v > S * 1.5).length}`);
  configs.push({ name: `TARGETED grid ${S} split>${L}m (no group)`, cells: r.cells, groups: buildGroups(r.cells, 1) });
  configs.push({ name: `TARGETED grid ${S} split>${L}m + 2x2 groups`, cells: r.cells, groups: buildGroups(r.cells, 2) });
}
for (const cfg of configs) {
  const T = totals(cfg.cells, cfg.groups);
  console.log(`\n== ${cfg.name}: cells ${cfg.cells.length}; cell meshes ${T.a.meshes} (${f0(T.a.tris)} tris, ${f0(T.a.verts)} verts); group meshes ${T.g.meshes}; resident ${((T.a.bytes + T.g.bytes) / 1e6).toFixed(2)} MB`);
  for (const v of views) {
    const s = simulate(cfg.cells, cfg.groups, v);
    console.log(`  ${v.name.padEnd(6)} MAIN draws ${String(s.main.d).padStart(3)} tris ${f0(s.main.t).padStart(8)} verts ${f0(s.main.v).padStart(8)} | SHADOW(42deg) draws ${String(s.shadow[1].d).padStart(3)} tris ${f0(s.shadow[1].t).padStart(8)} verts ${f0(s.shadow[1].v).padStart(8)} | shadow tris 25deg ${f0(s.shadow[0].t)} 75deg ${f0(s.shadow[2].t)}`);
  }
}
