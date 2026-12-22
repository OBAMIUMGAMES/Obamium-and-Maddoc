/**
 * The island's ground cover, drawn (design/mata-nui/MATA_NUI_GEOLOGY_OVERHAUL.md, "Grass" and "Ferns"): grass tufts and
 * ferns round the camera, from the cover kit (tools/envassets/cover_kit.py: one atlas, the ferns' meshes) and the
 * pipeline's cover masks. groundCoverData.js says where each plant stands; this module keeps the patches round the
 * camera and draws them.
 *
 *   GRASS   every tuft is one GPU instance of the same three crossed cards (6 triangles), its picture a cell of the
 *           atlas. A patch of `patch` m is one draw call, culled as a whole when it is out of view. Each tuft has its
 *           own distance at which it goes (groundCoverData.js goneAt: the grass thins with the distance by `grass.keep`),
 *           and sinks into the ground over the last `fade` m before it: nothing pops. Far tufts are drawn a little
 *           wider (`grow`), and every tuft takes the colour of the ground under it at its foot and more of it with the
 *           distance (`groundMix`), so where the grass gives out the ground it stood on is the same colour.
 *   FERNS   near the camera a fern is its own mesh (fern_02's fronds, collapsed to a few hundred triangles), then a
 *           coarser one, then a card like the grass's; the three cross over in a dither (`fern.reach`, `fern.band`).
 *           The meshes are instanced per model and level, filled with the ferns the camera can face.
 *   WIND    in the vertex shader: a tuft's top and a frond's end sway by a slow wave that travels over the ground
 *           (`wind`); nothing is animated on the CPU.
 *   LIGHT   as the ground under it: a tuft is lit as flat ground (its normal the sky's), a fern by normals bent toward
 *           the sky; both take the island's baked shade and horizon where they stand, and one tap of the sun's shadow
 *           map at their foot (so a fighter's shadow lies on the grass as on the ground, for one texture read a vertex).
 *
 * Nothing here stops a body, nothing is updated per plant per frame, and nothing casts a shadow.
 */
import * as THREE from 'three';
import { HORIZON_GLSL, horizonFallback } from './horizon.js';
import { STYLE_GLSL, STYLE_SHADER_VERSION } from './style.js';
import { sampleChannel } from './heightfield.js';
import { coverPatch, coverPatchSteps, gatherFerns, sortCardsByGone, cardsReaching, CARD_STRIDE, FERN_STRIDE } from './groundCoverData.js';

const VERT_PARS = /* glsl */`
attribute vec4 aA;           // per instance: its foot (x, y, z); a card's width or a fern's scale
attribute vec4 aB;           // cos and sin of its turn; a card: its height, its root line (a share of the height)
#ifdef MN_CARD
attribute vec4 aC;           // its cell of the atlas: u0, v0, du, dv
attribute vec4 aD;           // m from the camera: where it appears (0: always there), where it is gone; the ground's gradient (x, z)
#endif
uniform float uTime;
uniform vec4 uWind;          // m a top sways; its rate (rad/s); 1 / m of the gusts' wave; the gusts' speed (m/s)
uniform vec4 uCoverK;        // the reach's scale (the adaptive quality); m over which a tuft sinks away; how much wider a far card is; -
uniform vec4 uRange;         // a fern mesh's level: m from the camera where it begins, where it ends; the dither's band (m); -
uniform sampler2D tSurface;
uniform vec4 uSurf;
uniform vec2 uSurfHalf;
varying vec2 vCUv;
varying vec4 vGround;        // the ground's far-view colour at the foot (linear), and its baked shade
varying vec4 vK;             // height up the plant (0 foot .. 1 top); its own tone (0..1); the dither's share (1: all drawn); how far it is (0 near .. 1 far)
varying vec2 vWXZ;
varying float vSun;          // the sun's shadow map at the foot (1: lit)
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];   // (three.js declares the map's matrix in this stage, the map only in the other)
#endif
float mnCHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
`;
// (in place of <beginnormal_vertex>: a card is lit as the ground it stands on; a fern by its own bent normals, turned)
const VERT_NORMAL = /* glsl */`
#ifdef MN_CARD
vec3 objectNormal = normalize(vec3(position.x * 0.25, 1.0, position.z * 0.25));
#else
vec3 objectNormal = vec3(aB.x * normal.x + aB.y * normal.z, normal.y, -aB.y * normal.x + aB.x * normal.z);
#endif
`;
const VERT_MAIN = /* glsl */`
vec3 mnRoot = aA.xyz;
float mnDist = length(mnRoot - cameraPosition);
float mnTone = mnCHash(mnRoot.xz * 1.7);
#ifdef MN_CARD
  float mnGone = aD.y * uCoverK.x;
  // (it grows out of the ground from nothing, the farther off the more slowly: never there all at once)
  float mnShow = clamp((mnGone - mnDist) / max(uCoverK.y, mnGone * 0.2), 0.0, 1.0);
  if (aD.x > 0.0) mnShow *= clamp((mnDist - aD.x * uCoverK.x) / uCoverK.y + 1.0, 0.0, 1.0);
  float mnW = aA.w * (1.0 + uCoverK.z * smoothstep(10.0, 40.0, mnDist)), mnH = aB.z * mnShow * (2.0 - mnShow);
  vec3 mnL = vec3(position.x * mnW, (position.y - aB.w) * mnH, position.z * mnW);
  vec2 mnO = vec2(aB.x * mnL.x + aB.y * mnL.z, -aB.y * mnL.x + aB.x * mnL.z);
  float mnUp = position.y, mnBend = mnUp * mnUp;
  vec3 transformed = vec3(mnRoot.x + mnO.x, mnRoot.y + mnL.y + dot(aD.zw, mnO), mnRoot.z + mnO.y);
  if (mnShow <= 0.0) transformed = mnRoot - vec3(0.0, 4.0, 0.0);      // (gone: under the ground, no pixel)
  vCUv = aC.xy + vec2(uv.x, 1.0 - uv.y) * aC.zw;
  vK = vec4(mnUp, mnTone, 1.0, smoothstep(6.0, mnGone, mnDist));
#else
  vec3 mnL = position * aA.w;
  vec2 mnO = vec2(aB.x * mnL.x + aB.y * mnL.z, -aB.y * mnL.x + aB.x * mnL.z);
  float mnUp = clamp(position.y / 0.4, 0.0, 1.0), mnBend = color.a;
  vec3 transformed = vec3(mnRoot.x + mnO.x, mnRoot.y + mnL.y, mnRoot.z + mnO.y);
  vCUv = uv;
  float mnIn = uRange.x <= 0.0 ? 1.0 : clamp((mnDist - uRange.x * uCoverK.x) / uRange.z + 0.5, 0.0, 1.0);
  float mnOut = clamp((uRange.y * uCoverK.x - mnDist) / uRange.z + 0.5, 0.0, 1.0);
  vK = vec4(mnUp, mnTone, mnIn * mnOut, smoothstep(6.0, 60.0, mnDist));
#endif
{
  // the wind: a slow wave travelling over the ground, and each plant's own small sway on it
  float mnPh = mnRoot.x * 0.37 + mnRoot.z * 0.29;
  float mnGust = sin((mnRoot.x * 0.8 + mnRoot.z * 0.6) * uWind.z - uTime * uWind.w * uWind.z) * 0.6 + 0.4;
  vec2 mnSw = vec2(sin(uTime * uWind.y + mnPh), cos(uTime * uWind.y * 0.83 + mnPh * 1.7)) * (0.35 + 0.65 * mnGust);
  transformed.xz += (mnSw + vec2(0.8, 0.6) * mnGust * 0.6) * (uWind.x * mnBend);
}
vWXZ = mnRoot.xz;
{
  vec4 mnSrf = texture2D(tSurface, (mnRoot.xz - uSurf.xy) * uSurf.zw + uSurfHalf);
  vGround = vec4(pow(mnSrf.rgb, vec3(2.2)), mnSrf.a);
#if MN_STYLE >= 1
  vGround.rgb = mnPaint(vGround.rgb);     // (stylized: the ground's painted colour, as the terrain draws it - style.js)
#endif
}
vSun = 1.0;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
{
  vec4 mnSc = directionalShadowMatrix[0] * vec4(mnRoot + vec3(0.0, 0.25, 0.0), 1.0);
  mnSc.xyz /= mnSc.w;
  if (mnSc.x > 0.0 && mnSc.x < 1.0 && mnSc.y > 0.0 && mnSc.y < 1.0 && mnSc.z < 1.0) {
    // (three.js packs the depth into RGBA: its unpackRGBAToDepth)
    float mnDepth = dot(texture2D(directionalShadowMap[0], mnSc.xy), vec4(255.0 / 256.0, 255.0 / 65536.0, 255.0 / 16777216.0, 1.0 / 16777216.0));
    vSun = step(mnSc.z - 0.004, mnDepth);
  }
}
#endif
`;
const FRAG_PARS = /* glsl */`
uniform sampler2D tCover;
uniform vec4 uCard;          // the atlas's width (px); how much the cut is raised per mip level; how much of the ground's colour a foot takes, and a far plant
uniform vec4 uTint;          // the plants' range of brightness (least, most); warmer / cooler; the ground colour's gain
uniform float uSunComp, uFill;
${HORIZON_GLSL}
varying vec2 vCUv;
varying vec4 vGround;
varying vec4 vK;
varying vec2 vWXZ;
varying float vSun;
`;
const FRAG_COLOR = /* glsl */`
vec4 mnA = texture2D(tCover, vCUv);
{
  // (a cut-out's alpha is averaged away in the atlas's smaller mip levels: raise it with the level, or the grass thins out)
  vec2 mnTs = vCUv * uCard.x;
  float mnLod = max(0.0, 0.5 * log2(max(dot(dFdx(mnTs), dFdx(mnTs)), dot(dFdy(mnTs), dFdy(mnTs)))));
  if (mnA.a * (1.0 + mnLod * uCard.y) < 0.5) discard;
}
#ifndef MN_CARD
if (vK.z < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= vK.z) discard;
#endif
{
  float mnT = vK.y - 0.5;
  vec3 mnC = mnA.rgb * mix(uTint.x, uTint.y, vK.y) * vec3(1.0 + uTint.z * mnT, 1.0, 1.0 - uTint.z * mnT);
  // at its foot, and more of it far off, a plant is the colour of the ground it grows from
#if MN_STYLE >= 2
  {
    // (stylized: one colour per tuft, the ground's own, light at the tips and dark at the foot - the grass follows the
    // land's palette, as Genshin Impact's does by default)
    // (the owner: "in the same color as the ground": the card gives its light and dark about its mean, the ground the colour)
#ifdef MN_CARD
    mnC = vGround.rgb * clamp(0.5 + 0.5 * dot(mnC, vec3(0.2126, 0.7152, 0.0722)) / 0.143, 0.55, 1.6) * mix(0.96, 1.16, vK.x);
#else
    const vec3 mnLw = vec3(0.2126, 0.7152, 0.0722);
    mnC = mix(mnPaint(mnC), vGround.rgb * (dot(mnC, mnLw) / max(dot(vGround.rgb, mnLw), 0.004)), uStyF.x * 2.0);
#endif
  }
#endif
  mnC = mix(mnC, vGround.rgb * uTint.w, clamp(uCard.z * (1.0 - vK.x) + uCard.w * vK.w, 0.0, 0.9));
  diffuseColor.rgb = mnC * (0.76 + 0.3 * vK.x);        // (darker at the foot, lighter at the tips: a tuft reads as one on ground of its own colour)
}
`;
const FRAG_LIGHT = /* glsl */`
{
  float mnShade = vGround.a * mnSky(vWXZ) * vSun;
#if MN_STYLE >= 3
  mnShade = mix(mnShade, 1.0, uStyL.z);   // (stylized: the canopy's shade softened, as on the ground - style.js)
#endif
  vec3 mnSun = reflectedLight.directDiffuse * uSunComp;
  reflectedLight.directDiffuse = mnSun * mnShade;
  reflectedLight.indirectDiffuse += mnSun * (1.0 - mnShade) * uFill;
#if MN_STYLE >= 3
  reflectedLight.directDiffuse *= uStySun;          // warm sun, cool shade (style.js)
  reflectedLight.indirectDiffuse *= uStyShade;
#endif
}
`;

/** The shader's program version: raised whenever its text changes (three.js caches programs by key). */
export const COVER_SHADER_VERSION = 5;

/**
 * The material of the cards (`card` true) or of the ferns' meshes: three.js's Lambert material with the plants' own
 * vertex placement, colour and light.
 * @param {boolean} card
 * @param {object} U the shared uniforms
 * @param {object} [range] a fern level's own { uRange }
 */
function coverMaterial(card, U, range, style = null) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, vertexColors: !card });
  if (style) style.register(mat);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, range || {}, style ? style.uniforms : {});
    const def = (card ? '#define MN_CARD\n' : '') + (style ? '' : '#define MN_STYLE 0\n');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${def}${STYLE_GLSL}${VERT_PARS}`)
      .replace('#include <beginnormal_vertex>', VERT_NORMAL)
      .replace('#include <begin_vertex>', VERT_MAIN);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${def}${STYLE_GLSL}${FRAG_PARS}`)
      .replace('#include <map_fragment>', FRAG_COLOR)
      // (a card or a frond is lit by the same normal from either side: three.js turns a back face's normal round,
      //  and a plant seen from behind was lit from under the ground)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `matanui-cover-${COVER_SHADER_VERSION}-${card ? 'card' : 'mesh'}-s${(mat.defines && mat.defines.MN_STYLE) || 0}-${STYLE_SHADER_VERSION}`;
  return mat;
}

/** The cards' own shape: `planes` upright quads crossed about the vertical, one unit wide and high, the foot at y = 0. */
export function cardGeometry(planes = 3) {
  const pos = [], uv = [], idx = [];
  for (let p = 0; p < planes; p++) {
    const a = (p / planes) * Math.PI + 0.35, c = Math.cos(a), s = Math.sin(a), o = (p - (planes - 1) / 2) * 0.07;
    const b = pos.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      pos.push((u - 0.5) * c - o * s, v, (u - 0.5) * s + o * c);
      uv.push(u, v);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { position: new Float32Array(pos), uv: new Float32Array(uv), index: new Uint16Array(idx) };
}

/**
 * @param {object} o
 * @param {{register:Function, uniforms:object}} [o.style] the semi-stylized look's switch (style.js createStyle);
 *   absent: never stylized
 * @param {object} o.world decodeWorld()'s result (its field and materials)
 * @param {import('./ground.js').Ground} o.ground
 * @param {{bytes:Uint8Array, grid:{nx:number, nz:number, x0:number, z0:number, cell:number}}} o.masks the cover masks
 *   (cover.bin: grass, dry, fern - one channel after the other)
 * @param {Map<string, {lods:object[][]}>} o.kit the ferns' meshes (cover.glb, propsData.js parseKit)
 * @param {{atlas:number[], cards:object[], ferns:object[]}} o.listing cover.json
 * @param {THREE.Texture} o.atlas cover.webp
 * @param {THREE.Texture} o.surface the island's far-view colour and baked shade
 * @param {{uniforms:object}} [o.horizon]
 * @param {object} o.cfg CONFIG.matanui.cover
 * @param {number} [o.fill] how much of the sun's light reaches ground in baked shadow (the terrain's)
 * @param {string[]} o.materials the ground materials' names by id (island.json)
 */
export function createGroundCover(o) {
  const { world, cfg, listing } = o, field = world.field, g = world.grid;
  const sky = o.horizon || horizonFallback();
  const group = new THREE.Group();
  group.name = 'cover';
  const [aw, ah] = listing.atlas;
  const cards = listing.cards.map((c) => ({ rect: [c.px[0] / aw, c.px[1] / ah, c.px[2] / aw, c.px[3] / ah], size: c.size, root: c.root, kind: c.kind, name: c.name }));
  const byName = (names) => names.map((n) => cards.findIndex((c) => c.name === n)).filter((i) => i >= 0);
  const all = (kind) => cards.map((c, i) => (c.kind === kind ? i : -1)).filter((i) => i >= 0);
  const kinds = {
    green: byName(cfg.grass.kinds.green), lush: byName(cfg.grass.kinds.lush), seed: byName(cfg.grass.kinds.seed), sparse: byName(cfg.grass.kinds.sparse),
    dry: all('dry'), fern: listing.ferns.map((f) => f.card),
  };
  for (const k of ['green', 'lush', 'seed', 'sparse', 'dry']) if (!kinds[k].length) kinds[k] = all(k === 'dry' ? 'dry' : 'green');
  // what each ground material lets grow (0..1): by name, from the config
  const grows = (table) => o.materials.map((name) => table[name] || 0);
  const growGrass = grows(cfg.grass.on), growFern = grows(cfg.fern.on);
  const maxSlope = cfg.maxSlope, mask = (c, x, z) => sampleChannel(o.masks.bytes, o.masks.grid, c, x, z);
  const grad = { x: 0, z: 0 };
  const groundAt = (x, z, out) => {
    if (!field.inside(x, z)) return false;
    const m = world.mat[field.index(x, z)];
    out.grass = growGrass[m]; out.fern = growFern[m];
    if (out.grass <= 0 && out.fern <= 0) return false;
    field.gradient(x, z, grad, 1.5);
    if (grad.x * grad.x + grad.z * grad.z > maxSlope * maxSlope) return false;
    out.y = field.height(x, z); out.gx = grad.x; out.gz = grad.z;
    if (out.y <= cfg.minHeight) return false;
    // never in fresh water or lava: the masks are 6 m cells and a stream is narrower, so the ground itself is asked -
    // none of the four samples round the foot carries a fluid that stands over it (a bank above the water still grows)
    const i0 = Math.min(g.nx - 2, Math.max(0, Math.floor((x - g.x0) / g.cell))), k0 = Math.min(g.nz - 2, Math.max(0, Math.floor((z - g.z0) / g.cell)));
    for (let q = k0 * g.nx + i0, n = 0; n < 4; n++, q += n === 2 ? g.nx - 1 : 1) {
      if (world.fluid[q] !== 0 && out.y < world.fluidLevel[q] + cfg.overWater) return false;
    }
    return true;
  };
  const U = {
    tCover: { value: o.atlas }, tSurface: { value: o.surface },
    uSurf: { value: new THREE.Vector4(g.x0, g.z0, 1 / (g.nx * g.cell), 1 / (g.nz * g.cell)) }, uSurfHalf: { value: new THREE.Vector2(0.5 / g.nx, 0.5 / g.nz) },
    uTime: { value: 0 }, uWind: { value: new THREE.Vector4(cfg.wind.sway, cfg.wind.rate, 1 / cfg.wind.gust, cfg.wind.speed) },
    uCoverK: { value: new THREE.Vector4(1, cfg.fade, cfg.grow, 0) }, uRange: { value: new THREE.Vector4(0, 1e9, 1, 0) },
    uCard: { value: new THREE.Vector4(aw, cfg.cardMip, cfg.groundMix[0], cfg.groundMix[1]) },
    uTint: { value: new THREE.Vector4(cfg.tone[0], cfg.tone[1], cfg.hue, cfg.groundGain) },
    uSunComp: { value: 1 }, uFill: { value: o.fill ?? 0.3 },
    ...sky.uniforms,
  };
  const cardMat = coverMaterial(true, U, null, o.style || null);
  const base = cardGeometry(cfg.grass.planes);
  const basePos = new THREE.BufferAttribute(base.position, 3), baseUv = new THREE.BufferAttribute(base.uv, 2), baseIdx = new THREE.BufferAttribute(base.index, 1);
  // a normal the Lambert shader expects to find (the cards' own is made in the shader)
  const baseNrm = new THREE.BufferAttribute(new Float32Array(base.position.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3);

  // ---- the patches ----
  const P = cfg.patch, reach = Math.max(cfg.grass.keep[cfg.grass.keep.length - 1][0], cfg.fern.reach[2]);
  const perSide = Math.ceil(P / cfg.grass.spacing) + 1, fernSide = Math.ceil(P / cfg.fern.spacing) + 1;
  const maxFerns = fernSide * fernSide, maxCards = perSide * perSide + maxFerns;
  // (each patch's cards farthest-going first, so a far patch draws only the head of its list: trimPatches)
  const sortKeys = new Float64Array(maxCards), sortTmp = new Float32Array(maxCards * CARD_STRIDE);
  // (how far a tuft may stand outside its patch's square: its lattice point moved by up to half the jitter)
  const slack = Math.max(cfg.grass.spacing * cfg.grass.jitter, cfg.fern.spacing * (cfg.fern.jitter ?? 1)) / 2 + 0.25;
  const patches = new Map(), pool = [];
  const stats = { patches: 0, cards: 0, drawn: 0, ferns: 0, fernMeshes: 0, fernTriangles: 0, buildMs: 0, quality: 1 };
  const layout = { size: P, grass: cfg.grass, fern: cfg.fern, kinds, cards, ferns: listing.ferns, mask, ground: groundAt };
  const key = (ix, iz) => ix * 65536 + iz;

  /** A patch to lay over the next frames: its buffers and the generator laying it (groundCoverData coverPatchSteps). */
  function startPatch(ix, iz) {
    const buf = pool.pop() || { cards: new Float32Array(maxCards * CARD_STRIDE), ferns: new Float32Array(maxFerns * FERN_STRIDE) };
    return { ix, iz, k: key(ix, iz), buf, it: coverPatchSteps(ix * P, iz * P, layout, buf, cfg.buildRows ?? 4) };
  }
  /** The patch once laid: its tufts farthest-going first, its mesh. */
  function makePatch(ix, iz, buf, n) {
    if (n.cards > 1) sortCardsByGone(buf.cards, n.cards, sortKeys, sortTmp);
    const p = { ix, iz, buf, ferns: buf.ferns, fernCount: n.ferns, cards: n.cards, mesh: null };
    if (n.cards) {
      const geo = new THREE.InstancedBufferGeometry();
      geo.setIndex(baseIdx); geo.setAttribute('position', basePos); geo.setAttribute('uv', baseUv); geo.setAttribute('normal', baseNrm);
      const ib = new THREE.InstancedInterleavedBuffer(buf.cards.subarray(0, n.cards * CARD_STRIDE), CARD_STRIDE);
      geo.setAttribute('aA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); geo.setAttribute('aB', new THREE.InterleavedBufferAttribute(ib, 4, 4));
      geo.setAttribute('aC', new THREE.InterleavedBufferAttribute(ib, 4, 8)); geo.setAttribute('aD', new THREE.InterleavedBufferAttribute(ib, 4, 12));
      geo.instanceCount = n.cards;
      const cy = (n.minY + n.maxY) / 2;
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3((ix + 0.5) * P, cy, (iz + 0.5) * P), Math.hypot(P * 0.71 + 1.5, (n.maxY - n.minY) / 2 + 1));
      const mesh = new THREE.Mesh(geo, cardMat);
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = false; mesh.receiveShadow = false;
      group.add(mesh);
      p.mesh = mesh;
    }
    return p;
  }
  function dropPatch(p) {
    if (p.mesh) { group.remove(p.mesh); p.mesh.geometry.dispose(); }
    pool.push(p.buf);
  }

  // ---- the ferns' meshes: one instanced mesh per model and level ----
  const fernCap = cfg.fern.most;
  const fernLevels = [];
  listing.ferns.forEach((f, m) => {
    const model = o.kit ? o.kit.get(f.name) : null;
    if (!model) return;
    model.lods.forEach((parts, level) => {
      const part = parts[0];
      const geo = new THREE.InstancedBufferGeometry();
      geo.setIndex(new THREE.BufferAttribute(part.index, 1));
      geo.setAttribute('position', new THREE.BufferAttribute(part.position, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(part.color, 4, true));
      const data = new Float32Array(fernCap * FERN_STRIDE);
      const ib = new THREE.InstancedInterleavedBuffer(data, FERN_STRIDE);
      ib.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); geo.setAttribute('aB', new THREE.InterleavedBufferAttribute(ib, 4, 4));
      geo.instanceCount = 0;
      const near = level === 0 ? 0 : cfg.fern.reach[level - 1], far = cfg.fern.reach[level];
      const mat = coverMaterial(false, U, { uRange: { value: new THREE.Vector4(near, far, cfg.fern.band, 0) } }, o.style || null);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;                       // (filled with what the camera can face)
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = false; mesh.receiveShadow = false;
      mesh.visible = false;
      group.add(mesh);
      fernLevels.push({ model: m, level, near, far, data, ib, geo, mesh, triangles: part.index.length / 3 });
    });
  });
  const gatherOut = listing.ferns.map(() => new Float32Array(fernCap * FERN_STRIDE)), gatherCount = listing.ferns.map(() => 0);
  const outerLevel = fernLevels.reduce((a, l) => Math.max(a, l.level), 0);

  const eye = { x: 0, y: 0, z: 0, dx: 0, dz: 0, seen: false };
  const filled = { x: 1e9, z: 1e9, dx: 0, dz: 0, dirty: true };
  let quality = 1;                              // the adaptive quality's share of the reach (matanui.js)
  const wanted = [], wantPool = [];             // (the patches wanted, nearest first; their entries reused frame to frame)
  let nWanted = 0, pending = null;                // pending: the patch being laid (startPatch)
  let shown = true;
  const byDistance = (a, b) => a.d - b.d;

  /** The patches the camera's place wants (nearest first) and those it no longer does. */
  function patchPlan(x, z, q) {
    nWanted = 0;
    const r = reach * q + P * 0.71, i0 = Math.floor((x - r) / P), i1 = Math.floor((x + r) / P), k0 = Math.floor((z - r) / P), k1 = Math.floor((z + r) / P);
    for (let iz = k0; iz <= k1; iz++) for (let ix = i0; ix <= i1; ix++) {
      const d = Math.hypot((ix + 0.5) * P - x, (iz + 0.5) * P - z);
      if (d > r) continue;
      if (patches.has(key(ix, iz))) continue;
      const w = wantPool[nWanted] || (wantPool[nWanted] = { ix: 0, iz: 0, d: 0 });
      w.ix = ix; w.iz = iz; w.d = d; nWanted++;
    }
    wanted.length = nWanted;
    for (let i = 0; i < nWanted; i++) wanted[i] = wantPool[i];
    wanted.sort(byDistance);
    const keep = (reach * q + P) * cfg.keep;
    for (const p of patches.values()) {
      if (Math.hypot((p.ix + 0.5) * P - x, (p.iz + 0.5) * P - z) > keep) { dropPatch(p); patches.delete(key(p.ix, p.iz)); filled.dirty = true; }
    }
    // (a patch half laid that is no longer wanted is given up, its buffers back in the pool)
    if (pending) {
      let still = false;
      for (let i = 0; i < nWanted; i++) if (wanted[i].ix === pending.ix && wanted[i].iz === pending.iz) { still = true; break; }
      if (!still) { pool.push(pending.buf); pending = null; }
    }
  }

  /**
   * Each patch draws only the cards still there at its nearest point from the camera (audit 04 B4): the rest are
   * gone everywhere in it, and the vertex shader would only fold them away after doing their wind and their light.
   */
  function trimPatches() {
    const q = Math.max(1e-3, quality * (cfg.scale ?? 1));
    let drawn = 0;
    for (const p of patches.values()) {
      if (!p.mesh) continue;
      const x0 = p.ix * P, z0 = p.iz * P;
      const dx = Math.max(x0 - eye.x, 0, eye.x - x0 - P), dz = Math.max(z0 - eye.z, 0, eye.z - z0 - P);
      const n = cardsReaching(p.buf.cards, p.cards, (Math.hypot(dx, dz) - slack) / q);
      p.mesh.geometry.instanceCount = n;
      p.mesh.visible = n > 0;
      drawn += n;
    }
    stats.drawn = drawn;
  }

  function fillFerns() {
    const q = quality * (cfg.scale ?? 1), far = cfg.fern.reach[Math.min(outerLevel, cfg.fern.reach.length - 1)] * q + cfg.fern.band;
    gatherFerns(patches.values(), eye.x, eye.z, eye.dx, eye.dz, { reach: far + cfg.fern.refresh, always: cfg.fern.always, cos: Math.cos((cfg.fern.wedge * Math.PI) / 180) }, gatherOut, gatherCount);
    let total = 0, tris = 0;
    for (const L of fernLevels) {
      const src = gatherOut[L.model], n = gatherCount[L.model];
      // (a level holds the ferns within its own band of distance, with the refresh's margin)
      const lo = Math.max(0, L.near * q - cfg.fern.band - cfg.fern.refresh), hi = L.far * q + cfg.fern.band + cfg.fern.refresh;
      let w = 0;
      for (let i = 0; i < n && w < fernCap; i++) {
        const s = i * FERN_STRIDE, d = Math.hypot(src[s] - eye.x, src[s + 2] - eye.z);
        if (d < lo || d > hi) continue;
        L.data.set(src.subarray(s, s + FERN_STRIDE), w * FERN_STRIDE);
        w++;
      }
      L.geo.instanceCount = w;
      L.mesh.visible = w > 0;
      if (w) { L.ib.clearUpdateRanges(); L.ib.addUpdateRange(0, w * FERN_STRIDE); L.ib.needsUpdate = true; }
      total += w; tris += w * L.triangles;
    }
    stats.fernMeshes = total; stats.fernTriangles = tris;
    filled.x = eye.x; filled.z = eye.z; filled.dx = eye.dx; filled.dz = eye.dz; filled.dirty = false;
  }

  return {
    group, stats, uniforms: U, cards, kinds,
    /** The plants laid on one patch of ground (for tests and tools): groundCoverData.js coverPatch over this island. */
    layPatch(ix, iz, out) { return coverPatch(ix * P, iz * P, layout, out); },
    /**
     * @param {number} dt
     * @param {{x:number, y?:number, z:number}} at the viewer
     * @param {number} sunComp what undoes the scene light's dimming in the island's shadow (atmosphere.sunCompensation)
     * @param {boolean} [all] make everything in reach now (a new place, behind the loading screen)
     * @param {number} [share] the adaptive quality, 0..1: the reach's share now (it moves by a few percent a second)
     */
    update(dt, at, sunComp, all = false, share = 1) {
      U.uTime.value += dt;
      U.uSunComp.value = sunComp;
      if (Math.abs(share - quality) > 0.02) filled.dirty = true;       // (the ferns' levels are filled by distance)
      quality = share;
      const q = quality * (cfg.scale ?? 1);
      U.uCoverK.value.x = q;
      stats.quality = quality;
      if (!eye.seen || all) { eye.x = at.x; eye.y = at.y || 0; eye.z = at.z; }
      if (!shown) return;
      patchPlan(eye.x, eye.z, q);
      const t0 = performance.now(), until = all ? Infinity : t0 + cfg.buildMs;
      // the nearest patches first, each laid a few rows at a time: always some of one each frame while one is wanted,
      // never more than the budget (a patch can take several frames)
      for (let i = 0; ; ) {
        if (!pending) {
          while (i < nWanted && patches.has(key(wanted[i].ix, wanted[i].iz))) i++;
          if (i >= nWanted) break;
          pending = startPatch(wanted[i].ix, wanted[i].iz);
        }
        let r;
        do r = pending.it.next(); while (!r.done && performance.now() < until);
        if (!r.done) break;
        patches.set(pending.k, makePatch(pending.ix, pending.iz, pending.buf, r.value));
        filled.dirty = true;
        pending = null;
        if (performance.now() >= until) break;
      }
      stats.buildMs = performance.now() - t0;
      if (all) fillFerns();
      let nc = 0, nf = 0;
      for (const p of patches.values()) { nc += p.cards; nf += p.fernCount; }
      stats.patches = patches.size; stats.cards = nc; stats.ferns = nf;
    },
    /** The camera this frame is drawn from (call before rendering): the patches follow it, the ferns' meshes hold what it can face. */
    view(camera) {
      const e = camera.matrixWorld.elements;
      eye.x = e[12]; eye.y = e[13]; eye.z = e[14]; eye.seen = true;
      const fx = -e[8], fz = -e[10], fl = Math.hypot(fx, fz);
      eye.dx = fl > 0.2 ? fx / fl : 0; eye.dz = fl > 0.2 ? fz / fl : 0;       // (looking straight down: every way)
      const moved = Math.hypot(eye.x - filled.x, eye.z - filled.z) > cfg.fern.refresh;
      const turned = eye.dx * filled.dx + eye.dz * filled.dz < Math.cos((cfg.fern.wedge * 0.4 * Math.PI) / 180);
      if (fernLevels.length && (filled.dirty || moved || turned)) fillFerns();
      trimPatches();
    },
    /** Draw the cover or not (a cave's dark, a developer's comparison). */
    setVisible(v) { shown = !!v; group.visible = shown; },
    dispose() {
      for (const p of patches.values()) dropPatch(p);
      patches.clear();
      for (const L of fernLevels) { L.geo.dispose(); L.mesh.material.dispose(); }
      cardMat.dispose();
    },
  };
}
