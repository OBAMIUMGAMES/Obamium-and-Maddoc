/**
 * The traversal course (tools/parkour/course): every lane - fences, walls, blocks, boulders, logs, cliffs, ledges, drops,
 * a beam - run by each fighter with the game's controller, to its end, with a move that suits its shape; no jolt on the way.
 * Story: PARKOUR-0.62. Design: design/mata-nui/reference/PARKOUR.md
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONFIG } from '../../../src/js/config.js';
import { parseKit } from '../../../src/js/world/propsData.js';
import { buildCourse, Runner } from '../../../tools/parkour/course/course.js';
import { bench, control, DT } from './fixture.mjs';

const kit = (n) => parseKit(new Uint8Array(readFileSync(new URL(`../../../assets/world/kits/${n}.glb`, import.meta.url))));
const KITS = { flora: kit('flora'), scan: kit('scan_rocks'), cliffs: kit('cliffs') };
const FIGHTERS = ['toaku', 'tahu', 'dreadnought'], MAX_FRAMES = 3600;
/** The most a body moves in a frame: its speed there and a little for being set on its feet (m). */
const JOLT = 0.45;

function runLane(kind, course, lane) {
  const { f, tr, world } = bench(kind, course.ground, { x: lane.x, y: lane.y + 0.01, z: lane.z, facing: lane.facing });
  const r = new Runner(lane, f, tr), out = { moves: new Set(), land: '', jolt: 0, slow: Infinity, trail: r.trail };
  let n = 0;
  for (; n < MAX_FRAMES; n++) {
    const o = r.step(DT);
    if (!o) break;
    const { moveY, ...press } = o, ctl = control(Math.abs(moveY), moveY < 0 ? 0 : lane.facing, press), x = f.pos.x, y = f.pos.y, z = f.pos.z, v0 = Math.hypot(f.vel.x, f.vel.y, f.vel.z);
    ctl.input.moveY = moveY; tr.update(DT, ctl, world);
    const d = Math.hypot(f.pos.x - x, f.pos.y - y, f.pos.z - z), v = Math.max(v0, Math.hypot(f.vel.x, f.vel.y, f.vel.z)) * DT;       // (the frame he touches down in: what he fell at)
    out.jolt = Math.max(out.jolt, d - v);
    if (tr.vault) { out.moves.add(tr.vault.kind); if (n - (out.on ??= n) > 9) out.slow = Math.min(out.slow, Math.hypot(f.pos.x - x, f.pos.z - z) / DT); }
    if (tr.land) out.land = tr.land.kind;
  }
  return { ...out, stuck: r.stuck !== undefined || n >= MAX_FRAMES, y: f.pos.y, done: lane.z - f.pos.z };
}

for (const kind of FIGHTERS) {
  const course = buildCourse(KITS, CONFIG[kind].height), got = {};
  for (const lane of course.lanes) got[lane.id] = runLane(kind, course, lane);

  test(`${kind}: every lane of the course is run to its end, without a jolt`, () => {
    for (const [id, r] of Object.entries(got)) {
      assert.ok(!r.stuck, `${id}: stuck (${r.trail.join('>')})`);
      assert.ok(r.jolt < JOLT, `${id}: moved ${r.jolt.toFixed(2)} m more in a frame than his speed`);
    }
  });
  test(`${kind}: a fence, a wide block and a wall higher than he is are not passed the same way`, () => {
    const of = (id) => [...got[id].moves].join('+') || got[id].trail.filter((m) => m !== 'ground' && m !== 'air')[0];
    assert.ok(new Set([of('fence'), of('wide'), of('ledge')]).size === 3, `fence ${of('fence')}, wide ${of('wide')}, ledge ${of('ledge')}`);
  });
  test(`${kind}: over a thing at a run he keeps his run, and no slide follows`, () => {
    const run = CONFIG.traversal.characters[kind].run;
    for (const id of ['fence', 'lowwall', 'block', 'highblock', 'wide', 'dash', 'boulder']) {
      assert.ok(got[id].trail.includes('vault') && !got[id].trail.includes('slide'), `${id}: ${got[id].trail.join('>')}`);
      assert.ok(got[id].slow > 0.6 * run, `${id}: down to ${got[id].slow.toFixed(1)} m/s of his ${run}`);
    }
  });
  test(`${kind}: jumping up from platform to platform he steps onto each and runs on: no pull-up, no stop`, () => {
    const { trail, slow } = got.platforms, run = CONFIG.traversal.characters[kind].run;
    assert.ok(trail.includes('vault') && !trail.includes('mantle') && !trail.includes('hang'), trail.join('>'));
    assert.ok(slow > 0.8 * run, `down to ${slow.toFixed(1)} m/s of his ${run}`);
  });
  test(`${kind}: landings answer the fall: a step, a stop, a roll`, () => {
    assert.equal(got['drop-low'].land, '');
    assert.equal(got['drop-roll'].land, 'roll');
    assert.equal(got.dive.land, 'roll');
    assert.ok(['hard', 'normal'].includes(got['drop-high'].land));
  });
}
