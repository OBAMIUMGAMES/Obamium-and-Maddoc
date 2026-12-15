/**
 * THE FLAT AND NOISE PROBES' TWINS (the technical-artist's notes §2.4, production/polish/
 * ta-koro-stage0-render-notes-2026-12-14.md; the owner-approved merge, decision 2). A twin is a new material drawn in
 * place of an original, in the main pass's render list only. It keeps everything that decides which fragments run:
 * the vertex code (sway, sink, waves), discards, alphaTest, side, blending and the depth state. Only the colour
 * computation is cut: the fragment shader's main becomes probeMain, and a new main calls it and then writes one flat
 * colour, or a per-pixel hash of the pixel and the frame ('noise'). flat minus noise measures what framebuffer
 * compression and transaction elimination save.
 *
 * The originals are never touched. No onBeforeCompile, define, customProgramCacheKey or needsUpdate is added to a
 * game material, and its userData object stays its own. Twins get their own program keys.
 *
 * - Ordinary materials: clone() with the original's userData swapped for {} meanwhile, because Material.copy
 *   JSON-copies userData and three.js objects there would throw or lose their identity. The twin gets a shallow
 *   copy instead. The original's `defines` are copied too, because a subclass's copy() resets them
 *   (MeshStandardMaterial.copy writes { STANDARD: '' }). onBeforeCompile is wrapped (the original's runs first),
 *   and customProgramCacheKey is the original's plus a probe suffix. The game's onBeforeCompile bodies only assign
 *   shared uniforms and edit strings; none keeps the shader object, so calling them for a twin is safe.
 * - ShaderMaterial and RawShaderMaterial: new orig.constructor() (the base class when that constructor needs
 *   arguments), then Material.prototype.copy only, then the shaders, defines (a copy), extensions, glslVersion, fog,
 *   lights, clipping and wireframe. `uniforms` is a new container holding the original's { value } objects, so
 *   animated values stay live and no texture is cloned: a cloned pack texture would upload nothing, because its
 *   data is freed after upload. The fragment shader is flattened at once, or in a wrapped onBeforeCompile when the
 *   original has one.
 *
 * Main thread only. three r170 behaviour read for this: Material.copy's JSON userData, the default
 * customProgramCacheKey (the onBeforeCompile source), and WebGLProgram's `#define gl_FragColor pc_fragColor`, which
 * is absent for GLSL3 (tests/unit/perf/diag-flat.test.mjs).
 */
import { Material, ShaderMaterial, RawShaderMaterial, GLSL3 } from 'three';

/** The probes drawn with twins. */
export const PROBE_MODES = Object.freeze(['flat', 'noise']);
const INFO = new WeakMap();   // twin -> { orig, mode, version, flattened }
const MAIN = /\bvoid\s+main\s*\(/g;
const OUT_VAR = /(?:^|[;{}])\s*(?:layout\s*\([^)]*\)\s*)?out\s+(?:(?:highp|mediump|lowp)\s+)?vec4\s+([A-Za-z_]\w*)\s*;/m;
const SYNC = ['visible', 'opacity', 'alphaTest', 'map', 'alphaMap', 'side', 'transparent', 'blending', 'depthWrite', 'depthTest', 'colorWrite'];

/**
 * The noise probe's shared frame counter, one `{ value }` for every twin. The host adds 1 to it each frame.
 * @example const pu = probeUniforms(); ... pu.uProbeFrame.value++;   // once a frame while 'noise' is on
 */
export function probeUniforms() { return { uProbeFrame: { value: 0 } }; }

// the source with its comments blanked to spaces (same length, newlines kept): GLSL has no string literals
const maskComments = (src) => src.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
const f4 = (x) => (+x).toFixed(4);
const rgbOf = (c) => (Array.isArray(c) ? c : [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]);

function tail(mode, target, rgb, alpha, glsl3) {
  const L = [`// (diag probe '${mode}': diagFlat.js)`];
  if (mode === 'noise') {
    L.push('uniform float uProbeFrame;');
    if (glsl3) {
      L.push(
        'highp uint probeHash(highp uvec2 p, highp uint f) {',
        '  highp uint h = p.x * 0x8da6b343u ^ p.y * 0xd8163841u ^ f * 0xcb1ab31fu;',
        '  h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u;',
        '  return h;',
        '}',
        'vec3 probeNoise() {',
        '  highp uint h = probeHash(uvec2(gl_FragCoord.xy), uint(uProbeFrame));',
        '  return vec3(uvec3(h, h >> 8u, h >> 16u) & 255u) * (1.0 / 255.0);',
        '}');
    } else {
      // (GLSL ES 1.00 has no unsigned integers: a float hash of the pixel and the frame)
      L.push(
        'vec3 probeNoise() {',
        '  vec3 p = fract(vec3(floor(gl_FragCoord.xy), uProbeFrame) * vec3(0.1031, 0.1030, 0.0973));',
        '  p += dot(p, p.yxz + 33.33);',
        '  return fract((p.xxy + p.yxx) * p.zyx);',
        '}');
    }
    L.push('#define PROBE_RGB probeNoise()');
  } else {
    const [r, g, b] = rgbOf(rgb);
    L.push('#ifndef PROBE_RGB', `#define PROBE_RGB vec3(${f4(r)}, ${f4(g)}, ${f4(b)})`, '#endif');
  }
  L.push('#ifndef PROBE_A', `#define PROBE_A ${f4(alpha)}`, '#endif');
  L.push(`void main() { probeMain(); ${target} = vec4(PROBE_RGB, PROBE_A); }`);
  return L.join('\n') + '\n';
}

/**
 * Flatten a fragment shader. Every `void main(` outside comments (also `main(void)`, any whitespace; never a function
 * like mainColor) becomes `void probeMain(`, and a main is appended that calls it and then writes
 * vec4(PROBE_RGB, PROBE_A). It writes to the shader's own `out vec4` when it declares one (GLSL 3), else to
 * gl_FragColor (three's define for its output). Discards and early returns in the original still apply.
 * @param {string} src the fragment shader (as onBeforeCompile receives it, or a ShaderMaterial's)
 * @param {'flat'|'noise'} mode
 * @param {{rgb?:number|number[], alpha?:number, glsl3?:boolean}} [o] `rgb`: the flat colour (0xRRGGBB or [r, g, b]
 *   0..1; CONFIG.perf.diag.flatColor); `alpha`: PROBE_A (1 opaque; blending costs the same at any value); `glsl3`:
 *   false for a GLSL ES 1.00 raw shader (a float hash then)
 * @returns {string|null} null when the shader has no main: the caller leaves that material as it is and reports it
 * @example shader.fragmentShader = flatten(shader.fragmentShader, 'flat', { rgb: CONFIG.perf.diag.flatColor }) ?? shader.fragmentShader;
 */
export function flatten(src, mode, { rgb = 0x808080, alpha = 1, glsl3 = true } = {}) {
  if (!PROBE_MODES.includes(mode)) throw new RangeError(`flatten: unknown probe '${mode}' (flat | noise)`);
  if (typeof src !== 'string') return null;
  const masked = maskComments(src);
  let out = '', last = 0, found = 0;
  for (const m of masked.matchAll(MAIN)) {
    out += src.slice(last, m.index) + 'void probeMain(';
    last = m.index + m[0].length;
    found++;
  }
  if (!found) return null;
  out += src.slice(last);
  const o = OUT_VAR.exec(masked);
  return out + '\n' + tail(mode, o ? o[1] : 'gl_FragColor', rgb, alpha, glsl3);
}

// a ShaderMaterial's twin, without ShaderMaterial.copy's uniform (and texture) clones
function shaderTwin(orig) {
  let twin = null;
  try { twin = new orig.constructor(); } catch (_) { twin = null; }
  if (!twin || !twin.isShaderMaterial) twin = orig.isRawShaderMaterial ? new RawShaderMaterial() : new ShaderMaterial();
  Material.prototype.copy.call(twin, orig);
  twin.vertexShader = orig.vertexShader;
  twin.fragmentShader = orig.fragmentShader;
  twin.defines = Object.assign({}, orig.defines);
  twin.extensions = Object.assign({}, orig.extensions);
  twin.glslVersion = orig.glslVersion;
  twin.fog = orig.fog; twin.lights = orig.lights; twin.clipping = orig.clipping;
  twin.wireframe = orig.wireframe; twin.wireframeLinewidth = orig.wireframeLinewidth;
  twin.uniforms = { ...orig.uniforms };
  twin.uniformsGroups = Array.isArray(orig.uniformsGroups) ? orig.uniformsGroups.slice() : [];
  if (orig.index0AttributeName !== undefined) twin.index0AttributeName = orig.index0AttributeName;
  if (orig.defaultAttributeValues) twin.defaultAttributeValues = orig.defaultAttributeValues;
  return twin;
}

/**
 * A twin of `orig` for probe `mode` (see the module's notes). Returns null for a mode that is not a twin probe, a
 * ShaderMaterial with no main, or a material that cannot be copied. Twins are new materials: keep them in a Map and
 * dispose() them when the probe goes off or the map changes.
 * @param {THREE.Material} orig
 * @param {'flat'|'noise'} mode
 * @param {{uProbeFrame:{value:number}}|null} [uniforms] probeUniforms(), shared by every twin (noise)
 * @param {{rgb?:number|number[], alpha?:number}} [o] `rgb`: CONFIG.perf.diag.flatColor; `alpha`: default 1, or 0.5
 *   for a transparent original
 * @example let t = twins.get(item.material);
 *   if (!t) twins.set(item.material, t = makeTwin(item.material, D.twin, pu, { rgb: cfg.flatColor }) || item.material);
 *   else if (t !== item.material && syncTwin(t, item.material)) { t.dispose(); twins.delete(item.material); }
 *   item.material = t;
 */
export function makeTwin(orig, mode, uniforms = null, { rgb = 0x808080, alpha } = {}) {
  if (!orig || !orig.isMaterial || !PROBE_MODES.includes(mode)) return null;
  const a = alpha !== undefined ? alpha : orig.transparent ? 0.5 : 1;
  const raw = !!orig.isRawShaderMaterial;
  const glsl3 = !raw || orig.glslVersion === GLSL3 || /#version\s+300\s+es/.test(orig.fragmentShader || '');
  const fo = { rgb, alpha: a, glsl3 };
  const ownCompile = orig.onBeforeCompile !== Material.prototype.onBeforeCompile;
  const frame = uniforms && uniforms.uProbeFrame;
  const ud = orig.userData;
  let twin;
  orig.userData = {};
  try {
    if (orig.isShaderMaterial) {
      twin = shaderTwin(orig);
      if (!ownCompile) {
        const f = flatten(orig.fragmentShader, mode, fo);
        if (f === null) { twin.dispose(); return null; }
        twin.fragmentShader = f;
      }
      if (mode === 'noise' && frame) twin.uniforms.uProbeFrame = frame;
    } else {
      twin = orig.clone();
      if (orig.defines !== undefined) twin.defines = orig.defines ? { ...orig.defines } : orig.defines;
    }
  } catch (_) {
    return null;
  } finally {
    orig.userData = ud;
  }
  twin.userData = { ...ud };
  const info = { orig, mode, version: orig.version, flattened: orig.isShaderMaterial && !ownCompile ? true : null };
  INFO.set(twin, info);
  if (!orig.isShaderMaterial || ownCompile) {
    twin.onBeforeCompile = (s, r) => {
      orig.onBeforeCompile(s, r);
      const f = flatten(s.fragmentShader, mode, fo);
      info.flattened = f !== null;
      if (f === null) return;   // (no main left: drawn as the original's step left it; twinInfo says so)
      s.fragmentShader = f;
      if (mode === 'noise' && frame && s.uniforms) s.uniforms.uProbeFrame = frame;
    };
  }
  const tag = `${mode}-${Array.isArray(rgb) ? rgb.join(',') : (+rgb).toString(16)}-${a}`;
  twin.customProgramCacheKey = () => `${orig.customProgramCacheKey()}|probe-${tag}-1`;
  if (orig.onBeforeRender !== Material.prototype.onBeforeRender) {
    twin.onBeforeRender = (renderer, scene, camera, geometry, object, group) => orig.onBeforeRender(renderer, scene, camera, geometry, object, group);
  }
  return twin;
}

/**
 * Once a frame while the probe is on: copy from the original what game code changes as it runs (visible, opacity,
 * alphaTest, map, alphaMap, side, transparent, blending, depthWrite, depthTest, colorWrite). Only values that differ
 * are assigned. Returns true when the twin must be rebuilt: the original took a needsUpdate (its version moved), or
 * `twin` is not a twin made here.
 * @example if (syncTwin(twin, orig)) { twin.dispose(); twin = makeTwin(orig, D.twin, pu); }
 */
export function syncTwin(twin, orig) {
  for (let i = 0; i < SYNC.length; i++) {
    const k = SYNC[i], v = orig[k];
    if (twin[k] !== v) twin[k] = v;
  }
  const info = INFO.get(twin);
  return !info || info.version !== orig.version;
}

/**
 * What is known of a twin: `{orig, mode, version, flattened}`. `flattened` is null until its first compile, then
 * whether a main was found. Returns null for a material that is not a twin made here.
 * @example if (twinInfo(t)?.flattened === false) report.push(`not flattened: ${t.name || t.type}`);
 */
export function twinInfo(twin) { return INFO.get(twin) || null; }
