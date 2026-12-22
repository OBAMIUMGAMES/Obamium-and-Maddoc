/**
 * The island's ground cover as data (design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md, "Grass" and "Ferns"): where every
 * tuft of grass and every fern stands, worked out from the place alone. Nothing is stored per plant: the pipeline
 * bakes how thickly each grows over the island (tools/matanui/06_scatter.py, the cover masks: cover.bin), and a plant
 * stands where its own lattice point's random numbers fall under that. The numbers are a hash of the lattice point's
 * whole coordinates, so the same meadow has the same tufts on every visit, in every session, whichever patch was made
 * first. Pure: no three.js, no state (src/js/world/groundCover.js draws what this lays out).
 */

/** Floats per grass or fern card (groundCover.js reads them as four vec4 per instance). */
export const CARD_STRIDE = 16;
/** Floats per fern drawn as a mesh. */
export const FERN_STRIDE = 8;

/**
 * A place's own random number, 0..1: a hash of a lattice point's whole coordinates and a salt (one salt per use).
 * @param {number} ix @param {number} iz @param {number} salt whole numbers
 */
export function coverHash(ix, iz, salt) {
  // (each coordinate mixed in turn, then finished as murmur3 finishes: x and z never cancel one another)
  let h = Math.imul((ix | 0) ^ 0x9E3779B9, 0x85EBCA6B);
  h ^= h >>> 13; h = Math.imul(h ^ (iz | 0), 0xC2B2AE35);
  h ^= h >>> 16; h = Math.imul(h ^ (salt | 0), 0x27D4EB2F);
  h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B);
  h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * How much of the grass is still drawn `d` m from the camera (0..1): `keep` is a list of [m, share], the share falling
 * from 1 to 0 along it. Pure.
 * @param {number} d
 * @param {number[][]} keep
 */
export function keptAt(d, keep) {
  if (d <= keep[0][0]) return keep[0][1];
  for (let i = 1; i < keep.length; i++) {
    if (d <= keep[i][0]) { const [d0, s0] = keep[i - 1], [d1, s1] = keep[i]; return s0 + (s1 - s0) * (d - d0) / (d1 - d0); }
  }
  return keep[keep.length - 1][1];
}

/**
 * The distance (m) at which a tuft of `rank` (its own random number, 0..1) is no longer drawn: where the kept share
 * falls to its rank. A tuft of low rank is seen farthest; together they thin with the distance exactly as `keep` says,
 * each one going at its own distance (shrinking into the ground over a few metres: the shader), none ever popping.
 * @param {number} rank
 * @param {number[][]} keep [m, share] pairs, the share not rising
 */
export function goneAt(rank, keep) {
  const last = keep[keep.length - 1];
  if (rank >= keep[0][1]) return keep[0][0];
  for (let i = 1; i < keep.length; i++) {
    const [d0, s0] = keep[i - 1], [d1, s1] = keep[i];
    if (rank >= s1) return s0 === s1 ? d1 : d0 + (d1 - d0) * (s0 - rank) / (s0 - s1);
  }
  return last[0];
}

/**
 * Which of a list a random number picks, by the list's weights. Pure.
 * @param {number} r 0..1
 * @param {number[]} weights
 */
export function pickWeighted(r, weights) {
  let total = 0;
  for (const w of weights) total += w;
  let t = r * total;
  for (let i = 0; i < weights.length; i++) { t -= weights[i]; if (t < 0) return i; }
  return weights.length - 1;
}

/**
 * The cards and the ferns of one square patch of ground.
 *
 * Grass: a lattice of `grass.spacing` m; each point, moved up to `grass.jitter` of a spacing by its own numbers, carries
 * a tuft where its number falls under the grass mask there (times what its ground material allows). Its kind follows
 * the dry mask (the dry cards' share), then its own number among the kinds' weights - tall seeding grass in drifts (a
 * coarse number shared by `grass.drift` m), sparse tufts where the mask is thin; its size follows the mask too (thin
 * grass is lower). Ferns: the same on a lattice of `fern.spacing` m under the fern mask.
 *
 * @param {number} px the patch's west edge (m) @param {number} pz its north edge
 * @param {object} o
 * @param {number} o.size the patch's side, m
 * @param {{spacing:number, jitter:number, keep:number[][], width:number[], thin:number, drift:number, seedShare:number}} o.grass
 * @param {{spacing:number, jitter:number, scale:number[], reach:number[]}} o.fern `reach` [m to which it is its near
 *   mesh, its middle one, its card]
 * @param {{green:number[], lush:number[], seed:number[], sparse:number[], dry:number[], fern:number[]}} o.kinds card
 *   indices (cover.json `cards`) by use
 * @param {{rect:number[], size:number[], root:number}[]} o.cards each card's cell in the atlas (u0, v0, du, dv), its
 *   size on the ground (m) and its root line (a share of its height from the bottom)
 * @param {{size:number[]}[]} o.ferns each fern model's size at scale 1 (m: across, high)
 * @param {(channel:number, x:number, z:number) => number} o.mask the cover masks, 0..1 (0 grass, 1 dry, 2 fern)
 * @param {(x:number, z:number, out:{y:number, gx:number, gz:number, grass:number, fern:number}) => boolean} o.ground
 *   the ground at a place: its height, its gradient, how much grass and fern its material lets grow (0..1); false
 *   where nothing grows (water, a steep face, a hole)
 * @param {{cards:Float32Array, ferns:Float32Array}} out arrays to fill (CARD_STRIDE and FERN_STRIDE floats each)
 * @returns {{cards:number, ferns:number, minY:number, maxY:number}} how many of each were laid, and the heights they span
 */
export function coverPatch(px, pz, o, out) {
  const it = coverPatchSteps(px, pz, o, out, Infinity);
  let r;
  do r = it.next(); while (!r.done);
  return r.value;
}

/**
 * `coverPatch` a few lattice rows at a time: a generator that yields after every `rows` rows of the grass (and once
 * before the ferns), and returns what coverPatch returns. The game resumes it over several frames so that laying a
 * patch never takes more than the frame's budget (audit 04 B6); the result is the same as coverPatch's.
 * @param {number} px @param {number} pz @param {object} o @param {{cards:Float32Array, ferns:Float32Array}} out
 * @param {number} rows rows between yields (Infinity: none)
 */
export function* coverPatchSteps(px, pz, o, out, rows) {
  const G = o.grass, F = o.fern, g = { y: 0, gx: 0, gz: 0, grass: 0, fern: 0 };
  let nc = 0, nf = 0, minY = Infinity, maxY = -Infinity;
  const maxCards = Math.floor(out.cards.length / CARD_STRIDE), maxFerns = Math.floor(out.ferns.length / FERN_STRIDE);
  const card = (x, z, kind, width, height, yaw, near, gone) => {
    const c = o.cards[kind], q = nc * CARD_STRIDE, A = out.cards;
    A[q] = x; A[q + 1] = g.y; A[q + 2] = z; A[q + 3] = width;
    A[q + 4] = Math.cos(yaw); A[q + 5] = Math.sin(yaw); A[q + 6] = height; A[q + 7] = c.root;
    A[q + 8] = c.rect[0]; A[q + 9] = c.rect[1]; A[q + 10] = c.rect[2]; A[q + 11] = c.rect[3];
    A[q + 12] = near; A[q + 13] = gone; A[q + 14] = g.gx; A[q + 15] = g.gz;
    nc++;
    if (g.y < minY) minY = g.y;
    if (g.y + height > maxY) maxY = g.y + height;
  };
  // ---- grass ----
  if (G && G.spacing > 0) {
    const s = G.spacing, i0 = Math.ceil(px / s), i1 = Math.ceil((px + o.size) / s), k0 = Math.ceil(pz / s), k1 = Math.ceil((pz + o.size) / s);
    const far = G.keep[G.keep.length - 1][0];
    for (let k = k0; k < k1; k++) {
      if (k > k0 && (k - k0) % rows === 0) yield;
      for (let i = i0; i < i1; i++) {
      if (nc >= maxCards) break;
      const x = (i + (coverHash(i, k, 1) - 0.5) * G.jitter) * s, z = (k + (coverHash(i, k, 2) - 0.5) * G.jitter) * s;
      const m = o.mask(0, x, z);
      if (m <= 0.004) continue;
      if (!o.ground(x, z, g) || g.grass <= 0) continue;
      const d = m * g.grass;
      if (coverHash(i, k, 3) >= d) continue;
      const dry = o.mask(1, x, z), r = coverHash(i, k, 4);
      let kinds;
      if (coverHash(i, k, 5) < dry) kinds = o.kinds.dry;
      else if (d < G.thin) kinds = o.kinds.sparse;
      else if (coverHash(Math.floor(x / G.drift), Math.floor(z / G.drift), 6) < G.seedShare && r < 0.6) kinds = o.kinds.seed;
      else kinds = d > 0.72 && r > 0.55 ? o.kinds.lush : o.kinds.green;
      const kind = kinds[Math.min(kinds.length - 1, Math.floor(coverHash(i, k, 7) * kinds.length))];
      const c = o.cards[kind], size = (G.width[0] + (G.width[1] - G.width[0]) * coverHash(i, k, 8)) * (0.72 + 0.28 * Math.min(1, d * 1.4));
      card(x, z, kind, c.size[0] * size, c.size[1] * size * (0.85 + 0.3 * coverHash(i, k, 9)), coverHash(i, k, 10) * Math.PI, 0, Math.min(far, goneAt(coverHash(i, k, 11), G.keep)));
      }
    }
  }
  if (rows < Infinity) yield;
  // ---- ferns ----
  if (F && F.spacing > 0 && o.ferns.length) {
    const s = F.spacing, i0 = Math.ceil(px / s), i1 = Math.ceil((px + o.size) / s), k0 = Math.ceil(pz / s), k1 = Math.ceil((pz + o.size) / s);
    for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) {
      if (nf >= maxFerns || nc >= maxCards) break;
      const x = (i + (coverHash(i, k, 21) - 0.5) * F.jitter) * s, z = (k + (coverHash(i, k, 22) - 0.5) * F.jitter) * s;
      const m = o.mask(2, x, z);
      if (m <= 0.004) continue;
      if (!o.ground(x, z, g) || g.fern <= 0) continue;
      if (coverHash(i, k, 23) >= m * g.fern) continue;
      const model = Math.min(o.ferns.length - 1, Math.floor(coverHash(i, k, 24) * o.ferns.length));
      const t = coverHash(i, k, 25), scale = F.scale[0] + (F.scale[1] - F.scale[0]) * t * t, yaw = coverHash(i, k, 26) * Math.PI * 2;
      const q = nf * FERN_STRIDE, A = out.ferns;
      A[q] = x; A[q + 1] = g.y; A[q + 2] = z; A[q + 3] = scale;
      A[q + 4] = Math.cos(yaw); A[q + 5] = Math.sin(yaw); A[q + 6] = model; A[q + 7] = 0;
      nf++;
      // far off the same fern is a card: it appears where the middle mesh goes, and goes at the cards' reach
      const kind = o.kinds.fern[model], c = o.cards[kind];
      card(x, z, kind, c.size[0] * scale, c.size[1] * scale, yaw, F.reach[1], F.keep ? goneAt(coverHash(i, k, 27), F.keep) : F.reach[2]);
    }
  }
  return { cards: nc, ferns: nf, minY, maxY };
}

/**
 * Order a patch's cards farthest-going first (by `gone`, the card's aD.y), so that those already gone at a distance
 * are a tail of the list and a draw from there can leave them off (`cardsReaching`). Pure; no allocation: `keys` holds
 * at least `n` numbers and `tmp` at least `n * CARD_STRIDE` floats. Equal distances keep the order they were laid in.
 * @param {Float32Array} cards CARD_STRIDE floats a card @param {number} n how many
 * @param {Float64Array} keys scratch @param {Float32Array} tmp scratch
 */
const F32 = new Float32Array(1), U32 = new Uint32Array(F32.buffer);
export function sortCardsByGone(cards, n, keys, tmp) {
  // one key a card: the distance, farthest first (exactly: a float32 >= 0 orders as its bits), then its place in the list
  for (let i = 0; i < n; i++) { F32[0] = Math.max(0, cards[i * CARD_STRIDE + 13]); keys[i] = (0xffffffff - U32[0]) * 65536 + i; }
  const k = keys.subarray(0, n);
  k.sort();
  tmp.set(cards.subarray(0, n * CARD_STRIDE));
  for (let j = 0; j < n; j++) {
    const i = k[j] % 65536;
    cards.set(tmp.subarray(i * CARD_STRIDE, (i + 1) * CARD_STRIDE), j * CARD_STRIDE);
  }
}

/**
 * How many of a patch's cards, ordered by `sortCardsByGone`, are still there `d` m from the camera (their gone
 * distance is past it): the instance count to draw. Pure.
 * @param {Float32Array} cards @param {number} n @param {number} d metres (the patch's nearest point; already divided
 *   by the quality's share of the distances)
 */
export function cardsReaching(cards, n, d) {
  let lo = 0, hi = n;                                   // (the first card whose gone distance is not past d)
  while (lo < hi) { const m = (lo + hi) >> 1; if (cards[m * CARD_STRIDE + 13] > d) lo = m + 1; else hi = m; }
  return lo;
}

/**
 * The ferns to draw as meshes round a camera: from the patches' own lists, those within `reach` m, and - past `always`
 * m - only those the camera can face (a wedge `halfAngle` radians to either side of its heading). Written as [x, y, z,
 * scale, cos, sin, 0, 0] per fern into one array per model.
 * @param {{ferns:Float32Array, fernCount:number}[]} patches
 * @param {number} ex the camera @param {number} ez
 * @param {number} dx its heading on the ground (unit; 0, 0: every way) @param {number} dz
 * @param {{reach:number, always:number, cos:number}} see
 * @param {Float32Array[]} out one array per fern model @param {number[]} counts filled: how many of each
 */
export function gatherFerns(patches, ex, ez, dx, dz, see, out, counts) {
  for (let m = 0; m < counts.length; m++) counts[m] = 0;
  const r2 = see.reach * see.reach, a2 = see.always * see.always, all = dx === 0 && dz === 0;
  for (const p of patches) {
    const A = p.ferns;
    for (let i = 0; i < p.fernCount; i++) {
      const q = i * FERN_STRIDE, ox = A[q] - ex, oz = A[q + 2] - ez, d2 = ox * ox + oz * oz;
      if (d2 > r2) continue;
      if (!all && d2 > a2 && ox * dx + oz * dz < see.cos * Math.sqrt(d2)) continue;
      const m = A[q + 6] | 0, O = out[m], n = counts[m];
      if ((n + 1) * FERN_STRIDE > O.length) continue;
      const w = n * FERN_STRIDE;
      O[w] = A[q]; O[w + 1] = A[q + 1]; O[w + 2] = A[q + 2]; O[w + 3] = A[q + 3]; O[w + 4] = A[q + 4]; O[w + 5] = A[q + 5]; O[w + 6] = 0; O[w + 7] = 0;
      counts[m] = n + 1;
    }
  }
}

/**
 * How detailed the ground cover should be drawn for the frame times seen (the adaptive quality of the rendering budget:
 * MATA_NUI_GEOLOGY_OVERHAUL.md, "Rendering budget"). A slow controller, not a switch: the frame time is smoothed over
 * `window` s; while it stays above `slow` ms the quality falls by `down` a second, while it stays under `fast` ms it
 * rises by `up` a second, and between the two it holds - so one long frame changes nothing, and the cover's reach (a
 * distance in a shader) drifts by a few percent a second, never jumps. Pure: the state in, the state out.
 * @param {{q:number, ms:number}} state the quality (min..1) and the smoothed frame time (ms)
 * @param {number} dt the frame's time, s
 * @param {{window:number, slow:number, fast:number, down:number, up:number, min:number}} cfg
 */
/**
 * The island's quality following the performance manager's ladder (perf/perfManager.js levels().q; the performance
 * overhaul): the ladder steps in rungs, the quality drifts to its rung at `down` a second going down and `up` a second
 * going up, so a distance inside a shader (the cover's reach, the ground's grain) never jumps. Pure.
 * @param {{q:number}} state the quality now (min..1)
 * @param {number} want the quality the ladder asks for (min..1)
 * @param {number} dt s since the last call
 * @param {{down:number, up:number, min:number}} cfg
 */
export function followQuality(state, want, dt, cfg) {
  if (!(dt > 0)) return state;
  const w = Math.min(1, Math.max(cfg.min, want));
  if (state.q > w) state.q = Math.max(w, state.q - cfg.down * dt);
  else if (state.q < w) state.q = Math.min(w, state.q + cfg.up * dt);
  return state;
}

export function adaptQuality(state, dt, cfg) {
  if (!(dt > 0)) return state;
  const ms = Math.min(dt * 1000, 250);                       // (a hitch of seconds - a load - is not a frame rate)
  const k = Math.min(1, dt / cfg.window);
  state.ms += (ms - state.ms) * k;
  if (state.ms > cfg.slow) state.q = Math.max(cfg.min, state.q - cfg.down * dt);
  else if (state.ms < cfg.fast) state.q = Math.min(1, state.q + cfg.up * dt);
  return state;
}
