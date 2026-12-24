// lods_land.mjs first|cells
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const { MeshoptSimplifier: S } = await import('../../../node_modules/meshoptimizer/index.js'); await S.ready;
const first = process.argv[2] === 'first', tot = [0, 0, 0];
for (const q of readdirSync('x').filter(f => /^@.*\.bin$/.test(f) && first !== f.startsWith('@@'))) {
  const f = 'x/' + q, b = readFileSync(f), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), [n, m] = new Uint32Array(ab, 0, 2), V = new Float32Array(ab, 8, n * 11), T = new Uint32Array(ab, 8 + n * 44, m * 3);
  const P = new Float32Array(n * 3), A = new Float32Array(n * 8); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) P[i * 3 + c] = V[i * 11 + c]; for (let c = 0; c < 8; c++) A[i * 8 + c] = V[i * 11 + 3 + c]; }
  const E = first ? [+(process.argv[3] || .06)] : [0, .20, .75], W = [.12, .12, .12, .5, .5, .5, .10, .05]; let prev = T;
  E.forEach((e, l) => { let out = prev; if (e) [out] = S.simplifyWithAttributes(prev, P, 3, A, 8, l === 2 ? W.map(w => w * 1.4) : W, null, 0, e, first ? ['LockBorder', 'ErrorAbsolute'] : ['LockBorder', 'ErrorAbsolute']); writeFileSync(f.replace(/\.bin$/, '.' + l), new Uint8Array(new Uint32Array(out).buffer)); tot[l] += out.length / 3; prev = out; });
}
console.log(process.argv[2], tot);
