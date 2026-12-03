/**
 * What stands on the island, drawn (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, section 6): rocks, trees, large
 * plants. The instances are data (propsData.js); this module shows the ones around the camera, each in the way
 * its apparent size is worth: a thing's `span` (metres across) against its distance decides everything.
 *
 *   near    GPU instances of the kit models: the finest level while nearer than `detail.fine`, the middle one to
 *           `detail.near` (metres per metre of span, within bounds: a forest giant keeps its leaves where a
 *           boulder is long a few faces). Only what the camera can face is filled in: a wedge about its
 *           direction, `wedge` degrees wider than its view, and everything within `always` m. Refilled when the
 *           camera has moved `refresh` m or turned out of the wedge. One InstancedMesh per model, level and
 *           material: the number of draw calls does not grow with the forest.
 *   mid     From where a thing stops being an instance to `mid` m: blocks of `block[0]` x `block[0]` cells, each
 *           ONE mesh of the kits' third level, coloured and lit when it is built (the sun never moves).
 *   far     From there to `far[0]` m: blocks of `block[1]` cells of the fourth level (a tree is a dozen faces).
 *   horizon To `far[1]` m no tree is drawn by itself: each block is ONE sheet over its trees, a grid of
 *           `sheet.cell` m raised to the crowns that cover each point and let down to the ground where none
 *           does, in the crowns' colours. A forest keeps its height, its tree line and its giants standing
 *           out of it, for a few thousand triangles a block whatever grows there.
 *           A thing is drawn only as far as its size is worth: `reach` m per metre of span. In the merged
 *           rings every vertex carries its thing's span, and the shader cuts each thing out where another
 *           ring draws it (a dithered edge, so nothing snaps).
 *   solid   Trunks and rocks stop bodies: obstacles are added to the ground rules for the cells around the
 *           viewer, once.
 *
 * Materials, by the kit part's material name: `stone` (the ground's own rock texture, from the side it is seen;
 * its upward faces take the colour of the ground it lies on: snow, sand, moss), `bark` (its own colour with a
 * ground texture's grain), `paint` (its own colour), `leaf` (its own colour, two-sided, moved by the wind).
 * All take the island's baked shadow: the ground's own (with the trees' shade) low down, the open sky's above.
 */
import * as THREE from 'three';
import { forEachNear, modelExtent, nextBlock, blockStale, blockKey, reachOf, nearLevel, viewWedge, spanCode, SPAN_STEP, mostWithin } from './propsData.js';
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
uniform sampler2D tOpen;
uniform vec4 uOpen;
uniform float uTile, uCap, uSunComp, uFill;
uniform vec2 uLeafHue, uCrown;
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
#elif defined(MN_LEAF)
  float mnHue = vLook.y / 15.0 - 0.5;                    // (each plant a little warmer or cooler than its kind)
  vec3 mnC = mnOwn * vec3(1.0 + uLeafHue.x * mnHue, 1.0, 1.0 - uLeafHue.y * mnHue);
#else
  vec3 mnC = mnOwn;
#endif
diffuseColor.rgb = mnC * vLook.z;
`;
const FRAG_LIGHT = /* glsl */`
{
  // low down: the ground's own shade (the trees' included); up in the crowns: the open sky's
  float mnShade = mix(texture2D(tSurface, (vWXZ - uSurf.xy) * uSurf.zw + uSurfHalf).a, texture2D(tOpen, (vWXZ - uOpen.xy) * uOpen.zw).r, smoothstep(uCrown.x, uCrown.y, vObj.y));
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
  mat.customProgramCacheKey = () => `matanui-prop-2-${kind}-${layerCount}`;
  return mat;
}

/**
 * A merged ring's material: colours as given (lit when the block was built). Every vertex carries its thing's
 * span in its colour's alpha; a thing is drawn from `cutIn` (its span x .x within [.y, .z], less the overlap with
 * the ring inside) to `cutOut` (its span x .x, at most .y), both edges dithered over `band` m.
 */
function ringMaterial(cutIn, cutOut, overlap, band) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const u = { uCutIn: { value: new THREE.Vector3(...cutIn) }, uCutOut: { value: new THREE.Vector2(...cutOut) }, uEdge: { value: new THREE.Vector2(overlap, band) } };
  mat.userData.uniforms = u;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vFarD;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFarD = length(transformed.xz - cameraPosition.xz);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uCutIn;\nuniform vec2 uCutOut, uEdge;\nvarying float vFarD;')
      .replace('#include <color_fragment>', `
        float mnSpan = vColor.a * ${(255 * SPAN_STEP).toFixed(2)};
        float mnN = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        if (vFarD < clamp(mnSpan * uCutIn.x, uCutIn.y, uCutIn.z) - uEdge.x + uEdge.y * mnN) discard;
        if (vFarD > min(uCutOut.y, mnSpan * uCutOut.x) - uEdge.y * 2.0 * mnN) discard;
        diffuseColor.rgb *= pow(vColor.rgb, vec3(2.2));`);
  };
  mat.customProgramCacheKey = () => 'matanui-prop-ring-2';
  return mat;
}

const srgbToLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const linearToSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/**
 * @param {object} o
 * @param {object} o.world decodeWorld()'s result (its coarse baked shade lights the merged rings and the crowns)
 * @param {object} o.store parseProps()'s result
 * @param {Map<string, object>} o.kits kit name -> parseKit()'s result
 * @param {import('./ground.js').Ground} o.ground heights; it is given the solid things as obstacles
 * @param {THREE.DataArrayTexture} o.layers the ground materials' textures
 * @param {number[][]} o.means their mean colours, linear (terrainMaterial.js layerMeans)
 * @param {THREE.Texture} o.surface the island's far-view colour and baked shadow (surface.png)
 * @param {number[]} o.sun unit vector toward the sun
 * @param {(x:number, z:number) => {sun:number[], sky:number[], ground:number[]}} o.air the light of a place: what the
 *   scene's sun and its sky and ground light give a white surface there (linear), so that what is lit once matches
 *   what is lit live
 * @param {(x:number, z:number) => number} o.canopyAt how much of the sky the trees close there (0..1)
 * @param {number} o.canopyShade how much of the sun the ground under closed canopy loses
 * @param {object} o.cfg CONFIG.matanui.props
 */
export function createProps(o) {
  const { world, store, ground, cfg } = o;
  const g = world.grid, materials = world.meta.materials;
  const layerOf = (name) => Math.max(0, materials.findIndex((m) => m.name === name));
  const group = new THREE.Group();
  group.name = 'props';

  // the open sky's shade (the island's baked shadow without the trees' own): what lights a crown from above
  const rg = world.regions.grid, shadeChannel = world.regions.order.length;
  const hasShade = world.regions.bytes.length > shadeChannel * rg.nx * rg.nz;
  const openBytes = hasShade ? world.regions.bytes.subarray(shadeChannel * rg.nx * rg.nz, (shadeChannel + 1) * rg.nx * rg.nz) : new Uint8Array([255]);
  const open = new THREE.DataTexture(new Uint8Array(openBytes), hasShade ? rg.nx : 1, hasShade ? rg.nz : 1, THREE.RedFormat);
  open.magFilter = open.minFilter = THREE.LinearFilter;
  open.needsUpdate = true;
  const bakedAt = (x, z) => (hasShade ? sampleChannel(world.regions.bytes, rg, shadeChannel, x, z) : 1);

  const U = {
    tLayers: { value: o.layers }, tSurface: { value: o.surface }, tOpen: { value: open },
    uSurf: { value: new THREE.Vector4(g.x0, g.z0, 1 / (g.nx * g.cell), 1 / (g.nz * g.cell)) },
    uSurfHalf: { value: new THREE.Vector2(0.5 / g.nx, 0.5 / g.nz) },
    uOpen: { value: new THREE.Vector4(rg.x0 - rg.cell / 2, rg.z0 - rg.cell / 2, 1 / (rg.nx * rg.cell), 1 / (rg.nz * rg.cell)) },
    uMean: { value: o.means.map((c) => new THREE.Vector3(c[0], c[1], c[2])) },
    uTile: { value: 1 / cfg.stoneTile }, uCap: { value: cfg.cap }, uSunComp: { value: 1 }, uFill: { value: cfg.fill },
    uLeafHue: { value: new THREE.Vector2(cfg.leafHue[0], cfg.leafHue[1]) }, uCrown: { value: new THREE.Vector2(cfg.crown[0], cfg.crown[1]) },
    uTime: { value: 0 }, uSway: { value: cfg.sway },
  };
  const mats = Object.fromEntries(KINDS.map((k) => [k, propMaterial(k, U, o.means.length)]));
  const stoneLayer = cfg.stoneOf.map(layerOf);
  const cellsFor = (m) => Math.ceil(m / store.cell);

  // ---- the models: two instanced levels (an instanced mesh per material), the two coarse ones kept as plain arrays ----
  const models = store.models.map((m, index) => {
    const kit = o.kits.get(m.kit), src = kit && kit.get(m.name);
    if (!src) return null;                                           // (a kit not made yet: its instances are not drawn)
    const ext = modelExtent(src), barkLayer = layerOf(cfg.bark[m.name] || cfg.bark[m.kit] || cfg.bark.default);
    // how many the near ring can ever hold of it: the most found anywhere within its own reach
    const widest = ext.span * m.scale[1];
    const caps = [mostWithin(store, index, cellsFor(reachOf(widest, cfg.detail.fine))), mostWithin(store, index, cellsFor(reachOf(widest, cfg.detail.near)))];
    const levels = [0, 1].map((lod) => (caps[lod] ? (src.lods[lod] || src.lods[0]) : []).map((part) => {
      const kind = KINDS.includes(part.material) ? part.material : 'paint';
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
      geo.setAttribute('aCol', new THREE.BufferAttribute(part.color, 4, true));
      geo.setIndex(new THREE.BufferAttribute(part.index, 1));
      const look = new THREE.InstancedBufferAttribute(new Float32Array(caps[lod] * 4), 4);
      look.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aLook', look);
      const mesh = new THREE.InstancedMesh(geo, mats[kind], caps[lod]);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;                                    // (its instances are chosen by the camera's wedge already)
      mesh.castShadow = lod === 0; mesh.receiveShadow = true;
      mesh.count = 0; mesh.visible = false;
      mesh.name = `${m.name}:${lod}:${kind}`;
      group.add(mesh);
      return { mesh, look, kind, barkLayer };
    }));
    const merged = m.class !== 'plant';                              // (a plant is only ever an instance)
    // a crown's colour from afar: what its far level shows to the sky (leaves, a conifer's snow), linear
    const crown = [0, 0, 0];
    let cn = 0;
    if (m.crown && merged) for (const part of src.lods[3] || src.lods[2] || []) {
      if (part.material !== 'leaf' && part.material !== 'paint') continue;
      for (let j = 0; j < part.position.length / 3; j++) {
        if (part.normal[j * 3 + 1] < 0.2) continue;
        for (let ch = 0; ch < 3; ch++) crown[ch] += srgbToLinear(part.color[j * 4 + ch] / 255);
        cn++;
      }
    }
    return { def: m, levels, coarse: merged ? [src.lods[2] || null, src.lods[3] || null] : [null, null], top: ext.top, reach: ext.reach, span: ext.span, barkLayer,
      crown: cn ? crown.map((c) => c / cn) : null, crownR: m.crown || 0 };
  });
  const nearMost = Math.max(0, ...models.map((m) => (m ? reachOf(m.span * m.def.scale[1], cfg.detail.near) : 0)));

  const stats = { near: 0, fine: 0, refills: 0, solids: 0, midBlocks: 0, midTriangles: 0, farBlocks: 0, farTriangles: 0, horizonBlocks: 0, horizonTriangles: 0, built: 0 };

  /** The look of instance i: [texture layer, ground material or hue, shade] for a part of `kind`. */
  const lookOf = (i, kind, barkLayer, out) => {
    const hue = store.hue(i);
    out[0] = kind === 'stone' ? stoneLayer[hue] : barkLayer;
    out[1] = hue;
    out[2] = cfg.shade[0] + (cfg.shade[1] - cfg.shade[0]) * store.shade(i) / 15;
    return out;
  };

  // ---- near: refill the instanced meshes from what stands in the camera's wedge ----
  const look3 = [0, 0, 0];
  const last = { x: Infinity, z: Infinity, dx: 0, dz: 0, half: 0, all: true };
  /** @param see the wedge's test (propsData.js viewWedge), or null for the whole circle */
  function refill(x, z, see) {
    for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) p.mesh.count = 0;
    let fine = 0, n = 0;
    forEachNear(store, x, z, nearMost, (i, dx, dz) => {
      const m = models[store.model(i)];
      if (!m) return;
      const s = store.size(i), lod = nearLevel(Math.sqrt(dx * dx + dz * dz), m.span * s, cfg.detail);
      if (lod < 0 || (see && !see(dx, dz, m.reach * s + cfg.refresh))) return;
      const px = x + dx, pz = z + dz, a = store.yaw(i), c = Math.cos(a) * s, sn = Math.sin(a) * s;
      const py = ground.terrain(px, pz);
      for (const p of m.levels[lod]) {
        const k = p.mesh.count;
        if (k >= p.mesh.instanceMatrix.count) continue;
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
      n++;
      if (lod === 0) fine++;
    });
    for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) {
      p.mesh.visible = p.mesh.count > 0;
      if (p.mesh.count) { p.mesh.instanceMatrix.needsUpdate = true; p.look.needsUpdate = true; }
    }
    stats.near = n; stats.fine = fine; stats.refills++;
    last.x = x; last.z = z; last.all = !see;
  }

  // ---- mid and far: one merged mesh per block of cells ----
  const [ambientK, sunK] = cfg.farLight;
  const perMetre = cfg.reach;
  const light3 = [0, 0, 0];
  const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  /**
   * The light on a surface facing (nx, ny, nz), `up` m above the foot of a thing standing at (x, z), as the scene's
   * lights give it (the same sums as the instances' shader): the sun through the island's baked shade (under trees
   * the canopy's too, low down), what bounces into shade, the sky's and the ground's light by how far it faces up.
   */
  const lightOn = (A, open, under, up, nx, ny, nz, out) => {
    const shade = under < open ? under + (open - under) * smooth(cfg.crown[0], cfg.crown[1], up) : open;
    const sun = sunK * Math.max(0, nx * o.sun[0] + ny * o.sun[1] + nz * o.sun[2]) * (shade + (1 - shade) * cfg.fill), h = 0.5 + 0.5 * ny;
    for (let ch = 0; ch < 3; ch++) out[ch] = A.sun[ch] * sun + ambientK * (A.ground[ch] + (A.sky[ch] - A.ground[ch]) * h);
    return out;
  };
  /**
   * A ring of merged blocks.
   * @param {number} level which of a model's coarse levels it is made of (0: the kits' third, 1: their fourth)
   * @param {number} B cells along a block's side
   * @param {number} reach how far from the camera blocks are built, m
   * @param {(span:number, m:object, p:number) => boolean} wanted whether instance p (model m, that span) is drawn in this ring
   * @param {number} [inner] where the ring begins, m (no block is built nearer)
   */
  function makeRing(name, level, B, reach, wanted, material, inner = 0, builder = null) {
    const blocks = new Map();
    const build = builder ? (bx, bz) => builder(bx, bz, B, material, name) : function (bx, bz) {
      let verts = 0, tris = 0;
      const each = (fn) => {
        for (let k = bz * B; k < Math.min(store.rows, (bz + 1) * B); k++) for (let i = bx * B; i < Math.min(store.cols, (bx + 1) * B); i++) {
          const cell = k * store.cols + i;
          for (let p = store.offsets[cell], e = store.offsets[cell + 1]; p < e; p++) {
            const m = models[store.model(p)], parts = m && (m.coarse[level] || m.coarse[0]);
            if (parts && wanted(m.span * store.size(p), m, p)) fn(p, m, parts);
          }
        }
      };
      each((p, m, parts) => { for (const part of parts) { verts += part.position.length / 3; tris += part.index.length / 3; } });
      if (!verts) return null;
      const pos = new Float32Array(verts * 3), col = new Uint8Array(verts * 4), idx = verts > 65535 ? new Uint32Array(tris * 3) : new Uint16Array(tris * 3);
      const bw = B * store.cell, A = o.air(store.x0 + (bx + 0.5) * bw, store.z0 + (bz + 0.5) * bw);
      let v = 0, t = 0;
      each((p, m, parts) => {
        const x = store.x(p), z = store.z(p), y = ground.terrain(x, z), s = store.size(p), a = store.yaw(p), c = Math.cos(a), sn = Math.sin(a);
        const open = bakedAt(x, z), under = open * (1 - o.canopyShade * o.canopyAt(x, z)), code = spanCode(m.span * s), hue = store.hue(p) / 15 - 0.5;
        for (const part of parts) {
          const kind = KINDS.includes(part.material) ? part.material : 'paint';
          lookOf(p, kind, m.barkLayer, look3);
          const tint = kind === 'leaf' ? [1 + cfg.leafHue[0] * hue, 1, 1 - cfg.leafHue[1] * hue] : null;
          const P = part.position, N = part.normal, C = part.color, base = v;
          for (let j = 0; j < P.length; j += 3) {
            const lx = P[j] * s, ly = P[j + 1] * s, lz = P[j + 2] * s;
            pos[v * 3] = x + lx * c + lz * sn; pos[v * 3 + 1] = y + ly; pos[v * 3 + 2] = z - lx * sn + lz * c;
            const nx = N[j] * c + N[j + 2] * sn, ny = N[j + 1], nz = -N[j] * sn + N[j + 2] * c;
            lightOn(A, open, under, ly, nx, ny, nz, light3);
            const q = (j / 3) * 4, capK = kind === 'stone' ? (C[q + 3] / 255) * cfg.cap : 0;
            for (let ch = 0; ch < 3; ch++) {
              let own = srgbToLinear(C[q + ch] / 255);
              if (kind === 'stone') own = (o.means[look3[0]][ch] * own) * (1 - capK) + o.means[look3[1]][ch] * capK;
              else if (tint) own *= tint[ch];
              col[v * 4 + ch] = Math.min(255, Math.round(linearToSrgb(Math.min(1, own * light3[ch] * look3[2])) * 255));
            }
            col[v * 4 + 3] = code;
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
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = `${name}:${bx}:${bz}`;
      mesh.matrixAutoUpdate = false;
      return { mesh, tris };
    };
    return {
      blocks,
      /** Build the nearest block the ring lacks about (x, z), drop the ones left behind; false when there was nothing to build. */
      step(x, z) {
        const want = nextBlock(store, B, x, z, reach, (i, k) => blocks.has(blockKey(i, k)), inner);
        if (want) {                                                  // (one block a call: building is spread over frames)
          const b = build(want[0], want[1]);
          blocks.set(blockKey(want[0], want[1]), b);
          if (b) { group.add(b.mesh); stats[`${name}Triangles`] += b.tris; stats.built++; }
        }
        for (const [key, b] of blocks) {
          if (!blockStale(store, B, key % 4096, Math.floor(key / 4096), x, z, reach * cfg.keep, inner, reach * (cfg.keep - 1))) continue;
          if (b) { group.remove(b.mesh); b.mesh.geometry.dispose(); stats[`${name}Triangles`] -= b.tris; }
          blocks.delete(key);
        }
        stats[`${name}Blocks`] = blocks.size;
        return !!want;
      },
      dispose() { for (const b of blocks.values()) if (b) b.mesh.geometry.dispose(); material.dispose(); },
    };
  }
  /**
   * The horizon's block: one sheet over the block's trees. A grid of `sheet.cell` m; a point under a crown is
   * raised to it (the highest that covers it, domed: full height at its middle, `sheet.edge` of it at its rim),
   * a point under none stays on the ground, and only the squares that touch a crown are drawn. Trees of the
   * cells around the block count too, so that neighbouring sheets meet.
   */
  function buildSheet(bx, bz, B, material, name) {
    const SC = cfg.sheet.cell, n = Math.round(B * store.cell / SC), w = n + 3;             // (one point more all round: for the slopes at the edge)
    const x0 = store.x0 + bx * B * store.cell, z0 = store.z0 + bz * B * store.cell;
    const top = new Float32Array(w * w).fill(-Infinity), tone = new Float32Array(w * w * 3);
    let any = false;
    for (let k = Math.max(0, bz * B - 1); k < Math.min(store.rows, (bz + 1) * B + 1); k++) for (let i = Math.max(0, bx * B - 1); i < Math.min(store.cols, (bx + 1) * B + 1); i++) {
      const cell = k * store.cols + i;
      for (let p = store.offsets[cell], e = store.offsets[cell + 1]; p < e; p++) {
        const m = models[store.model(p)];
        if (!m || !m.crown) continue;
        const s = store.size(p), x = store.x(p), z = store.z(p), R = Math.max(m.crownR * s, SC * 0.72), T = m.top * s;
        const a0 = Math.max(-1, Math.ceil((x - R - x0) / SC)), a1 = Math.min(n + 1, Math.floor((x + R - x0) / SC));
        const b0 = Math.max(-1, Math.ceil((z - R - z0) / SC)), b1 = Math.min(n + 1, Math.floor((z + R - z0) / SC));
        if (a0 > a1 || b0 > b1) continue;
        const y = ground.terrain(x, z), hue = store.hue(p) / 15 - 0.5, shade = cfg.shade[0] + (cfg.shade[1] - cfg.shade[0]) * store.shade(p) / 15;
        for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
          const dx = x0 + a * SC - x, dz = z0 + b * SC - z, d2 = (dx * dx + dz * dz) / (R * R);
          if (d2 > 1) continue;
          const hgt = y + T * (cfg.sheet.edge + (1 - cfg.sheet.edge) * (1 - d2)), v = (b + 1) * w + a + 1;
          if (hgt <= top[v]) continue;
          top[v] = hgt;
          tone[v * 3] = m.crown[0] * shade * (1 + cfg.leafHue[0] * hue); tone[v * 3 + 1] = m.crown[1] * shade; tone[v * 3 + 2] = m.crown[2] * shade * (1 - cfg.leafHue[1] * hue);
          any = true;
        }
      }
    }
    if (!any) return null;
    // every point's place and height: under a crown the crown, elsewhere the ground; a little off the grid, the same in every block
    const px = new Float32Array(w * w), py = new Float32Array(w * w), pz = new Float32Array(w * w);
    const gx = Math.round((x0 - store.x0) / SC), gz = Math.round((z0 - store.z0) / SC);
    for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++) {
      const v = (b + 1) * w + a + 1, h1 = Math.sin((gx + a) * 12.9898 + (gz + b) * 78.233) * 43758.5453, h2 = Math.sin((gx + a) * 39.3468 + (gz + b) * 11.135) * 24634.6345;
      px[v] = x0 + a * SC + ((h1 - Math.floor(h1)) - 0.5) * SC * cfg.sheet.jitter; pz[v] = z0 + b * SC + ((h2 - Math.floor(h2)) - 0.5) * SC * cfg.sheet.jitter;
      py[v] = top[v] > -Infinity ? top[v] : ground.terrain(px[v], pz[v]) - 0.5;
    }
    const used = new Int32Array(w * w).fill(-1);
    const pos = [], col = [], idx = [];
    const code = spanCode(1000);                                       // (a forest is drawn as far as the ring reaches)
    const A = o.air(x0 + n * SC / 2, z0 + n * SC / 2);
    const point = (a, b) => {
      const v = (b + 1) * w + a + 1;
      if (used[v] >= 0) return used[v];
      // its slope from the points around it; lit as the trees are
      const nx = py[v - 1] - py[v + 1], nz = py[v - w] - py[v + w], ny = 2 * SC, nl = Math.hypot(nx, ny, nz), open = bakedAt(px[v], pz[v]);
      lightOn(A, open, open, 0, nx / nl, ny / nl, nz / nl, light3);
      let r = tone[v * 3], g2 = tone[v * 3 + 1], b2 = tone[v * 3 + 2];
      if (top[v] === -Infinity) {                                      // on the ground at a forest's edge: its neighbours' colour, in their shade
        let cnt = 0; r = g2 = b2 = 0;
        for (const q of [v - 1, v + 1, v - w, v + w, v - w - 1, v - w + 1, v + w - 1, v + w + 1]) if (top[q] > -Infinity) { r += tone[q * 3]; g2 += tone[q * 3 + 1]; b2 += tone[q * 3 + 2]; cnt++; }
        const k = cfg.sheet.skirt / Math.max(1, cnt); r *= k; g2 *= k; b2 *= k;
      }
      used[v] = pos.length / 3;
      pos.push(px[v], py[v], pz[v]);
      col.push(Math.round(linearToSrgb(Math.min(1, r * light3[0])) * 255), Math.round(linearToSrgb(Math.min(1, g2 * light3[1])) * 255), Math.round(linearToSrgb(Math.min(1, b2 * light3[2])) * 255), code);
      return used[v];
    };
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const v = (b + 1) * w + a + 1;
      if (top[v] === -Infinity && top[v + 1] === -Infinity && top[v + w] === -Infinity && top[v + w + 1] === -Infinity) continue;
      const q0 = point(a, b), q1 = point(a + 1, b), q2 = point(a, b + 1), q3 = point(a + 1, b + 1);
      idx.push(q0, q2, q1, q1, q2, q3);
    }
    if (!idx.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col), 4, true));
    geo.setIndex(new THREE.BufferAttribute(pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = `${name}:${bx}:${bz}`;
    mesh.matrixAutoUpdate = false;
    return { mesh, tris: idx.length / 3 };
  }

  const [farTo, horizonTo] = cfg.far;
  const worthFar = (span) => span * perMetre > cfg.mid;               // (what is gone before a ring begins is never built into it)
  const mid = makeRing('mid', 0, cfg.block[0], cfg.mid, () => true, ringMaterial(cfg.detail.near, [perMetre, cfg.mid], cfg.overlap, cfg.band[0]));
  const far = makeRing('far', 1, cfg.block[1], farTo, worthFar, ringMaterial([0, cfg.mid, cfg.mid], [perMetre, farTo], cfg.overlap, cfg.band[1]), cfg.mid);
  const sheetMaterial = ringMaterial([0, farTo, farTo], [perMetre, horizonTo], cfg.overlap, cfg.band[1]);
  sheetMaterial.side = THREE.DoubleSide;                               // (seen from under its edge too)
  const horizon = makeRing('horizon', 1, cfg.block[2], horizonTo, null, sheetMaterial, farTo, buildSheet);
  const rings = [mid, far, horizon];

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

  // where the rings are centred: the camera once one has been seen, the viewer until then
  const eye = { x: 0, z: 0, seen: false };
  const dir = new THREE.Vector3();
  const margin = cfg.wedge * Math.PI / 180;

  return {
    group, stats, uniforms: U,
    /**
     * @param {number} dt
     * @param {{x:number, z:number}} at the viewer (what bodies collide with is made solid around him)
     * @param {number} sunComp what undoes the scene sun's dimming in baked shadow (atmosphere.sunCompensation)
     * @param {boolean} [all] build everything in reach now (a new place, behind the loading screen)
     */
    update(dt, at, sunComp, all = false) {
      U.uTime.value += dt;
      U.uSunComp.value = sunComp;
      solidify(at.x, at.z);
      if (all || !eye.seen) { eye.x = at.x; eye.z = at.z; }
      if (all) {
        refill(eye.x, eye.z, null);
        for (const ring of rings) while (ring.step(eye.x, eye.z));
      } else if (!mid.step(eye.x, eye.z) && !far.step(eye.x, eye.z)) horizon.step(eye.x, eye.z);   // (the nearer ring first: one block a frame between them)
    },
    /**
     * The camera this frame is drawn from (call before rendering): the rings follow it, and the near ring holds
     * what it can face.
     * @param {THREE.Camera} camera
     */
    view(camera) {
      camera.getWorldDirection(dir);
      eye.x = camera.position.x; eye.z = camera.position.z; eye.seen = true;
      const moved = Math.hypot(eye.x - last.x, eye.z - last.z) > cfg.refresh;
      // how far to either side of its direction the view reaches on the ground plane: its half width, more for
      // a camera looking down or up (its corner rays lean outward); looking steeply enough, the whole circle
      const flat = Math.hypot(dir.x, dir.z), tv = Math.tan(camera.fov * Math.PI / 360);
      const ahead = flat - Math.abs(dir.y) * tv;
      const side = ahead > 0.05 ? Math.atan(tv * camera.aspect / ahead) : Math.PI;
      if (side + margin >= Math.PI) {
        if (!last.all || moved) refill(eye.x, eye.z, null);
        return;
      }
      const dx = dir.x / flat, dz = dir.z / flat;
      const turn = last.all ? 0 : Math.acos(Math.max(-1, Math.min(1, dx * last.dx + dz * last.dz)));
      if (!moved && (last.all || turn + side <= last.half)) return;     // (still inside what was filled in)
      last.dx = dx; last.dz = dz; last.half = side + margin;
      refill(eye.x, eye.z, viewWedge(dx, dz, last.half, cfg.always + cfg.refresh));
    },
    dispose() {
      for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) { p.mesh.geometry.dispose(); p.mesh.dispose(); }
      for (const ring of rings) ring.dispose();
      for (const k of KINDS) mats[k].dispose();
      open.dispose();
    },
  };
}
