/**
 * What moves in a village imported from its own model (village.js; tools/villages/README.md, "Lava falls" and
 * "Emitters"; the owner's Ta-Koro specification, sections 11 to 13): its lava falls, its fires and its forge's smoke.
 * No lights - each glows of itself - and only what is in view is drawn.
 *
 * - The lava falls: the import's sheets (tools/villages/lib/falls.mjs: made finer and thick, laid out in metres:
 *   across from a fall's middle line, down its surface from its lip) drawn as the island's own lava falls are
 *   (water.js LAVA_FRAG: threads and sheets of cooling rock drawn down it at the speed a parcel gathers as it falls,
 *   FALL_TIME_GLSL; the island lava's colours, look and clock, shared by reference), each at its own pace, with a
 *   surge running down it now and then, crusted toward its sides where it thins against the rock. One opaque mesh for
 *   all of them (one draw call while one is in view). Where each strikes the lake - a foot every `foot` m along the
 *   line where it crosses the lake's level - the island's lava splash and steam rise (water.js addLavaFeet: no draw
 *   call of their own).
 * - The fires: tongues of flame standing on the model's flames (their meshes' bottom middle and size: the import's
 *   emitters), cards turned to the camera about the upright, each outlined, torn and licked upward by the water's
 *   noise, flickering and swaying at its own pace; and embers looping up from the model's embers. One additive draw
 *   call for all of them while the viewer is within `reach` m; each quad fades out toward `reach` and is collapsed in
 *   the vertex shader where it is clear (it fills no pixel).
 * - The forge's smoke: the water's soft sprites (spray.js) rising from the model's smoke, leaning down the wind.
 *
 * The performance ladder (setPerf `effects`) trims the fires' outer tongues and embers, and the smoke.
 *
 * flameInstances(), fallFeet() and fallPace() are pure (unit-tested); createVillageFx() is three.js.
 */
import * as THREE from 'three';
import { FALL_TIME_GLSL } from './water.js';
import { gradeUniforms } from './nightGrade.js';
import { createSpray } from './spray.js';

/** A number 0..1 fixed by two others (the same on every run). */
function hash(a, b) {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * The tongues of flame and the embers of a village's fires (one quad each): their seats in the model's frame (x, y,
 * z: a fire's root - a tongue's, an ember's seat; w: a tongue's height, m) and looks (x: its width, m; y: its seed,
 * 0..1; z: its pace, x; w: 0 a tongue, 1 an ember). A fire gets one tongue a `tongue` m of its width (at most
 * `tongues`), spread over `spread` of its extent along the model's x and z (a sunflower's spiral: the first in its
 * middle), the middle one as tall as the fire and the others less toward its edge (`height`). In the order the
 * performance ladder trims them from the end: every fire's middle tongue, then their second tongues, their third...,
 * then the embers.
 * @param {{flames?:object[], embers?:object[]}} emitters village.json's: {at:[x, y, z] its bottom middle, h, w, ext?:[x, z]}
 * @param {object} F CONFIG.matanui.villages.fx.flames
 * @param {object} E CONFIG.matanui.villages.fx.embers
 * @returns {{seat:Float32Array, look:Float32Array, count:number, mains:number, tongues:number, embers:number}}
 */
export function flameInstances(emitters, F, E) {
  const flames = (emitters && emitters.flames) || [], sparks = (emitters && emitters.embers) || [];
  const rings = [];
  flames.forEach((e, i) => {
    const w = Math.max(e.w, 1e-3), n = Math.max(1, Math.min(F.tongues, Math.round(w / F.tongue)));
    const H = Math.max(e.h, F.minHeight), ex = e.ext ? e.ext[0] : w, ez = e.ext ? e.ext[1] : w;
    const each = (w * F.width) / Math.sqrt(n), turn = hash(i + 1, 0.5) * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const out = Math.sqrt(k / n), a = turn + k * 2.39996323;            // (the golden angle)
      const r = (out * F.spread) / 2;
      const tall = k === 0 ? H : H * (F.height[1] + (F.height[0] - F.height[1]) * out) * (0.9 + 0.1 * hash(k + 1, i + 1));
      (rings[k] || (rings[k] = [])).push([e.at[0] + Math.cos(a) * r * ex, e.at[1], e.at[2] + Math.sin(a) * r * ez, tall,
        k === 0 ? each * 1.2 : each, hash(i + 1, k + 1), F.rate[0] + (F.rate[1] - F.rate[0]) * hash(i + 7, k + 3), 0]);
    }
  });
  const list = rings.flat();
  const mains = rings.length ? rings[0].length : 0, tongues = list.length;
  const count = E && sparks.length ? E.count : 0;
  for (let j = 0; j < count; j++) {
    const e = sparks[j % sparks.length];
    list.push([e.at[0], e.at[1] + (e.h || 0) / 2, e.at[2], 0, E.size, hash(j + 101, 7), 0.8 + 0.4 * hash(j + 13, 11), 1]);
  }
  const seat = new Float32Array(list.length * 4), look = new Float32Array(list.length * 4);
  list.forEach((q, i) => { seat.set(q.slice(0, 4), i * 4); look.set(q.slice(4, 8), i * 4); });
  return { seat, look, count: list.length, mains, tongues, embers: count };
}

/**
 * Where a village's lava falls strike the lake, in the world (the island's lava splash and steam: water.js
 * addLavaFeet, spray.js): a foot every `every` m along the line where each crosses the lake's level (at least one;
 * village.json's falls: `foot` the middle of that line, `spread` its length), with its fall's drop and its way (level,
 * unit), all turned with the village.
 * @param {object} meta village.json
 * @param {number} every m of the line a foot
 * @returns {{x:number, y:number, z:number, drop:number, dx:number, dz:number}[]}
 */
export function fallFeet(meta, every) {
  const P = meta.place, c = Math.cos(P.yaw), s = Math.sin(P.yaw), out = [];
  for (const f of (meta.emitters && meta.emitters.falls) || []) {
    const spread = f.spread ?? f.width ?? 0, n = Math.max(1, Math.round(spread / every));
    const wl = Math.hypot(f.way[0], f.way[1]) || 1, wx = f.way[0] / wl, wz = f.way[1] / wl;
    for (let j = 0; j < n; j++) {
      const off = ((j + 0.5) / n - 0.5) * spread;               // (along the line: across the fall's way)
      const x = f.foot[0] - wz * off, z = f.foot[2] + wx * off;
      out.push({ x: P.at[0] + x * c + z * s, y: P.y + f.foot[1], z: P.at[1] - x * s + z * c, drop: f.drop, dx: wx * c + wz * s, dz: -wx * s + wz * c });
    }
  }
  return out;
}

/**
 * Each lava fall's own timing: [its pace (x `speed` [least, most]), its clock's start (s), -, its surge's phase
 * (0..1)], fixed by its place in the list (the same on every run).
 * @param {number} n how many falls
 * @param {{speed:number[]}} FA CONFIG.matanui.villages.fx.falls
 * @returns {number[][]}
 */
export function fallPace(n, FA) {
  return Array.from({ length: n }, (_, i) => [FA.speed[0] + (FA.speed[1] - FA.speed[0]) * hash(i + 1, 3), hash(i + 1, 5) * 40, 0, hash(i + 1, 9)]);
}

// ---- the lava falls ---------------------------------------------------------------------------------------------

const FALL_VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec2 aUv;
attribute vec4 aCol;
uniform float uFallUv;     // m one unit of its texture coordinates stands for (the pack's uvRange x fallUv)
uniform float uLevel;      // the lake's surface (world y)
varying vec4 vSheet;       // m across from its middle line; m down its surface from its lip; which fall; its share of the way out to its side
varying float vOver;       // m over the lake
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vSheet = vec4(aUv * uFallUv, aCol.r * 255.0, aCol.g);
  vOver = wp.y - uLevel;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FALL_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tNoise;
uniform float uTime;
uniform vec3 uCrust, uGlow, uCore;
${FALL_TIME_GLSL}
uniform vec4 uFallK[FALLS];  // each fall's pace (x), its clock's start (s), -, its surge's phase (0..1)
uniform vec4 uFx;            // its sides' crust: from what share of the way out, how much darker at the side; its surge: how much hotter, every s
varying vec4 vSheet;
varying float vOver;
void main() {
  vec4 k = uFallK[int(clamp(vSheet.z + 0.5, 0.0, float(FALLS) - 0.5))];
  float t = uTime * k.x + k.y;
  // the island's lava fall (water.js LAVA_FRAG): threads of cooling rock and broader sheets drawn down it, at the
  // speed a parcel has gathered by the time it has fallen so far (fallT), hotter where it tears over its lip and
  // where it strikes the lake
  float d = vSheet.y, tau = fallT(d);
  float th = texture2D(tNoise, vec2(vSheet.x / uThreads.x, tau / uThreads.y - fract(t / uThreads.y))).r;
  float sh = texture2D(tNoise, vec2(vSheet.x / uThreads.z + uFallBand.z * tau + 0.31, tau / uThreads.w - fract(t / uThreads.w) + 0.17)).g;
  float lip = 1.0 - smoothstep(0.0, uFallBand.x, d);
  float foot = 1.0 - smoothstep(uFallBand.y * 0.3, uFallBand.y, vOver);
  float s = th * 0.62 + sh * 0.38;
  float heat = clamp(0.45 + 1.4 * (s - 0.5) + 0.3 * max(lip, foot) * sh, 0.12, 0.97);
  // a surge now and then, running down it as fast as it falls
  heat = clamp(heat * (1.0 + uFx.z * sin(6.2831853 * ((t - tau) / uFx.w + k.w))), 0.0, 1.0);
  // toward its sides it thins against the rock and crusts over
  heat *= 1.0 - uFx.y * smoothstep(1.0 - uFx.x, 1.0, vSheet.w);
  vec3 col = mix(uCrust * (0.7 + 0.6 * sh), uGlow, smoothstep(0.25, 0.7, heat));
  col = mix(col, uCore, smoothstep(0.72, 1.0, heat));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// ---- the fires --------------------------------------------------------------------------------------------------

const FLAME_VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 aSeat;      // its root in the village's frame (x, y, z); a tongue's height (m)
attribute vec4 aLook;      // its width (m); its seed (0..1); its pace (x); 0 a tongue of flame, 1 an ember
uniform float uTime;
uniform vec4 uFlame;       // its flicker: how much, rad/s; its sway (of its height); m from the viewer it is gone by
uniform vec4 uEmber;       // s an ember lives; m it rises over its life; m it drifts; m across
varying vec2 vUv;          // across -0.5..0.5, up 0..1
varying vec4 vLook;        // its seed; 0 a tongue, 1 an ember; how far it is faded in; its pace
varying float vLife;
void main() {
  vec3 root = (modelMatrix * vec4(aSeat.xyz, 1.0)).xyz;
  vec3 toCam = cameraPosition - root;
  float seed = aLook.y, t = uTime * aLook.z + seed * 61.7, life = 0.0;
  float fade = 1.0 - smoothstep(uFlame.w * 0.7, uFlame.w, length(toCam));
  vUv = vec2(position.x, position.y + 0.5);
  vec3 vr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 wp;
  if (aLook.w < 0.5) {
    // a tongue of flame: a card standing on its root, turned to the camera about the upright, flickering and swaying
    vec3 right = vec3(toCam.z, 0.0, -toCam.x);
    float rl = length(right);
    right = rl > 1e-3 ? right / rl : vr;
    float tall = aSeat.w * (1.0 + uFlame.x * (0.6 * sin(t * uFlame.y) + 0.4 * sin(t * uFlame.y * 2.31 + 1.7)));
    float sway = uFlame.z * aSeat.w * vUv.y * vUv.y * sin(t * 1.9 + seed * 6.2831853);
    wp = root + right * (position.x * aLook.x + sway) + vec3(0.0, vUv.y * tall, 0.0);
    // (brought toward the camera a little: it stands in front of the bowl it burns in, not in its rim)
    wp += normalize(toCam) * min(aLook.x * 0.25, 0.35);
  } else {
    // an ember: rising from its seat on a wandering path, glowing out over its life, then rising again
    life = fract(uTime * aLook.z / uEmber.x + seed);
    vec3 c = root + vec3(sin(seed * 41.0 + life * 3.0) * uEmber.z * life, (life - 0.25) * uEmber.y, cos(seed * 17.0 + life * 2.3) * uEmber.z * life);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    wp = c + (vr * position.x + up * position.y) * uEmber.w;
    fade *= smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.55, 1.0, life));
  }
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vLook = vec4(seed, aLook.w, fade, aLook.z);
  vLife = life;
  // a quad wholly clear fills nothing: all four of its corners put outside the view (behind its far plane)
  if (fade < 0.003) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  #include <fog_vertex>
}`;

const FLAME_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tNoise;
uniform float uTime;
uniform vec3 uHot, uBody, uTip;    // its colours at its root, in its body, at its tip (linear, x its brightness)
varying vec2 vUv;
varying vec4 vLook;
varying float vLife;
void main() {
  vec3 col;
  if (vLook.y < 0.5) {
    float y = vUv.y, seed = vLook.x;
    // licked upward: the noise drawn up through it at its own pace (about one of the noise's features across it)
    vec2 q = vec2(vUv.x * 0.22 + seed * 7.13, y * 0.3 - uTime * (0.32 + 0.16 * seed) * vLook.w);
    float n1 = texture2D(tNoise, q).r, n2 = texture2D(tNoise, q * 2.3 + vec2(0.37, 0.11)).g;
    float x = vUv.x + (n1 - 0.5) * 0.55 * y;
    // its outline: round at its root, widest low, drawn up to a point
    float hw = 0.42 * pow(max(1.0 - y, 0.0), 0.8) * smoothstep(-0.12, 0.22, y);
    float d = abs(x) / max(hw, 1e-3);
    float body = 1.0 - smoothstep(0.45, 1.0, d);
    // its top torn into licks; its root rising out of the coals
    float tear = smoothstep(0.25, 0.65, n2 * 0.9 + (1.0 - y) * 0.85 - 0.1);
    float heat = clamp((1.0 - d) * (1.25 - y) + (n1 - 0.5) * 0.35, 0.0, 1.0);
    col = mix(uTip, uBody, smoothstep(0.08, 0.45, heat));
    col = mix(col, uHot, smoothstep(0.55, 0.95, heat));
    col *= body * tear * smoothstep(0.0, 0.06, y);
  } else {
    float r = length(vec2(vUv.x, vUv.y - 0.5)) * 2.0;
    col = mix(uHot, uTip, vLife) * (1.0 - smoothstep(0.15, 1.0, r)) * 1.6;
  }
  col *= vLook.z;
  // fogged by fading out (it adds light: mixing the fog's colour in would add the fog)
#ifdef USE_FOG
#ifdef FOG_EXP2
  float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
#else
  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
#endif
  col *= 1.0 - fogFactor;
#endif
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

/**
 * @param {object} o
 * @param {object} o.meta village.json
 * @param {object} [o.falls] the falls' mesh from the pack (village.js parseVillageGlb's `lavafalls__lod0`)
 * @param {{lavaUniforms:object, sprayUniforms:object, addLavaFeet:Function}} o.water the island's water (water.js)
 * @param {object} o.cfg CONFIG.matanui.villages.fx
 * @param {{value:number}} o.time the village's clock (its uTime uniform, advanced by village.js update)
 * @param {THREE.Group} o.group the village's group (the model's frame): what is drawn is added to it
 * @returns {{stats:object, falls:THREE.Mesh|null, flames:THREE.Mesh|null, smoke:object|null, feet:object[],
 *   update(at:{x:number, z:number}):void, setPerf(levels:{effects?:number}):void, dispose():void}}
 */
export function createVillageFx(o) {
  const { meta, water, cfg, group } = o;
  const P = meta.place, em = meta.emitters || {}, L = water.lavaUniforms;
  const stats = { falls: 0, fallTriangles: 0, feet: 0, tongues: 0, embers: 0, drawn: 0, smoke: null };

  // ---- the lava falls: one mesh, the island lava's look ----
  let falls = null;
  const fallList = em.falls || [];
  if (o.falls && L && fallList.length) {
    const FA = cfg.falls;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(o.falls.position, 3, false));
    geo.setAttribute('aUv', new THREE.BufferAttribute(o.falls.uv, 2, true));
    geo.setAttribute('aCol', new THREE.BufferAttribute(o.falls.color, 4, true));
    geo.setIndex(new THREE.BufferAttribute(o.falls.index, 1));
    geo.computeBoundingSphere();
    const level = fallList.reduce((s, f) => s + f.foot[1], 0) / fallList.length + P.y;
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...gradeUniforms(),
        tNoise: L.tNoise, uTime: L.uTime, uRun: L.uRun, uThreads: L.uThreads, uFallBand: L.uFallBand, uCrust: L.uCrust, uGlow: L.uGlow, uCore: L.uCore,
        uFallK: { value: fallPace(fallList.length, FA).map((k) => new THREE.Vector4(...k)) },
        uFx: { value: new THREE.Vector4(FA.edge, FA.crust, FA.pulse[0], FA.pulse[1]) },
        uFallUv: { value: (meta.uvRange || 1) * (meta.fallUv || 1) }, uLevel: { value: level } },
      defines: { FALLS: fallList.length },
      vertexShader: FALL_VERT, fragmentShader: FALL_FRAG, side: THREE.DoubleSide, fog: true,
    });
    falls = new THREE.Mesh(geo, mat);
    falls.name = `${meta.id}:lavafalls`;
    falls.position.fromArray(o.falls.translation);
    falls.scale.fromArray(o.falls.scale);
    falls.matrixAutoUpdate = false;
    falls.updateMatrix();
    group.add(falls);
    stats.falls = fallList.length; stats.fallTriangles = o.falls.index.length / 3;
  }
  // where they strike the lake: the island's lava splash and steam
  const feet = fallFeet(meta, cfg.falls.foot);
  if (feet.length && water.addLavaFeet) water.addLavaFeet(feet);
  stats.feet = feet.length;

  // ---- the fires: one additive mesh ----
  let flames = null, mains = 0, total = 0;
  const F = cfg.flames, E = cfg.embers;
  const fi = flameInstances(em, F, E);
  const centre = new THREE.Vector3(), centreW = new THREE.Vector3();
  let radius = 0;
  if (fi.count && L) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('aSeat', new THREE.InstancedBufferAttribute(fi.seat, 4));
    geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(fi.look, 4));
    geo.instanceCount = fi.count;
    // its bounds (three's own, from the one quad, would be wrong): every root and the tallest flame or highest ember over it
    const box = new THREE.Box3();
    for (let i = 0; i < fi.count; i++) {
      const x = fi.seat[i * 4], y = fi.seat[i * 4 + 1], z = fi.seat[i * 4 + 2], up = fi.look[i * 4 + 3] > 0.5 ? E.rise : fi.seat[i * 4 + 3] * (1 + F.flicker[0]);
      box.expandByPoint(new THREE.Vector3(x, y - E.rise * 0.25, z)).expandByPoint(new THREE.Vector3(x, y + up, z));
    }
    box.expandByScalar(Math.max(...Array.from({ length: fi.count }, (_, i) => fi.look[i * 4])) + E.drift);
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    centre.copy(geo.boundingSphere.center); radius = geo.boundingSphere.radius;
    const lin = (hex) => new THREE.Color(hex).multiplyScalar(F.bright);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tNoise: L.tNoise, uTime: o.time,
        uFlame: { value: new THREE.Vector4(F.flicker[0], F.flicker[1], F.sway, F.reach) },
        uEmber: { value: new THREE.Vector4(E.life, E.rise, E.drift, E.size) },
        uHot: { value: lin(F.hot) }, uBody: { value: lin(F.body) }, uTip: { value: lin(F.tip) } },
      vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: true,
    });
    flames = new THREE.Mesh(geo, mat);
    flames.name = `${meta.id}:flames`;
    flames.renderOrder = 2;          // (after the water's spray)
    flames.visible = false;
    group.add(flames);
    mains = fi.mains; total = fi.count;
    stats.tongues = fi.tongues; stats.embers = fi.embers; stats.drawn = total;
  }
  group.updateMatrixWorld(true);
  centreW.copy(centre).applyMatrix4(group.matrixWorld);

  // ---- the forge's smoke: the water's soft sprites ----
  let smoke = null;
  if ((em.smoke || []).length && water.sprayUniforms) {
    const S = cfg.smoke, c = Math.cos(P.yaw), s = Math.sin(P.yaw), wl = Math.hypot(S.way[0], S.way[1]) || 1;
    const at = em.smoke.map((e) => ({ x: P.at[0] + e.at[0] * c + e.at[2] * s, y: P.y + e.at[1], z: P.at[1] - e.at[0] * s + e.at[2] * c, drop: e.h, dx: S.way[0] / wl, dz: S.way[1] / wl }));
    smoke = createSpray({ feet: at, look: S, shared: water.sprayUniforms, glow: new THREE.Color(F.body).multiplyScalar(S.glow), name: `${meta.id}:smoke` });
    group.add(smoke.mesh);
    stats.smoke = smoke.stats;
  }

  return {
    stats, falls, flames, smoke, feet,
    /**
     * Follow the viewer: the fires are drawn while he is within their `reach`; the smoke picks its puffs.
     * @param {{x:number, z:number}} at the viewer (world)
     */
    update(at) {
      if (flames) flames.visible = total > 0 && Math.hypot(at.x - centreW.x, at.z - centreW.z) - radius < F.reach;
      if (smoke) smoke.update(at);
    },
    /**
     * The performance ladder's levels (matanui.js setPerf): `effects` (0..1) keeps every fire's middle tongue and
     * that share of the rest (the outer tongues of every fire first, then the embers), and of the smoke.
     * @param {{effects?:number}} levels
     */
    setPerf(levels) {
      const e = levels.effects === undefined ? 1 : Math.max(0, Math.min(1, levels.effects));
      if (flames) { flames.geometry.instanceCount = mains + Math.round((total - mains) * e); stats.drawn = flames.geometry.instanceCount; }
      if (smoke) smoke.setScale(e);
    },
    dispose() {
      if (falls) { falls.geometry.dispose(); falls.material.dispose(); }
      if (flames) { flames.geometry.dispose(); flames.material.dispose(); }
      if (smoke) smoke.dispose();
    },
  };
}
