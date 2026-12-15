// MATA NUI - regression check: no invisible walls round what is built on the island, and every body still walks
// every way (post-alpha device test, issue 3: invisible walls at Ga-Koro's lily pads and walkways, on the bridge
// into Ta-Koro, on Le-Koro's platforms and bridges; design/mata-nui/MATA_NUI_POST_ALPHA_FIXES.md).
//
//   node tests/integration/world/collision.spec.mjs [--dir=assets/world/matanui]
//
// Runs the island's checks on the island as exported (or on another export, --dir), without a browser:
//   tools/matanui/collisionaudit.mjs  every place round every village and landmark where a body of each size
//                                     (villager to Dreadnought) is stopped, set against what is drawn there
//   tools/matanui/walkcheck.mjs       every body walks in by every way, climbs every stair and ramp, and leaves
//                                     only by the ways out
//   tools/villages/walk.mjs           for each village imported from its own model (tools/villages/<id>.json; the
//                                     first: the new Ta-Koro, bridge included), each body of the configuration's
//                                     `walk.bodies` walks from the way in, by the game's ground rules, to every place
//                                     the model makes look walkable (`walk.expect`); the shipped island's, whatever
//                                     --dir says. The collision audit does not see these villages (their collision is
//                                     their own pack's), so this is their invisible-wall and shut-route check.
//   each such village's pack          nothing stands in a stair walked as a ramp's level stretch at its head: the
//                                     import lowers the landing's floor there, and the walls it lays down at the
//                                     landing's edge, under the ramp's deck (tools/villages/lib/ramps.mjs), or a body
//                                     climbing the ramp meets a wall where the stair meets its landing.
// Each check prints one line, its scenario and expected result in plain words, PASS or FAIL, and its numbers.
// Exit code 1 on any FAIL. It writes its files to one folder in the system's temporary folder and removes it.
// About two minutes, most of it the village walks.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const flags = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--(\w+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const dir = typeof flags.dir === 'string' ? resolve(flags.dir) : resolve(root, 'assets/world/matanui');

// The limits. A body held with nothing drawn within NEAR of it reads as an invisible wall; the audit's own ruler
// (a 0.35 m tolerance, samples 0.25 m apart round each body, what is drawn 0.3 to 1.8 m over the body's feet) leaves
// a little over that where two drawn surfaces meet at a corner, and on sloping ground beside a buttress root: the
// root is drawn there, but lower than a knee over the feet of a large body standing uphill of it (Le-Koro's ground,
// Toaku and Dreadnought, up to 0.74 m; a solid stops feet of every height alike, so it holds that body as it holds
// one coming from downhill, whose shins it would meet). Before the fix: 1 188 places, the widest 2.83 m.
// Places accepted on purpose are named, each with why (design/mata-nui/MATA_NUI_POST_ALPHA_FIXES.md, 3.4).
const NEAR = 0.75;            // m: the widest gap between a held body and what is drawn, anywhere
const NAMED = 0.5;            // m: ... at the three places the testers named
const TOTAL = 12;             // invisible places on the whole island at most (1 188 before the fix, 9 after it)
const ACCEPTED = [
  // the summit of Kini-Nui: its deck is the temple's drawn top, 28 m square, railed; the audit's floor "goes on"
  // 1.2 m down the temple's 43 degree sides (it follows a drawn face as floor while it is no steeper than 53 degrees
  // and has dropped less than 0.9 m), which no body may walk
  { site: 'kini_nui', key: 'rail', why: 'the summit platform\'s railed edge over the temple\'s steep sides' },
];

// A stair walked as a ramp: what the import lowers in its columns under the ramp's level stretch (from a column
// short of its head to the end of its landing), the floor within BAND over the head's height (lowered()'s `band`),
// in from the deck's sides by INSET (its `inset`); a top left more than LEFT over the lowered floor (head - drop)
// stands across the ramp. (The stretch is taken in by EDGE all round: the pack's ramps are rounded to the mm.)
const BAND = 0.35, INSET = 0.0625, LEFT = 0.02, EDGE = 0.001;
/** Each ramp of the village pack in `pack` (assets/world/villages/<id>): how many columns stand in its level stretch, the highest. */
function rampStretches(pack) {
  const meta = JSON.parse(readFileSync(join(pack, 'village.json'), 'utf8')), bytes = new Uint8Array(readFileSync(join(pack, 'collision.bin')));
  const C = meta.collision;
  return (C.ramps || []).map((r) => {
    const [foot, head] = r.points, l = Math.hypot(head[0] - foot[0], head[1] - foot[1]);
    const ux = (head[0] - foot[0]) / l, uz = (head[1] - foot[1]) / l, low = head[2] - r.drop;
    let standing = 0, worst = null;
    for (const t of C.tiles) {
      const tops = new Int16Array(bytes.slice(t.offset, t.offset + t.nx * t.nz * 2).buffer);   // (a deck tile's tops come first)
      for (let k = 0; k < t.nz; k++) for (let i = 0; i < t.nx; i++) {
        const v = tops[k * t.nx + i];
        if (v === -32768) continue;
        const x = C.x0 + (t.i0 + i) * C.cell, z = C.z0 + (t.k0 + k) * C.cell, y = v / 100;
        const a = (x - head[0]) * ux + (z - head[1]) * uz, s = -(x - head[0]) * uz + (z - head[1]) * ux;
        if (a < -C.cell + EDGE || a > r.over - EDGE || Math.abs(s) > r.width / 2 - INSET - EDGE) continue;
        if (y > low + LEFT && y <= head[2] + BAND) {
          standing++;
          if (!worst || y > worst[2]) worst = [x, z, y];
        }
      }
    }
    return { name: r.name, standing, worst: worst && `(${worst[0]}, ${worst[1]}) at ${worst[2].toFixed(2)} m, the ramp's floor there ${low.toFixed(2)}` };
  });
}

const tmp = mkdtempSync(join(tmpdir(), 'collision-spec-'));
const node = (args) => {
  try { return { out: execFileSync(process.execPath, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }), code: 0 }; }
  catch (e) { return { out: String(e.stdout || ''), code: e.status ?? 1 }; }
};
let failed = 0, passed = 0;
const check = (name, ok, numbers) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${JSON.stringify(numbers)}`); if (ok) passed++; else failed++; };

try {
  console.log(JSON.stringify({ island: dir }));
  node(['tools/matanui/collisionaudit.mjs', `--dir=${dir}`, `--json=${join(tmp, 'audit.json')}`, '--list=0']);
  const report = JSON.parse(readFileSync(join(tmp, 'audit.json'), 'utf8'));
  const site = (id) => report.sites.find((s) => s.id === id) || { invisible: [] };
  const accepted = (s, c) => ACCEPTED.some((a) => a.site === s.id && c.key === a.key);
  const places = report.sites.flatMap((s) => s.invisible.filter((c) => !accepted(s, c)).map((c) => ({ site: s.id, ...c })));
  const worst = (list) => list.reduce((m, c) => Math.max(m, c.worst ?? Infinity), 0);
  const where = (list) => list.slice().sort((a, b) => (b.worst ?? Infinity) - (a.worst ?? Infinity)).slice(0, 3).map((c) => `${c.site || ''} ${c.key} (${c.at[0].toFixed(1)}, ${c.at[2].toFixed(1)}) feet ${c.at[1].toFixed(1)}: ${(c.worst ?? NaN).toFixed(2)} m`);

  // the places the testers named (the third, the bridge into Ta-Koro, is the new village's own: below)
  const ga = site('ga_koro').invisible.map((c) => ({ site: 'ga_koro', ...c }));
  check(`on Ga-Koro's lily pads and walkways no body is held more than ${NAMED} m short of what is drawn`, worst(ga) <= NAMED, { places: ga.length, worst: where(ga) });
  // (Le-Koro's ground lies 2 to 5 m up; its platforms and bridges 28.7 m, its ramp climbs to them)
  const leUp = site('le_koro').invisible.filter((c) => c.at[1] > 15).map((c) => ({ site: 'le_koro', ...c }));
  check(`on Le-Koro's platforms, bridges and the upper ramp no body is held more than ${NAMED} m short of what is drawn`, worst(leUp) <= NAMED, { places: leUp.length, worst: where(leUp) });

  // the whole island
  check(`round every village and landmark no body is held more than ${NEAR} m short of what is drawn`, worst(places) <= NEAR, { places: places.length, worst: where(places) });
  check(`the whole island has at most ${TOTAL} places where a body is stopped by nothing drawn`, places.length <= TOTAL, { places: places.length, accepted: report.sites.reduce((t, s) => t + s.invisible.filter((c) => accepted(s, c)).length, 0) });

  // and nothing new is shut
  const walk = node(['tools/matanui/walkcheck.mjs', `--dir=${dir}`, '--strict']);
  const bad = walk.out.split('\n').filter((l) => /STOPS|NOT|FELL|LAVA|m of water/.test(l)).map((l) => l.trim().replace(/\s+/g, ' ').slice(0, 160));
  check('every body still walks into every village by its ways, climbs every stair and ramp, and leaves only by its ways out', walk.code === 0, { lines: bad.slice(0, 4) });

  // the villages imported from their own models: the old village is gone from the island (nothing of it drawn, no
  // solid left where nothing is drawn), and each body walks from the way in to every place the model makes look
  // walkable, but those its configuration accepts as out of that body's size, each with why
  const island = JSON.parse(readFileSync(join(dir, 'island.json'), 'utf8'));
  for (const f of readdirSync(join(root, 'tools/villages')).filter((n) => n.endsWith('.json')).sort()) {
    const v = JSON.parse(readFileSync(join(root, 'tools/villages', f), 'utf8'));
    if (!v.walk) continue;
    const old = island.structures.sites.find((s) => s.id === v.id) || {};
    const left = { pieces: (old.pieces || []).length, obstacles: (old.obstacles || []).length, decks: (old.decks || []).length };
    check(`the old ${v.id} is gone from the island: none of its pieces is drawn, none of its solids or floors is left`, left.pieces + left.obstacles + left.decks === 0, left);
    const ramps = rampStretches(join(root, 'assets/world/villages', v.id)), across = ramps.filter((r) => r.standing);
    check(`nothing stands across the head of any of ${v.id}'s ${ramps.length} stairs walked as ramps (their landings' floors and edges lowered under them)`, across.length === 0,
      { across: across.map((r) => `${r.name}: ${r.standing} columns, the highest ${r.worst}`).slice(0, 4) });
    for (const body of v.walk.bodies || ['toaku']) {
      const run = node(['tools/villages/walk.mjs', `tools/villages/${f}`, `--body=${body}`, `--out=${tmp}`]);
      let res = null;
      try { res = JSON.parse(readFileSync(join(tmp, `walk-${v.id}-${body}.json`), 'utf8')); } catch { /* the walk did not finish: FAIL below */ }
      const accepted = new Set((v.walk.accept || []).filter((a) => a.body === body).map((a) => a.name));
      const missed = res ? res.expect.filter((e) => !e.reached && !accepted.has(e.name)) : [];
      // (reached on foot, or by a hop where the configuration has the audit hop: `walk.hop`, every fighter jumps)
      check(`${body} walks${v.walk.hop ? ' (and hops)' : ''} from the way into ${v.id} to every place it looks walkable (${res ? res.expect.length - accepted.size : '?'} places; ${accepted.size} accepted as out of its size)`,
        run.code === 0 && res !== null && missed.length === 0,
        res ? { reached: res.expect.filter((e) => e.reached).length, hopOnly: res.expect.filter((e) => e.reached && e.hop).map((e) => e.name), of: res.expect.length, missed: missed.map((e) => e.name),
          floor: `${res.floors.reached} of ${res.floors.count} (${res.floors.onFoot ?? res.floors.reached} on foot)` } : { code: run.code });
      // and no room behind a door the edits shut is entered, on foot or by a hop (decorative doors stay decorative)
      if ((v.walk.shut || []).length) {
        const entered = res && res.shut ? res.shut.filter((e) => e.entered) : null;
        check(`${body} enters none of the ${v.walk.shut.length} rooms of ${v.id} behind its shut doors, walking or hopping`, entered !== null && entered.length === 0,
          entered ? { entered: entered.map((e) => `${e.name} at ${e.y} m${e.hop ? ' (by a hop)' : ''}`) } : { code: run.code });
      }
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
