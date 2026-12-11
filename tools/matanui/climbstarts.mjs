#!/usr/bin/env node
// Every surveyed climb (assets/world/matanui/traverse.json) tried by every fighter from beside its surveyed spot as well
// as on it: started at offsets along the face (to his right +), each tried with the survey's own protocol
// (traversecheck.mjs checkClimb: walked at, CLIMB with the stick up, the stick let go at the pull-up). A player does not
// stand on the surveyed spot; this shows how much of each face tops out, and where a climber is held partway up.
//
//   node tools/matanui/climbstarts.mjs [--offsets=-1,-0.5,-0.25,0,0.25,0.5,1] [--out=FILE.jsonl] [--only=id,id]
//
// Prints a count of the outcomes (top, held partway up, CLIMB not lit, other) and the climbs with a start held partway;
// --out writes one JSON line a try ({id, kind, d, ok, stage, gained, time}). About a minute for the whole survey.
// Observations only: it judges nothing (the survey and tests/unit/traversal/network.test.mjs hold the surveyed spots).
import { readFileSync, writeFileSync } from 'node:fs';
import { loadIsland, groundAround, checkClimb, FIGHTERS, TRAVERSE_JSON } from './traversecheck.mjs';

const arg = (k, d) => { const a = process.argv.find((s) => s.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const offsets = arg('offsets', '-1,-0.5,-0.25,0,0.25,0.5,1').split(',').map(Number);
const only = arg('only', '') ? new Set(arg('only', '').split(',')) : null;
const out = arg('out', '');

/** What became of one try: 'top', 'held' (partway up), 'unlit' (CLIMB not lit walking at it) or 'other'. */
function outcome(r) {
  if (r.ok) return 'top';
  if (r.stage.startsWith('held')) return 'held';
  if (r.stage.startsWith('CLIMB not lit')) return 'unlit';
  return 'other';
}

const trav = JSON.parse(readFileSync(TRAVERSE_JSON, 'utf8'));
const isl = loadIsland();
const rows = [];
for (const c of trav.climbs) {
  if (only && !only.has(c.id)) continue;
  const env = groundAround(isl, c.seed.x, c.seed.z);
  const rx = -Math.cos(c.facing), rz = Math.sin(c.facing);
  for (const kind of FIGHTERS) {
    for (const d of offsets) {
      const r = checkClimb(env, { ...c, x: c.x + rx * d, z: c.z + rz * d }, kind);
      rows.push({ id: c.id, kind, d, ok: r.ok, stage: r.stage, gained: r.gained, time: r.time });
    }
  }
}
if (out) writeFileSync(out, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
const count = {};
for (const r of rows) count[outcome(r)] = (count[outcome(r)] || 0) + 1;
console.log(`${rows.length} tries (${rows.length / offsets.length / FIGHTERS.length} climbs x ${FIGHTERS.length} fighters x ${offsets.length} starts):`, count);
const held = {};
for (const r of rows) if (outcome(r) === 'held') held[r.id] = (held[r.id] || 0) + 1;
console.log('held partway up, by climb:', Object.entries(held).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'none');
