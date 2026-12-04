/**
 * What stands on the island, drawn (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, section 6): rocks, trees, large
 * plants. The instances are data (propsData.js); this module shows the ones around the camera, each in the way
 * its apparent size is worth: a thing's `span` (metres across) against its distance decides everything.
 *
 * A thing is drawn in up to five ways, one after another outward, and handed from one to the next by a dithered
 * crossfade at the same edge on both sides (propsData.js fadeEdges: the one schedule both the instances and the
 * merged rings follow, so that nothing is ever drawn by neither or by both):
 *
 *   near    GPU instances of the kit models: the finest level, then the middle one, out to `detail.near` (metres
 *           per metre of span, within bounds: a forest giant keeps its leaves where a boulder is long a few faces).
 *           Each instance fades itself in and out every frame by its own distance from the camera, so the levels
 *           cross over smoothly whatever the speed. Only what the camera can face is filled in: a wedge about its
 *           direction, `wedge` degrees wider than its view, and everything within `always` m; refilled when the
 *           camera has moved `refresh` m or turned out of the wedge (every candidate is chosen with that much to
 *           spare). One InstancedMesh per model, level and material: the number of draw calls does not grow with
 *           the forest. Both levels cast shadows: every instance that can throw one into the sun's shadow map
 *           about the viewer, whichever way the camera faces (those come first in each mesh; the shadow pass draws
 *           only them), so no shadow appears as the camera turns.
 *   mid     Beyond the instances to `mid` m: blocks of `block[0]` x `block[0]` cells, each ONE mesh of the kits'
 *           third level, coloured and lit when it is built (the sun never moves). Plants too, to `fade.plantReach`
 *           m per metre of span.
 *   far     From there to `far[0]` m: blocks of `block[1]` cells of the fourth level (a tree is a dozen faces).
 *   horizon To `far[1]` m no tree is drawn by itself: each block is ONE sheet over its trees, a grid of
 *           `sheet.cell` m raised to the crowns that cover each point and let down to the ground where none
 *           does, in the crowns' colours. A forest keeps its height, its tree line and its giants standing
 *           out of it, for a few thousand triangles a block whatever grows there. Large rocks (spires, columns,
 *           slabs) stand on in the same block, at their far level, as far as they are worth.
 *           A thing is drawn only as far as its size is worth: `reach` m per metre of span (it fades out there).
 *           Every merged vertex carries its thing's foot and its two edges, so a thing fades as one.
 *   building  The rings build the blocks they lack nearest first, toward where the viewer is heading (his velocity
 *           `fade.lead` s on), for up to `fade.buildMs` ms a frame; a block is kept until `keep` x its ring's reach.
 *   solid   Trunks and rocks stop bodies: obstacles are added to the ground rules for the cells around the
 *           viewer, once.
 *
 * Leaves and painted parts that are open (a palm's fronds, a harakeke's blades, a bamboo's culms) are merged with
 * their back faces too: the merged rings draw one side only, and a frond seen from behind must not be missing.
 *
 * Materials, by the kit part's material name: `stone` (the ground's own rock texture, from the side it is seen;
 * its upward faces take the colour of the ground it lies on: snow, sand, moss), `bark` (its own colour with a
 * ground texture's grain), `paint` (its own colour), `leaf` (its own colour, two-sided, moved by the wind).
 * All take the island's baked shadow: the ground's own (with the trees' shade) low down, the open sky's above.
 */
import * as THREE from 'three';
import { forEachNear, modelExtent, nextBlock, blockStale, blockKey, viewWedge, mostWithin, kindOf, KIND, fadeEdges, fadeBand, hasRep, leadPoint, cellAt } from './propsData.js';
import { sampleChannel } from './heightfield.js';

const KINDS = ['stone', 'bark', 'paint', 'leaf'];

// the crossfade (propsData.js fadeT, fadeShare): how far across the edge e a thing d m away is, and the dither that
// shows a representation where its pixel's value n lies in [t(out edge), t(in edge)). The value is interleaved
// gradient noise: well spread, and exact in a phone's float precision.
const FADE_T = /* glsl */`
uniform vec3 uBand;
uniform vec3 uEye;           // the camera the frame is drawn from (the shadow pass's own camera is the sun's)
float mnFadeT(float d, float e) {
  float w = clamp(e * uBand.x, uBand.y, uBand.z);
  return clamp((d - e + 0.5 * w) / w, 0.0, 1.0);
}`;
const FADE_DISCARD = /* glsl */`
{
  float mnN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (mnN >= vFade.x || mnN < vFade.y) discard;
}`;

const VERT_PARS = /* glsl */`
attribute vec4 aCol;
attribute vec4 aLook;        // per instance: the texture layer (stone, bark), the ground material under it, its shade
attribute vec2 aFade;        // per instance: its level's inner and outer edge, m (inner < 0: none)
uniform float uTime;
varying vec2 vFade;
${FADE_T}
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
{
  float mnD = length(instanceMatrix[3].xz - uEye.xz);   // (by its foot: the whole instance fades as one)
  vFade = vec2(aFade.x < 0.0 ? 1.0 : mnFadeT(mnD, aFade.x), mnFadeT(mnD, aFade.y));
}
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
varying vec2 vFade;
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
      .replace('#include <clipping_planes_fragment>', `${FADE_DISCARD}\n#include <clipping_planes_fragment>`)
      .replace('#include <map_fragment>', FRAG_COLOR)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `matanui-prop-3-${kind}-${layerCount}`;
  return mat;
}

/**
 * What an instance of one kind of part throws into the sun's shadow map: the same wind and the same crossfade as
 * it is drawn with (by the distance from the frame's camera, not the sun's), so that a thing's shadow is cast by
 * the level that is drawn and never by one that has faded out.
 */
function propDepthMaterial(kind, U) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: U.uTime, uSway: U.uSway, uBand: U.uBand, uEye: U.uEye });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n#define MN_${kind.toUpperCase()}\nattribute vec4 aCol;\nattribute vec2 aFade;\nuniform float uTime, uSway;\nvarying vec2 vFade;\n${FADE_T}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef MN_LEAF
        {
          float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
          transformed.xz += vec2(sin(uTime * 1.3 + ph + position.y * 0.3), cos(uTime * 1.1 + ph * 1.3 + position.y * 0.27)) * (uSway * aCol.a);
        }
        #endif
        {
          float mnD = length(instanceMatrix[3].xz - uEye.xz);
          vFade = vec2(aFade.x < 0.0 ? 1.0 : mnFadeT(mnD, aFade.x), mnFadeT(mnD, aFade.y));
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFade;')
      .replace('#include <clipping_planes_fragment>', `${FADE_DISCARD}\n#include <clipping_planes_fragment>`);
  };
  mat.customProgramCacheKey = () => `matanui-prop-depth-3-${kind}`;
  return mat;
}

/**
 * A merged ring's material: colours as given (lit when the block was built). Every vertex carries its thing's foot
 * (`aThing.xy`: its offset from the vertex, quarter metres about 128) and the ring's two edges for it (`aThing.zw`, in
 * `unit` m): the whole thing fades in and out together, by the same rule as the instances.
 */
function ringMaterial(U, unit, side = THREE.FrontSide) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side });
  const u = { uUnit: { value: unit } };
  mat.userData.uniforms = u;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u, { uBand: U.uBand, uEye: U.uEye });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aThing;\nuniform float uUnit;\nvarying vec2 vFade;\n${FADE_T}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          float mnD = length(transformed.xz + (aThing.xy - 128.0) * 0.25 - uEye.xz);
          vFade = vec2(mnFadeT(mnD, aThing.z * uUnit), mnFadeT(mnD, aThing.w * uUnit));
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFade;')
      .replace('#include <color_fragment>', `${FADE_DISCARD}
        diffuseColor.rgb *= pow(vColor.rgb, vec3(2.2));`);
  };
  mat.customProgramCacheKey = () => `matanui-prop-ring-3-${side}`;
  return mat;
}

/** How many edges of a part are used by one triangle only (welded by position): a part with any is open, not a closed mass. */
function openEdges(part) {
  const P = part.position, I = part.index, key = (i) => `${P[i * 3].toFixed(3)},${P[i * 3 + 1].toFixed(3)},${P[i * 3 + 2].toFixed(3)}`;
  const E = new Map();
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = key(I[t + e]), b = key(I[t + (e + 1) % 3]), k = a < b ? `${a}|${b}` : `${b}|${a}`;
    E.set(k, (E.get(k) || 0) + 1);
  }
  let n = 0;
  for (const c of E.values()) if (c === 1) n++;
  return n;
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
  const F = cfg.fade;
  // the one schedule the instances and the rings share (propsData.js fadeEdges)
  const rule = { fine: cfg.detail.fine, near: cfg.detail.near, mid: cfg.mid, far: cfg.far, reach: cfg.reach, plantReach: F.plantReach, unit: F.unit };
  const band = F.band;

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
    uBand: { value: new THREE.Vector3(band[0], band[1], band[2]) }, uEye: { value: new THREE.Vector3() },
  };
  const mats = Object.fromEntries(KINDS.map((k) => [k, propMaterial(k, U, o.means.length)]));
  const depthMats = Object.fromEntries(KINDS.map((k) => [k, propDepthMaterial(k, U)]));
  const stoneLayer = cfg.stoneOf.map(layerOf);
  const cellsFor = (m) => Math.ceil(m / store.cell);
  const E = new Float32Array(5);                                    // (scratch: one thing's edges)
  const edgesOf = (m, s, out = E) => fadeEdges(m.span * s, m.kind, rule, out);
  // how far out an instance of a level can be wanted: its outer edge, the half band past it, the refresh to spare
  const spare = (e) => e + fadeBand(e, band) / 2 + cfg.refresh;

  // shadows of both instance levels: those that can throw one into the sun's shadow map come first in each mesh,
  // whichever way the camera faces, and the shadow pass draws only those
  function shadowCount() { this.userData.full = this.count; this.count = Math.min(this.count, this.userData.shadow); }
  function shadowDone() { this.count = this.userData.full; }
  // the shadow camera's frame (atmosphere.js: it looks down the sun's direction at the viewer, `shadowHalf` m to
  // either side): x across the sun, y up its view
  const sz = new THREE.Vector3(o.sun[0], o.sun[1], o.sun[2]).normalize();
  const sx = new THREE.Vector3(sz.z, 0, -sz.x).normalize(), sy = new THREE.Vector3().crossVectors(sz, sx);
  const shadowHalf = o.shadowHalf || 0;
  /** Whether a thing (foot at x, y, z; `top` m tall, `r` m about its stem) can throw a shadow into the map about the viewer. */
  const castsInto = (x, y, z, top, r) => {
    const dx = x - viewer.x, dy = y - viewer.y, dz = z - viewer.z, h = shadowHalf + r + cfg.refresh;
    if (Math.abs(dx * sx.x + dz * sx.z) > h) return false;
    const y0 = dx * sy.x + dy * sy.y + dz * sy.z, y1 = y0 + top * sy.y;
    return Math.max(y0, y1) >= -h && Math.min(y0, y1) <= h;
  };

  // ---- the models: two instanced levels (an instanced mesh per material), the two coarse ones kept as plain arrays ----
  const models = store.models.map((m, index) => {
    const kit = o.kits.get(m.kit), src = kit && kit.get(m.name);
    if (!src) return null;                                           // (a kit not made yet: its instances are not drawn)
    const ext = modelExtent(src), barkLayer = layerOf(cfg.bark[m.name] || cfg.bark[m.kit] || cfg.bark.default);
    const kind = kindOf(m), span = ext.span;
    // how many each level can ever hold of it: the most found anywhere within its widest instance's reach
    const widest = fadeEdges(span * m.scale[1], kind, rule, new Float32Array(5));
    const caps = [widest[0] > 0 ? mostWithin(store, index, cellsFor(spare(widest[0]))) : 0, widest[1] > widest[0] ? mostWithin(store, index, cellsFor(spare(widest[1]))) : 0];
    const levels = [0, 1].map((lod) => (caps[lod] ? (src.lods[lod] || src.lods[0]) : []).map((part) => {
      const kindOfPart = KINDS.includes(part.material) ? part.material : 'paint';
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
      geo.setAttribute('aCol', new THREE.BufferAttribute(part.color, 4, true));
      geo.setIndex(new THREE.BufferAttribute(part.index, 1));
      const look = new THREE.InstancedBufferAttribute(new Float32Array(caps[lod] * 4), 4);
      look.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aLook', look);
      const fade = new THREE.InstancedBufferAttribute(new Float32Array(caps[lod] * 2), 2);
      fade.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aFade', fade);
      const mesh = new THREE.InstancedMesh(geo, mats[kindOfPart], caps[lod]);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;                                    // (its instances are chosen by the camera's wedge already)
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.customDepthMaterial = depthMats[kindOfPart];
      mesh.userData.shadow = 0;
      mesh.onBeforeShadow = shadowCount; mesh.onAfterShadow = shadowDone;
      mesh.count = 0; mesh.visible = false;
      mesh.name = `${m.name}:${lod}:${kindOfPart}`;
      group.add(mesh);
      return { mesh, look, fade, kind: kindOfPart, barkLayer };
    }));
    // a crown's colour from afar: what its far level shows to the sky (leaves, a conifer's snow), linear
    const crown = [0, 0, 0];
    let cn = 0;
    if (m.crown) for (const part of src.lods[3] || src.lods[2] || []) {
      if (part.material !== 'leaf' && part.material !== 'paint') continue;
      for (let j = 0; j < part.position.length / 3; j++) {
        if (part.normal[j * 3 + 1] < 0.2) continue;
        for (let ch = 0; ch < 3; ch++) crown[ch] += srgbToLinear(part.color[j * 4 + ch] / 255);
        cn++;
      }
    }
    // the coarse levels, merged into the rings: an open leaf or painted part is merged with its back faces too
    const coarse = [src.lods[2] || null, src.lods[3] || null].map((parts) => parts && parts.map((part) => ({
      part, kind: KINDS.includes(part.material) ? part.material : 'paint',
      twoSided: (part.material === 'leaf' || part.material === 'paint') && openEdges(part) > 0,
    })));
    return { def: m, kind, levels, coarse, top: ext.top, reach: ext.reach, span, barkLayer, crown: cn ? crown.map((c) => c / cn) : null, crownR: m.crown || 0 };
  });
  // the near ring's radius: the furthest any instance can be wanted
  const nearMost = Math.max(0, ...models.map((m) => {
    if (!m) return 0;
    const e = fadeEdges(m.span * m.def.scale[1], m.kind, rule, new Float32Array(5));
    return e[1] > 0 ? spare(e[1]) : 0;
  }));

  const stats = { near: 0, fine: 0, shadows: 0, refills: 0, solids: 0, midBlocks: 0, midTriangles: 0, farBlocks: 0, farTriangles: 0, horizonBlocks: 0, horizonTriangles: 0, built: 0, buildMs: 0, lead: 0 };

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
  // which level's mesh holds each instance since the last refill (for checks: `presence`)
  const held = [new Uint32Array(store.count), new Uint32Array(store.count)], seen = new Uint32Array(store.count);
  let refillNo = 0;
  // how far from the viewer a thing may stand and still shade the map's far edge (the sun at its height, the
  // tallest crown, the margin)
  const tallest = Math.max(0, ...models.map((m) => (m ? m.top * m.def.scale[1] : 0)));
  const shadowReach = (shadowHalf + 16 + cfg.refresh) / Math.max(0.25, sz.y) + tallest;
  /** Put instance i into the meshes of one level, with that level's two edges. */
  function put(lv, lod, i, x, z, s, ein, eout) {
    const a = store.yaw(i), c = Math.cos(a) * s, sn = Math.sin(a) * s, py = ground.terrain(x, z);
    for (const p of lv) {
      const k = p.mesh.count;
      if (k >= p.mesh.instanceMatrix.count) continue;
      const e = p.mesh.instanceMatrix.array, q = k * 16;
      e[q] = c; e[q + 1] = 0; e[q + 2] = -sn; e[q + 3] = 0;
      e[q + 4] = 0; e[q + 5] = s; e[q + 6] = 0; e[q + 7] = 0;
      e[q + 8] = sn; e[q + 9] = 0; e[q + 10] = c; e[q + 11] = 0;
      e[q + 12] = x; e[q + 13] = py; e[q + 14] = z; e[q + 15] = 1;
      lookOf(i, p.kind, p.barkLayer, look3);
      const L = p.look.array, A = p.fade.array;
      L[k * 4] = look3[0]; L[k * 4 + 1] = look3[1]; L[k * 4 + 2] = look3[2]; L[k * 4 + 3] = 0;
      A[k * 2] = ein; A[k * 2 + 1] = eout;
      p.mesh.count = k + 1;
    }
    held[lod][i] = refillNo;
  }
  /**
   * Refill the instanced meshes about (x, z): every instance that may be wanted at either level before the next
   * refill (within `refresh` m of here); the shader decides each frame how much of it shows.
   * @param see the wedge's test (propsData.js viewWedge), or null for the whole circle
   */
  function refill(x, z, see) {
    for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) p.mesh.count = 0;
    refillNo++;
    let fine = 0, n = 0;
    /** Instance i, (dx, dz) from the eye, into the levels it may be wanted at; `shadow`: whatever the wedge says. */
    const take = (i, dx, dz, shadow) => {
      if (seen[i] === refillNo) return;
      seen[i] = refillNo;
      const m = models[store.model(i)];
      if (!m) return;
      const s = store.size(i), d = Math.sqrt(dx * dx + dz * dz), e = edgesOf(m, s);
      if (e[1] <= 0 || d >= spare(e[1]) || (!shadow && see && !see(dx, dz, m.reach * s + cfg.refresh))) return;
      let any = false;
      if (e[0] > 0 && d < spare(e[0])) { put(m.levels[0], 0, i, x + dx, z + dz, s, -1, e[0]); fine++; any = true; }
      if (e[1] > e[0] && d > e[0] - fadeBand(e[0], band) / 2 - cfg.refresh) { put(m.levels[1], 1, i, x + dx, z + dz, s, e[0], e[1]); any = true; }
      if (any) n++;
    };
    // first those that can throw a shadow into the map about the viewer, in every direction: each mesh draws only
    // its first ones into the shadow map
    if (shadowHalf > 0) {
      forEachNear(store, viewer.x, viewer.z, shadowReach, (i, dx, dz) => {
        const m = models[store.model(i)];
        if (!m) return;
        const px = viewer.x + dx, pz = viewer.z + dz, s = store.size(i);
        if (castsInto(px, ground.terrain(px, pz), pz, m.top * s, m.reach * s)) take(i, px - x, pz - z, true);
      });
    }
    let shadows = 0;
    for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) { p.mesh.userData.shadow = p.mesh.count; shadows += p.mesh.count; }
    forEachNear(store, x, z, nearMost, (i, dx, dz) => take(i, dx, dz, false));
    for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) {
      p.mesh.visible = p.mesh.count > 0;
      if (p.mesh.count) { p.mesh.instanceMatrix.needsUpdate = true; p.look.needsUpdate = true; p.fade.needsUpdate = true; }
    }
    stats.near = n; stats.fine = fine; stats.shadows = shadows; stats.refills++;
    last.x = x; last.z = z; last.all = !see;
  }

  // ---- mid, far and horizon: one merged mesh per block of cells ----
  const [ambientK, sunK] = cfg.farLight;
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
  /** A growing set of vertex arrays for one block's mesh. */
  const makeBuffers = () => ({ pos: [], col: [], thing: [], idx: [] });
  /**
   * Merge instance p (model m, size s), at representation `rep` from its kit level `level`, into the buffers: placed,
   * lit as it stands, each vertex carrying its foot and its two edges in `unit` m.
   */
  function mergeThing(B, p, m, s, level, rep, unit) {
    const parts = m.coarse[level] || m.coarse[0];
    if (!parts) return 0;
    const e = edgesOf(m, s);
    const ein = Math.round(e[rep - 1] / unit), eout = Math.round(e[rep] / unit);
    const x = store.x(p), z = store.z(p), y = ground.terrain(x, z), a = store.yaw(p), c = Math.cos(a), sn = Math.sin(a);
    const A = o.air(x, z), open = bakedAt(x, z), under = open * (1 - o.canopyShade * o.canopyAt(x, z)), hue = store.hue(p) / 15 - 0.5;
    let tris = 0;
    for (const { part, kind, twoSided } of parts) {
      lookOf(p, kind, m.barkLayer, look3);
      const tint = kind === 'leaf' ? [1 + cfg.leafHue[0] * hue, 1, 1 - cfg.leafHue[1] * hue] : null;
      const P = part.position, N = part.normal, C = part.color;
      for (let side = 0; side < (twoSided ? 2 : 1); side++) {
        const base = B.pos.length / 3, flip = side ? -1 : 1;
        for (let j = 0; j < P.length; j += 3) {
          const lx = P[j] * s, ly = P[j + 1] * s, lz = P[j + 2] * s;
          const vx = x + lx * c + lz * sn, vz = z - lx * sn + lz * c;
          B.pos.push(vx, y + ly, vz);
          const nx = (N[j] * c + N[j + 2] * sn) * flip, ny = N[j + 1] * flip, nz = (-N[j] * sn + N[j + 2] * c) * flip;
          lightOn(A, open, under, ly, nx, ny, nz, light3);
          const q = (j / 3) * 4, capK = kind === 'stone' ? (C[q + 3] / 255) * cfg.cap : 0;
          for (let ch = 0; ch < 3; ch++) {
            let own = srgbToLinear(C[q + ch] / 255);
            if (kind === 'stone') own = (o.means[look3[0]][ch] * own) * (1 - capK) + o.means[look3[1]][ch] * capK;
            else if (tint) own *= tint[ch];
            B.col.push(Math.min(255, Math.round(linearToSrgb(Math.min(1, own * light3[ch] * look3[2])) * 255)));
          }
          B.col.push(255);
          // its foot from this vertex in quarter metres (a forest giant's crown reaches 28 m: within the byte's 32)
          B.thing.push(Math.max(0, Math.min(255, Math.round((x - vx) * 4) + 128)), Math.max(0, Math.min(255, Math.round((z - vz) * 4) + 128)), ein, eout);
        }
        const I = part.index;
        if (side) for (let j = 0; j < I.length; j += 3) B.idx.push(base + I[j], base + I[j + 2], base + I[j + 1]);
        else for (let j = 0; j < I.length; j++) B.idx.push(base + I[j]);
        tris += I.length / 3;
      }
    }
    return tris;
  }
  /** One block's mesh from its buffers (null when it holds nothing). */
  function blockMesh(B, material, name) {
    if (!B.idx.length) return null;
    const n = B.pos.length / 3;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(B.pos), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(B.col), 4, true));
    geo.setAttribute('aThing', new THREE.BufferAttribute(new Uint8Array(B.thing), 4));
    geo.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(B.idx) : new Uint16Array(B.idx), 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    return { mesh, tris: B.idx.length / 3 };
  }
  /** Every instance in block (bx, bz) of `B` cells a side (and in a cell's border round it, when `border`). */
  function eachIn(bx, bz, B, fn, border = 0) {
    for (let k = Math.max(0, bz * B - border); k < Math.min(store.rows, (bz + 1) * B + border); k++) for (let i = Math.max(0, bx * B - border); i < Math.min(store.cols, (bx + 1) * B + border); i++) {
      const cell = k * store.cols + i;
      for (let p = store.offsets[cell], e = store.offsets[cell + 1]; p < e; p++) {
        const m = models[store.model(p)];
        if (m) fn(p, m, i >= bx * B && i < (bx + 1) * B && k >= bz * B && k < (bz + 1) * B);
      }
    }
  }
  /**
   * A ring of merged blocks.
   * @param {number} rep the representation it draws (2: mid, 3: far, 4: the horizon's rocks)
   * @param {number} level which of a model's coarse levels it is made of (0: the kits' third, 1: their fourth)
   * @param {number} B cells along a block's side
   * @param {number} reach how far from the camera blocks are built, m
   * @param {number} [inner] where the ring begins, m (no block is built nearer)
   */
  function makeRing(name, rep, level, B, reach, material, unit, inner = 0, sheet = false) {
    const blocks = new Map();
    const build = (bx, bz) => {
      const buf = makeBuffers();
      let tris = 0;
      if (sheet) buildSheet(bx, bz, B, buf, unit);
      eachIn(bx, bz, B, (p, m, inside) => {
        if (!inside) return;
        if (hasRep(edgesOf(m, store.size(p)), rep)) tris += mergeThing(buf, p, m, store.size(p), level, rep, unit);
      });
      return blockMesh(buf, material, `${name}:${bx}:${bz}`);
    };
    return {
      blocks, B,
      /**
       * Build the nearest block the ring lacks about (x, z) - or about where the viewer is heading, `lead` - and
       * drop the ones left behind; false when there was nothing to build.
       */
      step(x, z, lead) {
        const want = nextBlock(store, B, x, z, reach, (i, k) => blocks.has(blockKey(i, k)), inner, lead);
        if (want) {
          const b = build(want[0], want[1]);
          blocks.set(blockKey(want[0], want[1]), b);
          if (b) { group.add(b.mesh); stats[`${name}Triangles`] += b.tris; stats.built++; }
        }
        for (const [key, b] of blocks) {
          if (!blockStale(store, B, key % 4096, Math.floor(key / 4096), x, z, reach * cfg.keep, inner, reach * (cfg.keep - 1), lead)) continue;
          if (b) { group.remove(b.mesh); b.mesh.geometry.dispose(); stats[`${name}Triangles`] -= b.tris; }
          blocks.delete(key);
        }
        stats[`${name}Blocks`] = blocks.size;
        return !!want;
      },
      /** Whether the block that holds instance p is built (it is drawn there, if this ring draws it). */
      holds(p) {
        const c = cellAt(store, store.x(p), store.z(p));
        return blocks.has(blockKey(Math.floor((c % store.cols) / B), Math.floor(Math.floor(c / store.cols) / B)));
      },
      dispose() { for (const b of blocks.values()) if (b) b.mesh.geometry.dispose(); material.dispose(); },
    };
  }
  /**
   * The horizon's sheet over block (bx, bz): a grid of `sheet.cell` m; a point under a crown is raised to it (the
   * highest that covers it, domed: full height at its middle, `sheet.edge` of it at its rim), a point under none
   * stays on the ground, and only the squares that touch a crown are drawn. Trees of the cells around the block
   * count too, so that neighbouring sheets meet. It is drawn from far[0] to far[1], by each point's own distance.
   */
  function buildSheet(bx, bz, B, buf, unit) {
    const SC = cfg.sheet.cell, n = Math.round(B * store.cell / SC), w = n + 3;             // (one point more all round: for the slopes at the edge)
    const x0 = store.x0 + bx * B * store.cell, z0 = store.z0 + bz * B * store.cell;
    const top = new Float32Array(w * w).fill(-Infinity), tone = new Float32Array(w * w * 3);
    let any = false;
    eachIn(bx, bz, B, (p, m) => {
      if (!m.crown) return;
      const s = store.size(p), x = store.x(p), z = store.z(p), R = Math.max(m.crownR * s, SC * 0.72), T = m.top * s;
      const a0 = Math.max(-1, Math.ceil((x - R - x0) / SC)), a1 = Math.min(n + 1, Math.floor((x + R - x0) / SC));
      const b0 = Math.max(-1, Math.ceil((z - R - z0) / SC)), b1 = Math.min(n + 1, Math.floor((z + R - z0) / SC));
      if (a0 > a1 || b0 > b1) return;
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
    }, 1);
    if (!any) return;
    // every point's place and height: under a crown the crown, elsewhere the ground; a little off the grid, the same in every block
    const px = new Float32Array(w * w), py = new Float32Array(w * w), pz = new Float32Array(w * w);
    const gx = Math.round((x0 - store.x0) / SC), gz = Math.round((z0 - store.z0) / SC);
    for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++) {
      const v = (b + 1) * w + a + 1, h1 = Math.sin((gx + a) * 12.9898 + (gz + b) * 78.233) * 43758.5453, h2 = Math.sin((gx + a) * 39.3468 + (gz + b) * 11.135) * 24634.6345;
      px[v] = x0 + a * SC + ((h1 - Math.floor(h1)) - 0.5) * SC * cfg.sheet.jitter; pz[v] = z0 + b * SC + ((h2 - Math.floor(h2)) - 0.5) * SC * cfg.sheet.jitter;
      py[v] = top[v] > -Infinity ? top[v] : ground.terrain(px[v], pz[v]) - 0.5;
    }
    const used = new Int32Array(w * w).fill(-1);
    const ein = Math.round(cfg.far[0] / unit), eout = Math.round(cfg.far[1] / unit);
    const A = o.air(x0 + n * SC / 2, z0 + n * SC / 2);
    const point = (a, b) => {
      const v = (b + 1) * w + a + 1;
      if (used[v] >= 0) return used[v];
      // its slope from the points around it; lit as the trees are
      const nx = py[v - 1] - py[v + 1], nz = py[v - w] - py[v + w], ny = 2 * SC, nl = Math.hypot(nx, ny, nz), open2 = bakedAt(px[v], pz[v]);
      lightOn(A, open2, open2, 0, nx / nl, ny / nl, nz / nl, light3);
      let r = tone[v * 3], g2 = tone[v * 3 + 1], b2 = tone[v * 3 + 2];
      if (top[v] === -Infinity) {                                      // on the ground at a forest's edge: its neighbours' colour, in their shade
        let cnt = 0; r = g2 = b2 = 0;
        for (const q of [v - 1, v + 1, v - w, v + w, v - w - 1, v - w + 1, v + w - 1, v + w + 1]) if (top[q] > -Infinity) { r += tone[q * 3]; g2 += tone[q * 3 + 1]; b2 += tone[q * 3 + 2]; cnt++; }
        const k = cfg.sheet.skirt / Math.max(1, cnt); r *= k; g2 *= k; b2 *= k;
      }
      used[v] = buf.pos.length / 3;
      buf.pos.push(px[v], py[v], pz[v]);
      buf.col.push(Math.round(linearToSrgb(Math.min(1, r * light3[0])) * 255), Math.round(linearToSrgb(Math.min(1, g2 * light3[1])) * 255), Math.round(linearToSrgb(Math.min(1, b2 * light3[2])) * 255), 255);
      buf.thing.push(128, 128, ein, eout);                             // (a point of the sheet fades by its own distance)
      return used[v];
    };
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const v = (b + 1) * w + a + 1;
      if (top[v] === -Infinity && top[v + 1] === -Infinity && top[v + w] === -Infinity && top[v + w + 1] === -Infinity) continue;
      const q0 = point(a, b), q1 = point(a + 1, b), q2 = point(a, b + 1), q3 = point(a + 1, b + 1);
      buf.idx.push(q0, q2, q1, q1, q2, q3);
    }
  }

  const [farTo, horizonTo] = cfg.far;
  const mid = makeRing('mid', 2, 0, cfg.block[0], cfg.mid, ringMaterial(U, F.unit), F.unit);
  const far = makeRing('far', 3, 1, cfg.block[1], farTo, ringMaterial(U, F.unit), F.unit, cfg.mid);
  // (the sheet is seen from under its edge too; the horizon's rocks share its blocks)
  const horizon = makeRing('horizon', 4, 1, cfg.block[2], horizonTo, ringMaterial(U, F.unit * 4, THREE.DoubleSide), F.unit * 4, farTo, true);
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

  // where the rings are centred: the camera once one has been seen, the viewer until then; where he is heading
  const eye = { x: 0, z: 0, seen: false };
  const viewer = { x: 0, y: 0, z: 0 };
  const vel = { x: 0, z: 0, vx: 0, vz: 0, set: false };
  const lead = { x: 0, z: 0 };
  const dir = new THREE.Vector3();
  const margin = cfg.wedge * Math.PI / 180;

  return {
    group, stats, uniforms: U, store, rule, band,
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
      viewer.x = at.x; viewer.y = at.y || 0; viewer.z = at.z;
      if (all || !eye.seen) { eye.x = at.x; eye.z = at.z; }
      // his velocity, smoothed (a jump across the island is not a velocity)
      if (vel.set && dt > 0 && !all) {
        const vx = (at.x - vel.x) / dt, vz = (at.z - vel.z) / dt, k = Math.min(1, dt * 4);
        if (Math.hypot(vx, vz) < F.lead[2]) { vel.vx += (vx - vel.vx) * k; vel.vz += (vz - vel.vz) * k; }
      } else if (all) { vel.vx = vel.vz = 0; }
      vel.x = at.x; vel.z = at.z; vel.set = true;
      leadPoint(eye.x, eye.z, vel.vx, vel.vz, F.lead[0], F.lead[1], lead);
      stats.lead = Math.round(Math.hypot(lead.x - eye.x, lead.z - eye.z));
      if (all) {
        refill(eye.x, eye.z, null);
        for (const ring of rings) while (ring.step(eye.x, eye.z, null));
        return;
      }
      // the nearer ring first; as many blocks as the frame's budget allows (always one, when one is wanted)
      const t0 = performance.now();
      for (;;) {
        if (!mid.step(eye.x, eye.z, lead) && !far.step(eye.x, eye.z, lead) && !horizon.step(eye.x, eye.z, lead)) break;
        if (performance.now() - t0 >= F.buildMs) break;
      }
      stats.buildMs = performance.now() - t0;
    },
    /**
     * The camera this frame is drawn from (call before rendering): the rings follow it, and the near ring holds
     * what it can face.
     * @param {THREE.Camera} camera
     */
    view(camera) {
      camera.getWorldDirection(dir);
      eye.x = camera.position.x; eye.z = camera.position.z; eye.seen = true;
      U.uEye.value.copy(camera.position);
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
    /** A thing's edges (propsData.js fadeEdges), for checks. */
    edgesOf(p, out = new Float32Array(5)) { const m = models[store.model(p)]; return m ? edgesOf(m, store.size(p), out) : out.fill(0); },
    /**
     * For checks: which of its representations thing p has ready to draw now - bit r set when representation r
     * is: in its level's instanced mesh since the last refill (0, 1), or its ring's block is built (2, 3, 4).
     */
    presence(p) {
      return (held[0][p] === refillNo ? 1 : 0) | (held[1][p] === refillNo ? 2 : 0) | (mid.holds(p) ? 4 : 0) | (far.holds(p) ? 8 : 0) | (horizon.holds(p) ? 16 : 0);
    },
    /** Where the rings are centred and where they build toward (checks). */
    get centre() { return { x: eye.x, z: eye.z, lead: { x: lead.x, z: lead.z } }; },
    dispose() {
      for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) { p.mesh.geometry.dispose(); p.mesh.dispose(); }
      for (const ring of rings) ring.dispose();
      for (const k of KINDS) { mats[k].dispose(); depthMats[k].dispose(); }
      open.dispose();
    },
  };
}
