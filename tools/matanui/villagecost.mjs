// MATA NUI - what each village costs to draw, counted from the shipped data (design/mata-nui/
// MATA_NUI_VILLAGE_NPC_BUDGET.md, section 2). The game merges a site into one mesh per kit per material at the level
// its distance is worth (src/js/world/structures.js); this rebuilds those meshes with the game's own pure functions
// (propsData.js parseKit, structuresData.js mergeSite) and counts, per site and level: triangles, vertices, draw calls
// (one per mesh), the sun's shadow casters (the lit materials at level 0), geometry bytes as uploaded, programs and
// material instances, the bounds and each mesh's bounding sphere (what three culls by: audit 04, B9).
//
// Then the same site cut into square cells (--cells, default 32 and 64 m, a piece in the cell of its origin), seen
// from the budget.cjs village cameras: how many calls and triangles the view and the 60 m shadow square would draw
// if each cell were its own mesh per material. Only the materials that carry the triangles are cut (CHUNKED: the lit
// ones and cave rock); glow, halo and water stay one mesh for the whole site (few triangles, no shadow), so cutting
// does not multiply their calls. That part is an estimate made in plan (x, z) only: the view is the
// game camera's horizontal angle (58 degree vertical field at 1170 x 540), the shadow square is the light camera's
// 2 x CONFIG.matanui.atmosphere.shadow.half m round the fighter; heights and occlusion are ignored, so it errs toward
// drawing more, never less.
//
//   node tools/matanui/villagecost.mjs [--cells=32,64] [--md=out.md] [--json]
//
// Observations only: counts, exact on any device; it judges nothing. No browser, no GPU.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { parseKit } = await import(pathToFileURL(`${root}/src/js/world/propsData.js`));
const { mergeSite } = await import(pathToFileURL(`${root}/src/js/world/structuresData.js`));
const { CONFIG } = await import(pathToFileURL(`${root}/src/js/config.js`));

const flags = {};
for (const a of process.argv.slice(2)) { const m = /^--(\w+)(?:=(.*))?$/.exec(a); if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; }
const CELLS = String(flags.cells || '32,64').split(',').map(Number).filter((n) => n > 0);

// what takes and throws the sun's shadows, and the program each material name compiles to (structures.js)
const LIT = new Set(['stone', 'fibre', 'earth', 'paint']);
const PROGRAM = { stone: 'stone', fibre: 'stone', earth: 'stone', cave: 'cave', paint: 'paint', glow: 'glow', halo: 'halo', water: 'stream' };
const TEXTURED = new Set(['stone', 'fibre', 'earth', 'cave']);      // (one material instance per kit: its own ground layer)
const CHUNKED = new Set([...LIT, 'cave']);                            // (what a cell cut divides; the rest stays whole)

// the village cameras of budget.cjs (player and look in the site's own frame: along `out`, then across it)
const SCENES = {
  le_koro: { name: 'le-koro-plaza', player: [4, 3], look: [-40, 0] },
  ko_koro: { name: 'ko-koro-plaza', player: [4, 3], look: [-40, 0] },
  po_koro: { name: 'po-koro-middle', player: [4, 3], look: [-40, 0] },
  ga_koro: { name: 'ga-koro-great-pad', player: [5, -3], look: [44, 0] },
  kini_nui: { name: 'kini-nui-platform', player: [3, 2], look: [-30, 0] },
  ta_koro: { name: 'ta-koro-yard', player: [20, -5], look: [-30, 0] },   // (the new Ta-Koro's lower court, toward the sanctum)
};
const cam = CONFIG.camera, sh = CONFIG.matanui.atmosphere.shadow;
const HALF_FOV = Math.atan(Math.tan((58 / 2) * Math.PI / 180) * (1170 / 540));   // horizontal half-angle (main.js camera)

const island = JSON.parse(readFileSync(`${root}/assets/world/matanui/island.json`, 'utf8'));
const kits = new Map();
for (const k of island.structures.kits) kits.set(k, parseKit(new Uint8Array(readFileSync(`${root}/assets/world/kits/${k}.glb`))));

/** A site's pieces by kit, about the site's middle in (x, z), heights as laid out (structures.js). */
function piecesByKit(site, filter = () => true) {
  const by = new Map();
  for (const p of site.pieces) {
    if (!filter(p)) continue;
    const kit = p.m.slice(0, p.m.indexOf('/'));
    if (!by.has(kit)) by.set(kit, []);
    by.get(kit).push({ m: p.m.slice(kit.length + 1), x: p.x - site.at[0], y: p.y, z: p.z - site.at[1], yaw: p.yaw, s: p.s || 1 });
  }
  return by;
}

/** The meshes structures.js would make of `by` at `level`: one per kit per material, with its counts and bounds. */
function meshesOf(by, level) {
  const out = [];
  for (const [kitName, pieces] of by) {
    const kit = kits.get(kitName);
    if (!kit) continue;
    const merged = mergeSite(pieces, (name) => { const m = kit.get(name); return (m && m.lods[level]) || null; });
    for (const [material, a] of merged) {
      const P = a.position, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) { const v = P[i + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
      // (three's computeBoundingSphere: the box's middle, the farthest vertex from it)
      const mid = [0, 1, 2].map((c) => (lo[c] + hi[c]) / 2);
      let r2 = 0;
      for (let i = 0; i < P.length; i += 3) { const dx = P[i] - mid[0], dy = P[i + 1] - mid[1], dz = P[i + 2] - mid[2]; r2 = Math.max(r2, dx * dx + dy * dy + dz * dz); }
      const verts = P.length / 3;
      out.push({ kit: kitName, material, tris: a.index.length / 3, verts, bytes: verts * (12 + 12 + 4) + a.index.byteLength, lo, hi, radius: Math.sqrt(r2) });
    }
  }
  return out;
}

const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

/** Whether the circle (x, z, r) touches the camera's horizontal wedge (apex a, looking along d, half-angle h). */
function inWedge(x, z, r, a, d, h) {
  const vx = x - a[0], vz = z - a[1], along = vx * d[0] + vz * d[1], across = Math.abs(-vx * d[1] + vz * d[0]);
  if (Math.hypot(vx, vz) <= r) return true;
  // distance from the centre to the wedge's edge line, signed: inside the wedge when across <= along * tan(h)
  return across * Math.cos(h) - along * Math.sin(h) <= r && along > -r;
}

/**
 * `site` cut into cells of `C` m (a piece in the cell of its origin): each cell's CHUNKED materials its own meshes,
 * the other materials one mesh for the whole site (`whole`: drawn wherever the viewer is, as today).
 */
function cut(site, C) {
  const keys = new Map();
  for (const p of site.pieces) { const key = `${Math.floor((p.x - site.at[0]) / C)},${Math.floor((p.z - site.at[1]) / C)}`; if (!keys.has(key)) keys.set(key, []); keys.get(key).push(p); }
  const all = [], perCell = [];
  for (const list of keys.values()) {
    const set = new Set(list), ms = meshesOf(piecesByKit(site, (p) => set.has(p)), 0).filter((m) => CHUNKED.has(m.material));
    all.push(...ms);
    perCell.push(sum(ms, (m) => m.tris));
  }
  for (const m of meshesOf(piecesByKit(site), 0)) if (!CHUNKED.has(m.material)) all.push({ ...m, whole: true });
  return { all, perCell, cells: keys.size };
}

const rows = [];
for (const site of island.structures.sites) {
  const by = piecesByKit(site);
  const levels = [0, 1, 2].map((L) => {
    const ms = meshesOf(by, L);
    const lit = ms.filter((m) => LIT.has(m.material));
    return {
      level: L, calls: ms.length, tris: sum(ms, (m) => m.tris), verts: sum(ms, (m) => m.verts), bytes: sum(ms, (m) => m.bytes),
      shadowCalls: L === 0 ? lit.length : 0, shadowTris: L === 0 ? sum(lit, (m) => m.tris) : 0,
    };
  });
  const ms0 = meshesOf(by, 0);
  const lo = [0, 1, 2].map((c) => Math.min(...ms0.map((m) => m.lo[c]))), hi = [0, 1, 2].map((c) => Math.max(...ms0.map((m) => m.hi[c])));
  const materials = [...new Set(ms0.map((m) => m.material))].sort();
  const programs = [...new Set(ms0.map((m) => PROGRAM[m.material] || m.material))].sort();
  const instances = new Set(ms0.map((m) => (TEXTURED.has(m.material) ? `${m.material}:${m.kit}` : m.material))).size;
  const row = {
    id: site.id, cave: site.cave || null, radius: site.radius, pieces: site.pieces.length, kits: [...by.keys()],
    models: new Set(site.pieces.map((p) => p.m)).size,
    obstacles: (site.obstacles || []).length, polyPoints: sum(site.obstacles || [], (o) => (o.points ? o.points.length : 0)), decks: (site.decks || []).length,
    levels, materials, programs, instances,
    size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]].map((v) => +v.toFixed(1)),
    sphere: +Math.max(...ms0.map((m) => m.radius)).toFixed(1),
    cells: {},
  };
  // the same site cut into cells, a piece in the cell of its origin
  const scene = SCENES[site.id];
  let player = null, aim = null;
  if (scene) {
    const out = site.out || [0, -1], side = [-out[1], out[0]];
    const local = (q) => [out[0] * q[0] + side[0] * q[1], out[1] * q[0] + side[1] * q[1]];
    player = local(scene.player);
    const look = local(scene.look), d = [look[0] - player[0], look[1] - player[1]], n = Math.hypot(d[0], d[1]);
    aim = [d[0] / n, d[1] / n];
    // the camera stands `distance` m behind the fighter (main.js follow camera)
    const eye = [player[0] - aim[0] * cam.distance, player[1] - aim[1] * cam.distance];
    const visible = (m) => inWedge((m.lo[0] + m.hi[0]) / 2, (m.lo[2] + m.hi[2]) / 2, Math.hypot(m.hi[0] - m.lo[0], m.hi[2] - m.lo[2]) / 2, eye, aim, HALF_FOV);
    const shadowed = (m) => m.hi[0] >= player[0] - sh.half && m.lo[0] <= player[0] + sh.half && m.hi[2] >= player[1] - sh.half && m.lo[2] <= player[1] + sh.half;
    row.scene = { name: scene.name, player: player.map((v) => +v.toFixed(1)), aim: aim.map((v) => +v.toFixed(2)) };
    // today: one mesh per kit per material for the whole site; its sphere holds the camera, so all of it is drawn
    row.scene.whole = { calls: ms0.length, tris: row.levels[0].tris, visCalls: sum(ms0, (m) => (visible(m) ? 1 : 0)), visTris: sum(ms0, (m) => (visible(m) ? m.tris : 0)),
      shadowCalls: sum(ms0, (m) => (LIT.has(m.material) && shadowed(m) ? 1 : 0)), shadowTris: sum(ms0, (m) => (LIT.has(m.material) && shadowed(m) ? m.tris : 0)) };
    for (const C of CELLS) {
      const { all, perCell, cells } = cut(site, C);
      row.cells[C] = {
        cells, calls: all.length, maxCellTris: Math.max(...perCell),
        visCalls: sum(all, (m) => (m.whole || visible(m) ? 1 : 0)), visTris: sum(all, (m) => (m.whole || visible(m) ? m.tris : 0)),
        shadowCalls: sum(all, (m) => (LIT.has(m.material) && shadowed(m) ? 1 : 0)), shadowTris: sum(all, (m) => (LIT.has(m.material) && shadowed(m) ? m.tris : 0)),
      };
    }
  } else {
    for (const C of CELLS) { const { all, perCell, cells } = cut(site, C); row.cells[C] = { cells, calls: all.length, maxCellTris: Math.max(...perCell) }; }
  }
  rows.push(row);
}

if (flags.json) console.log(JSON.stringify(rows, null, 1));
const k = (n) => (n >= 10000 ? `${(n / 1000).toFixed(1)} K` : String(n));
const L = [];
L.push('Per site and level: draw calls / triangles / vertices / geometry KB (position, normal, colour, index as uploaded); level 0 also its shadow casters.', '');
L.push('| site | pieces (models) | kits | lod0 calls / tris / verts / KB | shadow casters lod0 | lod1 calls / tris | lod2 calls / tris | materials (programs; instances) | size x / y / z m | largest mesh sphere r m | obstacles (poly points) / decks |');
L.push('|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  const [a, b, c] = r.levels;
  L.push(`| ${r.id}${r.cave ? ` (${r.cave})` : ''} | ${r.pieces} (${r.models}) | ${r.kits.join(', ')} | ${a.calls} / ${k(a.tris)} / ${k(a.verts)} / ${(a.bytes / 1024).toFixed(0)} | ${a.shadowCalls} / ${k(a.shadowTris)} | ${b.calls} / ${k(b.tris)} | ${c.calls} / ${k(c.tris)} | ${r.materials.join(' ')} (${r.programs.length}; ${r.instances}) | ${r.size.join(' / ')} | ${r.sphere} | ${r.obstacles} (${r.polyPoints}) / ${r.decks} |`);
}
L.push('', `Cut into cells (lod0), seen from the village cameras (plan-view estimate; see the header): calls / triangles the view and the ${2 * sh.half} m shadow square draw.`, '');
L.push(`| site | camera | whole site today: view | shadow | ${CELLS.map((C) => `${C} m cells: cells, calls in all | view | shadow`).join(' | ')} |`);
L.push(`|---|---|---|---|${CELLS.map(() => '---|---|---').join('|')}|`);
for (const r of rows) {
  if (!r.scene) { L.push(`| ${r.id} | none | ${r.levels[0].calls} / ${k(r.levels[0].tris)} | ${r.levels[0].shadowCalls} / ${k(r.levels[0].shadowTris)} | ${CELLS.map((C) => `${r.cells[C].cells}, ${r.cells[C].calls} | | `).join(' | ')} |`); continue; }
  const w = r.scene.whole;
  // (today every mesh's sphere holds the camera: all of it is drawn whatever the wedge says)
  L.push(`| ${r.id} | ${r.scene.name} | ${w.calls} / ${k(w.tris)} | ${r.levels[0].shadowCalls} / ${k(r.levels[0].shadowTris)} | ${CELLS.map((C) => { const c = r.cells[C]; return `${c.cells}, ${c.calls} | ${c.visCalls} / ${k(c.visTris)} | ${c.shadowCalls} / ${k(c.shadowTris)}`; }).join(' | ')} |`);
}
const text = L.join('\n') + '\n';
if (flags.md) writeFileSync(flags.md, text);
if (!flags.json) process.stdout.write(text);
