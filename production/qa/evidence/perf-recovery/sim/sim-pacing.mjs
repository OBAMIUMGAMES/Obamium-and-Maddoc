// Pacing and quality-ladder simulation with the game's REAL modules (src/js/perf/*), a model of the display and of
// the pipeline's back-pressure, and a model of the frame's true cost. Nothing here is a device measurement: it shows
// the MECHANICS (what the pacer and the ladder do with a given true cost), not the tablet's milliseconds.
//
// Model: the display delivers a requestAnimationFrame callback at every vsync, but only when the previous frame's
// work is done (the browser withholds the next BeginFrame while the GPU/compositor is behind: back-pressure). A frame
// that runs at time t with true cost T lets the next callback arrive at the first vsync >= t + T.
//
// Usage: node sim-pacing.mjs <repo> [section]
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const repo = process.argv[2] || '/home/user/Obamium-and-Maddoc';
const only = process.argv[3] || 'all';
const imp = (p) => import(pathToFileURL(path.join(repo, p)).href);
const { createPerfManager } = await imp('src/js/perf/perfManager.js');
const { FramePacer, paceRate } = await imp('src/js/perf/pacer.js');
const { drawRatio, bufferAt } = await imp('src/js/perf/resolution.js');
const { CONFIG } = await imp('src/js/config.js');
const cfg = CONFIG.perf;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))]; };
const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);

/** A fake Android host: the panel's modes, the one the system keeps (`sticky`: ignores the game's request). */
function host({ rates, hz, sticky = false }) {
  const h = { asked: [], hz };
  return Object.assign(h, {
    available: true, refreshRates: () => rates, refreshRate: () => h.hz,
    setFrameRate: (r) => { h.asked.push(r); if (!sticky) h.hz = r; return true; },
    thermalStatus: () => 0, thermalHeadroom: () => 0.2, batteryTemp: () => 33,
  });
}

/**
 * Run the frame loop for `seconds` of simulated time.
 * @param {object} o display `rates`/`hz`/`sticky`; `mode`; `cost(L, t)` true cost (ms) of a frame at levels L and time t;
 *   `jitter` (relative sigma), `stallRate` (per second) and `stallMs`; `seed`; `ladder` (false: levels held at 0);
 *   `screen` (css size, dpr); `startLevel`
 */
function run(o) {
  const r = rng(o.seed || 1);
  const h = host({ rates: o.rates, hz: o.hz, sticky: !!o.sticky });
  const pm = createPerfManager({ cfg, bridge: h, store: null });
  if (o.mode) pm.setMode(o.mode);
  pm.ladder.grace(0); pm.ladder._grace = 0;
  if (o.startLevel) pm.ladder.level = o.startLevel;
  const lv = {};
  const screen = o.screen || { cssW: 1316, cssH: 823, dpr: 1.75 };
  const V = () => 1000 / h.hz;                  // the real display's vsync
  let t = 0, nextAllowed = 0, lastDrawn = 0;
  const frames = [];                             // {t, ms, late, level, T, mp}
  const levelAt = [];                            // [time, level] on each change
  let lastLevel = pm.ladder.level;
  levelAt.push([0, lastLevel]);
  const end = o.seconds * 1000;
  let k = 0, vs0 = 0;
  while (t < end) {
    // the next vsync of the display as it is now (the rate can change when the game asks for one)
    k++; t = vs0 + k * V();
    if (t < nextAllowed - 1e-9) continue;       // back-pressure: no callback while the previous frame is unfinished
    if (!pm.tick(t)) continue;                  // paced: not this refresh
    const ms = lastDrawn ? t - lastDrawn : 0;
    lastDrawn = t;
    if (ms > 0) pm.pollThermal(ms / 1000);          // (main.js: every drawn frame, with the clock's delta; reads the refresh rate every 5 s)
    pm.levels(lv);
    const L = { ...lv };
    const b = bufferAt(screen, drawRatio(screen, cfg.resolution, L.scale));
    let T = o.cost(L, t / 1000, b);
    if (o.jitter) T *= Math.exp(o.jitter * gauss(r) - 0.5 * o.jitter * o.jitter);
    if (o.stallRate && r() < o.stallRate * (T + V()) / 1000) T += o.stallMs;
    nextAllowed = t + T;
    if (ms > 0 && (o.ladder !== false)) {
      const late = pm.frameDone(ms);
      if (pm.ladder.level !== lastLevel) { lastLevel = pm.ladder.level; levelAt.push([t / 1000, lastLevel]); }
      if (ms > 0) frames.push({ t, ms, late, level: L.level, T, mp: b.mp, w: b.w, h: b.h });
    } else if (ms > 0) frames.push({ t, ms, late: ms > pm.pacer.interval + pm.pacer.vsync * 0.5, level: L.level, T, mp: b.mp, w: b.w, h: b.h });
  }
  return { frames, levelAt, pm, h };
}

const summarize = (fr) => {
  const iv = fr.map((f) => f.ms);
  const sum = iv.reduce((a, b) => a + b, 0);
  return { n: iv.length, fps: iv.length * 1000 / sum, mean: sum / iv.length, p50: pct(iv, 0.5), p95: pct(iv, 0.95), worst: Math.max(...iv), late: fr.filter((f) => f.late).length / fr.length };
};

// ------------------------------------------------------------------------------------------------------------
// Section A: the pacer alone: what interval a constant true cost T gives, at each display rate and pace
if (only === 'all' || only === 'A') {
  console.log('\n=== A. Observed interval for a CONSTANT true cost T (ladder held), per display rate and mode ===');
  console.log('pace = the pacer\'s interval; "late" = the game\'s own rule: interval > pace + half a vsync (what the ladder counts).');
  for (const H of [60, 90, 120]) {
    for (const mode of ['battery', 'balanced', 'performance']) {
      const rates = [60, H].filter((v, i, a) => a.indexOf(v) === i);
      const probe = run({ rates, hz: H, sticky: true, mode, seconds: 4, cost: () => 5, ladder: false, seed: 3 });
      const pace = probe.pm.pacer.interval;
      const rows = [];
      for (const T of [10, 16, 20, 25, 28, 30, 32, 34, 36, 38, 40, 45, 55, 70, 100]) {
        const o = run({ rates, hz: H, sticky: true, mode, seconds: 20, cost: () => T, ladder: false, seed: 5 });
        const s = summarize(o.frames);
        rows.push(`T=${String(T).padStart(3)}: ${f1(s.mean).padStart(5)} ms ${f1(s.fps).padStart(5)} fps late ${(s.late * 100).toFixed(0).padStart(3)}%`);
      }
      console.log(`\n${H} Hz panel, mode ${mode}: pacer ${f1(1000 / pace)} fps (interval ${f1(pace)} ms, vsync ${f1(1000 / H)} ms, every ${probe.pm.pacer.every})`);
      for (let i = 0; i < rows.length; i += 3) console.log('  ' + rows.slice(i, i + 3).join('   |   '));
    }
  }
}

// ------------------------------------------------------------------------------------------------------------
// Section B: what the owner's numbers say about the true cost at 60 / 90 Hz (jitter and a stall tail)
if (only === 'all' || only === 'B') {
  console.log('\n=== B. Which constant-cost-plus-noise models reproduce the owner\'s numbers (mean 40.3-42.5 ms, 24-25 FPS)? ===');
  console.log('(each row: the display, the true mean cost, relative jitter; observed interval mean / p95 / worst; ladder held)');
  for (const H of [60, 90]) {
    for (const mean of [26, 28, 30, 32, 34, 36, 38, 40]) {
      for (const jit of [0.10, 0.25]) {
        const o = run({ rates: [60, H], hz: H, sticky: true, mode: 'balanced', seconds: 60, cost: () => mean, jitter: jit, ladder: false, seed: 11 });
        const s = summarize(o.frames);
        const hit = s.mean >= 38 && s.mean <= 45 ? '  <-- inside the owner\'s 40.3-42.5 mean band (+-)' : '';
        console.log(`${H} Hz  true mean ${String(mean).padStart(2)} ms  jitter ${(jit * 100).toFixed(0)}%:  interval mean ${f1(s.mean)}  p50 ${f1(s.p50)}  p95 ${f1(s.p95)}  worst ${f1(s.worst)}  fps ${f1(s.fps)}  late ${(s.late * 100).toFixed(0)}%${hit}`);
      }
    }
  }
}

// ------------------------------------------------------------------------------------------------------------
// Section C: the ladder against a device model (T = F + k*MP, the two-point fit), heavy scene then a light one
if (only === 'all' || only === 'C') {
  console.log('\n=== C. The ladder\'s trajectory against a two-point device model ===');
  const tab = { cssW: 1316, cssH: 823, dpr: 1.75 };
  const nonPixelGain = 0.025;     // each of the six non-pixel rungs takes 2.5 % off the FIXED part (a guess; marked as such)
  const model = (F, kk, light) => (L, t, b) => {
    const rungs = Math.min(L.level, 6);
    const fixed = F * Math.pow(1 - nonPixelGain, rungs) * (light && t > light.t0 ? light.f : 1);
    const pix = kk * b.mp * (light && t > light.t0 ? light.f : 1);
    return fixed + pix;
  };
  for (const [name, F, kk] of [['fit-low-k  (F 25, k 68)', 25, 68], ['fit-high-k (F 13, k 117)', 13, 117]]) {
    for (const H of [60, 90]) {
      for (const stalls of [0, 0.3]) {
        const o = run({
          rates: [60, H], hz: H, sticky: true, mode: 'balanced', seconds: 300, screen: tab, seed: 21,
          cost: model(F, kk, { t0: 60, f: 0.35 }),          // at 60 s the player leaves the heavy scene for one 35 % as costly
          jitter: 0.10, stallRate: stalls, stallMs: 70,
        });
        const first = o.levelAt.filter(([, l]) => l >= 1).slice(0, 12).map(([ts, l]) => `${f1(ts)}s:${l}`).join(' ');
        const reached10 = o.levelAt.find(([, l]) => l === 10);
        const back = o.levelAt.filter(([ts, l]) => ts > 60 && l === 0)[0];
        const heavy = summarize(o.frames.filter((f) => f.t / 1000 > 20 && f.t / 1000 < 60));
        const after = summarize(o.frames.filter((f) => f.t / 1000 > 200));
        console.log(`\n${name}, ${H} Hz, stalls ${stalls}/s: levels (time:level) ${first}`);
        console.log(`  reached 10/10 at ${reached10 ? f1(reached10[0]) + ' s' : 'never'}; back to 0 at ${back ? f1(back[0]) + ' s (' + f1(back[0] - 60) + ' s after the light scene began)' : 'never within 300 s'}; steps ${o.levelAt.length - 1}`);
        console.log(`  heavy scene (20-60 s): interval mean ${f1(heavy.mean)} ms ${f1(heavy.fps)} fps p95 ${f1(heavy.p95)} late ${(heavy.late * 100).toFixed(0)}%   |   light scene (200-300 s): mean ${f1(after.mean)} ms ${f1(after.fps)} fps late ${(after.late * 100).toFixed(0)}% at level ${o.frames[o.frames.length - 1].level}, buffer ${o.frames[o.frames.length - 1].w}x${o.frames[o.frames.length - 1].h}`);
      }
    }
  }
}

// ------------------------------------------------------------------------------------------------------------
// Section D: recovery with a small stall rate in a LIGHT scene (does the ladder ever give the quality back?)
if (only === 'all' || only === 'D') {
  console.log('\n=== D. Recovery in a light scene (true cost 18 ms at full quality) after starting at 10/10, with stalls ===');
  const tab = { cssW: 1316, cssH: 823, dpr: 1.75 };
  for (const H of [60, 120]) {
    for (const stallRate of [0, 0.05, 0.1, 0.2, 0.5, 1.0]) {
      const o = run({ rates: [60, H], hz: H, sticky: true, mode: 'balanced', seconds: 600, screen: tab, seed: 31, startLevel: 10, cost: () => 18, jitter: 0.05, stallRate, stallMs: 60 });
      const first0 = o.levelAt.find(([ts, l]) => ts > 0 && l === 0);
      const minL = Math.min(...o.levelAt.map(([, l]) => l));
      const stepsUp = o.levelAt.slice(1).filter((x, i) => x[1] < o.levelAt[i][1]).length;
      const stepsDown = o.levelAt.slice(1).filter((x, i) => x[1] > o.levelAt[i][1]).length;
      const lastL = o.frames[o.frames.length - 1].level;
      console.log(`${String(H).padStart(3)} Hz, one 60 ms stall per ${stallRate ? (1 / stallRate).toFixed(1) : '-'} s: back to 0 at ${first0 ? f1(first0[0]) + ' s' : 'never in 600 s'}; lowest level reached ${minL}; level at 600 s ${lastL}; steps up ${stepsUp}, down ${stepsDown}`);
    }
  }
}
