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
 */
import * as THREE from 'three';
import { HORIZON_GLSL, horizonFallback } from './horizon.js';
import { parseLandmark, landmarkMound, landmarkLevel } from './landmarksData.js';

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
function litMaterial(U, params) {
  const mat = new THREE.MeshStandardMaterial(params);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `matanui-landmark-1-${params.map ? 't' : 'c'}${params.envMap ? 'e' : ''}`;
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

  for (const L of data.list.landmarks) {
    const bytes = data.files[L.id];
    if (!bytes) continue;
    const parts = parseLandmark(bytes);
    const holder = new THREE.Group();
    holder.name = `landmark:${L.id}`;
    holder.position.set(L.at[0], L.at[1], L.at[2]);
    holder.rotation.y = L.yaw;
    holder.updateMatrixWorld(true);
    const levels = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    const tris = [0, 0, 0];
    const sphere = new THREE.Sphere(), box = new THREE.Box3();
    for (const [name, e] of parts) {
      const def = L.materials[name] || {};
      const t = o.textures && o.textures[`${L.id}_${name}`];
      // a metal (its ORM says so): the sky to reflect, and its own, smoother roughness range
      const metal = (def.metalness ?? 0) > 0.5;
      const rr = metal ? (cfg.metalRoughness || [0.25, 0.7]) : cfg.roughness;
      const mat = t
        ? litMaterial(U, { map: t.colour, normalMap: t.normal, normalScale: new THREE.Vector2(cfg.normal, -cfg.normal), color: tint,
          roughness: Math.max(rr[0], Math.min(rr[1], def.roughness ?? 0.85)), metalness: def.metalness ?? 0,
          ...(metal ? { envMap: metalEnv(), envMapIntensity: cfg.metalEnv ?? 1 } : {}) })
        : def.unlit
          ? new THREE.MeshBasicMaterial({ color: new THREE.Color().fromArray(def.factor || [0, 0, 0]) })    // (its own light, or none)
          : litMaterial(U, { color: new THREE.Color().fromArray(def.factor || [0.5, 0.5, 0.5]).multiply(tint), roughness: def.roughness ?? 0.7, metalness: def.metalness ?? 0 });
      materials.push(mat);
      e.lods.forEach((a, k) => {
        if (!a) return;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
        if (a.uv && t) geo.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
        geo.setIndex(new THREE.BufferAttribute(a.index, 1));
        geo.computeBoundingSphere();
        geo.computeBoundingBox();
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
    for (const m of materials) if (m.envMap) m.envMapIntensity = (cfg.metalEnv ?? 1) * reflect;
    let drawn = 0, triangles = 0;
    for (const s of sites) {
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
      s.holder.traverse((m) => { if (m.isMesh && m.material !== shadowOnly) m.geometry.dispose(); });
    }
    for (const m of materials) { m.dispose(); if (m.map) m.map.dispose(); if (m.normalMap) m.normalMap.dispose(); }
    shadowOnly.dispose();
  }

  return { group, stats, sites, uniforms: U, update, dispose };
}
