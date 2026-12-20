/**
 * THE BENCHMARK (the performance overhaul, phase 0; CONFIG.perf.bench): a fixed route over the island the same on every
 * phone, so two builds, two modes or two phones can be compared by the numbers it gives back.
 *
 * At each stop (`stops`, landmarks or places): the fighter is put there; `settle` s pass (the ground streams in; its
 * frames are kept apart as the stop's "arrive": hitches from streaming show there); the camera then turns once round
 * him over `orbit` s; at the stops marked `run` he then runs forward for `run` s (the ground and props built as he
 * goes). After the route, at the A/B stop, the same fixed view is drawn with one thing turned off at a time (`ab`:
 * the ground cover, the props, the water, the shadow pass, ...), each for `abMeasure` s after `abSettle` s, and the
 * report gives each one's frame time against the base view's.
 *
 * Pure: the game is reached only through `host` (main.js), so the sequencing, the statistics and the report are tested
 * without a page (tests/unit/perf/benchmark.test.mjs). No allocation per frame.
 *
 * host: {
 *   place(stop) -> bool        put the fighter at the stop (false: skipped)
 *   yaw() -> number            the camera's yaw round the fighter now
 *   view(yaw)                  set the camera's yaw (held there)
 *   ab(name, on) -> bool       one A/B switch (false: not available here, skipped)
 *   drew() -> {calls, triangles, shadowCalls, shadowTriangles}   the frame just drawn
 *   gpu() -> ms                the GPU's time for a recent frame, -1 when the browser does not measure it
 * }
 */
import { FrameStats } from './frameStats.js';

const TAU = Math.PI * 2;

/** One measured stretch: frame times and what was drawn. */
function segment(size, stall) {
  return {
    stats: new FrameStats(size, stall),
    calls: 0, callsMax: 0, tris: 0, trisMax: 0, shadowCalls: 0, shadowTris: 0, gpu: 0, gpuN: 0,
    reset() { this.stats.clear(); this.calls = this.callsMax = this.tris = this.trisMax = this.shadowCalls = this.shadowTris = this.gpu = this.gpuN = 0; },
    add(ms, cpu, late, d, gpu) {
      this.stats.add(ms, cpu, late);
      this.calls += d.calls; this.tris += d.triangles; this.shadowCalls += d.shadowCalls; this.shadowTris += d.shadowTriangles;
      if (d.calls > this.callsMax) this.callsMax = d.calls;
      if (d.triangles > this.trisMax) this.trisMax = d.triangles;
      if (gpu >= 0) { this.gpu += gpu; this.gpuN++; }
    },
    /** The stretch's numbers (a plain object: the results). */
    result(extra) {
      const s = this.stats.summary(), n = Math.max(1, s.frames);
      return Object.assign({
        frames: s.frames, seconds: s.seconds, fps: s.fps, mean: s.mean, p50: s.p50, p95: s.p95, p99: s.p99, worst: s.worst,
        stalls: s.stalls, late: s.late, cpu: s.cpu, cpu95: s.cpu95,
        calls: this.calls / n, callsMax: this.callsMax, tris: this.tris / n, trisMax: this.trisMax,
        shadowCalls: this.shadowCalls / n, shadowTris: this.shadowTris / n, gpu: this.gpuN ? this.gpu / this.gpuN : -1,
      }, extra);
    },
  };
}

/**
 * The route as steps: place, settle, orbit, run per stop; then the A/B views.
 * @param {object} B CONFIG.perf.bench
 */
export function benchSteps(B) {
  const steps = [];
  for (const stop of B.stops) {
    steps.push({ kind: 'place', stop });
    steps.push({ kind: 'settle', stop, t: B.settle });
    steps.push({ kind: 'orbit', stop, t: B.orbit });
    if (stop.run) steps.push({ kind: 'run', stop, t: B.run });
  }
  if (B.abStop && B.ab && B.ab.length) {
    steps.push({ kind: 'place', stop: B.abStop, ab: true });
    for (const name of B.ab) {
      steps.push({ kind: 'abOn', stop: B.abStop, name });
      steps.push({ kind: 'settle', stop: B.abStop, t: B.abSettle, name });
      steps.push({ kind: 'measure', stop: B.abStop, t: B.abMeasure, name });
      steps.push({ kind: 'abOff', stop: B.abStop, name });
    }
  }
  return steps;
}

/** The route's length in seconds (the banner; the docs). */
export function benchSeconds(B) {
  let t = 0;
  for (const s of benchSteps(B)) t += s.t || 0;
  return t;
}

/**
 * @param {{cfg:object, host:object, frames?:number, stallMs?:number}} o `cfg`: CONFIG.perf.bench
 */
export function createBenchmark({ cfg, host, frames = 2400, stallMs = 50 }) {
  const steps = benchSteps(cfg);
  const seg = segment(frames, stallMs), arrive = segment(frames, stallMs);
  let i = -1, el = 0, yaw0 = 0, running = false, done = false, placed = true, abOk = true;
  const results = { stops: [], ab: [] };
  let row = null;                         // the current stop's row in results.stops
  const stopName = (s) => s.name || s.place || `${s.x},${s.z}`;

  function enter(k) {
    i = k; el = 0;
    if (i >= steps.length) { running = false; done = true; finishAb(); return; }
    const s = steps[i];
    if (s.kind === 'place') {
      placed = !!host.place(s.stop);
      yaw0 = host.yaw() + (s.stop.yaw || 0);
      if (!s.ab) { row = { name: stopName(s.stop), placed, arrive: null, orbit: null, run: null }; results.stops.push(row); }
      arrive.reset();
      enter(i + 1);
    } else if (s.kind === 'abOn') {
      abOk = placed && host.ab(s.name, true) !== false;
      if (!abOk) host.ab(s.name, false);
      enter(i + 1);
    } else if (s.kind === 'abOff') {
      host.ab(s.name, false);
      enter(i + 1);
    } else {
      if (!placed || (s.name && !abOk)) { enter(i + 1); return; }   // (a stop not reached; a switch not available here)
      seg.reset();
      if (s.kind === 'orbit' || s.kind === 'measure') host.view(yaw0);
    }
  }
  function close(s) {
    if (s.kind === 'settle' && !s.name) row.arrive = arrive.result();
    else if (s.kind === 'orbit') row.orbit = seg.result();
    else if (s.kind === 'run') row.run = seg.result();
    else if (s.kind === 'measure') results.ab.push(seg.result({ name: s.name }));
  }
  function finishAb() {
    const base = results.ab.find((r) => r.name === 'base');
    for (const r of results.ab) r.delta = base ? r.mean - base.mean : 0;
  }

  const api = {
    get running() { return running; },
    get done() { return done; },
    results,
    /** The step under way: {index, count, stop, kind, name} (the banner). */
    get where() { const s = steps[Math.min(i, steps.length - 1)]; return { index: i, count: steps.length, stop: s ? stopName(s.stop) : '', kind: s ? s.kind : '', name: s && s.name ? s.name : '' }; },
    /** Seconds still to go (the banner). */
    get left() { let t = 0; for (let k = Math.max(0, i); k < steps.length; k++) t += steps[k].t || 0; return Math.max(0, t - el); },
    start() { results.stops.length = 0; results.ab.length = 0; row = null; running = true; done = false; enter(0); },
    stop() { if (!running) return; const s = steps[i]; if (s && (s.kind === 'abOn' || s.kind === 'settle' || s.kind === 'measure') && s.name) host.ab(s.name, false); running = false; done = false; },
    /** The input the fighter gets while it runs: `inp` changed in place (forward during a run, nothing otherwise). */
    input(inp) {
      inp.moveX = 0; inp.moveY = running && steps[i] && steps[i].kind === 'run' ? 1 : 0; inp.camDX = 0;
      return inp;
    },
    /**
     * A frame was drawn: `ms` since the last, `cpu` ms of its main-thread work, `late` missed its refresh. Moves the
     * route on (the view set here is the next frame's).
     */
    frame(ms, cpu, late) {
      if (!running) return;
      const s = steps[i];
      const d = host.drew(), g = host.gpu();
      if (s.kind === 'settle' && !s.name) arrive.add(ms, cpu, late, d, g);
      else if (s.kind !== 'settle') seg.add(ms, cpu, late, d, g);
      el += ms / 1000;
      if (s.kind === 'orbit') host.view(yaw0 + TAU * Math.min(1, el / s.t));
      if (el >= s.t) { close(s); enter(i + 1); }
    },
    /**
     * The results as plain text (the share sheet, the clipboard): `meta` lines first (the build, the phone, the mode).
     */
    report(meta = []) {
      const f = (v, d = 1) => (v < 0 ? '-' : v.toFixed(d));      // (a negative reading is none: '-'; a signed delta is printed whole)
      const k = (v) => `${Math.round(v / 1000)}k`;
      const pad = (v, n) => String(v).padEnd(n);
      const line = (name, ph, r) => (r ? `${pad(name, 20)} ${pad(ph, 6)} ${f(r.fps, 0).padStart(4)} ${f(r.mean).padStart(6)} ${f(r.p95, 0).padStart(4)} ${f(r.p99, 0).padStart(4)} ${f(r.worst, 0).padStart(5)} ${String(r.stalls).padStart(3)} ${f(r.cpu).padStart(5)} ${String(Math.round(r.calls)).padStart(4)}/${String(r.callsMax).padStart(3)} ${k(r.tris).padStart(5)}/${k(r.trisMax).padStart(5)} ${String(Math.round(r.shadowCalls)).padStart(3)} ${k(r.shadowTris).padStart(5)} ${f(r.gpu).padStart(5)}` : `${pad(name, 20)} ${pad(ph, 6)} -`);
      const out = [...meta, '',
        `${pad('stop', 20)} ${pad('phase', 6)} ${'fps'.padStart(4)} ${'ms'.padStart(6)} ${'p95'.padStart(4)} ${'p99'.padStart(4)} ${'worst'.padStart(5)} ${'st'.padStart(3)} ${'cpu'.padStart(5)} ${'calls/max'.padStart(8)} ${'tris/max'.padStart(11)} ${'shC'.padStart(3)} ${'shT'.padStart(5)} ${'gpu'.padStart(5)}`];
      for (const r of results.stops) {
        if (!r.placed) { out.push(`${pad(r.name, 20)} not reached`); continue; }
        out.push(line(r.name, 'arrive', r.arrive), line('', 'orbit', r.orbit));
        if (r.run) out.push(line('', 'run', r.run));
      }
      // the whole route's orbits and runs together (the summary line): the worst stop and the stalls
      const all = results.stops.flatMap((r) => [r.orbit, r.run]).filter(Boolean);
      if (all.length) {
        const worst = all.reduce((a, b) => (b.mean > a.mean ? b : a));
        const stalls = all.reduce((n, r) => n + r.stalls, 0) + results.stops.reduce((n, r) => n + (r.arrive ? r.arrive.stalls : 0), 0);
        const name = results.stops.find((r) => r.orbit === worst || r.run === worst).name;
        out.push('', `slowest stretch: ${name} ${f(worst.mean)} ms (${f(worst.fps, 0)} FPS); stalls over ${stallMs} ms on the whole route: ${stalls}`);
      }
      if (results.ab.length) {
        out.push('', `A/B at ${stopName(cfg.abStop)} (fixed view; ms against base: negative is cheaper)`);
        for (const r of results.ab) out.push(`${pad(r.name, 16)} ${f(r.mean).padStart(6)} ms  p95 ${f(r.p95, 0).padStart(3)}  ${(r.delta >= 0 ? '+' : '') + r.delta.toFixed(1)} ms  ${String(Math.round(r.calls)).padStart(4)} calls ${k(r.tris).padStart(5)} tris  gpu ${f(r.gpu)}`);
      }
      return out.join('\n');
    },
    /**
     * The same results as JSON (machine-readable: compare phones and builds with a script; the owner's device runs):
     * `meta` (the header lines, or an object) and every stop's phases as measured.
     */
    json(meta = []) {
      return JSON.stringify({ format: 'bib-bench/1', meta, stallMs, stops: results.stops, ab: results.ab });
    },
  };
  return api;
}
