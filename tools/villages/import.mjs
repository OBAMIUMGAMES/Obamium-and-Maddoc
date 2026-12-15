#!/usr/bin/env node
/**
 * THE VILLAGE IMPORT (tools/villages/README.md): a village's source GLB made into the game's village pack.
 *
 *   node tools/villages/import.mjs tools/villages/<id>.json [--src=<file.glb>] [--out=<dir>]
 *
 * Writes into the configuration's `out` directory:
 *   village.glb     what is drawn: the lit pieces cut into cells (`cell` m in the file's own plan), each cell at every
 *                   level of detail (`<cell>__lod<n>`, one primitive, material `village`: one draw a cell a level), and
 *                   the lava falls (`lavafalls__lod0`, material `lavafall`). Vertex colour: rgb the surface's tint (or a
 *                   plain surface's colour, or a glowing one's light), alpha its texture layer (`layerNames`; 254 plain,
 *                   255 glowing). The falls' own (lib/falls.mjs): texture coordinates in metres over `fallUv` (across
 *                   from a fall's middle line, down its surface from its lip), colour r which fall, g its share of the
 *                   way out to its side (0 its middle, 255 its edge).
 *   village.json    the placement, the cells (centre, radius, triangles a level), the emitters (flames, embers, smoke,
 *                   the falls' feet), the collision tiles' index, and the numbers the import report prints
 *   collision.bin   the collision tiles (int16 centimetres in the file's frame, -32768 empty): the ground's mounds (the
 *                   top of each column's lowest solid) and decks (every solid above that: its top and its bottom)
 *   footprint.json  for the terrain step (tools/matanui/01_terrain.py): on the island's 3 m grid about the village, how
 *                   low the ground must stay under it, how much of each sample it covers, and the shapes the ground
 *                   rises to round it (`terrain`: a bridgehead's headland, a ramp, the roots of its rocks)
 *
 * The file's frame is the source's own (metres, +y up); the game places the village by `place` (src/js/world/village.js).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { readSource } from './lib/source.mjs';
import { columnHits, columnWalls, columnLayers, groundTiles, overTiles } from './lib/columns.mjs';
import { closeHoles } from './lib/holes.mjs';
import { applyEdits } from './lib/edits.mjs';
import { fitFlight, rampOf, lowerHits, columnLowering } from './lib/ramps.mjs';
import { reshapeRock, carryAlong } from './lib/rocks.mjs';
import { refineFall, looseLayout, fallFoot } from './lib/falls.mjs';
import { decodeHeights } from '../../src/js/world/heightfield.js';

const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const args = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, '').split('=')));
const cfgPath = resolve(process.argv[2] || join(ROOT, 'tools/villages/ta_koro.json'));
const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
const SRC = resolve(ROOT, args.src || cfg.source);
const OUT = resolve(ROOT, args.out || cfg.out);
const t0 = Date.now();
const log = (...a) => console.log(...a);

await MeshoptSimplifier.ready;
const { parts, materials } = await readSource(SRC);
log(`${SRC}: ${parts.length} primitives, ${materials.length} materials`);

// ---- edits ------------------------------------------------------------------------------------------------------
// what the source gets wrong, put right before anything is made of it (lib/edits.mjs; tools/villages/README.md, "Edits")
// (an added box the collision's columns would catch only here and there is refused: `cell`)
for (const line of applyEdits(parts, cfg.edits, materials, { cell: cfg.collision?.cell })) log(line);

// ---- classes ------------------------------------------------------------------------------------------------
const rules = cfg.classes.map((r) => ({ ...r, re: new RegExp(r.match) }));
const LAYER = (name) => (name === 'plain' ? 254 : name === 'glow' ? 255 : cfg.layerNames.indexOf(name));
for (const p of parts) {
  const mat = materials[p.material] || { name: '?' };
  const rule = rules.find((r) => r.re.test(p.node));
  const byMat = cfg.materialClasses[mat.name];
  let cls = rule ? rule.class : 'arch';
  if (cls !== 'skip' && byMat) cls = byMat;
  p.cls = cls;
  p.solid = ['banner', 'flame', 'ember', 'smoke', 'lavafall', 'skip'].includes(cls) ? false : rule && rule.solid !== undefined ? rule.solid : cfg.solid.includes(cls);
  const ln = cfg.layers[mat.name];
  if (['rock', 'arch', 'brazier', 'prop', 'banner'].includes(cls) && ln === undefined) throw new Error(`${p.node}: material "${mat.name}" has no layer`);
  p.layer = ln === undefined ? -1 : LAYER(ln);
  p.mat = mat;
}
const count = (f) => parts.filter(f).reduce((a, p) => a + p.index.length / 3, 0);
const classes = {};
for (const p of parts) classes[p.cls] = (classes[p.cls] || 0) + p.index.length / 3;
log('triangles by class:', classes);

// ---- rocks ------------------------------------------------------------------------------------------------------
// the natural rock reshaped into weathered basalt before anything is made of it (lib/rocks.mjs; README, "Rocks"): the
// collision, the cells and the terrain's footprint all read the reshaped rock. Held still: a part's top within
// `keepTop` m (what is walked on), within `pin.near` m of architecture, within `pin.lava` m of a lava fall (its source).
// The parts a line's `carry` names ride on it (outcrops set into its face move with the face: lib/rocks.mjs carryAlong)
if (cfg.rocks) {
  const R = cfg.rocks, PIN = R.pin || {}, near = PIN.near ?? 1.5, lavaNear = PIN.lava ?? 3, fade = PIN.fade ?? 3, G = 1.5;
  const ease = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /** Points on the triangles of the parts `keep` picks, about every `step` m, hashed in cells of G m. */
  const sampled = (keep, step = 1) => {
    const grid = new Map(), put = (x, y, z) => { const k = `${Math.floor(x / G)},${Math.floor(y / G)},${Math.floor(z / G)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(x, y, z); };
    for (const p of parts.filter(keep)) {
      const P = p.position;
      for (let t = 0; t < p.index.length; t += 3) {
        const a = p.index[t] * 3, b = p.index[t + 1] * 3, c = p.index[t + 2] * 3;
        const l = Math.max(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]), Math.hypot(P[b] - P[c], P[b + 1] - P[c + 1], P[b + 2] - P[c + 2]), Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]));
        const n = Math.max(1, Math.ceil(l / step));
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
          const u = i / n, v = j / n, w = 1 - u - v;
          put(P[a] * w + P[b] * u + P[c] * v, P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, P[a + 2] * w + P[b + 2] * u + P[c + 2] * v);
        }
      }
    }
    return grid;
  };
  /** m from (x, y, z) to the nearest sampled point (capped at `cap`). */
  const nearest = (grid, x, y, z, cap) => {
    const r = Math.ceil(cap / G), cx = Math.floor(x / G), cy = Math.floor(y / G), cz = Math.floor(z / G);
    let best = cap * cap;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
      const list = grid.get(`${cx + i},${cy + j},${cz + k}`);
      if (list) for (let q = 0; q < list.length; q += 3) { const d = (list[q] - x) ** 2 + (list[q + 1] - y) ** 2 + (list[q + 2] - z) ** 2; if (d < best) best = d; }
    }
    return Math.sqrt(best);
  };
  const arch = sampled((p) => p.solid && p.cls !== 'rock'), falls = sampled((p) => p.cls === 'lavafall');
  const lavaY = (cfg.lavaLevel ?? 5.0) - cfg.place.y;
  // out of sight: under the island's ground as the terrain step last left it (the file's frame), by more than 0.5 m
  const isl = JSON.parse(readFileSync(join(ROOT, 'assets/world/matanui/island.json'), 'utf8'));
  const ih = decodeHeights(new Uint8Array(readFileSync(join(ROOT, 'assets/world/matanui/height.bin'))), isl.grid.nx, isl.grid.nz, isl.height.min, isl.height.step);
  const rc = Math.cos(cfg.place.yaw), rs = Math.sin(cfg.place.yaw);
  const buried = (x, y, z) => {
    const wx = cfg.place.at[0] + x * rc + z * rs, wz = cfg.place.at[1] - x * rs + z * rc;
    const i = Math.round((wx - isl.grid.x0) / isl.grid.cell), k = Math.round((wz - isl.grid.z0) / isl.grid.cell);
    return i >= 0 && k >= 0 && i < isl.grid.nx && k < isl.grid.nz && y + cfg.place.y < ih[k * isl.grid.nx + i] - 0.5;
  };
  // a node's primitives (one a material) reshaped as one mesh, welded across their seams - each alone would hold its
  // seams as open borders, and a buttress's crest is such a seam - then split back, each its own triangles
  const fields = new Map(), byNode = new Map();
  for (const p of parts) if (p.cls === 'rock') { if (!byNode.has(p.node)) byNode.set(p.node, []); byNode.get(p.node).push(p); }
  for (const [node, prims] of byNode) {
    const line = (R.parts || []).find((r) => new RegExp(r.match).test(node));
    if (!line) continue;
    let nv = 0, ni = 0;
    for (const p of prims) { nv += p.position.length / 3; ni += p.index.length; }
    const m = { position: new Float32Array(nv * 3), normal: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), index: new Uint32Array(ni), tags: new Uint8Array(ni / 3) };
    let vo = 0, io = 0;
    prims.forEach((p, k) => {
      m.position.set(p.position, vo * 3); m.normal.set(p.normal, vo * 3); m.uv.set(p.uv, vo * 2);
      for (let i = 0; i < p.index.length; i++) m.index[io + i] = p.index[i] + vo;
      m.tags.fill(k, io / 3, (io + p.index.length) / 3);
      vo += p.position.length / 3; io += p.index.length;
    });
    const top = bounds(m.position).hi[1];
    const pin = (x, y, z) => Math.min(
      line.keepTop === undefined ? 1 : ease(line.keepTop, line.keepTop + fade, top - y),
      ease(near, near + fade, nearest(arch, x, y, z, near + fade)),
      ease(lavaNear, lavaNear + fade, nearest(falls, x, y, z, lavaNear + fade)));
    let seed = 7;
    for (const ch of node) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0;
    const r = reshapeRock(m, { ...line, top, below: lavaY - 1, hidden: buried, seed }, pin);
    prims.forEach((p, k) => {
      const map = new Map(), idx = [];
      for (let t = 0; t < r.tags.length; t++) {
        if (r.tags[t] !== k) continue;
        for (let e = 0; e < 3; e++) { const v = r.index[t * 3 + e]; let q = map.get(v); if (q === undefined) { q = map.size; map.set(v, q); } idx.push(q); }
      }
      const n = map.size, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
      for (const [v, q] of map) { pos.set(r.position.subarray(v * 3, v * 3 + 3), q * 3); nor.set(r.normal.subarray(v * 3, v * 3 + 3), q * 3); uv.set(r.uv.subarray(v * 2, v * 2 + 2), q * 2); }
      p.position = pos; p.normal = nor; p.uv = uv; p.index = Uint32Array.from(idx); p.attrs = null;
    });
    if (line.carry) { if (!fields.has(line)) fields.set(line, []); fields.get(line).push(r.field); }
    log(`rock: ${node} (${prims.length} primitives): ${r.stats.trisIn} -> ${r.stats.trisOut} triangles; ${r.stats.held} of ${r.stats.points} points held; moved at most ${r.stats.movedMax} m; top ${top.toFixed(2)} -> ${bounds(r.position).hi[1].toFixed(2)}`);
  }
  for (const [line, F] of fields) {
    const re = new RegExp(line.carry);
    for (const p of parts.filter((q) => re.test(q.node))) {
      const c = carryAlong(p.position, F, line.carryReach ?? 4);
      p.attrs = null;
      log(`rock: ${p.node}: carried with ${line.match}: ${c.moved} of ${p.position.length / 3} points moved, at most ${c.max} m`);
    }
  }
}

// ---- helpers ------------------------------------------------------------------------------------------------
const srgb8 = (v) => Math.max(0, Math.min(255, Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))));
/** A part's vertex colour (rgba bytes): tint, plain colour or light; alpha its layer. */
function colourOf(p) {
  const m = p.mat;
  if (p.layer === 255) { const e = m.emissive; return [srgb8(e[0] / 4), srgb8(e[1] / 4), srgb8(e[2] / 4), 255]; }
  return [srgb8(m.color[0]), srgb8(m.color[1]), srgb8(m.color[2]), p.layer];
}
function bounds(pos) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], pos[i + c]); hi[c] = Math.max(hi[c], pos[i + c]); }
  return { lo, hi };
}
/** A part with its two faces drawn (a cloth seen from both sides): the triangles again, turned, with turned normals. */
function bothSides(p) {
  const n = p.position.length / 3;
  const position = new Float32Array(n * 6); position.set(p.position); position.set(p.position, n * 3);
  const normal = new Float32Array(n * 6); normal.set(p.normal); for (let i = 0; i < n * 3; i++) normal[n * 3 + i] = -p.normal[i];
  const uv = new Float32Array(n * 4); uv.set(p.uv); uv.set(p.uv, n * 2);
  const t = p.index.length, index = new Uint32Array(t * 2); index.set(p.index);
  for (let i = 0; i < t; i += 3) { index[t + i] = p.index[i] + n; index[t + i + 1] = p.index[i + 2] + n; index[t + i + 2] = p.index[i + 1] + n; }
  return { ...p, position, normal, uv, index };
}

// ---- collision --------------------------------------------------------------------------------------------------
// (before the pieces: the faces closing the holes under shapes are drawn where the collision finds room under them)
const C = cfg.collision;
const solid = parts.filter((p) => p.solid);
// the faces the model leaves out of its shapes, given back (lib/holes.mjs): under a shape (a roof slab over a room is a
// roof and not a block to the ground) and on top of one where another covers it (a seat's block under its capstone):
// every one to the collision, whose faces are then counted as they are (`room` Infinity)
const holes = { loops: 0, bad: 0, triangles: 0, drawn: 0 };
if (C.closeHoles) for (const p of solid) {
  const c = closeHoles(p.position, p.index);
  holes.loops += c.loops; holes.bad += c.bad;
  const n = (c.under.index.length + c.over.index.length) / 3;
  if (n) { p.cap = c; holes.triangles += n; }
}
/** A part's triangles and the faces closing its holes, as one mesh. */
const withCap = (p) => {
  if (!p.cap) return p;
  const list = [p, p.cap.under, p.cap.over];
  let nv = 0, ni = 0;
  for (const m of list) { nv += m.position.length; ni += m.index.length; }
  const position = new Float32Array(nv), index = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const m of list) {
    position.set(m.position, vo);
    for (let i = 0; i < m.index.length; i++) index[io + i] = m.index[i] + vo / 3;
    vo += m.position.length; io += m.index.length;
  }
  return { position, index };
};
const solidMeshes = solid.map((p) => (p.solidMesh = withCap(p)));     // (kept: the drawn mesh gets only some)
// the stairs walked as ramps (lib/ramps.mjs): the parts `ramps.match` names, one flight a node
const RC = C.ramps || null, rampRe = RC ? new RegExp(RC.match) : null;
const rampNodes = RC ? [...new Set(solid.filter((p) => rampRe.test(p.node)).map((p) => p.node))] : [];
let nvs = 0, nis = 0;
for (const m of solidMeshes) { nvs += m.position.length; nis += m.index.length; }
const spos = new Float32Array(nvs), sidx = new Uint32Array(nis), stag = new Uint8Array(nis / 3), sid = new Int32Array(nis / 3);
{
  let vo = 0, io = 0;
  solid.forEach((p, k) => {
    const m = solidMeshes[k];
    spos.set(m.position, vo);
    for (let i = 0; i < m.index.length; i++) sidx[io + i] = m.index[i] + vo / 3;
    stag.fill(C.climb.includes(p.cls) ? 1 : 0, io / 3, (io + m.index.length) / 3);    // (1: a hand holds it)
    sid.fill(rampNodes.indexOf(p.node), io / 3, (io + m.index.length) / 3);            // (the flight it is, or -1)
    vo += m.position.length; io += m.index.length;
  });
}
const sb = bounds(spos);
const grid = { x0: Math.floor(sb.lo[0] / C.cell) * C.cell, z0: Math.floor(sb.lo[2] / C.cell) * C.cell, cell: C.cell };
grid.nx = Math.ceil((sb.hi[0] - grid.x0) / C.cell) + 1; grid.nz = Math.ceil((sb.hi[2] - grid.z0) / C.cell) + 1;
const hits = columnHits(spos, sidx, grid, { minUp: C.minUp, tags: stag, ids: sid });
// a column's lowest span is solid to the ground where its underside goes below `floor` (world y; the file's frame here)
// (`nx`: a slab's lip that overhangs what it caps by less than a column is mended, tools/villages/lib/columns.mjs)
const ROOM = C.closeHoles ? Infinity : 1.0;
// the island's ground under the village, as the terrain step last left it (the file's frame; -Infinity off the island)
const IG = JSON.parse(readFileSync(join(ROOT, 'assets/world/matanui/island.json'), 'utf8'));
const iheights = decodeHeights(new Uint8Array(readFileSync(join(ROOT, 'assets/world/matanui/height.bin'))), IG.grid.nx, IG.grid.nz, IG.height.min, IG.height.step);
const PL = cfg.place, pcy = Math.cos(PL.yaw), psy = Math.sin(PL.yaw);
const groundAt = (x, z) => {
  const wx = PL.at[0] + x * pcy + z * psy, wz = PL.at[1] - x * psy + z * pcy;
  const i = Math.round((wx - IG.grid.x0) / IG.grid.cell), k = Math.round((wz - IG.grid.z0) / IG.grid.cell);
  return i >= 0 && k >= 0 && i < IG.grid.nx && k < IG.grid.nz ? iheights[k * IG.grid.nx + i] - PL.y : -Infinity;
};
// a column's lowest solid is its ground where its underside is under `floor` (the lava's surface: a pier stands in
// it, an arch over it is a deck); with the holes closed every solid has an underside, so also where it is within
// `rest` m of the island's ground (a slab laid on the terrain stands on it)
const lavaFloor = C.floor === undefined ? Infinity : C.floor - PL.y;
// ... and room shut in (the inside of the rock the village stands on, under its slab) is solid: `OPEN` each column's
// lowest free height (the island's ground, or the lava's surface over it), `seal` the height two columns' rooms must
// share to be one room (lib/columns.mjs)
let FLOOR = lavaFloor, OPEN = null;
// the hairlines the model leaves between a roof and its parapet, closed (`collision.seams`, lib/columns.mjs): on the
// ground bodies walk only, read last; the stairs are fitted, and the terrain fitted under the village, on the model as
// it is
const SEAMS = C.seams ? { seam: Math.round(C.seams.width / grid.cell), seamDepth: C.seams.depth ?? 1.0 } : {};
if (C.closeHoles) {
  FLOOR = new Float32Array(grid.nx * grid.nz); OPEN = new Float32Array(grid.nx * grid.nz);
  for (let k = 0; k < grid.nz; k++) for (let i = 0; i < grid.nx; i++) {
    const g = groundAt(grid.x0 + i * grid.cell, grid.z0 + k * grid.cell);
    FLOOR[k * grid.nx + i] = Math.max(lavaFloor, g + (C.rest ?? 1.0)); OPEN[k * grid.nx + i] = Math.max(lavaFloor, g);
  }
}
let L = columnLayers(hits, grid.nx * grid.nz, { gap: C.gap, nx: grid.nx, room: ROOM, floor: FLOOR, open: OPEN, seal: C.seal ?? 0.5 });
let walkHits = hits;

// the stairs walked as ramps: each flight fitted to its own columns' tops, its ramp run from the floor at its foot to
// the floor past its head (the columns just read, or the island's ground), and the columns read again with the
// flight's own faces lowered under its slope and the landing's floor under the ramp's level stretch (lib/ramps.mjs)
const ramps = [];
if (rampNodes.length) {
  const tops = rampNodes.map(() => new Map());
  for (let h = 0; h < hits.count; h++) {
    const r = hits.id[h];
    if (r < 0 || !hits.up[h]) continue;
    const m = tops[r], c = hits.cell[h];
    if (!(m.get(c) >= hits.y[h])) m.set(c, hits.y[h]);
  }
  // every top in a column: its ground's (the island's where the village has none) and those of the solids over it
  const overTops = new Map();
  for (const [c, , t] of L.over) (overTops.get(c) || overTops.set(c, []).get(c)).push(t);
  const floorsAt = (x, z) => {
    const i = Math.round((x - grid.x0) / grid.cell), k = Math.round((z - grid.z0) / grid.cell);
    if (i < 0 || k < 0 || i >= grid.nx || k >= grid.nz) return [];
    const c = k * grid.nx + i, v = L.base[c];
    return [v === v ? v : groundAt(x, z), ...(overTops.get(c) || [])];
  };
  rampNodes.forEach((node, id) => {
    const pts = [...tops[id]].map(([c, y]) => [grid.x0 + (c % grid.nx) * grid.cell, grid.z0 + Math.floor(c / grid.nx) * grid.cell, y]);
    const fit = fitFlight(pts, { parapet: RC.parapet, curb: RC.curb, cell: grid.cell });
    if (!fit) { log(`ramps: ${node}: no straight flight found in its ${pts.length} columns (left a stair)`); return; }
    const r = rampOf(fit, floorsAt, { cell: grid.cell, over: RC.over, reach: RC.reach, step: RC.step });
    ramps.push({ node, id, ...r });
    log(`ramps: ${node}: ${r.rise.toFixed(2)} m over ${r.length.toFixed(1)} m (${r.grade.toFixed(2)} a metre), ${r.width.toFixed(2)} m wide, level ${r.over.toFixed(2)} m over its landing, its solid ${r.drop.toFixed(2)} m under it${r.guessed.length ? `; no floor found at its ${r.guessed.join(' and ')} (the plane's height)` : ''}`);
  });
  const walk = lowerHits(hits, ramps, grid);             // (the closing faces below are drawn by the model as it is)
  L = columnLayers(walk, grid.nx * grid.nz, { gap: C.gap, nx: grid.nx, room: ROOM, floor: FLOOR, open: OPEN, seal: C.seal ?? 0.5 });
  walkHits = walk;
}
// the ground the terrain is fitted to (the footprint, the stand) is the model's as it is; the ground bodies walk, the
// same with its seams closed and its walls laid down
const fit = L;
// the walls (`collision.walls`, lib/columns.mjs columnWalls): every steep face of the classes named, but the stairs
// walked as ramps, laid down in the columns square behind it, so that a wall modelled as a single skin is a wall (laid
// once the lips are mended, columnLayers' `walls`: no mend cuts a wall), and lowered by the ramps as the model's faces
// are: a landing's edge at a ramp's head (a retaining face, its capstone) stood across the ramp, and stopped a body
// short of the head (tests/unit/villages/ramps.test.mjs; tests/integration/world/collision.spec.mjs)
let wallHits = 0, walls = null;
if (C.walls) {
  const only = new Uint8Array(sidx.length / 3);
  let io = 0;
  solid.forEach((p, k) => {
    const n = solidMeshes[k].index.length;
    if (C.walls.classes.includes(p.cls) && !(rampRe && rampRe.test(p.node))) only.fill(1, io / 3, (io + n) / 3);
    io += n;
  });
  walls = lowerHits(columnWalls(spos, sidx, grid, { steep: C.walls.steep ?? 0.5, only, tags: stag, ids: sid }), ramps, grid);
  wallHits = walls.count / 2;
}
// (what the seams close in a ramp's columns lowered with the rest: lib/columns.mjs columnLayers' `lower`)
if (SEAMS.seam || walls) L = columnLayers(walkHits, grid.nx * grid.nz, { gap: C.gap, nx: grid.nx, room: ROOM, floor: FLOOR, open: OPEN, seal: C.seal ?? 0.5, ...SEAMS, walls, lower: ramps.length ? columnLowering(ramps, grid) : null });

// the closing faces drawn: those with open room beside them (a roof's underside from inside its room, a deck's over
// the lava), not those on what they rest on or under what covers them. Read on the columns' every solid apart (gap
// 0.05), a face under a shape is open where it is a solid's underside and the next solid down (or the island's ground,
// as the terrain step last left it) is 0.25 m or more under it, and a face on top where it is a solid's top with
// nothing within 0.25 m over it: at its middle or half way to a corner
if (C.closeHoles) {
  const fine = columnLayers(hits, grid.nx * grid.nz, { gap: 0.05, nx: grid.nx, room: Infinity, floor: -Infinity, open: OPEN, seal: C.seal ?? 0.5 });
  const spansBy = new Map();
  for (const [c, b, t] of fine.over) (spansBy.get(c) || spansBy.set(c, []).get(c)).push([b, t]);
  const openUnder = (x, z, y) => {
    const i = Math.round((x - grid.x0) / grid.cell), k = Math.round((z - grid.z0) / grid.cell);
    if (i < 0 || k < 0 || i >= grid.nx || k >= grid.nz) return false;
    const c = k * grid.nx + i, list = spansBy.get(c) || [];
    if (!list.some(([b]) => Math.abs(b - y) <= 0.03)) return false;            // (inside a solid, or on one)
    let below = fine.base[c] === fine.base[c] ? fine.base[c] : groundAt(x, z);
    for (const [, t] of list) if (t < y - 0.03 && t > below) below = t;
    return y - below >= 0.25;
  };
  const openOver = (x, z, y) => {
    const i = Math.round((x - grid.x0) / grid.cell), k = Math.round((z - grid.z0) / grid.cell);
    if (i < 0 || k < 0 || i >= grid.nx || k >= grid.nz) return false;
    const c = k * grid.nx + i, list = spansBy.get(c) || [];
    const tops = fine.base[c] === fine.base[c] ? [fine.base[c], ...list.map((q) => q[1])] : list.map((q) => q[1]);
    if (!tops.some((t) => Math.abs(t - y) <= 0.03)) return false;
    return !list.some(([b]) => b > y + 0.03 && b < y + 0.25);
  };
  for (const p of solid) {
    if (!p.cap) continue;
    // the faces kept: each with its side (-1 under a shape, +1 on top)
    const keep = [];
    for (const [m, side, open] of [[p.cap.under, -1, openUnder], [p.cap.over, 1, openOver]]) {
      const P = m.position, I = m.index;
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3, y = P[a + 1];
        const mx = (P[a] + P[b] + P[d]) / 3, mz = (P[a + 2] + P[b + 2] + P[d + 2]) / 3;
        if (open(mx, mz, y) || [a, b, d].some((v) => open((mx + P[v]) / 2, (mz + P[v + 2]) / 2, y))) keep.push([P, I, t, side]);
      }
    }
    if (!keep.length) continue;
    // its texture coordinates: the part's own metres to a unit (the median over its edges), laid flat
    const ratios = [];
    for (let t = 0; t < p.index.length; t += 3) for (let e = 0; e < 3; e++) {
      const u = p.index[t + e], v = p.index[t + (e + 1) % 3];
      const dw = Math.hypot(p.position[u * 3] - p.position[v * 3], p.position[u * 3 + 1] - p.position[v * 3 + 1], p.position[u * 3 + 2] - p.position[v * 3 + 2]);
      const du = Math.hypot(p.uv[u * 2] - p.uv[v * 2], p.uv[u * 2 + 1] - p.uv[v * 2 + 1]);
      if (dw > 0.05 && du > 1e-5) ratios.push(dw / du);
    }
    ratios.sort((x, y) => x - y);
    const m = ratios.length ? ratios[ratios.length >> 1] : 1;
    let u0 = Infinity, v0 = Infinity;                                    // (whole repeats off, to stay in the packed range)
    for (const [P, I, t] of keep) for (let r = 0; r < 3; r++) { u0 = Math.min(u0, P[I[t + r] * 3] / m); v0 = Math.min(v0, P[I[t + r] * 3 + 2] / m); }
    u0 = Math.floor(u0); v0 = Math.floor(v0);
    const n0 = p.position.length / 3, add = keep.length * 3;
    const position = new Float32Array((n0 + add) * 3), normal = new Float32Array((n0 + add) * 3), uv = new Float32Array((n0 + add) * 2), index = new Uint32Array(p.index.length + add);
    position.set(p.position); normal.set(p.normal); uv.set(p.uv); index.set(p.index);
    keep.forEach(([P, I, t, side], j) => {
      for (let r = 0; r < 3; r++) {
        const v = n0 + j * 3 + r, s = I[t + r] * 3;
        position[v * 3] = P[s]; position[v * 3 + 1] = P[s + 1]; position[v * 3 + 2] = P[s + 2];
        normal[v * 3 + 1] = side;
        uv[v * 2] = P[s] / m - u0; uv[v * 2 + 1] = P[s + 2] / m - v0;
        index[p.index.length + j * 3 + r] = v;
      }
    });
    Object.assign(p, { position, normal, uv, index });
    holes.drawn += keep.length;
  }
}

// ---- pieces in cells ------------------------------------------------------------------------------------------
const CELL = cfg.cell, CUT = cfg.lod.cut ?? CELL;
const drawn = parts.filter((p) => ['rock', 'arch', 'brazier', 'prop', 'banner'].includes(p.cls)).map((p) => (p.mat.doubleSided ? bothSides(p) : p));
const cellKey = (x, z) => `${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`;
/** pieces: { key, part, index (the part's triangles in this cell), cut (whether the part was cut), size } */
const pieces = [];
for (const p of drawn) {
  const b = bounds(p.position), size = Math.max(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2], b.hi[1] - b.lo[1]);
  if (Math.max(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2]) <= CUT) {
    pieces.push({ key: cellKey((b.lo[0] + b.hi[0]) / 2, (b.lo[2] + b.hi[2]) / 2), part: p, index: p.index, cut: false, size });
    continue;
  }
  const by = new Map();
  for (let t = 0; t < p.index.length; t += 3) {
    const a = p.index[t] * 3, b2 = p.index[t + 1] * 3, c = p.index[t + 2] * 3, P = p.position;
    const k = cellKey((P[a] + P[b2] + P[c]) / 3, (P[a + 2] + P[b2 + 2] + P[c + 2]) / 3);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(p.index[t], p.index[t + 1], p.index[t + 2]);
  }
  for (const [k, list] of by) pieces.push({ key: k, part: p, index: Uint32Array.from(list), cut: true, size });
}

/**
 * A piece at a level: its triangles simplified by meshoptimizer, permissive (a split normal or a texture seam may
 * move, weighed by the level's attribute weights), tiny parts pruned past level 0; null where it is not drawn.
 */
function atLevel(piece, L, l) {
  if (piece.size < L.minSize) return null;
  const p = piece.part, n = p.position.length / 3;
  if (!p.attrs) {
    p.attrs = new Float32Array(n * 5);
    for (let v = 0; v < n; v++) { p.attrs.set([p.normal[v * 3], p.normal[v * 3 + 1], p.normal[v * 3 + 2], p.uv[v * 2], p.uv[v * 2 + 1]], v * 5); }
  }
  const [wn, wt] = cfg.lod.weights;
  const flags = ['ErrorAbsolute', 'Permissive'];
  if (l > 0) flags.push('Prune');
  if (piece.cut) flags.push('LockBorder');
  const target = Math.floor((piece.index.length / 3) * L.ratio) * 3;
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(piece.index, p.position, 3, p.attrs, 5, [wn, wn, wn, wt, wt], null, target, L.error, flags);
  return idx.length ? idx : null;
}

/** Pieces merged into one primitive's arrays. */
function merge(list) {
  let nv = 0, ni = 0;
  const used = list.map(({ part, index }) => {
    const remap = new Int32Array(part.position.length / 3).fill(-1);
    let n = 0;
    for (const v of index) if (remap[v] < 0) remap[v] = n++;
    nv += n; ni += index.length;
    return { part, index, remap, n };
  });
  const position = new Float32Array(nv * 3), normal = new Int8Array(nv * 4), uv = new Float32Array(nv * 2), color = new Uint8Array(nv * 4), index = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const { part, index: src, remap, n } of used) {
    const col = colourOf(part);
    for (let v = 0; v < remap.length; v++) {
      const d = remap[v];
      if (d < 0) continue;
      const o = vo + d;
      position[o * 3] = part.position[v * 3]; position[o * 3 + 1] = part.position[v * 3 + 1]; position[o * 3 + 2] = part.position[v * 3 + 2];
      for (let c = 0; c < 3; c++) normal[o * 4 + c] = Math.round(Math.max(-1, Math.min(1, part.normal[v * 3 + c])) * 127);
      uv[o * 2] = part.uv[v * 2]; uv[o * 2 + 1] = part.uv[v * 2 + 1];
      color.set(col, o * 4);
    }
    for (let i = 0; i < src.length; i++) index[io + i] = remap[src[i]] + vo;
    vo += n; io += src.length;
  }
  return { position, normal, uv, color, index };
}

const levels = cfg.lod.levels;
const cells = new Map();
for (const pc of pieces) { if (!cells.has(pc.key)) cells.set(pc.key, []); cells.get(pc.key).push(pc); }
const cellOut = [];
for (const [key, list] of [...cells].sort()) {
  const lods = [];
  for (let l = 0; l < levels.length; l++) {
    const chosen = [];
    for (const pc of list) { const idx = atLevel(pc, levels[l], l); if (idx) chosen.push({ part: pc.part, index: idx }); }
    lods.push(chosen.length ? merge(chosen) : null);
  }
  const b = lods[0] ? bounds(lods[0].position) : null;
  cellOut.push({ key, lods, b });
}

// ---- the lava falls (drawn whole) ------------------------------------------------------------------------------
// Each fall's sheet made finer and thick and laid out in metres for the game's shader (lib/falls.mjs; `lavafalls`):
// its lip the mean of its highest points, its way from there toward its lowest (level), its foot where its surface
// crosses the lake's level (the source runs a fall on under the lake; its lowest point is not where it lands).
const falls = parts.filter((p) => p.cls === 'lavafall');
const lavaLocal = (cfg.lavaLevel ?? 5.0) - cfg.place.y;
const LF = cfg.lavafalls || {};
const FALL_UV = LF.uvMetres ?? 4;
const fallInfo = falls.map((p) => {
  const b = bounds(p.position);
  let tx = 0, tz = 0, m = 0, lx = 0, lz = 0, k = 0;
  for (let i = 0; i < p.position.length; i += 3) {
    if (p.position[i + 1] > b.hi[1] - 0.5) { tx += p.position[i]; tz += p.position[i + 2]; m++; }
    if (p.position[i + 1] < b.lo[1] + 0.5) { lx += p.position[i]; lz += p.position[i + 2]; k++; }
  }
  const lip = [tx / m, b.hi[1], tz / m];
  let wx = lx / k - lip[0], wz = lz / k - lip[2];
  const wl = Math.hypot(wx, wz) || 1;
  wx /= wl; wz /= wl;
  const width = Math.max(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2]);
  const r = refineFall(p, { columns: LF.columns ?? 8, rows: LF.rows ?? 1, bulge: LF.bulge ?? [0, 0], way: [wx, wz], uvMetres: FALL_UV });
  if (r) { p.position = r.position; p.uv = r.uv; p.index = r.index; p.side = r.side; }
  else { const l = looseLayout(p, lip, [wx, wz], width, FALL_UV); p.uv = l.uv; p.side = l.side; }
  p.normal = null; p.attrs = null;
  const ft = fallFoot(p.position, p.index, lavaLocal);
  log(`lava fall ${p.node}: ${r ? `${p.index.length / 3} triangles, ${r.width.toFixed(1)} m wide, ${r.length.toFixed(1)} m down its middle, ${r.thick.toFixed(2)} m thick` : 'no grid in its texture coordinates: laid out loosely'}; `
    + `its foot ${ft.crossed ? `where it crosses the lake (${ft.spread.toFixed(1)} m across)` : 'its lowest (it does not reach the lake)'}`);
  // (its width: the refined sheet's mean, else its bounds'; its spread: how wide it strikes the lake - its splash)
  return { name: p.node, lip, foot: ft.foot, width: r ? r.width : width, spread: ft.crossed ? ft.spread : (r ? r.width : width), drop: lip[1] - ft.foot[1], way: [wx, wz], crossed: ft.crossed };
});

// ---- emitters ---------------------------------------------------------------------------------------------------
const r2 = (v) => Number(v.toFixed(2));
const emit = (cls) => parts.filter((p) => p.cls === cls).map((p) => {
  const b = bounds(p.position);
  // (its bottom middle, height, width, and its extent along the model's x and z: a kiln's fire is a row, a brazier's a disc)
  return { name: p.node, at: [r2((b.lo[0] + b.hi[0]) / 2), r2(b.lo[1]), r2((b.lo[2] + b.hi[2]) / 2)], h: r2(b.hi[1] - b.lo[1]), w: r2(Math.max(b.hi[0] - b.lo[0], b.hi[2] - b.lo[2])),
    ext: [r2(b.hi[0] - b.lo[0]), r2(b.hi[2] - b.lo[2])] };
});
const emitters = { flames: emit('flame'), embers: emit('ember'), smoke: emit('smoke'),
  falls: fallInfo.map((f) => ({ name: f.name, lip: f.lip.map(r2), foot: f.foot.map(r2), width: r2(f.width), spread: r2(f.spread), drop: r2(f.drop), way: f.way.map((v) => Number(v.toFixed(4))) })) };

const tiles = [];
const chunks = [];
let binBytes = 0;
const toCm = (v) => (v === v ? Math.max(-32767, Math.min(32767, Math.round(v * 100))) : -32768);
/** A tile, cropped to the columns it holds (its first column i0, k0 and its size in the whole grid's columns). */
function pushTile(t) {
  let a0 = Infinity, a1 = -1, b0 = Infinity, b1 = -1;
  for (let k = 0; k < t.nz; k++) for (let i = 0; i < t.nx; i++) if (t.top[k * t.nx + i] === t.top[k * t.nx + i]) { a0 = Math.min(a0, i); a1 = Math.max(a1, i); b0 = Math.min(b0, k); b1 = Math.max(b1, k); }
  if (a1 < 0) return;
  const nx = a1 - a0 + 1, nz = b1 - b0 + 1;
  const a = new Int16Array(nx * nz * (t.bot ? 2 : 1));
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const s = (b0 + k) * t.nx + a0 + i, d = k * nx + i;
    a[d] = toCm(t.top[s]); if (t.bot) a[nx * nz + d] = toCm(t.bot[s]);
  }
  const entry = { kind: t.bot ? 'deck' : 'mound', i0: t.i0 + a0, k0: t.k0 + b0, nx, nz, offset: binBytes, layer: t.layer ?? 0, cells: t.count };
  if (!t.bot) entry.climb = !!t.climb;
  binBytes += a.byteLength;
  chunks.push(Buffer.from(a.buffer));
  tiles.push(entry);
}
// the base: per tile, the columns a hand holds (natural rock) and the rest (masonry, timber, iron), two mounds
for (const t of groundTiles(L.base, L.baseTag, grid, C.tile)) pushTile(t);
const decks = overTiles(L.over, grid, C.tile, C.junctions ? { base: L.base, step: C.junctions.step } : null);
for (const d of decks) { d.count = d.own; pushTile(d); }
const joined = decks.reduce((n, d) => n + (d.joined || 0), 0);

// ---- the footprint on the island's grid ---------------------------------------------------------------------------
// What the terrain step (tools/matanui/01_terrain.py) needs to fit the island's ground to the village, sampled on the
// island's own 3 m grid about it (world y; null where nothing is). `reach` is a sample's cell diagonal: the ground
// between samples is a blend of theirs, so a sample held under everything within its reach keeps every point of the
// ground under it.
//   ceiling  the lowest the ground may come: the top of every solid that is not `terrain.bury` (rock the ground may
//            rise round and over: a bridgehead set in a headland) and the underside of what stands over open ground
//            (an arch), the lowest of them within reach
//   low      the lowest top of any solid within reach, and `cover` the share of the columns within reach that have
//            one (lava under the village's rock is cut where it is whole and stands over it)
//   parts    each `terrain.raise` part's top (the highest face up of its columns within half a reach)
//   raise    the shapes the ground rises to (tools/villages/README.md, "Terrain"), placed in world metres
//   pools    where each lava fall strikes the lake, in world metres: no shape of `raise` comes over it
const TR = cfg.terrain || {};
const buryRe = TR.bury ? new RegExp(TR.bury) : null;
const island = JSON.parse(readFileSync(join(ROOT, 'assets/world/matanui/island.json'), 'utf8')).grid;
const P = cfg.place, cy = Math.cos(P.yaw), sy = Math.sin(P.yaw);
const toWorld = (x, z) => [P.at[0] + x * cy + z * sy, P.at[1] - x * sy + z * cy];
const toLocal = (wx, wz) => { const dx = wx - P.at[0], dz = wz - P.at[1]; return [dx * cy - dz * sy, dx * sy + dz * cy]; };
/** Triangles of the parts `keep` takes, as one soup. */
function soup(keep) {
  const ps = parts.filter(keep).map((p) => p.solidMesh || p);          // (a solid with every face closing its holes)
  let nv = 0, ni = 0;
  for (const p of ps) { nv += p.position.length; ni += p.index.length; }
  const pos = new Float32Array(nv), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const p of ps) {
    pos.set(p.position, vo);
    for (let i = 0; i < p.index.length; i++) idx[io + i] = p.index[i] + vo / 3;
    vo += p.position.length; io += p.index.length;
  }
  return { pos, idx, n: ps.length };
}
// the ceiling: the solids the ground must stay under (their columns' bases, and the undersides of spans over open ground)
const ceilCol = new Float32Array(grid.nx * grid.nz).fill(NaN);
{
  const s = soup((p) => p.solid && !(buryRe && buryRe.test(p.node)));
  const Lc = columnLayers(columnHits(s.pos, s.idx, grid, { minUp: C.minUp }), grid.nx * grid.nz, { gap: C.gap, nx: grid.nx, room: ROOM, floor: FLOOR, open: OPEN, seal: C.seal ?? 0.5 });
  ceilCol.set(Lc.base);
  for (const [c, bottom] of Lc.over) if (!(ceilCol[c] <= bottom)) ceilCol[c] = bottom;
}
// the raised parts' tops
const raise = TR.raise || [];
const partTop = raise.filter((R) => R.part).map((R) => {
  const re = new RegExp(R.part), s = soup((p) => re.test(p.node));
  if (!s.n) throw new Error(`terrain.raise ${R.name}: no part matches ${R.part}`);
  const H = columnHits(s.pos, s.idx, grid, { minUp: C.minUp }), top = new Float32Array(grid.nx * grid.nz).fill(NaN);
  for (let h = 0; h < H.count; h++) if (H.up[h] && !(top[H.cell[h]] >= H.y[h])) top[H.cell[h]] = H.y[h];
  return { R, top };
});
const corners = [[sb.lo[0], sb.lo[2]], [sb.hi[0], sb.lo[2]], [sb.lo[0], sb.hi[2]], [sb.hi[0], sb.hi[2]]].map(([x, z]) => toWorld(x, z));
const M = cfg.footprint.margin;
const fi0 = Math.max(0, Math.floor((Math.min(...corners.map((c) => c[0])) - M - island.x0) / island.cell));
const fi1 = Math.min(island.nx - 1, Math.ceil((Math.max(...corners.map((c) => c[0])) + M - island.x0) / island.cell));
const fk0 = Math.max(0, Math.floor((Math.min(...corners.map((c) => c[1])) - M - island.z0) / island.cell));
const fk1 = Math.min(island.nz - 1, Math.ceil((Math.max(...corners.map((c) => c[1])) + M - island.z0) / island.cell));
const fnx = fi1 - fi0 + 1, fnz = fk1 - fk0 + 1;
const ceiling = new Array(fnx * fnz).fill(null), low = new Array(fnx * fnz).fill(null), cover = new Array(fnx * fnz).fill(0);
const tops = partTop.map(() => new Array(fnx * fnz).fill(null));
const reach = island.cell * Math.SQRT2;
const rc = Math.ceil(reach / C.cell), rh = Math.ceil(reach / 2 / C.cell);
const fix2 = (v) => Number(v.toFixed(2));
for (let k = 0; k < fnz; k++) for (let i = 0; i < fnx; i++) {
  const wx = island.x0 + (fi0 + i) * island.cell, wz = island.z0 + (fk0 + k) * island.cell;
  const [lx, lz] = toLocal(wx, wz);
  const ci = Math.round((lx - grid.x0) / C.cell), ck = Math.round((lz - grid.z0) / C.cell);
  let lo = Infinity, ce = Infinity, n = 0, all = 0;
  const tp = partTop.map(() => -Infinity);
  for (let dk = -rc; dk <= rc; dk++) for (let di = -rc; di <= rc; di++) {
    const d2 = di * di + dk * dk;
    if (d2 > rc * rc) continue;
    const ii = ci + di, kk = ck + dk;
    all++;
    if (ii < 0 || kk < 0 || ii >= grid.nx || kk >= grid.nz) continue;
    const c = kk * grid.nx + ii, v = fit.base[c], e = ceilCol[c];
    if (v === v) { n++; if (v < lo) lo = v; }
    if (e < ce) ce = e;
    if (d2 <= rh * rh) for (let j = 0; j < partTop.length; j++) { const t = partTop[j].top[c]; if (t > tp[j]) tp[j] = t; }
  }
  const o = k * fnx + i;
  if (n) { low[o] = fix2(lo + P.y); cover[o] = Number((n / all).toFixed(3)); }
  if (ce < Infinity) ceiling[o] = fix2(ce + P.y);
  for (let j = 0; j < partTop.length; j++) if (tp[j] > -Infinity) tops[j][o] = fix2(tp[j] + P.y);
}
// the raise shapes and the reserved grounds, in world metres (a path's points [x, z, y, half width] in the file's frame)
const raiseOut = raise.map((R) => {
  const o = { ...R };
  delete o.why;
  if (R.part) o.top = tops[partTop.findIndex((t) => t.R === R)];
  if (R.path) o.path = R.path.map(([x, z, y, w]) => { const [a, b] = toWorld(x, z); return [fix2(a), fix2(b), fix2(y + P.y), w]; });
  return o;
});
const reserve = (TR.reserve || []).map((r) => {
  const [a, b] = toWorld(r.at[0], r.at[1]);
  // (a heading is a direction in the file's frame: turned, not moved)
  const hd = r.heading ? [r.heading[0] * cy + r.heading[1] * sy, -r.heading[0] * sy + r.heading[1] * cy].map((v) => Number(v.toFixed(3))) : null;
  return { name: r.name, at: [fix2(a), fix2(b)], r: r.r, heading: hd, why: r.why || '' };
});
// the falls' feet: no shape the ground rises to comes over the place a lava fall strikes the lake (`terrain.pool`: [m
// kept clear round its splash, m over which the rise comes back]; 01_terrain.py village_ground, 04_check.py)
const [poolPad, poolReach] = TR.pool || [4, 12];
const pools = fallInfo.filter((f) => f.crossed).map((f) => {
  const [a, b] = toWorld(f.foot[0], f.foot[2]);
  return { name: f.name, at: [fix2(a), fix2(b)], r: fix2(f.spread / 2 + poolPad), reach: poolReach };
});
let stand = null;
if (TR.stand) {
  const [x, z] = TR.stand, c = Math.round((z - grid.z0) / C.cell) * grid.nx + Math.round((x - grid.x0) / C.cell);
  if (!(fit.base[c] === fit.base[c])) throw new Error(`terrain.stand ${x}, ${z}: no ground of the village's there`);
  const [a, b] = toWorld(x, z);
  stand = [fix2(a), fix2(b), fix2(fit.base[c] + P.y)];
}
const footprint = { site: TR.site || cfg.id, grid: island, i0: fi0, k0: fk0, nx: fnx, nz: fnz, reach, sink: TR.sink ?? 0.4,
  lava: TR.lava ?? null, stand, raise: raiseOut, reserve, pools, ceiling, low, cover };

// ---- the layers' texel density ----------------------------------------------------------------------------------
// metres a unit of the source's texture coordinates covers on each layer (the median over its triangles' edges); a
// layer whose picture has a true size (`metres`: a scan's, Poly Haven's) is read at that size: its coordinates times
// `layerScale` (village.js)
const layerScale = cfg.layerNames.map(() => 1), layerMetres = cfg.layerNames.map(() => null);
for (let l = 0; l < cfg.layerNames.length; l++) {
  const ratios = [];
  for (const p of parts) {
    if (p.layer !== l) continue;
    for (let t = 0; t < p.index.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        const a = p.index[t + e], b = p.index[t + (e + 1) % 3];
        const dw = Math.hypot(p.position[a * 3] - p.position[b * 3], p.position[a * 3 + 1] - p.position[b * 3 + 1], p.position[a * 3 + 2] - p.position[b * 3 + 2]);
        const du = Math.hypot(p.uv[a * 2] - p.uv[b * 2], p.uv[a * 2 + 1] - p.uv[b * 2 + 1]);
        if (dw > 0.05 && du > 1e-5) ratios.push(dw / du);
      }
    }
  }
  if (!ratios.length) continue;
  ratios.sort((a, b) => a - b);
  layerMetres[l] = ratios[ratios.length >> 1];
  const T = cfg.textures.layers[cfg.layerNames[l]];
  if (T && T.metres) layerScale[l] = layerMetres[l] / T.metres;
}
const layerMeans = cfg.layerNames.map((n) => (cfg.textures.layers[n] && cfg.textures.layers[n].mean) || null);
log('metres per texture repeat in the source:', cfg.layerNames.map((n, l) => `${n} ${layerMetres[l] ? layerMetres[l].toFixed(2) : '-'} (x${layerScale[l].toFixed(2)})`).join(', '));

// ---- write -------------------------------------------------------------------------------------------------------
mkdirSync(OUT, { recursive: true });
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('village');
const matVillage = doc.createMaterial('village');
const matFall = doc.createMaterial('lavafall');
const stats = { cells: [], levels: levels.map(() => ({ triangles: 0, calls: 0 })) };
// Quantized (KHR_mesh_quantization): positions int16 about the mesh's middle, one scale for all three axes (the
// node's translation and scale undo it, and a uniform scale leaves the normals as they are); normals int8; texture
// coordinates int16 over +-UV_RANGE (village.json `uvRange`: the game multiplies them back); colours uint8.
const UV_RANGE = 64;
doc.createExtension(KHRMeshQuantization).setRequired(true);
function addMesh(name, g, material) {
  const n = g.position.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) { const x = g.position[v * 3 + c]; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; }
  const mid = lo.map((v, c) => (v + hi[c]) / 2), scale = Math.max(1e-6, ...hi.map((v, c) => (v - lo[c]) / 2)) / 32767;
  const q = new Int16Array(n * 3);
  for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) q[v * 3 + c] = Math.round((g.position[v * 3 + c] - mid[c]) / scale);
  const uv = new Int16Array(n * 2);
  for (let i = 0; i < n * 2; i++) {
    const t = g.uv[i] / UV_RANGE;
    if (Math.abs(t) > 1) throw new Error(`${name}: a texture coordinate of ${g.uv[i]} is past +-${UV_RANGE}`);
    uv[i] = Math.round(t * 32767);
  }
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(q).setBuffer(buffer))
    .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setNormalized(true).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(n > 65535 ? g.index : Uint16Array.from(g.index)).setBuffer(buffer))
    .setMaterial(material);
  if (g.normal) prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(Int8Array.from({ length: n * 3 }, (_, i) => g.normal[Math.floor(i / 3) * 4 + (i % 3)])).setNormalized(true).setBuffer(buffer));
  if (g.color) prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(g.color).setNormalized(true).setBuffer(buffer));
  const mesh = doc.createMesh(name).addPrimitive(prim);
  scene.addChild(doc.createNode(name).setMesh(mesh).setTranslation(mid).setScale([scale, scale, scale]));
}
for (const c of cellOut) {
  const entry = { name: `cell_${c.key.replace('-', 'm').replace('_-', '_m')}`, key: c.key, lods: [] };
  if (c.b) {
    const cx = (c.b.lo[0] + c.b.hi[0]) / 2, cyy = (c.b.lo[1] + c.b.hi[1]) / 2, cz = (c.b.lo[2] + c.b.hi[2]) / 2;
    entry.centre = [r2(cx), r2(cyy), r2(cz)];
    entry.radius = r2(Math.hypot(c.b.hi[0] - cx, c.b.hi[1] - cyy, c.b.hi[2] - cz));
    entry.lo = c.b.lo.map((v) => Math.floor(v * 100) / 100);
    entry.hi = c.b.hi.map((v) => Math.ceil(v * 100) / 100);
  }
  c.lods.forEach((g, l) => {
    const tris = g ? g.index.length / 3 : 0;
    entry.lods.push(tris);
    if (!g) return;
    stats.levels[l].triangles += tris; stats.levels[l].calls++;
    addMesh(`${entry.name}__lod${l}`, g, matVillage);
  });
  stats.cells.push(entry);
}
if (falls.length) {
  let nv = 0, ni = 0;
  for (const p of falls) { nv += p.position.length / 3; ni += p.index.length; }
  const g = { position: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), index: new Uint32Array(ni), normal: null, color: new Uint8Array(nv * 4) };
  let vo = 0, io = 0;
  falls.forEach((p, f) => {
    g.position.set(p.position, vo * 3); g.uv.set(p.uv, vo * 2);
    // (which fall: its own timing; how far out to its side: its crust)
    for (let v = 0; v < p.position.length / 3; v++) g.color.set([f, Math.round((p.side ? p.side[v] : 0) * 255), 0, 255], (vo + v) * 4);
    for (let i = 0; i < p.index.length; i++) g.index[io + i] = p.index[i] + vo;
    vo += p.position.length / 3; io += p.index.length;
  });
  addMesh('lavafalls__lod0', g, matFall);
}
const io = new NodeIO().registerExtensions([KHRMeshQuantization]);
writeFileSync(join(OUT, 'village.glb'), await io.writeBinary(doc));
writeFileSync(join(OUT, 'collision.bin'), Buffer.concat(chunks));
const meta = {
  note: `made by tools/villages/import.mjs from ${cfg.source} with ${cfgPath.replace(`${ROOT}/`, '')}: do not edit; run it again`,
  id: cfg.id, place: { at: P.at, y: P.y, yaw: P.yaw }, layerNames: cfg.layerNames, cell: CELL, uvRange: UV_RANGE, fallUv: FALL_UV,
  layerScale: layerScale.map((v) => Number(v.toFixed(4))), layerMeans,
  lodFar: levels.map((l) => l.far),
  lodLevels: levels.length, cells: stats.cells, emitters,
  collision: { cell: C.cell, x0: grid.x0, z0: grid.z0, nx: grid.nx, nz: grid.nz, tile: C.tile, tiles,
    ramps: ramps.map((r) => ({ name: r.node, points: r.points.map((q) => q.map((v) => Number(v.toFixed(3)))), width: Number(r.width.toFixed(3)),
      grade: Number(r.grade.toFixed(3)), over: Number(r.over.toFixed(3)), drop: Number(r.drop.toFixed(3)) })) },
  stats: {
    source: { triangles: count(() => true), byClass: classes },
    levels: stats.levels, collisionBytes: binBytes, mounds: tiles.filter((t) => t.kind === 'mound').length, decks: tiles.filter((t) => t.kind === 'deck').length,
    spans: L.spans, lips: L.lips, seams: L.seams, walls: wallHits, joined, holes, columnsWithBase: Array.from(L.base).filter((v) => v === v).length, columnsWithOver: new Set(L.over.map((o) => o[0])).size,
  },
};
writeFileSync(join(OUT, 'village.json'), `${JSON.stringify(meta, null, 1)}\n`);
writeFileSync(join(OUT, 'footprint.json'), `${JSON.stringify({ note: meta.note, ...footprint })}\n`);
log('levels:', stats.levels.map((s, l) => `lod${l} ${s.triangles} tris / ${s.calls} calls`).join(', '));
log(`cells: ${stats.cells.length}; fullest lod0 ${Math.max(...stats.cells.map((c) => c.lods[0] || 0))}`);
if (C.closeHoles) log(`holes in shapes closed (under them, and on top where covered): ${holes.loops} (${holes.triangles} triangles, ${holes.drawn} drawn: open room beside them); ${holes.bad} left (not a plain outline)`);
log(`collision: ${grid.nx} x ${grid.nz} columns at ${C.cell} m, ${meta.stats.columnsWithBase} with ground, ${meta.stats.columnsWithOver} with something over it, ${L.lips} lips mended, ${L.seams} seam columns closed, ${wallHits} wall pieces laid down, ${L.sealed} rooms shut in made solid, ${joined} wall columns joined to the decks beside them; ${meta.stats.mounds} mound tiles, ${meta.stats.decks} deck tiles, ${(binBytes / 1048576).toFixed(2)} MB`);
{
  // the lips mended and the seams closed, in runs (columns side by side, diagonals too), so a change in the wrong place
  // is seen: where, how many, how high (a lip: the span it is under; a seam: its column's highest top)
  const runsOf = (cells, height) => {
    const seen = new Set(cells), runs = [];
    for (const c0 of cells) {
      if (!seen.has(c0)) continue;
      seen.delete(c0);
      const run = [c0];
      for (let r = 0; r < run.length; r++) {
        const c = run[r], i = c % grid.nx;
        for (const di of [-1, 0, 1]) for (const dk of [-1, 0, 1]) {
          const n = c + di + dk * grid.nx;
          if ((di || dk) && i + di >= 0 && i + di < grid.nx && seen.has(n)) { seen.delete(n); run.push(n); }
        }
      }
      const xs = run.map((c) => grid.x0 + (c % grid.nx) * grid.cell), zs = run.map((c) => grid.z0 + Math.floor(c / grid.nx) * grid.cell);
      runs.push(`(${Math.min(...xs)}..${Math.max(...xs)}, ${Math.min(...zs)}..${Math.max(...zs)}) ${run.length} at ${height(run)}`);
    }
    return runs;
  };
  const lips = runsOf(L.lipCells, (run) => {
    const over = run.map((c) => L.over.find((o) => o[0] === c)).filter(Boolean);
    return over.length ? `${Math.min(...over.map((o) => o[1])).toFixed(2)}..${Math.max(...over.map((o) => o[2])).toFixed(2)}` : '?';
  });
  if (lips.length) log(`lips mended (x, z in the file; under..top): ${lips.join('; ')}`);
  const topOf = new Float32Array(grid.nx * grid.nz).fill(NaN);
  for (let c = 0; c < topOf.length; c++) topOf[c] = L.base[c];
  for (const [c, , t] of L.over) if (!(topOf[c] >= t)) topOf[c] = t;
  const seams = runsOf(L.seamCells, (run) => {
    const t = run.map((c) => topOf[c]).filter((v) => v === v);
    return t.length ? `${Math.min(...t).toFixed(2)}..${Math.max(...t).toFixed(2)}` : '?';
  });
  if (seams.length) log(`seams closed (x, z in the file; top): ${seams.length} runs: ${seams.join('; ')}`);
}
log(`emitters: ${emitters.flames.length} flames, ${emitters.embers.length} embers, ${emitters.smoke.length} smoke, ${emitters.falls.length} falls`);
log(`-> ${OUT} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
