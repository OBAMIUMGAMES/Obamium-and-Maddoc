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
import { HORIZON_GLSL, horizonFallback } from './horizon.js';
import { parseLandmark, landmarkMound, landmarkLevel } from './landmarksData.js';

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0), _qp = new THREE.Quaternion(), _ax = new THREE.Vector3(1, 0, 0);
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

/**
 * Falling water on a landmark (a material named `..._fall`: Naho Falls pouring out of the Kaukau): a translucent sheet
 * over its own UVs (u across it 0..1, v down it from the lip, 0..1), threads of white drawn down it at a speed that
 * grows as it falls, glassy and darker at the lip, a band of white where it lands; no ground (landmarksData.js).
 * Unlit but for the sun's strength (uSunComp's inverse is the scene's dimming), so it fades with the day as the rest.
 */
function fallMaterial(U) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFallUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFallUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uFallTime, uFallLight;
varying vec2 vFallUv;
float fallH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fallN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fallH(i), fallH(i + vec2(1.0, 0.0)), f.x), mix(fallH(i + vec2(0.0, 1.0)), fallH(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
  float fu = vFallUv.x, fv = vFallUv.y, ft = uFallTime;
  float run = fv * (1.0 + fv);                                  // (further down, further run: it gathers speed)
  float s1 = fallN(vec2(fu * 9.0, run * 4.0 - mod(ft * 1.7, 64.0)));
  float s2 = fallN(vec2(fu * 23.0, run * 11.0 - mod(ft * 2.9, 64.0)));
  float threads = smoothstep(0.42, 0.85, s1 * 0.6 + s2 * 0.55);
  float lip = 1.0 - smoothstep(0.0, 0.1, fv), foot = smoothstep(0.8, 1.0, fv);
  float white = clamp(0.18 + threads * 0.75 + foot * 0.85 + smoothstep(0.08, 0.25, fv) * 0.15 - lip * 0.25, 0.0, 1.0);
  vec3 fc = mix(vec3(0.13, 0.36, 0.42), vec3(0.90, 0.95, 0.97), white);
  float edge = smoothstep(0.0, 0.07, fu) * smoothstep(1.0, 0.93, fu);
  vec4 diffuseColor = vec4(fc * uFallLight, (0.72 + 0.28 * white) * edge);`);
  };
  mat.customProgramCacheKey = () => 'matanui-landmark-fall-1';
  return mat;
}

/** A landmark material: lit by the scene, its sun undimmed (uSunComp) and shaded by the island's horizon. */
/** `afloat` (water.js): every point rides the sea's swell under it, so a leaf lies along the wave. */
function litMaterial(U, params, afloat = null) {
  const mat = new THREE.MeshStandardMaterial(params);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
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
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `matanui-landmark-1-${params.map ? 't' : 'c'}${params.envMap ? 'e' : ''}${afloat ? 'f' : ''}`;
  return mat;
}

/**
 * Build the landmarks.
 * @param {object} o
 * @param {{list:object, files:Object<string, Uint8Array>}} o.data the listing (landmarks.json) and each landmark's file
 * @param {Object<string, {colour:THREE.Texture, normal:THREE.Texture}>} o.textures by `<id>_<material>` (loader.js)
 * @param {import('./ground.js').Ground} o.ground the island's ground rules: each landmark's mound is added to it
 * @param {object} o.cfg CONFIG.matanui.landmarks
 * @param {{uniforms:object}} [o.horizon] the island's horizon (horizon.js)
 * @param {Map<string, {x:number, y:number, z:number, yaw:number, s?:number}[]>} [o.copies] where each `copies` landmark
 *   stands (`s`: times its size)
 * @param {(name:string)=>THREE.Material} [o.groundMaterial] the ground's shader for a part of the ground `name`'s own stone
 * @param {{glsl:string, uniforms:object}} [o.afloat] the sea's swell (water.js `afloat`): a landmark listed `afloat` rides it
 */
export function createLandmarks(o) {
  const { data, ground, cfg } = o;
  const group = new THREE.Group();
  group.name = 'landmarks';
  const sky = o.horizon || horizonFallback();
  const U = { ...sky.uniforms, uSunComp: { value: 1 }, uFill: { value: cfg.fill }, uFallTime: { value: 0 }, uFallLight: { value: 1 } };
  const tint = new THREE.Color().fromArray(cfg.tint || [1, 1, 1]);
  const shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const materials = [];
  const stats = { drawn: 0, triangles: 0, levels: {} };
  const sites = [];

  /** A landmark's material `name`: its baked pictures, or its plain colour. */
  function materialOf(L, name) {
    const def = L.materials[name] || {};
    const t = o.textures && o.textures[`${L.id}_${name}`];
    // a metal (its ORM says so): the sky to reflect, and its own, smoother roughness range
    const metal = (def.metalness ?? 0) > 0.5;
    const rr = metal ? (cfg.metalRoughness || [0.25, 0.7]) : cfg.roughness;
    // (a part of the island's own stone: the ground's shader paints it, as it does the cliffs)
    if (def.ground && o.groundMaterial) { const mat = o.groundMaterial(def.ground); return { mat, textured: false, stone: true }; }
    if (def.fall) { const mat = fallMaterial(U); materials.push(mat); return { mat, textured: true }; }
    const mat = t
      ? litMaterial(U, { map: t.colour, normalMap: t.normal, normalScale: new THREE.Vector2(cfg.normal, -cfg.normal), color: tint,
        roughness: Math.max(rr[0], Math.min(rr[1], def.roughness ?? 0.85)), metalness: def.metalness ?? 0,
        ...(metal ? { envMap: metalEnv(), envMapIntensity: cfg.metalEnv ?? 1 } : {}) }, L.afloat && o.afloat)
      : def.unlit
        ? new THREE.MeshBasicMaterial({ color: new THREE.Color().fromArray(def.factor || [0, 0, 0]) })    // (its own light, or none)
        : litMaterial(U, { color: new THREE.Color().fromArray(def.factor || [0.5, 0.5, 0.5]).multiply(tint), roughness: def.roughness ?? 0.7, metalness: def.metalness ?? 0 });
    materials.push(mat);
    return { mat, textured: !!t };
  }
  function geometryOf(a, textured, stone) {
    const geo = new THREE.BufferGeometry();
    if (stone && a.color) {
      const c = cliffCorners(a);
      geo.setAttribute('position', new THREE.BufferAttribute(c.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(c.normal, 3));
      geo.setAttribute('aCliff', new THREE.BufferAttribute(c.aCliff, 4, true));
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      return geo;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
    if (a.uv && textured) geo.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
    geo.setIndex(new THREE.BufferAttribute(a.index, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return geo;
  }

  /** A landmark that stands many times: instanced meshes per material and level, a mound per copy. */
  function buildCopies(L, parts, list) {
    const holder = new THREE.Group();
    holder.name = `landmark:${L.id}`;
    const n = list.length;
    const levels = [[], [], []], tris = [0, 0, 0], box = new THREE.Box3();
    for (const [name, e] of parts) {
      const { mat, textured } = materialOf(L, name);
      e.lods.forEach((a, k) => {
        if (!a) return;
        const geo = geometryOf(a, textured);
        if (k === 0) box.union(geo.boundingBox);
        const mesh = new THREE.InstancedMesh(geo, mat, n);
        mesh.name = `${L.id}:${name}:${k}`;
        mesh.count = 0;
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        holder.add(mesh);
        levels[k].push(mesh);
        tris[k] += a.index.length / 3;
        if (k === L.shadow && cfg.shadows) {
          const caster = new THREE.InstancedMesh(geo, shadowOnly, n);
          caster.name = `${L.id}:${name}:shadow`;
          caster.castShadow = true;
          caster.receiveShadow = false;
          // (`sink`: the caster, a coarser level, let down so far that nowhere it stands out of the drawn one and
          // shades it in patches - a wide leaf, all but flat)
          const down = new THREE.Matrix4().makeTranslation(0, -(L.sink || 0), 0);
          list.forEach((c, i) => caster.setMatrixAt(i, _m4.multiplyMatrices(down, c.matrix)));
          caster.computeBoundingSphere();
          holder.add(caster);
        }
      });
    }
    group.add(holder);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    // (`mound: false`: walked on by its site's decks instead - a treetop deck a body passes under is no hill)
    const mound = L.mound === false ? null : landmarkMound(parts, cfg.moundCell, L.clear || []);
    for (const c of list) {
      c.centre = sphere.center.clone().applyMatrix4(c.matrix);
      c.level = -1;
      c.radius = sphere.radius * (c.s || 1);
      c.mound = mound ? ground.addMound({ x: c.x, z: c.z, y: c.y, yaw: c.yaw, s: c.s || 1, g: mound, id: `landmark:${L.id}` }) : null;
    }
    sites.push({ L, holder, copies: list, levels, tris, radius: sphere.radius, last: null, drawnTris: 0, level: -1, mound: null });
  }

  /** Each copy at the level its distance is worth: the instanced meshes refilled (when the viewer has moved). */
  function fillCopies(s, at) {
    if (s.last && Math.hypot(at.x - s.last.x, at.z - s.last.z) < REFILL) return;
    s.last = { x: at.x, z: at.z };
    // (a small piece drawn only close by - `far` - keeps its own distances: the game's one pair is for the great ones)
    const lod = (s.L.far && s.L.lod) || cfg.lod || s.L.lod;
    const counts = [0, 0, 0];
    let best = 2;
    const far = s.L.far ?? Infinity;   // (a copy further than `far` is not drawn: the pebbles that edge a village's ways)
    for (const c of s.copies) {
      const d = Math.max(0, Math.hypot(at.x - c.centre.x, at.z - c.centre.z) - c.radius);
      if (d > far) { c.level = -1; continue; }
      c.level = landmarkLevel(d, lod, c.level, cfg.slack);
      const k = c.level, i = counts[k]++;
      for (const m of s.levels[k]) m.setMatrixAt(i, c.matrix);
      if (k < best) best = k;
    }
    s.drawnTris = 0;
    s.levels.forEach((ms, k) => {
      for (const m of ms) {
        m.count = counts[k];
        m.visible = counts[k] > 0;
        m.instanceMatrix.needsUpdate = true;
        if (counts[k]) m.computeBoundingSphere();
      }
      s.drawnTris += counts[k] * s.tris[k];
    });
    s.level = best;
  }

  for (const L of data.list.landmarks) {
    const bytes = data.files[L.id];
    if (!bytes) continue;
    const parts = parseLandmark(bytes);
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
    const tris = [0, 0, 0];
    const sphere = new THREE.Sphere(), box = new THREE.Box3();
    for (const [name, e] of parts) {
      const { mat, textured, stone } = materialOf(L, name);
      e.lods.forEach((a, k) => {
        if (!a) return;
        const geo = geometryOf(a, textured, stone);
        if (k === 0) box.union(geo.boundingBox);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = `${L.id}:${name}:${k}`;
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        levels[k].add(mesh);
        tris[k] += a.index.length / 3;
        if (k === L.shadow && cfg.shadows) {
          const caster = new THREE.Mesh(geo, shadowOnly);
          caster.name = `${L.id}:${name}:shadow`;
          caster.castShadow = true;
          caster.receiveShadow = false;
          holder.add(caster);
        }
      });
    }
    for (const lv of levels) { lv.visible = false; holder.add(lv); }
    group.add(holder);
    box.getBoundingSphere(sphere);
    sphere.applyMatrix4(holder.matrixWorld);
    // its ground: the top of what is drawn, a mound on the island's ground rules
    const mound = landmarkMound(parts, cfg.moundCell, L.clear || []);
    const kept = mound ? ground.addMound({ x: L.at[0], z: L.at[2], y: L.at[1], yaw: L.yaw, g: mound, id: `landmark:${L.id}` }) : null;
    sites.push({ L, holder, levels, tris, centre: sphere.center.clone(), radius: sphere.radius, level: -1, mound: kept });
  }

  /**
   * Follow the viewer: each landmark at the level its distance is worth (from the nearest point of its bounds).
   * @param {{x:number, z:number}} at the viewer
   * @param {number} sunComp what undoes the dimming of the scene's sun (atmosphere.js)
   * @param {boolean} [deep] deep under the ground: nothing of the open air is drawn
   * @param {number} [reflect] how strongly metals reflect their daytime sky now (1 by day, less at night: matanui.js)
   */
  function update(at, sunComp, deep = false, reflect = 1) {
    U.uSunComp.value = sunComp;
    U.uFallTime.value = (performance.now() / 1000) % 3600;
    U.uFallLight.value = Math.min(1, 1 / Math.max(1e-3, sunComp));   // (the sheet is unlit: dimmed as the sun is)
    for (const m of materials) if (m.envMap) m.envMapIntensity = (cfg.metalEnv ?? 1) * reflect;
    let drawn = 0, triangles = 0;
    for (const s of sites) {
      if (s.copies) {
        s.holder.visible = !deep;
        if (!deep) { fillCopies(s, at); drawn++; triangles += s.drawnTris; }
        stats.levels[s.L.id] = s.level;
        continue;
      }
      const d = Math.max(0, Math.hypot(at.x - s.centre.x, at.z - s.centre.z) - s.radius);
      const lod = cfg.lod || s.L.lod;
      const level = landmarkLevel(d, lod, s.level, cfg.slack);
      if (level !== s.level) {
        s.levels.forEach((g, k) => { g.visible = k === level; });
        s.level = level;
      }
      s.holder.visible = !deep;
      if (!deep) { drawn++; triangles += s.tris[level]; }
      stats.levels[s.L.id] = level;
    }
    stats.drawn = drawn; stats.triangles = triangles;
  }

  function dispose() {
    for (const s of sites) {
      if (s.mound) ground.removeMound(s.mound);
      for (const c of s.copies || []) if (c.mound) ground.removeMound(c.mound);
      s.holder.traverse((m) => { if (m.isMesh && m.material !== shadowOnly) m.geometry.dispose(); });
    }
    for (const m of materials) { m.dispose(); if (m.map) m.map.dispose(); if (m.normalMap) m.normalMap.dispose(); }
    shadowOnly.dispose();
  }

  return { group, stats, sites, uniforms: U, update, dispose };
}
