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
// Section E (added in the recovery report): the pace is the TENTH RUNG of the picture ladder, so recovery gives the
// pace back first. Performance mode on a 90 Hz tablet wants 45 FPS (22.2 ms). If even the smallest picture cannot hold
// 45 FPS, the last rung drops the pace to 30 FPS - and the picture can never come back above the floor, because the
// first step up (10 -> 9) restores the 45 FPS pace, which is late again.
//   node sim-perfmode.mjs <repo>
{
  console.log('\n=== E. Performance mode on a 90 Hz tablet: what the ladder settles at, against a cost model T = F + k*MP ===');
  const tab = { cssW: 1316, cssH: 823, dpr: 1.75 };
  const nonPixelGain = 0.025;
  const model = (F, kk) => (L, t, b) => F * Math.pow(1 - nonPixelGain, Math.min(L.level, 6)) + kk * b.mp;
  for (const [F, kk] of [[14, 60], [10, 45], [25, 68]]) {
    // the cost at each buffer scale, for reading the result
    const costs = [];
    for (const [lvl, sc] of [[0, 1], [7, 0.85], [8, 0.72], [9, 0.6]]) {
      const b = bufferAt(tab, drawRatio(tab, cfg.resolution, sc));
      costs.push(`L${lvl} ${b.w}x${b.h} ${f1(F * Math.pow(1 - nonPixelGain, Math.min(lvl, 6)) + kk * b.mp)} ms`);
    }
    for (const mode of ['performance', 'balanced']) {
      const o = run({ rates: [60, 90], hz: 90, sticky: true, mode, seconds: 400, screen: tab, seed: 41, cost: model(F, kk), jitter: 0.08 });
      const tail = o.frames.filter((f) => f.t / 1000 > 250);
      const s = summarize(tail);
      const ch = o.levelAt.map(([ts, l]) => `${f1(ts)}s:${l}`);
      const lv = {}; o.pm.levels(lv);
      console.log(`F ${F} k ${kk} (${costs.join(', ')}) | 90 Hz ${mode}: ${ch.length - 1} level changes, first 14 ${ch.slice(0, 14).join(' ')} | last 250-400 s: level ${tail[tail.length - 1].level}, buffer ${tail[tail.length - 1].w}x${tail[tail.length - 1].h}, interval mean ${f1(s.mean)} ms ${f1(s.fps)} fps late ${(s.late * 100).toFixed(0)}%`);
    }
  }
}
