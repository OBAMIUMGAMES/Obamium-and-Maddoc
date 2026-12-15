// The ragdoll at 30, 40 and 60 FPS (src/js/ragdoll.js step(), src/js/timestep.js). The performance manager paces the
// game at 30, 40 or 60 FPS and the ragdoll gets that frame's time; it was tuned at a 60 Hz step (2 substeps a frame,
// damping, friction and the gathering pull per substep), so at a longer step it must run the same substeps a second:
// the body flies, falls, slides and comes to rest the same in real time at any of the three.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Ragdoll } from '../../../src/js/ragdoll.js';
import { CONFIG } from '../../../src/js/config.js';
import { resetFrameClock } from '../../../src/js/timestep.js';
import { flatArena, mixamoRig } from './fixture.mjs';

const RATES = [60, 40, 30];
const G = CONFIG.arena.gravity;
/** Sample times (s): whole frames at 30, 40 and 60 FPS. */
const TIMES = [0.1, 0.2, 0.3, 0.5, 1.0, 2.0];

/**
 * A rig of height H standing with its feet at y0, taken over by a ragdoll moving at v (m/s, the joints' motion over
 * the last frame), stepped at `fps` for T s. Returns the hips' offset from the start at TIMES and when it settled.
 */
function fall(fps, v, y0, T, H = 3.6, cfg = CONFIG.toaku.ragdoll) {
  resetFrameClock();
  const dt = 1 / fps;
  const root = new THREE.Group();
  root.position.y = y0;
  const { bones } = mixamoRig(root, H);
  root.updateMatrixWorld(true);
  const R = new Ragdoll(bones, H, cfg);
  R.begin(Ragdoll.capture(bones).map((p) => p.clone().addScaledVector(v, -dt)), dt);
  const map = flatArena();
  const h0 = R.joint('hips').clone();
  const at = [];
  let settled = null;
  for (let k = 1; k <= Math.round(T * fps); k++) {
    R.step(dt, map, G);
    const t = k / fps;
    if (settled === null && R.settled) settled = t;
    if (TIMES.some((s) => Math.abs(s - t) < 1e-9)) at.push(R.joint('hips').clone().sub(h0));
  }
  return { at, settled };
}

test('a ragdoll flying free keeps its speed per second and falls as far at 30, 40 and 60 FPS', () => {
  // Arrange: thrown sideways at 4 m/s, 40 m up (no ground within reach)
  // Act
  const runs = RATES.map((fps) => fall(fps, new THREE.Vector3(4, 0, 0), 40, 0.5));
  // Assert: the hips at 0.1, 0.2, 0.3 and 0.5 s within a millimetre of the 60 FPS flight
  const [ref] = runs;
  runs.forEach((r, i) => r.at.forEach((p, j) => assert.ok(p.distanceTo(ref.at[j]) < 1e-3,
    `${RATES[i]} FPS at ${TIMES[j]} s: hips moved (${p.x.toFixed(3)}, ${p.y.toFixed(3)}) m vs (${ref.at[j].x.toFixed(3)}, ${ref.at[j].y.toFixed(3)}) at 60`)));
  assert.equal(ref.at.length, 4);
});

test('a ragdoll knocked down slides and comes to rest at the same spot, as soon, at 30, 40 and 60 FPS', () => {
  // Arrange: knocked down sliding at 6 m/s and falling at 2 m/s onto flat sand
  // Act
  const runs = RATES.map((fps) => fall(fps, new THREE.Vector3(6, -2, 0), 0, 2.5));
  // Assert: the hips within a centimetre of the 60 FPS body at each sample, settled within a 30 FPS frame of it
  const [ref] = runs;
  assert.ok(ref.settled !== null, 'settles at 60 FPS');
  runs.forEach((r, i) => {
    r.at.forEach((p, j) => assert.ok(p.distanceTo(ref.at[j]) < 0.01,
      `${RATES[i]} FPS at ${TIMES[j]} s: hips at (${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)}) vs (${ref.at[j].x.toFixed(3)}, ${ref.at[j].y.toFixed(3)}, ${ref.at[j].z.toFixed(3)}) at 60`));
    assert.ok(r.settled !== null && Math.abs(r.settled - ref.settled) <= 1 / 30 + 1e-9,
      `${RATES[i]} FPS settled at ${r.settled} s vs ${ref.settled.toFixed(3)} s at 60`);
  });
});
