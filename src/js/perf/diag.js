/**
 * THE DIAGNOSTIC SWITCHES (Stage 0 of the Ta-Koro recovery: production/polish/ta-koro-stage0-engine-fixes-2026-12-14.md
 * §0 and §2, with the owner-approved merge of the technical-artist's notes). One object, `D`, holds every switch of the
 * diagnostic build (`__DIAG__`). The frame's hooks read its plain boolean fields; everything else changes it through
 * `set`. Every switch starts off, and with every switch off the frame does exactly what it does today.
 *
 * Switches (ids for set/get/cycle):
 *   kinds      terrain, village, plants, props, structures, water, lava, falls, particles, sky, fighters, hud. Each is
 *              'off' | 'both' (hidden from the main and the shadow pass: the lab's hide) | 'main' (from the main pass
 *              only) | 'shadow' (from the shadow pass only). The HUD is DOM, so it takes only 'off' | 'both'. Kinds
 *              combine with each other and with one probe.
 *   probe      null | 'flat' | 'noise' | 'discard' | 'q0'..'q3' | 'clear' | 'tri' | 'shadowonly': one at a time.
 *   shadows    'on' | 'pass' (the map is not redrawn: the lab's shadowpass) | 'off' (shadowMap.enabled false).
 *   pace       0 (the mode's own) | n FPS | 'max'           -> perfManager.setForcedPace
 *   freeze     null | rung n (the owner's own hold)          -> perfManager.freezeAt
 *   hour       null | the island hour held                   -> daynight hold
 *   msaa       true | false. Persisted (writeMsaa) and read at context creation (msaaWanted). A change needs a reload.
 *   counters, longTasks, marks, lines: the measurements and the overlay's extra lines, true | false.
 *
 * Read in the frame. These are plain fields, recomputed on every change. Never assign them; use set().
 *   draw         a kind other than the HUD, or any probe, is on: renderFrame's hook
 *   probeDraw    the probe replaces the main render: clear, tri, shadowonly
 *   discard      the rasterizer-discard probe       quadrant  0..3 while a quadrant probe is on, else -1
 *   twin         'flat' | 'noise' while a twin probe is on (diagFlat.js), else null
 *   shadowPass   shadows 'pass'                     shadowsOff  shadows 'off'      hud  the HUD hidden
 *   hideMain     the kinds hidden from the main pass (an array kept in place, KINDS order)
 *   hideShadow   the kinds hidden from the shadow pass (likewise)
 *   measure      the per-frame measurement feeds are wanted: longTasks or counters
 *   marks, lines the switches themselves
 *   discardArmed not a switch: the host's own flag, set around the main render while the discard probe is on
 *
 * Auto-freeze (CONFIG.perf.diag.autoFreeze): the first comparison switch to come on (a kind, a probe, shadows other
 * than 'on', a pace other than 0) asks the injected freezer to hold the ladder where it is. The owner's own freeze
 * prevents this. The last comparison switch to go off releases the hold, if the hold is still the automatic one.
 *
 * Pure: no DOM, no THREE, no storage of its own (tests/unit/perf/diag-state.test.mjs, diag-kinds.test.mjs). Not
 * thread-safe; the main thread only.
 */

/** The kinds a diagnostic can hide, in the order they are listed and described. */
export const KINDS = Object.freeze(['terrain', 'village', 'plants', 'props', 'structures', 'water', 'lava', 'falls', 'particles', 'sky', 'fighters', 'hud']);
/** A kind's states. The HUD takes only the first two. */
export const KIND_STATES = Object.freeze(['off', 'both', 'main', 'shadow']);
const HUD_STATES = Object.freeze(['off', 'both']);
/** The probes, exclusive: at most one at a time. */
export const PROBES = Object.freeze(['flat', 'noise', 'discard', 'q0', 'q1', 'q2', 'q3', 'clear', 'tri', 'shadowonly']);
/** The shadows switch's values. */
export const SHADOWS = Object.freeze(['on', 'pass', 'off']);
/** Defaults that mirror CONFIG.perf.diag (the host passes the config's own values). */
export const DIAG_DEFAULTS = Object.freeze({ autoFreeze: true, paces: Object.freeze([0, 20, 30, 'max']), hour: 10 });

const KIND_SET = new Set(KINDS);
const FLAGS = ['counters', 'longTasks', 'marks', 'lines', 'msaa'];
const SWITCH_IDS = new Set(['probe', 'shadows', 'pace', 'freeze', 'hour', ...FLAGS]);
const PROBE_DRAW = new Set(['clear', 'tri', 'shadowonly']);
const PROBE_CYCLE = Object.freeze([null, ...PROBES]);
const BOOL_CYCLE = Object.freeze([false, true]);
const REJECT = Symbol('rejected');

/** A switch's value made canonical, or REJECT when the switch does not take it. */
function canonical(id, v) {
  if (KIND_SET.has(id)) {
    if (v === true) v = 'both'; else if (v === false) v = 'off';
    return (id === 'hud' ? HUD_STATES : KIND_STATES).includes(v) ? v : REJECT;
  }
  const num = typeof v === 'number' && Number.isFinite(v);
  switch (id) {
    case 'probe': return v === null || v === undefined || v === 'off' ? null : PROBES.includes(v) ? v : REJECT;
    case 'shadows': return SHADOWS.includes(v) ? v : REJECT;
    case 'pace': return v === 'max' || (num && v >= 0) ? v : REJECT;
    case 'freeze': return v === null || v === undefined ? null : num && v >= 0 ? Math.round(v) : REJECT;
    case 'hour': return v === null || v === undefined ? null : num ? ((v % 24) + 24) % 24 : REJECT;
    case 'counters': case 'longTasks': case 'marks': case 'lines': case 'msaa': return typeof v === 'boolean' ? v : REJECT;
    default: return REJECT;
  }
}

/** A lab view name ('p:flat', 'k:water', 'k:water:main', 's:off') as a switch and a value, or null. */
function parseView(name) {
  if (typeof name !== 'string') return null;
  const parts = name.split(':');
  const [pre, a, b] = parts;
  if (pre === 'p' && parts.length === 2) return PROBES.includes(a) ? { id: 'probe', value: a } : null;
  if (pre === 's' && parts.length === 2) return a === 'pass' || a === 'off' ? { id: 'shadows', value: a } : null;
  if (pre === 'k' && (parts.length === 2 || parts.length === 3) && KIND_SET.has(a)) {
    const v = parts.length === 3 ? b : 'both';
    return v !== 'off' && canonical(a, v) !== REJECT ? { id: a, value: v } : null;
  }
  return null;
}

/**
 * The diagnostic switch object `D`.
 * @param {{autoFreeze?:boolean, freezer?:{hold:() => boolean, release:() => void}|null, msaa?:boolean,
 *   paces?:Array<number|'max'>, hour?:number}} [o] `autoFreeze`: CONFIG.perf.diag.autoFreeze; `freezer`: holds the
 *   ladder where it is (returns whether it could: false while the benchmark or the owner holds it) and releases it;
 *   `msaa`: msaaWanted() read at boot; `paces`: CONFIG.perf.diag.paces (the PACE cycle); `hour`: CONFIG.perf.diag.hour
 *   (the HOUR toggle's hour)
 * @example
 *   const D = createDiag({ ...CONFIG.perf.diag, msaa: msaaWanted(localStorage, CONFIG.perf.diag.msaaKey),
 *     freezer: { hold: () => (pm.heldAt === null && !pm.benchmark ? (pm.freezeAt(pm.ladder.level), true) : false),
 *                release: () => pm.freezeAt(null) } });
 *   D.onChange((id, v) => { if (id === 'pace') pm.setForcedPace(v); });
 *   D.set('village', 'both');            // in renderFrame: if (__DIAG__ && D.draw) diagHost.beforeDraw();
 *   D.describe();                         // 'DIAG: village hidden · rung auto-held'
 */
export function createDiag({ autoFreeze = DIAG_DEFAULTS.autoFreeze, freezer = null, msaa = true, paces = DIAG_DEFAULTS.paces, hour = DIAG_DEFAULTS.hour } = {}) {
  const kinds = {};
  for (const k of KINDS) kinds[k] = 'off';
  const listeners = [];
  const viewPrev = new Map();          // lab view name -> the switch's value before the lab turned it on
  const hourCycle = [null, hour];

  const D = {
    kinds,
    probe: null, shadows: 'on', pace: 0, freeze: null, hour: null, msaa: !!msaa,
    counters: false, longTasks: false, marks: false, lines: false,
    draw: false, probeDraw: false, discard: false, quadrant: -1, twin: null,
    shadowPass: false, shadowsOff: false, hud: false, measure: false,
    hideMain: [], hideShadow: [], comparing: false, autoHeld: false,
    discardArmed: false,
    set, get, reset, cycle, ab, onChange, snapshot, describe,
  };

  // the frame's fields, from the switches (on every change only)
  function derive() {
    const hm = D.hideMain, hs = D.hideShadow;
    hm.length = 0; hs.length = 0;
    let anyKind = false, anyDrawn = false;
    for (const k of KINDS) {
      const s = kinds[k];
      if (s === 'off') continue;
      anyKind = true;
      if (k === 'hud') continue;
      anyDrawn = true;
      if (s !== 'shadow') hm.push(k);
      if (s !== 'main') hs.push(k);
    }
    const p = D.probe;
    D.hud = kinds.hud !== 'off';
    D.probeDraw = PROBE_DRAW.has(p);
    D.discard = p === 'discard';
    D.quadrant = p !== null && p[0] === 'q' ? +p[1] : -1;
    D.twin = p === 'flat' || p === 'noise' ? p : null;
    D.draw = anyDrawn || p !== null;
    D.shadowPass = D.shadows === 'pass';
    D.shadowsOff = D.shadows === 'off';
    D.measure = D.longTasks || D.counters;
    D.comparing = anyKind || p !== null || D.shadows !== 'on' || D.pace !== 0;
  }

  // the ladder's automatic hold: on with the first comparison switch, off after the last (if still automatic)
  function autoStep(wasComparing) {
    if (!wasComparing && D.comparing) {
      if (autoFreeze && D.freeze === null && freezer) D.autoHeld = !!freezer.hold();
    } else if (wasComparing && !D.comparing && D.autoHeld) {
      D.autoHeld = false;
      if (freezer) freezer.release();
    }
  }

  /**
   * Set switch `id` to `value`. Returns false, and changes nothing, for an unknown id or a value the switch does not
   * take; true otherwise (also when the value was already set). Listeners hear real changes only.
   * @example D.set('probe', 'q2'); D.set('water', 'main'); D.set('pace', 'max'); D.set('freeze', 10);
   */
  function set(id, value) {
    const v = canonical(id, value);
    if (v === REJECT) return false;
    const was = get(id);
    if (v === was) return true;
    if (KIND_SET.has(id)) kinds[id] = v; else D[id] = v;
    const wasComparing = D.comparing;
    derive();
    if (id === 'freeze' && v !== null) D.autoHeld = false;   // (the owner's hold replaces the automatic one)
    autoStep(wasComparing);
    for (const fn of listeners.slice()) fn(id, v, was);
    return true;
  }

  /**
   * A switch's value; undefined for an unknown id.
   * @example D.get('shadows'); // 'on'
   */
  function get(id) {
    if (KIND_SET.has(id)) return kinds[id];
    return SWITCH_IDS.has(id) ? D[id] : undefined;
  }

  /**
   * Every switch off (MSAA excepted: it is persisted and needs a reload). The listeners hear each change, and the
   * ladder's automatic hold is released.
   * @example diag.reset(); // on map change, and the panel's ALL OFF
   */
  function reset() {
    viewPrev.clear();
    for (const k of KINDS) set(k, 'off');
    set('probe', null); set('shadows', 'on'); set('pace', 0); set('freeze', null); set('hour', null);
    for (const f of FLAGS) if (f !== 'msaa') set(f, false);
  }

  /**
   * The switch's next value in its cycle (the panel's buttons). Returns the new value, or undefined for a switch with no
   * cycle (freeze: the rung is the host's to choose) or an unknown id. A value not in the cycle goes to the first.
   * @example D.cycle('probe'); // null -> 'flat' -> 'noise' -> ... -> 'shadowonly' -> null
   */
  function cycle(id) {
    let list;
    if (KIND_SET.has(id)) list = id === 'hud' ? HUD_STATES : KIND_STATES;
    else if (id === 'probe') list = PROBE_CYCLE;
    else if (id === 'shadows') list = SHADOWS;
    else if (id === 'pace') list = paces;
    else if (id === 'hour') list = hourCycle;
    else if (FLAGS.includes(id)) list = BOOL_CYCLE;
    else return undefined;
    const i = list.indexOf(get(id));
    set(id, list[(i + 1) % list.length]);
    return get(id);
  }

  /**
   * The lab's A/B (benchHost.ab's default case): `name` is 'p:<probe>', 's:pass' | 's:off', 'k:<kind>' (both passes)
   * or 'k:<kind>:main' | 'k:<kind>:shadow'. On remembers the switch's value and sets the view's. Off puts the
   * remembered value back, so a switch the owner had set survives the lab. Returns whether the name is a diag view.
   * @example if (D.ab('p:clear', true)) { ... measure ... D.ab('p:clear', false); }
   */
  function ab(name, on) {
    const view = parseView(name);
    if (!view) return false;
    if (on) {
      if (!viewPrev.has(name)) viewPrev.set(name, get(view.id));
      return set(view.id, view.value);
    }
    if (viewPrev.has(name)) {
      const prev = viewPrev.get(name);
      viewPrev.delete(name);
      set(view.id, prev);
    }
    return true;
  }

  /**
   * Hear every change: `fn(id, value, previous)`. Returns a function that stops listening.
   * @example const stop = D.onChange((id, v) => { if (id === 'hour') day.hold(v); });
   */
  function onChange(fn) {
    listeners.push(fn);
    return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  }

  // the overlay's words for what is on (the overlay lines themselves are the medium: not listed)
  function parts() {
    const out = [];
    for (const k of KINDS) {
      const s = kinds[k];
      if (s === 'both') out.push(`${k} hidden`);
      else if (s !== 'off') out.push(`${k} hidden (${s})`);
    }
    if (D.probe !== null) out.push(`probe ${D.probe}`);
    if (D.shadows !== 'on') out.push(`shadows ${D.shadows}`);
    if (D.pace !== 0) out.push(`pace ${D.pace}`);
    if (D.freeze !== null) out.push(`rung held ${D.freeze}`); else if (D.autoHeld) out.push('rung auto-held');
    if (D.hour !== null) out.push(`hour ${D.hour}`);
    if (D.counters) out.push('counters');
    if (D.longTasks) out.push('long tasks');
    if (D.marks) out.push('marks');
    if (!D.msaa) out.push('msaa off');
    return out;
  }

  /**
   * The switches as plain data (the DIAG report, a lab result): `allOff`, the kinds that are not off, and the rest.
   * @example JSON.stringify(D.snapshot());
   */
  function snapshot() {
    const k = {};
    for (const id of KINDS) if (kinds[id] !== 'off') k[id] = kinds[id];
    return {
      allOff: parts().length === 0, kinds: k, probe: D.probe, shadows: D.shadows, pace: D.pace, freeze: D.freeze,
      hour: D.hour, msaa: D.msaa, counters: D.counters, longTasks: D.longTasks, marks: D.marks, lines: D.lines,
      autoHeld: D.autoHeld,
    };
  }

  /**
   * One overlay line: 'DIAG: village hidden · probe flat · pace 20 · rung held 10', or 'DIAG: all off'.
   * @example lines.push(D.describe());
   */
  function describe() {
    const p = parts();
    return p.length ? `DIAG: ${p.join(' · ')}` : 'DIAG: all off';
  }

  return D;
}

/**
 * Whether the context should be made with MSAA: false only when the persisted flag reads 'off'. With the flag absent,
 * or storage refused, the answer is true, and so `antialias: true` exactly as today.
 * @param {{getItem:(k:string) => string|null}|null} store localStorage
 * @param {string} key CONFIG.perf.diag.msaaKey
 * @example new THREE.WebGLRenderer({ canvas, antialias: !(__DIAG__ && !msaaWanted(localStorage, key)) });
 */
export function msaaWanted(store, key) {
  try { return !store || store.getItem(key) !== 'off'; } catch (_) { return true; }
}

/**
 * Persist the MSAA wish. On removes the flag, so absence is today's state; off writes 'off'. Returns whether storage
 * took it. The change applies on the next context creation (a reload).
 * @param {{setItem:Function, removeItem:Function}|null} store
 * @param {string} key
 * @param {boolean} wanted
 * @example if (writeMsaa(localStorage, key, false)) location.reload();
 */
export function writeMsaa(store, key, wanted) {
  if (!store) return false;
  try {
    if (wanted) store.removeItem(key); else store.setItem(key, 'off');
    return true;
  } catch (_) { return false; }
}

/**
 * Quadrant `i` of a `w` x `h` drawing buffer, in whole buffer pixels with GL's origin at the bottom left. q0 is the top
 * left (as the screen shows it), q1 the top right, q2 the bottom left, q3 the bottom right. The four tile the buffer
 * exactly, with no gap and no overlap; for an odd side the right column or the top row is a pixel larger. Each has at
 * least a pixel when both sides are at least 2. three's setScissor takes CSS pixels and multiplies by the pixel
 * ratio, so divide by it there.
 * @param {number} w buffer width (px)
 * @param {number} h buffer height (px)
 * @param {number} i 0..3
 * @param {{x:number, y:number, width:number, height:number}} [out] written and returned (no allocation per frame)
 * @example const r = quadrantRect(gl.drawingBufferWidth, gl.drawingBufferHeight, D.quadrant, rect);
 *   renderer.setScissor(r.x / pr, r.y / pr, r.width / pr, r.height / pr);
 */
export function quadrantRect(w, h, i, out = { x: 0, y: 0, width: 0, height: 0 }) {
  w = Math.max(0, Math.floor(w)); h = Math.max(0, Math.floor(h));
  const q = Math.max(0, Math.min(3, i | 0));
  const sx = w >> 1, sy = h >> 1;               // the left column's width, the bottom row's height
  const right = (q & 1) === 1, top = q < 2;
  out.x = right ? sx : 0; out.width = right ? w - sx : sx;
  out.y = top ? sy : 0; out.height = top ? h - sy : sy;
  return out;
}

/**
 * The island water group's children split by perflab's rule (tools/matanui/perflab.cjs): a mesh with the `aFlow`
 * attribute is fresh water at render order -19, else lava; otherwise the first child is the sea and the rest are
 * particles (water.js adds the falls' splash, mist, steam and lava-splash sprites last). The island's own waterfalls
 * are faces of the fresh-water and lava surfaces (water.js), not objects of their own.
 * @param {object[]|null|undefined} children map.water.group.children
 * @example const { sea, fresh, lava, particles } = classifyWater(G.map.water.group.children);
 */
export function classifyWater(children, out = { sea: [], fresh: [], lava: [], particles: [] }) {
  if (!children || !children.length) return out;
  for (const o of children) {
    if (!o) continue;
    const g = o.geometry;
    if (g && g.getAttribute && g.getAttribute('aFlow')) (o.renderOrder === -19 ? out.fresh : out.lava).push(o);
    else if (o === children[0]) out.sea.push(o);
    else out.particles.push(o);
  }
  return out;
}

/**
 * The root objects of kind `kind`, resolved once when the kind is switched on. The result has no nulls and no
 * duplicates; a missing part gives fewer objects and never an error. Kinds can share objects: a village's group holds
 * its falls and flames, so 'village' hides them too. The HUD (DOM) and unknown kinds give [].
 * @param {string} kind one of KINDS
 * @param {{map?:object, player?:object, enemies?:Iterable<object>, fighters?:Iterable<object>,
 *   effects?:Iterable<object>}|null} world `map`: G.map (tiles, villages, cover, props, structures, water, atmosphere);
 *   `player`, `enemies`, `fighters` (VS): objects with `root`, `group` or `mesh`; `effects`: the roots of the effect
 *   systems (fx, fire, elements), as the host finds them
 * @example const objs = resolveKind('water', { map: G.map }); // the sea and the fresh water
 */
export function resolveKind(kind, world) {
  const out = [];
  const w = world || {}, m = w.map || {};
  const add = (o) => { if (o && !out.includes(o)) out.push(o); };
  const villages = m.villages || [];
  const water = () => classifyWater(m.water && m.water.group && m.water.group.children);
  switch (kind) {
    case 'terrain': add(m.tiles && m.tiles.group); break;
    case 'village': for (const v of villages) add(v && v.group); break;
    case 'plants': add(m.cover && m.cover.group); break;
    case 'props': add(m.props && m.props.group); break;
    case 'structures': add(m.structures && m.structures.group); break;
    case 'water': { const c = water(); c.sea.forEach(add); c.fresh.forEach(add); break; }
    case 'lava': water().lava.forEach(add); break;
    case 'falls': for (const v of villages) add(v && v.fx && v.fx.falls); break;
    case 'particles': {
      for (const v of villages) { const fx = v && v.fx; if (fx) { add(fx.flames); add(fx.smoke && fx.smoke.mesh); } }
      water().particles.forEach(add);
      for (const r of w.effects || []) add(r);
      break;
    }
    case 'sky': add(m.atmosphere && m.atmosphere.sky); break;
    case 'fighters': {
      const root = (f) => f && (f.root || f.group || f.mesh);
      add(root(w.player));
      for (const f of w.enemies || []) add(root(f));
      for (const f of w.fighters || []) add(root(f));
      break;
    }
    default: break;
  }
  return out;
}
