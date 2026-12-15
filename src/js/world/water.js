/**
 * The open world's water and lava (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Water and lava"; the owner's
 * specification, design/mata-nui/reference/ENV_OVERHAUL_SPEC.txt section 16, "Water, waterfalls and lava").
 *
 *   the sea     a grid at y = 0 that follows the viewer, fine about him (`anim.grid`) and ever coarser out to the
 *               horizon; how deep it is at a point, and how far out to sea from a shoreline smooth below the height
 *               grid's cell, come from one texture made of the height field when the island loads (shoreData.js):
 *               shallows clear over the sand, the deep opaque and dark, and its edge a smooth line a little out to
 *               sea from the stair the land's 3 m samples draw (`coast`). Near the viewer it rises and falls with a
 *               swell that rolls in to the shore along the depth's contours (a cross sea further out), its crests
 *               breaking into surf in the shallows; on the shore the swash runs up the sand and draws back, a line of
 *               foam at its front, leaving the sand it bares glossy and wet until it dries. Beyond `seaLod` m only
 *               its large ripples and the sun's broad highlight are drawn (the performance ladder: setPerf)
 *   fresh water the lakes and rivers the pipeline marked (fluid.bin, fluidh.bin): a mesh over the wet samples at
 *               their own surface height, widened by a ring of samples so the surface runs into its banks (and,
 *               where the land falls away from it, down into the ground: a pool spilling onto a beach never ends in
 *               the air); rivers flow down their own slope. Its own colours (`fresh`): greener and clearer than the sea
 *   lava        the same mesh for the samples marked lava: crust plates creeping slowly downhill along its way
 *               (smoothed over the grid's staircases), whole and dark at its banks with hairline cracks glowing in it,
 *               parting wider toward the middle of its channel (how far a vertex is from the bank: surveyFluid), open
 *               and molten where it runs fast, where it falls and where a fall lands; its fine grain only near the
 *               camera. Opaque, drawn before the ground it lies on (`lava.order`): its bed is never shaded
 *   falls       where either surface stands steep (a waterfall - Naho Falls - and the lava falls) its pattern is laid
 *               on the fall's own face (fallData.js, once at load): across it metres along the lip, constant down a
 *               thread; down it the seconds a parcel takes from the lip, at a speed that grows with how far it has
 *               fallen (about the root of 2 g x the drop: `run`) - so a pattern run down it by time draws out as the
 *               fall gathers speed, never flips where the lip runs slantwise over the grid and never stretches however
 *               the face leans. Water: a glassy, darker lip bending over (its own smooth normal from the slope at its
 *               corners, the sky in it in long streaks), a band of white where it tears over the brink, breaking lower
 *               down into long thin white threads (how far it has fallen: surveyFluid), white where it thins over the
 *               rock at its sides, a band of white where it strikes the pool along its true foot line, and a boil of
 *               foam where it lands; lava: molten, threads of cooling rock drawn down it, hotter where its crust tears
 *               open over the brink and where it strikes the lava below
 *   spray       a splash of droplets thrown out of the pool and mist at the foot of every waterfall, steam where lava
 *               falls (spray.js): sprites on the falls' feet (surveyFluid) nearest the viewer, one draw call a kind
 *               while one is near, fading with distance and gone past each kind's `reach`; how many follows the
 *               performance ladder (setPerf)
 *
 * Everything moves on the GPU, by the shaders' time alone (no mesh is touched after it is built): two layers of
 * ripples driven by the wind in different directions and at different speeds (`anim.wind`), weaker on a lake
 * than on the sea; on a river carried downstream as well, in two copies half a cycle apart and cross-faded (the
 * lava's way), so that the pattern never smears however long it runs; the sun glittering on the smallest
 * ripples (`anim.glint`). Every offset that grows with time is taken modulo its pattern's repeat, so a phone's
 * float precision never runs out. (The water under the ground - Onu-Koro's stream - is a village kit's, drawn by
 * structures.js streamMaterial with these same patterns: `textures`.)
 *
 * surveyFluid(), buildFluidGeometry(), fluidBlocks() and seaLines() are pure (unit-tested; the shore field: shoreData.js;
 * the falls' faces: fallData.js); the rest is three.js.
 */
import * as THREE from 'three';
import { HORIZON_GLSL, horizonFallback } from './horizon.js';
import { FLUID } from './worldData.js';
import { noiseBytes, rippleNormalBytes } from './noise.js';
import { gradeUniforms } from './nightGrade.js';
import { createSpray } from './spray.js';
import { shoreField, packShore } from './shoreData.js';
import { fluidSurface, fallFaces } from './fallData.js';

// the eight neighbours of a sample: their offsets across, along, and how far away they are (in cells)
const DI = [1, -1, 0, 0, 1, 1, -1, -1], DK = [0, 0, 1, -1, 1, -1, 1, -1], DR = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

/** A binary min-heap of (slot, distance) pairs, for surveyFluid's distances to the bank. */
function heap() {
  const s = [], d = [];
  return {
    get size() { return s.length; },
    push(slot, dist) {
      s.push(slot); d.push(dist);
      for (let i = s.length - 1; i > 0;) {
        const up = (i - 1) >> 1;
        if (d[up] <= d[i]) break;
        const ts = s[up], td = d[up]; s[up] = s[i]; d[up] = d[i]; s[i] = ts; d[i] = td; i = up;
      }
    },
    pop(out) {
      out[0] = s[0]; out[1] = d[0];
      const ls = s.pop(), ld = d.pop();
      if (s.length) {
        s[0] = ls; d[0] = ld;
        for (let i = 0; ;) {
          const a = i * 2 + 1, b = a + 1;
          let m = i;
          if (a < s.length && d[a] < d[m]) m = a;
          if (b < s.length && d[b] < d[m]) m = b;
          if (m === i) break;
          const ts = s[m], td = d[m]; s[m] = s[i]; d[m] = d[i]; s[i] = ts; d[i] = td; i = m;
        }
      }
      return out;
    },
  };
}

/**
 * How one fluid lies on the grid. Per sample of `kind`: how far its surface has dropped down steep ground since it
 * last ran gently (`drop`, m: 0 on a lake, a river and a fall's lip, growing down the face; a gentle step keeps
 * `keep` of it), how far it is from its bank (`bank`, m, up to `bankCap`: from where the ground stands out of it) and how much it boils where a fall lands
 * (`boil`, 0..1: full under a fall of `boil[0]` m, out to `boil[1]` m a metre of drop, within `boil[2]`..`boil[3]` m,
 * on surface no more than `boilRise` m above or below the landing). And the falls' feet: where each lands - on down
 * gentler slopes from the last steep step for up to `settle` samples, until the surface lies flatter than `flat`
 * (rise over run), or the sea where a fall runs off the land - merged to no two within `spacing` m (the bigger
 * kept). A step of the surface is a fall from `steep` (rise over run); a fall dropping less than `minDrop` m has no
 * foot. With `vent` [m from the bank, m apart]: `vents`, places at least that far out on wide open fluid (the
 * middle of a lake of lava, where it smokes), no two closer than that apart. Pure (unit-tested): run once when the
 * meshes are built.
 * @param {{field:object, fluid:Uint8Array, fluidLevel:Float32Array}} world
 * @param {number} kind FLUID.WATER or FLUID.LAVA
 * @param {{steep:number, keep:number, minDrop:number, settle:number, flat:number, spacing:number, boil:number[], boilRise:number, bankCap:number, vent?:number[]}} o
 * @returns {{slot:Map<number, number>, cells:Int32Array, drop:Float32Array, bank:Float32Array, boil:Float32Array,
 *   feet:{x:number, y:number, z:number, drop:number, dx:number, dz:number}[], landings:object[], vents:{x:number, y:number, z:number}[]}}
 *   `slot.get(sample index)`: where a sample's numbers are in the arrays; a foot's (dx, dz): the way its fall runs
 */
export function surveyFluid(world, kind, o) {
  const F = world.field, nx = F.nx, nz = F.nz, fluid = world.fluid, level = world.fluidLevel, c = F.cell;
  const list = [];
  for (let p = 0; p < nx * nz; p++) if (fluid[p] === kind) list.push(p);
  list.sort((a, b) => level[b] - level[a] || a - b);              // (highest first: what runs into a sample comes before it)
  const n = list.length, cells = Int32Array.from(list), slot = new Map();
  for (let s = 0; s < n; s++) slot.set(cells[s], s);
  const drop = new Float32Array(n), bank = new Float32Array(n), boil = new Float32Array(n), from = new Int32Array(n).fill(-1);
  const wetAt = (i, k) => (i < 0 || k < 0 || i >= nx || k >= nz ? undefined : slot.get(k * nx + i));
  // how far each has fallen: the most that runs into it - a steep step adds its height, a gentle one keeps `keep`
  for (let s = 0; s < n; s++) {
    const p = cells[s], i = p % nx, k = (p - i) / nx, L = level[p];
    let best = 0, step = 0;
    for (let e = 0; e < 8; e++) {
      const di = DI[e], dk = DK[e];
      const t = wetAt(i + di, k + dk);
      if (t === undefined) continue;
      const dh = level[cells[t]] - L;
      if (dh <= 1e-3) continue;
      if (dh / (DR[e] * c) >= o.steep) {
        if (drop[t] + dh > best) best = drop[t] + dh;
        if (dh > step) { step = dh; from[s] = t; }
      } else if (drop[t] * o.keep > best) best = drop[t] * o.keep;
    }
    drop[s] = best;
  }
  // the landings: a sample a fall steps down into with nothing steep running on from it
  const landings = [];
  for (let s = 0; s < n; s++) {
    if (from[s] < 0 || drop[s] < o.minDrop) continue;
    const p = cells[s], i = p % nx, k = (p - i) / nx, L = level[p];
    let steepOut = false, lower = false, sea = -1;
    for (let e = 0; e < 8; e++) {
      const di = DI[e], dk = DK[e];
      const ii = i + di, kk = k + dk;
      if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
      const q = kk * nx + ii, t = slot.get(q);
      if (t !== undefined) {
        const dh = L - level[q];
        if (dh > 1e-3) { lower = true; if (dh / (DR[e] * c) >= o.steep) steepOut = true; }
      } else if (!fluid[q] && F.h[q] < 0) sea = q;
    }
    if (steepOut) continue;                                         // (still falling)
    const fp = cells[from[s]], fi = fp % nx, fk = (fp - fi) / nx, l = Math.hypot(i - fi, k - fk);
    const dx = (i - fi) / l, dz = (k - fk) / l;
    if (!lower && sea >= 0) {                                       // off the land into the sea
      const si = sea % nx, sk = (sea - si) / nx;
      landings.push({ x: F.x0 + si * c, y: 0, z: F.z0 + sk * c, drop: drop[s] + Math.max(0, L), dx, dz });
      continue;
    }
    let at = s;
    for (let m = 0; m < o.settle; m++) {
      const ap = cells[at], ai = ap % nx, ak = (ap - ai) / nx;
      let next = -1, most = o.flat;
      for (let e = 0; e < 8; e++) {
      const di = DI[e], dk = DK[e];
        const t = wetAt(ai + di, ak + dk);
        if (t === undefined) continue;
        const slope = (level[ap] - level[cells[t]]) / (DR[e] * c);
        if (slope >= most) { most = slope; next = t; }
      }
      if (next < 0) break;
      at = next;
    }
    const ap = cells[at], ai = ap % nx, ak = (ap - ai) / nx;
    landings.push({ x: F.x0 + ai * c, y: level[ap], z: F.z0 + ak * c, drop: drop[s], dx, dz });
  }
  // the boil about each landing
  const [full, per, rMin, rMax] = o.boil;
  for (const f of landings) {
    const strength = Math.min(1, f.drop / full), R = Math.min(rMax, Math.max(rMin, f.drop * per)), r = Math.ceil(R / c);
    const fi = Math.round((f.x - F.x0) / c), fk = Math.round((f.z - F.z0) / c);
    for (let dk = -r; dk <= r; dk++) for (let di = -r; di <= r; di++) {
      const t = wetAt(fi + di, fk + dk), dd = Math.hypot(di, dk) * c;
      if (t === undefined || dd >= R || Math.abs(level[cells[t]] - f.y) > o.boilRise) continue;
      const v = strength * (1 - dd / R) ** 2;
      if (v > boil[t]) boil[t] = v;
    }
  }
  // the feet: the landings, no two within `spacing` m (the bigger fall kept)
  const feet = [];
  for (const f of [...landings].sort((a, b) => b.drop - a.drop)) {
    if (!feet.some((g) => Math.hypot(g.x - f.x, g.z - f.z) < o.spacing)) feet.push(f);
  }
  // how far from the bank: from the samples beside one (half a cell from it) inward, by the shortest way over the
  // grid. The bank is where the ground stands out of the fluid: a sample of it whose ground is at or over its surface
  // (the pipeline's fluid runs on under a rising shore) is bank itself
  bank.fill(o.bankCap);
  const h = heap();
  for (let s = 0; s < n; s++) {
    const p = cells[s], i = p % nx, k = (p - i) / nx;
    if (level[p] <= F.h[p]) { bank[s] = 0; h.push(s, 0); continue; }
    for (let e = 0; e < 8; e++) {
      const di = DI[e], dk = DK[e];
      const ii = i + di, kk = k + dk;
      if (ii < 0 || kk < 0 || ii >= nx || kk >= nz || fluid[kk * nx + ii] !== kind) { bank[s] = Math.min(o.bankCap, c * 0.5); h.push(s, bank[s]); break; }
    }
  }
  const top = [0, 0];
  while (h.size) {
    const [s, d] = h.pop(top);
    if (d > bank[s]) continue;
    const p = cells[s], i = p % nx, k = (p - i) / nx;
    for (let e = 0; e < 8; e++) {
      const di = DI[e], dk = DK[e];
      const t = wetAt(i + di, k + dk);
      if (t === undefined) continue;
      const nd = d + DR[e] * c;
      if (nd < bank[t]) { bank[t] = nd; h.push(t, nd); }
    }
  }
  // the vents: far out on wide open fluid, spaced
  const vents = [];
  if (o.vent) {
    for (let s2 = 0; s2 < n; s2++) {
      if (bank[s2] < o.vent[0]) continue;
      const p = cells[s2], i = p % nx, k = (p - i) / nx, x = F.x0 + i * c, z = F.z0 + k * c;
      if (!vents.some((v) => Math.hypot(v.x - x, v.z - z) < o.vent[1])) vents.push({ x, y: level[p], z });
    }
  }
  return { slot, cells, drop, bank, boil, feet, landings, vents };
}

/**
 * The surface mesh of one kind of fluid over a block of the grid. Each grid square is split along the diagonal whose
 * corners stand closer in height (a fall's edge running across the grid is chamfered, not cut into teeth). The block
 * draws the cells between its samples; it reads the samples one beyond it as well, so a vertex on its edge has the
 * same slope (and flow, and fall) as the neighbouring block's copy of it, and blocks laid edge to edge (fluidBlocks)
 * meet without a seam and without drawing any cell twice.
 * @param {{field:object, fluid:Uint8Array, fluidLevel:Float32Array}} world
 * @param {number} kind FLUID.WATER or FLUID.LAVA
 * @param {{i0:number, k0:number, i1:number, k1:number}} block grid samples (inclusive) the block spans
 * @param {object} [survey] surveyFluid()'s result for `kind`: its numbers go on the vertices (`fall`)
 * @param {number} [sink] m under its own ground the ring's surface is put where the ground is lower than the fluid
 * @param {object} [faces] fallFaces()'s result for `kind` (fallData.js): the falls' faces on the vertices (`face`),
 *   and the way smoothed over the grid's staircases (`flow`)
 * @returns {null|{position:Float32Array, depth:Float32Array, flow:Float32Array, fall:Float32Array, face:Float32Array, index:Uint16Array, min:number, max:number}}
 *   depth: the fluid's depth at each vertex (negative on the bank); flow: its downhill direction and speed (x, z);
 *   fall: its steepness (1 - the surface normal's y), m it has fallen, how it boils, m from its bank (4 a vertex);
 *   face: on a fall and about it, m across it, s from its lip, s its drop takes to fall, m over its foot (4 a
 *   vertex; nought elsewhere)
 */
export function buildFluidGeometry(world, kind, block, survey = null, sink = 0.05, faces = null) {
  const F = world.field, nx = F.nx, nz = F.nz, fluid = world.fluid;
  // (the samples read: the block's and one more about it)
  const e0 = block.i0 - 1, f0 = block.k0 - 1, w = block.i1 - block.i0 + 3, d = block.k1 - block.k0 + 3;
  // each sample's surface: its own if it is wet, else the mean of its wet neighbours (the widening ring) - but never
  // over its own ground: where the land falls away from the water the ring runs down into it (fluidSurface)
  const surf = new Float32Array(w * d).fill(NaN), wet = new Uint8Array(w * d), fd = new Float32Array(w * d * 3);
  let any = false;
  for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) {
    const i = e0 + a, k = f0 + b, q = b * w + a;
    if (i < 0 || k < 0 || i >= nx || k >= nz) continue;
    const p = k * nx + i;
    surf[q] = fluidSurface(world, kind, i, k, sink);
    if (fluid[p] === kind) {
      wet[q] = 1; any = true;
      const t = survey ? survey.slot.get(p) : undefined;
      if (t !== undefined) { fd[q * 3] = survey.drop[t]; fd[q * 3 + 1] = survey.boil[t]; fd[q * 3 + 2] = survey.bank[t]; }
      continue;
    }
    if (!(surf[q] === surf[q]) || !survey) continue;
    let n = 0, dr = 0, bo = 0;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, kk = k + dk;
      if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
      const r = kk * nx + ii;
      if (fluid[r] !== kind) continue;
      n++;
      const t = survey.slot.get(r);
      if (t !== undefined) { dr += survey.drop[t]; bo += survey.boil[t]; }
    }
    fd[q * 3] = dr / n; fd[q * 3 + 1] = bo / n;
  }
  if (!any) return null;
  const id = new Int32Array(w * d).fill(-1);
  const pos = [], dep = [], flow = [], fall = [], face = [], idx = [];
  let min = Infinity, max = -Infinity;
  const vertex = (a, b) => {
    const q = b * w + a;
    if (id[q] >= 0) return id[q];
    const i = e0 + a, k = f0 + b, y = surf[q], p = k * nx + i;
    pos.push(F.x0 + i * F.cell, y, F.z0 + k * F.cell);
    dep.push(y - F.at(i, k));
    // downhill along the surface (rivers; a lake's surface is level: no flow)
    const sx = (surf[q + 1] === surf[q + 1] ? surf[q + 1] : y) - (surf[q - 1] === surf[q - 1] ? surf[q - 1] : y);
    const sz = (surf[q + w] === surf[q + w] ? surf[q + w] : y) - (surf[q - w] === surf[q - w] ? surf[q - w] : y);
    const g = Math.hypot(sx, sz) / (2 * F.cell), l = Math.hypot(sx, sz) || 1;
    const speed = Math.min(2, g * 12);                  // 0 on a lake, 1 on a slope of about 8 %, 2 from twice that (white water)
    const j = faces ? faces.index.get(p) : undefined;   // (the way smoothed over the grid's staircases: fallData.js)
    if (j !== undefined) flow.push(faces.flow[j * 2], faces.flow[j * 2 + 1]); else flow.push((-sx / l) * speed, (-sz / l) * speed);
    fall.push(1 - 1 / Math.sqrt(1 + g * g), fd[q * 3], fd[q * 3 + 1], fd[q * 3 + 2]);
    const t = faces ? faces.slot.get(p) : undefined;
    if (t !== undefined) face.push(faces.face[t * 4], faces.face[t * 4 + 1], faces.face[t * 4 + 2], faces.face[t * 4 + 3]);
    else face.push(0, 0, 0, 0);
    if (y < min) min = y; if (y > max) max = y;
    return (id[q] = pos.length / 3 - 1);
  };
  // (the cells between the block's own samples: from the second sample read to the last but one)
  for (let b = 1; b + 2 < d; b++) for (let a = 1; a + 2 < w; a++) {
    const q = b * w + a;
    if (!(surf[q] === surf[q] && surf[q + 1] === surf[q + 1] && surf[q + w] === surf[q + w] && surf[q + w + 1] === surf[q + w + 1])) continue;
    if (!(wet[q] || wet[q + 1] || wet[q + w] || wet[q + w + 1])) continue;
    const v00 = vertex(a, b), v10 = vertex(a + 1, b), v01 = vertex(a, b + 1), v11 = vertex(a + 1, b + 1);
    if (Math.abs(surf[q] - surf[q + w + 1]) < Math.abs(surf[q + 1] - surf[q + w])) idx.push(v00, v01, v11, v00, v11, v10);
    else idx.push(v00, v01, v10, v10, v01, v11);
  }
  if (!idx.length) return null;
  return { position: new Float32Array(pos), depth: new Float32Array(dep), flow: new Float32Array(flow), fall: new Float32Array(fall), face: new Float32Array(face), index: new Uint16Array(idx), min, max };
}

/**
 * The blocks the fresh water's and the lava's meshes are cut into: `size` cells a side over a grid of nx x nz
 * samples, edge to edge - each block's last row of samples is the next one's first, so every cell is in one block
 * (they used to overlap by two cells: drawn twice, the water blended twice and the lava's two copies z-fighting).
 * @returns {{i0:number, k0:number, i1:number, k1:number}[]} each block's samples (inclusive), as buildFluidGeometry takes them
 */
export function fluidBlocks(nx, nz, size) {
  const out = [];
  for (let k0 = 0; k0 < nz - 1; k0 += size) for (let i0 = 0; i0 < nx - 1; i0 += size) {
    out.push({ i0, k0, i1: Math.min(nx - 1, i0 + size), k1: Math.min(nz - 1, k0 + size) });
  }
  return out;
}

/**
 * Where the sea's grid lines lie along one axis, from its middle: every `cell` m to `half` m, then each `grow`
 * times further than the last, to `far` m. The sea moves with the viewer in whole cells, so its fine lines stay
 * on the same places of the world and the swell they carry does not swim.
 * @returns {number[]} ascending, symmetric about 0
 */
export function seaLines(cell, half, far, grow = 1.6) {
  const n = Math.floor(half / cell), fine = [];
  for (let i = -n; i <= n; i++) fine.push(i * cell);
  const out = [];
  for (let v = n * cell * grow; v < far; v *= grow) out.push(v);
  out.push(far);
  return [...out.map((v) => -v).reverse(), ...fine, ...out];
}

const COMMON_VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute float aDepth;
attribute vec2 aFlow;
attribute vec4 aFall;
attribute vec4 aFace;      // a fall's face (fallData.js): m across it, s from its lip, s its drop takes to fall, m over its foot
varying vec3 vWorld;
varying float vDepth, vLift;
varying vec2 vFlow, vTilt;
varying vec4 vFall, vFace;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vDepth = aDepth;
  vFlow = aFlow;
  vFall = aFall;
  vFace = aFace;
  vLift = 0.0; vTilt = vec2(0.0);
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

// the swell's height at a point of the sea `depth` m deep: near the shore its crests follow the depth's contours
// and roll in (the phase grows with depth and time: a crest moves to shallower water), closer together as it
// shoals; out in the deep a cross sea of two long waves. It dies away to nothing a metre deep: lifted nearer the
// edge, the sea would climb a flat beach by metres and its edge would follow the sea grid's cells, not the sand
const SWELL = /* glsl */`
float swellPhase(float depth) { return depth / uSwell.y * 6.2831853 + fract(uTime * uSwell.z) * 6.2831853; }
float swell(vec2 xz, float depth) {
  float t = fract(uTime * uSwell.z) * 6.2831853;
  float shore = sin(swellPhase(depth));
  float open = 0.6 * sin(dot(xz, vec2(0.19, 0.11)) - t) + 0.4 * sin(dot(xz, vec2(-0.07, 0.23)) - t * 2.0);
  return uSwell.x * smoothstep(1.0, 4.0, depth) * mix(shore, open, smoothstep(2.5, 9.0, depth));
}`;

// the sea's: the swell lifts it about the viewer (its height and slope go on to the fragment)
const SEA_VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
uniform sampler2D tShore, tSurface;
uniform vec4 uGrid, uShore;
uniform vec2 uHalf, uViewer;
uniform float uTime, uSeaFine;
uniform vec4 uSwell;       // height m; metres of depth from one crest to the next; crests a second; m from the viewer where it has faded out
varying vec3 vWorld;
varying float vLift, vShade;
varying vec2 vTilt;
float seaDepth(vec2 xz) {
  vec2 guv = (xz - uGrid.xy) * uGrid.zw + uHalf;
  float r = textureLod(tShore, guv, 0.0).r;                     // (packShore: the root of the depth's share of uShore.w)
  return (r * r + step(1.0, max(abs(guv.x - 0.5), abs(guv.y - 0.5)) * 2.0)) * uShore.w;
}
${SWELL}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vLift = 0.0; vTilt = vec2(0.0);
  // the canopy's shade on it, read at its corners: on the fine grid about the viewer (uSeaFine m each way, its cells
  // about the size of the texture's) - none on the coarse rings beyond, where a corner would smear one tree's shade
  // over tens of metres
  vShade = max(textureLod(tSurface, (wp.xz - uGrid.xy) * uGrid.zw + uHalf, 0.0).a, step(uSeaFine + 0.5, max(abs(position.x), abs(position.z))));
  float fade = 1.0 - smoothstep(uSwell.w * 0.55, uSwell.w, length(wp.xz - uViewer));
  if (fade > 0.0) {
    const float e = 1.5;
    float h = swell(wp.xz, seaDepth(wp.xz));
    float hx = swell(wp.xz + vec2(e, 0.0), seaDepth(wp.xz + vec2(e, 0.0)));
    float hz = swell(wp.xz + vec2(0.0, e), seaDepth(wp.xz + vec2(0.0, e)));
    vLift = h * fade;
    vTilt = vec2(h - hx, h - hz) / e * fade;                     // (the surface's slope: its normal leans away from it)
    wp.y += vLift;
  }
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
// the fresh water's (lakes, rivers, falls; the sea's is SEA_FRAG)
// a fall's pattern (FRESH_FRAG, LAVA_FRAG): laid on its own face (fallData.js) - across it m along its lip, constant
// down a thread; down it the seconds a parcel takes from the lip, at a speed that grows with how far it has fallen -
// and run down it by time (each offset modulo its repeat): two layers, the threads (the noise's red) and broader,
// faster sheets (its green) skewed across them, so the two never line up. The time is the face's at the triangle's
// corners plus how much longer the pixel's own drop takes than theirs (fallT): a fall of 40 m in one cell of the grid
// still speeds up down it. Two reads of the noise (the old pattern on world x and z took four).
// The look's numbers and the time a parcel takes to fall (fallT): shared with the imported villages' own lava falls
// (villageFx.js), which lay the same pattern on their sheets.
export const FALL_TIME_GLSL = /* glsl */`
uniform vec4 uRun;         // a fall's run: m/s at its lip, m/s^2 it gathers speed at, its fastest m/s, the drop (m) it is that fast from
uniform vec4 uThreads;     // m across a repeat of the threads, s of fall a repeat runs over; the sheets' (m, s)
uniform vec4 uFallBand;    // m of drop its lip's band reaches down; m over its foot the foot's band reaches up; the sheets' skew (repeats across a second of fall); -
// seconds a parcel takes to fall d m from the lip (fallData.js fallTime)
float fallT(float d) {
  d = max(d, 0.0);
  float a = (sqrt(uRun.x * uRun.x + 2.0 * uRun.y * min(d, uRun.w)) - uRun.x) / uRun.y;
  return a + max(d - uRun.w, 0.0) / uRun.z;
}`;
const FALL_GLSL = /* glsl */`
${FALL_TIME_GLSL}
varying vec4 vFace;        // (COMMON_VERT)
vec2 fallPattern(float drop) {
  float tau = vFace.y + fallT(drop) - vFace.z;
  float th = texture2D(tNoise, vec2(vFace.x / uThreads.x, tau / uThreads.y - fract(uTime / uThreads.y))).r;
  float sh = texture2D(tNoise, vec2(vFace.x / uThreads.z + uFallBand.z * tau + 0.31, tau / uThreads.w - fract(uTime / uThreads.w) + 0.17)).g;
  return vec2(th, sh);
}`;

const FRESH_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tRipple, tNoise, tSurface;
uniform vec4 uGrid;        // world x0, z0 of the height grid; 1 / width, 1 / depth
uniform vec2 uHalf;        // half a pixel of the grid textures
uniform vec3 uShallow, uDeep, uHorizon, uZenith, uSunDir, uSunColor, uFoam;
uniform float uTime, uClarity, uSunScale;
uniform vec4 uWind;        // the large ripples' velocity (x, z) m/s, the small ones'
uniform vec3 uRipple;      // how strong; metres per repeat of the large layer, of the small
uniform vec2 uFlowK;       // m/s a river runs at flow 1; seconds a copy of its pattern runs before it is laid down again
uniform vec2 uFall;        // steepness (1 - normal.y) where a surface begins to fall, where it is all fall
uniform vec4 uFallLook;    // m of fall its lip stays glassy for, m by which it is all white water; the glassy water's darkness (x its colour); the boil's whiteness
uniform vec2 uGlint;       // how bright the glitter; metres per repeat of the ripples it comes from
uniform float uWaterK;     // how bright the water's own colour is at this hour (daynight.js: dark at night)
${HORIZON_GLSL}
${FALL_GLSL}
varying vec3 vWorld;
varying float vDepth, vLift;
varying vec2 vFlow, vTilt;
varying vec4 vFall;        // its steepness; m it has fallen since its lip; how it boils at a fall's foot; m from its bank
void main() {
  vec2 guv = (vWorld.xz - uGrid.xy) * uGrid.zw + uHalf;
  float depth = vDepth;
  float wet = depth + vLift * smoothstep(0.3, 1.5, depth);
  if (wet < -0.02) discard;                                     // (the bank: under the ground anyway)
  float shade = texture2D(tSurface, guv).a * mnSky(vWorld.xz);   // (the canopy's shade, the horizon's)
  vec3 V = cameraPosition - vWorld;
  float dist = length(V);
  V /= dist;
  // ripples: two layers moving with the wind in different directions and at different speeds (each offset taken
  // modulo the pattern's repeat); on a river carried downstream as well, in two copies half a cycle apart and
  // cross-faded, so that the pattern never smears however long it runs
  vec2 s = 1.0 / uRipple.yz;
  vec2 w1 = fract(uWind.xy * s.x * uTime), w2 = fract(uWind.zw * s.y * uTime);
  float moving = step(1e-4, dot(vFlow, vFlow));
  float ph = fract(uTime / uFlowK.y), ph2 = fract(uTime / uFlowK.y + 0.5), fw = abs(ph * 2.0 - 1.0) * moving;
  vec2 run = vFlow * uFlowK.x * uFlowK.y;                        // (how far a copy is carried over its cycle)
  vec2 xa = vWorld.xz - run * ph, xb = vWorld.xz - run * ph2;
  vec3 r1 = mix(texture2D(tRipple, xa * s.x - w1).xyz, texture2D(tRipple, xb * s.x - w1 + 0.37).xyz, fw);
  vec3 r2 = mix(texture2D(tRipple, xa * s.y - w2).xyz, texture2D(tRipple, xb * s.y - w2 + 0.61).xyz, fw);
  float n = mix(texture2D(tNoise, xa * 0.21 + fract(uTime * vec2(0.031, -0.023))).r, texture2D(tNoise, xb * 0.21 + 0.43).r, fw);
  r1 = r1 * 2.0 - 1.0; r2 = r2 * 2.0 - 1.0;
  float calm = uRipple.x / (1.0 + dist * 0.012);
  // the surface's own lean (a river on its slope, a fall's face bending over its lip: from the slope at the corners,
  // so it turns smoothly from one triangle to the next), tilted by the ripples and the swell
  vec2 fdir = vFlow / max(length(vFlow), 1e-4);
  float ny = 1.0 - vFall.x, nh = sqrt(max(0.0, 1.0 - ny * ny));
  vec3 Ns = vec3(fdir.x * nh, ny, fdir.y * nh);
  vec3 N = normalize(Ns * 1.25 + vec3((r1.x + r2.x * 0.6) * calm + vTilt.x * 1.25, 0.0, (r1.y + r2.y * 0.6) * calm + vTilt.y * 1.25));
  float facing = max(dot(V, N), 0.0);
  float fres = 0.03 + 0.97 * pow(1.0 - facing, 5.0);
  // the water's own colour by how much of it the light crosses
  float through = 1.0 - exp(-max(wet, 0.0) * uClarity);
  vec3 body = mix(uShallow, uDeep, through) * (0.42 + 0.58 * shade) * uWaterK;
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uHorizon, uZenith, clamp(R.y * 1.3, 0.0, 1.0));
  vec3 col = mix(body, sky, fres * 0.85);
  // the sun on it: its broad highlight, and a glitter off the smallest ripples (fast, gone with distance)
  vec3 g = texture2D(tRipple, vWorld.xz / uGlint.y + w2 * 3.0).xyz * 2.0 - 1.0;
  vec3 Rg = reflect(-V, normalize(N + vec3(g.x, 0.0, g.y) * 0.3 / (1.0 + dist * 0.05)));
  col += uSunColor * (pow(max(dot(R, uSunDir), 0.0), 180.0) * 1.6 + pow(max(dot(Rg, uSunDir), 0.0), 1200.0) * 5.0 * uGlint.x) * shade * uSunScale;
  // foam where it touches the shore, running up and back and breaking up with the ripples
  float lap = sin(fract(uTime * 0.143) * 6.2831853 + n * 6.0) * 0.5 + 0.5;
  float foam = smoothstep(0.09 + lap * 0.09, 0.0, wet + (n - 0.5) * 0.06) * step(0.0, wet);   // (a line at the shore, not the whole shallows)
  float fall = smoothstep(uFall.x, uFall.y, vFall.x);
  // rapids: white water where a river runs steep but does not fall (only where it really tumbles: a brook on a
  // hillside is not all froth)
  foam = max(foam, smoothstep(0.012, 0.04, vFall.x) * smoothstep(0.42, 0.8, n + 0.2) * (1.0 - fall));
  // a fall's foot: the water it brings down boils up white and spreads out, churning (two layers crossing, the
  // threshold breathing)
  float boil = vFall.z * uFallLook.w;
  if (boil > 0.004) {
    // (repeats of 10 and 5.3 m, moving at the same metres a second as before: at 3.4 m the billows stood in a grid)
    float b1 = texture2D(tNoise, vWorld.xz / 10.0 + fract(uTime * vec2(0.017, -0.0126))).a;
    float b2 = texture2D(tNoise, vWorld.xz / 5.3 + fract(uTime * vec2(-0.027, 0.0204))).b;
    float churn = b1 * 0.6 + b2 * 0.4 + 0.06 * sin(fract(uTime * 0.37) * 6.2831853 + b1 * 9.0);
    foam = max(foam, smoothstep(0.62 - 0.35 * boil, 0.9 - 0.3 * boil, churn) * smoothstep(0.0, 0.35, boil));
  }
  if (fall > 0.0) {
    // a fall: its pattern laid on its own face and run down it (FALL_GLSL): long thin threads, drawn out as it
    // gathers speed, broken by faster sheets
    vec2 pat = fallPattern(vFall.y);
    float th = pat.x, sh = pat.y;
    float th2 = th * 0.7 + sh * 0.3;
    float white = smoothstep(uFallLook.x, uFallLook.y, vFall.y);
    // the glassy lip: dark clear water bending over, the sky in it drawn out in long streaks
    vec3 across = vec3(-fdir.y, 0.0, fdir.x);
    vec3 Nf = normalize(Ns + across * (sh - 0.5) * 0.7);
    float ff = max(dot(V, Nf), 0.0), frf = 0.03 + 0.97 * pow(1.0 - ff, 5.0);
    vec3 Rf = reflect(-V, Nf);
    vec3 skyf = mix(uHorizon, uZenith, clamp(Rf.y * 1.3, 0.0, 1.0));
    vec3 glass = mix(body * uFallLook.z, skyf, 0.12 + 0.7 * frf) * (0.85 + 0.3 * th) + uSunColor * pow(max(dot(Rf, uSunDir), 0.0), 90.0) * 0.8 * shade * uSunScale;
    col = mix(col, glass, fall);
    // breaking white lower down: the threads thicken into white water as it falls (no thinner than a pixel's worth
    // of the pattern: no glitter far off)
    float thr = mix(0.8, 0.36, white), aa = fwidth(th2) * 1.5 + 0.015;
    foam = max(foam, fall * smoothstep(thr - aa, thr + 0.1 + aa, th2) * mix(0.6, 1.0, white));
    // where it thins over the rock at its sides it breaks white
    foam = max(foam, fall * (1.0 - smoothstep(0.04, 0.25, wet)) * smoothstep(0.45, 0.7, sh));
    // a band of white where it tears over the brink (its first metres of drop), broken by the threads; and one where
    // it strikes the pool, along its true foot line (vFace.w: m over where it lands), churned by both layers
    float lip = 1.0 - smoothstep(0.0, uFallBand.x, vFall.y);
    float foot = 1.0 - smoothstep(uFallBand.y * 0.3, uFallBand.y, vFace.w);
    foam = max(foam, fall * lip * smoothstep(0.3, 0.52, th + 0.22 * lip));
    foam = max(foam, fall * foot * smoothstep(0.32, 0.6, sh * 0.6 + th * 0.4 + 0.2 * foot));
  }
  col = mix(col, uFoam * (0.5 + 0.5 * shade) * (0.3 + 0.7 * uWaterK), foam * 0.85);
  // (the edge fades in over the first hand of depth: the shoreline is soft, whatever the ground's triangles do under
  // it; a fall hides the rock it runs over and meets the rock at its sides more softly)
  float alpha = clamp(0.2 + through * 0.9 + fres * 0.5 + foam, 0.0, 1.0);
  alpha = mix(alpha, max(alpha, 0.9), fall) * smoothstep(0.0, 0.11 + 0.3 * fall, wet);
  // fresh water that comes down to the sea fades into it (the sea, drawn under it, takes over)
  alpha *= 1.0 - step(vWorld.y - vDepth, 0.0) * (1.0 - smoothstep(0.02, 0.2, vWorld.y));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// the sea's. Its depth, and how far out to sea a point is from a shoreline smooth below the grid's cell, are one
// read of the shore texture (shoreData.js): its edge fades in from uShore.x m out (never sharper than a pixel and a
// half: no stair of pixels far off). Within uSeaLod m of the camera, its detail: the small ripples, the glitter, the
// surf, and on the shore the swash - the water running up the sand and drawing back, a line of foam at its front,
// the sand it bares glossy and wet until it dries; all of it in a branch, its textures read at a mip level worked
// out before it (textureLod: no derivatives in the branch, and no gradient reads - slow on phones' GPUs). Near, it
// reads 6 textures a pixel (the shore, the horizon's 2, the ripples' 2 layers, the glitter), far off 4; the canopy's
// shade is read at the grid's corners (SEA_VERT).
const SEA_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tRipple, tShore;
uniform vec4 uGrid;        // world x0, z0 of the height grid; 1 / width, 1 / depth
uniform vec2 uHalf;        // half a pixel of the grid textures
uniform vec3 uShallow, uDeep, uHorizon, uZenith, uSunDir, uSunColor, uFoam;
uniform float uTime, uClarity, uSunScale;
uniform vec4 uWind;        // the large ripples' velocity (x, z) m/s, the small ones'
uniform vec3 uRipple;      // how strong; metres per repeat of the large layer, of the small
uniform vec2 uGlint;       // how bright the glitter; metres per repeat of the ripples it comes from
uniform vec4 uSwell;       // (see SEA_VERT)
uniform float uWaterK;     // how bright the water's own colour is at this hour (daynight.js: dark at night)
uniform vec4 uShore;       // m out to sea from the smooth shoreline the edge stands, m it fades in over; m either side the texture holds; m of depth its 1 is
uniform vec4 uSwash;       // s a wave of the swash; the share of it running up; m of sand it bares at most; how far its phase drifts along the shore
uniform vec4 uSwashK;      // m the drift repeats over; m its front is ragged and soft over; m of foam at its front; m of depth from which it no longer draws back
uniform vec2 uFilm;        // s the sand it leaves takes to dry; how dark and glossy that sheet is
uniform vec2 uSeaLod;      // m from the camera the detail thins out from, to (x the performance ladder's shader level)
uniform vec2 uLodK;        // log2 of the texels a metre of the small ripples, of the glitter's ripples
${HORIZON_GLSL}
varying vec3 vWorld;
varying float vLift, vShade;
varying vec2 vTilt;
${SWELL}
void main() {
  vec2 guv = (vWorld.xz - uGrid.xy) * uGrid.zw + uHalf;
  vec2 ex = dFdx(vWorld.xz), ez = dFdy(vWorld.xz);
  float lw = 0.5 * log2(max(max(dot(ex, ex), dot(ez, ez)), 1e-8));   // (log2 of the metres a pixel spans: the detail's mip levels)
  vec2 sh = texture2D(tShore, guv).rg;
  float off = step(1.0, max(abs(guv.x - 0.5), abs(guv.y - 0.5)) * 2.0);   // (off the grid: the open sea)
  float depth = (sh.r * sh.r + off) * uShore.w;
  float sd = (sh.g * 2.0 - 1.0 + off) * uShore.z;
  float soft = max(uShore.y, fwidth(sd) * 1.5);
  if (sd < uShore.x) discard;                                   // (the wet sand and the land: no sea drawn there)
  float edge = smoothstep(uShore.x, uShore.x + soft, sd);
  // (as deep as the swell makes it here and now - where the water is deep enough for it: the lift comes from the
  // grid's corners, and at the water's edge it would wet the sand between a corner out in the sea and one ashore)
  float wet = depth + vLift * smoothstep(0.3, 1.5, depth);
  vec3 V = cameraPosition - vWorld;
  float dist = length(V);
  V /= dist;
  float near = 1.0 - smoothstep(uSeaLod.x, uSeaLod.y, dist);
  float shade = mnSky(vWorld.xz);                               // (the horizon's shade; near by, the canopy's too)
  // ripples: two layers moving with the wind in different directions and at different speeds (each offset taken
  // modulo the pattern's repeat); far off, the large alone
  vec2 s = 1.0 / uRipple.yz;
  vec2 w1 = fract(uWind.xy * s.x * uTime), w2 = fract(uWind.zw * s.y * uTime);
  vec3 r1 = texture2D(tRipple, vWorld.xz * s.x - w1).xyz * 2.0 - 1.0, r2 = vec3(0.0), g = vec3(0.0);
  float n = 0.5;
  if (near > 0.0) {
    vec4 q = textureLod(tRipple, vWorld.xz * s.y - w2, lw + uLodK.x);
    r2 = (q.xyz * 2.0 - 1.0) * near;
    // (what breaks up the foam and the swash's front: the small ripples' own height, in the same read, spread as
    // the noise texture's values are - no read of its own)
    n = clamp(q.w * 1.9 - 0.45, 0.0, 1.0);
    g = textureLod(tRipple, vWorld.xz / uGlint.y + w2 * 3.0, lw + uLodK.y).xyz * 2.0 - 1.0;
  }
  shade *= mix(1.0, vShade, near);                              // (the canopy's: SEA_VERT)
  float calm = uRipple.x / (1.0 + dist * 0.012);
  vec3 N = normalize(vec3((r1.x + r2.x * 0.6) * calm + vTilt.x * 1.25, 1.25, (r1.y + r2.y * 0.6) * calm + vTilt.y * 1.25));
  float facing = max(dot(V, N), 0.0);
  float fres = 0.03 + 0.97 * pow(1.0 - facing, 5.0);
  // the water's own colour by how much of it the light crosses
  float through = 1.0 - exp(-max(wet, 0.0) * uClarity);
  vec3 body = mix(uShallow, uDeep, through) * (0.42 + 0.58 * shade) * uWaterK;
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uHorizon, uZenith, clamp(R.y * 1.3, 0.0, 1.0));
  vec3 col = mix(body, sky, fres * 0.85);
  // the sun on it: its broad highlight (and near by a glitter off the smallest ripples)
  float sun = pow(max(dot(R, uSunDir), 0.0), 180.0) * 1.6;
  float foam = 0.0, cover = 1.0, film = 0.0;
  if (near > 0.0) {
    vec3 Rg = reflect(-V, normalize(N + vec3(g.x, 0.0, g.y) * 0.3 / (1.0 + dist * 0.05)));
    sun += pow(max(dot(Rg, uSunDir), 0.0), 1200.0) * 5.0 * uGlint.x * near;
    // the surf: each crest of the swell breaks white as it comes into the shallows, broken up by the ripples (from a
    // hand's depth out: nearer the edge the phase hardly changes across the band, and all of it would whiten at once)
    foam = smoothstep(0.8, 0.97, sin(swellPhase(depth))) * smoothstep(0.15, 0.5, depth) * smoothstep(1.9, 0.6, depth) * smoothstep(0.32, 0.72, n + 0.12) * 0.75;
    // the swash, on the band of the shore it runs over: up the sand fast and slowing, lingering, then drawing back
    // faster; its phase drifting slowly along the shore. Where the water is deeper it never bares the bottom
    if (sd < uShore.x + uSwash.z + uSwashK.y + uSwashK.z && depth < uSwashK.w) {
      vec2 a = vWorld.xz * (6.2831853 / uSwashK.x);
      float drift = 0.5 + 0.25 * (sin(a.x * 0.8 + a.y * 0.6) + sin(a.y * 1.31 - a.x * 0.79));
      float k = uSwash.y, ph = fract(uTime / uSwash.x + drift * uSwash.w);
      float back = ph < k ? 1.0 - ph / k : (ph - k) / (1.0 - k);
      back *= back;                                             // (0 at the top of its run, 1 drawn right back)
      float up = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(k * 0.6, k, ph));
      float on = 1.0 - smoothstep(uSwashK.w * 0.6, uSwashK.w, depth);
      float run = uSwash.z * (1.0 - smoothstep(uSwashK.w * 0.3, uSwashK.w * 0.8, depth));
      float front = uShore.x + run * back + (n - 0.5) * uSwashK.y;
      cover = mix(1.0, smoothstep(front, front + uSwashK.y, sd), on);
      // a line of foam at its front, whiter as it runs up, broken up by the ripples
      float lip = smoothstep(front - 0.1, front + 0.2, sd) * (1.0 - smoothstep(front + 0.2, front + uSwashK.z, sd));
      foam = max(foam, lip * smoothstep(0.25, 0.65, n + 0.3 * up) * mix(0.6, 1.0, up) * on);
      // the sand it has drawn back from: wet, drying (from when its front passed back over it)
      float at = clamp((sd - uShore.x) / max(run, 1e-3), 0.0, 1.0);
      float since = fract(ph - k - (1.0 - k) * sqrt(at)) * uSwash.x;
      film = (1.0 - smoothstep(0.0, uFilm.x, since)) * (1.0 - cover) * step(1e-3, run);
    }
    foam *= near; cover = mix(1.0, cover, near); film *= near;
  }
  col += uSunColor * sun * shade * uSunScale;
  col = mix(col, uFoam * (0.5 + 0.5 * shade) * (0.3 + 0.7 * uWaterK), foam * 0.85);
  // (the edge fades in from the smooth line out at sea: the shoreline is a curve, whatever the ground's samples do)
  float alpha = clamp(0.2 + through * 0.9 + fres * 0.5 + foam, 0.0, 1.0) * edge * cover;
  // the sheet of water draining from the bared sand: a gloss of the sky and the sun on it (darker looking down)
  float af = film * uFilm.y * edge * (1.0 - alpha);
  vec3 sheen = sky * (0.3 + 0.7 * fres) + uSunColor * sun * shade * uSunScale * 0.5;
  float a = alpha + af;
  gl_FragColor = vec4((col * alpha + sheen * af) / max(a, 1e-4), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const LAVA_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tNoise;
uniform float uTime;
uniform vec3 uCrust, uGlow, uCore;
uniform vec2 uFall;        // (the water's: steepness where a surface begins to fall, where it is all fall)
uniform vec2 uLava;        // m from its bank the crust is whole to, m from its bank it lies open from
uniform vec2 uLavaK;       // how much hotter a fall's foot boils; how far its creep opens it (x its flow)
uniform vec4 uCreep;       // the crust's repeat (1 / m); 1 / s a copy of it creeps before it is laid down again; how far a copy creeps over its cycle (repeats, x its flow)
uniform vec3 uLavaLod;     // m from the camera its fine grain thins out from, to (x the performance ladder's shader level); log2 of the grain's texels a metre
${FALL_GLSL}
varying vec3 vWorld;
varying float vDepth;
varying vec2 vFlow;
varying vec4 vFall;        // its steepness; m it has fallen; how it boils at a fall's foot; m from its bank
void main() {
  // (no discard: the lava is drawn before the ground - it lies on it - and where its ring runs under the bank the
  // ground drawn after it covers it; without one, the depth test rejects the hidden ground early)
  float fall = smoothstep(uFall.x, uFall.y, vFall.x);
  vec2 flow = vFlow / max(1.0, length(vFlow));          // (lava creeps: past a slope of 8 % it runs no faster)
  // how open it lies: crusted over at its banks, open toward the middle of its channel, where it runs, where it
  // falls and where a fall lands
  float open = clamp(max(smoothstep(uLava.x, uLava.y, vFall.w), length(flow) * uLavaK.y), 0.0, 1.0);
  open = max(open, max(fall, min(1.0, vFall.z * 2.0)));
  // the crust creeps downhill (the way smoothed over the grid's staircases: fallData.js), slowly, as a crust does:
  // two copies of the pattern half a cycle apart, cross-faded, so it never smears - and over a cycle a copy creeps
  // about a plate's width, no more, so it is not drawn out where the flow is faster beside slower
  vec2 uv = vWorld.xz * uCreep.x;
  vec2 f = (flow * 0.9 + vec2(0.012, 0.007)) * uCreep.z;
  float ph = fract(uTime * uCreep.y), ph2 = fract(uTime * uCreep.y + 0.5), w = abs(ph * 2.0 - 1.0);
  float plates = mix(texture2D(tNoise, uv - f * ph).r, texture2D(tNoise, uv - f * ph2 + 0.37).r, w);
  float slow = texture2D(tNoise, uv * 0.23 + fract(uTime * 0.002)).a;
  // its fine grain, near the camera only (far off it is the grey its mips go to): read at a mip level worked out
  // before the branch (textureLod: no derivatives inside it)
  float dist = distance(cameraPosition, vWorld), near = 1.0 - smoothstep(uLavaLod.x, uLavaLod.y, dist), fine = 0.5;
  vec2 ex = dFdx(vWorld.xz), ez = dFdy(vWorld.xz);
  float lod = 0.5 * log2(max(max(dot(ex, ex), dot(ez, ez)), 1e-8)) + uLavaLod.z;
  if (near > 0.0) {
    fine = mix(0.5, mix(textureLod(tNoise, uv * 3.7 - f * ph * 3.7, lod).b, textureLod(tNoise, uv * 3.7 - f * ph2 * 3.7 + 0.61, lod).b, w), near);
  }
  // hot where the plates part (the pattern's middle line), hottest at its middle: wide where it lies open, hairline
  // cracks in the crust at its banks - each at least a pixel's worth of the pattern wide, and dimmer by as much (no
  // glitter far off)
  float width = mix(0.035, 0.15 + 0.06 * slow, open), px = fwidth(plates) + 1e-4;
  float crack = (1.0 - smoothstep(0.0, width + px, abs(plates - 0.5))) * min(1.0, 2.0 * width / (width + px));
  float heat = crack * mix(0.72, 1.0, open) + open * ((fine - 0.5) * 0.3 + (slow - 0.5) * 0.4);
  heat = clamp(heat, 0.0, 1.0) * (0.85 + 0.15 * sin(fract(uTime * 0.2069) * 6.2831853 + slow * 12.0));
  if (fall > 0.0) {
    // falling lava has no time to crust over: it glows, threads of cooling rock drawn down it and running with it,
    // drawn out as it gathers speed (FALL_GLSL); hotter where the crust tears open over the brink and where it
    // strikes the pool below (vFace.w: m over where it lands)
    vec2 pat = fallPattern(vFall.y);
    float lip = 1.0 - smoothstep(0.0, uFallBand.x, vFall.y);
    float foot = 1.0 - smoothstep(uFallBand.y * 0.3, uFallBand.y, vFace.w);
    float s = pat.x * 0.62 + pat.y * 0.38;
    heat = mix(heat, clamp(0.45 + 1.4 * (s - 0.5) + 0.3 * max(lip, foot) * pat.y, 0.12, 0.97), fall);
  }
  // a fall's foot: churned up, hotter
  heat = clamp(heat + vFall.z * uLavaK.x * (0.6 + 0.4 * fine), 0.0, 1.0);
  vec3 col = mix(uCrust * (0.7 + 0.6 * fine) * mix(0.8, 1.0, open), uGlow, smoothstep(0.25, 0.7, heat));
  col = mix(col, uCore, smoothstep(0.72, 1.0, heat));
  // the shore's cooled rim
  col = mix(uCrust * 0.8, col, smoothstep(0.0, 0.35, vDepth));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const lin = (hex) => new THREE.Color(hex);   // (linear working colour: the shaders tone-map and encode)

/**
 * A fall's look (FALL_TIME_GLSL's uniforms) for one kind: its run (fallTime's, and the drop from which it is at its
 * fastest), its pattern's repeats, its bands.
 * @param {number[]} run [m/s at the lip, m/s^2, fastest m/s]
 * @param {number[]} threads [m across a repeat of the threads, s of fall it runs over, the sheets' m, s]
 * @param {number} skew the sheets' skew (repeats across a second of fall)
 * @param {number[]} band [m of drop the lip's band reaches down, m over its foot the foot's band reaches up]
 */
export function fallLookUniforms(run, threads, skew, band) {
  return {
    uRun: { value: new THREE.Vector4(run[0], run[1], run[2], (run[2] * run[2] - run[0] * run[0]) / (2 * run[1])) },
    uThreads: { value: new THREE.Vector4(...threads) }, uFallBand: { value: new THREE.Vector4(band[0], band[1], skew, 0) },
  };
}

/**
 * @param {object} o
 * @param {object} o.world decodeWorld()'s result
 * @param {THREE.Texture} o.surface the island's tint and the canopy's shade (surface.png)
 * @param {object} o.cfg CONFIG.matanui.water
 * @param {{uniforms:object}} [o.horizon] the island's horizon (horizon.js): the mountains' shadows on the water
 */
export function createWater({ world, surface, cfg, horizon = null }) {
  const F = world.field, g = world.grid, sky = horizon || horizonFallback();
  const group = new THREE.Group();
  group.name = 'water';

  const tex = (bytes, size) => {
    const t = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
  const TEX = 128;                // (the ripples' and the noise's texels a side)
  const ripple = tex(rippleNormalBytes(TEX, 11, 3), TEX), noise = tex(noiseBytes(TEX, 23), TEX);

  // the sea's shore, per height sample (shoreData.js; worked out here, once, about the coast alone): how deep it is,
  // and how far out to sea from a shoreline smooth below the grid's cell - two bytes a sample, one texture with mips
  // (far off its edge stays a smooth, steady line). Read bilinear in the nearest mip, not between two: the field is
  // smooth, so its mips hardly differ, and the read costs half as much
  const C = cfg.coast, shoreT0 = performance.now();
  const shore = shoreField(F.h, g.nx, g.nz, g.cell, C.field);
  const shoreTex = new THREE.DataTexture(packShore(shore.sd, shore.depth, { range: C.range, depthMax: C.field.depthMax }), g.nx, g.nz, THREE.RGFormat);
  shoreTex.magFilter = THREE.LinearFilter; shoreTex.minFilter = THREE.LinearMipmapNearestFilter; shoreTex.generateMipmaps = true;
  shoreTex.needsUpdate = true;
  const shoreStats = { ms: performance.now() - shoreT0, pulled: shore.pulled, worked: shore.worked };

  const A = cfg.anim;
  // how the fresh water and the lava lie: how far each sample has fallen, its bank, where its falls land
  const FA = cfg.falls, steep = Math.tan(Math.acos(1 - A.fall[0]));
  const surveyOf = { [FLUID.WATER]: surveyFluid(world, FLUID.WATER, { ...FA, steep }), [FLUID.LAVA]: surveyFluid(world, FLUID.LAVA, { ...FA, steep, vent: cfg.steam.vent }) };
  // the falls' faces (fallData.js): across each, the seconds down it, and the way smoothed over the grid's staircases
  const facesT0 = performance.now(), runOf = { [FLUID.WATER]: FA.run, [FLUID.LAVA]: cfg.lava.run };
  const facesOf = {};
  for (const kind of [FLUID.WATER, FLUID.LAVA]) facesOf[kind] = fallFaces(world, kind, surveyOf[kind], { ...FA.face, fall: A.fall[0], run: runOf[kind] });
  const facesStats = { ms: performance.now() - facesT0, water: facesOf[FLUID.WATER].cells.length, lava: facesOf[FLUID.LAVA].cells.length };
  // a fall's look (FALL_GLSL) for one kind
  const fallLook = fallLookUniforms;
  const shared = {
    tRipple: { value: ripple }, tNoise: { value: noise }, tSurface: { value: surface },
    uGrid: { value: new THREE.Vector4(g.x0, g.z0, 1 / (g.nx * g.cell), 1 / (g.nz * g.cell)) },
    uHalf: { value: new THREE.Vector2(0.5 / g.nx, 0.5 / g.nz) },
    uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() },
    uTime: { value: 0 }, uSunScale: { value: 1 }, uWaterK: { value: 1 }, ...sky.uniforms,
    uWind: { value: new THREE.Vector4(...A.wind) }, uFlowK: { value: new THREE.Vector2(...A.flow) }, uFall: { value: new THREE.Vector2(A.fall[0], A.fall[1]) },
    uGlint: { value: new THREE.Vector2(...A.glint) }, uSwell: { value: new THREE.Vector4(...A.swell) }, uViewer: { value: new THREE.Vector2() },
    uFallLook: { value: new THREE.Vector4(...FA.look) },
  };
  // the sea's own: its shore, its swash, how far from the camera its detail is drawn (setPerf)
  const seaOnly = {
    tShore: { value: shoreTex },
    uShore: { value: new THREE.Vector4(C.edge[0], C.edge[1], C.range, C.field.depthMax) },
    uSwash: { value: new THREE.Vector4(...C.swash) }, uSwashK: { value: new THREE.Vector4(...C.swashLook) },
    uFilm: { value: new THREE.Vector2(...C.film) }, uSeaLod: { value: new THREE.Vector2(...cfg.seaLod) },
    // (the texels a metre of what SEA_FRAG reads in its branch: the small ripples, the glitter's ripples)
    uLodK: { value: new THREE.Vector2(Math.log2(TEX / cfg.sea.ripple[2]), Math.log2(TEX / A.glint[1])) },
    uSeaFine: { value: Math.floor(A.grid[1] / A.grid[0]) * A.grid[0] },   // (m each way the sea's fine grid runs from its middle, as seaLines lays it: SEA_VERT's canopy shade)
  };
  const waterMaterial = (look, sea) => new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...gradeUniforms(), ...shared, ...(sea ? seaOnly : fallLook(FA.run, FA.threads, FA.skew, FA.band)),
      uShallow: { value: lin(look.shallow) }, uDeep: { value: lin(look.deep) }, uFoam: { value: lin(look.foam) }, uClarity: { value: look.clarity },
      uRipple: { value: new THREE.Vector3(...look.ripple) } },
    vertexShader: sea ? SEA_VERT : COMMON_VERT, fragmentShader: sea ? SEA_FRAG : FRESH_FRAG, transparent: true, depthWrite: false, fog: true,
  });

  // --- the sea: a grid fine about the viewer, coarse to the horizon ---
  const lines = seaLines(A.grid[0], A.grid[1], cfg.seaSize / 2), nl = lines.length;
  const seaPos = new Float32Array(nl * nl * 3), seaIdx = new Uint16Array((nl - 1) * (nl - 1) * 6);
  for (let b = 0; b < nl; b++) for (let a = 0; a < nl; a++) { const q = (b * nl + a) * 3; seaPos[q] = lines[a]; seaPos[q + 2] = lines[b]; }
  for (let b = 0, q = 0; b + 1 < nl; b++) for (let a = 0; a + 1 < nl; a++, q += 6) {
    const v = b * nl + a;
    seaIdx[q] = v; seaIdx[q + 1] = v + nl; seaIdx[q + 2] = v + 1; seaIdx[q + 3] = v + 1; seaIdx[q + 4] = v + nl; seaIdx[q + 5] = v + nl + 1;
  }
  const seaGeo = new THREE.BufferGeometry();
  seaGeo.setAttribute('position', new THREE.BufferAttribute(seaPos, 3));
  seaGeo.setIndex(new THREE.BufferAttribute(seaIdx, 1));
  const sea = new THREE.Mesh(seaGeo, waterMaterial(cfg.sea, true));
  sea.renderOrder = -20;          // before every other see-through thing (effects are drawn over the water)
  sea.frustumCulled = false;
  group.add(sea);

  // --- fresh water and lava, in blocks ---
  const freshMat = waterMaterial(cfg.fresh, false);
  const LV = cfg.lava, creep = LV.creep;
  const lavaMat = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...gradeUniforms(), tNoise: shared.tNoise, uTime: shared.uTime, uFall: shared.uFall,
      uLava: { value: new THREE.Vector2(LV.open[0], LV.open[1]) }, uLavaK: { value: new THREE.Vector2(LV.boil, LV.creepOpen) },
      uCreep: { value: new THREE.Vector4(creep[0], 1 / creep[1], creep[2] * creep[1] * creep[0], 0) },
      // (the fine grain is the noise read 3.7 times finer than the crust's plates: its texels a metre)
      uLavaLod: { value: new THREE.Vector3(LV.fine[0], LV.fine[1], Math.log2(TEX * creep[0] * 3.7)) },
      ...fallLook(LV.run, LV.threads, LV.skew, LV.band),
      uCrust: { value: lin(LV.crust) }, uGlow: { value: lin(LV.glow).multiplyScalar(LV.glowPower) }, uCore: { value: lin(LV.core).multiplyScalar(LV.corePower) } },
    vertexShader: COMMON_VERT, fragmentShader: LAVA_FRAG, fog: true,
  });
  const B = cfg.block;
  const stats = { waterTriangles: 0, lavaTriangles: 0, seaTriangles: seaIdx.length / 3, meshes: 0, shore: shoreStats, faces: facesStats };
  for (const block of fluidBlocks(g.nx, g.nz, B)) {
    for (const kind of [FLUID.WATER, FLUID.LAVA]) {
      const m = buildFluidGeometry(world, kind, block, surveyOf[kind], 0.05, facesOf[kind]);
      if (!m) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
      geo.setAttribute('aDepth', new THREE.BufferAttribute(m.depth, 1));
      geo.setAttribute('aFlow', new THREE.BufferAttribute(m.flow, 2));
      geo.setAttribute('aFall', new THREE.BufferAttribute(m.fall, 4));
      geo.setAttribute('aFace', new THREE.BufferAttribute(m.face, 4));
      geo.setIndex(new THREE.BufferAttribute(m.index, 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, kind === FLUID.LAVA ? lavaMat : freshMat);
      mesh.matrixAutoUpdate = false;
      // (the lava, opaque, is drawn before the ground it lies on: the depth test then rejects the ground's costly
      // pixels under it - its bed - before they are shaded; the fresh water, see-through, after everything opaque)
      if (kind === FLUID.WATER) mesh.renderOrder = -19; else mesh.renderOrder = LV.order;
      group.add(mesh);
      stats.meshes++;
      if (kind === FLUID.LAVA) stats.lavaTriangles += m.index.length / 3; else stats.waterTriangles += m.index.length / 3;
    }
  }

  // the splash and the mist at the foot of the waterfalls, steam and a splash of molten clots where the lava falls
  // (spray.js): one draw call a kind while one is near. Other lava falls (an imported village's) are added to the
  // same feet (addLavaFeet)
  const sprayShared = { tNoise: shared.tNoise, uTime: shared.uTime, uViewer: shared.uViewer, uWaterK: shared.uWaterK };
  const splash = createSpray({ feet: surveyOf[FLUID.WATER].feet, look: cfg.splash, shared: sprayShared, splash: true, name: 'splash' });
  const mist = createSpray({ feet: surveyOf[FLUID.WATER].feet, look: cfg.mist, shared: sprayShared, name: 'mist' });
  const steamAt = [...surveyOf[FLUID.LAVA].feet, ...surveyOf[FLUID.LAVA].vents.map((v) => ({ ...v, drop: cfg.steam.vent[2], dx: 0, dz: 0 }))];
  const steam = createSpray({ feet: steamAt, look: cfg.steam, shared: sprayShared, glow: lin(LV.glow).multiplyScalar(LV.glowPower * cfg.steam.glow), name: 'steam' });
  const lavaFeet = [...surveyOf[FLUID.LAVA].feet];
  const lavaSplash = createSpray({ feet: lavaFeet, look: cfg.lavaSplash, shared: sprayShared, glow: lin(LV.glow).multiplyScalar(LV.glowPower * cfg.lavaSplash.glow), splash: true, name: 'lava-splash' });
  const sprays = [splash, mist, steam, lavaSplash];
  group.add(splash.mesh, mist.mesh, steam.mesh, lavaSplash.mesh);
  stats.waterFeet = surveyOf[FLUID.WATER].feet.length; stats.lavaFeet = surveyOf[FLUID.LAVA].feet.length; stats.lavaVents = surveyOf[FLUID.LAVA].vents.length;
  stats.spray = { splash: splash.stats, mist: mist.stats, steam: steam.stats, lavaSplash: lavaSplash.stats };

  const tmp = new THREE.Color();
  const perf = { shader: 1, effects: 1, falls: 1 };
  return {
    group, sea, stats,
    /** The falls' feet (surveyFluid): where the fresh water's and the lava's falls land. */
    feet: { water: surveyOf[FLUID.WATER].feet, lava: surveyOf[FLUID.LAVA].feet },
    /** The ripples' normal map (alpha: their height) and the noise the water is patterned with, for other water to share. */
    textures: { ripple, noise },
    /** The lava's own uniforms (its time, colours, fall look: LAVA_FRAG's), for other lava to look the same (villageFx.js). */
    lavaUniforms: lavaMat.uniforms,
    /** The sprays' shared uniforms (the noise, the time, the viewer, the water's light: spray.js), for other sprays. */
    sprayUniforms: sprayShared,
    /**
     * More lava falls' feet (an imported village's own falls: village.js), steamed over and splashed as the island's.
     * @param {{x:number, y:number, z:number, drop:number, dx:number, dz:number}[]} feet world metres; dx, dz its way
     */
    addLavaFeet(feet) {
      for (const f of feet) { steamAt.push(f); lavaFeet.push(f); }
      stats.lavaFeet = lavaFeet.length;
      steam.invalidate(); lavaSplash.invalidate();
    },
    /**
     * @param {number} dt
     * @param {{x:number, z:number}} focus the viewer
     * @param {object} air the atmosphere's blended air (horizon, zenith, sun as sRGB triplets; sunPower)
     * @param {THREE.Vector3} sunDir
     * @param {number} sunScale how much of the sun reaches the viewer's surroundings (0 underground)
     */
    update(dt, focus, air, sunDir, sunScale = 1) {
      shared.uTime.value += dt;
      shared.uHorizon.value.setRGB(air.horizon[0], air.horizon[1], air.horizon[2], THREE.SRGBColorSpace);
      shared.uZenith.value.setRGB(air.zenith[0], air.zenith[1], air.zenith[2], THREE.SRGBColorSpace);
      shared.uSunColor.value.copy(tmp.setRGB(air.sun[0], air.sun[1], air.sun[2], THREE.SRGBColorSpace)).multiplyScalar(air.sunPower * 0.5);
      shared.uSunDir.value.copy(sunDir);
      shared.uSunScale.value = sunScale;
      shared.uWaterK.value = air.water ?? 1;
      shared.uViewer.value.set(focus.x, focus.z);
      // the sea follows the viewer in whole cells of its fine grid (its lines stay on the same places of the world)
      sea.position.set(Math.round(focus.x / A.grid[0]) * A.grid[0], 0, Math.round(focus.z / A.grid[0]) * A.grid[0]);
      sea.updateMatrix();
      splash.update(focus); mist.update(focus); steam.update(focus); lavaSplash.update(focus);
    },
    /**
     * The performance ladder's levels (perf/perfManager.js levels(), through matanui.js setPerf; 1 each: full).
     * `shader` (0..1) scales how far from the camera the sea's detail is drawn (cfg.seaLod; at 0 only its large
     * ripples and the sun's broad highlight), and the lava's fine grain (cfg.lava.fine). `falls` (0..1) scales how
     * many droplets the waterfalls' splash throws and how many puffs of mist rise there; `effects` (0..1) the
     * optional effects - the mist (times `falls` as well) and the steam over the lava (spray.js setScale).
     * @param {{shader?:number, effects?:number, falls?:number}} levels
     */
    setPerf(levels) {
      const lv = (v) => (v === undefined ? 1 : Math.max(0, Math.min(1, v)));
      perf.shader = lv(levels.shader); perf.effects = lv(levels.effects); perf.falls = lv(levels.falls);
      const from = cfg.seaLod[0] * perf.shader;
      seaOnly.uSeaLod.value.set(from, Math.max(from + 1, cfg.seaLod[1] * perf.shader));
      const fine = LV.fine[0] * perf.shader;
      lavaMat.uniforms.uLavaLod.value.x = fine; lavaMat.uniforms.uLavaLod.value.y = Math.max(fine + 1, LV.fine[1] * perf.shader);
      splash.setScale(perf.falls); mist.setScale(perf.falls * perf.effects); steam.setScale(perf.effects); lavaSplash.setScale(perf.falls);
    },
    /** The levels setPerf last applied ({ shader, effects, falls }, 0..1). */
    get perf() { return perf; },
    dispose() {
      group.traverse((o) => { if (o.isMesh && !sprays.some((sp) => sp.mesh === o)) o.geometry.dispose(); });
      sea.material.dispose(); freshMat.dispose(); lavaMat.dispose(); ripple.dispose(); noise.dispose(); shoreTex.dispose();
      for (const sp of sprays) sp.dispose();
    },
  };
}
