// lods.mjs <file.bin ...>: three levels of each piece (x/<piece>.<group>.bin -> .0 .1 .2), the borders of land held
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { MeshoptSimplifier: S } = await import('../../../node_modules/meshoptimizer/index.js');
await S.ready; const log = {};
for (const f of process.argv.slice(2)) {
  const b = readFileSync(f), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), [n, m] = new Uint32Array(ab, 0, 2), V = new Float32Array(ab, 8, n * 11), T = new Uint32Array(ab, 8 + n * 44, m * 3), land = f.includes('/@');
  const P = new Float32Array(n * 3), A = new Float32Array(n * 8); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) P[i * 3 + c] = V[i * 11 + c]; for (let c = 0; c < 8; c++) A[i * 8 + c] = V[i * 11 + 3 + c]; }
  const grp = f.split('.').slice(-2)[0], uvw = ['slab', 'clay', 'metal', 'wood', 'weave'].includes(grp) ? .02 : grp === 'land' ? .06 : .0, W = land ? [.16, .16, .16, .42, .42, .42, .10, .10] : [.02, .02, .02, .02, .02, .02, uvw, uvw];
  let prev = T; const E = land ? [.055, .17, .60] : /mstone/.test(f) ? [.004, .018, .12] : /\/sign_.*slab/.test(f) ? [.0012, .012, .12] : [.018, .055, .20];
  for (let l = 0; l < 3; l++) {
    let out = prev;
    if (prev.length > 60) [out] = S.simplifyWithAttributes(prev, P, 3, A, 8, l ? W.map(w => w * (l === 1 ? 1 : .8)) : W, null, 0, E[l], land ? ['LockBorder', 'ErrorAbsolute'] : l === 2 ? ['ErrorAbsolute', 'Permissive', 'Prune'] : ['ErrorAbsolute', 'Permissive']);
    writeFileSync(f.replace(/\.bin$/, '.' + l), new Uint8Array(new Uint32Array(out).buffer)); (log[grp] ||= [0, 0, 0, 0])[0] += l ? 0 : m; log[grp][l + 1] += out.length / 3; prev = l === 2 ? prev : out;
  }
}
console.log(JSON.stringify(log));
