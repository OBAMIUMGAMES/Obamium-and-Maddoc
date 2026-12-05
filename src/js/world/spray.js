/**
 * Mist at the foot of the island's waterfalls and steam where its lava falls (the owner's specification,
 * design/mata-nui/reference/ENV_OVERHAUL_SPEC.txt section 16: "add lightweight foam and mist").
 *
 * Soft sprites on the falls' feet (water.js surveyFluid: where each fall lands), one InstancedBufferGeometry of a
 * single quad per kind: one draw call while a fall is within `reach` m of the viewer, none otherwise. The feet
 * nearest the viewer are picked on the CPU when he has moved `refresh` m (a few hundred floats); everything else
 * moves in the vertex shader by time alone - each puff rises from its foot, drifts down the fall's way, swells and
 * fades over its life, then starts again (its phase taken modulo its life). A puff is a camera-facing quad brought
 * toward the camera by half its size (it stands in front of the rock it rises from) and faded in over its first
 * metres above the surface it rises from, near the camera and toward the edge of `reach`, so it never shows a hard
 * line where it meets the water, the lava or the rock. Lit as the water's foam is (`uWaterK`: dark at night),
 * fogged, tone-mapped and night-graded; steam is lit from below by the lava's glow.
 *
 * nearFeet() is pure (unit-tested); createSpray() is three.js.
 */
import * as THREE from 'three';
import { gradeUniforms } from './nightGrade.js';

/**
 * The puffs a foot is given: one per `perFoot[0]` m its fall drops, at least one, at most `perFoot[1]`.
 * @param {{drop:number}} foot
 * @param {number[]} perFoot
 */
export const puffsOf = (foot, perFoot) => Math.max(1, Math.min(perFoot[1], Math.round(foot.drop / perFoot[0])));

/**
 * The feet within `reach` m of (x, z), nearest first, while their puffs (puffsOf) fit in `max`. Pure.
 * @param {{x:number, z:number, drop:number}[]} feet
 * @returns {{foot:object, puffs:number, d:number}[]}
 */
export function nearFeet(feet, x, z, reach, max, perFoot) {
  const near = [];
  for (const f of feet) { const d = Math.hypot(f.x - x, f.z - z); if (d < reach) near.push({ foot: f, puffs: puffsOf(f, perFoot), d }); }
  near.sort((a, b) => a.d - b.d);
  const out = [];
  let used = 0;
  for (const e of near) { if (used + e.puffs > max) break; out.push(e); used += e.puffs; }
  return out;
}

const VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute vec4 aSeat;      // the foot (x, y, z); how far its fall drops (m)
attribute vec4 aWay;       // the fall's way (x, z); the puff's phase (0..1); its own size (x)
uniform float uTime;
uniform vec4 uPuff;        // s a puff lives; m it rises over its life; m it drifts down the fall's way; m across at birth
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
  c.xz += side * (r1 * uPuff2.y * big) + way * ((r2 * uPuff2.z + life * uPuff.z) * big);
  c.y += life * uPuff.y * big;
  float size = uPuff.w * big * aWay.w * (1.0 + life * (uPuff2.x - 1.0));
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = c + (right * position.x + up * position.y) * size + normalize(cameraPosition - c) * size * 0.5;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vUv = position.xy;
  vY = wp.y; vBase = aSeat.y; vRise = life; vSeed = aWay.z;
  vAlpha = sin(life * 3.14159265) * smoothstep(uFade.y, uFade.z, -mvPosition.z) * (1.0 - smoothstep(uFade.w * 0.7, uFade.w, distance(c.xz, uViewer)));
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
  float r = length(vUv * 2.0) + (n - 0.5) * 0.7;
  float a = (1.0 - smoothstep(0.2, 1.0, r)) * vAlpha * uOpacity * smoothstep(vBase - 0.1, vBase + uFade.x, vY);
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
 * @param {object} o.look CONFIG.matanui.water.mist or .steam
 * @param {{tNoise:object, uTime:object, uViewer:object, uWaterK:object}} o.shared the water's uniforms (shared by reference)
 * @param {THREE.Color} [o.glow] the light thrown up on it from below (linear; none for mist)
 * @param {string} [o.name]
 * @returns {{mesh:THREE.Mesh, stats:{feet:number, puffs:number}, update(focus:{x:number, z:number}):void, dispose():void}}
 */
export function createSpray({ feet, look, shared, glow = null, name = 'spray' }) {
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
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.frustumCulled = false;      // (its quads are placed in the shader; it is only drawn while a fall is near)
  mesh.visible = false;
  mesh.renderOrder = 1;            // (after the water it rises from)
  const stats = { feet: 0, puffs: 0 };
  let lastX = Infinity, lastZ = Infinity;
  return {
    mesh, stats,
    /** Follow the viewer: the feet nearest him get the puffs (only once he has moved `refresh` m). */
    update(focus) {
      if (Math.hypot(focus.x - lastX, focus.z - lastZ) < L.refresh) return;
      lastX = focus.x; lastZ = focus.z;
      const near = nearFeet(feet, focus.x, focus.z, L.reach, max, L.perFoot);
      let i = 0;
      for (const { foot: f, puffs } of near) {
        const h = Math.abs(Math.sin(f.x * 12.9898 + f.z * 78.233) * 43758.5453) % 1;     // (each foot its own phases)
        for (let j = 0; j < puffs; j++, i++) {
          seat.array.set([f.x, f.y, f.z, f.drop], i * 4);
          way.array.set([f.dx, f.dz, (j / puffs + h) % 1, 0.8 + 0.4 * ((h * 7.31 + j * 0.618) % 1)], i * 4);
        }
      }
      seat.needsUpdate = way.needsUpdate = true;
      geo.instanceCount = i;
      mesh.visible = i > 0;
      stats.feet = near.length; stats.puffs = i;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
