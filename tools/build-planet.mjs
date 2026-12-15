/**
 * SPHERUS MAGNA for INFERNO SLAM's planet scene (src/js/ultimate/planetScene.js, design/ultimates.md).
 *
 * The supplied storyboard (assets/source/cinematics/spherus-magna-storyboard.jpg) shows the intact planet in
 * its first panel, from the front, lit from the upper left, its lower part cut by the panel's caption. This
 * turns that view into an equirectangular texture for a sphere that, seen from the same direction, shows
 * the panel's planet again:
 *   1. the disc measured on the panel (centre, radius) - fitted by hand against its limb (an automatic fit
 *      is thrown off by the nebulae and the flare on the upper-left limb);
 *   2. the trusted region: the cap within THETA_MAX of the view axis (the outer ring is foreshortened, darkened
 *      and carries the atmosphere glow) above the caption's edge;
 *   3. the light baked into the painting taken out (a fit of its luminance across the inner disc: the sun's
 *      gradient from the upper left), so the scene's own light does not light it twice;
 *   4. every other point of the sphere (the far side, the south under the caption) made of rigid copies of
 *      the trusted region turned to evenly spread directions (each with its own roll), weighted toward each
 *      copy's centre and blended under a noise mask at their seams - the planet's own landscapes, undistorted.
 * Usage: node tools/build-planet.mjs [out.jpg] [previewDir]
 */
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const SRC = 'assets/source/cinematics/spherus-magna-storyboard.jpg';
const OUT = process.argv[2] || 'assets/cinematics/spherus-magna.jpg';
const PREVIEW = process.argv[3] || null;
const PANEL = { left: 8, top: 38, width: 824, height: 264 }; // panel 1 ("ESTABLISHING - SPHERUS MAGNA")
const DISC = { cx: 420, cy: 231, R: 225.4 };                  // measured on the panel
const BOTTOM = 257;                                           // last clean row above the caption bar
const THETA_MAX = (60 * Math.PI) / 180;
const W = 1024, H = 512;

const { data, info } = await sharp(SRC).extract(PANEL).raw().toBuffer({ resolveWithObject: true });
const PW = info.width, PH = info.height, C = info.channels;
const srgb = (v) => (v / 255) ** 2.2;          // to linear (the fit and blends in linear light)
const img = new Float32Array(PW * PH * 3);
for (let i = 0; i < PW * PH; i++) for (let k = 0; k < 3; k++) img[i * 3 + k] = srgb(data[i * C + k]);
const vMax = (BOTTOM - DISC.cy) / DISC.R;       // the caption's edge, in disc units below the centre
const latCut = Math.asin(-vMax);                // ... as a latitude (orthographic: a row is a latitude)

/** Bilinear sample of the panel at disc coordinates (u right, v down, in radii). */
function sample(u, v, out) {
  const x = DISC.cx + u * DISC.R - 0.5, y = DISC.cy + v * DISC.R - 0.5;
  const x0 = Math.max(0, Math.min(PW - 2, Math.floor(x))), y0 = Math.max(0, Math.min(PH - 2, Math.floor(y)));
  const fx = Math.min(1, Math.max(0, x - x0)), fy = Math.min(1, Math.max(0, y - y0));
  for (let k = 0; k < 3; k++) {
    const a = img[(y0 * PW + x0) * 3 + k], b = img[(y0 * PW + x0 + 1) * 3 + k], c = img[((y0 + 1) * PW + x0) * 3 + k], d = img[((y0 + 1) * PW + x0 + 1) * 3 + k];
    out[k] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }
  return out;
}

// ---- 3. the painting's own light: a gradient across the disc, luminance ~ c0 + c1 u + c2 (-v), fitted over the
// inner cap only (the limb carries the atmosphere's glow and the sun's flare, which are not the ground's light)
const FIT_THETA = (50 * Math.PI) / 180;
const ATA = Array.from({ length: 3 }, () => new Float64Array(3)), ATb = new Float64Array(3);
const px = new Float32Array(3);
let lumSum = 0, lumN = 0;
for (let y = 0; y < PH; y += 2) for (let x = 0; x < PW; x += 2) {
  const u = (x + 0.5 - DISC.cx) / DISC.R, v = (y + 0.5 - DISC.cy) / DISC.R, r2 = u * u + v * v;
  if (r2 >= 1 || y > BOTTOM) continue;
  if (Math.acos(Math.sqrt(1 - r2)) > FIT_THETA) continue;
  sample(u, v, px);
  const Y = 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2];
  lumSum += Y; lumN++;
  const row = [1, u, -v];
  for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) ATA[i][j] += row[i] * row[j]; ATb[i] += row[i] * Y; }
}
const M = ATA.map((r, i) => [...r, ATb[i]]);
for (let i = 0; i < 3; i++) {
  let p = i; for (let k = i + 1; k < 3; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
  [M[i], M[p]] = [M[p], M[i]];
  for (let k = 0; k < 3; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j]; }
}
const LIT = M.map((r, i) => r[3] / r[i]);
const shadeMean = lumSum / lumN;
/** How much the painting's own light brightened (> 1) or darkened (< 1) the ground at (u, v): divided out, clamped. */
const lightAt = (u, v) => Math.min(1.45, Math.max(0.7, (LIT[0] + LIT[1] * u + LIT[2] * -v) / shadeMean));

// ---- 4. the whole sphere
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const s = (t) => t * t * (3 - 2 * t), ux = s(fx), uy = s(fy), uz = s(fz);
  let r = 0;
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    r += hash3(ix + dx, iy + dy, iz + dz) * (dx ? ux : 1 - ux) * (dy ? uy : 1 - uy) * (dz ? uz : 1 - uz);
  }
  return r;
}
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

// The trusted region's centre, and rigid copies of it spread over the sphere: copy 0 is the painting itself;
// the others are the same terrain turned (whole, undistorted) to evenly spread directions, each with its own
// roll, so the far side and the south are made of the planet's own landscapes, not mirrored or smeared.
// the spiral crater on the panel (disc coordinates u -0.577, v -0.262)
const CRATER = (() => { const u = -0.577, v = -0.262; return [u, -v, Math.sqrt(1 - u * u - v * v)]; })();
const inTrusted = (q) => Math.acos(Math.max(-1, Math.min(1, q[2]))) <= THETA_MAX && Math.asin(Math.max(-1, Math.min(1, q[1]))) >= latCut;
const margin = (q) => Math.min(THETA_MAX - Math.acos(Math.max(-1, Math.min(1, q[2]))), Math.asin(Math.max(-1, Math.min(1, q[1]))) - latCut);
let c0 = [0, 0, 0];
for (let k = 0; k < 4000; k++) {
  const z = 1 - (2 * (k + 0.5)) / 4000, r = Math.sqrt(1 - z * z), a = k * 2.399963229728653;
  const q = [r * Math.cos(a), r * Math.sin(a), z];
  if (inTrusted(q)) { c0[0] += q[0]; c0[1] += q[1]; c0[2] += q[2]; }
}
const n0 = Math.hypot(...c0); c0 = c0.map((x) => x / n0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Rotation matrix (row-major 3x3) about unit axis `u` by angle `t`. */
function rot(u, t) {
  const c = Math.cos(t), s = Math.sin(t), C1 = 1 - c, [x, y, z] = u;
  return [x * x * C1 + c, x * y * C1 - z * s, x * z * C1 + y * s, y * x * C1 + z * s, y * y * C1 + c, y * z * C1 - x * s, z * x * C1 - y * s, z * y * C1 + x * s, z * z * C1 + c];
}
const mul = (A, B) => { const R = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return R; };
const apply = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
const transpose = (M) => [M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]];
/** The rotation taking unit vector a onto unit vector b. */
function align(a, b) {
  const ax = cross(a, b), s = Math.hypot(...ax), c = dot(a, b);
  if (s < 1e-9) return c > 0 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : rot(Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], Math.PI);
  return rot(ax.map((x) => x / s), Math.atan2(s, c));
}
let seed = 9;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const N_COPIES = 34;
const FADE = 0.28; // rad over which the painting crossfades into the copies at its boundary
const copies = [{ inv: [1, 0, 0, 0, 1, 0, 0, 0, 1], pref: 3 }];
for (let k = 1; k < N_COPIES; k++) {
  // Fibonacci directions, rotated so that the first one is the painting's own centre (skipped: it is copy 0)
  const z = 1 - (2 * (k + 0.5)) / N_COPIES, r = Math.sqrt(1 - z * z), a = k * 2.399963229728653;
  const d0 = [r * Math.cos(a), r * Math.sin(a), z];
  const toC0 = align([0, 0, 1], c0);
  const d = apply(toC0, d0);
  if (dot(d, c0) > Math.cos(0.75)) continue; // too close to the painting itself: it covers that
  const Q = mul(rot(d, rnd() * Math.PI * 2), align(c0, d)); // c0 -> d, then a random roll about d
  copies.push({ inv: transpose(Q), pref: 1 });
}

const out = Buffer.alloc(W * H * 3);
const acc = new Float32Array(3), a = new Float32Array(3);
// a mild S-curve on the way out (the blends soften contrast a little)
const toSrgb = (v) => { let x = Math.min(1, Math.max(0, v)) ** (1 / 2.2); x = x + 0.18 * (x - 0.5) * (1 - Math.abs(2 * x - 1)); return Math.round(255 * Math.min(1, Math.max(0, x))); };
let trusted = 0, gaps = 0;
const read = (q, dst) => {
  const u = q[0], v = -q[1];
  sample(u, v, dst);
  const f = 1 / lightAt(u, v);
  for (let k = 0; k < 3; k++) dst[k] *= f;   // the painting's light taken out
  return dst;
};
for (let j = 0; j < H; j++) {
  const lat = Math.PI / 2 - ((j + 0.5) / H) * Math.PI;
  for (let i = 0; i < W; i++) {
    const lon = ((i + 0.5) / W) * 2 * Math.PI - Math.PI;
    const p = [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
    // the painting itself, crossfading over FADE into the copies (no hard edge at its boundary)
    const m0 = margin(p), w0 = m0 <= 0 ? 0 : smooth(0, FADE, m0) ** 1.5;
    if (w0 >= 1) { read(p, acc); trusted++; }
    else {
      acc.fill(0);
      let wsum = 0, best = -1e9, bestQ = null;
      copies.forEach((C, ci) => {
        if (ci === 0) return;
        const q = apply(C.inv, p);
        const m = margin(q);
        if (m > best) { best = m; bestQ = q; }
        if (m <= 0) return;
        // the spiral crater is the painting's landmark: it stays unique (the copies leave it out)
        if (dot(q, CRATER) > Math.cos(0.32)) return;
        // a copy counts more near its own centre; its seams wander (noise) instead of drawing arcs; one copy
        // dominates outside narrow seams (no averaged mush)
        const n = vnoise(p[0] * 3.1 + ci * 7.3, p[1] * 3.1 + ci * 1.9, p[2] * 3.1 + ci * 4.7);
        const w = (smooth(0, 0.14, m) ** 2 * (0.15 + Math.max(0, q[2])) * (0.4 + 1.2 * n)) ** 4;
        if (w <= 0) return;
        read(q, a);
        for (let k = 0; k < 3; k++) acc[k] += a[k] * w;
        wsum += w;
      });
      if (wsum > 0) for (let k = 0; k < 3; k++) acc[k] /= wsum;
      else if (bestQ) { gaps++; read(bestQ, acc); }
      if (w0 > 0) { read(p, a); for (let k = 0; k < 3; k++) acc[k] = acc[k] * (1 - w0) + a[k] * w0; }
    }
    const o = (j * W + i) * 3;
    out[o] = toSrgb(acc[0]); out[o + 1] = toSrgb(acc[1]); out[o + 2] = toSrgb(acc[2]);
  }
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const info2 = await sharp(out, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 86, mozjpeg: true }).toFile(OUT);
console.log(`${OUT}: ${W}x${H}, ${info2.size} bytes; the painting itself ${(100 * trusted / (W * H)).toFixed(1)}% of the texels, ${copies.length} copies, ${gaps} uncovered texels; painting light fit [${LIT.map((x) => x.toFixed(3)).join(', ')}]`);

// ---- previews: the sphere seen from the panel's direction, from behind, and from below (orthographic, flat)
if (PREVIEW) {
  fs.mkdirSync(PREVIEW, { recursive: true });
  const tex = out;
  const view = async (name, yaw, pitch) => {
    const S = 360, buf = Buffer.alloc(S * S * 3);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1, r2 = u * u + v * v;
      if (r2 >= 1) continue;
      let q = [u, -v, Math.sqrt(1 - r2)];
      // rotate the viewing direction: pitch about x, then yaw about y
      const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
      q = [q[0], q[1] * cp - q[2] * sp, q[1] * sp + q[2] * cp];
      q = [q[0] * cy + q[2] * sy, q[1], -q[0] * sy + q[2] * cy];
      const lon = Math.atan2(q[0], q[2]), lat = Math.asin(q[1]);
      const ti = Math.min(W - 1, Math.floor(((lon + Math.PI) / (2 * Math.PI)) * W)), tj = Math.min(H - 1, Math.floor(((Math.PI / 2 - lat) / Math.PI) * H));
      const o = (y * S + x) * 3, t = (tj * W + ti) * 3;
      buf[o] = tex[t]; buf[o + 1] = tex[t + 1]; buf[o + 2] = tex[t + 2];
    }
    await sharp(buf, { raw: { width: S, height: S, channels: 3 } }).png().toFile(path.join(PREVIEW, name));
  };
  await view('front.png', 0, 0);
  await view('back.png', Math.PI, 0);
  await view('south.png', 0, -1.1);
  await view('side.png', Math.PI / 2, 0.2);
  console.log(`previews in ${PREVIEW}`);
}
