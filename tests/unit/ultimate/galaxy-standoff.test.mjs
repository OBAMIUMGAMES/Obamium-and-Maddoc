// SUPER GALAXY MACHINEGUN IMPACT's opening and reach (design/super-galaxy-mgi.md): the stand-off that sets TOAKU and
// his target 4-6 x his height apart at the opening cut (clear of walls, scenery, ledges and other bodies, the run-up
// open), the target standing still until he arrives, the dash that covers it explosively and stops at his punching
// distance, the hold that keeps the target in reach through the 10 s barrage, and the flinch layer that jolts its
// torso, head and shoulders on every blow.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../../../src/js/config.js';
import { UltimateSystem, placeStandoff } from '../../../src/js/ultimate/ultimateSystem.js';
import { createVsUltimateHost } from '../../../src/js/ultimate/vsHost.js';
import { animateOnly, react, flinch } from '../../../src/js/ultimate/bodies.js';
import { dashCurve } from '../../../src/js/toaku.js';
import { duel, dt, fakeDreadnought } from '../vs/fixture.mjs';

const GAL = CONFIG.ultimates.galaxyMGI, M = GAL.animation.markers, G = CONFIG.toaku.galaxy;
const STAND = GAL.timeline.find((e) => e.type === 'standoff');
const HOLD = GAL.timeline.find((e) => e.type === 'hold');
const body = (x, z, h = 3.6, r = 1) => ({ pos: new THREE.Vector3(x, 0, z), height: h, radius: r });
const open = (o = {}) => ({ ground: () => 0, resolve: null, bounds: { x: 0, z: 0, radius: 53 }, others: [], ...o });
const dist = (P) => Math.hypot(P.target.x - P.attacker.x, P.target.z - P.attacker.z);

test('the stand-off on open ground: he stays put, the target goes back along their line to 5 x his height', () => {
  // Arrange
  const a = body(0, 0), t = body(0, 6, 5.2, 1.4);
  // Act
  const P = placeStandoff(a, t, open(), STAND);
  // Assert
  assert.deepEqual(P.attacker, { x: 0, z: 0 });
  assert.ok(Math.abs(dist(P) - 5 * 3.6) < 1e-6, `${dist(P).toFixed(2)} m apart`);
  assert.ok(Math.abs(P.target.x) < 1e-6 && P.target.z > 0, 'straight back along the line between them');
});

test('the stand-off keeps inside the arena: by the wall it turns to open space, or moves both into it', () => {
  // Arrange: he stands 6 m from a 30 m arena's wall, the target between him and the wall
  const a = body(0, 24), t = body(0, 28);
  // Act
  const P = placeStandoff(a, t, open({ bounds: { x: 0, z: 0, radius: 30 } }), STAND);
  // Assert
  const d = dist(P);
  assert.ok(d >= 4 * 3.6 - 1e-6 && d <= 6 * 3.6 + 1e-6, `${d.toFixed(2)} m apart (4-6 x his height)`);
  for (const [p, r] of [[P.attacker, 1], [P.target, 1]]) assert.ok(Math.hypot(p.x, p.z) <= 30 - r - 1.5 + 1e-6, 'both inside, room to spare');
});

test('the stand-off never puts the run-up through scenery, another body, or onto another level', () => {
  // Arrange: a ruin (a collider the map pushes bodies out of) right on their line, a frozen bystander beside it,
  // and a raised terrace beyond 25 m on the other side
  const ruin = { x: 0, z: 9, r: 2 };
  const resolve = (px, pz, nx, nz, r) => {
    const dx = nx - ruin.x, dz = nz - ruin.z, d = Math.hypot(dx, dz), min = ruin.r + r;
    return d < min && d > 1e-6 ? [ruin.x + (dx / d) * min, ruin.z + (dz / d) * min] : [nx, nz];
  };
  const env = open({ resolve, ground: (x, z) => (z < -25 ? 3 : 0), others: [{ x: 4, z: 9, r: 1 }] });
  const a = body(0, 0), t = body(0, 5);
  // Act
  const P = placeStandoff(a, t, env, STAND);
  // Assert: the straight run from him to it misses the ruin and the bystander, all on one level
  for (let k = 0; k <= 1.0001; k += 0.02) {
    const x = P.attacker.x + (P.target.x - P.attacker.x) * k, z = P.attacker.z + (P.target.z - P.attacker.z) * k;
    assert.ok(Math.hypot(x - ruin.x, z - ruin.z) >= ruin.r + 1 - 1e-6, 'clear of the ruin');
    assert.ok(Math.hypot(x - 4, z - 9) >= 2, 'clear of the bystander');
    assert.equal(env.ground(x, z), 0, 'on his own level');
  }
  const d = dist(P);
  assert.ok(d >= 4 * 3.6 - 1e-6 && d <= 6 * 3.6 + 1e-6);
});

test('somewhere cramped the stand-off takes the longest run that fits - and gives up rather than force one', () => {
  // Arrange: an 18 m-wide space (no room for 4 x his height), then a 10 m one (no room for anything)
  const cramped = placeStandoff(body(0, 0), body(0, 3), open({ bounds: { x: 0, z: 0, radius: 9 } }), STAND);
  const none = placeStandoff(body(0, 0), body(0, 3), open({ bounds: { x: 0, z: 0, radius: 5 } }), STAND);
  // Assert
  const d = dist(cramped);
  assert.ok(d >= 2.5 * 3.6 - 1e-6 && d < 4 * 3.6, `a shorter run-up where the full one cannot fit (${d.toFixed(2)} m)`);
  assert.equal(none, null);
});

test('the dash launches explosively, rushes flat out and stops hard at the punch', () => {
  // Arrange / Act
  const at = (u) => dashCurve(u);
  // Assert
  assert.equal(at(0), 0); assert.equal(at(1), 1);
  assert.ok(at(0.25) > 0.18, `a fifth of the way within a quarter of its time (${at(0.25).toFixed(3)})`);
  const v = (u) => (at(u + 0.005) - at(u)) / 0.005;
  assert.ok(v(0.1) > 0.85 * v(0.5), 'near top speed within a tenth of its time');
  assert.ok(v(0.99) < 0.4 * v(0.5), 'braking hard into the punch');
  for (let u = 0; u < 1; u += 0.01) assert.ok(at(u + 0.01) >= at(u), 'never back');
});

/** A VS duel run through the real framework and host, TOAKU (player) against `foe` `gap` m away. */
function vsRun(foe = 'dreadnought', gap = 7) {
  const sys = new UltimateSystem(CONFIG.ultimates);
  for (const ev of GAL.timeline) if (ev.type === 'fx') sys.registerEffect(ev.fx, () => null);
  sys.registerScene('planet', () => ({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), update() {}, cue() { return null; }, dispose() {}, reset() {} }));
  const D = duel(['toaku', foe], { type: 'pvc', ultimates: sys });
  D.place(0, 0, -gap / 2, 0).place(1, 0, gap / 2, Math.PI);
  sys.setHost(createVsUltimateHost(() => D, () => D.flow.fighting, {
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 1400), map: () => D.map, updateEnvironment() {},
    suspend() {}, endMatch() {}, present() {}, restore() {}, afterRestore() {}, overlay() {}, env() {}, sound() {},
    aura() { return { set() {}, dispose() {} }; }, arena: () => ({ x: 0, y: 0, z: 0, radius: 53, top: 8 }),
  }));
  D.fighters[0].ultCharge = G.max;
  return { D, sys, P: D.fighters[0], T: D.fighters[1] };
}

test('VS: the opening cut sets them 4-6 x his height apart, facing; the target stands still until he arrives', () => {
  // Arrange
  const X = vsRun('dreadnought', 7);
  // Act
  X.D.step(1, [{ ultimate: true }]);
  assert.ok(X.sys.active, 'it connected');
  X.sys.step(dt);
  const d0 = X.P.pos.distanceTo(X.T.pos), t0 = X.T.pos.clone();
  // Assert
  assert.ok(d0 >= 4 * X.P.height && d0 <= 6 * X.P.height, `${d0.toFixed(2)} m apart`);
  const face = (f, o) => Math.abs(Math.atan2(Math.sin(f.facing - Math.atan2(o.pos.x - f.pos.x, o.pos.z - f.pos.z)), Math.cos(f.facing - Math.atan2(o.pos.x - f.pos.x, o.pos.z - f.pos.z))));
  assert.ok(face(X.P, X.T) < 0.02 && face(X.T, X.P) < 0.02, 'facing each other');
  while (X.P.galT < M.contact - 0.05) { X.sys.step(dt); assert.ok(X.T.pos.distanceTo(t0) < 1e-6, 'the target held where it stands'); }
});

test('VS: the dash covers the stand-off at full tilt and stops at his punching distance from the target, never closer', () => {
  // Arrange
  const X = vsRun('dreadnought', 7);
  X.D.step(1, [{ ultimate: true }]);
  const stop = X.P.radius + X.T.radius + HOLD.gap;
  let top = 0, closest = Infinity, last = X.P.pos.clone();
  // Act
  while (X.P.galT < M.dash) X.sys.step(dt);
  const d0 = X.P.pos.distanceTo(X.T.pos);
  while (X.P.galT < M.contact) {
    X.sys.step(dt);
    top = Math.max(top, X.P.pos.distanceTo(last) / dt); last.copy(X.P.pos);
    closest = Math.min(closest, Math.hypot(X.T.pos.x - X.P.pos.x, X.T.pos.z - X.P.pos.z));
  }
  const d1 = Math.hypot(X.T.pos.x - X.P.pos.x, X.T.pos.z - X.P.pos.z);
  // Assert
  assert.ok(d0 - d1 >= 3.5 * X.P.height, `ran ${(d0 - d1).toFixed(1)} m across the arena`);
  assert.ok(top >= 20, `top speed ${top.toFixed(1)} m/s`);
  assert.ok(Math.abs(d1 - stop) < 0.25, `stopped ${d1.toFixed(2)} m from it (punching distance ${stop.toFixed(2)} m)`);
  assert.ok(closest >= stop - 0.25, 'never ran into it');
});

test('VS: through the whole barrage the target stays in his reach - knocked back a little by the blows, never out of range', () => {
  // Arrange
  const X = vsRun('dreadnought', 7);
  X.D.step(1, [{ ultimate: true }]);
  const stop = X.P.radius + X.T.radius + HOLD.gap;
  let near = Infinity, far = 0;
  // Act
  while (X.P.galT < M.barrage + 0.6) X.sys.step(dt);
  while (X.P.galT < M.compress) {
    X.sys.step(dt);
    const d = Math.hypot(X.T.pos.x - X.P.pos.x, X.T.pos.z - X.P.pos.z);
    near = Math.min(near, d); far = Math.max(far, d);
  }
  // Assert
  assert.ok(near >= stop - 0.05, `never pushed into him (${near.toFixed(2)} m)`);
  assert.ok(far <= stop + 0.45, `never out of reach (${far.toFixed(2)} m against ${stop.toFixed(2)} m)`);
  assert.ok(X.T.alive && X.T.hp >= 1, 'still standing, held');
});

test('every blow jolts the target\'s torso, head and shoulders by where it lands - then it settles, and nothing is left behind', () => {
  // Arrange: a fighter with a Mixamo rig, posed by its own animation (here: none - its rest pose)
  const f = fakeDreadnought();
  const a = { pos: new THREE.Vector3(0, 0, -3), facing: 0 };
  f.pos.set(0, 0, 0); f.facing = Math.PI; f.sync();
  const head = f.inst.bones.Head, rest = head.quaternion.clone();
  const world = () => { f.root.updateMatrixWorld(true); return head.getWorldPosition(new THREE.Vector3()); };
  const w0 = world();
  // Act: a high blow from his left
  react(f, 'hurt', { attacker: a, i: 3, side: 1, height: 1 });
  let moved = 0;
  for (let i = 0; i < 6; i++) { animateOnly(f, dt); moved = Math.max(moved, world().distanceTo(w0)); }
  const away = world().z - w0.z;
  for (let i = 0; i < 120; i++) animateOnly(f, dt);
  const settled = world().distanceTo(w0);
  // Assert
  assert.ok(moved > 0.05, `the head snaps (${moved.toFixed(3)} m)`);
  assert.ok(away > 0, 'away from the blow');
  assert.ok(settled < 0.01, `and settles back (${settled.toFixed(4)} m)`);
  // a low blow folds it instead: the head goes forward, toward the attacker
  const g = fakeDreadnought(); g.pos.set(0, 0, 0); g.facing = Math.PI; g.sync();
  const gh = g.inst.bones.Head; g.root.updateMatrixWorld(true); const g0 = gh.getWorldPosition(new THREE.Vector3());
  flinch(g, { attacker: a, i: 5, side: 0, height: -1 });
  for (let i = 0; i < 6; i++) animateOnly(g, dt);
  g.root.updateMatrixWorld(true);
  assert.ok(gh.getWorldPosition(new THREE.Vector3()).z < g0.z, 'a low blow folds the chest over it');
  // cleared, every bone is exactly as its animation left it
  f.flinch.clear();
  assert.ok(head.quaternion.angleTo(rest) < 1e-6, 'nothing left on the bones');
});

test('VS: the camera keeps both in view through the dash and the barrage - neither hidden behind the other, big or his size', () => {
  for (const foe of ['dreadnought', 'toaku']) {
    // Arrange
    const X = vsRun(foe, 7);
    X.D.step(1, [{ ultimate: true }]);
    const seg = new THREE.Vector3(), q = new THREE.Vector3(), o = new THREE.Vector3();
    // the share of points on a body's axis (0.3-0.9 of its height) the other body stands in front of
    const hiddenShare = (cam, f, other) => {
      let n = 0;
      for (const k of [0.3, 0.45, 0.6, 0.75, 0.9]) {
        q.set(f.pos.x, f.pos.y + f.height * k, f.pos.z);
        seg.subVectors(q, cam);
        let hit = false;
        for (let s = 0; s <= 8 && !hit; s++) {
          o.set(other.pos.x, other.pos.y + (other.height * s) / 8, other.pos.z);
          const t = Math.max(0, Math.min(1, o.clone().sub(cam).dot(seg) / seg.lengthSq()));
          if (t < 0.97 && cam.clone().addScaledVector(seg, t).distanceTo(o) < other.radius * 0.85) hit = true;
        }
        n += hit ? 1 : 0;
      }
      return n / 5;
    };
    let frames = 0, hidden = 0;
    // Act
    while (X.P.galT < M.compress) {
      X.sys.step(dt);
      if (X.P.galT < M.dash) continue;
      const cam = X.sys.cine.director.camera.position;
      frames++;
      if (hiddenShare(cam, X.P, X.T) >= 0.6 || hiddenShare(cam, X.T, X.P) >= 0.6) hidden++;
    }
    // Assert
    assert.ok(hidden <= frames * 0.01, `against ${foe}: one mostly hidden behind the other on ${hidden} of ${frames} frames`);
  }
});
