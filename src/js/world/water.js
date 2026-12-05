/**
 * The open world's water and lava (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Water and lava").
 *
 *   the sea     a grid at y = 0 that follows the viewer, fine about him (`anim.grid`) and ever coarser out to the
 *               horizon; how deep it is at a point comes from a texture made of the height field (shallows clear
 *               over the sand, the deep opaque and dark, foam on the shore). Near the viewer it rises and falls
 *               with a swell that rolls in to the shore along the depth's contours (a cross sea further out), its
 *               crests breaking into surf in the shallows and running up the sand
 *   fresh water the lakes and rivers the pipeline marked (fluid.bin, fluidh.bin): a mesh over the wet samples at
 *               their own surface height, widened by a ring of samples so the surface runs into its banks;
 *               rivers flow down their own slope
 *   lava        the same mesh for the samples marked lava, with a glowing crust that creeps downhill
 *   falls       where either surface stands steep (a waterfall - Naho Falls - and the lava falls) its pattern is
 *               laid along the face and runs down it: white threads of water, glowing lava with dark threads of
 *               cooling rock
 *
 * Everything moves on the GPU, by the shaders' time alone (no mesh is touched after it is built): two layers of
 * ripples driven by the wind in different directions and at different speeds (`anim.wind`), weaker on a lake
 * than on the sea; on a river carried downstream as well, in two copies half a cycle apart and cross-faded (the
 * lava's way), so that the pattern never smears however long it runs; the sun glittering on the smallest
 * ripples (`anim.glint`). Every offset that grows with time is taken modulo its pattern's repeat, so a phone's
 * float precision never runs out. (The water under the ground - Onu-Koro's stream - is a village kit's, drawn by
 * structures.js streamMaterial with these same patterns: `textures`.)
 *
 * buildFluidGeometry() and seaLines() are pure (unit-tested); the rest is three.js.
 */
import * as THREE from 'three';
import { HORIZON_GLSL, horizonFallback } from './horizon.js';
import { FLUID } from './worldData.js';
import { noiseBytes, rippleNormalBytes } from './noise.js';
import { gradeUniforms } from './nightGrade.js';

/**
 * The surface mesh of one kind of fluid over a block of the grid.
 * @param {{field:object, fluid:Uint8Array, fluidLevel:Float32Array}} world
 * @param {number} kind FLUID.WATER or FLUID.LAVA
 * @param {{i0:number, k0:number, i1:number, k1:number}} block grid samples (inclusive) the block spans
 * @returns {null|{position:Float32Array, depth:Float32Array, flow:Float32Array, index:Uint16Array, min:number, max:number}}
 *   depth: the fluid's depth at each vertex (negative on the bank); flow: its downhill direction and speed (x, z)
 */
export function buildFluidGeometry(world, kind, block) {
  const F = world.field, nx = F.nx, nz = F.nz, fluid = world.fluid, level = world.fluidLevel;
  const w = block.i1 - block.i0 + 1, d = block.k1 - block.k0 + 1;
  // each sample's surface: its own if it is wet, else the mean of its wet neighbours (the widening ring)
  const surf = new Float32Array(w * d).fill(NaN), wet = new Uint8Array(w * d);
  let any = false;
  for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) {
    const i = block.i0 + a, k = block.k0 + b;
    if (i < 0 || k < 0 || i >= nx || k >= nz) continue;
    const p = k * nx + i;
    if (fluid[p] === kind) { surf[b * w + a] = level[p]; wet[b * w + a] = 1; any = true; continue; }
    let sum = 0, n = 0;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, kk = k + dk;
      if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
      const q = kk * nx + ii;
      if (fluid[q] === kind) { sum += level[q]; n++; }
    }
    if (n) surf[b * w + a] = sum / n;
  }
  if (!any) return null;
  const id = new Int32Array(w * d).fill(-1);
  const pos = [], dep = [], flow = [], idx = [];
  let min = Infinity, max = -Infinity;
  const vertex = (a, b) => {
    const q = b * w + a;
    if (id[q] >= 0) return id[q];
    const i = block.i0 + a, k = block.k0 + b, y = surf[q];
    pos.push(F.x0 + i * F.cell, y, F.z0 + k * F.cell);
    dep.push(y - F.at(i, k));
    // downhill along the surface (rivers; a lake's surface is level: no flow)
    const sx = (a + 1 < w && surf[q + 1] === surf[q + 1] ? surf[q + 1] : y) - (a > 0 && surf[q - 1] === surf[q - 1] ? surf[q - 1] : y);
    const sz = (b + 1 < d && surf[q + w] === surf[q + w] ? surf[q + w] : y) - (b > 0 && surf[q - w] === surf[q - w] ? surf[q - w] : y);
    const g = Math.hypot(sx, sz) / (2 * F.cell), l = Math.hypot(sx, sz) || 1;
    const speed = Math.min(2, g * 12);                  // 0 on a lake, 1 on a slope of about 8 %, 2 from twice that (white water)
    flow.push((-sx / l) * speed, (-sz / l) * speed);
    if (y < min) min = y; if (y > max) max = y;
    return (id[q] = pos.length / 3 - 1);
  };
  for (let b = 0; b + 1 < d; b++) for (let a = 0; a + 1 < w; a++) {
    const q = b * w + a;
    if (!(surf[q] === surf[q] && surf[q + 1] === surf[q + 1] && surf[q + w] === surf[q + w] && surf[q + w + 1] === surf[q + w + 1])) continue;
    if (!(wet[q] || wet[q + 1] || wet[q + w] || wet[q + w + 1])) continue;
    const v00 = vertex(a, b), v10 = vertex(a + 1, b), v01 = vertex(a, b + 1), v11 = vertex(a + 1, b + 1);
    idx.push(v00, v01, v10, v10, v01, v11);
  }
  if (!idx.length) return null;
  return { position: new Float32Array(pos), depth: new Float32Array(dep), flow: new Float32Array(flow), index: new Uint16Array(idx), min, max };
}

/**
 * Where the sea's grid lines lie along one axis, from its middle: every `cell` m to `half` m, then each `grow`
 * times further than the last, to `far` m. The sea moves with the viewer in whole cells, so its fine lines stay
 * on the same places of the world and the swell they carry does not swim.
 * @returns {number[]} ascending, symmetric about 0
 */
export function seaLines(cell, half, far, grow = 1.6) {
  const n = Math.floor(half / cell), fine = [];
  for (let i = -n; i <= n; i++) fine.push(i * cell);
  const out = [];
  for (let v = n * cell * grow; v < far; v *= grow) out.push(v);
  out.push(far);
  return [...out.map((v) => -v).reverse(), ...fine, ...out];
}

const COMMON_VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute float aDepth;
attribute vec2 aFlow;
varying vec3 vWorld;
varying float vDepth, vLift;
varying vec2 vFlow, vTilt;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vDepth = aDepth;
  vFlow = aFlow;
  vLift = 0.0; vTilt = vec2(0.0);
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

// the swell's height at a point of the sea `depth` m deep: near the shore its crests follow the depth's contours
// and roll in (the phase grows with depth and time: a crest moves to shallower water), closer together as it
// shoals; out in the deep a cross sea of two long waves. It dies away to nothing a metre deep: lifted nearer the
// edge, the sea would climb a flat beach by metres and its edge would follow the sea grid's cells, not the sand
const SWELL = /* glsl */`
float swellPhase(float depth) { return depth / uSwell.y * 6.2831853 + fract(uTime * uSwell.z) * 6.2831853; }
float swell(vec2 xz, float depth) {
  float t = fract(uTime * uSwell.z) * 6.2831853;
  float shore = sin(swellPhase(depth));
  float open = 0.6 * sin(dot(xz, vec2(0.19, 0.11)) - t) + 0.4 * sin(dot(xz, vec2(-0.07, 0.23)) - t * 2.0);
  return uSwell.x * smoothstep(1.0, 4.0, depth) * mix(shore, open, smoothstep(2.5, 9.0, depth));
}`;

// the sea's: the swell lifts it about the viewer (its height and slope go on to the fragment)
const SEA_VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
uniform sampler2D tDepth;
uniform vec4 uGrid;
uniform vec2 uHalf, uViewer;
uniform float uTime;
uniform vec4 uSwell;       // height m; metres of depth from one crest to the next; crests a second; m from the viewer where it has faded out
varying vec3 vWorld;
varying float vDepth, vLift;
varying vec2 vFlow, vTilt;
float seaDepth(vec2 xz) {
  vec2 guv = (xz - uGrid.xy) * uGrid.zw + uHalf;
  return texture2D(tDepth, guv).r * 24.0 + step(1.0, max(abs(guv.x - 0.5), abs(guv.y - 0.5)) * 2.0) * 24.0;
}
${SWELL}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vLift = 0.0; vTilt = vec2(0.0);
  float fade = 1.0 - smoothstep(uSwell.w * 0.55, uSwell.w, length(wp.xz - uViewer));
  if (fade > 0.0) {
    const float e = 1.5;
    float h = swell(wp.xz, seaDepth(wp.xz));
    float hx = swell(wp.xz + vec2(e, 0.0), seaDepth(wp.xz + vec2(e, 0.0)));
    float hz = swell(wp.xz + vec2(0.0, e), seaDepth(wp.xz + vec2(0.0, e)));
    vLift = h * fade;
    vTilt = vec2(h - hx, h - hz) / e * fade;                     // (the surface's slope: its normal leans away from it)
    wp.y += vLift;
  }
  vWorld = wp.xyz;
  vDepth = 0.0;
  vFlow = vec2(0.0);
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;


const WATER_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tRipple, tNoise, tDepth, tSurface;
uniform vec4 uGrid;        // world x0, z0 of the height grid; 1 / width, 1 / depth
uniform vec2 uHalf;        // half a pixel of the grid textures
uniform vec3 uShallow, uDeep, uHorizon, uZenith, uSunDir, uSunColor, uFoam;
uniform float uTime, uClarity, uSea, uSunScale;
uniform vec4 uWind;        // the large ripples' velocity (x, z) m/s, the small ones'
uniform vec3 uRipple;      // how strong; metres per repeat of the large layer, of the small
uniform vec2 uFlowK;       // m/s a river runs at flow 1; seconds a copy of its pattern runs before it is laid down again
uniform vec4 uFall;        // steepness (1 - normal.y) where a surface begins to fall, where it is all fall; threads m/s; their width m
uniform vec2 uGlint;       // how bright the glitter; metres per repeat of the ripples it comes from
uniform vec4 uSwell;       // (the sea: see SEA_VERT)
uniform float uWaterK;     // how bright the water's own colour is at this hour (daynight.js: dark at night)
${HORIZON_GLSL}
varying vec3 vWorld;
varying float vDepth, vLift;
varying vec2 vFlow, vTilt;
${SWELL}
void main() {
  vec2 guv = (vWorld.xz - uGrid.xy) * uGrid.zw + uHalf;
  float depth = vDepth;
  if (uSea > 0.5) depth = texture2D(tDepth, guv).r * 24.0 + step(1.0, max(abs(guv.x - 0.5), abs(guv.y - 0.5)) * 2.0) * 24.0;
  // (as deep as the swell makes it here and now - where the water is deep enough for it: the lift comes from the
  // grid's corners, and at the water's edge it would wet the sand between a corner out in the sea and one ashore)
  float wet = depth + vLift * smoothstep(0.3, 1.5, depth);
  if (wet < -0.02) discard;                                     // (the bank: under the ground anyway)
  float shade = texture2D(tSurface, guv).a * mnSky(vWorld.xz);   // (the canopy's shade, the horizon's)
  vec3 V = cameraPosition - vWorld;
  float dist = length(V);
  V /= dist;
  // ripples: two layers moving with the wind in different directions and at different speeds (each offset taken
  // modulo the pattern's repeat); on a river carried downstream as well, in two copies half a cycle apart and
  // cross-faded, so that the pattern never smears however long it runs
  vec2 s = 1.0 / uRipple.yz;
  vec2 w1 = fract(uWind.xy * s.x * uTime), w2 = fract(uWind.zw * s.y * uTime);
  vec3 r1, r2;
  float n;
  if (uSea > 0.5) {
    r1 = texture2D(tRipple, vWorld.xz * s.x - w1).xyz;
    r2 = texture2D(tRipple, vWorld.xz * s.y - w2).xyz;
    n = texture2D(tNoise, vWorld.xz * 0.21 + fract(uTime * vec2(0.031, -0.023))).r;
  } else {
    float moving = step(1e-4, dot(vFlow, vFlow));
    float ph = fract(uTime / uFlowK.y), ph2 = fract(uTime / uFlowK.y + 0.5), fw = abs(ph * 2.0 - 1.0) * moving;
    vec2 run = vFlow * uFlowK.x * uFlowK.y;                      // (how far a copy is carried over its cycle)
    vec2 xa = vWorld.xz - run * ph, xb = vWorld.xz - run * ph2;
    r1 = mix(texture2D(tRipple, xa * s.x - w1).xyz, texture2D(tRipple, xb * s.x - w1 + 0.37).xyz, fw);
    r2 = mix(texture2D(tRipple, xa * s.y - w2).xyz, texture2D(tRipple, xb * s.y - w2 + 0.61).xyz, fw);
    n = mix(texture2D(tNoise, xa * 0.21 + fract(uTime * vec2(0.031, -0.023))).r, texture2D(tNoise, xb * 0.21 + 0.43).r, fw);
  }
  r1 = r1 * 2.0 - 1.0; r2 = r2 * 2.0 - 1.0;
  float calm = uRipple.x / (1.0 + dist * 0.012);
  vec3 N = normalize(vec3((r1.x + r2.x * 0.6) * calm + vTilt.x * 1.25, 1.25, (r1.y + r2.y * 0.6) * calm + vTilt.y * 1.25));
  float facing = max(dot(V, N), 0.0);
  float fres = 0.03 + 0.97 * pow(1.0 - facing, 5.0);
  // the water's own colour by how much of it the light crosses
  float through = 1.0 - exp(-max(wet, 0.0) * uClarity);
  vec3 body = mix(uShallow, uDeep, through) * (0.42 + 0.58 * shade) * uWaterK;
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uHorizon, uZenith, clamp(R.y * 1.3, 0.0, 1.0));
  vec3 col = mix(body, sky, fres * 0.85);
  // the sun on it: its broad highlight, and a glitter off the smallest ripples (fast, gone with distance)
  vec3 g = texture2D(tRipple, vWorld.xz / uGlint.y + w2 * 3.0).xyz * 2.0 - 1.0;
  vec3 Rg = reflect(-V, normalize(N + vec3(g.x, 0.0, g.y) * 0.3 / (1.0 + dist * 0.05)));
  col += uSunColor * (pow(max(dot(R, uSunDir), 0.0), 180.0) * 1.6 + pow(max(dot(Rg, uSunDir), 0.0), 1200.0) * 5.0 * uGlint.x) * shade * uSunScale;
  // foam where it touches the shore, running up and back with the swell and breaking up with the ripples;
  // white water where a river runs steep
  float lap = sin(fract(uTime * 0.143) * 6.2831853 + n * 6.0) * 0.5 + 0.5;
  float foam = smoothstep(0.09 + lap * 0.09, 0.0, wet + (n - 0.5) * 0.06) * step(0.0, wet);   // (a line at the shore, not the whole shallows)
  // a waterfall: where the surface stands steep it is white water, in threads drawn out downward and running down
  // (there they take the place of the froth of a fast river, whose pattern is laid from above and would stand still)
  vec3 gn = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float fall = smoothstep(uFall.x, uFall.y, 1.0 - abs(gn.y)) * (1.0 - uSea);
  foam = max(foam, smoothstep(1.15, 1.95, length(vFlow)) * smoothstep(0.42, 0.8, n + 0.2) * (1.0 - fall));   // (only where it really tumbles: a brook on a hillside is not all froth)
  // the sea's surf: each crest of the swell breaks white as it comes into the shallows, broken up by the ripples
  // (from a hand's depth out: nearer the edge the phase hardly changes across the band, and all of it would whiten at once)
  if (uSea > 0.5) foam = max(foam, smoothstep(0.8, 0.97, sin(swellPhase(depth))) * smoothstep(0.15, 0.5, depth) * smoothstep(1.9, 0.6, depth) * smoothstep(0.32, 0.72, n + 0.12) * 0.75);
  if (fall > 0.0) {
    vec2 along = normalize(vec2(-gn.z, gn.x) + vec2(1e-4, 0.0));
    float u = dot(vWorld.xz, along) / uFall.w;
    // (each layer's offset taken modulo its own repeat: the threads run on without a jump)
    float k = uTime * uFall.z / (uFall.w * 9.0);
    float v = vWorld.y / (uFall.w * 9.0), dv = fract(k), dv2 = fract(k * 2.4 * 1.3);   // (the fine threads run a third faster)
    float threads = texture2D(tNoise, vec2(u * 0.33, v + dv)).r * 0.6 + texture2D(tNoise, vec2(u * 0.9 + 0.3, v * 2.4 + dv2)).b * 0.4;
    foam = max(foam, fall * smoothstep(0.26, 0.6, threads));
    col *= 1.0 - 0.25 * fall * (1.0 - threads);                 // (the water between the threads runs dark and clear)
  }
  col = mix(col, uFoam * (0.5 + 0.5 * shade) * (0.3 + 0.7 * uWaterK), foam * 0.85);
  // (the edge fades in over the first hand of depth: the shoreline is soft, whatever the ground's triangles do under it)
  float alpha = clamp(0.2 + through * 0.9 + fres * 0.5 + foam, 0.0, 1.0) * smoothstep(0.0, 0.11, wet);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const LAVA_FRAG = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tNoise;
uniform float uTime;
uniform vec3 uCrust, uGlow, uCore;
varying vec3 vWorld;
varying float vDepth;
varying vec2 vFlow;
void main() {
  if (vDepth < -0.05) discard;
  // a fall: where the surface stands steep, a pattern laid from above would smear into stripes. There it is laid
  // along the face instead, drawn out downward, and runs down it
  vec3 gn = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float fall = smoothstep(0.45, 0.8, 1.0 - abs(gn.y)), fallK = step(0.5, fall);
  vec2 along = normalize(vec2(-gn.z, gn.x) + vec2(1e-4, 0.0));
  // the crust creeps downhill: two copies of the pattern half a cycle apart, cross-faded, so it never smears
  vec2 uv = mix(vWorld.xz * 0.045, vec2(dot(vWorld.xz, along) * 0.085, vWorld.y * 0.028 + uTime * 0.1), fallK);
  vec2 flow = vFlow / max(1.0, length(vFlow));          // (lava creeps: past a slope of 8 % it runs no faster)
  vec2 f = (flow * 0.9 + vec2(0.012, 0.007)) * (1.0 - fallK);
  float ph = fract(uTime * 0.05), ph2 = fract(uTime * 0.05 + 0.5);
  vec4 a = texture2D(tNoise, uv - f * ph * 3.0);
  vec4 b = texture2D(tNoise, uv - f * ph2 * 3.0 + 0.37);
  float w = abs(ph * 2.0 - 1.0);
  float plates = mix(a.r, b.r, w);
  float fine = mix(texture2D(tNoise, uv * 3.7 - f * ph * 9.0).b, texture2D(tNoise, uv * 3.7 - f * ph2 * 9.0 + 0.61).b, w);
  float slow = texture2D(tNoise, uv * 0.23 + uTime * 0.002).a;
  // hot where the plates part: the pattern's ridges, wider where the lava runs fast and where it wells up
  float heat = smoothstep(0.13 + 0.1 * slow, 0.0, abs(plates - 0.5) - 0.03 * length(flow)) ;
  heat = clamp(heat + (fine - 0.5) * 0.35 + (slow - 0.5) * 0.5 + length(flow) * 0.25, 0.0, 1.0);
  heat *= 0.85 + 0.15 * sin(uTime * 1.3 + slow * 12.0);
  // falling lava has no time to crust over: it glows, darker threads of cooling rock drawn down in it
  heat = mix(heat, clamp(0.62 + 1.1 * (plates - 0.45) + 0.35 * (fine - 0.5), 0.3, 1.0), fall);
  vec3 col = mix(uCrust * (0.7 + 0.6 * fine), uGlow, smoothstep(0.25, 0.7, heat));
  col = mix(col, uCore, smoothstep(0.72, 1.0, heat));
  // the shore's cooled rim
  col = mix(uCrust * 0.8, col, smoothstep(0.0, 0.35, vDepth));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const lin = (hex) => new THREE.Color(hex);   // (linear working colour: the shaders tone-map and encode)

/**
 * @param {object} o
 * @param {object} o.world decodeWorld()'s result
 * @param {THREE.Texture} o.surface the island's tint and the canopy's shade (surface.png)
 * @param {object} o.cfg CONFIG.matanui.water
 * @param {{uniforms:object}} [o.horizon] the island's horizon (horizon.js): the mountains' shadows on the water
 */
export function createWater({ world, surface, cfg, horizon = null }) {
  const F = world.field, g = world.grid, sky = horizon || horizonFallback();
  const group = new THREE.Group();
  group.name = 'water';

  const tex = (bytes, size) => {
    const t = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
  const ripple = tex(rippleNormalBytes(128, 11, 3), 128), noise = tex(noiseBytes(128, 23), 128);

  // how deep the sea is, per height sample: 0 on land .. 1 at 24 m (and beyond)
  const depthBytes = new Uint8Array(g.nx * g.nz);
  for (let p = 0; p < depthBytes.length; p++) { const h = F.h[p]; depthBytes[p] = h >= 0 ? 0 : Math.min(255, Math.round((-h / 24) * 255)); }
  const depthTex = new THREE.DataTexture(depthBytes, g.nx, g.nz, THREE.RedFormat);
  depthTex.magFilter = THREE.LinearFilter; depthTex.minFilter = THREE.LinearFilter;
  depthTex.needsUpdate = true;

  const A = cfg.anim;
  const shared = {
    tRipple: { value: ripple }, tNoise: { value: noise }, tDepth: { value: depthTex }, tSurface: { value: surface },
    uGrid: { value: new THREE.Vector4(g.x0, g.z0, 1 / (g.nx * g.cell), 1 / (g.nz * g.cell)) },
    uHalf: { value: new THREE.Vector2(0.5 / g.nx, 0.5 / g.nz) },
    uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() },
    uTime: { value: 0 }, uSunScale: { value: 1 }, uWaterK: { value: 1 }, ...sky.uniforms,
    uWind: { value: new THREE.Vector4(...A.wind) }, uFlowK: { value: new THREE.Vector2(...A.flow) }, uFall: { value: new THREE.Vector4(...A.fall) },
    uGlint: { value: new THREE.Vector2(...A.glint) }, uSwell: { value: new THREE.Vector4(...A.swell) }, uViewer: { value: new THREE.Vector2() },
  };
  const waterMaterial = (look, sea) => new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...gradeUniforms(), ...shared,
      uShallow: { value: lin(look.shallow) }, uDeep: { value: lin(look.deep) }, uFoam: { value: lin(look.foam) }, uClarity: { value: look.clarity }, uSea: { value: sea ? 1 : 0 },
      uRipple: { value: new THREE.Vector3(...look.ripple) } },
    vertexShader: sea ? SEA_VERT : COMMON_VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: false, fog: true,
  });

  // --- the sea: a grid fine about the viewer, coarse to the horizon ---
  const lines = seaLines(A.grid[0], A.grid[1], cfg.seaSize / 2), nl = lines.length;
  const seaPos = new Float32Array(nl * nl * 3), seaIdx = new Uint16Array((nl - 1) * (nl - 1) * 6);
  for (let b = 0; b < nl; b++) for (let a = 0; a < nl; a++) { const q = (b * nl + a) * 3; seaPos[q] = lines[a]; seaPos[q + 2] = lines[b]; }
  for (let b = 0, q = 0; b + 1 < nl; b++) for (let a = 0; a + 1 < nl; a++, q += 6) {
    const v = b * nl + a;
    seaIdx[q] = v; seaIdx[q + 1] = v + nl; seaIdx[q + 2] = v + 1; seaIdx[q + 3] = v + 1; seaIdx[q + 4] = v + nl; seaIdx[q + 5] = v + nl + 1;
  }
  const seaGeo = new THREE.BufferGeometry();
  seaGeo.setAttribute('position', new THREE.BufferAttribute(seaPos, 3));
  seaGeo.setIndex(new THREE.BufferAttribute(seaIdx, 1));
  const sea = new THREE.Mesh(seaGeo, waterMaterial(cfg.sea, true));
  sea.renderOrder = -20;          // before every other see-through thing (effects are drawn over the water)
  sea.frustumCulled = false;
  group.add(sea);

  // --- fresh water and lava, in blocks ---
  const freshMat = waterMaterial(cfg.fresh, false);
  const lavaMat = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...gradeUniforms(), tNoise: shared.tNoise, uTime: shared.uTime,
      uCrust: { value: lin(cfg.lava.crust) }, uGlow: { value: lin(cfg.lava.glow).multiplyScalar(cfg.lava.glowPower) }, uCore: { value: lin(cfg.lava.core).multiplyScalar(cfg.lava.corePower) } },
    vertexShader: COMMON_VERT, fragmentShader: LAVA_FRAG, fog: true,
  });
  const B = cfg.block;
  const stats = { waterTriangles: 0, lavaTriangles: 0, seaTriangles: seaIdx.length / 3, meshes: 0 };
  for (let k0 = 0; k0 < g.nz - 1; k0 += B) for (let i0 = 0; i0 < g.nx - 1; i0 += B) {
    const block = { i0: i0 - 1, k0: k0 - 1, i1: Math.min(g.nx - 1, i0 + B) + 1, k1: Math.min(g.nz - 1, k0 + B) + 1 };
    for (const kind of [FLUID.WATER, FLUID.LAVA]) {
      const m = buildFluidGeometry(world, kind, block);
      if (!m) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
      geo.setAttribute('aDepth', new THREE.BufferAttribute(m.depth, 1));
      geo.setAttribute('aFlow', new THREE.BufferAttribute(m.flow, 2));
      geo.setIndex(new THREE.BufferAttribute(m.index, 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, kind === FLUID.LAVA ? lavaMat : freshMat);
      mesh.matrixAutoUpdate = false;
      if (kind === FLUID.WATER) mesh.renderOrder = -19;
      group.add(mesh);
      stats.meshes++;
      if (kind === FLUID.LAVA) stats.lavaTriangles += m.index.length / 3; else stats.waterTriangles += m.index.length / 3;
    }
  }

  const tmp = new THREE.Color();
  return {
    group, sea, stats,
    /** The ripples' normal map (alpha: their height) and the noise the water is patterned with, for other water to share. */
    textures: { ripple, noise },
    /**
     * @param {number} dt
     * @param {{x:number, z:number}} focus the viewer
     * @param {object} air the atmosphere's blended air (horizon, zenith, sun as sRGB triplets; sunPower)
     * @param {THREE.Vector3} sunDir
     * @param {number} sunScale how much of the sun reaches the viewer's surroundings (0 underground)
     */
    update(dt, focus, air, sunDir, sunScale = 1) {
      shared.uTime.value += dt;
      shared.uHorizon.value.setRGB(air.horizon[0], air.horizon[1], air.horizon[2], THREE.SRGBColorSpace);
      shared.uZenith.value.setRGB(air.zenith[0], air.zenith[1], air.zenith[2], THREE.SRGBColorSpace);
      shared.uSunColor.value.copy(tmp.setRGB(air.sun[0], air.sun[1], air.sun[2], THREE.SRGBColorSpace)).multiplyScalar(air.sunPower * 0.5);
      shared.uSunDir.value.copy(sunDir);
      shared.uSunScale.value = sunScale;
      shared.uWaterK.value = air.water ?? 1;
      shared.uViewer.value.set(focus.x, focus.z);
      // the sea follows the viewer in whole cells of its fine grid (its lines stay on the same places of the world)
      sea.position.set(Math.round(focus.x / A.grid[0]) * A.grid[0], 0, Math.round(focus.z / A.grid[0]) * A.grid[0]);
      sea.updateMatrix();
    },
    dispose() {
      group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      sea.material.dispose(); freshMat.dispose(); lavaMat.dispose(); ripple.dispose(); noise.dispose(); depthTex.dispose();
    },
  };
}
