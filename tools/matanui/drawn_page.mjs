// The triangles of a village's 3D page (a folder with model.json and model.bin, tools/landmarks/ta/ta_page.py), as drawn.mjs gives a site's.
import { readFileSync } from 'node:fs';

export function gatherPage(dir, skip, { at, radius } = {}) {
  const { p: kit, put } = JSON.parse(readFileSync(`${dir}/model.json`, 'utf8')), b = readFileSync(`${dir}/model.bin`), raw = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const names = [], own = [], chunks = [];
  const c0 = at ? at.split(',').map(Number) : [0, -5], R = Number(radius || 105);
  for (const [name, x, y, z, a, s = 1] of put) {
    if (name === 'land') continue;
    const q = kit[name], c = Math.cos(a), n = Math.sin(a);
    for (const m of q.ms) {
      if (skip.test(`${name} ${m.m}`)) continue;
      const P = new Int16Array(raw, m.o[0], m.v * 3), I = m.w ? new Uint32Array(raw, m.o[3], m.i) : new Uint16Array(raw, m.o[3], m.i), W = new Float32Array(m.v * 3);
      for (let i = 0; i < m.v; i++) {
        const u = (P[i * 3] * q.s + q.c[0]) * s, v = (P[i * 3 + 1] * q.s + q.c[1]) * s, w = (P[i * 3 + 2] * q.s + q.c[2]) * s;
        W[i * 3] = x + c * u - n * v; W[i * 3 + 1] = z + w; W[i * 3 + 2] = -(y + n * u + c * v);
      }
      const out = new Float32Array(m.i * 3), k = names.length;
      let o = 0;
      for (let t = 0; t < m.i; t += 3) {
        const e = [I[t], I[t + 1], I[t + 2]];
        if (e.every((i) => Math.hypot(W[i * 3] - c0[0], W[i * 3 + 2] + c0[1]) > R)) continue;
        for (const i of e) for (let d = 0; d < 3; d++) out[o++] = W[i * 3 + d];
        own.push(k);
      }
      names.push({ name: `${name} ${m.m}`, p: { x, y: z, z: -y, yaw: a, s } });
      chunks.push(out.subarray(0, o));
    }
  }
  const tris = new Float32Array(chunks.reduce((n, q) => n + q.length, 0));
  let o = 0;
  for (const q of chunks) { tris.set(q, o); o += q.length; }
  return { tris, own, names, centre: [c0[0], -c0[1]], radius: R };
}
