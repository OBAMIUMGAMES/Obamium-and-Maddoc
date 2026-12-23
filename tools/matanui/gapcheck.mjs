// GAPS AND SEAMS in a village, any of them: from every place a body can stand (and from where a camera hangs over it) it looks
// every way at what the finished game draws there, at its finest level, and tells what shows that should not.
//
//   node tools/matanui/gapcheck.mjs --site=ko_koro            a village of island.json (ta_koro, ga_koro, po_koro, ko_koro, le_koro, kini_nui)
//   node tools/matanui/gapcheck.mjs --site=onu_koro           Onu-Koro and its tunnels (a map of its own); --at=x,z --radius=r for a part of it
//   node tools/matanui/gapcheck.mjs --landmark=kini_temple    one landmark of landmarks.json where it stands
//   node tools/matanui/gapcheck.mjs --all                     every village, one after the other: its count and its three worst places
//     [--step=3]    m between the places it looks from          [--rays=220]  how many ways it looks from each
//     [--fine=0.1]  m between the points of the search for slits (0: none)
//     [--at=x,z --radius=r]  only there      [--skip=regex]  materials left out      [--list=4]  places told for each kind
//     [--only=back|under|slit]     [--json=file]     [--workers=4]
//
//   back    the back of a surface is what is seen first: the game draws no backs, so one looks through it at whatever is behind
//           (left out where a face stands within 1.5 m behind it)
//   under   something that lies under a floor's sheet is seen from above that floor: the floor has a hole or stops short
//   slit    a floor drops away and comes back within 0.6 m: a seam that gapes
//
// A line a place: how many looks met it, where it is (world x, y, z, and in its piece's own frame, Blender's x, y, z), from where.
// It looks only from where a body can get to on foot (the largest company of standing places joined by steps it can take), so the
// far side of a cliff or the inside of a glacier is not told.
// Observations only: a grating, a plank bridge and the open top of an icicle are told too; whether one is a fault is for the eye.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const here = dirname(fileURLToPath(import.meta.url)), A = resolve(here, '../../assets/world');
const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const SKIP = new RegExp(flags.skip || '_solid$|(_|^)(fall|beam|glow|halo|water|flame)$|needle|leaf|leaves|foliage|frond|vine|cloth|flag|banner|rope|icicle|grass|lily', 'i');

// ---- what is drawn, as triangles of the world
async function gather() {
  const { decodeWorld } = await import('../../src/js/world/worldData.js');
  const { Ground } = await import('../../src/js/world/ground.js');
  const { CONFIG } = await import('../../src/js/config.js');
  const { parseLandmark, drawnParts } = await import('../../src/js/world/landmarksData.js');
  const { parseKit } = await import('../../src/js/world/propsData.js');
  const tris = [], own = [], names = [];
  let lo = [1e9, 1e9], hi = [-1e9, -1e9];
  const add = (name, position, index, p) => {
    const k = p.s || 1, c = Math.cos(p.yaw || 0) * k, s = Math.sin(p.yaw || 0) * k, id = names.length;
    names.push({ name, p });
    const at = (i) => { const x = position[i * 3], y = position[i * 3 + 1], z = position[i * 3 + 2]; return [p.x + x * c + z * s, p.y + y * k, p.z - x * s + z * c]; };
    for (let j = 0; j < index.length; j += 3) { tris.push(...at(index[j]), ...at(index[j + 1]), ...at(index[j + 2])); own.push(id); }
  };
  let centre, radius;
  if (flags.site === 'onu_koro' || flags.site === 'onu') {
    const { parseGeo } = await import('../../src/js/world/underworld.js');
    const { unzlibSync } = await import('three/examples/jsm/libs/fflate.module.js');
    const meta = JSON.parse(readFileSync(`${A}/onu/onu.json`, 'utf8')), raw = new Uint8Array(readFileSync(`${A}/onu/geo.bin`));
    const bytes = raw[0] === 0x78 ? unzlibSync(raw) : raw;
    for (const g of parseGeo(bytes, meta.underground.geo)) if (g.level === 0 && !SKIP.test(g.material)) add(`${g.material} ${g.cell.join(',')}`, g.geometry.attributes.position.array, g.geometry.index.array, { x: 0, y: 0, z: 0 });
    centre = [0, 0]; radius = 64;
  } else {
    const dir = `${A}/matanui`, meta = JSON.parse(readFileSync(`${dir}/island.json`, 'utf8')), file = (n) => new Uint8Array(readFileSync(`${dir}/${n}.bin`));
    const ground = new Ground(decodeWorld(meta, { height: file('height'), mat: file('mat'), fluid: file('fluid'), fluidh: file('fluidh'), regions: file('regions'), sky: file('sky') }), CONFIG.matanui.ground);
    const list = JSON.parse(readFileSync(`${A}/landmarks/landmarks.json`, 'utf8')).landmarks, site = meta.structures.sites.find((s) => s.id === flags.site);
    const kits = new Map(), parts = new Map();
    const partsOf = (m) => {
      if (parts.has(m)) return parts.get(m);
      const [kit, id] = m.split('/');
      let q = [];
      if (kit === 'lm') q = [...drawnParts(parseLandmark(new Uint8Array(readFileSync(`${A}/landmarks/${id}.glb`))))].filter(([, e]) => e.lods[0]).map(([material, e]) => ({ material, ...e.lods[0] }));
      else { if (!kits.has(kit)) kits.set(kit, parseKit(new Uint8Array(readFileSync(`${A}/kits/${kit}.glb`)))); q = kits.get(kit).get(id)?.lods[0] || []; }
      q = q.filter((e) => !SKIP.test(e.material));
      parts.set(m, q);
      return q;
    };
    let put;
    if (flags.landmark) {
      const l = list.find((q) => q.id === flags.landmark);
      if (!l || !l.at) throw new Error(`no landmark ${flags.landmark} with a place of its own`);
      put = [{ m: `lm/${l.id}`, x: l.at[0], y: l.at[1], z: l.at[2], yaw: l.yaw }];
    } else {
      if (!site) throw new Error(`--site= one of: ${meta.structures.sites.map((s) => s.id).join(', ')}, onu_koro`);
      put = [...site.pieces, ...list.filter((l) => l.at && Math.hypot(l.at[0] - site.at[0], l.at[2] - site.at[1]) < site.radius).map((l) => ({ m: `lm/${l.id}`, x: l.at[0], y: l.at[1], z: l.at[2], yaw: l.yaw }))];
    }
    put.forEach((p, i) => { for (const e of partsOf(p.m)) add(`${p.m.replace('lm/', '')}#${i} ${e.material}`, e.position, e.index, p); });
    centre = site ? site.at : [put[0].x, put[0].z]; radius = site ? site.radius : 90;
    for (let i = 0; i < tris.length; i += 3) { lo = [Math.min(lo[0], tris[i]), Math.min(lo[1], tris[i + 2])]; hi = [Math.max(hi[0], tris[i]), Math.max(hi[1], tris[i + 2])]; }
    const c = 2, id = names.length, h = (x, z) => ground.terrain(x, z);
    names.push({ name: 'the island\'s ground', p: { x: 0, y: 0, z: 0 } });
    for (let x = lo[0] - 20; x < hi[0] + 20; x += c) for (let z = lo[1] - 20; z < hi[1] + 20; z += c) {
      const a = [x, h(x, z), z], b = [x + c, h(x + c, z), z], d = [x, h(x, z + c), z + c], e = [x + c, h(x + c, z + c), z + c];
      tris.push(...a, ...d, ...e, ...a, ...e, ...b); own.push(id, id);
    }
  }
  if (flags.at) centre = flags.at.split(',').map(Number);
  if (flags.radius) radius = Number(flags.radius);
  return { tris, own, names, centre, radius };
}

// ---- a tree of boxes over them
function build(tris) {
  const n = tris.length / 9, T = new Float32Array(new SharedArrayBuffer(tris.length * 4)), id = new Uint32Array(new SharedArrayBuffer(n * 4));
  T.set(tris);
  const C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { id[i] = i; for (let a = 0; a < 3; a++) C[i * 3 + a] = (T[i * 9 + a] + T[i * 9 + 3 + a] + T[i * 9 + 6 + a]) / 3; }
  const box = new Float32Array(new SharedArrayBuffer(n * 2 * 6 * 4)), node = new Int32Array(new SharedArrayBuffer(n * 2 * 2 * 4));     // (node: first child or ~first triangle, count)
  let used = 1;
  const todo = [[0, 0, n]];
  while (todo.length) {
    const [k, a, b] = todo.pop(), B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], M = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = a; i < b; i++) for (let v = 0; v < 3; v++) {
      for (let c = 0; c < 3; c++) { const q = T[id[i] * 9 + v * 3 + c]; if (q < B[c]) B[c] = q; if (q > B[c + 3]) B[c + 3] = q; }
      const q = C[id[i] * 3 + v]; if (q < M[v]) M[v] = q; if (q > M[v + 3]) M[v + 3] = q;
    }
    box.set(B, k * 6);
    if (b - a <= 4) { node[k * 2] = ~a; node[k * 2 + 1] = b - a; continue; }
    const s = [0, 1, 2].map((c) => M[c + 3] - M[c]), ax = s.indexOf(Math.max(...s)), at = (M[ax] + M[ax + 3]) / 2;
    let i = a, j = b - 1;
    while (i <= j) { if (C[id[i] * 3 + ax] < at) i++; else { const t = id[i]; id[i] = id[j]; id[j--] = t; } }
    if (i === a || i === b) i = (a + b) >> 1;
    node[k * 2] = used; node[k * 2 + 1] = 0;
    todo.push([used, a, i], [used + 1, i, b]);
    used += 2;
  }
  return { T, id, box, node };
}

const stack = new Int32Array(256);
/** The first triangle a ray meets: [its number, how far] (hit: reused). */
function cast({ T, id, box, node }, ox, oy, oz, dx, dy, dz, far, hit) {
  let best = far, who = -1, top = 0;
  const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
  stack[top++] = 0;
  while (top) {
    const k = stack[--top], b = k * 6;
    let a0 = (box[b] - ox) * ix, a1 = (box[b + 3] - ox) * ix, lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    a0 = (box[b + 1] - oy) * iy; a1 = (box[b + 4] - oy) * iy; lo = Math.max(lo, Math.min(a0, a1)); hi = Math.min(hi, Math.max(a0, a1));
    a0 = (box[b + 2] - oz) * iz; a1 = (box[b + 5] - oz) * iz; lo = Math.max(lo, Math.min(a0, a1)); hi = Math.min(hi, Math.max(a0, a1));
    if (hi < Math.max(lo, 0) - 1e-4 || lo > best) continue;
    const n = node[k * 2];
    if (n >= 0) { stack[top++] = n; stack[top++] = n + 1; continue; }
    for (let i = ~n, e = i + node[k * 2 + 1]; i < e; i++) {
      const t = id[i] * 9, ax = T[t], ay = T[t + 1], az = T[t + 2], ux = T[t + 3] - ax, uy = T[t + 4] - ay, uz = T[t + 5] - az, vx = T[t + 6] - ax, vy = T[t + 7] - ay, vz = T[t + 8] - az;
      const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz;
      if (Math.abs(det) < 1e-10) continue;
      const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) / det;
      if (u < -1e-5 || u > 1.00001) continue;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < -1e-5 || u + v > 1.00001) continue;
      const d = (vx * qx + vy * qy + vz * qz) / det;
      if (d > 1e-4 && d < best) { best = d; who = id[i]; }
    }
  }
  hit[0] = who; hit[1] = best;
  return who;
}
/** Which way a triangle faces along a direction (> 0: its back is met), its normal's height beside it. */
function facing(T, i, dx, dy, dz, out) {
  const t = i * 9, ux = T[t + 3] - T[t], uy = T[t + 4] - T[t + 1], uz = T[t + 5] - T[t + 2], vx = T[t + 6] - T[t], vy = T[t + 7] - T[t + 1], vz = T[t + 8] - T[t + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
  out[0] = (nx * dx + ny * dy + nz * dz) / l; out[1] = ny / l;
  return out[0];
}

/** The heights a body can stand at over a place: a surface that faces up, open air over it (`roofed`: or a cavern's roof, and never over it). */
function stands(tree, top, roofed, x, z) {
  const { T } = tree, hit = [0, 0], f = [0, 0], out = [];
  for (let y = top + 5, k = 0; k < 24; k++) {
    const i = cast(tree, x, y, z, 0, -1, 0, 1e4, hit);
    if (i < 0) break;
    y -= hit[1] + 0.02;
    if (facing(T, i, 0, -1, 0, f) > 0 || f[1] < 0.6) continue;
    const h = y + 0.02, j = cast(tree, x, h + 0.05, z, 0, 1, 0, 400, hit);
    if (j < 0 && roofed) continue;
    if (j >= 0 && (hit[1] < 2 || facing(T, j, 0, 1, 0, f) > 0)) continue;          // (no room, or inside of something)
    out.push(h);
  }
  return out;
}

const WALK = 1.5;
/** Every place one can get to: from standing place to standing place with nothing between them, the largest such company of them (what
 *  lies apart is the inside of something: under a terrace, behind a cliff's face). By column, `i,k` → heights. */
function reachable({ tree, centre, radius, top, roofed }) {
  const n = Math.ceil(radius / WALK), at = new Map(), all = [], hit = [0, 0];
  for (let i = -n; i <= n; i++) for (let k = -n; k <= n; k++) {
    if (Math.hypot(i, k) * WALK > radius) continue;
    const x = centre[0] + i * WALK + 0.021, z = centre[1] + k * WALK + 0.017;
    at.set(`${i},${k}`, stands(tree, top, roofed, x, z).map((h) => { const s = { i, k, x, z, h, of: -1 }; all.push(s); return s; }));
  }
  const size = [];
  for (const s0 of all) {
    if (s0.of >= 0) continue;
    const id = size.length, todo = [s0];
    size.push(0); s0.of = id;
    while (todo.length) {
      const a = todo.pop();
      size[id]++;
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) for (const b of at.get(`${a.i + di},${a.k + dk}`) || []) {
        if (b.of >= 0 || Math.abs(b.h - a.h) > 12) continue;
        const y = Math.max(a.h, b.h) + 1.2, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
        if (y - a.h > 1.3 && cast(tree, a.x, a.h + 1.2, a.z, 0, 1, 0, y - a.h - 1.2, hit) >= 0) continue;
        if (y - b.h > 1.3 && cast(tree, b.x, b.h + 1.2, b.z, 0, 1, 0, y - b.h - 1.2, hit) >= 0) continue;
        if (cast(tree, a.x, y, a.z, dx / l, 0, dz / l, l, hit) >= 0 || cast(tree, b.x, y, b.z, -dx / l, 0, -dz / l, l, hit) >= 0) continue;
        b.of = id; todo.push(b);
      }
    }
  }
  const big = size.indexOf(Math.max(...size));
  return { places: all.filter((s) => s.of === big).map((s) => [s.i, s.k, s.h]), apart: all.length - size[big] };
}

function search({ places, tree, own, centre, radius, part, of, step, rays, fine, only }) {
  const { T } = tree, hit = [0, 0], f = [0, 0], seen = new Map(), want = (k) => !only || only === k;
  const note = (why, i, q, e, d, more = 0) => {
    const key = `${why}|${own[i]}|${q.map((v) => Math.round(v / 1.5)).join(',')}`, s = seen.get(key) || { why, own: own[i], n: 0, dist: 1e9, more: 0 };
    s.n++; s.more = Math.max(s.more, more);
    if (d < s.dist) { s.at = q; s.from = e; s.dist = d; }
    seen.set(key, s);
  };
  const dirs = [], g = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < rays; k++) { const y = 0.6 - 1.58 * (k + 0.5) / rays, c = Math.sqrt(Math.max(0, 1 - y * y)); dirs.push([c * Math.cos(g * k), y, c * Math.sin(g * k)]); }
  const every = Math.max(1, Math.round(step / WALK));
  let inside = 0, eyes = 0, spots = 0;
  if (want('back') || want('under')) for (const [i, k, h] of places) {
    if (i % every || k % every || (((i / every) * 7 + (k / every) * 13) % of + of) % of !== part) continue;
    const x = centre[0] + i * WALK + 0.021, z = centre[1] + k * WALK + 0.017;
    for (const up of [1.7, 4.6]) {
      if (cast(tree, x, h + 0.05, z, 0, 1, 0, up + 0.3, hit) >= 0) continue;
      const held = [];
      let near = 0;
      for (const [dx, dy, dz] of dirs) {
        const y = h + up, w = cast(tree, x, y, z, dx, dy, dz, 80, hit);
        if (w < 0) continue;
        const d = hit[1], q = [x + dx * d, y + dy * d, z + dz * d];
        if (facing(T, w, dx, dy, dz, f) > 0.02) {
          if (d < 6) near++;
          let e = d, v = w;                                           // (no harm where a face stands close behind it: that is what one sees)
          for (let n = 0; n < 6 && v >= 0 && facing(T, v, dx, dy, dz, f) > 0; n++) { v = cast(tree, x + dx * (e + 0.002), y + dy * (e + 0.002), z + dz * (e + 0.002), dx, dy, dz, 80, hit); e += hit[1] + 0.002; }
          if (v < 0 || e - d > 1.5) held.push(['back', w, q, d]);
          continue;
        }
        if (dy > -0.05 || !want('under')) continue;
        const o = cast(tree, q[0] - dx * 0.02, q[1] + 0.03, q[2] - dz * 0.02, 0, 1, 0, 30, hit);
        if (o >= 0 && hit[1] > 0.3 && facing(T, o, 0, 1, 0, f) > 0.7 && q[1] + hit[1] < h + 0.3) held.push(['under', w, q, d]);
      }
      if (near > dirs.length * 0.12) { inside++; continue; }          // (the place is inside of something: backs all round it)
      eyes++;
      for (const [why, w, q, d] of held) if (want(why)) note(why, w, q, [x, h + up, z], d);
    }
  }
  if (fine && want('slit')) {
    const N = Math.round(WALK / fine) + 1, W = Math.ceil(0.6 / fine);
    for (const [i, k, h] of places) {
      if (((i * 7 + k * 13) % of + of) % of !== part) continue;
      const x = centre[0] + i * WALK + 0.021, z = centre[1] + k * WALK + 0.017;
      for (const [ax, az] of [[1, 0], [0, 1]]) {
        spots++;
        let low = -1, y0 = h, deep = 0, w = -1, q = null;
        for (let j = 1; j < N + W; j++) {
          const X = x + ax * j * fine, Z = z + az * j * fine, c = cast(tree, X, y0 + 1, Z, 0, -1, 0, 60, hit), y = c < 0 ? -1e9 : y0 + 1 - hit[1];
          const good = c >= 0 && facing(T, c, 0, -1, 0, f) < 0 && Math.abs(y - y0) < 0.2 && f[1] > 0.5;
          if (good) {
            if (low > 0 && j - low <= W) note('slit', w, q, [x, h, z], (j - low) * fine, deep);
            low = -1; deep = 0; y0 = y;
            if (j >= N) break;
          } else {
            if (c >= 0 && y > y0) break;                               // (a wall, a step up)
            if (low < 0) { low = j; w = c < 0 ? 0 : c; q = [X, c < 0 ? y0 - 60 : y, Z]; }
            deep = Math.max(deep, y0 - Math.max(y, y0 - 60));
            if (j - low > W) break;
          }
        }
      }
    }
  }
  return { eyes, inside, spots, seen: [...seen.values()] };
}

if (!isMainThread) {
  parentPort.postMessage(search(workerData));
} else if (flags.all) {
  const { spawnSync } = await import('node:child_process');
  const sites = JSON.parse(readFileSync(resolve(A, 'matanui/island.json'), 'utf8')).structures.sites.map((s) => s.id || s.key);
  for (const site of [...new Set([...sites.filter((s) => /_koro$|^kini/.test(s)), 'onu_koro'])]) {
    const r = spawnSync(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), `--site=${site}`, '--list=1', ...process.argv.slice(2).filter((a) => a !== '--all')], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const l = r.stdout.trim().split('\n');
    console.log(r.status ? `${site}: ${r.stderr.trim().split('\n').slice(-3).join(' ')}` : [l[0], ...l.slice(1, 7), l.at(-1), ''].join('\n'));
  }
} else {
  const t0 = Date.now(), { tris, own, names, centre, radius } = await gather();
  const tree = build(tris), OWN = new Uint32Array(new SharedArrayBuffer(own.length * 4)), of = Number(flags.workers || 4);
  OWN.set(own);
  const say = `${flags.landmark || flags.site}: ${own.length} triangles of ${names.length} parts, within ${radius} m of ${centre.map((v) => v.toFixed(0)).join(', ')}`;
  let top = -1e9;
  for (let i = 1; i < tree.T.length; i += 3) top = Math.max(top, tree.T[i]);
  const { places, apart } = reachable({ tree, centre, radius, top, roofed: /^onu/.test(flags.site || '') });
  const got = await Promise.all(Array.from({ length: of }, (_, part) => new Promise((yes, no) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { places, tree, own: OWN, centre, radius, part, of, step: Number(flags.step || 3), rays: Number(flags.rays || 220), fine: Number(flags.fine ?? 0.1), only: flags.only } });
    w.on('message', yes); w.on('error', no);
  })));
  const all = got.flatMap((g) => g.seen).map((s) => {
    const { name, p } = names[s.own], c = Math.cos(p.yaw || 0), n = Math.sin(p.yaw || 0), x = s.at[0] - p.x, z = s.at[2] - p.z, k = p.s || 1;
    return { why: s.why, what: name, looks: s.n, at: s.at.map((v) => +v.toFixed(2)), own: [(x * c - z * n) / k, -(x * n + z * c) / k, (s.at[1] - p.y) / k].map((v) => +v.toFixed(2)), from: s.from.map((v) => +v.toFixed(2)), away: +s.dist.toFixed(2), deep: +s.more.toFixed(2) };
  });
  const by = new Map();
  for (const s of all) { const k = `${s.why}  ${s.what.replace(/#\d+/, '')}`; if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
  console.log(`${say}; ${places.length} places to stand on, ${apart} more shut off from them`);
  for (const [k, l] of [...by].sort((a, b) => b[1].reduce((s, q) => s + q.looks, 0) - a[1].reduce((s, q) => s + q.looks, 0))) {
    console.log(`${k}: ${l.length} places, ${l.reduce((s, q) => s + q.looks, 0)} looks`);
    for (const s of l.sort((a, b) => b.looks - a.looks).slice(0, Number(flags.list || 4))) console.log(`    ${String(s.looks).padStart(4)}  at ${s.at.join(', ')}  (own ${s.own.join(', ')})  ${s.why === 'slit' ? `${s.away} m wide, ${s.deep} deep` : `from ${s.from.join(', ')}, ${s.away} m`}`);
  }
  if (flags.json) writeFileSync(flags.json, JSON.stringify(all));
  const sum = (w) => all.filter((s) => s.why === w).length;
  console.log(`${got.reduce((s, g) => s + g.eyes, 0)} places looked from (${got.reduce((s, g) => s + g.inside, 0)} left out, inside of something): ${sum('back')} backs seen, ${sum('under')} places under a floor, ${sum('slit')} slits   (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
