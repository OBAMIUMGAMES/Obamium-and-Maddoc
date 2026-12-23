// The cliffs under the fighters (design/mata-nui/CLIFFS.md): a sample of the island's cliff walls in every region, each
// tried by every playable fighter with the game's own traversal controller. Reported, not judged:
//   climb   from the wall's foot, CLIMB with the stick up: over its lip onto its top or a ledge
//   ledge   stood on the wall's highest ground: stays there (does not sink into it or slide off)
//   drop    walked off its face from there: comes down in front of it on the ground, not inside the rock
//   node tools/cliffs/climbcheck.mjs [--per=8] [--json=out.json]
import { writeFileSync } from 'node:fs';
import { loadIsland, groundAround, benchAt, checkClimb, FIGHTERS } from '../matanui/traversecheck.mjs';
import { DT } from '../../tests/unit/traversal/fixture.mjs';

const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return [m[1], m[2] ?? true]; }));
const PER = +(flags.per || 8);
const isl = loadIsland(), out = [];
for (const site of isl.meta.cliffs) {
  const walls = site.pieces.filter((p) => /^(wall|headland|cove|end|basalt)/.test(p.m));
  const step = Math.max(1, walls.length / PER);
  for (let i = 0; i < walls.length; i += step) {
    const p = walls[Math.floor(i)], env = groundAround(isl, p.x, p.z), g = env.ground;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), into = Math.atan2(-fx, -fz);       // (out of the face; into it)
    // its highest ground, and the open foot before it
    let top = null, foot = null;
    for (let u = -4; u <= 6; u += 0.5) { const x = p.x + fx * u, z = p.z + fz * u, y = g.height(x, z, Infinity); if (!top || y > top.y) top = { x, y, z }; }
    for (let u = 3; u <= 9 && !foot; u += 0.5) { const x = p.x + fx * u * p.s, z = p.z + fz * u * p.s, y = g.height(x, z, Infinity); if (y < p.y + 2 && g.standable(x, z, 0.9, y + 0.3) && !g.fluidAt(x, z, y).kind) foot = { x, y, z }; }
    const row = { site: site.id, m: p.m, x: p.x, z: p.z, fighters: {} };
    for (const kind of FIGHTERS) {
      const r = {};
      r.climb = foot ? checkClimb(env, { x: foot.x, z: foot.z, y: foot.y, facing: into, h: 4 }, kind) : { ok: null, stage: 'no open foot (sea, or another cliff)' };
      const a = benchAt(kind, env, { ...top, facing: Math.atan2(fx, fz) });
      for (let t = 0; t < 1; t += DT) a.tr.update(DT, { input: { moveX: 0, moveY: 0 }, mag: 0, wishYaw: 0 }, a.world);
      r.ledge = { ok: Math.hypot(a.f.pos.x - top.x, a.f.pos.z - top.z) < 1.5 && Math.abs(a.f.pos.y - g.height(a.f.pos.x, a.f.pos.z, a.f.pos.y + 0.5)) < 0.3, slid: +Math.hypot(a.f.pos.x - top.x, a.f.pos.z - top.z).toFixed(2) };
      for (let t = 0; t < 6; t += DT) a.tr.update(DT, { input: { moveX: 0, moveY: 0 }, mag: t < 3 ? 1 : 0, wishYaw: Math.atan2(fx, fz) }, a.world);
      const under = g.height(a.f.pos.x, a.f.pos.z, Infinity);
      r.drop = { ok: Number.isFinite(a.f.pos.y) && under - a.f.pos.y < 0.4, down: +(top.y - a.f.pos.y).toFixed(1), inside: +(under - a.f.pos.y).toFixed(2) };
      row.fighters[kind] = r;
    }
    out.push(row);
  }
}
const n = (f) => out.reduce((s, r) => s + FIGHTERS.filter((k) => f(r.fighters[k])).length, 0), all = out.length * FIGHTERS.length;
const open = n((r) => r.climb.ok !== null);
console.log(`${out.length} walls x ${FIGHTERS.length} fighters: climbed ${n((r) => r.climb.ok)} of ${open} with an open foot; stood on top ${n((r) => r.ledge.ok)} of ${all}; came down clear ${n((r) => r.drop.ok)} of ${all}`);
for (const r of out) for (const k of FIGHTERS) {
  const f = r.fighters[k], bad = [f.climb.ok === false && `climb: ${f.climb.stage}`, !f.ledge.ok && `ledge: slid ${f.ledge.slid} m`, !f.drop.ok && `drop: ${f.drop.inside} m inside`].filter(Boolean);
  if (bad.length) console.log(`  ${r.site} ${r.m} (${r.x}, ${r.z}) ${k}: ${bad.join('; ')}`);
}
if (flags.json) writeFileSync(flags.json, JSON.stringify(out));
