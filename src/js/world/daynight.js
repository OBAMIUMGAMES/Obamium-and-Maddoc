/**
 * The island's day and night (design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Day and night"; the owner's
 * specification, section 17): a clock, where the sun and the moon stand, the phase of the day, and how the
 * island looks at each hour. CONFIG.matanui.daynight holds every number.
 *
 * - An island day lasts `dayMinutes` real minutes (48: an island hour is two real minutes). The clock can be
 *   paused, set and hurried (the developer's keys, the pause menu), and it is kept between sessions when `save`
 *   is on (localStorage; the game runs as it always did where storage is refused).
 * - The sun crosses the sky on the equinox path of an island `latitude` degrees north: up in the east at 6:00,
 *   highest in the south at noon (90 - latitude degrees up), down in the west at 18:00. The moon keeps the same
 *   path twelve hours behind, full every night. The island's horizon (horizon.js) shades both.
 * - The look of an hour is the blend of the two keys about it (`keys`): how far each region's own sky, haze,
 *   clouds and light are bent toward that hour's colours (0: as the region was designed - the afternoon keys
 *   bend nothing), how strong the ambient light, the haze, the stars and the villages' lights are, how far the
 *   night grade takes colours toward moonlit blue and lifts the blacks (nightGrade.js), and how strongly the
 *   fighters reflect their (daytime) reflection maps.
 * - Phases (dawn, morning, midday, afternoon, sunset, night) begin at the hours `phases` gives; whoever listens
 *   hears 'phase' when one begins and 'hour' on every new hour.
 *
 * Nothing here draws: atmosphere.js, the shaders and the HUD read `state`.
 */

const DEG = Math.PI / 180;

/**
 * Where the sun stands at `hour` (0..24, wraps) on the equinox for an island `lat` degrees north (pure; tested).
 * @returns {{az:number, el:number, dir:number[]}} compass bearing and elevation (degrees), unit vector toward it
 *   in the island's frame (x east, y up, z south)
 */
export function sunPlace(hour, lat, out = { az: 0, el: 0, dir: [0, 1, 0] }) {
  const H = (hour - 12) * 15 * DEG, p = lat * DEG;
  const east = -Math.sin(H), north = -Math.sin(p) * Math.cos(H), up = Math.cos(p) * Math.cos(H);
  out.az = ((Math.atan2(east, north) / DEG) % 360 + 360) % 360;
  out.el = Math.asin(Math.max(-1, Math.min(1, up))) / DEG;
  out.dir[0] = east; out.dir[1] = up; out.dir[2] = -north;
  return out;
}

/** The moon: the sun's path twelve hours behind (pure). */
export const moonPlace = (hour, lat, out) => sunPlace(hour + 12, lat, out);

/** `hour` brought into 0..24. */
export const wrapHour = (h) => ((h % 24) + 24) % 24;

/**
 * The phase at `hour`: the last of `phases` ([[startHour, name], ...] by hour) begun by then (pure; tested).
 * Before the first of the day, the last of the day before (night).
 */
export function phaseAt(hour, phases) {
  const h = wrapHour(hour);
  let name = phases[phases.length - 1][1];
  for (const [at, n] of phases) if (h >= at) name = n;
  return name;
}

const BENDS = ['zenith', 'horizon', 'cloudLit', 'cloudDark', 'skyLight', 'groundLight', 'light', 'twilight'];
const NUMS = ['ambient', 'fog', 'stars', 'glow', 'lightPower', 'water', 'grade', 'lift', 'reflect'];
/** Numbers a key without them leaves at 0 (the others at 1: as designed). */
const NONE = new Set(['stars', 'glow', 'grade', 'lift']);
const rgbOf = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

/** A key as numbers: each bend [r, g, b, how far], each number as given (a missing one: 0 bend; 1, or 0 for stars,
 * glow, grade and lift). */
function keyOf(k) {
  const o = { h: k.h };
  for (const b of BENDS) { const v = k[b]; o[b] = v ? [...rgbOf(v[0]), v[1]] : [0, 0, 0, 0]; }
  for (const n of NUMS) o[n] = k[n] ?? (NONE.has(n) ? 0 : 1);
  return o;
}

/**
 * The look at `hour`: the keys about it blended (pure; tested). Keys are by hour within 0..24; the day wraps.
 * A bend's colour is blended weighted by how far each key bends (a key that bends nothing does not pull the
 * colour toward its black).
 * @param {object[]} keys keyOf() results, ascending by hour
 */
export function lookAt(hour, keys, out = {}) {
  const h = wrapHour(hour), n = keys.length;
  let i = n - 1;
  for (let j = 0; j < n; j++) if (keys[j].h <= h) i = j;
  const a = keys[i], b = keys[(i + 1) % n];
  const span = wrapHour(b.h - a.h) || 24, t = wrapHour(h - a.h) / span;
  const s = t * t * (3 - 2 * t);                              // (eased: a phase settles before the next begins)
  for (const k of BENDS) {
    const o = out[k] || (out[k] = [0, 0, 0, 0]);
    const wa = a[k][3] * (1 - s), wb = b[k][3] * s, w = wa + wb;
    for (let c = 0; c < 3; c++) o[c] = w > 1e-6 ? (a[k][c] * wa + b[k][c] * wb) / w : 0;
    o[3] = w;
  }
  for (const k of NUMS) out[k] = a[k] + (b[k] - a[k]) * s;
  return out;
}

/**
 * The island's clock.
 * @param {object} cfg CONFIG.matanui.daynight
 * @param {{getItem:Function, setItem:Function}|null} [storage] where the time is kept (localStorage); null: never
 */
export function createDay(cfg, storage = null) {
  const keys = cfg.keys.map(keyOf).sort((p, q) => p.h - q.h);
  const listeners = { phase: [], hour: [] };
  const state = {
    hour: wrapHour(cfg.startHour), paused: false, speed: 1, phase: '', snap: true,
    sun: { az: 0, el: 0, dir: [0, 1, 0] }, moon: { az: 0, el: 0, dir: [0, 1, 0] },
    /** The light that casts shadows now: 'sun' or 'moon', where it stands, how strong (0..1, by its height). */
    light: 'sun', lightAz: 0, lightEl: 0, lightDir: [0, 1, 0], lightFade: 1,
    look: {},
  };
  let saveIn = 0;
  let held = null, heldFrom = 0;   // the diagnostic hold (hold): the hour held, and the hour from before it

  const load = () => {
    if (!storage || !cfg.save) return;
    try {
      const v = JSON.parse(storage.getItem(cfg.saveKey) || 'null');
      if (v && Number.isFinite(v.hour)) { state.hour = wrapHour(v.hour); state.paused = !!v.paused; }
    } catch (e) { /* (storage refused or the record unreadable: the clock starts at its hour) */ }
  };
  const save = () => {
    if (!storage || !cfg.save) return;
    const hour = held !== null ? heldFrom : state.hour;   // (the saved record never holds a held hour)
    try { storage.setItem(cfg.saveKey, JSON.stringify({ hour: +hour.toFixed(3), paused: state.paused })); } catch (e) { /* (refused) */ }
  };
  const emit = (ev, ...args) => { for (const fn of listeners[ev]) fn(...args); };

  /** Work out where everything stands for the current hour. */
  const place = () => {
    sunPlace(state.hour, cfg.latitude, state.sun);
    moonPlace(state.hour, cfg.latitude, state.moon);
    const [lo, hi] = cfg.lightFade;
    const useSun = state.sun.el > lo;
    const p = useSun ? state.sun : state.moon;
    state.light = useSun ? 'sun' : 'moon';
    state.lightAz = p.az;
    state.lightEl = p.el;
    for (let c = 0; c < 3; c++) state.lightDir[c] = p.dir[c];
    // (below the horizon the light still points where it is: what it lights is weighed by lightFade, 0 there)
    const t = Math.max(0, Math.min(1, (p.el - lo) / (hi - lo)));
    state.lightFade = t * t * (3 - 2 * t);
    lookAt(state.hour, keys, state.look);
    const ph = phaseAt(state.hour, cfg.phases);
    if (ph !== state.phase) { const was = state.phase; state.phase = ph; if (was) emit('phase', ph, was); }
  };
  load();
  place();

  return {
    state,
    /** The hour now, 0..24. */
    get hour() { return state.hour; },
    get paused() { return state.paused; },
    /**
     * Move the clock on by `dt` real seconds (times its speed; nothing while paused).
     * @returns {boolean} whether the hour changed
     */
    update(dt) {
      if (held !== null) { place(); return false; }   // (held for diagnosis: no advance, no save countdown)
      let moved = false;
      if (!state.paused && dt > 0) {
        const before = Math.floor(state.hour);
        state.hour = wrapHour(state.hour + dt * state.speed * 24 / (cfg.dayMinutes * 60));
        if (Math.floor(state.hour) !== before) emit('hour', Math.floor(state.hour));
        moved = true;
      }
      place();
      saveIn -= dt;
      if (saveIn <= 0) { saveIn = cfg.saveEvery; if (moved) save(); }
      return moved;
    },
    /**
     * Set the hour (0..24). `snap`: the island takes the new light at once (no easing of the air): a jump, a
     * screenshot.
     */
    setHour(h, snap = false) {
      state.hour = wrapHour(h); state.snap = state.snap || snap;
      if (held !== null) held = state.hour;   // (held: F7 and TIME move the held hour, and nothing is saved)
      place();
      if (held === null) save();
    },
    /**
     * Diagnostic: hold the clock at hour `h`, with no advance and no save, until hold(null). The release puts back the
     * hour from before the hold; paused, speed and the saved record are untouched. Both take the light at once (snap).
     * A value that is not an hour is ignored. Returns the hour held, or null.
     * @example day.hold(CONFIG.perf.diag.hour); ... day.hold(null);
     */
    hold(h) {
      if (h === null || h === undefined) {
        if (held === null) return null;
        held = null;
        state.hour = heldFrom;
      } else {
        if (typeof h !== 'number' || !Number.isFinite(h)) return held;
        if (held === null) heldFrom = state.hour;
        held = state.hour = wrapHour(h);
      }
      state.snap = true;
      place();
      return held;
    },
    /** The hour held for diagnosis, or null (hold). */
    get held() { return held; },
    /** Move the clock by `dh` hours (the developer's keys). */
    shift(dh) { this.setHour(state.hour + dh, true); },
    pause(on = !state.paused) { state.paused = on; save(); return state.paused; },
    /** Run the clock `k` times as fast (1: as configured). */
    hurry(k) { state.speed = Math.max(0, k); return state.speed; },
    /** Whether the next frame should take the light at once; reading it clears it. */
    takeSnap() { const s = state.snap; state.snap = false; return s; },
    /** 'phase' (name, previous) when a phase begins; 'hour' (h) on every new hour. Returns a function that stops listening. */
    on(ev, fn) { listeners[ev].push(fn); return () => { const i = listeners[ev].indexOf(fn); if (i >= 0) listeners[ev].splice(i, 1); }; },
    /** "HH:MM". */
    clock() { const m = Math.floor(state.hour * 60 + 1e-6) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; },
    save,
  };
}
