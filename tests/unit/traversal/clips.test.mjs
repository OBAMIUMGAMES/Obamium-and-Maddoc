// The traversal clips' numbers (src/js/traversal/clips.js) and each fighter's committed library
// (assets/models/traversal/<id>.glb): the root curve read between its samples, the time a run-up covers a distance,
// the measures that place a body against a ledge, a wall or the water, and every clip the controller plays present
// for the three playable fighters - and for nobody else.
import * as THREE from 'three';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { CONFIG } from '../../../src/js/config.js';
import { rootAt, timeAtTravel, clipMeasures, GRIPPING, withHandsOf } from '../../../src/js/traversal/clips.js';
import { traversalMeta } from './fixture.mjs';

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} ${a} vs ${b} (+-${eps})`);
const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
/** The clips every mode of the controller plays. */
const PLAYED = ['TR_Idle', 'TR_Walk', 'TR_Sprint', 'TR_JumpStand', 'TR_Leap', 'TR_Fall', 'TR_SkyFall',
  'TR_Hang', 'TR_ShimmyR', 'TR_ShimmyL', 'PK_SideR', 'PK_SideL', 'TR_Swim', 'TR_Tread', 'TR_Dive',
  'PK_Hurdle', 'PK_Speed', 'PK_Step', 'PK_Long', 'PK_Longer', 'PK_Mantle', 'PK_ClimbOn', 'PK_Climb', 'PK_Ledge', 'PK_Down',
  'PK_Slide', 'PK_Dive', 'PK_WallDive', 'PK_Land', 'PK_Roll', 'PK_Hero'];
const out = () => ({ x: 0, y: 0, z: 0 });
/** A clip whose root rises 1 a second and goes 2 forward a second, sampled at 0, 0.5 and 1 s. */
const LINE = { duration: 1, rootCurve: { t: [0, 0.5, 1], p: [0, 0, 0, 0, 0.5, 1, 0, 1, 2] } };

test('a root curve is read linearly between its samples and held at its ends', () => {
  const r = rootAt(LINE, 0.25, out());
  near(r.y, 0.25, 1e-12); near(r.z, 0.5, 1e-12);
  assert.deepEqual(rootAt(LINE, -1, out()), { x: 0, y: 0, z: 0 });
  assert.deepEqual(rootAt(LINE, 9, out()), { x: 0, y: 1, z: 2 });
  assert.deepEqual(rootAt({ rootAt: [1, 2, 3] }, 0.4, out()), { x: 1, y: 2, z: 3 }, 'a held pose: its one root');
});

test('the time a run-up covers a distance is its root curve read backwards, clamped to the clip', () => {
  near(timeAtTravel(LINE, 1), 0.5, 1e-6);
  near(timeAtTravel(LINE, 0.5, 0.5), 0.75, 1e-6, 'from a later start');
  assert.equal(timeAtTravel(LINE, 5), 1, 'farther than it goes: its end');
});

test('the three playable fighters have a library with every clip the controller plays', () => {
  const libs = readdirSync(new URL('../../../assets/models/traversal/', import.meta.url)).filter((n) => n.endsWith('.glb')).sort();
  assert.deepEqual(libs, ['dreadnought.glb', 'tahu.glb', 'toaku.glb'], 'no library for anyone else');
  for (const id of FIGHTERS) {
    const C = traversalMeta(id).clips;
    for (const n of PLAYED) assert.ok(C[n], `${id}: ${n}`);
    for (const n of GRIPPING) assert.ok(C[n], `${id}: gripping clip ${n}`);
    // the fingers' rest pose: only for a rig with fingers (Super Tahu's has none)
    assert.equal(!!C.TR_Hands, id !== 'tahu', `${id}: TR_Hands`);
  }
});

test('every clip says how it is played and lasts as long as its events say', () => {
  for (const id of FIGHTERS) {
    for (const [n, m] of Object.entries(traversalMeta(id).clips)) {
      assert.ok(['once', 'loop', 'pose'].includes(m.mode), `${id} ${n}: ${m.mode}`);
      assert.ok(m.duration > 0, `${id} ${n}: duration`);
      for (const [e, t] of Object.entries(m.events || {})) assert.ok(t >= 0 && t <= m.duration + 1e-6, `${id} ${n}: ${e} at ${t}`);
      if (m.rootCurve) assert.equal(m.rootCurve.p.length, m.rootCurve.t.length * 3, `${id} ${n}: its root curve`);
    }
  }
});

test('the hang puts the ledge above the body, the wall in front of it, scaled to each fighter', () => {
  for (const id of FIGHTERS) {
    const c = CONFIG[id], s = c.height / c.sourceHeight;
    const M = clipMeasures(traversalMeta(id), s);
    // hanging by the hands, the ledge stands as high over the feet as they reached to catch it (arms nearly straight)
    assert.ok(M.hang.up > 0.7 * c.height && M.hang.up < 1.25 * c.height && Math.abs(M.hang.up - M.reach) < 0.1 * c.height, `${id}: the ledge ${M.hang.up.toFixed(2)} m over his feet`);
    assert.ok(M.hang.out > 0 && M.hang.out < c.radius * 1.5, `${id}: the wall ${M.hang.out.toFixed(2)} m in front`);
    assert.ok(M.mantle.rise > 0.7 * c.height, `${id}: the pull-up rises ${M.mantle.rise.toFixed(2)} m`);
    near(M.height, c.height, 0.06 * c.height, `${id}: the rig's height scaled`);
    assert.ok(M.walk > 0.5 && M.sprint > M.walk, `${id}: walk ${M.walk.toFixed(2)}, sprint ${M.sprint.toFixed(2)} m/s`);
  }
});

test('the pull-up rises from the hang to the top: its root climbs from under the ledge to over it', () => {
  for (const id of FIGHTERS) {
    const m = traversalMeta(id).clips.PK_Ledge;
    const start = rootAt(m, m.events.catch, out()), top = rootAt(m, m.events.foot, out()), end = rootAt(m, m.duration, out());
    assert.ok(start.y < m.ledge - 0.5, `${id}: it starts hanging under the ledge`);
    assert.ok(top.y > start.y && end.y >= m.ledge - 0.2, `${id}: and ends on top of it`);
  }
});

test('a sprint without fingers keeps the run\'s fists; a clip with fingers of its own is left as it is', () => {
  // Arrange
  const Q = (n, ...v) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, v.length > 4 ? [0, 1] : [0], v);
  const run = new THREE.AnimationClip('Run', 1, [Q('mixamorigHips', 0, 0, 0, 1), Q('mixamorigLeftHandIndex1', 1, 0, 0, 0, 0, 1, 0, 0)]);
  const sprint = new THREE.AnimationClip('TR_Sprint', 0.5, [Q('mixamorigHips', 0, 0, 0, 1)]);
  // Act
  const shut = withHandsOf(sprint, run);
  // Assert
  assert.equal(shut.name, 'TR_Sprint'); assert.equal(shut.duration, 0.5);
  assert.deepEqual(shut.tracks.map((t) => t.name), ['mixamorigHips.quaternion', 'mixamorigLeftHandIndex1.quaternion']);
  assert.deepEqual(Array.from(shut.tracks[1].values), [1, 0, 0, 0]);
  assert.equal(withHandsOf(shut, run), shut);
  assert.equal(sprint.tracks.length, 1);
});

test('across a wall his hands and feet are on it: his own clips for it, as near the rock as he climbs it', () => {
  for (const kind of FIGHTERS) {
    const M = clipMeasures(traversalMeta(kind), 1), C = M.clips;
    assert.ok(M.sideways > 0, `${kind}: goes across at a speed of its own`);
    for (const n of ['PK_SideR', 'PK_SideL']) near(C[n].wall - C[n].rootAt[2], M.climbClip, 1e-3, `${kind} ${n}: the wall as far ahead as in the climb`);
    // (their joints: a palm's or a sole's thickness from the rock, not an arm's length)
    for (const g of [M.gripHand, M.gripFoot]) assert.ok(Math.abs(g) < 0.16 * M.height, `${kind}: holds ${g.toFixed(3)} from the rock`);
  }
});
