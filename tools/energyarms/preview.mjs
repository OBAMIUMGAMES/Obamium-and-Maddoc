/**
 * QA renders of the energy arms (tools/energyarms/bake.mjs) in Node, without the game: which of TOAKU's triangles
 * the bake took (on his body, by group), the baked arms on their own, and the four energy arms on his back in the
 * cinematic's poses - skinned on the CPU with the same matrices the game's shader uses (src/js/energyArms.js
 * armSkin), so the shape that reaches the game is the one inspected here. Opaque and flat-shaded: the silhouette and
 * anatomy, not the energy look (the game's own captures show that).
 *
 *   node tools/energyarms/preview.mjs out.jpg
 */
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { CONFIG } from '../../src/js/config.js';
import { parseArmMesh, armSkin, solveLimb, ARM_SIDE, ARM_UPPER } from '../../src/js/energyArms.js';
import { loadRig } from '../greatsword/rig.mjs';
import { render, contactSheet } from '../greatsword/raster.mjs';
import { bodyIndices } from '../greatsword/preview.mjs';
import { referencePose, SRC, OUT } from './bake.mjs';

const C = CONFIG.toaku.galaxy.arms;
const GROUP_COL = [[1.0, 0.85, 0.2], [0.95, 0.35, 0.3], [0.35, 0.9, 0.35], [0.3, 0.55, 1.0]];

/** The vertices of one side skinned by four matrices (the shader's blend). */
export function skinSide(side, K) {
  const P = side.position, G = side.groups, n = P.length / 3, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    let ox = 0, oy = 0, oz = 0;
    for (let g = 0; g < 4; g++) {
      const w = G[i * 4 + g];
      if (w <= 0) continue;
      const m = K[g].elements;
      ox += w * (m[0] * x + m[4] * y + m[8] * z + m[12]);
      oy += w * (m[1] * x + m[5] * y + m[9] * z + m[13]);
      oz += w * (m[2] * x + m[6] * y + m[10] * z + m[14]);
    }
    out[i * 3] = ox; out[i * 3 + 1] = oy; out[i * 3 + 2] = oz;
  }
  return out;
}

/** Colours per vertex: by dominant group, dimmed toward the root's fade. */
function sideColours(side, tint) {
  const n = side.position.length / 3, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let g = 0; for (let k = 1; k < 4; k++) if (side.groups[i * 4 + k] > side.groups[i * 4 + g]) g = k;
    const c = tint || GROUP_COL[g], f = 0.35 + 0.65 * side.fx[i * 2 + 1];
    col.set([c[0] * f, c[1] * f, c[2] * f], i * 3);
  }
  return col;
}

/**
 * The four energy arms on his model in rig space (his height = 1.7: lengths in his heights x 1.7) for a pose of
 * CONFIG.toaku.galaxy.arms.poses, as EnergyArms.perform places them (no punch; fully grown).
 */
export function posedArms(mesh, poseName, h = 1.7) {
  const meshes = [], q = new THREE.Quaternion(), pole = new THREE.Vector3(), a = new THREE.Vector3();
  for (let i = 0; i < 4; i++) {
    const S = new THREE.Vector3().fromArray(C.anchors[i]), v = C.poses[poseName][ARM_UPPER[i] ? 'upper' : 'lower'], s = ARM_SIDE[i];
    const want = new THREE.Vector3(S.x + v[0] * s * h, S.y + v[1] * h, S.z + v[2] * h);
    const P = ARM_UPPER[i] ? C.pole.upper : C.pole.lower;
    pole.set(P[0] * s, P[1], P[2]);
    const E = new THREE.Vector3(), T = new THREE.Vector3();
    solveLimb(S, want, C.upper * h, C.fore * h, pole, E, T, C.stretch);
    a.subVectors(T, S).normalize();
    const bend = pole.clone().addScaledVector(a, -pole.dot(a)).normalize();
    const side = s > 0 ? mesh.L : mesh.R;
    const K = [0, 1, 2, 3].map(() => new THREE.Matrix4());
    armSkin(side, S, E, T, bend, q, (h / side.sourceHeight) * C.mesh.scale, C.mesh.reach * h, C.mesh.padFollow, K);
    meshes.push({ positions: skinSide(side, K), indices: side.index, color: sideColours(side, [0.3, 1.0, 0.35]), perVertex: true, marks: [S, E, T] });
  }
  return meshes;
}

const cam = (c, yawDeg, pitchDeg, d) => {
  const yaw = (yawDeg * Math.PI) / 180, pitch = (pitchDeg * Math.PI) / 180;
  return { eye: [c[0] + Math.sin(yaw) * Math.cos(pitch) * d, c[1] + Math.sin(pitch) * d, c[2] + Math.cos(yaw) * Math.cos(pitch) * d], target: c, fov: 32 };
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] || 'energy-arms-preview.jpg';
  const mesh = parseArmMesh(readFileSync(OUT));
  const rig = await loadRig(SRC);
  referencePose(rig);
  const body = rig.skinned(), idx = bodyIndices(rig), gray = new Float32Array(rig.mesh.count * 3).fill(0.55);
  const cells = [], size = 330;
  const bodyMesh = { positions: body, indices: idx, color: gray, perVertex: true };
  // 1. the bake on his body: each side's triangles over his (grey) model
  const baked = ['L', 'R'].map((k) => ({ positions: mesh[k].position, indices: mesh[k].index, color: sideColours(mesh[k]), perVertex: true }));
  for (const [label, yaw, pitch] of [['bake: front', 0, 5], ['bake: back', 180, 5], ['bake: his left', 90, 5], ['bake: above', 0, 70]]) {
    // the arms drawn a hair in front of the body (offset toward the eye) so the selection shows over his surface
    const c = cam([0, 1.2, 0], yaw, pitch, 2.4), e = new THREE.Vector3().fromArray(c.eye);
    const lift = baked.map((m) => { const p = m.positions.slice(); for (let i = 0; i < p.length; i += 3) { const d = e.clone().sub(new THREE.Vector3(p[i], p[i + 1], p[i + 2])).normalize().multiplyScalar(0.004); p[i] += d.x; p[i + 1] += d.y; p[i + 2] += d.z; } return { ...m, positions: p }; });
    cells.push({ label, img: render([bodyMesh, ...lift], c, { width: size, height: size, grid: false }) });
  }
  // 2. the left arm alone, from around it
  for (const [label, yaw, pitch] of [['L arm: outside', 90, 0], ['L arm: front', 0, 0], ['L arm: inside', -90, 0], ['L arm: back', 180, 0]]) {
    cells.push({ label, img: render([baked[0]], cam([0.3, 1.13, -0.01], yaw, pitch, 1.2), { width: size, height: size, grid: false }) });
  }
  // 3. the four energy arms on his back, in each pose of the cinematic
  for (const pose of ['menace', 'ready', 'chamber', 'compress', 'recoil']) {
    const arms = posedArms(mesh, pose);
    const marks = arms.flatMap((m) => m.marks.map((p, k) => ({ p: p.toArray(), c: [[1, 1, 0], [1, 0.3, 1], [1, 1, 1]][k], r: 3 })));
    for (const [view, yaw, pitch] of [['3/4 back', 150, 18], ['front', 20, 8]]) {
      cells.push({ label: `${pose}: ${view}`, img: render([bodyMesh, ...arms], cam([0, 1.3, 0.1], yaw, pitch, 3.6), { width: size, height: size, grid: false, marks }) });
    }
  }
  await contactSheet(cells, 4, out, { title: 'Energy arms from TOAKU\'s own arms - bake (yellow shoulder, red upper, green fore, blue hand; dim = root fade) and the poses (marks: shoulder yellow, elbow pink, fist point white)' });
  console.log('wrote', out);
}
