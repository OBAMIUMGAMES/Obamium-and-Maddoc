/**
 * The island's semi-stylized look, proof of concept (design/mata-nui/STYLIZED_POC.md). One switch, four steps, so the
 * same build renders each of the approaches the owner asked to compare:
 *
 *   0  OFF      the game as released (0.32.1): nothing here is compiled into any shader.
 *   1  TERRAIN  painterly ground: the far-view colour map (tSurface) graded to a painted palette and carried all the way
 *               to the viewer's feet; the near textures give only soft two-tone light and shade about their own mean
 *               (read blurred, no photographic grain); one reading per material instead of the anti-tiling patches. The
 *               grass takes the same graded colour (terrain and vegetation in one palette).
 *   2  +FLORA   the trees, shrubs and rocks painted to the same palette: crowns graded dark and cool at their base to
 *               light and warm at their top and tied to the ground's hue; rocks shaded in the same two tones and capped
 *               with the ground's colour where they face the sky.
 *   3  +LIGHT   soft stylized light: wrapped sun, cool shade and warm sun, and a colour grade that keeps the saturation
 *               the filmic curve takes away (where every tone-mapped material ends).
 *
 * The level is a compile-time define (MN_STYLE) on each material that takes part; changing it marks those materials
 * for recompiling (once, a stall on the frame it happens: a diagnostic switch, not a setting changed in play). The
 * numbers are shared uniforms (CONFIG.matanui.style), so tuning them needs no recompile.
 */
import * as THREE from 'three';

/** The levels' names as the pause menu shows them. */
export const STYLE_NAMES = ['OFF', 'TERRAIN', '+FLORA', '+LIGHT'];

/** The shader's program version: raised whenever STYLE_GLSL changes (part of every taking-part material's key). */
export const STYLE_SHADER_VERSION = 4;

/**
 * The shared uniforms (one object for every material: a change of a number reaches them all).
 * uStyP: the ground's paint - how much blurrier the textures are read; how much of the cool and warm push their dark
 *        and light dabs take; how far from the mean a dab takes it whole; the dabs' contrast.
 * uStyC: the palette - saturation, how much of the hue push dark and light take, the shade's lift, the bump's scale.
 * uStyF: the flora and rocks - the crowns' hue taken from the ground, the crowns' base-to-top gradient, a rock's sky-facing
 *        cap of ground colour, its threshold (normal's y).
 * uStyL: the light - the sun's wrap, the least of the sun a crown's leaf keeps in its own crown's shadow (Genshin
 *        Impact's minimum on the trees' sun), how much of the canopy's shade on the ground lifts toward sunlight, -.
 * uStyCool / uStyWarm: the hue of the dark and the light tones (a multiplier, linear).
 * uStyShade / uStySun: the tint of the light in shade (sky, bounce) and of the sun's.
 * uStyG: the land's gradient (Genshin Impact's "gradient tint": height and depth read by hue, not by noise) - m above
 *        the sea where the low tint is whole and where the high one is; m from the viewer where the far tint begins and
 *        where it is whole.
 * (uStyL.w: the light a crown's leaves throw on each other)
 * uStyLow / uStyHigh: the low ground's tint and the high ground's (a multiplier, linear).
 * uStyFar: the far ground's hue (rgb, at its own brightness) and how much of it it takes at most.
 */
export function styleUniforms(cfg) {
  const s = cfg || {};
  const p = s.paint || {}, c = s.palette || {}, f = s.flora || {}, l = s.light || {};
  return {
    uStyP: { value: new THREE.Vector4(p.blur ?? 2, p.spread ?? 0.2, p.soft ?? 0.18, p.keep ?? 0.25) },
    uStyC: { value: new THREE.Vector4(c.saturation ?? 1.2, c.push ?? 1, c.lift ?? 0, c.bump ?? 0.5) },
    uStyF: { value: new THREE.Vector4(f.sync ?? 0.25, f.gradient ?? 0.3, f.cap ?? 0.6, f.capFrom ?? 0.55) },
    uStyL: { value: new THREE.Vector4(l.wrap ?? 0.35, l.sunMin ?? 0.4, l.canopyLift ?? 0.25, l.crownGlow ?? 0) },
    uStyCool: { value: new THREE.Vector3(...(c.cool || [0.93, 0.98, 1.08])) },
    uStyWarm: { value: new THREE.Vector3(...(c.warm || [1.05, 1.02, 0.93])) },
    uStyShade: { value: new THREE.Vector3(...(l.shade || [0.9, 0.97, 1.12])) },
    uStySun: { value: new THREE.Vector3(...(l.sun || [1.04, 1.0, 0.94])) },
    uStyG: { value: new THREE.Vector4(...gradientConfig(s.gradient).at) },
    uStyLow: { value: new THREE.Vector3(...gradientConfig(s.gradient).low) },
    uStyHigh: { value: new THREE.Vector3(...gradientConfig(s.gradient).high) },
    uStyFar: { value: new THREE.Vector4(...gradientConfig(s.gradient).far) },
  };
}

/**
 * The land's gradient (CONFIG.matanui.style.gradient) with its defaults: `low` and `high` tints, whole at `heights`
 * [low, high] m above the sea; `far` [r, g, b, most] the far ground's hue, from `distance` [begins, whole] m. `false`:
 * none (white tints, no far hue). Pure.
 * @returns {{at:number[], low:number[], high:number[], far:number[]}}
 */
export function gradientConfig(g) {
  if (g === false) return { at: [0, 1, 1e6, 2e6], low: [1, 1, 1], high: [1, 1, 1], far: [1, 1, 1, 0] };
  const a = g || {}, h = a.heights || [10, 300], d = a.distance || [250, 1200], f = a.far || [0.92, 1.0, 1.1, 0.3];
  return { at: [h[0], h[1], d[0], d[1]], low: a.low || [1.03, 1.0, 0.95], high: a.high || [0.95, 1.0, 1.05], far: f };
}

/**
 * A colour under the land's gradient (the shader's mnGradient): tinted from low to high by `y` (m above the sea), then
 * moved toward the far hue at its own brightness by `dist` (m from the viewer). Pure.
 * @param {number[]} c linear rgb
 */
export function gradientTint(c, y, dist, cfg) {
  const G = gradientConfig(cfg), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const t = ss(G.at[0], G.at[1], y), k = ss(G.at[2], G.at[3], dist) * G.far[3];
  const m = c.map((v, i) => v * (G.low[i] + (G.high[i] - G.low[i]) * t));
  const l = 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2];
  return m.map((v, i) => v + (l * G.far[i] - v) * k);
}

/**
 * GLSL shared by every material that takes part (declared only where MN_STYLE >= 1).
 * mnPaint: a colour graded to the palette (saturation; dark tones pushed cool, light tones warm).
 * mnStroke: a colour as a painter lays it: the base colour, lighter and warmer or darker and cooler
 * by a painted texture's brightness against its own mean (r: 1 at the mean).
 */
export const STYLE_GLSL = /* glsl */`
#if MN_STYLE >= 1
uniform vec4 uStyP, uStyC, uStyF, uStyL;
uniform vec3 uStyCool, uStyWarm, uStyShade, uStySun, uStyLow, uStyHigh;
uniform vec4 uStyG, uStyFar;
vec3 mnGradient(vec3 c, float y, float d) {
  c *= mix(uStyLow, uStyHigh, smoothstep(uStyG.x, uStyG.y, y));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(c, l * uStyFar.rgb, smoothstep(uStyG.z, uStyG.w, d) * uStyFar.w);
}
vec3 mnPaint(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, uStyC.x), 0.0);
  vec3 h = mix(uStyCool, uStyWarm, smoothstep(0.015, 0.2, l));
  return c * mix(vec3(1.0), h, uStyC.y) + uStyC.z;
}
vec3 mnStroke(vec3 base, float r) {
  // (0.47: the textures themselves are painted now - tools/matanui/05b_paint.py. They were photographs cut here into two
  // flat tones along a line uStyP.z wide: camouflage on the ash, tiger stripes on the canyon walls)
  float d = clamp(r, 0.4, 1.8) - 1.0;
  return base * (1.0 + d * uStyP.w) * mix(vec3(1.0), mix(uStyCool, uStyWarm, smoothstep(-uStyP.z, uStyP.z, d)), uStyP.y);
}
#endif
`;

/**
 * The level the game starts with: what the owner last chose (stored), or the config's.
 * @param {{variant?:number, storeKey?:string}} cfg CONFIG.matanui.style
 * @param {{getItem:Function}|null} [store] localStorage, or null
 * @returns {number} 0..3
 */
export function initialStyle(cfg, store) {
  let v = cfg && Number.isInteger(cfg.variant) ? cfg.variant : 0;
  if (store && cfg && cfg.storeKey) {
    try {
      const s = store.getItem(cfg.storeKey);
      if (s !== null && s !== '' && Number.isInteger(Number(s))) v = Number(s);
    } catch (_) { /* storage unavailable */ }
  }
  return clampStyle(v);
}

/** A level brought into 0..3 (anything else: 0). Pure. */
export function clampStyle(v) {
  return Number.isInteger(v) && v >= 0 && v < STYLE_NAMES.length ? v : 0;
}

/** The next level in turn (the pause menu's button). Pure. */
export function nextStyle(v) {
  return (clampStyle(v) + 1) % STYLE_NAMES.length;
}

/**
 * The switch: the level, the shared uniforms and the materials that take part.
 * @param {object} cfg CONFIG.matanui.style
 * @param {{getItem:Function, setItem:Function}|null} [store]
 * @param {Float32Array|null} [grade] the tone-mapping chunk's style grade (nightGrade.js STYLE_GRADE): set at level 3,
 *   zero below it
 */
export function createStyle(cfg, store = null, grade = null) {
  const uniforms = styleUniforms(cfg);
  const materials = new Set();
  let level = initialStyle(cfg, store);
  const g = (cfg && cfg.grade) || {};
  let shown = true;
  const setGrade = () => {
    if (!grade) return;
    grade[0] = shown && level >= 3 ? g.saturation ?? 0.15 : 0;
    grade[1] = shown && level >= 3 ? g.split ?? 0.5 : 0;
  };
  setGrade();
  const api = {
    uniforms,
    get level() { return level; },
    /**
     * Have a material take part: its MN_STYLE define follows the level (the material's onBeforeCompile reads
     * `material.defines.MN_STYLE`, and must merge `uniforms` into its shader's).
     */
    register(mat) {
      mat.defines = Object.assign(mat.defines || {}, { MN_STYLE: level });
      materials.add(mat);
      return mat;
    },
    /** Change the level: every material taking part recompiles once; remembered in the store. */
    set(v) {
      level = clampStyle(v);
      for (const m of materials) { m.defines.MN_STYLE = level; m.needsUpdate = true; }
      setGrade();
      if (store && cfg && cfg.storeKey) { try { store.setItem(cfg.storeKey, String(level)); } catch (_) { /* storage unavailable */ } }
      return level;
    },
    /** The grade on (the island drawn) or off (left: the arenas are never graded). */
    showGrade(on) { if (shown !== !!on) { shown = !!on; setGrade(); } },
    /** Forget a material (its world was left). */
    unregister(mat) { materials.delete(mat); },
    get count() { return materials.size; },
  };
  return api;
}
