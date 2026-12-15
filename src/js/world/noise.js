/**
 * Tileable noise for the open world's shaders (clouds, water, lava): built once at load, no assets. Pure.
 */

/** A seeded lattice of n x n random values, 0..1. */
function lattice(n, seed) {
  const a = new Float32Array(n * n);
  let s = (seed * 2654435761) >>> 0;
  for (let i = 0; i < a.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; a[i] = s / 4294967296; }
  return a;
}

/** Smooth value noise on a wrapping n x n lattice at (u, v) in 0..1. */
function sampleLattice(L, n, u, v) {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), tx = x - i, ty = y - j;
  const sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10), sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
  const i0 = ((i % n) + n) % n, i1 = (i0 + 1) % n, j0 = ((j % n) + n) % n, j1 = (j0 + 1) % n;
  const a = L[j0 * n + i0], b = L[j0 * n + i1], c = L[j1 * n + i0], d = L[j1 * n + i1];
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/**
 * Tileable fractal noise, `size` x `size`, values 0..1 (mean about 0.5).
 * @param {number} base lattice cells across the tile at the first octave
 */
export function fractalNoise(size, base = 4, octaves = 5, seed = 1, gain = 0.5) {
  const out = new Float32Array(size * size);
  let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o++) {
    const n = base << o, L = lattice(n, seed + o * 17);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) out[y * size + x] += sampleLattice(L, n, x / size, y / size) * amp;
    sum += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

/**
 * RGBA bytes for a shader noise texture: R and G two independent fractal noises, B a finer one, A a billowy
 * one (clouds). All tile.
 */
export function noiseBytes(size = 128, seed = 7) {
  const a = fractalNoise(size, 4, 5, seed), b = fractalNoise(size, 4, 5, seed + 101), c = fractalNoise(size, 16, 3, seed + 202), d = fractalNoise(size, 3, 6, seed + 303, 0.55);
  const out = new Uint8Array(size * size * 4);
  const stretch = (v) => Math.max(0, Math.min(255, Math.round(((v - 0.5) * 1.9 + 0.5) * 255)));   // (fractal sums crowd the middle)
  for (let i = 0; i < size * size; i++) { out[i * 4] = stretch(a[i]); out[i * 4 + 1] = stretch(b[i]); out[i * 4 + 2] = stretch(c[i]); out[i * 4 + 3] = stretch(d[i]); }
  return out;
}

/**
 * RGBA bytes of a tileable normal map of a rippled surface (RGB = normal, y up in the texture's plane: x, z
 * slopes in R and G; A = the height it was made from).
 * @param {number} strength slope scale
 */
export function rippleNormalBytes(size = 128, seed = 11, strength = 3) {
  const h = fractalNoise(size, 6, 4, seed, 0.55);
  const out = new Uint8Array(size * size * 4);
  const at = (x, y) => h[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength * size / 64, dy = (at(x, y + 1) - at(x, y - 1)) * strength * size / 64;
    const l = 1 / Math.hypot(dx, dy, 1), p = (y * size + x) * 4;
    out[p] = Math.round((-dx * l * 0.5 + 0.5) * 255); out[p + 1] = Math.round((-dy * l * 0.5 + 0.5) * 255); out[p + 2] = Math.round((l * 0.5 + 0.5) * 255);
    out[p + 3] = Math.round(h[y * size + x] * 255);
  }
  return out;
}
