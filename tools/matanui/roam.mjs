// MATA NUI - the traversal tried all over the island, not only where the survey looked (traversecheck.mjs): a fighter is put
// down at many places - the villages' streets, decks and roofs, the landmarks, the open land of every region - and roams from
// each as a restless player would: runs and sprints about, jumps, goes off edges, vaults and climbs what lights up.
// Stepped at 60 frames a second on the island's own ground, without a browser. Reported, with the place:
//   under     he is under the ground;             leap     he moved further in a frame than he can
//   trapped   no way out of where he is: walking every way round and jumping do not get him `FREE` m away
//   endless   one move (not walking, climbing, swimming) that does not end;   nan   no number
//
//   node tools/matanui/roam.mjs [--fighter=toaku] [--open=120] [--each=14] [--time=20] [--seed=1] [--at=x,z,y,facing: a report's `start`] [--trace]
// Exit code 1 when anything is reported.
import { loadIsland, groundAround, benchAt, regionAt } from './traversecheck.mjs';

const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return [m[1], m[2] ?? true]; }));
const kind = flags.fighter || 'toaku', OPEN = +(flags.open || 120), EACH = +(flags.each || 14), TIME = +(flags.time || 20), DT = 1 / 60, FREE = 1.5;
const SEED = +(flags.seed || 1); let r = SEED * 7919 % 2147483647; const rnd = () => ((r = (r * 48271) % 2147483647) / 2147483647);
const isl = loadIsland(undefined, { landmarks: true }), G = isl.meta.grid, found = [], used = {}, places = {}, speeds = {};
const LONG = { air: 12, vault: 6, land: 5, mantle: 8, climbOn: 5, hangJump: 5, slide: 25, dive: 20, drop: 6 };

function roam(env, at, label) {
  const seed0 = r; r = ((Math.round(at.x * 100) * 7919 + Math.round(at.z * 100) * 104729 + SEED * 31) % 2147483646 + 2147483646) % 2147483646 + 1;   // (each place its own run: --at repeats it)
  try { run(env, at, label); } finally { r = seed0; }
}
function run(env, at, label) {
  at = { x: +at.x.toFixed(2), z: +at.z.toFixed(2), y: +(+at.y).toFixed(2), facing: +at.facing.toFixed(3) };
  const g = env.ground, lava = { ...g.fluidAt(at.x, at.z, at.y) }; if (lava.kind === 2) at.y = Math.max(at.y, lava.level - 0.4);   // (on the lava, not on its bed)
  const { f, tr, world } = benchAt(kind, env, at);
  // (never put down inside a solid - a trunk, a stem: nobody gets there)
  const out = [0, 0]; g.pushOut(at.x, at.z, 0.3, at.y + 0.1, out); if (Math.hypot(out[0] - at.x, out[1] - at.z) > 0.05) return;
  if (lava.kind && g.height(at.x, at.z, lava.level + 1.2) > lava.level + 0.3) return;                                      // (in the water under a leaf or a deck: nobody gets there)
  f.takeHit = () => true;                               // (nothing kills him here)
  let yaw = rnd() * 6.283, next = 0, mag = 1, slow = 0, from = [f.pos.x, f.pos.y, f.pos.z], escape = 0, last = '', since = 0, vin = 0;
  let i = 0;
  const say = (what, more = '') => { found.push({ what, label, kind, at: [f.pos.x, f.pos.y, f.pos.z].map((v) => +v.toFixed(2)), start: [at.x, at.z, at.y, at.facing].join(), frame: i, mode: tr.mode, plan: tr.dbg.plan, more }); };
  for (; i < TIME * 60; i++) {
    const t = i * DT, press = {};
    if (t > next) { yaw = escape ? yaw + 0.785 : rnd() < 0.3 ? rnd() * 6.283 : yaw + (rnd() - 0.5) * 1.4; next = t + (escape ? 0.7 : 0.8 + rnd() * 2.2); mag = escape || rnd() < 0.85 ? 1 : 0.5; if (rnd() < 0.3) press.sprint = true; if (escape) press.jump = rnd() < 0.5; }
    const A = tr.avail;
    if (A.vault && rnd() < 0.12) press.vault = true; else if (A.climb && rnd() < 0.05) press.climb = true; else if (rnd() < 0.006) press.jump = true;
    if (tr.mode === 'hang' && rnd() < 0.05) press[rnd() < 0.7 ? 'climb' : 'jump'] = true;
    if (tr.mode === 'climb' && rnd() < 0.003) press.jump = true;
    const px = f.pos.x, py = f.pos.y, pz = f.pos.z, up = tr.mode === 'climb' || tr.mode === 'ladder' || tr.mode === 'hang' ? (rnd() < 0.98 ? 1 : -1) : mag;
    f.hp = f.maxHp;
    tr.update(DT, { input: { moveX: 0, moveY: up, ...press }, mag, wishYaw: yaw }, world);
    if (flags.trace && t >= +(flags.from || 0) && (i % 6 === 0 || flags.from)) console.log(t.toFixed(2), i, tr.mode, tr.mode === 'vault' && tr.vault ? tr.vault.kind : '', f.pos.x.toFixed(2), f.pos.y.toFixed(2), f.pos.z.toFixed(2), 'g', f.groundY.toFixed(2), 'v', Math.hypot(f.vel.x, f.vel.z).toFixed(1), Object.keys(press).join());
    if (!Number.isFinite(f.pos.x + f.pos.y + f.pos.z)) return say('nan');
    if (tr.recoverWhy) { used[`put back: ${tr.recoverWhy}`] = (used[`put back: ${tr.recoverWhy}`] || 0) + 1; return; }      // (the journey puts him on safe ground)
    const way = Math.hypot(f.pos.x - px, f.pos.z - pz), dy = Math.abs(f.pos.y - py);
    if (t < 0.5) { from = [f.pos.x, f.pos.y, f.pos.z]; last = tr.mode; continue; }          // (put down in a wall or in lava: let out first)
    if (way > 0.7 || dy > 1.3) { say('leap', `${way.toFixed(2)} m across, ${(f.pos.y - py).toFixed(2)} m up in a frame, from ${last}`); if (way > 5) return; }
    if (f.pos.y < g.terrain(f.pos.x, f.pos.z) - 0.8 && !['swim', 'dive'].includes(tr.mode) && !g.fluidAt(f.pos.x, f.pos.z, f.pos.y + 1)) return say('under', `${(g.terrain(f.pos.x, f.pos.z) - f.pos.y).toFixed(2)} m`);
    const m = tr.mode === 'vault' ? `vault:${tr.vault.kind}` : tr.mode;
    if (m !== last) {
      if (m.startsWith('vault')) vin = Math.hypot(f.vel.x, f.vel.z);
      else if (last.startsWith('vault') && m === 'ground') { const k = last.slice(6), s = speeds[k] ||= [0, 0, 0]; s[0]++; s[1] += vin; s[2] += Math.hypot(f.vel.x, f.vel.z); }
      if (m === 'land') used[`land:${tr.land.kind}`] = (used[`land:${tr.land.kind}`] || 0) + 1; else used[m] = (used[m] || 0) + 1;
      last = m; since = t;
    } else if (LONG[tr.mode] && t - since > LONG[tr.mode]) return say('endless', `${(t - since).toFixed(1)} s of ${tr.mode}`);
    // stands about with the stick held: gives each way round a go, jumping
    if (Math.hypot(f.pos.x - from[0], f.pos.y - from[1], f.pos.z - from[2]) > (escape ? FREE : 0.8)) { from = [f.pos.x, f.pos.y, f.pos.z]; slow = 0; escape = 0; } else if ((slow += DT) > 2.5 && !escape) { escape = 1; next = 0; } else if (slow > 16) return say('trapped', `${f.groundY.toFixed(2)} under him`);
  }
}

const t0 = Date.now();
const go = (x, z, y, label) => { const env = groundAround(isl, x, z, 90); places[label] = (places[label] || 0) + 1; roam(env, { x, z, y: y ?? env.ground.height(x, z, Infinity), facing: rnd() * 6.283 }, label); };
if (flags.at) { const [x, z, y, facing] = flags.at.split(',').map(Number); roam(groundAround(isl, x, z, 90), { x, z, y, facing }, 'here'); } else {
  // the villages and all else that is built: round about each, on whatever is there - the ground, a deck, a roof
  for (const s of isl.meta.structures.sites) {
    const R = Math.max(12, s.radius || 25), env = groundAround(isl, s.at[0], s.at[1], R + 60), g = env.ground;
    for (let n = 0; n < Math.max(4, Math.round(EACH * Math.min(3, R / 40))); n++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * R * 0.85, x = s.at[0] + Math.cos(a) * d, z = s.at[1] + Math.sin(a) * d;
      const top = g.height(x, z, Infinity), low = g.height(x, z, g.terrain(x, z) + 0.3), y = rnd() < 0.5 ? top : low;
      places[s.id] = (places[s.id] || 0) + 1; roam(env, { x, z, y, facing: a }, s.id);
    }
  }
  for (const l of isl.meta.landmarks) { const p = l.at || [l.x, l.z]; if (Number.isFinite(p[0])) for (let n = 0; n < 2; n++) go(p[0] + (rnd() - 0.5) * 30, p[p.length - 1] + (rnd() - 0.5) * 30, undefined, 'landmark'); }
  for (let n = 0, k = 0; n < OPEN && k < OPEN * 40; k++) {
    const x = G.x0 + rnd() * G.nx * G.cell, z = G.z0 + rnd() * G.nz * G.cell;
    if (isl.world.field.height(x, z) < 1) continue;
    n++; go(x, z, undefined, `open ${regionAt(isl, x, z)}`);
  }
}
for (const f of found) console.log(JSON.stringify(f));
console.log(`${kind}: ${Object.values(places).reduce((a, b) => a + b, 0)} places x ${TIME} s in ${((Date.now() - t0) / 1000).toFixed(0)} s; ${JSON.stringify(places)}`);
console.log('moves', JSON.stringify(used));
console.log('speed into and out of a vault', Object.entries(speeds).map(([k, s]) => `${k} ${s[0]}x ${(s[1] / s[0]).toFixed(1)}>${(s[2] / s[0]).toFixed(1)}`).join(', '));
const n = {}; for (const f of found) n[f.what] = (n[f.what] || 0) + 1;
console.log(found.length ? `FOUND ${JSON.stringify(n)}` : 'nothing found');
process.exit(found.length ? 1 : 0);
