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
 * Diagnostics (the diag build's panel and console; production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md §3.2):
 * `setForcedPace` paces a chosen rate in place of the mode's, and `freezeAt` holds the ladder at a chosen rung. Neither
 * is called in play: with them unused every path below is today's.
 *
 * Pure: no DOM, no clock; the host bridge is injected (tests/unit/perf/perf-manager.test.mjs,
 * perf-manager-diag.test.mjs).
 */
import { FramePacer, paceRate } from './pacer.js';
import { QualityLadder, RUNGS } from './qualityLadder.js';

/** The modes, in order of cost. */
export const MODES = ['battery', 'balanced', 'performance'];

/**
 * @param {{cfg:object, bridge?:object|null, store?:Storage|null}} o `cfg`: CONFIG.perf; `bridge`: device.js
 *   createDeviceBridge() (or null in a browser); `store`: where the chosen mode is kept
 */
export function createPerfManager({ cfg, bridge = null, store = null }) {
  const pacer = new FramePacer();
  const ladder = new QualityLadder(cfg.ladder);
  const key = cfg.storeKey || 'bib.perfMode';
  let mode = cfg.defaultMode;
  try { const m = store && store.getItem(key); if (MODES.includes(m)) mode = m; } catch (_) { /* storage unavailable */ }
  let thermal = { status: -1, headroom: -1, temp: -1, cap: 0, coolFor: 0, pollT: 0 };
  let benchmark = false;           // uncapped and frozen at full quality while the benchmark measures
  let hostRates = [];              // the display's refresh rates the host offers
  let target = 60;                 // the frame rate asked of the pacer
  let forced = 0;                  // the diagnostic pace (setForcedPace): 0 none; n FPS; 'max' every refresh
  let held = null, heldFrom = 0;   // the diagnostic freeze (freezeAt): the rung held, and the level before the hold

  if (bridge && bridge.available) {
    hostRates = bridge.refreshRates() || [];
    const hz = bridge.refreshRate();
    if (hz > 0) pacer.setHostRate(hz);
  }

  /** The rate a mode wants (before the display's divisors). */
  const wantOf = (m) => cfg.modes[m].fps;

  /**
   * The display rate to ask the host for to pace `want` FPS: the lowest offered rate that `want` divides evenly; else
   * 60 Hz where it is offered; else 0 (leave the display as it is).
   */
  function displayRateForFps(want) {
    let best = 0;
    for (const hz of hostRates) {
      const r = paceRate(hz, want);
      if (Math.abs(r.fps - want) < 0.5 && (!best || hz < best)) best = hz;
    }
    return best || (hostRates.includes(60) ? 60 : 0);
  }
  /** The display rate to ask the host for in mode m: a rate the wanted frame rate divides evenly, the lowest such. */
  const displayRateFor = (m) => displayRateForFps(wantOf(m));

  // the mode the frame rate follows now: the player's, lowered by heat and by the ladder's last rung
  function effectiveMode() {
    let i = MODES.indexOf(mode);
    if (thermal.cap) i = Math.min(i, thermal.cap - 1);
    if (ladder.has('framerate')) i = Math.max(0, i - 1);
    return MODES[i];
  }

  // the diagnostic pace: `forced` FPS on whole refreshes, or every refresh at the display's highest rate ('max'). A
  // thermal cap still wins when lower; the ladder's last rung does not (the owner chose this pace)
  function applyForced() {
    const cap = thermal.cap ? wantOf(MODES[thermal.cap - 1]) : 0;
    let want = forced === 'max' ? 0 : forced;
    if (cap && (!want || cap < want)) want = cap;
    let hz = 0;
    if (want) hz = displayRateForFps(want);
    else for (const r of hostRates) if (r > hz) hz = r;
    if (bridge && bridge.available && hz && Math.abs(hz - pacer.refreshRate) > 0.5) {
      bridge.setFrameRate(hz);
      pacer.setHostRate(hz);   // (the host may refuse: paceRate then gives the nearest even rate, 18 for 20 on 90 Hz)
    }
    pacer.setTarget(want);
    target = want || pacer.fps;
  }

  function apply() {
    if (benchmark) { pacer.setTarget(0); target = pacer.fps; return; }
    if (forced) { applyForced(); return; }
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
    /** Choose a mode (remembered). */
    setMode(m) {
      if (!MODES.includes(m)) return mode;
      mode = m;
      try { if (store) store.setItem(key, m); } catch (_) { /* storage unavailable */ }
      ladder.reset();
      if (held !== null) { heldFrom = 0; if (!benchmark) ladder.level = held; }   // (a diagnostic freeze outlasts the change)
      apply();
      return mode;
    },
    /** The next mode in turn (the pause menu's button). */
    cycleMode() { return api.setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]); },
    /**
     * The benchmark: every refresh, full quality, the ladder held; off again restores the mode. It works on top of a
     * diagnostic freeze and gives the frozen rung back when it ends.
     */
    setBenchmark(on) {
      benchmark = !!on;
      ladder.frozen = benchmark || held !== null;
      if (benchmark) ladder.level = 0; else if (held !== null) ladder.level = held;
      ladder.grace(); apply();
    },
    /**
     * Diagnostic pace (CONFIG.perf.diag.paces). 0 releases it. n > 0 paces n FPS on whole refreshes, asking the display
     * for the lowest rate that n divides (60 Hz for 20). 'max' paces every refresh, with the display at its highest, as
     * the benchmark does. A thermal cap still wins when lower. Returns the pace now in force.
     * @example pm.setForcedPace(20);   // 20 FPS = every 3rd refresh of 60 Hz; on a 90 Hz-only panel 18 (every 5th)
     * @example pm.setForcedPace(0);    // the mode's own pace, display request and target, exactly as before
     */
    setForcedPace(fps) {
      forced = fps === 'max' ? 'max' : typeof fps === 'number' && Number.isFinite(fps) && fps > 0 ? fps : 0;
      apply();
      return forced;
    },
    /**
     * Diagnostic freeze: hold the ladder at rung n (0..RUNGS.length, clamped) until freezeAt(null). The release brings
     * back the level from before the freeze, unfrozen, with a grace. A second freeze moves the hold and keeps that
     * level. The benchmark's own hold (setBenchmark) works on top of it. Something that is not a number leaves the hold
     * as it is. Returns the rung held, or null.
     * @example pm.freezeAt(10); applyLevels();   // the owner's last rung, held
     * @example pm.freezeAt(null); applyLevels(); // back to the level from before, free
     */
    freezeAt(n) {
      if (n === null || n === undefined) {
        if (held === null) return null;
        held = null;
        ladder.frozen = benchmark;
        if (!benchmark) ladder.level = heldFrom;
        ladder.grace();
        apply();
        return null;
      }
      if (typeof n !== 'number' || !Number.isFinite(n)) return held;
      if (held === null) heldFrom = ladder.level;
      held = Math.max(0, Math.min(RUNGS.length, Math.round(n)));
      ladder.frozen = true;
      if (!benchmark) ladder.level = held;
      apply();
      return held;
    },
    /** The diagnostic pace in force: 0 (none), n FPS or 'max' (setForcedPace). */
    get forcedPace() { return forced; },
    /** The rung the ladder is held at for diagnosis, or null (freezeAt). */
    get heldAt() { return held; },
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
      if (ladder.frame(ms / 1000, late, pacer.interval / 1000) && ladder.has('framerate') !== before) apply();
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
     * effects (0..1 share of optional effects), lod (0..1 scale of the finest props' and the villages' level
     * distances), falls (0..1 of the falls' particles), shader (0..1 of the terrain and water detail), scale (the
     * drawing buffer's sides against full quality: perf/resolution.js drawRatio), q (the island's cover and detail
     * quality, 0.55..1).
     */
    levels(out = {}) {
      // (the effective mode's floor: rungs always on in it; its cap on the drawing buffer's scale. Neither while the
      // benchmark measures: it measures full quality in any mode)
      const M = benchmark ? {} : cfg.modes[effectiveMode()], floor = M.floor || 0;
      const L = cfg.levels, has = (n) => ladder.has(n) || RUNGS.indexOf(n) < floor;
      out.level = ladder.level; out.rungs = RUNGS.length;
      out.shadowEvery = has('shadows') ? L.shadowEvery : 1;
      out.vegetation = has('vegetation') ? L.vegetation : 1;
      out.effects = has('effects') ? L.effects : 1;
      out.lod = has('lod') ? L.lod : 1;
      out.falls = has('falls') ? L.falls : 1;
      out.shader = has('shader') ? L.shader : 1;
      out.aniso = has('shader') ? L.aniso || 0 : 0;   // (the most any texture is filtered anisotropically; 0: as uploaded)
      const S = L.scale;
      out.scale = Math.min(has('resolution3') ? S[2] : has('resolution2') ? S[1] : has('resolution') ? S[0] : 1, M.scale || 1);
      // (the island's own quality: the cover's reach follows the vegetation rung, the ground's detail the shader rung)
      out.q = Math.min(out.vegetation, has('shader') ? L.qShader : 1);
      return out;
    },
  };
  return api;
}
