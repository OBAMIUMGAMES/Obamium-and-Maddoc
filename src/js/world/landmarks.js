/**
 * The landmarks, drawn and walked on (production/landmarks/README.md): the stone Toa head carved into its massif with
 * the terrace, the stairs and the viaduct to Kini-Nui; the Great Telescope on its sea stack, the natural arch to the
 * coast and the stair cut in the cliff. Made from assets/world/landmarks (tools/landmarks/game_export.mjs).
 *
 * A landmark is a few meshes - one per material - at the level of detail its distance is worth (all three levels are
 * made once: a landmark is seen from across the island). Its pictures are baked (colour with its occlusion folded in,
 * a normal map): one lit material each, shaded by the island's large shadows as the villages are (structures.js).
 * The sun's shadow is thrown by its coarsest level, drawn into the shadow map only.
 *
 * Its ground is a MOUND (ground.js): the top of what is drawn, so a body climbs its stairs, walks its terrace, its
 * deck and its arch, is stopped by its walls and may jump off anywhere - no rail, no invisible wall.
 *
 * A landmark listed with `copies` (a village's house: tools/landmarks/village_po.py) stands wherever the island's
 * structures put a piece `lm/<id>` (tools/matanui/09_structures.py). Its copies share its meshes: one instanced mesh
 * per material and level, each copy at the level its own distance is worth, each on its own mound.
 */
import * as THREE from 'three';
import { cliffCorners } from './cliffs.js';
import { streamReach } from './textureStream.js';
import { HORIZON_GLSL, horizonFallback } from './horizon.js';
import { sinceNoon, skyAt } from './daynight.js';
import { createFires, firePlaces } from './fires.js';
import { onGpuOnly } from './gpuOnly.js';
import { parseLandmark, landmarkParts, landmarkMound, landmarkLevel, drawnParts } from './landmarksData.js';

const _m4 = new THREE.Matrix4(), _m5 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0), _qp = new THREE.Quaternion(), _ax = new THREE.Vector3(1, 0, 0);
const _frustum = new THREE.Frustum(), _sphere = new THREE.Sphere();
/** A caster is in the shadow pass only: none of its instances in the frame's own. */
function castBegin() { this.count = this.userData.cast; }
function castEnd() { this.count = 0; }
const REFILL = 2;             // m the viewer moves before the copies' levels are looked at again

const FRAG_PARS = /* glsl */`
${HORIZON_GLSL}
uniform float uSunComp, uFill;
varying vec2 vWXZ;
`;
const FRAG_LIGHT = /* glsl */`
{
  float mnShade = mnSky(vWXZ);
  vec3 mnSun = reflectedLight.directDiffuse * uSunComp;
  reflectedLight.directDiffuse = mnSun * mnShade;
  reflectedLight.directSpecular *= uSunComp * mnShade;
  reflectedLight.indirectDiffuse += mnSun * (1.0 - mnShade) * uFill;
#ifdef USE_ENVMAP
  reflectedLight.indirectSpecular *= mix(0.45, 1.0, mnShade);   // (a metal in the island's shadow reflects less sky)
#endif
}
`;

/**
 * What a metal landmark reflects (the Suvas' gold masks): the island's day as a small panorama - a blue zenith, a warm
 * bright horizon, the brown ground under it. Without it a metal (no diffuse colour of its own) would show nearly
 * black but for the sun's highlight. Linear values; made once, shared.
 */
let metalEnvTex = null;
function metalEnv() {
  if (metalEnvTex) return metalEnvTex;
  const W = 64, H = 32, d = new Float32Array(W * H * 4);
  const zen = [0.30, 0.48, 0.80], hor = [1.05, 0.95, 0.80], gnd = [0.26, 0.21, 0.16], deep = [0.10, 0.08, 0.06];
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  for (let j = 0; j < H; j++) {
    const e = ((j + 0.5) / H - 0.5) * Math.PI;              // elevation, row 0 straight down
    const c = e >= 0 ? mix(hor, zen, Math.min(1, Math.sin(e) / 0.85)) : mix(gnd, deep, Math.min(1, -Math.sin(e) / 0.7));
    for (let i = 0; i < W; i++) d.set([c[0], c[1], c[2], 1], (j * W + i) * 4);
  }
  metalEnvTex = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType);
  metalEnvTex.mapping = THREE.EquirectangularReflectionMapping;
  metalEnvTex.colorSpace = THREE.LinearSRGBColorSpace;
  metalEnvTex.magFilter = metalEnvTex.minFilter = THREE.LinearFilter;
  metalEnvTex.needsUpdate = true;
  return metalEnvTex;
}

/** A landmark material: lit by the scene, its sun undimmed (uSunComp) and shaded by the island's horizon. */
/** `afloat` (water.js): every point rides the sea's swell under it, so a leaf lies along the wave. `ice` (linear r, g, b): the light
 * that comes through ice from its other side, so that its shaded faces are blue and not the grey of a stone. */
/**
 * Doors and windows that are dark by day and lit at night (tools/landmarks/hours.mjs marks them in the corners' alpha: 255 - (16 * house
 * + light); a corner not marked is 255). The houses light up one after another within the evening, each opening of a piece and each copy
 * of it at its own moment (daynight.js windowsAt: the same sum).
 * `pane`: the opening itself, unlit, black or its night colour; otherwise the wall round it, which catches the light.
 */
const HOURS_VERT = /* glsl */`
{
  float hm = floor((1.0 - color.a) * 255.0 + 0.5), hl = mod(hm, 16.0) / 15.0;
  vec2 hp = modelMatrix[3].xz;
#ifdef USE_INSTANCING
  hp += instanceMatrix[3].xz;
#endif
  float own = fract(floor(hm / 16.0) / 16.0 + fract(sin(dot(floor(hp * 2.0), vec2(12.9898, 78.233))) * 43758.5453));
  vHours = hl * smoothstep(0.0, uHours.w, uHours.x - mix(uHoursOn.x, uHoursOn.y, own)) * (1.0 - smoothstep(0.0, uHours.w, uHours.x - mix(uHoursOff.x, uHoursOff.y, own)));
  vPane = step(0.03, hl);
}`;
const HOURS_PARS = 'uniform vec4 uHours;\nuniform vec2 uHoursOn, uHoursOff;\nvarying float vHours, vPane;';
function keepHours(mat, H, village, pane) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  const colour = H.glow[village][pane ? 'pane' : 'wall'];
  mat.onBeforeCompile = (shader, renderer) => {
    if (before) before.call(mat, shader, renderer);
    Object.assign(shader.uniforms, H.uniforms, { uHoursGlow: { value: colour } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${HOURS_PARS}`)
      .replace('#include <color_vertex>', `#include <color_vertex>\n${HOURS_VERT}${H.glow[village].always ? '\nvHours = floor(mod(floor((1.0 - color.a) * 255.0 + 0.5), 16.0)) / 15.0;' : ''}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHoursGlow;\nvarying float vHours, vPane;');
    if (pane) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
if (vPane > 0.5) diffuseColor.rgb = mix(vec3(0.0035, 0.0033, 0.0032), diffuseColor.rgb * uHoursGlow, vHours);`);
    } else {
      // (the wall's own picture under the light, without the corners' shade: by day that shade is what makes it dark in there)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\nvec3 hoursOn = diffuseColor.rgb / max(vColor.rgb, vec3(0.004));')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += hoursOn * uHoursGlow * vHours * (0.35 + 0.65 * vHours);')
        // (lamp light keeps its colour: the night grade turned its fading edge purple)
        .replace('#include <tonemapping_fragment>', THREE.ShaderChunk.tonemapping_fragment.replace('mnGradeIn(gl_FragColor.rgb)', 'mix(mnGradeIn(gl_FragColor.rgb), gl_FragColor.rgb, clamp(vHours * 4.0, 0.0, 1.0))'));
    }
  };
  mat.customProgramCacheKey = () => `${key ? key.call(mat) : 'basic'}-hours-${pane ? 'p' : 'w'}${H.glow[village].always ? 'a' : ''}`;
  return mat;
}

function litMaterial(U, params, afloat = null, ice = null) {
  const mat = new THREE.MeshStandardMaterial(params);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
#ifdef USE_INSTANCING
vWXZ = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;   // (a copy stands where its own matrix puts it: without it every copy took the shade of the island's middle)
#else
vWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;
#endif`);
    if (afloat) {
      Object.assign(shader.uniforms, afloat.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${afloat.glsl}`)
        // (a copy is turned about the upright and scaled alike all ways: its own y is the world's, over its scale)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
transformed.y += seaLift((modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz) / length(instanceMatrix[1].xyz);
#endif`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}${ice ? `\nreflectedLight.indirectDiffuse += vec3(${ice.map((v) => v.toFixed(4)).join(', ')}) * diffuseColor.rgb;` : ''}`);
  };
  mat.customProgramCacheKey = () => `matanui-landmark-2-${params.map ? 't' : 'c'}${params.envMap ? 'e' : ''}${afloat ? 'f' : ''}${ice ? `i${ice.join()}` : ''}`;
  return mat;
}

/**
 * Stone and sand painted over the world from three sides, by the way a face looks (game_export.mjs PO_STONE): no picture is laid on a
 * piece, so none is stretched and none ends where a house grows out of its ledge. `def.tri`: metres a picture covers; `def.bump`: how
 * strong its relief; `def.far`: a wide rock wall is also seen at a larger scale, the more the farther off, so that nothing repeats.
 * A side a face hardly looks to is not read at all: most faces read one or two pictures, not three.
 * `def.over` (one skin of sand and gravel): the second picture shows through where the corner's fourth number says so, its stones first
 * by their own height; `def.fades`: that number says instead how far the skin is there (it thins out over the island's own sand).
 * `def.moss` (a carving that has stood in the wet for ages: the Kaukau of Naho Falls): the colour of what grows where it faces up;
 * with `def.damp` (the Toa head's terrace and bridge, amaja.py) it grows where a corner's fourth number is low instead, on walls too,
 * out of the stone's own cracks first.
 */
function triMaterial(U, params, def, maps) {
  const mat = new THREE.MeshStandardMaterial({ ...params, ...(def.fades ? { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 } : {}) });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, maps);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;\nvarying vec3 vTriP, vTriN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  vec4 p = vec4(transformed, 1.0);
  vec3 n = objectNormal;
#ifdef USE_INSTANCING
  p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
#endif
  p = modelMatrix * p;
  vTriP = p.xyz; vWXZ = p.xz; vTriN = normalize(mat3(modelMatrix) * n);
}`);
    const M = def.tri.toFixed(2), flat = !!def.over;
    const pars = /* glsl */`
uniform sampler2D uTriC, uTriN;${flat ? '\nuniform sampler2D uOverC, uOverN;' : ''}
varying vec3 vTriP, vTriN;
vec3 triW, triQ, triX, triY;${flat ? '\nfloat triOver;' : ''}
vec3 triRead(sampler2D t, vec3 q, vec3 dx, vec3 dy) {
  vec3 c = vec3(0.0);
  if (triW.x > 0.0) c += triW.x * textureGrad(t, vec2(q.z, -q.y), vec2(dx.z, -dx.y), vec2(dy.z, -dy.y)).rgb;
  if (triW.y > 0.0) c += triW.y * textureGrad(t, vec2(q.x, -q.z), vec2(dx.x, -dx.z), vec2(dy.x, -dy.z)).rgb;
  if (triW.z > 0.0) c += triW.z * textureGrad(t, vec2(q.x, -q.y), vec2(dx.x, -dx.y), vec2(dy.x, -dy.y)).rgb;
  return c;
}
`;
    const colour = flat ? /* glsl */`
{
  vec2 q = vec2(vTriP.x, -vTriP.z);
  vec3 cs = texture2D(uTriC, q / ${M}).rgb, cf = texture2D(uTriC, q / 23.0 + vec2(0.37, -0.37)).rgb;
  cs = mix(cs, cf, 0.35 + 0.5 * smoothstep(30.0, 140.0, length(vViewPosition)));
${def.fades ? '  triOver = 0.0;' : `  triOver = 0.0;
  if (vColor.a > 0.06) {
    vec3 cg = texture2D(uOverC, q / 4.0).rgb;
    float hg = clamp((dot(cg, vec3(0.3333)) - 0.375) / 0.093, -1.6, 1.6);
    triOver = smoothstep(0.34, 0.66, vColor.a + hg * 0.16);
    cs = mix(cs, cg, triOver);
  }
  diffuseColor.a = 1.0;`}
  diffuseColor.rgb *= cs;
}` : /* glsl */`
triW = pow(abs(normalize(vTriN)), vec3(5.0));
triW = max(triW / (triW.x + triW.y + triW.z) - 0.04, 0.0);
triW /= triW.x + triW.y + triW.z;
triQ = vTriP / ${M}; triX = dFdx(triQ); triY = dFdy(triQ);
{
  vec3 t = triRead(uTriC, triQ, triX, triY);
${def.far ? '  t = mix(t, triRead(uTriC, triQ * 0.273 + vec3(0.31, -0.31, -0.31), triX * 0.273, triY * 0.273), 0.30 + 0.55 * smoothstep(25.0, 110.0, length(vViewPosition)));\n' : ''}  diffuseColor.rgb *= t;
${def.moss && def.damp ? `  float damp = 1.0 - vColor.a;
  if (damp > 0.12) {
    float lum = dot(t, vec3(0.3333)), wide = texture2D(uTriC, vTriP.xz * 0.043 + vTriP.y * 0.031).g;
    float grows = smoothstep(0.0, 0.20, damp - 0.76 + (wide - 0.72) * 0.45 + (0.72 - lum) * 0.45 + 0.05 * normalize(vTriN).y);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${def.moss.map((v) => v.toFixed(4)).join(', ')}) * (0.45 + 0.75 * lum) * (0.62 + 0.5 * smoothstep(0.5, 0.95, damp)), grows * 0.94);
  }\n` : def.moss ? `  float up = normalize(vTriN).y;
  if (up > 0.2) {
    float lum = dot(t, vec3(0.3333)), wide = texture2D(uTriC, vTriP.xz * 0.043 + vTriP.y * 0.021).g;
    float grows = smoothstep(0.0, 0.16, up - 0.62 + (wide - 0.72) * 1.1 + (lum - 0.72) * 0.35);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${def.moss.map((v) => v.toFixed(4)).join(', ')}) * (0.55 + 0.6 * lum), grows);
  }\n` : ''}}`;
    const relief = flat ? /* glsl */`
{
  vec2 q = vec2(vTriP.x, -vTriP.z), d = (texture2D(uTriN, q / ${M}).xy * 2.0 - 1.0) * ${def.bump.toFixed(2)};
  if (triOver > 0.0) d = mix(d, texture2D(uOverN, q / 4.0).xy * 2.0 - 1.0, triOver);
  normal = normalize(normal + mat3(viewMatrix) * vec3(d.x, 0.0, -d.y));
}` : /* glsl */`
{
  vec3 d = vec3(0.0);
  if (triW.x > 0.0) { vec2 a = textureGrad(uTriN, vec2(triQ.z, -triQ.y), vec2(triX.z, -triX.y), vec2(triY.z, -triY.y)).xy * 2.0 - 1.0; d += triW.x * vec3(0.0, a.y, a.x); }
  if (triW.y > 0.0) { vec2 a = textureGrad(uTriN, vec2(triQ.x, -triQ.z), vec2(triX.x, -triX.z), vec2(triY.x, -triY.z)).xy * 2.0 - 1.0; d += triW.y * vec3(a.x, 0.0, a.y); }
  if (triW.z > 0.0) { vec2 a = textureGrad(uTriN, vec2(triQ.x, -triQ.y), vec2(triX.x, -triX.y), vec2(triY.x, -triY.y)).xy * 2.0 - 1.0; d += triW.z * vec3(a.x, a.y, 0.0); }
  normal = normalize(normal + mat3(viewMatrix) * d * ${def.bump.toFixed(2)});
}`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}${pars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colour}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${relief}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `matanui-tri-1-${def.tri}-${def.bump}${def.far ? 'f' : ''}${def.over ? 'o' : ''}${def.fades ? 'e' : ''}${def.moss ? `m${def.moss.join()}` : ''}${def.damp ? 'd' : ''}`;
  return mat;
}

/**
 * Build the landmarks.
 * @param {object} o
 * @param {{list:object, files:Object<string, Uint8Array>}} o.data the listing (landmarks.json) and each landmark's file
 * @param {Object<string, {colour:THREE.Texture, normal:THREE.Texture}>} o.textures by `<id>_<material>` (loader.js)
 * @param {object} [o.stream] what brings the pictures' larger levels as they are neared (textureStream.js; loader.js)
 * @param {import('./ground.js').Ground} o.ground the island's ground rules: each landmark's mound is added to it
 * @param {object} o.cfg CONFIG.matanui.landmarks
 * @param {{uniforms:object}} [o.horizon] the island's horizon (horizon.js)
 * @param {Map<string, {x:number, y:number, z:number, yaw:number, s?:number}[]>} [o.copies] where each `copies` landmark
 *   stands (`s`: times its size)
 * @param {(name:string, moss:number)=>THREE.Material} [o.groundMaterial] the ground's shader for a part of the ground
 *   `name`'s own stone; `moss` 0..1: how far its green is an old carving's own growth, not turf on what lies flat
 * @param {object} [o.windows] when the villages' doors and windows are lit, and in what colour (CONFIG.matanui.daynight.windows)
 * @param {(span:number[])=>THREE.Material} [o.spout] the shader for a landmark's own falling water (water.js)
 * @param {{glsl:string, uniforms:object}} [o.afloat] the sea's swell (water.js `afloat`): a landmark listed `afloat` rides it
 */
export function createLandmarks(o) {
  const { data, ground, cfg } = o;
  const group = new THREE.Group();
  group.name = 'landmarks';
  const sky = o.horizon || horizonFallback();
  const U = { ...sky.uniforms, uSunComp: { value: 1 }, uFill: { value: cfg.fill } };
  const tint = new THREE.Color().fromArray(cfg.tint || [1, 1, 1]);
  const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const materials = [];
  const stats = { drawn: 0, triangles: 0, levels: {} };
  const sites = [];
  const W = o.windows, hours = !W ? null : {
    glow: Object.fromEntries(Object.entries(W.glow).map(([v, g]) => [v, { pane: new THREE.Vector3(...g.pane), wall: new THREE.Vector3(...g.wall), always: !!g.always }])),
    uniforms: { uHours: { value: new THREE.Vector4(0, 0, 0, W.ease) }, uHoursOn: { value: new THREE.Vector2(sinceNoon(W.on[0]), sinceNoon(W.on[1])) },
      uHoursOff: { value: new THREE.Vector2(sinceNoon(W.off[0]), sinceNoon(W.off[1])) } },
  };
  const skies = [];                        // the sky and its light as a hall's windows show them (Ko-Koro's Sanctum): they follow the sun
  const pictures = new Map();               // a landmark's id -> its streamed pictures (textureStream.js)
  const sharedMaterials = new Map();        // a repeating picture many pieces are built of (Ta-Koro's masonry): one material for all
  const streamed = { x: NaN, z: NaN };
  let viewed = false;                       // whether a camera has been given (view): until then every copy is drawn

  /** What throws a landmark's shadow: its geometry in the shadow pass only, `n` places. */
  function casterOf(L, name, geo, n) {
    const caster = new THREE.InstancedMesh(geo, shadowOnly, n);
    caster.name = `${L.id}:${name}:shadow`;
    caster.castShadow = true;
    caster.receiveShadow = false;
    caster.frustumCulled = false;             // (its instances are chosen: castFrom)
    caster.userData.cast = n;
    caster.count = 0;
    caster.onBeforeShadow = castBegin;
    caster.onAfterShadow = castEnd;
    return caster;
  }

  /** The light of what hangs clear of the island's horizon: the same shader, a horizon that hides nothing. */
  let openU = null, openHorizon = null;
  function openSky() {
    if (!openU) { openHorizon = horizonFallback(); openU = { ...U, ...openHorizon.uniforms }; }
    return openU;
  }

  /** A landmark's material `name`: its baked pictures, or its plain colour. */
  function materialOf(L, name) {
    const def = L.materials[name] || {};
    // (`open`: it hangs high over the ground, clear of the horizon the ground under it lies behind)
    const key = def.shared && def.shared + (def.tri ? `:${def.tri}${def.over ? ':over' : ''}${def.fades ? ':fades' : ''}${def.tint ? `:${def.tint.join()}` : ''}${def.moss ? ':moss' : ''}${def.damp ? ':damp' : ''}` : '') + (L.open ? ':open' : '') + (def.hours ? ':hours' : ''), light = L.open ? openSky() : U;
    if (key && sharedMaterials.has(key)) {
      const m = sharedMaterials.get(key);
      if (m.own.length) pictures.set(L.id, [...(pictures.get(L.id) || []), ...m.own]);
      return { mat: m.mat, textured: m.textured, tones: true };
    }
    const t = o.textures && o.textures[def.shared || `${L.id}_${name}`];
    // (its corners' own tones, times the picture or the colour: stored over `tones`, so that a stone may be lighter than either)
    const tones = def.tones ? { vertexColors: true } : {}, lift = (def.tones || 1) * (def.light || 1);
    // a metal (its ORM says so): the sky to reflect, and its own, smoother roughness range
    const metal = (def.metalness ?? 0) > 0.5;
    const rr = metal ? (cfg.metalRoughness || [0.25, 0.7]) : cfg.roughness;
    // (a part of the island's own stone: the ground's shader paints it, as it does the cliffs)
    if (def.ground && o.groundMaterial) { const mat = o.groundMaterial(def.ground, (cfg.moss && cfg.moss[name]) || 0); return { mat, textured: false, stone: true }; }
    // (falling water of its own, Naho Falls' triangle: the waterfalls' own shader - water.js `spout`)
    if (def.fall && o.spout) { const mat = o.spout(cfg.spout); materials.push(mat); return { mat, textured: true, water: true }; }
    // (painted over the world, not laid on the piece: its pictures are the shader's own)
    const over = def.over && o.textures && o.textures[def.over];
    const maps = t && def.tri ? { uTriC: { value: t.colour }, uTriN: { value: t.normal }, ...(over ? { uOverC: { value: over.colour }, uOverN: { value: over.normal } } : {}) } : null;
    const mat = maps
      ? triMaterial(light, { color: tint.clone().multiply(new THREE.Color().fromArray(def.tint || [1, 1, 1])).multiplyScalar(lift), ...tones, roughness: Math.max(rr[0], Math.min(rr[1], def.roughness ?? 0.85)), metalness: 0 }, def, maps)
      : t
      ? litMaterial(light, { map: t.colour, normalMap: t.normal, normalScale: new THREE.Vector2(cfg.normal, -cfg.normal), color: tint.clone().multiplyScalar(lift), ...tones,
        roughness: Math.max(rr[0], Math.min(rr[1], def.roughness ?? 0.85)), metalness: def.metalness ?? 0,
        ...(metal ? { envMap: metalEnv(), envMapIntensity: cfg.metalEnv ?? 1 } : {}) }, L.afloat && o.afloat, def.ice ? cfg.ice : null)
      : def.beam                                                       // (a shaft of light in the air of a hall: added to what stands behind it)
        ? new THREE.MeshBasicMaterial({ color: new THREE.Color().fromArray(def.factor || [1, 1, 1]), transparent: true, opacity: cfg.beam ?? 0.07, depthWrite: false, side: THREE.DoubleSide })
      : def.unlit
        ? new THREE.MeshBasicMaterial({ color: new THREE.Color().fromArray(def.factor || [0, 0, 0]).multiplyScalar(lift), ...tones })    // (its own light, or none)
        : litMaterial(light, { color: new THREE.Color().fromArray(def.factor || [0.5, 0.5, 0.5]).multiply(tint).multiplyScalar(lift), ...tones, roughness: def.roughness ?? 0.7, metalness: def.metalness ?? 0,
          ...(metal ? { envMap: metalEnv(), envMapIntensity: cfg.metalEnv ?? 1 } : {}) }, null, def.ice ? cfg.ice : null);      // (a statue's gold)
    if (maps) mat.userData.pictures = Object.values(maps);
    if (hours && !maps && !t && (def.beam || /_day$/.test(name))) skies.push({ mat, beam: !!def.beam, by: def.beam ? mat.opacity : mat.color.clone() });
    if (def.hours && hours) keepHours(mat, hours, def.hours, !!def.pane);
    materials.push(mat);
    // (its pictures' larger levels come and go with the viewer: `follow`)
    const own = [];
    if (t && t.heads && o.stream) {
      if (t.heads[0]) own.push(o.stream.use(t.heads[0], t.colour, (x) => { if (maps) maps.uTriC.value = x; else mat.map = x; }));
      if (t.heads[1]) own.push(o.stream.use(t.heads[1], t.normal, (x) => { if (maps) maps.uTriN.value = x; else mat.normalMap = x; }));
      if (over && over.heads) {
        if (over.heads[0]) own.push(o.stream.use(over.heads[0], over.colour, (x) => { maps.uOverC.value = x; }));
        if (over.heads[1]) own.push(o.stream.use(over.heads[1], over.normal, (x) => { maps.uOverN.value = x; }));
      }
      if (!pictures.has(L.id)) pictures.set(L.id, []);
      pictures.get(L.id).push(...own);
    }
    const textured = !!t && !maps;                                   // (what is painted over the world needs no picture coordinates)
    if (key) sharedMaterials.set(key, { mat, own, textured });
    return { mat, textured, tones: !!def.tones };
  }
  function geometryOf(a, textured, stone, tones, keep = false) {
    const geo = new THREE.BufferGeometry();
    if (stone && a.color) {
      const c = cliffCorners(a);
      geo.setAttribute('position', new THREE.BufferAttribute(c.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(c.normal, 3));
      geo.setAttribute('aCliff', new THREE.BufferAttribute(c.aCliff, 4, true));
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      return onGpuOnly(geo);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
    const dir = a.normal instanceof Int16Array;      // (data/dracomesh.js: directions in fours of 16 bits)
    geo.setAttribute('normal', new THREE.BufferAttribute(a.normal, dir ? 4 : 3, dir));
    if (a.uv && textured) geo.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
    if (tones && a.color) geo.setAttribute('color', new THREE.BufferAttribute(a.color, 4, true));
    geo.setIndex(new THREE.BufferAttribute(a.index, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return keep ? geo : onGpuOnly(geo);
  }

  /** A landmark that stands many times: instanced meshes per material and level, a mound per copy. */
  function buildCopies(L, parts, list) {
    const holder = new THREE.Group();
    holder.name = `landmark:${L.id}`;
    const n = list.length;
    const levels = [[], [], []], places = [], casters = [], tris = [0, 0, 0], box = new THREE.Box3();
    for (const [name, e] of drawnParts(parts)) {
      const { mat, textured, tones } = materialOf(L, name);
      e.lods.forEach((a, k) => {
        if (!a) return;
        const geo = geometryOf(a, textured, false, tones);
        if (k === 0) box.union(geo.boundingBox);
        const mesh = new THREE.InstancedMesh(geo, mat, n);
        mesh.name = `${L.id}:${name}:${k}`;
        // (one list of places a level, whatever the number of its materials)
        if (places[k]) mesh.instanceMatrix = places[k]; else (places[k] = mesh.instanceMatrix).setUsage(THREE.DynamicDrawUsage);
        mesh.count = 0;
        mesh.frustumCulled = false;             // (its copies are culled one by one: view)
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        holder.add(mesh);
        levels[k].push(mesh);
        tris[k] += a.index.length / 3;
        if (k === L.shadow && cfg.shadows) {
          const caster = casterOf(L, name, geo, n);
          if (casters.length) caster.instanceMatrix = casters[0].instanceMatrix;
          casters.push(caster);
          holder.add(caster);
        }
      });
    }
    // (`sink`: the caster, a coarser level, let down so far that nowhere it stands out of the drawn one and shades it in
    // patches - a wide leaf, all but flat)
    const down = new THREE.Matrix4().makeTranslation(0, -(L.sink || 0), 0);
    for (const c of list) c.cast = new THREE.Matrix4().multiplyMatrices(down, c.matrix);
    group.add(holder);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    // (`mound: false`: walked on by its site's decks instead - a treetop deck a body passes under is no hill)
    const mound = L.mound === false ? null : landmarkMound(parts, cfg.moundCell, L.clear || [], L.seam);
    for (const c of list) {
      c.centre = sphere.center.clone().applyMatrix4(c.matrix);
      c.level = -1;
      c.drawn = c.casts = -1;
      c.top = box.max.y * (c.s || 1) + c.y;
      c.radius = sphere.radius * (c.s || 1) * Math.max(1, c.sz || 1);
      if (c.p) c.top = c.centre.y + c.radius;                       // (pitched: its box is no measure of its top)
      // (`air`: it hangs over a way - a battlement over a gate's arch: no ground, whoever comes under it walks on)
      c.mound = mound && !c.air ? ground.addMound({ x: c.x, z: c.z, y: c.y, yaw: c.yaw, s: c.s || 1, g: mound, id: `landmark:${L.id}` }) : null;
    }
    sites.push({ L, holder, copies: list, levels, casters, tris, radius: sphere.radius, last: null, drawnTris: 0, level: -1, mound: null, seen: -1 });
  }

  /** Each copy at the level its distance is worth (looked at again when the viewer has moved). */
  function levelCopies(s, at) {
    if (s.last && Math.hypot(at.x - s.last.x, at.z - s.last.z) < REFILL) return;
    s.last = { x: at.x, z: at.z };
    // (a small piece drawn only close by - `far` - keeps its own distances: the game's one pair is for the great ones)
    const lod = (s.L.far && s.L.lod) || cfg.lod || s.L.lod;
    const far = s.L.far ?? Infinity;   // (a copy further than `far` is not drawn: the pebbles that edge a village's ways)
    let best = 2;
    for (const c of s.copies) {
      const d = Math.max(0, Math.hypot(at.x - c.centre.x, at.z - c.centre.z) - c.radius);
      if (d > far) { c.level = -1; continue; }
      c.level = landmarkLevel(d, lod, c.level, cfg.slack);
      if (c.level < best) best = c.level;
    }
    s.level = best;
    if (!viewed) fillCopies(s, null, null);
  }

  /**
   * The instanced meshes filled with the copies the camera can see: in its view, not behind the ground. Nothing is
   * written while the same copies are seen at the same levels.
   */
  function fillCopies(s, frustum, occlusion) {
    const tested = occlusion && occlusion.version !== s.seen;
    if (tested) s.seen = occlusion.version;
    let changed = false;
    for (const c of s.copies) {
      let k = c.level;
      if (k >= 0 && occlusion) {
        if (tested) c.behind = occlusion.hidden(c.centre.x, c.centre.z, c.radius, c.top);
        if (c.behind) k = -1;
      }
      // (a copy just out of the view stays in the list, one step further than it came in at: a turning camera writes seldom)
      if (k >= 0 && frustum) { _sphere.center.copy(c.centre); _sphere.radius = c.radius + (c.drawn >= 0 ? 6 : 2); if (!frustum.intersectsSphere(_sphere)) k = -1; }
      if (k !== c.drawn) { c.drawn = k; changed = true; }
    }
    if (!changed) return;
    const counts = [0, 0, 0];
    for (const c of s.copies) if (c.drawn >= 0) {
      const i = counts[c.drawn]++;
      if (s.levels[c.drawn].length) s.levels[c.drawn][0].setMatrixAt(i, c.matrix);
    }
    s.drawnTris = 0;
    s.levels.forEach((ms, k) => {
      for (const m of ms) { m.count = counts[k]; m.visible = counts[k] > 0; }
      if (ms.length && counts[k]) upload(ms[0].instanceMatrix, counts[k]);
      s.drawnTris += counts[k] * s.tris[k];
    });
  }
  /** Send the first `n` places of a list. */
  function upload(attr, n) { attr.clearUpdateRanges(); attr.addUpdateRange(0, n * 16); attr.needsUpdate = true; }

  /** Whether a sphere throws a shadow into the sun's shadow map: near enough the line from the viewer to the light. */
  function inShadowBox(centre, radius, at, light, half) {
    const x = centre.x - at.x, y = centre.y - at.y, z = centre.z - at.z, along = x * light.x + y * light.y + z * light.z;
    const r = half * Math.SQRT2 + 2 + radius;
    return x * x + y * y + z * z - along * along < r * r;
  }
  /** The casters filled with what throws a shadow into the map. */
  function castFrom(at, light, half) {
    for (const s of sites) {
      if (!s.casters.length) continue;
      if (!s.copies) { const n = inShadowBox(s.centre, s.radius, at, light, half) ? 1 : 0; for (const m of s.casters) { m.userData.cast = n; m.visible = n > 0; } continue; }
      let n = 0, changed = false;
      for (const c of s.copies) {
        const k = inShadowBox(c.centre, c.radius, at, light, half) ? n++ : -1;
        if (k !== c.casts) { c.casts = k; changed = true; }
      }
      if (!changed) continue;
      for (const c of s.copies) if (c.casts >= 0) s.casters[0].setMatrixAt(c.casts, c.cast);
      for (const m of s.casters) { m.userData.cast = n; m.visible = n > 0; }
      if (n) upload(s.casters[0].instanceMatrix, n);
    }
  }

  /**
   * The camera this frame is drawn from (call before rendering): only the landmarks and the copies it can see are drawn,
   * and only what can throw a shadow into the sun's map is in the shadow pass.
   * @param {THREE.Camera} camera
   * @param {object|null} occlusion the island's skyline (occlusion.js), at this camera
   * @param {{at:{x:number, y:number, z:number}, light:THREE.Vector3, half:number}|null} [shadow] the shadow map's middle,
   *   the way to its light, and half its side
   */
  function view(camera, occlusion, shadow = null) {
    viewed = true;
    _frustum.setFromProjectionMatrix(_m4.multiplyMatrices(camera.projectionMatrix, _m5.copy(camera.matrixWorld).invert()));
    for (const s of sites) {
      if (!s.holder.visible) continue;
      if (s.copies) { fillCopies(s, _frustum, occlusion); continue; }
      if (!occlusion || occlusion.version === s.seen) continue;
      s.seen = occlusion.version;
      s.behind = occlusion.hidden(s.centre.x, s.centre.z, s.radius, s.top);
      s.levels.forEach((g, k) => { g.visible = k === s.level && !s.behind; });
    }
    if (shadow) castFrom(shadow.at, shadow.light, shadow.half);
  }

  /** A part that moves (`moves`: its name; a lift's cage, its rope): one object of its own, set down where it begins, moved by who asked for it. */
  const movers = {};
  function buildMover(L, parts, c) {
    const holder = new THREE.Group();
    holder.name = `landmark:${L.id}`;
    holder.position.set(c.x, c.y, c.z);
    holder.rotation.y = c.yaw;
    for (const [name, e] of drawnParts(parts)) {
      if (!e.lods[0]) continue;
      const { mat, textured, tones } = materialOf(L, name);
      const mesh = new THREE.Mesh(geometryOf(e.lods[0], textured, false, tones, true), mat);     // (kept: the lift's rope is woven anew as it moves)
      mesh.receiveShadow = true;
      holder.add(mesh);
    }
    movers[L.moves] = holder;
    group.add(holder);
  }

  for (const L of data.list.landmarks) {
    const file = data.files[L.id];
    if (!file) continue;
    const parts = Array.isArray(file) ? landmarkParts(file) : parseLandmark(file);
    if (data.once) data.files[L.id] = null;         // (read once: what is drawn of it is all that stays in memory)
    if (L.moves) {
      const c = o.copies && o.copies.get(L.id);
      if (c && c.length) buildMover(L, parts, c[0]);
      continue;
    }
    if (L.copies) {
      const list = ((o.copies && o.copies.get(L.id)) || []).map((c) => ({ ...c,
        // (a copy may also be pitched about its own x after its turn, `p`, and stretched along its own z, `sz`: a
        // walkway's planks climbing from one leaf to a higher one, 09_structures.py ga_koro)
        matrix: new THREE.Matrix4().compose(_v.set(c.x, c.y, c.z),
          c.p ? _q.setFromAxisAngle(_up, c.yaw).multiply(_qp.setFromAxisAngle(_ax, c.p)) : _q.setFromAxisAngle(_up, c.yaw),
          _one.clone().set(c.s || 1, c.s || 1, (c.s || 1) * (c.sz || 1))) }));
      if (list.length) buildCopies(L, parts, list);
      continue;
    }
    const holder = new THREE.Group();
    holder.name = `landmark:${L.id}`;
    holder.position.set(L.at[0], L.at[1], L.at[2]);
    holder.rotation.y = L.yaw;
    holder.updateMatrixWorld(true);
    const levels = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    const tris = [0, 0, 0], casters = [];
    const sphere = new THREE.Sphere(), box = new THREE.Box3();
    for (const [name, e] of drawnParts(parts)) {
      const { mat, textured, stone, water, tones } = materialOf(L, name);
      e.lods.forEach((a, k) => {
        if (!a) return;
        const geo = geometryOf(a, textured, stone, tones);
        if (k === 0) box.union(geo.boundingBox);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = `${L.id}:${name}:${k}`;
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        levels[k].add(mesh);
        tris[k] += a.index.length / 3;
        if (k === L.shadow && cfg.shadows && !water) {
          const caster = casterOf(L, name, geo, 1);
          caster.setMatrixAt(0, _m4.identity());
          casters.push(caster);
          holder.add(caster);
        }
      });
    }
    for (const lv of levels) { lv.visible = false; holder.add(lv); }
    group.add(holder);
    box.getBoundingSphere(sphere);
    sphere.applyMatrix4(holder.matrixWorld);
    // its ground: the top of what is drawn, a mound on the island's ground rules
    const mound = landmarkMound(parts, cfg.moundCell, L.clear || [], L.seam);
    const kept = mound ? ground.addMound({ x: L.at[0], z: L.at[2], y: L.at[1], yaw: L.yaw, g: mound, id: `landmark:${L.id}` }) : null;
    sites.push({ L, holder, levels, casters, tris, centre: sphere.center.clone(), radius: sphere.radius, top: L.at[1] + box.max.y, behind: false, seen: -1, level: -1, mound: kept });
  }

  const burning = cfg.fires ? firePlaces(data.list.landmarks, (L) => {
    const s = sites.find((q) => q.L === L);
    return !s ? [] : s.copies || [{ matrix: s.holder.matrixWorld }];
  }) : [];
  const fires = burning.length ? createFires(burning, cfg.fires) : null;
  if (fires) group.add(fires.mesh);

  /** Which pictures the viewer is near enough to want whole, looked at every `cfg.stream.move` m of his way. */
  function follow(at) {
    if (!o.stream) return;
    if (!(Math.hypot(at.x - streamed.x, at.z - streamed.z) < cfg.stream.move)) {
      streamed.x = at.x; streamed.z = at.z;
      const wanted = new Map();
      for (const s of sites) {
        const own = pictures.get(s.L.id);
        if (!own) continue;
        let d = Infinity;
        for (const c of s.copies || [s]) d = Math.min(d, Math.hypot(at.x - c.centre.x, at.z - c.centre.z) - (c.radius ?? s.radius));
        const reach = Math.min(streamReach(s.radius, cfg.stream), (s.L.far ?? Infinity) + 40);
        s.held = d < reach * (s.held ? cfg.stream.keep : 1);
        if (s.held) for (const p of own) if (!(wanted.get(p) <= d)) wanted.set(p, d);
      }
      o.stream.want(wanted);
    }
    o.stream.step();
  }

  /**
   * Follow the viewer: each landmark at the level its distance is worth (from the nearest point of its bounds).
   * @param {{x:number, z:number}} at the viewer
   * @param {number} sunComp what undoes the dimming of the scene's sun (atmosphere.js)
   * @param {boolean} [deep] deep under the ground: nothing of the open air is drawn
   * @param {number} [hour] the island's hour (daynight.js): the villages' doors and windows light up by it (none: day)
   * @param {number} [reflect] how strongly metals reflect their daytime sky now (1 by day, less at night: matanui.js)
   */
  function update(at, sunComp, deep = false, reflect = 1, hour = null) {
    U.uSunComp.value = sunComp;
    if (hours) {
      hours.uniforms.uHours.value.x = sinceNoon(hour ?? 12);
      if (skies.length) {
        const k = skyAt(hour ?? 12, W.sky);
        for (const s of skies) if (s.beam) s.mat.opacity = s.by * (W.sky.shaft + (1 - W.sky.shaft) * k); else s.mat.color.setRGB(...W.sky.night).lerp(s.by, k);
      }
    }
    follow(at);
    if (fires) fires.update(at, performance.now() / 1000, deep);
    for (const m of materials) if (m.envMap) m.envMapIntensity = (cfg.metalEnv ?? 1) * reflect;
    let drawn = 0, triangles = 0;
    for (const s of sites) {
      if (s.copies) {
        s.holder.visible = !deep;
        if (!deep) { levelCopies(s, at); drawn++; triangles += s.drawnTris; }
        stats.levels[s.L.id] = s.level;
        continue;
      }
      const d = Math.max(0, Math.hypot(at.x - s.centre.x, at.z - s.centre.z) - s.radius);
      const lod = cfg.lod || s.L.lod;
      const level = landmarkLevel(d, lod, s.level, cfg.slack);
      if (level !== s.level) {
        s.levels.forEach((g, k) => { g.visible = k === level && !s.behind; });
        s.level = level;
      }
      s.holder.visible = !deep;
      if (!deep) { drawn++; triangles += s.tris[level]; }
      stats.levels[s.L.id] = level;
    }
    stats.drawn = drawn; stats.triangles = triangles;
  }

  function dispose() {
    if (o.stream) o.stream.dispose();                                 // (its textures; the materials' own are their tails again)
    for (const s of sites) {
      if (s.mound) ground.removeMound(s.mound);
      for (const c of s.copies || []) if (c.mound) ground.removeMound(c.mound);
      s.holder.traverse((m) => { if (m.isMesh && m.material !== shadowOnly) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); });
    }
    for (const m of materials) { m.dispose(); if (m.map) m.map.dispose(); if (m.normalMap) m.normalMap.dispose(); for (const t of m.userData.pictures || []) t.value.dispose(); }
    shadowOnly.dispose();
    if (openHorizon) openHorizon.dispose();
    if (fires) fires.dispose();
  }

  return { group, stats, sites, movers, uniforms: U, stream: o.stream || null, update, view, dispose };
}
