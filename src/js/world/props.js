/**
 * What stands on the island, drawn (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, section 6): rocks, trees, large
 * plants. The instances are data (propsData.js); this module shows the ones around the viewer.
 *
 *   near    Within `near[1]` m every instance is a GPU instance of its kit model: the finest level of detail to
 *           `near[0]` m, the middle one beyond. One InstancedMesh per model, level and material, refilled when
 *           the viewer has moved `refresh` m: the number of draw calls does not grow with the forest.
 *   far     Beyond that, to `far` m: each block of `block` x `block` cells is ONE mesh, every instance's
 *           coarsest level merged into it with its colour and light worked out once (the sun never moves). It
 *           is not drawn where the near instances are (a dithered cut around the viewer).
 *   solid   Trunks and rocks stop bodies: obstacles are added to the ground rules for the cells around the
 *           viewer, once.
 *
 * Materials, by the kit part's material name: `stone` (the ground's own rock texture, from the side it is seen;
 * its upward faces take the colour of the ground it lies on: snow, sand, moss), `bark` (its own colour with a
 * ground texture's grain), `paint` (its own colour), `leaf` (its own colour, two-sided, moved by the wind).
 * All take the island's baked shadow, like the ground.
 */
import * as THREE from 'three';
import { forEachNear, modelExtent } from './propsData.js';
import { sampleChannel } from './heightfield.js';

const KINDS = ['stone', 'bark', 'paint', 'leaf'];

const VERT_PARS = /* glsl */`
attribute vec4 aCol;
attribute vec4 aLook;        // per instance: the texture layer (stone, bark), the ground material under it, its shade
uniform float uTime;
varying vec4 vCol;
varying vec4 vLook;
varying vec3 vObj;
varying vec3 vObjN;
varying vec2 vPUv;
varying vec2 vWXZ;
`;
const VERT_MAIN = /* glsl */`
vCol = aCol; vLook = aLook; vPUv = uv;
vObj = position * length(instanceMatrix[0].xyz);     // metres on the model, whatever its size
vObjN = normal;
#ifdef MN_LEAF
{
  float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
  transformed.xz += vec2(sin(uTime * 1.3 + ph + position.y * 0.3), cos(uTime * 1.1 + ph * 1.3 + position.y * 0.27)) * (uSway * aCol.a);
}
#endif
vWXZ = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;
`;
const FRAG_PARS = /* glsl */`
uniform mediump sampler2DArray tLayers;
uniform sampler2D tSurface;
uniform vec4 uSurf;
uniform vec2 uSurfHalf;
uniform vec3 uMean[MN_LAYERS];
uniform float uTile, uCap, uSunComp, uFill;
varying vec4 vCol;
varying vec4 vLook;
varying vec3 vObj;
varying vec3 vObjN;
varying vec2 vPUv;
varying vec2 vWXZ;
`;
const FRAG_COLOR = /* glsl */`
vec3 mnOwn = pow(vCol.rgb, vec3(2.2));                 // (kits store sRGB)
#if defined(MN_STONE)
  vec3 mnW = abs(normalize(vObjN)); mnW = mnW * mnW * mnW; mnW /= (mnW.x + mnW.y + mnW.z);
  vec3 mnQ = vObj * uTile;
  vec3 mnTex = texture(tLayers, vec3(mnQ.zy, vLook.x)).rgb * mnW.x + texture(tLayers, vec3(mnQ.xz, vLook.x)).rgb * mnW.y + texture(tLayers, vec3(mnQ.xy, vLook.x)).rgb * mnW.z;
  vec3 mnC = mix(mnTex * mnOwn, uMean[int(vLook.y + 0.5)] * (0.7 + 0.3 * mnOwn.r), vCol.a * uCap);
#elif defined(MN_BARK)
  vec3 mnGrain = texture(tLayers, vec3(vPUv.x * 2.0, vPUv.y, vLook.x)).rgb / max(uMean[int(vLook.x + 0.5)], vec3(0.01));
  vec3 mnC = mnOwn * clamp(mnGrain, 0.45, 1.8);
#else
  vec3 mnC = mnOwn;
#endif
diffuseColor.rgb = mnC * vLook.z;
`;
const FRAG_LIGHT = /* glsl */`
{
  float mnShade = texture2D(tSurface, (vWXZ - uSurf.xy) * uSurf.zw + uSurfHalf).a;
  vec3 mnSun = reflectedLight.directDiffuse * uSunComp;
  reflectedLight.directDiffuse = mnSun * mnShade;
  reflectedLight.indirectDiffuse += mnSun * (1.0 - mnShade) * uFill;
}
`;

/** The material of one kind of kit part (shared uniforms: the ground's textures, the baked shadow, the wind). */
function propMaterial(kind, U, layerCount) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: kind === 'leaf' ? THREE.DoubleSide : THREE.FrontSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    const def = `#define MN_${kind.toUpperCase()}\n#define MN_LAYERS ${layerCount}\n`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${def}uniform float uSway;\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${def}${FRAG_PARS}`)
      .replace('#include <map_fragment>', FRAG_COLOR)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `matanui-prop-1-${kind}-${layerCount}`;
  return mat;
}

/** The far ring's material: colours as given (lit when the block was built), cut away around the viewer. */
function farMaterial(U) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNearCut = U.uNearCut;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vFarD;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFarD = length(mvPosition.xyz);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNearCut;\nvarying float vFarD;')
      .replace('#include <color_fragment>', `
        if (vFarD < uNearCut + 12.0 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)) discard;
        diffuseColor.rgb *= pow(vColor.rgb, vec3(2.2));`);
  };
  mat.customProgramCacheKey = () => 'matanui-prop-far-1';
  return mat;
}

const srgbToLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const linearToSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/**
 * @param {object} o
 * @param {object} o.world decodeWorld()'s result (its coarse baked shade lights the far ring)
 * @param {object} o.store parseProps()'s result
 * @param {Map<string, object>} o.kits kit name -> parseKit()'s result
 * @param {import('./ground.js').Ground} o.ground heights; it is given the solid things as obstacles
 * @param {THREE.DataArrayTexture} o.layers the ground materials' textures
 * @param {number[][]} o.means their mean colours, linear (terrainMaterial.js layerMeans)
 * @param {THREE.Texture} o.surface the island's far-view colour and baked shadow (surface.png)
 * @param {number[]} o.sun unit vector toward the sun
 * @param {object} o.cfg CONFIG.matanui.props
 */
export function createProps(o) {
  const { world, store, ground, cfg } = o;
  const g = world.grid, materials = world.meta.materials;
  const layerOf = (name) => Math.max(0, materials.findIndex((m) => m.name === name));
  const group = new THREE.Group();
  group.name = 'props';
  const U = {
    tLayers: { value: o.layers }, tSurface: { value: o.surface },
    uSurf: { value: new THREE.Vector4(g.x0, g.z0, 1 / (g.nx * g.cell), 1 / (g.nz * g.cell)) },
    uSurfHalf: { value: new THREE.Vector2(0.5 / g.nx, 0.5 / g.nz) },
    uMean: { value: o.means.map((c) => new THREE.Vector3(c[0], c[1], c[2])) },
    uTile: { value: 1 / cfg.stoneTile }, uCap: { value: cfg.cap }, uSunComp: { value: 1 }, uFill: { value: cfg.fill },
    uTime: { value: 0 }, uSway: { value: cfg.sway }, uNearCut: { value: cfg.near[1] - cfg.overlap },
  };
  const mats = Object.fromEntries(KINDS.map((k) => [k, propMaterial(k, U, o.means.length)]));
  const far = farMaterial(U);
  const stoneLayer = cfg.stoneOf.map(layerOf);

  // ---- the models: per level of detail, an instanced mesh per material; the coarsest kept as plain arrays ----
  const models = store.models.map((m) => {
    const kit = o.kits.get(m.kit), src = kit && kit.get(m.name);
    if (!src) return null;                                           // (a kit not made yet: its instances are not drawn)
    const barkLayer = layerOf(cfg.bark[m.name] || cfg.bark[m.kit] || cfg.bark.default);
    const levels = [0, 1].map((lod) => (src.lods[lod] || src.lods[0]).map((part) => {
      const kind = KINDS.includes(part.material) ? part.material : 'paint';
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
      geo.setAttribute('aCol', new THREE.BufferAttribute(part.color, 4, true));
      geo.setIndex(new THREE.BufferAttribute(part.index, 1));
      const cap = cfg.capacity[lod];
      const look = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      look.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aLook', look);
      const mesh = new THREE.InstancedMesh(geo, mats[kind], cap);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;                                    // (its instances are all around the viewer)
      mesh.castShadow = lod === 0; mesh.receiveShadow = true;
      mesh.count = 0; mesh.visible = false;
      mesh.name = `${m.name}:${lod}:${kind}`;
      group.add(mesh);
      return { mesh, look, kind, barkLayer };
    }));
    const ext = modelExtent(src);
    return { def: m, levels, coarse: src.lods[2] || src.lods[1] || src.lods[0], top: ext.top, reach: ext.reach, barkLayer };
  });

  const stats = { near: 0, fine: 0, farBlocks: 0, farBuilt: 0, farTriangles: 0, refills: 0, solids: 0 };
  const last = { x: Infinity, z: Infinity };
  const shadeChannel = world.regions.order.length;
  const bakedAt = (x, z) => (world.regions.bytes.length > shadeChannel * world.regions.grid.nx * world.regions.grid.nz
    ? sampleChannel(world.regions.bytes, world.regions.grid, shadeChannel, x, z) : 1);

  /** The look of instance i: [texture layer, ground material, shade] for a part of `kind`. */
  const lookOf = (i, kind, barkLayer, out) => {
    const hue = store.hue(i);
    out[0] = kind === 'stone' ? stoneLayer[hue] : barkLayer;
    out[1] = hue;
    out[2] = cfg.shade[0] + (cfg.shade[1] - cfg.shade[0]) * store.shade(i) / 15;
    return out;
  };

  // ---- near: refill the instanced meshes from what stands around the viewer ----
  const look3 = [0, 0, 0];
  function refill(x, z) {
    for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) p.mesh.count = 0;
    const r0 = cfg.near[0], r1 = cfg.near[1], plant2 = cfg.plants * cfg.plants;
    let fine = 0;
    const n = forEachNear(store, x, z, r1, (i, dx, dz) => {
      const m = models[store.model(i)];
      if (!m) return;
      const d2 = dx * dx + dz * dz;
      if (m.def.class === 'plant' && d2 > plant2) return;
      const lod = d2 < r0 * r0 ? 0 : 1;
      const px = x + dx, pz = z + dz, s = store.size(i), a = store.yaw(i), c = Math.cos(a) * s, sn = Math.sin(a) * s;
      const py = ground.terrain(px, pz);
      for (const p of m.levels[lod]) {
        const k = p.mesh.count;
        if (k >= p.mesh.instanceMatrix.count) continue;              // (over capacity: the furthest are simply not drawn)
        const e = p.mesh.instanceMatrix.array, q = k * 16;
        e[q] = c; e[q + 1] = 0; e[q + 2] = -sn; e[q + 3] = 0;
        e[q + 4] = 0; e[q + 5] = s; e[q + 6] = 0; e[q + 7] = 0;
        e[q + 8] = sn; e[q + 9] = 0; e[q + 10] = c; e[q + 11] = 0;
        e[q + 12] = px; e[q + 13] = py; e[q + 14] = pz; e[q + 15] = 1;
        lookOf(i, p.kind, p.barkLayer, look3);
        const L = p.look.array;
        L[k * 4] = look3[0]; L[k * 4 + 1] = look3[1]; L[k * 4 + 2] = look3[2]; L[k * 4 + 3] = 0;
        p.mesh.count = k + 1;
      }
      if (lod === 0) fine++;
    });
    for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) {
      p.mesh.visible = p.mesh.count > 0;
      if (p.mesh.count) { p.mesh.instanceMatrix.needsUpdate = true; p.look.needsUpdate = true; }
    }
    stats.near = n; stats.fine = fine; stats.refills++;
    last.x = x; last.z = z;
  }

  // ---- far: one merged mesh per block of cells ----
  const blocks = new Map();
  const B = cfg.block, bw = B * store.cell;
  const [ambient, sunK] = cfg.farLight;
  function buildBlock(bx, bz) {
    let verts = 0, tris = 0;
    const each = (fn) => {
      for (let k = bz * B; k < Math.min(store.rows, (bz + 1) * B); k++) for (let i = bx * B; i < Math.min(store.cols, (bx + 1) * B); i++) {
        const cell = k * store.cols + i;
        for (let p = store.offsets[cell], e = store.offsets[cell + 1]; p < e; p++) { const m = models[store.model(p)]; if (m && m.def.class !== 'plant') fn(p, m); }
      }
    };
    each((p, m) => { for (const part of m.coarse) { verts += part.position.length / 3; tris += part.index.length / 3; } });
    if (!verts) return null;
    const pos = new Float32Array(verts * 3), col = new Uint8Array(verts * 4), idx = verts > 65535 ? new Uint32Array(tris * 3) : new Uint16Array(tris * 3);
    let v = 0, t = 0;
    each((p, m) => {
      const x = store.x(p), z = store.z(p), y = ground.terrain(x, z), s = store.size(p), a = store.yaw(p), c = Math.cos(a), sn = Math.sin(a);
      const baked = bakedAt(x, z);
      for (const part of m.coarse) {
        const kind = KINDS.includes(part.material) ? part.material : 'paint';
        lookOf(p, kind, m.barkLayer, look3);
        const P = part.position, N = part.normal, C = part.color, base = v;
        for (let j = 0; j < P.length; j += 3) {
          const lx = P[j] * s, ly = P[j + 1] * s, lz = P[j + 2] * s;
          pos[v * 3] = x + lx * c + lz * sn; pos[v * 3 + 1] = y + ly; pos[v * 3 + 2] = z - lx * sn + lz * c;
          const nx = N[j] * c + N[j + 2] * sn, ny = N[j + 1], nz = -N[j] * sn + N[j + 2] * c;
          const light = (ambient + sunK * baked * Math.max(0, nx * o.sun[0] + ny * o.sun[1] + nz * o.sun[2])) * look3[2];
          const q = (j / 3) * 4, capK = kind === 'stone' ? (C[q + 3] / 255) * cfg.cap : 0;
          for (let ch = 0; ch < 3; ch++) {
            let own = srgbToLinear(C[q + ch] / 255);
            if (kind === 'stone') own = (o.means[look3[0]][ch] * own) * (1 - capK) + o.means[look3[1]][ch] * capK;
            col[v * 4 + ch] = Math.min(255, Math.round(linearToSrgb(Math.min(1, own * light)) * 255));
          }
          col[v * 4 + 3] = 255;
          v++;
        }
        const I = part.index;
        for (let j = 0; j < I.length; j++) idx[t++] = base + I[j];
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, far);
    mesh.name = `far:${bx}:${bz}`;
    mesh.matrixAutoUpdate = false;
    stats.farTriangles += tris;
    return { mesh, tris };
  }
  function farStep(x, z) {
    const r = cfg.far, keep = r * cfg.keep;
    const i0 = Math.max(0, Math.floor((x - r - store.x0) / bw)), i1 = Math.min(Math.ceil(store.cols / B) - 1, Math.floor((x + r - store.x0) / bw));
    const k0 = Math.max(0, Math.floor((z - r - store.z0) / bw)), k1 = Math.min(Math.ceil(store.rows / B) - 1, Math.floor((z + r - store.z0) / bw));
    let want = null, best = Infinity;
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const key = k * 4096 + i;
      if (blocks.has(key)) continue;
      const cx = store.x0 + (i + 0.5) * bw - x, cz = store.z0 + (k + 0.5) * bw - z, d = cx * cx + cz * cz;
      if (d < best) { best = d; want = [i, k, key]; }
    }
    if (want) {                                                       // (one block a call: building is spread over frames)
      const b = buildBlock(want[0], want[1]);
      blocks.set(want[2], b);
      if (b) { group.add(b.mesh); stats.farBuilt++; }
    }
    for (const [key, b] of blocks) {
      const i = key % 4096, k = Math.floor(key / 4096);
      const cx = store.x0 + (i + 0.5) * bw - x, cz = store.z0 + (k + 0.5) * bw - z;
      if (cx * cx + cz * cz > (keep + bw) * (keep + bw)) {
        if (b) { group.remove(b.mesh); b.mesh.geometry.dispose(); stats.farTriangles -= b.tris; }
        blocks.delete(key);
      }
    }
    stats.farBlocks = blocks.size;
    return !!want;
  }

  // ---- solid: trunks and rocks as obstacles, cell by cell as the viewer comes near ----
  const solid = new Uint8Array(store.cols * store.rows);
  function solidify(x, z) {
    const r = cfg.solid, c = store.cell;
    const i0 = Math.max(0, Math.floor((x - r - store.x0) / c)), i1 = Math.min(store.cols - 1, Math.floor((x + r - store.x0) / c));
    const k0 = Math.max(0, Math.floor((z - r - store.z0) / c)), k1 = Math.min(store.rows - 1, Math.floor((z + r - store.z0) / c));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const cell = k * store.cols + i;
      if (solid[cell]) continue;
      solid[cell] = 1;
      for (let p = store.offsets[cell], e = store.offsets[cell + 1]; p < e; p++) {
        const m = models[store.model(p)];
        if (!m || !m.def.collider) continue;
        const px = store.x(p), pz = store.z(p), s = store.size(p), y = ground.terrain(px, pz);
        ground.addObstacle({ shape: 'circle', x: px, z: pz, r: m.def.collider * s, y0: y - 3, y1: y + m.top * s });
        stats.solids++;
      }
    }
  }

  return {
    group, stats, uniforms: U,
    /**
     * @param {number} dt
     * @param {{x:number, z:number}} at the viewer
     * @param {number} sunComp what undoes the scene sun's dimming in baked shadow (atmosphere.sunCompensation)
     * @param {boolean} [all] build everything in reach now (a new place, behind the loading screen)
     */
    update(dt, at, sunComp, all = false) {
      U.uTime.value += dt;
      U.uSunComp.value = sunComp;
      if (all || Math.hypot(at.x - last.x, at.z - last.z) > cfg.refresh) refill(at.x, at.z);
      solidify(at.x, at.z);
      if (all) { while (farStep(at.x, at.z)); } else farStep(at.x, at.z);
    },
    dispose() {
      for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) { p.mesh.geometry.dispose(); p.mesh.dispose(); }
      for (const b of blocks.values()) if (b) b.mesh.geometry.dispose();
      for (const k of KINDS) mats[k].dispose();
      far.dispose();
    },
  };
}
