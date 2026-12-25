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
  const r = new Runner(lane, f, tr), out = { moves: new Set(), land: '', jolt: 0, trail: r.trail };
  let n = 0;
  for (; n < MAX_FRAMES; n++) {
    const o = r.step(DT);
    if (!o) break;
    const { moveY, ...press } = o, ctl = control(Math.abs(moveY), moveY < 0 ? 0 : lane.facing, press), x = f.pos.x, y = f.pos.y, z = f.pos.z;
    ctl.input.moveY = moveY; tr.update(DT, ctl, world);
    const d = Math.hypot(f.pos.x - x, f.pos.y - y, f.pos.z - z), v = Math.hypot(f.vel.x, f.vel.y, f.vel.z) * DT;
    out.jolt = Math.max(out.jolt, d - v);
    if (tr.vault) out.moves.add(tr.vault.kind);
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
    assert.ok(got.dash.trail.includes('slide'), `at a sprint over the wide block: ${got.dash.trail.join('>')}`);
  });
  test(`${kind}: landings answer the fall: a step, a stop, a roll`, () => {
    assert.equal(got['drop-low'].land, '');
    assert.equal(got['drop-roll'].land, 'roll');
    assert.equal(got.dive.land, 'roll');
    assert.ok(['hard', 'normal'].includes(got['drop-high'].land));
  });
}
