/**
 * The water's one patterned texture (water.js), made once when the island loads: nothing in the APK, one texture for
 * the sea, the rivers, the falls and the foam about the rocks. All four channels tile. Pure (unit-tested).
 *
 *   R  lace: foam's web of bubbles - bright along the walls between large and small cells, dark in them. Cut at a
 *      threshold it is thin broken threads; the lower the threshold, the more its holes close, to solid white
 *   G  streaks: long torn threads down the texture (its v), for water that falls or runs fast; cut the same way
 *   B  billows: soft puffs, for the froth at a fall's foot and to break up what would else look even
 *   A  caustics: the bright web sunlight throws on the bed of shallow water
 */
import { fractalNoise } from './noise.js';

/** A small seeded generator of numbers 0..1. */
function random(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * Tileable cells: per texel, how near it is to the wall between its cell and the next (1 on the wall, falling to 0
 * `wide` of a cell in), over n x n cells jittered in their squares, the texel first moved by (wx, wy) (0..1 of the tile).
 */
function cellWalls(size, n, seed, wide, wx, wy, amount) {
  const rnd = random(seed), px = new Float32Array(n * n), py = new Float32Array(n * n), out = new Float32Array(size * size);
  for (let i = 0; i < n * n; i++) { px[i] = 0.12 + 0.76 * rnd(); py[i] = 0.12 + 0.76 * rnd(); }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const q = y * size + x, u = ((x / size + (wx[q] - 0.5) * amount + 1) % 1) * n, v = ((y / size + (wy[q] - 0.5) * amount + 1) % 1) * n;
    const ci = Math.floor(u), cj = Math.floor(v);
    let a = 9, b = 9;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const i = (ci + di + n) % n, j = (cj + dj + n) % n;
      const dx = ci + di + px[j * n + i] - u, dy = cj + dj + py[j * n + i] - v, d = Math.sqrt(dx * dx + dy * dy);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    out[q] = Math.max(0, 1 - (b - a) / wide);
  }
  return out;
}

/** The texture's bytes (RGBA), `size` texels a side. */
export function waterBytes(size = 256, seed = 5) {
  const n = size * size, out = new Uint8Array(n * 4), byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const wx = fractalNoise(size, 4, 4, seed), wy = fractalNoise(size, 4, 4, seed + 31), broad = fractalNoise(size, 3, 4, seed + 62), fine = fractalNoise(size, 24, 3, seed + 93);
  // the lace: large cells whose walls thin and break, small bubbles along them
  const big = cellWalls(size, 7, seed + 7, 0.62, wx, wy, 0.16), small = cellWalls(size, 19, seed + 11, 0.7, wy, wx, 0.05);
  for (let q = 0; q < n; q++) {
    const b = big[q], web = Math.max(Math.pow(b, 1.5), small[q] * (0.3 + 0.55 * b));
    out[q * 4] = byte(web * 0.8 + (broad[q] - 0.5) * 0.7 + (fine[q] - 0.5) * 0.25 + 0.06);
  }
  // the streaks: noise drawn out eight times down the texture, in threads and in broader sheets
  const thread = streaks(size, 26, 3, seed + 41, wx, 0.05), sheet = streaks(size, 9, 2, seed + 43, wy, 0.09), hair = streaks(size, 64, 6, seed + 47, wx, 0.05);
  for (let q = 0; q < n; q++) {
    const v = thread[q] * 0.56 + sheet[q] * 0.22 + hair[q] * 0.22;
    out[q * 4 + 1] = byte((v - 0.5) * 2.2 + 0.5);
  }
  // the billows: rounded heads (the inside of cells), heads on heads
  const puffA = cellWalls(size, 5, seed + 17, 1, wx, wy, 0.1), puffB = cellWalls(size, 12, seed + 19, 1, wy, wx, 0.05);
  for (let q = 0; q < n; q++) out[q * 4 + 2] = byte(((1 - puffA[q]) * 0.55 + (1 - puffB[q]) * 0.35 + (broad[q] - 0.5) * 0.6 + 0.1));
  // the caustics: light bent by a few crossing waves, gathered where they meet
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = x / size * Math.PI * 2, py = y / size * Math.PI * 2;
    let ix = px, iy = py, c = 1;
    for (let k = 0; k < 5; k++) {
      const t = 23 * (1 - 3.5 / (k + 1));
      const nx = px + Math.cos(t - ix) + Math.sin(t + iy), ny = py + Math.sin(t - iy) + Math.cos(t + ix);
      ix = nx; iy = ny;
      const a = Math.sin(ix + t) / 0.005, b = Math.cos(iy + t) / 0.005;
      c += 1 / Math.hypot((px - 250) / a, (py - 250) / b);
    }
    c = Math.abs(1.17 - Math.pow(c / 5, 1.4));
    out[(y * size + x) * 4 + 3] = byte(Math.min(1, Math.pow(c, 8)));
  }
  return out;
}

/** Tileable value noise `across` cells wide and `down` cells long over the tile, two octaves, 0..1, wandering sideways by `warp` (x `amount` of the tile). */
function streaks(size, across, down, seed, warp, amount) {
  const out = new Float32Array(size * size);
  let amp = 0.67;
  for (let o = 0; o < 2; o++, amp = 0.33) {
    const nx = across << o, ny = down << o, rnd = random(seed + o * 13), L = new Float32Array(nx * ny);
    for (let i = 0; i < L.length; i++) L[i] = rnd();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = ((x / size + (warp[y * size + x] - 0.5) * amount + 1) % 1) * nx, v = y / size * ny, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      const sa = a * a * (3 - 2 * a), sb = b * b * (3 - 2 * b), i1 = (i + 1) % nx, j1 = (j + 1) % ny;
      out[y * size + x] += amp * ((L[j * nx + i] * (1 - sa) + L[j * nx + i1] * sa) * (1 - sb) + (L[j1 * nx + i] * (1 - sa) + L[j1 * nx + i1] * sa) * sb);
    }
  }
  return out;
}
