/**
 * FRAME-RATE INDEPENDENCE. The performance manager paces the game at 30, 40 or 60 FPS (CONFIG.perf.modes) and each
 * frame steps the game once with that frame's time (1/30, 1/40 or 1/60 s). The game was written and tuned at a fixed
 * 60 Hz step, and some of its rules are per frame (a speed x 0.85 each frame, a counter of frames, the semi-implicit
 * Euler step's lag behind the true parabola). These helpers restate such a rule per `CONFIG.timestep.ref` s of time
 * (the 60 Hz frame) so that:
 *  - at a step of exactly one 60 Hz frame it gives what the per-frame rule gave, bit for bit (the owner's combat and
 *    the tests' fixed-step traces are unchanged);
 *  - at any other step it gives the same behaviour as a function of real time.
 *
 * A "frame" is a REAL 1/60 s. A hit-stop or a slow motion slows the game's clock (the fighters get dt x 0.05), yet the
 * per-frame rules ran once per drawn frame all the same: at 60 FPS a fighter sliding under a hit-stop still lost 15%
 * of his speed each frame. So `frames(dt)` counts the real 60 Hz frames a step stands for: dt / ref, or - for the
 * slowed step of this frame, which `setFrameClock(gameDt, realDt)` names - realDt / ref. Whoever slows the clock
 * (main.js's hit-stop, vsMode.js's hit-stop and slow motion, the ultimates' world clock) sets the frame clock for the
 * steps it runs; a step of any other length (a settle loop at 1/60, a test) is taken at face value.
 */
import { CONFIG } from './config.js';

/** The slowed step of the frame being run (game s) and the real time it stands for (s). NaN: none. */
const clock = { game: NaN, real: NaN };

/** The reference step: one 60 Hz frame (s). */
export function refStep() { return CONFIG.timestep.ref; }

/**
 * Name this frame's slowed step: game steps of exactly `gameDt` s stand for `realDt` s of real time (main.js's and
 * vsMode.js's hit-stop and slow motion, the ultimates' world clock). Call it before stepping the bodies.
 */
export function setFrameClock(gameDt, realDt) { clock.game = gameDt; clock.real = realDt; }

/** Forget the frame clock (tests). */
export function resetFrameClock() { clock.game = NaN; clock.real = NaN; }

/**
 * How many real 60 Hz frames a step of `dt` game seconds stands for: 1 at 60 FPS (hit-stop or not), 2 at 30 FPS,
 * 1.5 at 40 FPS.
 */
export function frames(dt) {
  return (dt === clock.game ? clock.real : dt) / CONFIG.timestep.ref;
}

/**
 * A per-frame factor (a speed x `d` each 60 Hz frame) over a step of `dt`: d at 60 FPS (exactly), d^2 at 30 FPS.
 * @param {number} d the factor per 60 Hz frame
 * @param {number} dt the step (game s)
 */
export function perFrame(d, dt) { return Math.pow(d, frames(dt)); }

/**
 * A per-frame blend (a value moves the share `a` of the way to its target each 60 Hz frame) over a step of `dt`:
 * a at 60 FPS (exactly), 1 - (1 - a)^m over m frames otherwise.
 */
export function perFrameLerp(a, dt) {
  const m = frames(dt);
  return m === 1 ? a : 1 - Math.pow(1 - a, m);
}

/**
 * A rate blend (a value moves min(1, rate x h) of the way to its target each 60 Hz frame of h game seconds - the
 * `x += (to - x) * Math.min(1, rate * dt)` written at 60 Hz) over a step of `dt`: exactly that at 60 FPS, the
 * m frames' blend compounded otherwise (where the linear form would close a 1/30 s step 11% faster at rate 11).
 * @param {number} rate per second
 * @param {number} dt the step (game s)
 */
export function rateLerp(rate, dt) {
  const m = frames(dt);
  if (m === 1 || !(m > 0)) return Math.min(1, rate * dt);
  return 1 - Math.pow(1 - Math.min(1, rate * (dt / m)), m);
}

/**
 * Semi-implicit Euler under gravity (`vy -= g * dt; y += vy * dt`) at a fixed step h follows the parabola
 * y(t) = (v0 - g*h/2)*t - g*t^2/2 - a little under the exact one, by h. This is what to add to `y += vy * dt`
 * (vy: after this step's `vy -= g * dt`) so that a step of any length follows the 60 Hz step's parabola: 0 at 60 FPS
 * (exactly: the old step), and the same jump height and air time at 30 or 40 FPS.
 * @param {number} g gravity (m/s^2) the step applied
 * @param {number} dt the step (game s)
 */
export function gravityLag(g, dt) {
  const m = frames(dt);
  if (!(dt > 0) || !(m > 0)) return 0;
  return 0.5 * g * dt * (dt - dt / m); // dt / m: the game time one 60 Hz frame covers now
}

/**
 * A follower that closes the share `a` of the gap to a moving mark each 60 Hz frame, over a step of `dt` in which the
 * mark went from `t0` to `t1` at an even pace: where it stands after, exactly as the m frames would have left it. (Closing
 * on `t1` alone, the follower's distance behind a runner depended on the step's length: with frames of uneven length he
 * shook on the screen.) At 60 FPS: `x + (t1 - x) * a`, the old rule.
 */
export function follow(x, t0, t1, a, dt) {
  const m = frames(dt);
  if (m === 1) return x + (t1 - x) * a;
  if (!(m > 0)) return x;
  const q = 1 - a, k = Math.pow(q, m);
  return t1 + (x - t0) * k - ((t1 - t0) / m) * (a > 1e-9 ? q * (1 - k) / a : m);
}

/** The state a slowed clock (slowedTime) carries between frames: the 60 Hz tick in progress. */
export function slowClock() { return { left: 0, a: false, b: false }; }

/**
 * Game time in a real frame of `dt` s under countdown slow-downs - a hit-stop (`st[keyA]` s left, game speed x
 * `mulA`) and optionally a slow motion (`st[keyB]`, x `mulB`) - the same at any frame rate as at 60 FPS. Real time
 * runs in ticks of one 60 Hz frame: a countdown with time left when a tick starts slows that whole tick and loses one
 * tick, exactly as one 60 FPS frame did (so at 60 FPS this is the old per-frame rule bit for bit). A slow-down thus
 * lasts the same real time (whole 1/60 s ticks) at 30, 40 or 60 FPS, and only the slowed ticks of a frame run slow.
 * Allocates nothing.
 * @param {{left:number, a:boolean, b:boolean}} sc the tick in progress (slowClock())
 * @param {object} st the countdowns' owner (e.g. main.js's G, vsMode.js's fxState)
 * @param {number} dt the frame's real time (s)
 * @returns {number} the frame's game time (s)
 */
export function slowedTime(sc, st, dt, keyA, mulA, keyB = null, mulB = 1) {
  const tick = CONFIG.timestep.ref;
  let game = 0, rest = dt;
  while (rest > 0) {
    if (!(sc.left > 0)) {
      // a tick starts: each countdown with time left slows it and loses a tick
      sc.a = st[keyA] > 0;
      if (sc.a) st[keyA] -= tick;
      sc.b = keyB !== null && st[keyB] > 0;
      if (sc.b) st[keyB] -= tick;
      sc.left = tick;
    }
    const d = rest < sc.left ? rest : sc.left;
    let g = d;
    if (sc.a) g *= mulA;
    if (sc.b) g *= mulB;
    game += g;
    sc.left -= d;
    rest -= d;
  }
  return game;
}

/**
 * A periodic check in real time: advances the counter `st[key]` by this step (in whole ticks of a quarter of a 60 Hz
 * frame, so no float drift) and says whether it passed a multiple of `period` s. At 60 FPS it fires on the same
 * frames as a counter of frames (every period x 60th frame); at 30 or 40 FPS on the frame that reaches the same time.
 * @param {object} st the counter's owner
 * @param {string} key the counter (ticks so far)
 * @param {number} dt the step (game s; frames() takes it as the real frame it stands for)
 * @param {number} period s
 */
export function everyPeriod(st, key, dt, period) {
  const n0 = st[key] || 0, n1 = n0 + Math.round(frames(dt) * 4);
  st[key] = n1;
  const p = Math.max(1, Math.round((period / CONFIG.timestep.ref) * 4));
  return Math.floor(n1 / p) > Math.floor(n0 / p);
}
