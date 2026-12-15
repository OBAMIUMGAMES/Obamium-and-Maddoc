/**
 * Mist at the foot of the island's waterfalls and steam where its lava falls (the owner's specification,
 * design/mata-nui/reference/ENV_OVERHAUL_SPEC.txt section 16: "add lightweight foam and mist").
 *
 * Soft sprites on the falls' feet (water.js surveyFluid: where each fall lands), one InstancedBufferGeometry of a
 * single quad per kind: one draw call while a fall is within `reach` m of the viewer, none otherwise. The feet
 * nearest the viewer are picked on the CPU when he has moved `refresh` m (a few hundred floats written into buffers
 * made once: nothing is allocated for them); everything else moves in the vertex shader by time alone - each puff
 * rises from its foot, drifts down the fall's way, swells and fades over its life, then starts again (its phase taken
 * modulo its life). A puff is a camera-facing quad brought toward the camera by half its size (it stands in front of
 * the rock it rises from) and faded in over its first metres above the surface it rises from, near the camera and
 * toward the edge of `reach`, so it never shows a hard line where it meets the water, the lava or the rock. A quad
 * that would be wholly clear (beyond its reach, too near the camera, at the ends of its life) is collapsed in the
 * vertex shader: it fills no pixel. Lit as the water's foam is (`uWaterK`: dark at night), fogged, tone-mapped and
 * night-graded; steam is lit from below by the lava's glow.
 *
 * The splash (`splash: true`; perf overhaul phase 6) is the same pool of quads made small and thrown: droplets and
 * clots of foam leaping out of the pool where a waterfall strikes it, each on its own arc (up and out from the foot,
 * every way but mostly down the fall's way) and falling back, 16 to 32 of them a fall (`perFoot`).
 *
 * How many puffs are drawn follows the performance ladder (setScale: water.js setPerf).
 *
 * puffsOf() and nearFeet() are pure (unit-tested); createSpray() is three.js.
 */
import * as THREE from 'three';
import { gradeUniforms } from './nightGrade.js';

/**
 * The puffs a foot is given: one per `perFoot[0]` m its fall drops, at least `perFoot[2]` (one if it is not given), at
 * most `perFoot[1]`; times `scale` (the performance ladder's), rounded, but at least one while `scale` is above nought.
 * @param {{drop:number}} foot
 * @param {number[]} perFoot [m of drop a puff, most, least]
 * @param {number} [scale] 0..1
 */
export function puffsOf(foot, perFoot, scale = 1) {
  const n = Math.max(perFoot[2] ?? 1, Math.min(perFoot[1], Math.round(foot.drop / perFoot[0])));
  if (scale >= 1) return n;
  return scale > 0 ? Math.max(1, Math.round(n * scale)) : 0;
}

/**
 * The feet within `reach` m of (x, z), nearest first, while their puffs (puffsOf, times `scale`) fit in `max` times
 * `scale`. Pure apart from `scratch`: given one, its `out` array is filled again and its `pool` entries reused, so a
 * caller that keeps it (createSpray) allocates nothing once the pool has grown; the previous result is overwritten.
 * @param {{x:number, z:number, drop:number}[]} feet
 * @param {number} [scale] the performance ladder's (0..1): fewer puffs a foot, and fewer in all
 * @param {{pool:object[], out:object[]}} [scratch] reused between calls (a fresh one when not given)
 * @returns {{foot:object, puffs:number, d:number}[]}
 */
export function nearFeet(feet, x, z, reach, max, perFoot, scale = 1, scratch = { pool: [], out: [] }) {
  const { pool, out } = scratch;
  if (!(scale > 0)) { out.length = 0; return out; }
  max = scale >= 1 ? max : Math.floor(max * scale);
  let n = 0;
  for (let k = 0; k < feet.length; k++) {
    const f = feet[k], d = Math.hypot(f.x - x, f.z - z);
    if (!(d < reach)) continue;
    const e = pool[n] || (pool[n] = { foot: null, puffs: 0, d: 0 });
    e.foot = f; e.puffs = puffsOf(f, perFoot, scale); e.d = d;
    let j = n++;                                   // (insertion, stable: a foot at the same distance stays behind)
    while (j > 0 && pool[j - 1].d > d) { pool[j] = pool[j - 1]; j--; }
    pool[j] = e;
  }
  let m = 0, used = 0;
  for (; m < n; m++) {
    const e = pool[m];
    if (used + e.puffs > max) break;
    out[m] = e; used += e.puffs;
  }
  out.length = m;
  return out;
}

const VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 aSeat;      // the foot (x, y, z); how far its fall drops (m)
attribute vec4 aWay;       // the fall's way (x, z); the puff's phase (0..1); its own size (x)
uniform float uTime;
uniform vec4 uPuff;        // s a puff lives; m it rises over its life (a splash: at the top of its arc); m it drifts down the fall's way (a splash: is thrown out); m across at birth
uniform vec4 uPuff2;       // times bigger at its end; m it is scattered over across the foot, along it; m of drop at which a fall's puffs are full size
uniform vec4 uFade;        // m above its surface it fades in over; m from the camera it fades in from, to; m from the viewer it is gone by
uniform vec2 uViewer;
varying vec2 vUv;
varying float vAlpha, vRise, vSeed, vY, vBase;
void main() {
  float life = fract(uTime / uPuff.x + aWay.z);
  float big = clamp(aSeat.w / uPuff2.w, 0.45, 1.5);
  vec2 way = aWay.xy, side = vec2(-way.y, way.x);
  float r1 = fract(aWay.z * 12.9898 + aSeat.x * 0.071) - 0.5, r2 = fract(aWay.z * 78.233 + aSeat.z * 0.053) - 0.5;
  vec3 c = aSeat.xyz;
#ifdef SPLASH
  // thrown up and out of the pool on its own arc, every way but mostly down the fall's way, and falling back into it
  float r3 = fract(aWay.z * 39.3468 + aSeat.x * 0.013);
  float a = r1 * 6.2831853;
  vec2 dir = normalize(vec2(cos(a), sin(a)) + way * 0.8);
  c.xz += side * (r2 * uPuff2.y * big) + dir * (life * uPuff.z * (0.5 + r3) * big);
  c.y += 4.0 * life * (1.0 - life) * uPuff.y * (0.55 + 0.9 * r3) * big;
  float fadeLife = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.7, 1.0, life));
#else
  c.xz += side * (r1 * uPuff2.y * big) + way * ((r2 * uPuff2.z + life * uPuff.z) * big);
  c.y += life * uPuff.y * big;
  float fadeLife = sin(life * 3.14159265);
#endif
  float size = uPuff.w * big * aWay.w * (1.0 + life * (uPuff2.x - 1.0));
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = c + (right * position.x + up * position.y) * size + normalize(cameraPosition - c) * size * 0.5;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = position.xy;
  vY = wp.y; vBase = aSeat.y; vRise = life; vSeed = aWay.z;
  vAlpha = fadeLife * smoothstep(uFade.y, uFade.z, -mvPosition.z) * (1.0 - smoothstep(uFade.w * 0.7, uFade.w, distance(c.xz, uViewer)));
  // a quad wholly clear fills nothing: all four of its corners put outside the view (behind its far plane)
  if (vAlpha < 0.003) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tNoise;
uniform float uTime, uOpacity, uWaterK;
uniform vec3 uColor, uGlow;  // the puff's own colour (linear); the light thrown up on it from below (steam: the lava's)
uniform vec4 uFade;
varying vec2 vUv;
varying float vAlpha, vRise, vSeed, vY, vBase;
void main() {
  float n = texture2D(tNoise, vUv * 0.45 + vec2(vSeed * 0.73, vSeed * 0.31 + fract(uTime * 0.013))).a;
#ifdef SPLASH
  // a burst of droplets: its outline torn by the noise, its inside broken into drops by the fine grain (one more read,
  // on the splash's few small quads alone) - dense at its heart, thinning out to its edge, with clear gaps between
  // the drops: seen against dark rock a burst filled evenly with grain read as a flat grey disc
  float r = length(vUv * 2.0) + (n - 0.5) * 1.1;
  float drops = texture2D(tNoise, vUv * 1.3 + vec2(vSeed * 0.71, vSeed * 0.37)).b;
  float body = 1.0 - smoothstep(0.0, 0.95, r);
  float edge = body * smoothstep(0.62 - 0.3 * body, 0.8 - 0.3 * body, drops);
#else
  float r = length(vUv * 2.0) + (n - 0.5) * 0.7;
  float edge = 1.0 - smoothstep(0.2, 1.0, r);
#endif
  float a = edge * vAlpha * uOpacity * smoothstep(vBase - 0.1, vBase + uFade.x, vY);
  if (a < 0.003) discard;
  float low = (1.0 - vRise) * (1.0 - vRise) * (1.0 - vRise);
  gl_FragColor = vec4(uColor * (0.3 + 0.7 * uWaterK) * (0.8 + 0.4 * n) + uGlow * low * (0.6 + 0.4 * n), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * @param {object} o
 * @param {{x:number, y:number, z:number, drop:number, dx:number, dz:number}[]} o.feet where the falls land (surveyFluid)
 * @param {object} o.look CONFIG.matanui.water.mist, .splash or .steam
 * @param {{tNoise:object, uTime:object, uViewer:object, uWaterK:object}} o.shared the water's uniforms (shared by reference)
 * @param {THREE.Color} [o.glow] the light thrown up on it from below (linear; none for mist)
 * @param {boolean} [o.splash] droplets thrown on arcs out of the pool (see the file's head), not puffs rising
 * @param {string} [o.name]
 * @returns {{mesh:THREE.Mesh, stats:{feet:number, puffs:number, scale:number}, update(focus:{x:number, z:number}):void, setScale(s:number):void, invalidate():void, dispose():void}}
 */
export function createSpray({ feet, look, shared, glow = null, splash = false, name = 'spray' }) {
  const max = look.max;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const seat = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const way = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aSeat', seat);
  geo.setAttribute('aWay', way);
  geo.instanceCount = 0;
  const L = look;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...gradeUniforms(), ...shared,
      uPuff: { value: new THREE.Vector4(L.life, L.rise, L.drift, L.size) }, uPuff2: { value: new THREE.Vector4(L.grow, L.scatter[0], L.scatter[1], L.full) },
      uFade: { value: new THREE.Vector4(L.fade[0], L.fade[1], L.fade[2], L.reach) },
      uColor: { value: new THREE.Color(L.color) }, uGlow: { value: glow || new THREE.Color(0, 0, 0) }, uOpacity: { value: L.opacity } },
    defines: splash ? { SPLASH: '' } : {},
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.frustumCulled = false;      // (its quads are placed in the shader; it is only drawn while a fall is near)
  mesh.visible = false;
  mesh.renderOrder = 1;            // (after the water it rises from)
  const stats = { feet: 0, puffs: 0, scale: 1 };
  let lastX = Infinity, lastZ = Infinity, scale = 1;
  const S = seat.array, W = way.array;
  const scratch = { pool: [], out: [] };     // (nearFeet fills it again at each refresh: no garbage while he walks)
  return {
    mesh, stats,
    /** Follow the viewer: the feet nearest him get the puffs (only once he has moved `refresh` m, or the scale changed). */
    update(focus) {
      if (Math.hypot(focus.x - lastX, focus.z - lastZ) < L.refresh) return;
      lastX = focus.x; lastZ = focus.z;
      const near = nearFeet(feet, focus.x, focus.z, L.reach, max, L.perFoot, scale, scratch);
      let i = 0;
      for (let k = 0; k < near.length; k++) {
        const f = near[k].foot, puffs = near[k].puffs;
        const h = Math.abs(Math.sin(f.x * 12.9898 + f.z * 78.233) * 43758.5453) % 1;     // (each foot its own phases)
        for (let j = 0; j < puffs; j++, i++) {
          const o = i * 4;
          S[o] = f.x; S[o + 1] = f.y; S[o + 2] = f.z; S[o + 3] = f.drop;
          W[o] = f.dx; W[o + 1] = f.dz; W[o + 2] = (j / puffs + h) % 1; W[o + 3] = 0.8 + 0.4 * ((h * 7.31 + j * 0.618) % 1);
        }
      }
      seat.needsUpdate = way.needsUpdate = true;
      geo.instanceCount = i;
      mesh.visible = i > 0;
      stats.feet = near.length; stats.puffs = i;
    },
    /**
     * How many of its puffs are drawn, 0..1 (the performance ladder: water.js setPerf): fewer a foot and fewer in all;
     * nought draws none. Takes effect at the next update.
     * @param {number} s
     */
    setScale(s) {
      const v = Math.max(0, Math.min(1, s));
      if (v === scale) return;
      scale = v; stats.scale = v;
      lastX = lastZ = Infinity;    // (pick the feet again)
      if (!(v > 0)) { geo.instanceCount = 0; mesh.visible = false; stats.feet = stats.puffs = 0; }
    },
    /** Pick the feet again at the next update (feet were added to the array it was given). */
    invalidate() { lastX = lastZ = Infinity; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
