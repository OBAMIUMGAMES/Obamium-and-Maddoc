// MATA NUI - regression check: no invisible walls round what is built on the island, and every body still walks
// every way (post-alpha device test, issue 3: invisible walls at Ga-Koro's lily pads and walkways, on the bridge
// into Ta-Koro, on Le-Koro's platforms and bridges; design/mata-nui/MATA_NUI_POST_ALPHA_FIXES.md).
//
//   node tests/integration/world/collision.spec.mjs [--dir=assets/world/matanui]
//
// Runs the island's two checks on the island as exported (or on another export, --dir), without a browser:
//   tools/matanui/collisionaudit.mjs  every place round every village and landmark where a body of each size
//                                     (villager to Dreadnought) is stopped, set against what is drawn there
//   tools/matanui/walkcheck.mjs       every body walks in by every way, climbs every stair and ramp, and leaves
//                                     only by the ways out
// Each check prints one line, its scenario and expected result in plain words, PASS or FAIL, and its numbers.
// Exit code 1 on any FAIL. It writes one file to the system's temporary folder and removes it.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
  // one corner of a wall's foot in Ta-Koro, on ground that slopes: the foot's flare is drawn just under a knee over a
  // villager's feet there, so the ruler (0.35 m reads as touching) finds the stone 0.36 m off (0.60.0)
  { site: 'ta_koro', at: [917.2, 71.3], within: 0.4, why: 'the flare of a wall\'s foot, 1 cm past the ruler' },
];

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
  const accepted = (s, c) => ACCEPTED.some((a) => a.site === s.id && (a.key ? c.key === a.key : Math.hypot(c.at[0] - a.at[0], c.at[2] - a.at[1]) < 1 && (c.worst ?? Infinity) <= a.within));
  const places = report.sites.flatMap((s) => s.invisible.filter((c) => !accepted(s, c)).map((c) => ({ site: s.id, ...c })));
  const worst = (list) => list.reduce((m, c) => Math.max(m, c.worst ?? Infinity), 0);
  const where = (list) => list.slice().sort((a, b) => (b.worst ?? Infinity) - (a.worst ?? Infinity)).slice(0, 3).map((c) => `${c.site || ''} ${c.key} (${c.at[0].toFixed(1)}, ${c.at[2].toFixed(1)}) feet ${c.at[1].toFixed(1)}: ${(c.worst ?? NaN).toFixed(2)} m`);

  // the three places the testers named
  const ta = site('ta_koro').invisible.filter((c) => !accepted({ id: 'ta_koro' }, c));
  check('crossing the bridge into Ta-Koro nothing undrawn stops a body', ta.length === 0, { places: ta.length, worst: where(ta) });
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
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
