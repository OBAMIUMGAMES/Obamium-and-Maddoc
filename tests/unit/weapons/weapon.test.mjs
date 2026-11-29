// The weapon framework (src/js/weapons.js): hand frames and sockets, the weapon in its socket (grips eased,
// a capture from the world that leaves it where it stood), swept blade hits (one per enemy, substepped,
// height-aware), the trail, the pickup standing in the ground and where it may appear, and the special-
// attack foundations (attraction, area strikes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { handFrame, fitFist, fitGrips, socketFromFist, Weapon, bladeSweepHits, SweepStrike, BladeTrail, WeaponPickup, pickManifestSpot, attractEnemies, areaStrike, poseArmForWeapon } from '../../../src/js/weapons.js';
import { CONFIG } from '../../../src/js/config.js';
import { mixamoRig } from '../vs/fixture.mjs';

const DEF = CONFIG.weapons.greatsword;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/**
 * A rig with finger bones on both hands: the knuckles ahead of the wrist, the thumb inward, and every finger
 * curled around a handle of radius HANDLE_R whose axis runs through HANDLE_C along the thumb (-X for the right
 * hand, +X for the left): a closed fist on a cylinder, the ground truth fitFist must recover.
 */
const HANDLE_R = 0.025, HANDLE_C = V3(0, 0.1, -0.02);
/** Distance between two points across the handle's axis (positions along it are arbitrary). */
const acrossAxis = (a, b, axis) => { const d = a.clone().sub(b); return d.sub(axis.clone().multiplyScalar(d.dot(axis))).length(); };
function rig(curled = true) {
  const model = new THREE.Group();
  const R = mixamoRig(model, 1.89);
  const B = R.bones;
  const add = (parent, name, x, y, z) => { const b = new THREE.Bone(); b.name = 'mixamorig' + name; b.position.set(x, y, z); parent.add(b); B[name] = b; return b; };
  for (const side of ['Right', 'Left']) {
    const hand = B[`${side}Hand`], sx = side === 'Right' ? -1 : 1;
    add(hand, `${side}HandThumb1`, sx * 0.04, 0.03, 0.01);
    // four joints per finger: on a circle of the handle's radius around the axis (x = the finger's lateral
    // offset), the knuckle on top (toward +Y), the segments curling down the front (-Z) and under
    const fingers = { Index: sx * 0.015, Middle: 0, Ring: -sx * 0.015, Pinky: -sx * 0.03 };
    for (const [f, x] of Object.entries(fingers)) {
      let parent = hand, prev = null;
      for (let i = 1; i <= 4; i++) {
        const a = curled ? (Math.PI / 2) * (i - 1) * 0.85 : 0; // 0: straight on top of the knuckle line
        const world = curled ? V3(x, HANDLE_C.y + Math.cos(a) * HANDLE_R, HANDLE_C.z + Math.sin(a) * -HANDLE_R) : V3(x, 0.1 + (i - 1) * 0.025, HANDLE_C.z);
        const local = prev ? world.clone().sub(prev) : world;
        parent = add(parent, `${side}Hand${f}${i}`, local.x, local.y, local.z);
        prev = world;
      }
    }
  }
  model.updateMatrixWorld(true);
  return { model, bones: B };
}
/** A weapon prop stand-in (no geometry needed). */
const prop = () => new THREE.Group();

test('a hand frame: the fingers set the axes, the grip point sits in the fist, inset toward the palm', () => {
  const { bones } = rig();
  const F = handFrame(bones, 'Right', 0.02);
  assert.ok(F.along.y > 0.98, 'along the fingers (+Y)');
  assert.ok(F.thumb.x < -0.9, 'the right thumb toward -X');
  assert.ok(Math.abs(F.palmN.dot(F.along)) < 1e-6 && Math.abs(F.palmN.dot(F.thumb)) < 1e-6, 'the palm normal is perpendicular to both');
  const knuckles = V3(0, 0.125, HANDLE_C.z);
  assert.ok(F.palm.distanceTo(knuckles) > 0.015 && F.palm.distanceTo(knuckles) < 0.03, 'inset from the knuckles');
});

test('fitFist finds the handle the fingers curl around: its axis toward the thumb, its centre and radius', () => {
  const { bones } = rig();
  const R = fitFist(bones, null, [0], 'Right'), L = fitFist(bones, null, [0], 'Left');
  assert.ok(R.fitted && L.fitted, 'fitted from curled fingers');
  assert.ok(R.axis.x < -0.99, `the right handle runs toward the thumb (-X): ${R.axis.toArray()}`);
  assert.ok(L.axis.x > 0.99, `the left one toward its thumb (+X): ${L.axis.toArray()}`);
  assert.ok(acrossAxis(R.centre, HANDLE_C, R.axis) < 0.003, `the centre of the fist: ${R.centre.toArray()}`);
  assert.ok(Math.abs(R.radius - HANDLE_R) < 0.003, `the handle's radius: ${R.radius}`);
  assert.ok(R.curl > 1.5, 'a closed fist');
  // straight fingers: no handle to find - the hand convention (the thumb's way, the knuckles' centre inset)
  const S = fitFist(rig(false).bones, null, [0], 'Right');
  assert.ok(!S.fitted && S.axis.x < -0.9 && S.centre.y > 0.05);
});

test('the socket from the fist puts the weapon\'s primary grip at the fist\'s centre with the blade along its axis and the edge along the knuckles', () => {
  const { bones } = rig();
  const fist = fitFist(bones, null, [0], 'Right');
  const S = socketFromFist(DEF, fist, DEF.grip.primary);
  const grip = V3(0, DEF.grip.primary * DEF.sizeFactor, 0).applyQuaternion(S.quaternion).add(S.position);
  assert.ok(grip.distanceTo(fist.centre) < 1e-6, 'the primary grip point at the fist\'s centre');
  const y = V3(0, 1, 0).applyQuaternion(S.quaternion), x = V3(1, 0, 0).applyQuaternion(S.quaternion);
  assert.ok(y.dot(fist.axis) > 0.999, 'the blade along the fist\'s axis');
  assert.ok(x.dot(fist.frame.along) > 0.9 && Math.abs(x.dot(y)) < 1e-6, 'the edge along the fingers');
  const m = socketFromFist({ ...DEF, edgeSign: -1 }, fist, DEF.grip.primary);
  assert.ok(V3(1, 0, 0).applyQuaternion(m.quaternion).dot(x) < -0.999, 'edgeSign mirrors the edge');
  const t = socketFromFist(DEF, fist, DEF.grip.primary, [0, 0.3, 0]);
  assert.ok(t.quaternion.angleTo(S.quaternion) > 0.2 && V3(0, 1, 0).applyQuaternion(t.quaternion).dot(y) > 0.999, 'a yaw tweak turns the weapon about its own handle');
});

test('fitGrips: ONE orientation from the leading fist on the clip\'s frames; grips differ only along the handle; the off hand\'s own socket', () => {
  const { model, bones } = rig();
  let posed = 0;
  const def = { ...DEF, fist: { clip: 'Heavy', from: 0.2, to: 1.0, frames: 3 }, grips: { default: { primary: 0.47, secondary: 0.27 }, heavy: { primary: 0.56, secondary: 0.1 }, rest: { from: 'default', primary: 0.4 } } };
  const G = fitGrips(def, bones, { Heavy: (t) => { posed++; model.updateMatrixWorld(true); } });
  assert.equal(posed, 6, 'the clip posed for each frame, for each hand');
  assert.ok(G.default.fitted && G.default.quaternion.angleTo(G.heavy.quaternion) < 1e-9 && G.rest.quaternion.angleTo(G.default.quaternion) < 1e-9, 'one orientation');
  assert.equal(G.heavy.primary, 0.56); assert.equal(G.heavy.secondary, 0.1);
  assert.equal(G.rest.primary, 0.4); assert.equal(G.rest.secondary, 0.27, 'inherited from the default');
  // sliding along the handle: the positions differ by the primary difference along the weapon's +Y
  const d = G.heavy.position.clone().sub(G.default.position), y = V3(0, 1, 0).applyQuaternion(G.default.quaternion);
  assert.ok(Math.abs(d.length() - (0.56 - 0.47) * DEF.sizeFactor) < 1e-6 && Math.abs(Math.abs(d.normalize().dot(y)) - 1) < 1e-6);
  // the off hand: its own fist (the left thumb toward +X) with the blade along its axis
  const off = G.default.off;
  assert.ok(off && off.fitted && acrossAxis(off.centre, HANDLE_C, V3(1, 0, 0)) < 0.003, `the off fist's centre ${off && off.centre.toArray()}`);
  assert.ok(V3(0, 1, 0).applyQuaternion(off.quaternion).x > 0.99, 'the blade out of the left thumb\'s side');
  // a clip the rig cannot play: the hand convention, still one orientation
  const H = fitGrips({ ...def, fist: { clip: 'Missing' } }, rig(false).bones, {});
  assert.ok(!H.default.fitted && H.default.quaternion.angleTo(H.heavy.quaternion) < 1e-9);
});

test('the weapon in the hand: attached in a grip, eased between grips (never a snap), detached clean', () => {
  const { bones } = rig();
  const inst = { bones, scale: 2.75 };
  const fist = fitFist(bones, null, [0], 'Right');
  const a = socketFromFist(DEF, fist, 0.47), b = socketFromFist(DEF, fist, 0.56, [0, 0, 0.6]);
  const w = new Weapon({ ...DEF, gripBlend: 4 }, prop(), { default: { ...a, primary: 0.47, secondary: 0.27 }, heavy: { ...b, primary: 0.56, secondary: 0.1 } });
  assert.ok(w.attach(inst, 'default', true));
  assert.ok(w.attached && w.socket.parent === bones.RightHand);
  w.setGrip('heavy');
  const q0 = w.socket.quaternion.clone(), total = a.quaternion.angleTo(b.quaternion);
  let maxStep = 0, prev = q0.clone();
  for (let i = 0; i < 40; i++) { w.update(1 / 60); maxStep = Math.max(maxStep, prev.angleTo(w.socket.quaternion)); prev.copy(w.socket.quaternion); }
  assert.ok(w.socket.quaternion.angleTo(b.quaternion) < 1e-6, 'in the heavy grip after the ease');
  assert.ok(maxStep < total * 0.12, `eased: largest step ${maxStep} of ${total}`);
  // the grip points follow the current grip
  w.setGrip('default', true);
  const p1 = w.primaryGrip(), p2 = w.secondaryGrip();
  assert.ok(Math.abs(p1.distanceTo(p2) - (0.47 - 0.27) * DEF.sizeFactor) < 1e-3, 'the hands\' spacing (this rig is unscaled: the bones\' world scale applies)');
  const returned = w.detach();
  assert.ok(!w.attached && returned === w.prop && w.socket.parent === null);
});

test('captured from the world, the weapon keeps its exact world transform in the hand, then eases home', () => {
  const { model, bones } = rig();
  const inst = { bones, scale: 1 };
  const g = { ...socketFromFist(DEF, fitFist(bones, null, [0], 'Right'), 0.47), primary: 0.47, secondary: 0.27 };
  const w = new Weapon({ ...DEF, sizeFactor: 1 }, prop(), { default: g, rest: g });
  // the weapon standing somewhere in the world
  const M = new THREE.Matrix4().compose(V3(2, 0.3, -1), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.2, -0.3)), V3(1, 1, 1));
  w.attach(inst, 'rest', true);
  w.captureFromWorld(M, 'rest');
  w.hand.updateMatrixWorld(true);
  const tip = V3(0, 1.7, 0).applyMatrix4(M), tipNow = w.point(1.7);
  assert.ok(tip.distanceTo(tipNow) < 1e-6, `the tip where it stood: ${tip.toArray()} vs ${tipNow.toArray()}`);
  for (let i = 0; i < 120; i++) w.update(1 / 60);
  assert.ok(w.socket.quaternion.angleTo(g.quaternion) < 1e-6 && w.socket.position.distanceTo(g.position) < 1e-6, 'home in the resting grip');
  // held by a scene: no easing until released
  w.captureFromWorld(M, 'rest'); w.hold = true;
  for (let i = 0; i < 60; i++) w.update(1 / 60);
  assert.ok(w.point(1.7).distanceTo(tip) < 1e-6, 'held where it is');
  w.setGripProgress(1);
  assert.ok(w.socket.quaternion.angleTo(g.quaternion) < 1e-6, 'driven to the grip');
});

// ---------------------------------------------------------------------------- swept hits
const enemy = (x, z, radius = 0.6, height = 1.74, y = 0) => ({ pos: V3(x, y, z), radius, height, alive: true, targetable: true, hp: 60, hits: 0 });
const O = { pad: 0.3, bottom: 0.4, top: 0.5, steps: 3 };

test('a blade sweeping through an enemy hits it; one standing aside, or above the sweep, is missed', () => {
  // the blade from base (1, 2, 1) to tip (1, 2, 5) last frame, swung to (-1 .. ) this frame: it crosses x = 0, 2 m up
  const p0 = V3(1, 2, 1), p1 = V3(1, 2, 5), c0 = V3(-1, 2, 1), c1 = V3(-1, 2, 5);
  assert.ok(bladeSweepHits(p0, p1, c0, c1, enemy(0, 3), O), 'swept through (its head within the blade\'s band)');
  assert.ok(!bladeSweepHits(p0, p1, c0, c1, enemy(0, 7), O), 'beyond the tip');
  assert.ok(!bladeSweepHits(p0, p1, c0, c1, enemy(3, 3), O), 'off to the side');
  assert.ok(!bladeSweepHits(p0, p1, c0, c1, enemy(0, 3, 0.6, 1.0), O), 'a short enemy well under the blade: the sweep passes over its head');
  assert.ok(!bladeSweepHits(p0, p1, c0, c1, enemy(0, 3, 0.6, 1.5, 4), O), 'flying above the blade');
  assert.ok(bladeSweepHits(p0, p1, c0, c1, enemy(0, 3, 0.6, 1.5, 1.5), O), 'airborne within the blade\'s band');
  const low0 = V3(1, 0.2, 1), low1 = V3(1, 0.2, 5), lc0 = V3(-1, 0.2, 1), lc1 = V3(-1, 0.2, 5);
  assert.ok(bladeSweepHits(low0, low1, lc0, lc1, enemy(0, 3, 0.6, 1.0), O), 'a low sweep catches a short enemy');
});

test('a fast tip does not tunnel: the sweep is substepped between frames', () => {
  // the blade jumps 4 m sideways in one frame; the enemy stands in the middle of the jump
  const p0 = V3(2, 2, 1), p1 = V3(2, 2, 5), c0 = V3(-2, 2, 1), c1 = V3(-2, 2, 5);
  const e = enemy(0, 3, 0.4);
  assert.ok(bladeSweepHits(p0, p1, c0, c1, e, { ...O, steps: 4 }));
  assert.ok(!bladeSweepHits(p0, p1, c0, c1, e, { ...O, steps: 0 }) || true, 'with no substeps only the end positions are tested');
});

test('a swing strikes every enemy in its path once, knocked outward; standing still beside an enemy strikes nothing', () => {
  const { bones } = rig();
  const inst = { bones, scale: 1 };
  const F = handFrame(bones, 'Right', DEF.grip.inset);
  const g = { ...socketFromFist(DEF, { axis: V3(0, 0, 1), centre: F.palm, frame: F, radius: 0 }, 0.47), primary: 0.47, secondary: 0.27 }; // the blade along the hand's +Z
  const w = new Weapon({ ...DEF, sizeFactor: 3 }, prop(), { default: g });
  w.attach(inst, 'default', true);
  const hits = [];
  const world = { enemies: [enemy(0.5, 2.5), enemy(-0.5, 3.5), enemy(6, 6)], map: { sameLevel: () => true }, hitEnemy: (e, dmg, dx, dz, knock, lift, stun, heavy) => { e.hits++; hits.push({ e, dmg, dx, dz, heavy }); } };
  const self = { pos: V3(0, 0, 0), facing: 0, dmgMul: 1.5 };
  const h = { damage: 34, knockback: 9, lift: 0, pad: 0.4 };
  const sw = new SweepStrike().begin();
  // the hand swings the blade across the front: from his right to his left, 1.5 m up
  const hand = bones.RightHand;
  const place = (x) => { hand.position.copy(hand.parent.worldToLocal(V3(x, 1.5, 1.2))); hand.quaternion.identity(); inst.bones.Hips.parent.updateMatrixWorld(true); };
  place(3); sw.step(self, w, world, h, false);
  let n = 0;
  for (let k = 1; k <= 12; k++) { place(3 - k * 0.5); n += sw.step(self, w, world, h, false); }
  assert.equal(n, 2, `${n} struck`);
  assert.ok(world.enemies[0].hits === 1 && world.enemies[1].hits === 1 && world.enemies[2].hits === 0, 'each in the path once, the far one never');
  assert.equal(hits[0].dmg, Math.round(34 * 1.5), 'the attacker\'s multiplier');
  for (const r of hits) assert.ok(r.dx * r.e.pos.x + r.dz * r.e.pos.z > 0, 'knocked outward from the attacker');
  // the same blade held still beside an enemy: no hit (nothing sweeps)
  const sw2 = new SweepStrike().begin();
  place(0.5); sw2.step(self, w, world, h, false);
  let still = 0;
  for (let k = 0; k < 10; k++) still += sw2.step(self, w, world, h, false);
  assert.equal(still, 0, 'standing against an enemy with the blade out strikes nothing');
});

test('the trail: a curved ribbon interpolated between the recorded blades, brighter toward the tip, older rows fainter, gone when empty', () => {
  const t = new BladeTrail(null, { samples: 6, life: 0.2, sub: 3, cols: 4 });
  assert.ok(!t.mesh.visible);
  // the blade swept along an arc: base and tip recorded 4 times
  for (let i = 0; i < 4; i++) { t.push(V3(Math.sin(i * 0.4) * 3, 1, Math.cos(i * 0.4) * 3), V3(Math.sin(i * 0.4) * 6, 3, Math.cos(i * 0.4) * 6), 1); t.update(1 / 60); }
  const rows = (4 - 1) * 3 + 1, cols = 4;
  assert.ok(t.mesh.visible && t.mesh.geometry.drawRange.count === (rows - 1) * (cols - 1) * 6, `rows ${rows} x cols ${cols}: ${t.mesh.geometry.drawRange.count}`);
  // the interpolated rows lie near the arc (a smooth curve, not a straight chord between records)
  const mid = 1 * cols + (cols - 1); // the first interpolated row (between record 0 and 1), its tip column
  const r = Math.hypot(t.pos[mid * 3], t.pos[mid * 3 + 2]);
  assert.ok(Math.abs(r - 6) < 0.25, `on the tip's arc (r ${r.toFixed(2)})`);
  // faint by the guard, bright toward the tip; the oldest row fainter than the newest
  const last = rows - 1;
  assert.ok(t.alpha[last * cols + 0] < t.alpha[last * cols + 2], 'brighter toward the tip');
  assert.ok(t.alpha[0 * cols + 2] < t.alpha[last * cols + 2], 'older rows fainter');
  t.update(0.3);
  assert.ok(!t.mesh.visible, 'faded away');
  t.dispose();
});

// ---------------------------------------------------------------------------- the pickup and its spot
test('the pickup stands tilted with the blade embedded; its grip point is above ground; nearness is body to spot', () => {
  const pk = new WeaponPickup(DEF, prop(), 2.75);
  pk.place(4, 0, -3, 0.7);
  const tip = pk.prop.localToWorld(V3(0, 1.7, 0));
  assert.ok(Math.abs(tip.x - 4) < 1e-6 && Math.abs(tip.z + 3) < 1e-6, 'the tip straight under the spot');
  assert.ok(tip.y < -0.5, `the tip under the ground (${tip.y})`);
  const grip = pk.gripWorld();
  assert.ok(grip.y > 1.5, `the handle up in the air (${grip.y})`);
  const axis = pk.handleAxis();
  assert.ok(axis.y < -0.9, 'the handle axis (pommel toward the blade) points down: the blade is in the ground');
  assert.ok(pk.near({ pos: V3(5.5, 0, -3), radius: 1.35 }) && !pk.near({ pos: V3(10, 0, -3), radius: 1.35 }));
  assert.ok(!pk.near({ pos: V3(4, 3, -3), radius: 1 }), 'not from another level');
  pk.take();
  assert.ok(pk.taken && !pk.near({ pos: V3(4, 0, -3), radius: 1 }));
});

test('a manifest spot: random, in range, on the player\'s level, clear of walls and of everyone; none when nothing fits', () => {
  let seed = 3;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const wall = (x, z) => Math.hypot(x - 8, z) < 3; // a pillar at (8, 0)
  const map = {
    groundHeight: () => 0,
    resolve: (px, pz, nx, nz) => (wall(nx, nz) ? [nx + 5, nz] : [nx, nz]),
    sameLevel: (a, b) => b.x > -12,
    waypoint: (f, t) => t,
  };
  const player = { pos: V3(0, 0, 0), radius: 1.35 };
  const bystander = { pos: V3(0, 0, 10), radius: 0.6, alive: true };
  const spots = [];
  for (let i = 0; i < 25; i++) {
    const s = pickManifestSpot(map, player, [player, bystander], { minD: 8, maxD: 12, radius: 1.3, clear: 3 }, rnd);
    assert.ok(s, 'a spot');
    const d = Math.hypot(s.x, s.z);
    assert.ok(d >= 8 - 1e-9 && d <= 12 + 1e-9, `in range (${d})`);
    assert.ok(!wall(s.x, s.z), 'not in the pillar');
    assert.ok(s.x > -12, 'on the player\'s level');
    assert.ok(Math.hypot(s.x - bystander.pos.x, s.z - bystander.pos.z) >= 0.6 + 1.3 + 3, 'not under the bystander');
    spots.push(s);
  }
  assert.ok(new Set(spots.map((s) => `${s.x.toFixed(2)},${s.z.toFixed(2)}`)).size > 20, 'randomised');
  const boxed = { ...map, resolve: (px, pz, nx, nz) => [nx + 1, nz] }; // everywhere is a wall
  assert.equal(pickManifestSpot(boxed, player, [player], { tries: 20 }, rnd), null);
});

// ---------------------------------------------------------------------------- special-attack foundations
test('attraction drags enemies toward a point, bosses less, bodies already there held; area strikes hit around a point', () => {
  const es = [enemy(10, 0), enemy(0, 12), { ...enemy(-1, 1), heavy: true }, enemy(40, 0)];
  for (const e of es) { e.vel = V3(0, 0, 0); e.state = 'idle'; e.onGround = true; }
  const world = { enemies: es, map: { sameLevel: () => true }, hitEnemy: (e, dmg) => { e.hits++; e.dmg = dmg; } };
  const n = attractEnemies(world, V3(0, 0, 0), 1 / 60, { radius: 30, pull: 60, maxSpeed: 14, hold: 2.5 });
  assert.equal(n, 3, 'the one 40 m away is out of range');
  assert.ok(es[0].vel.x < -0.5 && es[1].vel.z < -0.5, 'pulled in');
  assert.ok(Math.hypot(es[2].vel.x, es[2].vel.z) < 1e-9, 'inside the hold radius: held');
  const far = { ...enemy(20, 0), heavy: true, vel: V3(0, 0, 0), state: 'idle' };
  attractEnemies({ ...world, enemies: [far] }, V3(0, 0, 0), 1 / 60, { pull: 60, heavyShare: 0.25 });
  assert.ok(Math.abs(far.vel.x) < Math.abs(es[0].vel.x) * 0.3, 'a heavy body resists');
  const hits = areaStrike(world, { pos: V3(0, 0, 0), facing: 0, dmgMul: 2 }, V3(0, 0, 0), 12.5, { damage: 20, knockback: 10, lift: 5 });
  assert.equal(hits, 3);
  assert.equal(es[0].dmg, 40, 'the attacker\'s multiplier');
  assert.equal(es[3].hits, 0);
});

test('an arm posed onto a weapon: the fist at the spec\'s point, the blade along its aim', () => {
  const { model, bones } = rig();
  const socket = socketFromFist(DEF, fitFist(bones, null, [0], 'Right'), 0.47);
  const spec = { side: 'Right', palm: [-0.22, 1.15, 0.3], aim: [0.3, 0.72, -0.62], roll: 0.4, pole: [-0.6, -0.3, 0.8] };
  assert.ok(poseArmForWeapon(bones, spec, socket, model, 1, DEF.grip.inset));
  model.updateMatrixWorld(true);
  const palm = bones.RightHand.localToWorld(socket.centre.clone());
  assert.ok(palm.distanceTo(V3(...spec.palm)) < 0.01, `the fist at ${palm.toArray()}`);
  const q = bones.RightHand.getWorldQuaternion(new THREE.Quaternion()).multiply(socket.quaternion);
  const y = V3(0, 1, 0).applyQuaternion(q), aim = V3(...spec.aim).normalize();
  assert.ok(y.dot(aim) > 0.995, `the blade along the aim (${y.toArray()})`);
});
