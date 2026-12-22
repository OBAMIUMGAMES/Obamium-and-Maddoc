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
 *   falls       a waterfall is one low curved sheet of its own (curtainData.js), bent out over its lip and down as thrown
 *               water is, drawn with the one patterned texture (waterTexture.js) run down it at several speeds: glassy
 *               over the lip, torn into white streaks as it gathers way, open at its sides, a boil of froth and
 *               spreading rings where it lands. The river's own steep cells under it are left out. There is no second
 *               sheet before it. Water that runs steep without falling is broken white along the currents (riverData.js).
 *               A lava fall stays the river mesh's own steep cells, its pattern laid on the time a parcel takes from the
 *               lip (fallData.js): molten, cooling rock drawn down it, hot where its crust tears and where it lands
 *   the meeting where a river comes to the sea its colour, its clearness and its foam turn into the sea's over one ramp
 *               along the current (mouthRamp, riverData.js), and the sea begins under it only where it has: no line
 *   spray       a splash of droplets thrown out of the pool and mist at the foot of every waterfall, steam where lava
 *               falls and thick white steam where it enters the sea (`quench`) (spray.js): sprites on the falls' feet (surveyFluid) nearest the viewer, one draw call a kind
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
import { shoreField, packShore, openMouths } from './shoreData.js';
import { fluidSurface, fallFaces } from './fallData.js';
import { waterBytes } from './waterTexture.js';
import { riverCurrents, readCurrents, meshSamples, mouthRamp } from './riverData.js';
import { buildCurtains } from './curtainData.js';
import { rockFoam } from './rockFoam.js';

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
 * @returns {{slot:Map<number, number>, cells:Int32Array, drop:Float32Array, bank:Float32Array, boil:Float32Array, away:Float32Array,
 *   feet:{x:number, y:number, z:number, drop:number, dx:number, dz:number}[], landings:object[], vents:{x:number, y:number, z:number}[]}}
 *   `slot.get(sample index)`: where a sample's numbers are in the arrays; `away`: m from the nearest landing whose boil
 *   reaches it (99: none does); a foot's (dx, dz): the way its fall runs
 */
export function surveyFluid(world, kind, o) {
  const F = world.field, nx = F.nx, nz = F.nz, fluid = world.fluid, level = world.fluidLevel, c = F.cell;
  const list = [];
  for (let p = 0; p < nx * nz; p++) if (fluid[p] === kind) list.push(p);
  list.sort((a, b) => level[b] - level[a] || a - b);              // (highest first: what runs into a sample comes before it)
  const n = list.length, cells = Int32Array.from(list), slot = new Map();
  for (let s = 0; s < n; s++) slot.set(cells[s], s);
  const drop = new Float32Array(n), bank = new Float32Array(n), boil = new Float32Array(n), away = new Float32Array(n).fill(99), from = new Int32Array(n).fill(-1);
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
      const v = strength * (1 - dd / R) ** 1.4;
      if (v > boil[t]) boil[t] = v;
      if (dd < away[t]) away[t] = dd;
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
  return { slot, cells, drop, bank, boil, away, feet, landings, vents };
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
 * @param {{index:Map<number, number>, coord:Float32Array, flow:Float32Array, cut:Set<number>}} [river] the currents
 *   (riverData.js; `index`: a sample's place in them), whose way and coordinates (`run`) then go on the vertices, and the
 *   cells a waterfall's curtain stands for (curtainData.js), which are left out
 * @returns {null|{position:Float32Array, depth:Float32Array, flow:Float32Array, fall:Float32Array, face:Float32Array, run:Float32Array, away:Float32Array, mouth:Float32Array, index:Uint16Array, coarse:Uint16Array|null, min:number, max:number}}
 *   `coarse` (a river's): the same surface far off, its cells merged where it is even (mergedCells); depth: the fluid's depth at each vertex (negative on the bank); flow: its downhill direction and speed (x, z);
 *   fall: its steepness (1 - the surface normal's y), m it has fallen, how it boils, m from its bank (4 a vertex);
 *   face: on a fall and about it, m across it, s from its lip, s its drop takes to fall, m over its foot (4 a
 *   vertex; nought elsewhere)
 */
export function buildFluidGeometry(world, kind, block, survey = null, sink = 0.05, faces = null, river = null) {
  const F = world.field, nx = F.nx, nz = F.nz, fluid = world.fluid;
  // (the samples read: the block's and one more about it)
  const e0 = block.i0 - 1, f0 = block.k0 - 1, w = block.i1 - block.i0 + 3, d = block.k1 - block.k0 + 3;
  // each sample's surface: its own if it is wet, else the mean of its wet neighbours (the widening ring) - but never
  // over its own ground: where the land falls away from the water the ring runs down into it (fluidSurface)
  const surf = new Float32Array(w * d).fill(NaN), wet = new Uint8Array(w * d), fd = new Float32Array(w * d * 3), aw = new Float32Array(w * d).fill(99);
  let any = false;
  for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) {
    const i = e0 + a, k = f0 + b, q = b * w + a;
    if (i < 0 || k < 0 || i >= nx || k >= nz) continue;
    const p = k * nx + i;
    surf[q] = fluidSurface(world, kind, i, k, sink);
    if (fluid[p] === kind) {
      wet[q] = 1; any = true;
      const t = survey ? survey.slot.get(p) : undefined;
      if (t !== undefined) { fd[q * 3] = survey.drop[t]; fd[q * 3 + 1] = survey.boil[t]; fd[q * 3 + 2] = survey.bank[t]; aw[q] = survey.away[t]; }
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
      if (t !== undefined) { dr += survey.drop[t]; bo += survey.boil[t]; aw[q] = Math.min(aw[q], survey.away[t]); }
    }
    fd[q * 3] = dr / n; fd[q * 3 + 1] = bo / n;
  }
  if (!any) return null;
  const id = new Int32Array(w * d).fill(-1);
  const pos = [], dep = [], flow = [], fall = [], face = [], run = [], away = [], mouth = [], idx = [];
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
    const v = river ? river.index.get(p) : undefined;
    if (v !== undefined) { flow.push(river.flow[v * 2], river.flow[v * 2 + 1]); run.push(river.coord[v * 2], river.coord[v * 2 + 1]); mouth.push(river.ramp ? river.ramp[v] : 0); }
    else if (j !== undefined) flow.push(faces.flow[j * 2], faces.flow[j * 2 + 1]); else flow.push((-sx / l) * speed, (-sz / l) * speed);
    fall.push(1 - 1 / Math.sqrt(1 + g * g), fd[q * 3], fd[q * 3 + 1], fd[q * 3 + 2]);
    away.push(aw[q]);
    const t = faces ? faces.slot.get(p) : undefined;
    if (t !== undefined) face.push(faces.face[t * 4], faces.face[t * 4 + 1], faces.face[t * 4 + 2], faces.face[t * 4 + 3]);
    else face.push(0, 0, 0, 0);
    if (y < min) min = y; if (y > max) max = y;
    return (id[q] = pos.length / 3 - 1);
  };
  const cells = new Uint8Array(w * d);                  // (1: a cell of the mesh, by its north-western sample)
  // (the cells between the block's own samples: from the second sample read to the last but one)
  for (let b = 1; b + 2 < d; b++) for (let a = 1; a + 2 < w; a++) {
    const q = b * w + a;
    if (!(surf[q] === surf[q] && surf[q + 1] === surf[q + 1] && surf[q + w] === surf[q + w] && surf[q + w + 1] === surf[q + w + 1])) continue;
    if (!(wet[q] || wet[q + 1] || wet[q + w] || wet[q + w + 1])) continue;
    if (river && river.cut.has((f0 + b) * nx + e0 + a)) continue;
    cells[q] = 1;
    const v00 = vertex(a, b), v10 = vertex(a + 1, b), v01 = vertex(a, b + 1), v11 = vertex(a + 1, b + 1);
    if (Math.abs(surf[q] - surf[q + w + 1]) < Math.abs(surf[q + 1] - surf[q + w])) idx.push(v00, v01, v11, v00, v11, v10);
    else idx.push(v00, v01, v10, v10, v01, v11);
  }
  if (!idx.length) return null;
  const coarse = river ? mergedCells(cells, id, w, d, 1, [[pos, 3, 1, 0.04], [dep, 1, 0, 0.5], [run, 2, 0, 1.2], [fall, 4, 0, 0.01], [fall, 4, 2, 0.12], ...(mouth.length ? [[mouth, 1, 0, 0.05]] : [])]) : null;
  return { position: new Float32Array(pos), depth: new Float32Array(dep), flow: new Float32Array(flow), fall: new Float32Array(fall), face: new Float32Array(face), run: new Float32Array(run), away: new Float32Array(away), mouth: new Float32Array(mouth), index: new Uint16Array(idx), coarse, min, max };
}

/**
 * The triangles of a grid mesh with its cells merged into squares of 8, 4 or 2 cells a side wherever what is drawn there
 * is even: every given channel, at each corner a square would leave out, within its tolerance of the square's four
 * corners' own blend. The same vertices, fewer triangles - for a mesh far off (its steps beside a finer square stay
 * under the tolerances). Pure.
 * @param {Uint8Array} cells 1 where the grid has a cell, by its north-western sample
 * @param {Int32Array} id each sample's vertex, -1 for none
 * @param {number} w samples a row
 * @param {number} d rows
 * @param {number} from the first sample (and row) of the mesh
 * @param {[number[], number, number, number][]} channels [values, stride, offset, tolerance]
 * @returns {Uint16Array}
 */
export function mergedCells(cells, id, w, d, from, channels) {
  const left = cells.slice(), out = [];
  for (const s of [8, 4, 2]) {
    for (let b = from; b + s < d; b += s) for (let a = from; a + s < w; a += s) {
      let whole = true;
      for (let j = 0; whole && j < s; j++) for (let i = 0; i < s; i++) if (!left[(b + j) * w + a + i]) { whole = false; break; }
      if (!whole) continue;
      const c = [id[b * w + a], id[b * w + a + s], id[(b + s) * w + a], id[(b + s) * w + a + s]];
      for (const [v, n, o, most] of channels) {
        const [p, q, r, t] = c.map((e) => v[e * n + o]);
        for (let j = 0; whole && j <= s; j++) for (let i = 0; i <= s; i++) {
          const x = i / s, z = j / s, want = (p * (1 - x) + q * x) * (1 - z) + (r * (1 - x) + t * x) * z;
          if (Math.abs(v[id[(b + j) * w + a + i] * n + o] - want) > most) { whole = false; break; }
        }
        if (!whole) break;
      }
      if (!whole) continue;
      for (let j = 0; j < s; j++) left.fill(0, (b + j) * w + a, (b + j) * w + a + s);
      out.push(c[0], c[2], c[3], c[0], c[3], c[1]);
    }
  }
  for (let q = 0; q < left.length; q++) if (left[q]) out.push(id[q], id[q + w], id[q + w + 1], id[q], id[q + w + 1], id[q + 1]);
  return Uint16Array.from(out);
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

// how deep the sea is at a point (packShore: the root of the depth's share of uShore.w)
const SEA_DEPTH = /* glsl */`
float seaDepth(vec2 xz) {
  vec2 guv = (xz - uGrid.xy) * uGrid.zw + uHalf;
  float r = textureLod(tShore, guv, 0.0).r;
  return (r * r + step(1.0, max(abs(guv.x - 0.5), abs(guv.y - 0.5)) * 2.0)) * uShore.w;
}`;
// how far the swell lifts the sea's surface at a point, for what floats on it (the water lilies: landmarks.js)
const AFLOAT = /* glsl */`
uniform sampler2D tShore;
uniform vec4 uGrid, uShore, uSwell;
uniform vec2 uHalf, uViewer;
uniform float uTime;
${SEA_DEPTH}
${SWELL}
float seaLift(vec2 xz) { return swell(xz, seaDepth(xz)) * (1.0 - smoothstep(uSwell.w * 0.55, uSwell.w, length(xz - uViewer))); }`;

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
${SEA_DEPTH}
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
// a lava fall's pattern (LAVA_FRAG): laid on its own face (fallData.js) - across it m along its lip, constant
// down a thread; down it the seconds a parcel takes from the lip, at a speed that grows with how far it has fallen -
// and run down it by time (each offset modulo its repeat): two layers, the threads (the noise's red) and broader,
// faster sheets (its green) skewed across them, so the two never line up. The time is the face's at the triangle's
// corners plus how much longer the pixel's own drop takes than theirs (fallT): a fall of 40 m in one cell of the grid
// still speeds up down it. Two reads of the noise (the old pattern on world x and z took four).
const FALL_GLSL = /* glsl */`
uniform vec4 uRun;         // a fall's run: m/s at its lip, m/s^2 it gathers speed at, its fastest m/s, the drop (m) it is that fast from
uniform vec4 uThreads;     // m across a repeat of the threads, s of fall a repeat runs over; the sheets' (m, s)
uniform vec2 uGrain;       // the fine grain's repeat: m across, s of fall
uniform vec4 uFallBand;    // m of drop its lip's band reaches down; m over its foot the foot's band reaches up; the sheets' skew (repeats across a second of fall); -
varying vec4 vFace;        // (COMMON_VERT)
// seconds a parcel takes to fall d m from the lip (fallData.js fallTime)
float fallT(float d) {
  d = max(d, 0.0);
  float a = (sqrt(uRun.x * uRun.x + 2.0 * uRun.y * min(d, uRun.w)) - uRun.x) / uRun.y;
  return a + max(d - uRun.w, 0.0) / uRun.z;
}
// (three layers, each stretched far longer down the fall than across it, so what shows is long unbroken strands: the
// strands, broader sheets skewed across them, and a fine grain that runs with the fluid and shows its speed)
vec3 fallPattern(float drop, float shift) {
  float tau = vFace.y + fallT(drop) - vFace.z, x = vFace.x + shift;
  float th = texture2D(tNoise, vec2(x / uThreads.x, tau / uThreads.y - fract(uTime / uThreads.y))).r;
  float sh = texture2D(tNoise, vec2(x / uThreads.z + uFallBand.z * tau + 0.31, tau / uThreads.w - fract(uTime / uThreads.w) + 0.17)).g;
  float gr = texture2D(tNoise, vec2(x / uGrain.x + 0.07 * th, tau / uGrain.y - fract(uTime / uGrain.y))).b;
  return vec3(th, sh, gr);
}`;

// foam from the water's texture (waterTexture.js): `c` how much of the surface it covers, 0 none .. 1 all; its lace is
// cut at a threshold, so the edge of a patch breaks up into threads and holes - never a soft grey smear
const FOAM_GLSL = /* glsl */`
float foamCut(float lace, float c) { float t = 0.97 - c * 0.92; return smoothstep(t - 0.05, t + 0.09, lace) * smoothstep(0.0, 0.12, c); }
// the water's own colour by how much of the light's way through it is water: pale over the sand, turquoise, then deep blue
vec3 waterBody(float through) { return mix(mix(uShallow, uMid, smoothstep(0.0, 0.5, through)), uDeep, smoothstep(0.42, 0.98, through)); }`;

// the fresh water's (lakes and rivers; its falls are the curtains: CURTAIN_FRAG). Its patterns lie on the current's own
// coordinates (riverData.js): m across it, s along it - run down by time they follow every bend, quicken where the river
// narrows and go on over a fall without a seam, in one read each (they were world-space copies, cross-faded: two each).
// The canopy's and the mountains' shade are read at the corners.
const FRESH_VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute float aDepth;
attribute vec2 aFlow, aRun;
attribute vec4 aFall;
uniform sampler2D tSurface;
uniform vec4 uGrid;
uniform vec2 uHalf;
${HORIZON_GLSL}
varying vec3 vWorld;
varying vec2 vFlow, vRun;
varying vec4 vFall;        // its steepness (1 - the normal's y); how it boils at a fall's foot; m from where the fall lands; how far it has become the sea (mouthRamp: 1 where the sea begins under it, 2 where it ends)
varying vec2 vWater;       // its depth; the canopy's and the horizon's shade
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vFlow = aFlow; vRun = aRun; vFall = aFall;
  vWater = vec2(aDepth, textureLod(tSurface, (wp.xz - uGrid.xy) * uGrid.zw + uHalf, 0.0).a * mnSky(wp.xz));
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRESH_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tRipple, tWater;
uniform vec3 uShallow, uMid, uDeep, uHorizon, uZenith, uSunDir, uSunColor, uFoam;
uniform float uTime, uClarity, uSunScale;
uniform vec3 uRipple;      // how strong; metres per repeat of the large layer, of the small (across the current)
uniform vec4 uRiver;       // s of current a repeat runs over: the large ripples', the small ones', the foam's; m across the foam's
uniform vec4 uWhite;       // m/s the current breaks white from, to; the steepness it is a rapid from, to
uniform float uWaterK;     // how bright the water's own colour is at this hour (daynight.js: dark at night)
uniform vec3 uSeaShallow, uSeaMid, uSeaDeep;  // the sea's colours, for its mouths
uniform float uSeaClarity, uSeaDepth;         // and how clear it is; m it looks deeper there (openMouths)
${FOAM_GLSL}
varying vec3 vWorld;
varying vec2 vFlow, vRun;
varying vec4 vFall;
varying vec2 vWater;
void main() {
  float depth = vWater.x, shade = vWater.y;
  if (depth < -0.02) discard;                                   // (the bank: under the ground anyway)
  vec3 V = cameraPosition - vWorld;
  float dist = length(V), speed = length(vFlow);
  V /= dist;
  vec2 dir = vFlow / max(speed, 1e-3), side = vec2(-dir.y, dir.x);
  // ripples, on the current (each offset modulo its repeat); the small ones run a little faster than the water
  vec3 r1 = texture2D(tRipple, vec2(vRun.x / uRipple.y, vRun.y / uRiver.x - fract(uTime / uRiver.x))).xyz * 2.0 - 1.0;
  float calm = uRipple.x * (0.5 + 0.28 * min(speed, 2.5)) / (1.0 + dist * 0.012);
  vec2 lean = r1.xy;
  float rough = smoothstep(uWhite.z, uWhite.w, vFall.x), quick = smoothstep(uWhite.x, uWhite.y, speed);
  float boil = vFall.y, foam = 0.0, caustic = 0.0;
#ifndef FAR
  vec3 r2 = texture2D(tRipple, vec2(vRun.x / uRipple.z + 0.37, vRun.y / uRiver.y - fract(uTime / uRiver.y * 1.2))).xyz * 2.0 - 1.0;
  lean += r2.xy * 0.7;
  // the foam and the light on the bed, in one read
  vec4 q = texture2D(tWater, vec2(vRun.x / uRiver.w, vRun.y / uRiver.z - fract(uTime / uRiver.z)));
  // how much of it is white: a broken line where it laps its banks, more the faster it runs by them; threads down the
  // quick water; the rapids; about a fall's foot, spreading in rings
  float bank = (1.0 - smoothstep(0.05, 0.42, depth + (q.b - 0.35) * 0.35)) * smoothstep(0.05, 0.75, q.b * 1.7);
  float white = max(bank * (0.22 + 0.42 * min(speed * 0.5, 1.0)), quick * 0.42 * smoothstep(0.15, 0.6, q.b + 0.15));
  white = max(white, rough * (0.55 + 0.4 * rough));
  if (boil > 0.004 || rough > 0.0) {
    // (a second, finer lace across the first: one alone would show its repeat where all is foam)
    vec2 u2 = vec2(vRun.x / uRiver.w * 1.73 + 0.31, vRun.y / uRiver.z * 1.61 - fract(uTime / uRiver.z * 1.61));
    vec2 e = max(abs(dFdx(vRun)), abs(dFdy(vRun)));
    vec4 q2 = textureLod(tWater, u2, log2(max(max(e.x / uRiver.w, e.y / uRiver.z) * 1.7 * 256.0, 1.0)));
    q.r = max(q.r, q2.r * 0.9); q.b = 0.5 * (q.b + q2.b);
    float ring = sin((vFall.z * 0.42 - fract(uTime * 0.5) + (q2.b - 0.4) * 0.5) * 6.2831853), out_ = smoothstep(0.0, 0.35, boil);
    lean += vec2(0.0, 1.0) * cos((vFall.z * 0.42 - fract(uTime * 0.5)) * 6.2831853) * 0.45 * out_ * (1.0 - boil);
    white = max(white, max(smoothstep(0.35, 0.85, boil + (q2.b - 0.4) * 0.35) * 1.05, out_ * (0.22 + 0.5 * boil + 0.3 * smoothstep(0.3, 1.0, ring))));
  }
  foam = foamCut(q.r * 0.85 + q.b * 0.25, white);
  caustic = q.a * (1.0 - smoothstep(25.0, 60.0, dist));
#else
  foam = max(rough, smoothstep(0.3, 0.9, boil)) * 0.8 + quick * 0.12;
#endif
  // its surface: its own slope, tilted by the ripples (their slopes are across the current and along it)
  float ny = 1.0 - vFall.x, nh = sqrt(max(0.0, 1.0 - ny * ny));
  vec2 tilt = (side * lean.x + dir * lean.y) * calm;
  vec3 N = normalize(vec3(dir.x * nh + tilt.x, ny * 1.25, dir.y * nh + tilt.y));
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(V, N), 0.0), 5.0), light = (0.42 + 0.58 * shade) * uWaterK;
  float through = 1.0 - exp(-max(depth, 0.0) * uClarity);
  // (the ripples' sunny sides a little lighter, their backs darker: the current is seen even where nothing shines)
  vec3 own = waterBody(through);
  // (toward its mouth it turns into the sea's water: its colours, as deep as the sea is made to look there, its bed hidden)
  float sea = min(vFall.w, 1.0);
  if (sea > 0.0) {
    float ts = 1.0 - exp(-(max(depth, 0.0) + uSeaDepth) * uSeaClarity);
    own = mix(own, mix(mix(uSeaShallow, uSeaMid, smoothstep(0.0, 0.5, ts)), uSeaDeep, smoothstep(0.42, 0.98, ts)), sea);
  }
  vec3 body = own * light * (1.0 + (lean.x * 0.5 + lean.y) * 0.16);
  body += mix(uSunColor, uShallow, 0.5) * caustic * (1.0 - through) * smoothstep(0.03, 0.35, depth) * shade * uSunScale * 0.4;
  vec3 R = reflect(-V, N);
  vec3 col = mix(body, mix(uHorizon, uZenith, clamp(R.y * 1.3, 0.0, 1.0)), fres * 0.8);
  // the sun: its broad highlight, and sparks where the small ripples face it
  float sun = pow(max(dot(R, uSunDir), 0.0), 160.0) * 1.3;
#ifndef FAR
  vec3 Rg = reflect(-V, normalize(N + vec3(side.x * r2.x + dir.x * r2.y, 0.0, side.y * r2.x + dir.y * r2.y) * 0.4 / (1.0 + dist * 0.05)));
  sun += pow(max(dot(Rg, uSunDir), 0.0), 1100.0) * 3.0;
#endif
  col += uSunColor * sun * shade * uSunScale;
  col = mix(col, uFoam * (0.5 + 0.5 * shade) * (0.3 + 0.7 * uWaterK), foam * 0.92);
  // (the edge fades in over the first hand of depth, whatever the ground's triangles do under it; at its mouth it hides
  // its bed, and the sea that begins under it there, then thins out over the sea)
  float alpha = clamp(0.1 + through * 1.05 + fres * 0.5 + foam, 0.0, 1.0);
  alpha = mix(alpha, 1.0, sea * smoothstep(0.05, 0.4, depth)) * smoothstep(0.0, 0.22, depth);
  alpha *= max(1.0 - smoothstep(1.15, 1.95, vFall.w), foam * smoothstep(0.0, 0.2, boil));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// a waterfall's curtain (curtainData.js): one opaque sheet bent over its lip, blue where it is whole and torn into
// crisp white threads as it falls - two layers of them, running at the falling water's own speed and a quicker one - all
// white where it strikes; it trembles a little, the more the further it has fallen
const CURTAIN_VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 aLook;
attribute float aEdge;
uniform sampler2D tSurface;
uniform vec4 uGrid;
uniform vec2 uHalf;
uniform float uTime;
${HORIZON_GLSL}
varying vec3 vWorld, vN;
varying vec4 vLook;        // m across it; m fallen; the share of its drop; m of its whole drop
varying vec2 vEdge;        // how whole it is; the shade
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float t = uTime * 6.2831853;
  wp.xyz += normal * smoothstep(0.05, 0.6, aLook.z) * (sin(aLook.x * 0.9 + aLook.y * 0.35 - fract(uTime * 0.61) * 6.2831853) * 0.13 + sin(aLook.x * 2.3 - aLook.y * 0.6 + fract(uTime * 0.97) * 6.2831853) * 0.07);
  vWorld = wp.xyz; vN = normal; vLook = aLook;
  vEdge = vec2(aEdge, textureLod(tSurface, (wp.xz - uGrid.xy) * uGrid.zw + uHalf, 0.0).a * mnSky(wp.xz));
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const CURTAIN_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tWater;
uniform vec3 uShallow, uMid, uDeep, uHorizon, uZenith, uSunDir, uSunColor, uFoam;
uniform float uTime, uSunScale, uWaterK;
uniform vec4 uRun;         // the falls' run (fallData.js fallTime)
uniform vec4 uStreaks;     // m across a repeat of the threads, s of fall it runs over; the second layer's (m, s)
uniform vec4 uTorn;        // how white at the lip, at the foot (0 none .. 1 all); m over its foot it is all white; how much its light bands show
varying vec3 vWorld, vN;
varying vec4 vLook;
varying vec2 vEdge;
void main() {
  float drop = vLook.y, share = clamp(vLook.z, 0.0, 1.0);
  float a = (sqrt(uRun.x * uRun.x + 2.0 * uRun.y * min(drop, uRun.w)) - uRun.x) / uRun.y + max(drop - uRun.w, 0.0) / uRun.z;
  // (its strands lean in and out of one another as they fall: nothing that falls keeps a straight line)
  float lean = sin(vLook.x * 0.55 + a * 1.3) * 0.16 * min(a, 2.0);
  vec4 q1 = texture2D(tWater, vec2((vLook.x + lean) / uStreaks.x, a / uStreaks.y - fract(uTime / uStreaks.y)));
  vec4 q2 = texture2D(tWater, vec2((vLook.x - lean) / uStreaks.z + 0.31, a / uStreaks.w - fract(uTime * 1.3 / uStreaks.w)));
  float s1 = q1.g, s2 = q2.g, strand = s1 * 0.58 + s2 * 0.42 + (q1.r * 0.6 + q2.b * 0.4 - 0.42) * 0.3 * smoothstep(0.0, 0.3, share), over = (1.0 - vLook.z) * vLook.w;
  float edge = smoothstep(0.0, 0.5, vEdge.x + (s2 - 0.6) * 0.5 * (1.0 - vEdge.x));
  if (edge < 0.03) discard;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 across = normalize(cross(vN, vec3(0.0, 1.0, 0.0)) + vec3(1e-4));
  vec3 N = normalize(vN + across * (s1 - s2) * 0.55);
  float shade = vEdge.y, light = (0.42 + 0.58 * shade) * uWaterK, sunny = max(dot(N, uSunDir), 0.0) * shade * uSunScale;
  // its body: deep at the lip, turquoise down the fall, long light bands in it
  vec3 body = mix(uDeep, uMid, smoothstep(0.0, 0.55, share + s1 * 0.25)) * (0.8 + 0.35 * sunny);
  // the white: cut clean out of the threads, more of it the further it has fallen, all of it at the foot, where it piles
  // up in heaps; round each white thread a paler band of the water's own colour
  float c = mix(uTorn.x, uTorn.y, smoothstep(0.0, 0.9, share)), heap = uTorn.z * (0.55 + 1.5 * q2.b);
  c = max(max(c, 1.0 - smoothstep(heap * 0.3, heap, over)), (1.0 - smoothstep(0.2, 1.4, vEdge.x * 1.4)) * 0.8);
  float cut = 0.92 - c * 0.84, white = smoothstep(cut - 0.03, cut + 0.06, strand);
  body = mix(body, uShallow, smoothstep(cut - 0.24, cut - 0.1, strand) * uTorn.w * (0.4 + 0.6 * share));
  vec3 milk = uFoam * (0.5 + 0.5 * shade) * (0.3 + 0.7 * uWaterK) * (0.86 + 0.14 * s2);
  vec3 R = reflect(-V, N);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(V, N), 0.0), 5.0);
  vec3 col = mix(body * light, mix(uHorizon, uZenith, clamp(R.y * 1.3, 0.0, 1.0)), min(fres, 0.7) * 0.7);
  col += uSunColor * pow(max(dot(R, uSunDir), 0.0), 60.0) * 0.5 * shade * uSunScale;
  col = mix(col, milk, white);
  gl_FragColor = vec4(col, edge);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// the foam about the rocks standing in the water (rockFoam.js): on the sea it rides the swell
const ROCK_FOAM_VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 aFoam;
${AFLOAT}
uniform float uFoamReach;
varying vec4 vFoam;        // how near the stone; on the sea; m along it; how far there is water under it
varying vec3 vAt;
varying float vShow;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  wp.y += 0.03 + (aFoam.y > 0.5 ? seaLift(wp.xz) : 0.0);
  vFoam = aFoam; vAt = wp.xyz;
  vShow = 1.0 - smoothstep(uFoamReach * 0.65, uFoamReach, distance(wp.xz, uViewer));
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const ROCK_FOAM_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tWater;
uniform float uTime, uWaterK;
uniform vec3 uShallow, uMid, uDeep, uFoam;
${FOAM_GLSL}
varying vec4 vFoam;        // how near the stone; on the sea; m along it; how far there is water under it
varying vec3 vAt;
varying float vShow;
void main() {
  vec4 q = texture2D(tWater, vAt.xz / 3.1 + fract(uTime * vec2(0.021, -0.017)));
  // (it washes out from the stone and back; its line on the stone never breaks)
  float wash = 0.5 + 0.5 * sin(fract(uTime * 0.19) * 6.2831853 + vFoam.z * 0.5), n = vFoam.x + (q.b - 0.4) * 0.35;
  float a = foamCut(q.r * 0.85 + q.b * 0.25, clamp(n * (0.85 + 0.35 * wash), 0.0, 1.0) * smoothstep(0.0, 0.25, vFoam.x)) * vShow * smoothstep(0.1, 0.6, vFoam.w);
  if (a < 0.02) discard;
  gl_FragColor = vec4(uFoam * (0.3 + 0.7 * uWaterK), a * 0.92);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// the sea's. Its depth, and how far out to sea a point is from a shoreline smooth below the grid's cell, are one
// read of the shore texture (shoreData.js): its edge fades in from uShore.x m out (never sharper than a pixel and a
// half: no stair of pixels far off). Within uSeaLod m of the camera, its detail: the small ripples (the glitter is
// theirs), the foam's lace and the light on the bed (one read of the water's texture), the surf, and on the shore the
// swash - the water running up the sand and drawing back, white at its front, leaving lace on the water behind it and
// the sand it bares glossy and wet until it dries. All of it in a branch, its textures read at a mip level worked out
// before it (textureLod: no derivatives in the branch, and no gradient reads - slow on phones' GPUs). Near, 6 textures
// a pixel (the shore, the horizon's 2, the ripples' 2 layers, the foam and caustics), far off 5: the ripples' large
// layer gives way to one four times its size, laid across it, so no repeat shows out to the horizon.
const SEA_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tRipple, tShore, tWater;
uniform vec4 uGrid;        // world x0, z0 of the height grid; 1 / width, 1 / depth
uniform vec2 uHalf;        // half a pixel of the grid textures
uniform vec3 uShallow, uMid, uDeep, uHorizon, uZenith, uSunDir, uSunColor, uFoam;
uniform float uTime, uClarity, uSunScale;
uniform vec4 uWind;        // the large ripples' velocity (x, z) m/s, the small ones'
uniform vec3 uRipple;      // how strong; metres per repeat of the large layer, of the small
uniform float uGlint;      // how bright the glitter
uniform vec4 uSwell;       // (see SEA_VERT)
uniform float uWaterK;     // how bright the water's own colour is at this hour (daynight.js: dark at night)
uniform vec4 uShore;       // m out to sea from the smooth shoreline the edge stands, m it fades in over; m either side the texture holds; m of depth its 1 is
uniform vec4 uSwash;       // s a wave of the swash; the share of it running up; m of sand it bares at most; how far its phase drifts along the shore
uniform vec4 uSwashK;      // m the drift repeats over; m its front is ragged and soft over; m of foam at its front; m of depth from which it no longer draws back
uniform vec4 uLace;        // m a repeat of the foam covers; how thick the lace the swash leaves lies; m out from its front it reaches; how bright the light on the bed
uniform vec2 uFilm;        // s the sand it leaves takes to dry; how dark and glossy that sheet is
uniform vec2 uSeaLod;      // m from the camera the detail thins out from, to (x the performance ladder's shader level)
uniform vec2 uLodK;        // log2 of the texels a metre of the small ripples, of the foam
${HORIZON_GLSL}
${FOAM_GLSL}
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
  float sd = (sh.g * 2.0 - 1.0 + off) * uShore.z, px = fwidth(sh.g) * 2.0 * uShore.z;   // (not fwidth(sd): it leaps at the grid's edge, and a dashed line of sky showed there)
  float soft = max(uShore.y, px * 1.5);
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
  // ripples: layers moving with the wind in different directions and at different speeds (each offset taken modulo the
  // pattern's repeat). Far off the large layer's repeat would show as a weave: there one four times as large and turned
  // takes over, its slopes long swells catching the light
  vec2 s = 1.0 / uRipple.yz;
  vec2 w1 = fract(uWind.xy * s.x * uTime), w2 = fract(uWind.zw * s.y * uTime);
  float n = 0.5, far = smoothstep(60.0, 260.0, dist);
  vec3 r1 = vec3(0.0), rf = vec3(0.0), r2 = vec3(0.0);
  vec4 q = vec4(0.5, 0.35, 0.35, 0.0);
  if (far < 1.0) r1 = (textureLod(tRipple, vWorld.xz * s.x - w1, lw + log2(128.0 * s.x)).xyz * 2.0 - 1.0) * (1.0 - far);
  if (near < 1.0) {
    vec2 turned = vec2(vWorld.x * 0.8 + vWorld.z * 0.6, vWorld.z * 0.8 - vWorld.x * 0.6);
    rf = (textureLod(tRipple, turned * s.x * 0.236 - w1.yx, lw + log2(30.0 * s.x)).xyz * 2.0 - 1.0) * (1.0 - near) * 1.25;
  }
  if (near > 0.0) {
    vec4 h = textureLod(tRipple, vWorld.xz * s.y - w2, lw + uLodK.x);
    r2 = (h.xyz * 2.0 - 1.0) * near;
    n = clamp(h.w * 1.9 - 0.45, 0.0, 1.0);                      // (what breaks up the swash's front: the small ripples' own height)
    // (the foam and the light on the bed, bent about by the ripples)
    q = textureLod(tWater, (vWorld.xz + r2.xy * 0.5) / uLace.x + w1.yx * vec2(-1.0, 1.0), lw + uLodK.y);
  }
  shade *= mix(1.0, vShade, near);                              // (the canopy's: SEA_VERT)
  float calm = uRipple.x / (1.0 + dist * 0.009);
  vec2 lean = r1.xy + rf.xy + r2.xy * 0.6;
  vec3 N = normalize(vec3(lean.x * calm + vTilt.x * 1.25, 1.25, lean.y * calm + vTilt.y * 1.25));
  float facing = max(dot(V, N), 0.0);
  float fres = 0.03 + 0.97 * pow(1.0 - facing, 5.0);
  // the water's own colour by how much of it the light crosses; its slopes toward the light a little brighter
  float through = 1.0 - exp(-max(wet, 0.0) * uClarity);
  vec3 body = waterBody(through) * (0.42 + 0.58 * shade) * uWaterK * (1.0 + (lean.x + lean.y) * 0.14);
  body += mix(uSunColor, uShallow, 0.4) * q.a * (1.0 - smoothstep(20.0, 55.0, dist)) * (1.0 - through) * smoothstep(0.05, 0.5, depth) * shade * uSunScale * uLace.w;
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uHorizon, uZenith, clamp(R.y * 1.3, 0.0, 1.0));
  vec3 col = mix(body, sky, fres * 0.8);
  // the sun on it: its broad highlight (and near by a glitter off the smallest ripples)
  float sun = pow(max(dot(R, uSunDir), 0.0), 180.0) * 1.6;
  // (far off, the shore is a thin white line, here strong and there gone, as its waves are)
  float surf = 0.5 + 0.28 * sin(vWorld.x * 0.071 + vWorld.z * 0.043 + uTime * 0.31) + 0.22 * sin(vWorld.z * 0.127 - vWorld.x * 0.089);
  float foam = (1.0 - near) * (1.0 - smoothstep(uShore.x + 0.6, uShore.x + 2.2 + px, sd)) * 0.75 * smoothstep(0.25, 0.8, surf), cover = 1.0, film = 0.0;
  if (near > 0.0) {
    vec3 Rg = reflect(-V, normalize(N + vec3(r2.x, 0.0, r2.y) * 0.42 / (1.0 + dist * 0.04)));
    sun += pow(max(dot(Rg, uSunDir), 0.0), 800.0) * 5.0 * uGlint * near;
    float lace = q.r * 0.85 + q.b * 0.25, white = 0.0;
    // the surf: each crest of the swell breaks white as it comes into the shallows and trails lace behind it (from a
    // hand's depth out: nearer the edge the phase hardly changes across the band, and all of it would whiten at once)
    float crest = sin(swellPhase(depth) + (q.b - 0.4) * 1.5), shoal = smoothstep(0.2, 0.55, depth) * smoothstep(2.1, 0.8, depth);
    white = shoal * (0.62 * smoothstep(0.72, 0.98, crest) + 0.3 * smoothstep(-0.6, 0.9, crest)) * smoothstep(0.2, 0.55, n + 0.15);
    // the swash, on the band of the shore it runs over: up the sand fast and slowing, lingering, then drawing back
    // faster; its phase drifting slowly along the shore. Where the water is deeper it never bares the bottom
    if (sd < uShore.x + uSwash.z + uSwashK.y + uLace.z) {
      vec2 a = vWorld.xz * (6.2831853 / uSwashK.x);
      float drift = 0.5 + 0.25 * (sin(a.x * 0.8 + a.y * 0.6) + sin(a.y * 1.31 - a.x * 0.79));
      float k = uSwash.y, ph = fract(uTime / uSwash.x + drift * uSwash.w);
      float back = ph < k ? 1.0 - ph / k : (ph - k) / (1.0 - k);
      back *= back;                                             // (0 at the top of its run, 1 drawn right back)
      float up = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(k * 0.6, k, ph));
      float on = 1.0 - smoothstep(uSwashK.w * 0.6, uSwashK.w, depth);
      float run = uSwash.z * (1.0 - smoothstep(uSwashK.w * 0.3, uSwashK.w * 0.8, depth));
      float front = uShore.x + run * back + (n - 0.5) * uSwashK.y, behind = sd - front;
      cover = mix(1.0, smoothstep(front, front + uSwashK.y * 0.6, sd), on);
      // white at its front, thickest as it runs up; behind it the foam it has left lies on the water as lace, thinning
      // out to sea and as the wave draws back
      float lip = smoothstep(-0.1, 0.15, behind) * (1.0 - smoothstep(uSwashK.z * 0.4, uSwashK.z, behind));
      float left = (1.0 - smoothstep(0.0, uLace.z, behind)) * uLace.y * (1.0 - 0.45 * smoothstep(k, 1.0, ph));
      white = max(white, max(lip * mix(0.72, 1.0, up), left) * mix(0.75, 1.0, on));
      // the sand it has drawn back from: wet, drying (from when its front passed back over it)
      float at = clamp((sd - uShore.x) / max(run, 1e-3), 0.0, 1.0);
      float since = fract(ph - k - (1.0 - k) * sqrt(at)) * uSwash.x;
      film = (1.0 - smoothstep(0.0, uFilm.x, since)) * (1.0 - cover) * step(1e-3, run);
    }
    foam = max(foam, foamCut(lace, clamp(white, 0.0, 1.0)) * near);
    cover = mix(1.0, cover, near); film *= near;
  }
  col += uSunColor * sun * shade * uSunScale;
  col = mix(col, uFoam * (0.5 + 0.5 * shade) * (0.3 + 0.7 * uWaterK), foam * 0.92);
  // (the edge fades in from the smooth line out at sea: the shoreline is a curve, whatever the ground's samples do)
  float alpha = clamp(0.12 + 0.2 * smoothstep(0.05, 0.6, wet) + through + fres * 0.5 + foam, 0.0, 1.0) * edge * cover;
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
  // (the pattern bent by its own broad patches: seen whole from the rim, the crater's lake showed the plates' repeat as a grid)
  vec2 uv = vWorld.xz * uCreep.x;
  vec4 broad = texture2D(tNoise, uv * 0.23 + fract(uTime * 0.002));
  float slow = broad.a;
  uv += (broad.rb - 0.5) * 1.1;
  vec2 f = (flow * 0.9 + vec2(0.012, 0.007)) * uCreep.z;
  float ph = fract(uTime * uCreep.y), ph2 = fract(uTime * uCreep.y + 0.5), w = abs(ph * 2.0 - 1.0);
  float plates = mix(texture2D(tNoise, uv - f * ph).r, texture2D(tNoise, uv - f * ph2 + 0.37).r, w);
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
    vec3 pat = fallPattern(vFall.y, 0.0);
    float lip = 1.0 - smoothstep(0.0, uFallBand.x, vFall.y);
    float foot = 1.0 - smoothstep(uFallBand.y * 0.3, uFallBand.y, vFace.w);
    float s = pat.x * 0.5 + pat.y * 0.5 + (pat.z - 0.5) * 0.3;
    // (where it only runs down a slope it carries more crust than where it hangs in the air; and its edges, slowest and
    //  coolest, crust over: a bright edge drew the grid's teeth)
    float hang = smoothstep(uFall.y, 0.55, vFall.x);
    float hot = clamp(mix(0.42, 0.66, hang) + 1.25 * (s - 0.5) + 0.3 * max(lip * hang, foot) * pat.y, 0.06, 0.97);
    hot *= mix(0.2 + 0.4 * hang, 1.0, smoothstep(0.6, 4.2, vFall.w + (pat.z - 0.5) * 3.0));
    heat = mix(heat, hot, fall);
  }
  // a fall's foot: churned up, hotter
  heat = clamp(heat + vFall.z * uLavaK.x * (0.6 + 0.4 * fine), 0.0, 1.0);
  // where it meets the sea it is quenched black, but for its cracks (the only lava that stands so low)
  heat *= mix(0.12 + 0.6 * crack, 1.0, smoothstep(-0.2, 1.6, vWorld.y + (slow - 0.5) * 1.2));
  vec3 col = mix(uCrust * (0.7 + 0.6 * fine) * mix(0.8, 1.0, open), uGlow, smoothstep(0.25, 0.7, heat));
  col = mix(col, uCore, smoothstep(0.72, 1.0, heat));
  // the shore's cooled rim
  col = mix(uCrust * 0.8, col, smoothstep(0.0, 0.35, vDepth));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// a spout: water that leaves a carved mouth and falls free (Naho Falls' triangle; a landmark's `_fall` part, its body
// modelled by tools/landmarks/naho_falls.py spout()): a round column, whole from every side, and round it a second, thin
// layer of strands. In the falls' own pattern, colours and pace (FALL_GLSL's three layers), its v the time of the way
// (uSpan: s along the mouth's floor, s falling), so the strands stretch as the water gathers speed; the same pattern
// swells and thins the body itself, so clots of water are seen to travel down it against the sky. Lit round, in the mouth's shadow
// while it is inside; its outline torn, lost in
// the big fall it joins.
const SPOUT_VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
uniform sampler2D tNoise;
uniform float uTime;
uniform vec4 uThreads;
uniform vec4 uSpan;
varying vec2 vUv2;         // round the body 0..1; s of its way (nought at the sill)
varying vec3 vWorld, vN;
varying float vShell;
void main() {
  vShell = step(0.5, uv.x);
  float sec = (1.0 - uv.y) * (uSpan.x + uSpan.y) - uSpan.x, fell = max(sec, 0.0);
  vUv2 = vec2((uv.x - 0.51 * vShell) / 0.49, sec);
  // (round the body the noise is read on a circle: no seam where it closes)
  vec3 nrm = normalize(normal);
  float lump = textureLod(tNoise, vec2(nrm.x * 0.16 + 0.37 * vShell, sec / uThreads.y - fract(uTime / uThreads.y)), 2.0).r
    + 0.6 * textureLod(tNoise, vec2(nrm.x * 0.31 + 0.5, sec / uThreads.w - fract(uTime / uThreads.w)), 1.0).g - 0.8;
  vec3 p = position + nrm * lump * (0.1 + 0.4 * min(1.0, fell / 1.4)) * (1.0 + 0.6 * vShell);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const SPOUT_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tNoise;
uniform vec3 uShallow, uDeep, uHorizon, uZenith, uFoam, uSunDir, uSunColor;
uniform float uTime, uWaterK, uSunScale;
uniform vec4 uThreads;
uniform vec2 uGrain;
uniform vec4 uSpan;        // s along the floor, s falling; m round it; m of drop by which it is all white
varying vec2 vUv2;
varying vec3 vWorld, vN;
varying float vShell;
void main() {
  float sec = vUv2.y, x = vUv2.x * uSpan.z + vShell * 3.7;
  float fell = max(sec, 0.0), drop = 4.9 * fell * fell, down = fell / uSpan.y;
  // (its strands half the big falls' width: it is a fifth as wide as they are)
  float th = texture2D(tNoise, vec2(x * 1.9 / uThreads.x, sec / uThreads.y - fract(uTime / uThreads.y))).r;
  float sh = texture2D(tNoise, vec2(x * 1.7 / uThreads.z + 0.03 * sec + 0.31, sec / uThreads.w - fract(uTime / uThreads.w) + 0.17)).g;
  float gr = texture2D(tNoise, vec2(x * 1.6 / uGrain.x + 0.07 * th, sec / uGrain.y - fract(uTime / uGrain.y))).b;
  float strand = th * 0.55 + sh * 0.45;
  // (the mouth's shadow lies on the water inside it)
  float lit = mix(0.10, 1.0, smoothstep(-1.7, 0.1, sec));
  vec3 V = normalize(cameraPosition - vWorld), N0 = normalize(vN);
  vec3 N = normalize(N0 + vec3((sh - 0.5) * 0.6, (gr - 0.5) * 0.2, (th - 0.5) * 0.6));
  // round: the side to the sun bright, the far side in its own blue shade, a little light through its thin edges
  float sun = max(dot(N, uSunDir), 0.0), up = 0.5 + 0.5 * N.y, face = max(dot(V, N0), 0.0);
  float round_ = (0.62 + 0.16 * up + 0.34 * sun) * lit * (0.3 + 0.7 * uWaterK);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(V, N), 0.0), 5.0);
  vec3 R = reflect(-V, N), sky = mix(uHorizon, uZenith, clamp(R.y * 1.3, 0.0, 1.0));
  vec3 body = mix(uShallow, uDeep, 0.5) * lit * uWaterK, milk = uFoam * round_;
  vec3 glass = mix(body, sky * lit, 0.12 + 0.6 * fres) * (0.8 + 0.4 * th) + uSunColor * pow(max(dot(R, uSunDir), 0.0), 90.0) * 0.6 * lit * uSunScale;
  vec3 veil = mix(mix(uShallow * round_, milk, 0.4), milk, smoothstep(0.26, 0.7, strand + (gr - 0.5) * 0.4));
  float white = smoothstep(0.1, uSpan.w, drop + (th - 0.5) * 2.0);
  vec3 col = mix(glass, veil, white);
  // white over the sill, and where it runs in the mouth broken by the rock under it
  float sill = smoothstep(-0.5, 0.1, sec) * (1.0 - smoothstep(0.15, 0.7, sec)) * smoothstep(0.40, 0.62, gr * 0.5 + strand * 0.5);
  col = mix(col, milk, sill * 0.7);
  // its outline: torn by the strands wherever it turns away from the eye, the more the longer it has fallen
  float torn = mix(0.02, 0.6, smoothstep(0.0, 0.8, down)) * smoothstep(0.0, 0.3, sec);
  float alpha = mix(0.94, 1.0, white) * mix(1.0, smoothstep(0.0, max(torn, 0.01), face + (strand - 0.5) * 1.2 * torn), step(0.01, torn));
  // the outer layer: strands alone, clear between them
  alpha = mix(alpha, smoothstep(0.5, 0.72, strand + (gr - 0.5) * 0.3) * smoothstep(0.05, 0.45, face) * 0.75 * smoothstep(0.1, 0.5, sec), vShell);
  col = mix(col, milk, vShell * 0.7);
  // where it comes onto the big fall the two froth together, and further down it is lost in it
  float meet = smoothstep(0.42, 0.6, down) * (1.0 - smoothstep(0.6, 0.85, down));
  col = mix(col, milk, meet * smoothstep(0.35, 0.6, gr * 0.6 + strand * 0.4) * 0.7);
  alpha *= 1.0 - smoothstep(0.55, 0.92, down + (strand - 0.5) * 0.7);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const lin = (hex) => new THREE.Color(hex);   // (linear working colour: the shaders tone-map and encode)

/**
 * @param {object} o
 * @param {object} o.world decodeWorld()'s result
 * @param {THREE.Texture} o.surface the island's tint and the canopy's shade (surface.png)
 * @param {object} o.cfg CONFIG.matanui.water
 * @param {{uniforms:object}} [o.horizon] the island's horizon (horizon.js): the mountains' shadows on the water
 * @param {{at:number[], craterRadius:number}} [o.volcano] the volcano whose lake of lava smokes (island.json `mangai`)
 * @param {Uint8Array} [o.currents] currents.bin (tools/matanui/11_currents.mjs); worked out here without it
 */
export function createWater({ world, surface, cfg, horizon = null, volcano = null, currents = null }) {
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
  const ripple = tex(rippleNormalBytes(TEX, 11, 3), TEX), noise = tex(noiseBytes(TEX, 23), TEX), FOAM = 256, foamTex = tex(waterBytes(FOAM, 5), FOAM);

  // the sea's shore, per height sample (shoreData.js; worked out here, once, about the coast alone): how deep it is,
  // and how far out to sea from a shoreline smooth below the grid's cell - two bytes a sample, one texture with mips
  // (far off its edge stays a smooth, steady line). Read bilinear in the nearest mip, not between two: the field is
  // smooth, so its mips hardly differ, and the read costs half as much
  const C = cfg.coast, shoreT0 = performance.now();
  const shore = shoreField(F.h, g.nx, g.nz, g.cell, C.field);
  // (where a river comes into it, one water becomes the other: the river takes the sea's colours and hides its bed, the
  // sea begins under it unseen, and the river thins out over it)
  const mouths = { cells: meshSamples(world, FLUID.WATER) };
  mouths.ramp = mouthRamp(world, FLUID.WATER, mouths.cells, C.mouths);
  openMouths(shore, world, mouths, { ...C.mouths, far: C.range });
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
  for (const kind of [FLUID.LAVA]) facesOf[kind] = fallFaces(world, kind, surveyOf[kind], { ...FA.face, fall: A.fall[0], run: runOf[kind] });
  const facesStats = { ms: performance.now() - facesT0, lava: facesOf[FLUID.LAVA].cells.length };
  // the fresh water's currents (riverData.js: baked), and the curtains its falls are drawn as (curtainData.js)
  const riverT0 = performance.now(), RV = cfg.rivers;
  const river = readCurrents(currents, world, FLUID.WATER) || riverCurrents(world, FLUID.WATER, surveyOf[FLUID.WATER], { ...RV.bake, run: FA.run, fall: A.fall[0] });
  river.index = new Map();
  river.cells.forEach((p, j) => river.index.set(p, j));
  const curtains = buildCurtains(world, FLUID.WATER, river, FA.curtain);
  river.cut = curtains.cut; river.ramp = mouths.ramp;
  const riverStats = { ms: performance.now() - riverT0, samples: river.cells.length };
  // a fall's look (FALL_GLSL) for one kind: its run (fallTime's, and the drop from which it is at its fastest), its
  // pattern's repeats, its bands
  const fallLook = (run, threads, skew, band, grain) => ({
    uGrain: { value: new THREE.Vector2(...grain) },
    uRun: { value: new THREE.Vector4(run[0], run[1], run[2], (run[2] * run[2] - run[0] * run[0]) / (2 * run[1])) },
    uThreads: { value: new THREE.Vector4(...threads) }, uFallBand: { value: new THREE.Vector4(band[0], band[1], skew, 0) },
  });
  const shared = {
    tRipple: { value: ripple }, tNoise: { value: noise }, tWater: { value: foamTex }, tSurface: { value: surface },
    uGrid: { value: new THREE.Vector4(g.x0, g.z0, 1 / (g.nx * g.cell), 1 / (g.nz * g.cell)) },
    uHalf: { value: new THREE.Vector2(0.5 / g.nx, 0.5 / g.nz) },
    uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() },
    uTime: { value: 0 }, uSunScale: { value: 1 }, uWaterK: { value: 1 }, ...sky.uniforms,
    uWind: { value: new THREE.Vector4(...A.wind) }, uFall: { value: new THREE.Vector2(A.fall[0], A.fall[1]) },
    uGlint: { value: A.glint }, uSwell: { value: new THREE.Vector4(...A.swell) }, uViewer: { value: new THREE.Vector2() },
  };
  // the sea's own: its shore, its swash, how far from the camera its detail is drawn (setPerf)
  const seaOnly = {
    tShore: { value: shoreTex },
    uShore: { value: new THREE.Vector4(C.edge[0], C.edge[1], C.range, C.field.depthMax) },
    uSwash: { value: new THREE.Vector4(...C.swash) }, uSwashK: { value: new THREE.Vector4(...C.swashLook) },
    uFilm: { value: new THREE.Vector2(...C.film) }, uSeaLod: { value: new THREE.Vector2(...cfg.seaLod) },
    // (the texels a metre of what SEA_FRAG reads in its branch: the small ripples, the foam)
    uLodK: { value: new THREE.Vector2(Math.log2(TEX / cfg.sea.ripple[2]), Math.log2(FOAM / C.lace[0])) }, uLace: { value: new THREE.Vector4(...C.lace) },
    uSeaFine: { value: Math.floor(A.grid[1] / A.grid[0]) * A.grid[0] },   // (m each way the sea's fine grid runs from its middle, as seaLines lays it: SEA_VERT's canopy shade)
  };
  const colours = (look) => ({ uShallow: { value: lin(look.shallow) }, uMid: { value: lin(look.mid) }, uDeep: { value: lin(look.deep) }, uFoam: { value: lin(look.foam) } });
  const waterMaterial = (look, sea, far = false) => new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...gradeUniforms(), ...shared, ...colours(look),
      ...(sea ? seaOnly : { uRiver: { value: new THREE.Vector4(...RV.pattern) }, uWhite: { value: new THREE.Vector4(...RV.white) },
        uSeaShallow: { value: lin(cfg.sea.shallow) }, uSeaMid: { value: lin(cfg.sea.mid) }, uSeaDeep: { value: lin(cfg.sea.deep) }, uSeaClarity: { value: cfg.sea.clarity }, uSeaDepth: { value: C.mouths.deep } }),
      uClarity: { value: look.clarity }, uRipple: { value: new THREE.Vector3(...look.ripple) } },
    defines: far ? { FAR: 1 } : {},
    vertexShader: sea ? SEA_VERT : FRESH_VERT, fragmentShader: sea ? SEA_FRAG : FRESH_FRAG, transparent: true, depthWrite: false, fog: true,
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
  // (its far blocks, past `rivers.lod` m, by a cheaper shader of the same colours: one read a pixel)
  const freshMat = waterMaterial(cfg.fresh, false), freshFar = waterMaterial(cfg.fresh, false, true), freshBlocks = [];
  const LV = cfg.lava, creep = LV.creep;
  const lavaMat = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...gradeUniforms(), tNoise: shared.tNoise, uTime: shared.uTime, uFall: shared.uFall,
      uLava: { value: new THREE.Vector2(LV.open[0], LV.open[1]) }, uLavaK: { value: new THREE.Vector2(LV.boil, LV.creepOpen) },
      uCreep: { value: new THREE.Vector4(creep[0], 1 / creep[1], creep[2] * creep[1] * creep[0], 0) },
      // (the fine grain is the noise read 3.7 times finer than the crust's plates: its texels a metre)
      uLavaLod: { value: new THREE.Vector3(LV.fine[0], LV.fine[1], Math.log2(TEX * creep[0] * 3.7)) },
      ...fallLook(LV.run, LV.threads, LV.skew, LV.band, LV.grain),
      uCrust: { value: lin(LV.crust) }, uGlow: { value: lin(LV.glow).multiplyScalar(LV.glowPower) }, uCore: { value: lin(LV.core).multiplyScalar(LV.corePower) } },
    vertexShader: COMMON_VERT, fragmentShader: LAVA_FRAG, fog: true,
  });
  const B = cfg.block;
  const stats = { waterTriangles: 0, lavaTriangles: 0, seaTriangles: seaIdx.length / 3, meshes: 0, shore: shoreStats, faces: facesStats, river: riverStats };
  for (const block of fluidBlocks(g.nx, g.nz, B)) {
    for (const kind of [FLUID.WATER, FLUID.LAVA]) {
      const m = buildFluidGeometry(world, kind, block, surveyOf[kind], 0.05, facesOf[kind] || null, kind === FLUID.WATER ? river : null);
      if (!m) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
      geo.setAttribute('aDepth', new THREE.BufferAttribute(m.depth, 1));
      geo.setAttribute('aFlow', new THREE.BufferAttribute(m.flow, 2));
      if (kind === FLUID.LAVA) {
        geo.setAttribute('aFall', new THREE.BufferAttribute(m.fall, 4));
        geo.setAttribute('aFace', new THREE.BufferAttribute(m.face, 4));
      } else {
        const f = new Float32Array(m.away.length * 4);
        for (let v = 0; v < m.away.length; v++) { f[v * 4] = m.fall[v * 4]; f[v * 4 + 1] = m.fall[v * 4 + 2]; f[v * 4 + 2] = m.away[v]; f[v * 4 + 3] = m.mouth[v]; }
        geo.setAttribute('aFall', new THREE.BufferAttribute(f, 4));
        geo.setAttribute('aRun', new THREE.BufferAttribute(m.run, 2));
      }
      geo.setIndex(new THREE.BufferAttribute(m.index, 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, kind === FLUID.LAVA ? lavaMat : freshMat);
      mesh.matrixAutoUpdate = false;
      // (the lava, opaque, is drawn before the ground it lies on: the depth test then rejects the ground's costly
      // pixels under it - its bed - before they are shaded; the fresh water, see-through, after everything opaque)
      if (kind === FLUID.WATER) { mesh.renderOrder = -19; mesh.userData = { fine: geo.index, coarse: new THREE.BufferAttribute(m.coarse, 1) }; freshBlocks.push(mesh); } else mesh.renderOrder = LV.order;
      group.add(mesh);
      stats.meshes++;
      if (kind === FLUID.LAVA) stats.lavaTriangles += m.index.length / 3; else stats.waterTriangles += m.index.length / 3;
    }
  }

  // the waterfalls' curtains, one mesh each (it writes its depth: a lobe in front hides the one behind it)
  const curtainMat = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...gradeUniforms(), ...shared, ...colours(cfg.fresh), uRun: fallLook(FA.run, FA.threads, FA.skew, FA.band, FA.grain).uRun,
      uStreaks: { value: new THREE.Vector4(...FA.streaks) }, uTorn: { value: new THREE.Vector4(...FA.torn) } },
    vertexShader: CURTAIN_VERT, fragmentShader: CURTAIN_FRAG, transparent: true, side: THREE.DoubleSide, fog: true,
  });
  const curtainMeshes = curtains.falls.map((f) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(f.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(f.normal, 3));
    geo.setAttribute('aLook', new THREE.BufferAttribute(f.look, 4));
    geo.setAttribute('aEdge', new THREE.BufferAttribute(f.edge, 1));
    const fine = new THREE.BufferAttribute(f.index, 1), coarse = new THREE.BufferAttribute(f.coarse, 1);
    geo.setIndex(fine);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, curtainMat);
    mesh.name = 'curtain'; mesh.matrixAutoUpdate = false; mesh.renderOrder = -18; mesh.userData = { fine, coarse };
    group.add(mesh);
    return mesh;
  });
  stats.curtainTriangles = curtains.falls.reduce((s, f) => s + f.index.length / 3, 0);

  // the foam about the rocks that stand in the water, a small mesh a square, drawn only near the viewer (addRocks)
  const RF = cfg.rocks, foamMeshes = [];
  const rockMat = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...gradeUniforms(), ...shared, ...seaOnly, ...colours(cfg.fresh), uFoamReach: { value: RF.reach } },
    vertexShader: ROCK_FOAM_VERT, fragmentShader: ROCK_FOAM_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
  });
  const gapTo = (mesh, x, z) => { const b = mesh.geometry.boundingSphere; return Math.hypot(b.center.x - x, b.center.z - z) - b.radius; };

  // the splash and the mist at the foot of the waterfalls, steam where the lava falls (spray.js): one draw call a
  // kind while one is near
  const sprayShared = { tNoise: shared.tNoise, uTime: shared.uTime, uViewer: shared.uViewer, uWaterK: shared.uWaterK };
  // (and where a fall breaks over a landmark's stone, which no survey of the ground can know: `strikes`)
  const waterFeet = [...surveyOf[FLUID.WATER].feet, ...(FA.strikes || []).map(([x, y, z, drop, dx, dz]) => ({ x, y, z, drop, dx, dz }))];
  const splash = createSpray({ feet: waterFeet, look: cfg.splash, shared: sprayShared, splash: true, name: 'splash' });
  const mist = createSpray({ feet: waterFeet, look: cfg.mist, shared: sprayShared, name: 'mist' });
  const steamAt = [...surveyOf[FLUID.LAVA].feet, ...surveyOf[FLUID.LAVA].vents.map((v) => ({ ...v, drop: cfg.steam.vent[2], dx: 0, dz: 0 }))];
  // (where lava pours into the sea it raises white steam, tall and thick: the sign of an ocean entry from far off)
  const atSea = (v) => v.y < 1.5;
  const quench = createSpray({ feet: steamAt.filter(atSea), look: cfg.quench, shared: sprayShared, glow: lin(LV.glow).multiplyScalar(LV.glowPower * cfg.quench.glow), name: 'quench' });
  const steam = createSpray({ feet: steamAt.filter((v) => !atSea(v)), look: cfg.steam, shared: sprayShared, glow: lin(LV.glow).multiplyScalar(LV.glowPower * cfg.steam.glow), name: 'steam' });
  // the volcano's plume, seen from half the island away: the same puffs, a hundred times the size, from its lake of lava
  const mouth = volcano ? surveyOf[FLUID.LAVA].vents.filter((v) => Math.hypot(v.x - volcano.at[0], v.z - volcano.at[1]) < volcano.craterRadius).sort((a, b) => b.y - a.y)[0] : null;
  const plume = createSpray({ feet: mouth ? [{ x: volcano.at[0], y: mouth.y, z: volcano.at[1], drop: cfg.plume.full, dx: cfg.plume.wind[0], dz: cfg.plume.wind[1] }] : [], look: cfg.plume, shared: sprayShared,
    glow: lin(LV.glow).multiplyScalar(LV.glowPower * cfg.plume.glow), name: 'plume' });
  const sprays = [splash, mist, steam, quench, plume];
  group.add(splash.mesh, mist.mesh, steam.mesh, quench.mesh, plume.mesh);
  stats.waterFeet = surveyOf[FLUID.WATER].feet.length; stats.lavaFeet = surveyOf[FLUID.LAVA].feet.length; stats.lavaVents = surveyOf[FLUID.LAVA].vents.length;
  stats.spray = { splash: splash.stats, mist: mist.stats, steam: steam.stats, quench: quench.stats, plume: plume.stats };

  const tmp = new THREE.Color();
  const perf = { shader: 1, effects: 1, falls: 1 };
  return {
    group, sea, stats,
    /** The falls' feet (surveyFluid): where the fresh water's and the lava's falls land. */
    feet: { water: surveyOf[FLUID.WATER].feet, lava: surveyOf[FLUID.LAVA].feet },
    /** The ripples' normal map (alpha: their height) and the noise the water is patterned with, for other water to share. */
    textures: { ripple, noise },
    /** The material of a landmark's own falling water, `span` as uSpan (SPOUT_FRAG): the falls' colours, pattern and light. */
    spout: (span) => new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...gradeUniforms(), tNoise: shared.tNoise, uTime: shared.uTime, uWaterK: shared.uWaterK,
        uHorizon: shared.uHorizon, uZenith: shared.uZenith, uSunDir: shared.uSunDir, uSunColor: shared.uSunColor, uSunScale: shared.uSunScale,
        uShallow: freshMat.uniforms.uMid, uDeep: freshMat.uniforms.uDeep, uFoam: freshMat.uniforms.uFoam, uThreads: { value: new THREE.Vector4(...FA.threads) }, uGrain: { value: new THREE.Vector2(...FA.grain) },
        uSpan: { value: new THREE.Vector4(...span) } },
      vertexShader: SPOUT_VERT, fragmentShader: SPOUT_FRAG, transparent: true, depthWrite: false, fog: true,
    }),
    /**
     * Lay foam about the rocks that stand in the water (rockFoam.js; once, when what stands on the island is there).
     * @param {object} store propsData.js parseProps()'s
     * @param {number[]} tops how high each of its models stands at size 1
     */
    addRocks(store, tops) {
      const t0 = performance.now(), squares = rockFoam(world, store, { ...RF, tops }, river);
      for (const q of squares) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(q.position, 3));
        geo.setAttribute('aFoam', new THREE.BufferAttribute(q.foam, 4));
        geo.setIndex(new THREE.BufferAttribute(q.index, 1));
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, rockMat);
        mesh.name = 'rockFoam'; mesh.matrixAutoUpdate = false; mesh.renderOrder = -17; mesh.visible = false;
        group.add(mesh);
        foamMeshes.push(mesh);
      }
      stats.rockFoam = { rocks: squares.rocks, meshes: squares.length, triangles: squares.reduce((s, q) => s + q.index.length / 3, 0), ms: performance.now() - t0 };
    },
    /** The sea's swell for what floats on it: the GLSL (`float seaLift(vec2 xz)`, m) and the uniforms it reads. */
    afloat: { glsl: AFLOAT, uniforms: { tShore: seaOnly.tShore, uShore: seaOnly.uShore, uGrid: shared.uGrid, uHalf: shared.uHalf, uSwell: shared.uSwell, uViewer: shared.uViewer, uTime: shared.uTime } },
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
      splash.update(focus); mist.update(focus); steam.update(focus); quench.update(focus); plume.update(focus);
      // by how far off: the rivers' cheaper shader, the curtains' coarser mesh, the rocks' foam only near by
      const lod = RV.lod * (0.4 + 0.6 * perf.shader);
      for (const m of freshBlocks) {
        const near = gapTo(m, focus.x, focus.z) < (m.material === freshMat ? lod * 1.1 : lod), want = near ? m.userData.fine : m.userData.coarse;
        m.material = near ? freshMat : freshFar;
        if (m.geometry.index !== want) m.geometry.setIndex(want);
      }
      for (const m of curtainMeshes) { const near = gapTo(m, focus.x, focus.z) < FA.curtain.lod, want = near ? m.userData.fine : m.userData.coarse; if (m.geometry.index !== want) m.geometry.setIndex(want); }
      for (const m of foamMeshes) m.visible = perf.effects > 0.3 && gapTo(m, focus.x, focus.z) < RF.reach;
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
      splash.setScale(perf.falls); mist.setScale(perf.falls * perf.effects); steam.setScale(perf.effects); quench.setScale(perf.effects);
    },
    /** The levels setPerf last applied ({ shader, effects, falls }, 0..1). */
    get perf() { return perf; },
    dispose() {
      group.traverse((o) => { if (o.isMesh && !sprays.some((sp) => sp.mesh === o)) o.geometry.dispose(); });
      sea.material.dispose(); freshMat.dispose(); freshFar.dispose(); lavaMat.dispose(); curtainMat.dispose(); rockMat.dispose(); ripple.dispose(); noise.dispose(); foamTex.dispose(); shoreTex.dispose();
      for (const sp of sprays) sp.dispose();
    },
  };
}
