/**
 * The open world's water and lava (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Water and lava").
 *
 *   the sea     one plane at y = 0 that follows the viewer; how deep it is at a point comes from a texture made
 *               of the height field (shallows clear over the sand, the deep opaque and dark, foam on the shore)
 *   fresh water the lakes and rivers the pipeline marked (fluid.bin, fluidh.bin): a mesh over the wet samples at
 *               their own surface height, widened by a ring of samples so the surface runs into its banks;
 *               rivers flow down their own slope
 *   lava        the same mesh for the samples marked lava, with a glowing crust that creeps downhill
 *   falls       where either surface stands steep (a waterfall, the lava falls) its pattern is laid along the face
 *               and runs down it: white threads of water, glowing lava with dark threads of cooling rock
 *
 * buildFluidGeometry() is pure (unit-tested); the rest is three.js.
 */
import * as THREE from 'three';
import { FLUID } from './worldData.js';
import { noiseBytes, rippleNormalBytes } from './noise.js';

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

const COMMON_VERT = /* glsl */`
#include <common>
#include <fog_pars_vertex>
attribute float aDepth;
attribute vec2 aFlow;
varying vec3 vWorld;
varying float vDepth;
varying vec2 vFlow;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vDepth = aDepth;
  vFlow = aFlow;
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
varying vec3 vWorld;
varying float vDepth;
varying vec2 vFlow;
void main() {
  vec2 guv = (vWorld.xz - uGrid.xy) * uGrid.zw + uHalf;
  float depth = vDepth;
  if (uSea > 0.5) depth = texture2D(tDepth, guv).r * 24.0 + step(1.0, max(abs(guv.x - 0.5), abs(guv.y - 0.5)) * 2.0) * 24.0;
  if (depth < -0.02) discard;                                   // (the bank: under the ground anyway)
  float shade = texture2D(tSurface, guv).a;
  vec3 V = cameraPosition - vWorld;
  float dist = length(V);
  V /= dist;
  // ripples: two layers sliding against each other (carried downstream on a river), flattening with distance
  vec2 drift = vFlow * uTime * 1.6;
  vec3 r1 = texture2D(tRipple, vWorld.xz * 0.062 + uTime * vec2(0.011, 0.006) - drift * 0.062).xyz * 2.0 - 1.0;
  vec3 r2 = texture2D(tRipple, vWorld.xz * 0.17 - uTime * vec2(0.008, 0.013) - drift * 0.17).xyz * 2.0 - 1.0;
  float calm = 1.0 / (1.0 + dist * 0.012);
  vec3 N = normalize(vec3((r1.x + r2.x * 0.6) * calm, 1.25, (r1.y + r2.y * 0.6) * calm));
  float facing = max(dot(V, N), 0.0);
  float fres = 0.03 + 0.97 * pow(1.0 - facing, 5.0);
  // the water's own colour by how much of it the light crosses
  float through = 1.0 - exp(-max(depth, 0.0) * uClarity);
  vec3 body = mix(uShallow, uDeep, through) * (0.42 + 0.58 * shade);
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uHorizon, uZenith, clamp(R.y * 1.3, 0.0, 1.0));
  vec3 col = mix(body, sky, fres * 0.85);
  col += uSunColor * pow(max(dot(R, uSunDir), 0.0), 180.0) * 1.6 * shade * uSunScale;
  // foam where it touches the shore, breaking up with the ripples; white water where a river runs steep
  float n = texture2D(tNoise, vWorld.xz * 0.21 + uTime * vec2(0.02, -0.015) - drift * 0.21).r;
  float lap = sin(uTime * 0.9 + n * 6.0) * 0.5 + 0.5;
  float foam = smoothstep(0.14 + lap * 0.12, 0.0, depth + (n - 0.5) * 0.1) * step(0.0, depth);   // (a line at the shore, not the whole shallows)
  foam = max(foam, smoothstep(1.15, 1.95, length(vFlow)) * smoothstep(0.42, 0.8, n + 0.2));   // (only where it really tumbles: a brook on a hillside is not all froth)
  // a waterfall: where the surface stands steep it is white water, in threads drawn out downward and running down
  vec3 gn = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  float fall = smoothstep(0.5, 0.82, 1.0 - abs(gn.y)) * (1.0 - uSea);
  if (fall > 0.0) {
    vec2 along = normalize(vec2(-gn.z, gn.x) + vec2(1e-4, 0.0));
    float u = dot(vWorld.xz, along);
    float threads = texture2D(tNoise, vec2(u * 0.33, vWorld.y * 0.045 + uTime * 0.85)).r * 0.6 + texture2D(tNoise, vec2(u * 0.9 + 0.3, vWorld.y * 0.11 + uTime * 1.5)).b * 0.4;
    foam = max(foam, fall * smoothstep(0.28, 0.62, threads));
  }
  col = mix(col, uFoam * (0.5 + 0.5 * shade), foam * 0.85);
  // (the edge fades in over the first hand of depth: the shoreline is soft, whatever the ground's triangles do under it)
  float alpha = clamp(0.2 + through * 0.9 + fres * 0.5 + foam, 0.0, 1.0) * smoothstep(0.0, 0.11, depth);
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
 * @param {THREE.Texture} o.surface the island's tint and baked shade (surface.png)
 * @param {object} o.cfg CONFIG.matanui.water
 */
export function createWater({ world, surface, cfg }) {
  const F = world.field, g = world.grid;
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

  const shared = {
    tRipple: { value: ripple }, tNoise: { value: noise }, tDepth: { value: depthTex }, tSurface: { value: surface },
    uGrid: { value: new THREE.Vector4(g.x0, g.z0, 1 / (g.nx * g.cell), 1 / (g.nz * g.cell)) },
    uHalf: { value: new THREE.Vector2(0.5 / g.nx, 0.5 / g.nz) },
    uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() },
    uTime: { value: 0 }, uSunScale: { value: 1 },
  };
  const waterMaterial = (look, sea) => new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...shared,
      uShallow: { value: lin(look.shallow) }, uDeep: { value: lin(look.deep) }, uFoam: { value: lin(look.foam) }, uClarity: { value: look.clarity }, uSea: { value: sea ? 1 : 0 } },
    vertexShader: COMMON_VERT, fragmentShader: WATER_FRAG, transparent: true, depthWrite: false, fog: true,
  });

  // --- the sea ---
  const seaGeo = new THREE.PlaneGeometry(cfg.seaSize, cfg.seaSize, 1, 1);
  seaGeo.rotateX(-Math.PI / 2);
  seaGeo.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(4), 1));
  seaGeo.setAttribute('aFlow', new THREE.BufferAttribute(new Float32Array(8), 2));
  const sea = new THREE.Mesh(seaGeo, waterMaterial(cfg.sea, true));
  sea.renderOrder = -20;          // before every other see-through thing (effects are drawn over the water)
  sea.frustumCulled = false;
  group.add(sea);

  // --- fresh water and lava, in blocks ---
  const freshMat = waterMaterial(cfg.fresh, false);
  const lavaMat = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tNoise: shared.tNoise, uTime: shared.uTime,
      uCrust: { value: lin(cfg.lava.crust) }, uGlow: { value: lin(cfg.lava.glow).multiplyScalar(cfg.lava.glowPower) }, uCore: { value: lin(cfg.lava.core).multiplyScalar(cfg.lava.corePower) } },
    vertexShader: COMMON_VERT, fragmentShader: LAVA_FRAG, fog: true,
  });
  const B = cfg.block;
  const stats = { waterTriangles: 0, lavaTriangles: 0, meshes: 0 };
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
      // the sea follows the viewer in whole steps of its ripple pattern (the pattern is in world space anyway)
      sea.position.set(Math.round(focus.x / 64) * 64, 0, Math.round(focus.z / 64) * 64);
    },
    dispose() {
      group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      sea.material.dispose(); freshMat.dispose(); lavaMat.dispose(); ripple.dispose(); noise.dispose(); depthTex.dispose();
    },
  };
}
