#!/usr/bin/env node
// Every surveyed climb (assets/world/matanui/traverse.json) climbed by every fighter as a player who keeps pushing on
// does it: walked at, CLIMB with the stick up, and the stick kept up through the pull-up and for `hold` seconds past it,
// then let go. Started on the surveyed spot and beside it along the face (to his right +), as climbstarts.mjs does. The
// survey lets go at the pull-up (traversecheck.mjs checkClimb); this shows where pushing on from a summit takes him.
//
//   node tools/matanui/climbholdon.mjs [--hold=3] [--offsets=-1,-0.5,-0.25,0,0.25,0.5,1] [--out=FILE.jsonl] [--only=id,id]
//
// Outcomes: 'top' (at most 1.5 m under the survey's top, or over it), 'far' (lower, and on past where the pull-up left
// him: down the far side), 'back' (lower, and back toward the face he came up: over its brink), 'nopull' (never pulled
// up: held partway or CLIMB not lit). Prints the counts and each 'back' try; --out writes one JSON line a try. A few
// seconds for the whole survey.
// Observations only: it judges nothing (the survey and tests/unit/traversal/network.test.mjs hold the surveyed spots).
import { readFileSync, writeFileSync } from 'node:fs';
import { loadIsland, groundAround, benchAt, FIGHTERS, TRAVERSE_JSON } from './traversecheck.mjs';
import { DT } from '../../tests/unit/traversal/fixture.mjs';

const arg = (k, d) => { const a = process.argv.find((s) => s.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const hold = +arg('hold', '3');
const offsets = arg('offsets', '-1,-0.5,-0.25,0,0.25,0.5,1').split(',').map(Number);
const only = arg('only', '') ? new Set(arg('only', '').split(',')) : null;
const out = arg('out', '');

/** Step `seconds` with the stick up `my` and the walk `mag` toward `yaw` (`press` on the first frame) until `until`. */
function step(tr, world, seconds, o = {}, until = null) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    const ctl = { input: { moveX: 0, moveY: o.my ?? 0, ...(i === 0 ? o.press || {} : {}) }, mag: o.mag || 0, wishYaw: o.yaw || 0 };
    tr.update(DT, ctl, world);
    if (until && until()) return true;
  }
  return false;
}

/** One try: up the face at (x, z) with the stick held on, `hold` s past the pull-up, then let go. */
function tryClimb(env, c, kind, x, z) {
  const { f, tr, world } = benchAt(kind, env, { x, z, facing: c.facing });
  const seen = [];
  const note = () => { if (seen[seen.length - 1] !== tr.mode) seen.push(tr.mode); };
  step(tr, world, 0.25);
  const walk = { my: 1, mag: 1, yaw: c.facing };
  step(tr, world, 0.25, walk);
  if (!tr.avail.climb) step(tr, world, 3, walk, () => tr.avail.climb);
  let top = null;
  step(tr, world, 120, { ...walk, press: { climb: true } }, () => {
    note();
    if (seen.includes('mantle') && tr.mode === 'ground' && f.onGround) top = { x: f.pos.x, z: f.pos.z };
    return !!top || (seen.length > 1 && tr.mode === 'ground' && !seen.includes('mantle') && tr.t > 2);
  });
  if (!top) return { outcome: 'nopull', trail: seen.join('>') };
  step(tr, world, hold, walk, () => { note(); return false; });
  step(tr, world, 4, {}, () => { note(); return tr.mode === 'ground' && f.onGround && tr.t > 0.5; });
  const ahead = (f.pos.x - top.x) * Math.sin(c.facing) + (f.pos.z - top.z) * Math.cos(c.facing);
  const topY = c.top ? c.top.y : f.pos.y;
  const outcome = f.pos.y >= topY - 1.5 ? 'top' : ahead < 0 ? 'back' : 'far';
  return { outcome, y: +f.pos.y.toFixed(2), topY, ahead: +ahead.toFixed(2), trail: seen.join('>') };
}

const trav = JSON.parse(readFileSync(TRAVERSE_JSON, 'utf8'));
const isl = loadIsland();
const rows = [];
for (const c of trav.climbs) {
  if (only && !only.has(c.id)) continue;
  const env = groundAround(isl, c.seed.x, c.seed.z);
  const rx = -Math.cos(c.facing), rz = Math.sin(c.facing);
  for (const kind of FIGHTERS) {
    for (const d of offsets) rows.push({ id: c.id, kind, d, ...tryClimb(env, c, kind, c.x + rx * d, c.z + rz * d) });
  }
}
if (out) writeFileSync(out, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
const count = {};
for (const r of rows) count[r.outcome] = (count[r.outcome] || 0) + 1;
console.log(`${rows.length} tries (${rows.length / offsets.length / FIGHTERS.length} climbs x ${FIGHTERS.length} fighters x ${offsets.length} starts), the stick held on ${hold} s past the pull-up:`, count);
const back = rows.filter((r) => r.outcome === 'back');
console.log(`back over the brink, by climb: ${Object.entries(back.reduce((m, r) => ({ ...m, [r.id]: (m[r.id] || 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
for (const r of back) console.log(`  ${r.id} ${r.kind} ${r.d >= 0 ? '+' : ''}${r.d} m: ended at y ${r.y} (the top ${r.topY}), ${-r.ahead} m back; ${r.trail}`);
