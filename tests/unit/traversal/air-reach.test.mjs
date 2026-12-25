// The platform he is flying for (climbing.js airAim, edgeGrabPlan): walked, run or jumped off one, the next one near by is
// reached - on his feet, or by his hands with no button pressed; one out of his reach is not; the stick decides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/js/config.js';
import { moundGrid } from '../../../src/js/world/propsData.js';
import { bench, groundOf, control, DT } from './fixture.mjs';

const FIGHTERS = ['toaku', 'tahu', 'dreadnought'];
const NORTH = Math.PI, START = 3;              // facing -z; his platform's top: 3 of his heights up

/** A closed box (a kit part). */
function box(hx, hz, h) {
  const p = [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz], [-hx, h, -hz], [hx, h, -hz], [hx, h, hz], [-hx, h, hz]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return [{ material: 'stone', position: Float32Array.from(p.flat()), index: Uint32Array.from(t.flat()) }];
}
/** Two platforms: his ends at z = 0, the next begins `gap` m north, `rise` m over his. `deck`: built ones, no ledge registered. */
function platforms(H, gap, rise, deck) {
  const g = groundOf(() => 0), y0 = START * H, top = y0 + rise;
  for (const [z, hz, y] of [[5, 5, y0], [-gap - 6, 6, top]]) {
    if (deck) { g.addObstacle({ shape: 'box', x: 0, z, hx: 8, hz, yaw: 0, y0: 0, y1: y - 0.02, top: y - 0.02 }); g.addDeck({ shape: 'box', x: 0, z, hx: 8, hz, yaw: 0, top: y }); } else g.addMound({ x: 0, z, yaw: 0, s: 1, y: 0, g: moundGrid(box(8, hz, y)) });
  }
  return { g, y0, top };
}
/** Off his platform toward the next: `mag` the stick, `jump` at the edge, `let` go of the stick once in the air. */
function cross(kind, gap, rise, { mag = 1, jump = false, deck = false, let: loose = false } = {}) {
  const H = CONFIG[kind].height, { g, y0, top } = platforms(H, gap * H, rise * H, deck);
  const { f, tr, world } = bench(kind, g, { x: 0, y: y0, z: 4, facing: NORTH });
  const seen = [];
  let jumped = false;
  for (let i = 0; i < 900; i++) {
    const press = {};
    if (jump && !jumped && f.pos.z <= 0.05 * H) { press.jump = true; jumped = true; }
    tr.update(DT, control(loose && tr.mode === 'air' ? 0 : mag, NORTH, press), world);
    if (seen.at(-1) !== tr.mode) seen.push(tr.mode);
    if (tr.mode === 'ground' && f.pos.z < -gap * H && Math.abs(f.pos.y - top) < 0.1) return { on: true, seen };
    if (f.pos.y < Math.min(y0, top) - 1.6 * H) break;
  }
  return { on: false, seen };
}

test('walked, run or jumped off his platform, each fighter reaches the next one near by with no button pressed', () => {
  for (const kind of FIGHTERS) for (const deck of [false, true]) {
    for (const [gap, rise, o] of [[0.6, 0.4, { mag: 0.45 }], [1, -0.8, { mag: 0.45 }], [0.6, 0, {}], [1, 0, {}], [1.4, -0.8, {}], [1, 0.8, { jump: true }], [1.4, 0.4, { jump: true }], [1.8, -0.4, { jump: true }]]) {
      const r = cross(kind, gap, rise, { ...o, deck });
      assert.ok(r.on, `${kind}, ${deck ? 'a deck' : 'a rock'} ${gap} H off, ${rise} H up, ${JSON.stringify(o)}: ${r.seen.join('>')}`);
      assert.ok(r.seen.filter((m) => m === 'mantle').length < 2, `${kind}: caught once (${r.seen.join('>')})`);
    }
  }
});

test('a platform out of his reach is not reached, nor one he lets go of the stick before', () => {
  for (const kind of FIGHTERS) {
    assert.equal(cross(kind, 3.2, 0.4).on, false, `${kind}: too far`);
    assert.equal(cross(kind, 1, 0, { let: true }).on, false, `${kind}: let go`);
  }
});

test('a bump underfoot at the foot of a cliff is no fall: he does not catch the cliff by himself, CLIMB does', () => {
  // (Naho Falls, 0.62.4: Dreadnought, a few cm over the ground beside the rock for a frame, was up it with no button pressed)
  for (const kind of FIGHTERS) {
    const H = CONFIG[kind].height, R = CONFIG[kind].radius, g = groundOf((x, z) => (z <= -0.02 ? 3 * H : 0));
    for (const press of [false, true]) {
      const { f, tr, world } = bench(kind, g, { x: 0, y: 0.03 * H, z: R + 0.4, facing: NORTH }), seen = [];
      f.onGround = false; tr.go('air');
      for (let i = 0; i < 90; i++) { tr.update(DT, control(1, NORTH, press && i === 40 ? { climb: true } : {}), world); if (seen.at(-1) !== tr.mode) seen.push(tr.mode); }
      assert.equal(seen.includes('climb'), press, `${kind}, CLIMB ${press ? 'pressed' : 'not pressed'}: ${seen.join('>')}`);
    }
  }
});
