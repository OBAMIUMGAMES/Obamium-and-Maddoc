/**
 * THE PERFORMANCE MANAGER (the performance overhaul; CONFIG.perf): the player's mode, the frame rate it paces to, the
 * phone's temperature, and the quality ladder, in one place the frame loop asks once a frame.
 *
 * Modes (CONFIG.perf.modes):
 *   battery      30 FPS: the coolest; the display asked for 60 Hz.
 *   balanced     40 FPS where it paces evenly (a 120 Hz display: every 3rd refresh), else the nearest even rate
 *                below (30 on a 60 Hz display; 45 is above 40 and not taken).
 *   performance  60 FPS.
 *
 * Temperature (Android, through the host bridge): from THERMAL_STATUS_MODERATE the frame rate is held at the balanced
 * rate at most, from SEVERE at 30; a cap is lifted only after the status has stayed lower for `thermal.release` s.
 * The forecast headroom (getThermalHeadroom, 1.0 = throttling) counts the same from `thermal.headroom` thresholds.
 *
 * The ladder (qualityLadder.js) steps quality down and up from late frames; its last rung lowers the frame rate one
 * mode. Everything the rungs change is read through `levels()` by whoever applies it.
 *
 * Pure: no DOM, no clock; the host bridge is injected (tests/unit/perf/perf-manager.test.mjs).
 */
import { FramePacer, paceRate } from './pacer.js';
import { QualityLadder, RUNGS } from './qualityLadder.js';
import { startRung } from './deviceClass.js';

/** The modes, in order of cost. */
export const MODES = ['battery', 'balanced', 'performance'];

/**
 * @param {{cfg:object, bridge?:object|null, store?:Storage|null}} o `cfg`: CONFIG.perf; `bridge`: device.js
 *   createDeviceBridge() (or null in a browser); `store`: where the chosen mode is kept
 */
export function createPerfManager({ cfg, bridge = null, store = null, deviceClass = null }) {
  const pacer = new FramePacer();
  const key = cfg.storeKey || 'bib.perfMode', levelKey = `${key}.level`;
  // where the ladder starts: the rung last held steady on this phone (stored), else the device class's guess
  // (perf/deviceClass.js); without a class, the top, as before
  let stored = null;
  try { const v = store && store.getItem(levelKey); if (v !== null && v !== undefined && v !== '') stored = Number(v); } catch (_) { /* storage unavailable */ }
  const ladder = new QualityLadder(cfg.ladder, RUNGS.length, deviceClass ? startRung(deviceClass, stored) : 0);
  let savedLevel = stored, steadyFor = cfg.steadySave || 60;
  let mode = cfg.defaultMode;
  try { const m = store && store.getItem(key); if (MODES.includes(m)) mode = m; } catch (_) { /* storage unavailable */ }
  let thermal = { status: -1, headroom: -1, temp: -1, cap: 0, coolFor: 0, pollT: 0 };
  let benchmark = false;           // uncapped and frozen at full quality while the benchmark measures
  let hostRates = [];              // the display's refresh rates the host offers
  let target = 60;                 // the frame rate asked of the pacer

  if (bridge && bridge.available) {
    hostRates = bridge.refreshRates() || [];
    const hz = bridge.refreshRate();
    if (hz > 0) pacer.setHostRate(hz);
  }

  /** The rate a mode wants (before the display's divisors). */
  const wantOf = (m) => cfg.modes[m].fps;

  /** The display rate to ask the host for in mode m: a rate the wanted frame rate divides evenly, the lowest such. */
  function displayRateFor(m) {
    const want = wantOf(m);
    let best = 0;
    for (const hz of hostRates) {
      const r = paceRate(hz, want);
      if (Math.abs(r.fps - want) < 0.5 && (!best || hz < best)) best = hz;
    }
    return best || (hostRates.includes(60) ? 60 : 0);
  }

  // the mode the frame rate follows now: the player's, lowered by heat and by the ladder's last rung
  function effectiveMode() {
    let i = MODES.indexOf(mode);
    if (thermal.cap) i = Math.min(i, thermal.cap - 1);
    if (ladder.has('framerate')) i = Math.max(0, i - 1);
    return MODES[i];
  }

  function apply() {
    if (benchmark) { pacer.setTarget(0); target = pacer.fps; return; }
    const m = effectiveMode();
    if (bridge && bridge.available) {
      const hz = displayRateFor(m);
      if (hz && Math.abs(hz - pacer.refreshRate) > 0.5) {
        bridge.setFrameRate(hz);
        pacer.setHostRate(hz);   // (the host may refuse; refreshRate() is read again on the next thermal poll)
      }
    }
    target = wantOf(m);
    pacer.setTarget(target);
  }
  apply();

  const api = {
    pacer, ladder,
    /** The player's mode. */
    get mode() { return mode; },
    /** The mode the frame rate follows now (the player's, lowered by heat or the ladder). */
    get effectiveMode() { return effectiveMode(); },
    /** The frame rate paced to now. */
    get fps() { return pacer.fps; },
    get thermal() { return thermal; },
    get benchmark() { return benchmark; },
    /** The device class it was given (perf/deviceClass.js), null without one. */
    get deviceClass() { return deviceClass; },
    /** Choose a mode (remembered). */
    setMode(m) {
      if (!MODES.includes(m)) return mode;
      mode = m;
      try { if (store) store.setItem(key, m); } catch (_) { /* storage unavailable */ }
      ladder.reset();
      apply();
      return mode;
    },
    /** The next mode in turn (the pause menu's button). */
    cycleMode() { return api.setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]); },
    /** The benchmark: every refresh, full quality, the ladder held; off again restores the mode. */
    setBenchmark(on) { benchmark = !!on; ladder.frozen = benchmark; if (benchmark) ladder.level = 0; ladder.grace(); apply(); },
    /** Ignore the frames of the next while (a teleport, entering the world, the page coming back). */
    grace(s) { ladder.grace(s); pacer.reset(); },
    /**
     * A requestAnimationFrame callback at `now` (ms): whether to run a frame.
     */
    tick(now) { return pacer.tick(now); },
    /**
     * A frame was drawn: `ms` since the last one drawn. Returns whether it was late. Steps the ladder.
     */
    frameDone(ms) {
      const late = ms > pacer.interval + pacer.vsync * 0.5;
      const before = ladder.has('framerate');
      if (ladder.frame(ms / 1000, late) && ladder.has('framerate') !== before) apply();
      // a rung held `steadySave` s without a change is this phone's: the next session starts there (not while the
      // benchmark holds the ladder at the top, and not the framerate rung, which belongs to the mode)
      if (!benchmark && ladder.level !== savedLevel && ladder.t - ladder.lastChange >= steadyFor && ladder.level < RUNGS.length) {
        savedLevel = ladder.level;
        try { if (store) store.setItem(levelKey, String(savedLevel)); } catch (_) { /* storage unavailable */ }
      }
      return late;
    },
    /**
     * Read the temperature (every `thermal.poll` s of real time; `dt` s since the last call), and cap the frame rate.
     * Returns whether the cap changed.
     */
    pollThermal(dt) {
      const T = cfg.thermal;
      thermal.pollT -= dt;
      if (thermal.pollT > 0 || !bridge || !bridge.available) return false;
      thermal.pollT = T.poll;
      // (-1 is no reading, not cool: Android answers the headroom with NaN when asked again within a second, and an
      // older phone has no status; the last reading stands until a new one comes)
      const st = bridge.thermalStatus(), hr = bridge.thermalHeadroom(T.forecast), tc = bridge.batteryTemp();
      if (st >= 0) thermal.status = st;
      if (hr >= 0) thermal.headroom = hr;
      if (tc >= 0) thermal.temp = tc;
      const hz = bridge.refreshRate();
      if (hz > 0 && Math.abs(hz - pacer.refreshRate) > 0.5) pacer.setHostRate(hz);
      return api.heat(thermal.status, thermal.headroom, T.poll);
    },
    /**
     * The phone's thermal state (`status`: PowerManager.THERMAL_STATUS_*, -1 unknown; `headroom`: the forecast, -1
     * unknown), `dt` s after the last: sets or lifts the frame-rate cap. Returns whether the cap changed.
     */
    heat(status, headroom, dt) {
      const T = cfg.thermal;
      let want = 0;                                   // 0: no cap; 1: battery; 2: balanced
      if (status >= T.severe || (headroom >= 0 && headroom >= T.headroom[1])) want = 1;
      else if (status >= T.moderate || (headroom >= 0 && headroom >= T.headroom[0])) want = 2;
      const was = thermal.cap;
      if (want && (!thermal.cap || want < thermal.cap)) { thermal.cap = want; thermal.coolFor = 0; }
      else if (thermal.cap && (!want || want > thermal.cap)) {
        thermal.coolFor += dt;
        if (thermal.coolFor >= T.release) { thermal.cap = want; thermal.coolFor = 0; }
      } else thermal.coolFor = 0;
      if (thermal.cap !== was) { ladder.grace(); apply(); return true; }
      return false;
    },
    /**
     * What the quality rungs in force change, for whoever applies them (main.js, the island).
     * Keys: shadowEvery (redraw the shadow map every n frames), vegetation (0..1 reach of grass and small plants),
     * effects (0..1 share of optional effects), lod (0..1 scale of the finest props' distance), falls (0..1 of the
     * falls' particles), shader (0..1 of the terrain and water detail), pixelRatio (the cap), q (the island's cover
     * and detail quality, 0.55..1).
     */
    levels(out = {}) {
      // (the effective mode's floor: rungs always on in it; its pixel-ratio cap)
      const M = cfg.modes[effectiveMode()], floor = M.floor || 0;
      const L = cfg.levels, has = (n) => ladder.has(n) || RUNGS.indexOf(n) < floor;
      out.level = ladder.level; out.rungs = RUNGS.length;
      out.shadowEvery = has('shadows') ? L.shadowEvery : 1;
      out.vegetation = has('vegetation') ? L.vegetation : 1;
      out.effects = has('effects') ? L.effects : 1;
      out.lod = has('lod') ? L.lod : 1;
      out.falls = has('falls') ? L.falls : 1;
      out.shader = has('shader') ? L.shader : 1;
      out.pixelRatio = Math.min(has('resolution2') ? L.pixelRatio[1] : has('resolution') ? L.pixelRatio[0] : cfg.pixelRatio, M.pixelRatio || Infinity);
      // (the island's own quality: the cover's reach follows the vegetation rung, the ground's detail the shader rung)
      out.q = Math.min(out.vegetation, has('shader') ? L.qShader : 1);
      return out;
    },
  };
  return api;
}
