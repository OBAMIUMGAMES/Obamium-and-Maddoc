/**
 * A village imported from its own model (tools/villages/README.md; the first: the new Ta-Koro, owner's
 * TA_KORO_COMPLETE.glb). The import tool (tools/villages/import.mjs) has made its pack: what is drawn, cut into
 * cells of the model's own plan, each at four levels of detail (village.glb); its collision as height grids
 * (collision.bin); where its flames, embers and lava falls are, and the numbers (village.json). Its surfaces' pictures
 * are one array of texture layers (tools/villages/textures.mjs; the GPU pack's ASTC where the GPU has it).
 *
 * Drawn: one mesh a cell, the level its distance is worth (the pack's `lodFar`); at the coarser levels a group of
 * cells (2 x 2) whose cells are all that far is one mesh, merged at load (villageGroups, groupLevel, mergeMeshes). All
 * the levels are on the GPU from the island's load, so walking about it uploads nothing. One material: Lambert, lit as the island's stone is (the
 * scene's sun and fill, the island's large shadows, the sun's shadow map), its colour the layer a vertex's colour
 * alpha names, read by the model's own repeating texture coordinates at the layer's true size, its relief from the
 * matching normal layer (derivative tangents: no tangents stored); a plain surface its vertex colour; a glowing one
 * (a window, a brazier's coals) its own light. Natural rock also takes a broad variation of its own texture, so a
 * cliff's repeat does not read as a grid.
 *
 * Moving: its lava falls, fires and smoke (villageFx.js), given the island's water (its lava's look and clock, its
 * splash and steam).
 *
 * Solid: its collision tiles given to the ground rules once (ground.js): the columns' lowest solid as mounds (solid
 * from the ground up; natural rock climbable, masonry not), every solid over open space as a height grid deck that
 * bodies walk on, pass under where the head room is, and are pushed off the sides of.
 *
 * The placement: the model's frame at world (`place.at`, `place.y`), turned `place.yaw` about +y as three.js turns
 * (its +z faces (sin yaw, cos yaw)).
 */
import * as THREE from 'three';
import { HORIZON_GLSL, horizonFallback } from './horizon.js';
import { createVillageFx } from './villageFx.js';

// ---- the pack ---------------------------------------------------------------------------------------------------

const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/**
 * The village's meshes from its village.glb (the import's own subset of glTF: one node a mesh, one primitive, the
 * attributes quantized - KHR_mesh_quantization - in vertex buffers that may be interleaved or padded).
 * @param {Uint8Array} bytes
 * @returns {Map<string, {position:Int16Array, normal:Int8Array|null, uv:Int16Array, color:Uint8Array, index:Uint16Array|Uint32Array, translation:number[], scale:number[]}>}
 *   by node name (`cell_<key>__lod<n>`, `lavafalls__lod0`)
 */
export function parseVillageGlb(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('village: not a glb');
  const jsonLen = dv.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen)));
  const bin = bytes.subarray(20 + jsonLen + 8);
  /** An accessor's numbers, copied out tight (a padded or interleaved buffer's elements, one by one). */
  const read = (a) => {
    if (a === undefined) return null;
    const acc = doc.accessors[a], view = doc.bufferViews[acc.bufferView], T = TYPES[acc.componentType], w = WIDTH[acc.type];
    const eb = w * T.BYTES_PER_ELEMENT, stride = view.byteStride || eb, start = (view.byteOffset || 0) + (acc.byteOffset || 0);
    const out = new T(acc.count * w), dst = new Uint8Array(out.buffer);
    if (stride === eb) dst.set(bin.subarray(start, start + acc.count * eb));
    else for (let e = 0, s = start, d = 0; e < acc.count; e++, s += stride) for (let b = 0; b < eb; b++) dst[d++] = bin[s + b];
    return out;
  };
  const out = new Map();
  for (const node of doc.nodes || []) {
    if (node.mesh === undefined) continue;
    const p = doc.meshes[node.mesh].primitives[0];
    out.set(node.name, {
      position: read(p.attributes.POSITION), normal: read(p.attributes.NORMAL), uv: read(p.attributes.TEXCOORD_0), color: read(p.attributes.COLOR_0),
      index: read(p.indices), translation: node.translation || [0, 0, 0], scale: node.scale || [1, 1, 1],
    });
  }
  return out;
}

/**
 * The level of detail a cell is drawn at, -1 for none: the first level whose distance `far[l]` the cell's nearest
 * point is within. A cell keeps the level it has while it is within that level's band widened by `hysteresis` (a
 * fraction), so walking along a band's edge does not switch it to and fro. Pure; tested.
 * @param {number} d m from the viewer to the cell's nearest point
 * @param {number[]} far each level's distance, finest first
 * @param {number} now the level it is drawn at (-1: none)
 * @param {number} [hysteresis]
 */
export function villageLevel(d, far, now, hysteresis = 0) {
  if (now >= 0 && now < far.length) {
    const lo = now > 0 ? far[now - 1] * (1 - hysteresis) : -Infinity, hi = far[now] * (1 + hysteresis);
    if (d >= lo && d < hi) return now;
  }
  for (let l = 0; l < far.length; l++) if (d < far[l]) return l;
  return -1;
}

/**
 * How far (m) a point in the village's frame is from a cell: from the nearest point of its box (`lo`, `hi`: the import
 * writes each cell's), or, for a pack made before the boxes, from its bounding sphere (`centre`, `radius`). A long cell
 * (a wall's run, a piece longer than the cell kept whole) has a sphere far wider than itself: a viewer beside it was
 * taken to be up to the sphere's radius nearer than he is, and the cell drawn a level finer. Pure; tested.
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {{lo?:number[], hi?:number[], centre:number[], radius:number}} c
 */
export function cellDistance(x, y, z, c) {
  if (c.lo && c.hi) {
    const dx = Math.max(c.lo[0] - x, 0, x - c.hi[0]), dy = Math.max(c.lo[1] - y, 0, y - c.hi[1]), dz = Math.max(c.lo[2] - z, 0, z - c.hi[2]);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  const dx = x - c.centre[0], dy = y - c.centre[1], dz = z - c.centre[2];
  return Math.max(0, Math.sqrt(dx * dx + dy * dy + dz * dz) - c.radius);
}

/**
 * The village's cells in groups of `n` x `n` by their keys (`i_k`: the cell's column and row in the model's grid of
 * cells): a group's cells are drawn as one mesh at the coarser levels (createVillage), so the village far off is a
 * few draws, not one a cell. Pure; tested.
 * @param {{key:string}[]} cells
 * @param {number} n cells a side (1: each cell alone)
 * @returns {number[][]} each group's cells (indices into `cells`); every cell in one group
 */
export function villageGroups(cells, n) {
  const by = new Map();
  cells.forEach((c, i) => {
    const [a, b] = c.key.split('_').map(Number);
    const k = `${Math.floor(a / n)}_${Math.floor(b / n)}`;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(i);
  });
  return [...by.values()];
}

/**
 * The level a group of cells is drawn at as one mesh, -1 for cell by cell: when every one of its cells is at `from`
 * or a coarser level (none past the last), the finest of their levels (a cell a level coarser than its distance is
 * worth is drawn finer, never coarser). A cell alone gains nothing from it. Pure; tested.
 * @param {{raw:number}[]} members the group's cells, each with the level its distance is worth (villageLevel)
 * @param {number} from the finest level a group is drawn whole at
 */
export function groupLevel(members, from) {
  if (members.length < 2) return -1;
  let l = Infinity;
  for (const c of members) { if (c.raw < from) return -1; if (c.raw < l) l = c.raw; }
  return l;
}

/**
 * Meshes merged into one (a group of cells at one level): their points brought into one quantized frame (int16 over
 * the parts' joint box, one scale for the three axes, as the import writes a cell's), the rest of their attributes
 * as they are (normals, texture coordinates and colours are quantized alike in every part), the indices offset.
 * Pure; tested.
 * @param {object[]} parts meshes as parseVillageGlb returns them
 * @returns {{position:Int16Array, normal:Int8Array|null, uv:Int16Array, color:Uint8Array, index:Uint16Array|Uint32Array, translation:number[], scale:number[]}}
 */
export function mergeMeshes(parts) {
  let nv = 0, ni = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) {
    nv += p.position.length / 3; ni += p.index.length;
    for (let v = 0; v < p.position.length; v++) {
      const a = v % 3, x = p.position[v] * p.scale[a] + p.translation[a];
      if (x < lo[a]) lo[a] = x;
      if (x > hi[a]) hi[a] = x;
    }
  }
  const t = [0, 1, 2].map((a) => (lo[a] + hi[a]) / 2);
  const s = Math.max(1e-6, (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2) / 32767;
  const p0 = parts[0], position = new Int16Array(nv * 3), uv = new p0.uv.constructor(nv * 2), color = new p0.color.constructor(nv * 4);
  const normal = parts.every((p) => p.normal) ? new p0.normal.constructor(nv * 3) : null;
  const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let ov = 0, oi = 0;
  for (const p of parts) {
    if (p.uv.constructor !== uv.constructor || p.color.constructor !== color.constructor || (normal && p.normal.constructor !== normal.constructor)) {
      throw new Error('village: parts quantized differently cannot be merged');
    }
    const n = p.position.length / 3;
    for (let v = 0; v < n * 3; v++) {
      const a = v % 3;
      position[ov * 3 + v] = Math.round((p.position[v] * p.scale[a] + p.translation[a] - t[a]) / s);
    }
    uv.set(p.uv, ov * 2);
    color.set(p.color, ov * 4);
    if (normal) normal.set(p.normal, ov * 3);
    for (let i = 0; i < p.index.length; i++) index[oi + i] = p.index[i] + ov;
    ov += n; oi += p.index.length;
  }
  return { position, normal, uv, color, index, translation: t, scale: [s, s, s] };
}

/**
 * The village's collision as the ground rules take it (ground.js addMound, addDeck shape 'grid'), in the world: a
 * mound for each tile of columns whose lowest solid reaches the ground (natural rock climbable, the rest not), a
 * grid deck for each tile of solids with room under them. Each in its own frame about the tile's middle (small
 * numbers, few tiles about any point), turned with the village. And a path deck for each of its stairs the import
 * made a ramp (`collision.ramps`, tools/villages/lib/ramps.mjs: [x, z, y] points in the model's frame, a width): a
 * flight walked as the slope through its treads, its rise walked rather than pushed against. Pure; tested.
 * @param {object} meta village.json
 * @param {Uint8Array} bytes collision.bin (int16 centimetres in the model's frame; -32768: nothing)
 * @returns {{mounds:object[], decks:object[]}}
 */
export function villageCollision(meta, bytes) {
  const C = meta.collision, P = meta.place, c = Math.cos(P.yaw), s = Math.sin(P.yaw);
  const mounds = [], decks = [];
  for (const t of C.tiles) {
    const n = t.nx * t.nz, raw = new Int16Array(bytes.slice(t.offset, t.offset + n * (t.kind === 'deck' ? 4 : 2)).buffer);
    const metres = (o) => { const h = new Float32Array(n); for (let i = 0; i < n; i++) { const v = raw[o + i]; h[i] = v === -32768 ? NaN : v / 100; } return h; };
    // the tile's middle in the model's frame, and in the world
    const hx = ((t.nx - 1) / 2) * C.cell, hz = ((t.nz - 1) / 2) * C.cell;
    const mx = C.x0 + t.i0 * C.cell + hx, mz = C.z0 + t.k0 * C.cell + hz;
    const x = P.at[0] + mx * c + mz * s, z = P.at[1] - mx * s + mz * c;
    const id = `${meta.id}:${t.kind}:${t.i0},${t.k0}:${t.layer || 0}`;
    if (t.kind === 'mound') {
      const h = metres(0);
      let top = -Infinity;
      for (let i = 0; i < n; i++) if (h[i] > top) top = h[i];
      mounds.push({ g: { x0: -hx, z0: -hz, cell: C.cell, nx: t.nx, nz: t.nz, h, reach: Math.hypot(hx, hz), top }, x, z, y: P.y, yaw: P.yaw, s: 1, climb: !!t.climb, id });
    } else {
      decks.push({ shape: 'grid', x, z, yaw: P.yaw, y: P.y, x0: -hx, z0: -hz, cell: C.cell, nx: t.nx, nz: t.nz, top: metres(0), bot: metres(n), id });
    }
  }
  (C.ramps || []).forEach((r, i) => decks.push({ shape: 'path', width: r.width, id: `${meta.id}:ramp:${i}`,
    points: r.points.map(([x, z, y]) => ({ x: P.at[0] + x * c + z * s, y: P.y + y, z: P.at[1] - x * s + z * c })) }));
  return { mounds, decks };
}

// ---- drawing ----------------------------------------------------------------------------------------------------

const VERT_PARS = /* glsl */`
attribute vec4 aCol;
attribute vec2 aUv;
uniform float uUvRange;
varying vec4 vCol;
varying vec2 vUv;
varying vec3 vWPos;
varying vec2 vWXZ;
`;
const VERT_MAIN = /* glsl */`
vCol = aCol; vUv = aUv * uUvRange;
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWXZ = vWPos.xz;
`;
const FRAG_PARS = /* glsl */`
uniform mediump sampler2DArray tCol;
uniform mediump sampler2DArray tNor;
${HORIZON_GLSL}
uniform float uScale[8], uNStr[8];
uniform vec3 uMean[2];
uniform vec3 uMacro;           // natural rock's broad variation: its scale against the detail's, how strong, its turn (rad)
uniform float uSunComp, uFill, uGlow, uTime;
uniform vec2 uFlicker;
uniform vec4 uLava;            // the lava's light (linear rgb x strength) and its surface (world y)
uniform float uLavaReach;
varying vec4 vCol;
varying vec2 vUv;
varying vec3 vWPos;
varying vec2 vWXZ;
float mnLayer;
vec2 mnUv;
`;
// colour: the layer's texture, a plain surface's colour, or (glowing) dark - its light is added as emission
const FRAG_COLOR = /* glsl */`
mnLayer = floor(vCol.a * 255.0 + 0.5);
vec3 mnC = pow(vCol.rgb, vec3(2.2));
mnUv = vUv;
if (mnLayer < 7.5) {
  int mnL = int(mnLayer);
  mnUv = vUv * uScale[mnL];
  vec3 mnTex = texture(tCol, vec3(mnUv, mnLayer)).rgb;
  if (mnLayer < 1.5) {
    // natural rock: the same picture larger and turned, its brightness against the layer's mean (a repeat no longer reads as a grid)
    float mnS = sin(uMacro.z), mnK = cos(uMacro.z);
    vec2 mnQ = mat2(mnK, -mnS, mnS, mnK) * (mnUv * uMacro.x) + 0.37;
    vec3 mnM = texture(tCol, vec3(mnQ, mnLayer)).rgb;
    vec3 mnMean = mnLayer < 0.5 ? uMean[0] : uMean[1];
    float mnV = dot(mnM, vec3(0.2126, 0.7152, 0.0722)) / max(dot(mnMean, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
    mnTex *= mix(1.0, clamp(mnV, 0.55, 1.6), uMacro.y);
  }
  mnC *= mnTex;
} else if (mnLayer > 254.5) {
  mnC = vec3(0.02);
}
diffuseColor.rgb = mnC;
`;
// relief: the normal layer's (OpenGL convention, as glTF's and Poly Haven's _nor_gl), tangents from the derivatives
// (three.js's own perturbNormal2Arb)
const FRAG_NORMAL = /* glsl */`
if (mnLayer < 7.5) {
  vec3 mnMap = texture(tNor, vec3(mnUv, mnLayer)).xyz * 2.0 - 1.0;
  mnMap.xy *= uNStr[int(mnLayer)];
  vec3 mnQ0 = dFdx(-vViewPosition), mnQ1 = dFdy(-vViewPosition);
  vec2 mnSt0 = dFdx(mnUv), mnSt1 = dFdy(mnUv);
  vec3 mnQ1p = cross(mnQ1, normal), mnQ0p = cross(normal, mnQ0);
  vec3 mnT = mnQ1p * mnSt0.x + mnQ0p * mnSt1.x, mnB = mnQ1p * mnSt0.y + mnQ0p * mnSt1.y;
  float mnDet = max(dot(mnT, mnT), dot(mnB, mnB));
  float mnSc = mnDet == 0.0 ? 0.0 : faceDirection * inversesqrt(mnDet);
  normal = normalize(mnT * (mnMap.x * mnSc) + mnB * (mnMap.y * mnSc) + normal * mnMap.z);
}
`;
// light of its own (a window, the coals), wavering a little; the lava's glow on the rock just over it
const FRAG_EMIT = /* glsl */`
#include <emissivemap_fragment>
if (mnLayer > 254.5) totalEmissiveRadiance += pow(vCol.rgb, vec3(2.2)) * 4.0 * uGlow * (1.0 + uFlicker.x * sin(uTime * uFlicker.y + vWXZ.x * 1.7 + vWXZ.y * 2.3));
{
  float mnH = (vWPos.y - uLava.w) / uLavaReach;
  // (most on what faces down or out over the lava: the normal turned back to the world's axes)
  if (mnH < 1.0) totalEmissiveRadiance += uLava.rgb * diffuseColor.rgb * (1.0 - smoothstep(0.0, 1.0, max(mnH, 0.0))) * clamp(0.6 - (vec4(normal, 0.0) * viewMatrix).y * 0.4, 0.2, 1.0);
}
`;
// the island's large shadows (a mountain's), as its stone takes them (structures.js)
const FRAG_LIGHT = /* glsl */`
{
  float mnShade = mnSky(vWXZ);
  vec3 mnSun = reflectedLight.directDiffuse * uSunComp;
  reflectedLight.directDiffuse = mnSun * mnShade;
  reflectedLight.indirectDiffuse += mnSun * (1.0 - mnShade) * uFill;
}
`;

/** The village's one lit material: `U` its uniforms (shared by every cell). */
function villageMaterial(U) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <map_fragment>', FRAG_COLOR)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_NORMAL}`)
      .replace('#include <emissivemap_fragment>', FRAG_EMIT)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => 'matanui-village-1';
  return mat;
}

/** A cell's mesh at one level, from its quantized arrays (no copies: the arrays are the GPU's). */
function cellMesh(m, material, name) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.position, 3, false));
  if (m.normal) geo.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3, true));
  geo.setAttribute('aUv', new THREE.BufferAttribute(m.uv, 2, true));
  geo.setAttribute('aCol', new THREE.BufferAttribute(m.color, 4, true));
  geo.setIndex(new THREE.BufferAttribute(m.index, 1));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.position.fromArray(m.translation);
  mesh.scale.fromArray(m.scale);
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  mesh.visible = false;
  return mesh;
}

/**
 * @param {object} o
 * @param {object} o.meta village.json
 * @param {Uint8Array} o.glb village.glb
 * @param {Uint8Array} [o.collision] collision.bin (absent: nothing of it is solid)
 * @param {{colour:THREE.Texture, normal:THREE.Texture}} [o.textures] the surfaces' layers (array textures); absent:
 *   flat grey layers (a pack made before its pictures)
 * @param {import('./ground.js').Ground} [o.ground] given the village's solids
 * @param {object} o.cfg CONFIG.matanui.villages
 * @param {{uniforms:object}} [o.horizon] the island's horizon (horizon.js)
 * @param {object} [o.water] the island's water (water.js createWater): with it, the village's lava falls, fires and
 *   smoke move (villageFx.js); without it, none of them is drawn
 * @returns {{group:THREE.Group, id:string, meta:object, cells:object[], stats:object, uniforms:object, fx:object|null,
 *   update:Function, setPerf:Function, dispose:Function}}
 */
export function createVillage(o) {
  const { meta, cfg } = o;
  const P = meta.place, group = new THREE.Group();
  group.name = `village:${meta.id}`;
  group.position.set(P.at[0], P.y, P.at[1]);
  group.rotation.y = P.yaw;
  group.updateMatrixWorld(true);

  // the surfaces' layers (flat ones until a pack has its pictures)
  let own = null;
  let textures = o.textures;
  if (!textures || !textures.colour || !textures.normal) {
    const flat = (r, g, b) => { const t = new THREE.DataArrayTexture(new Uint8Array(Array.from({ length: 8 }, () => [r, g, b, 255]).flat()), 1, 1, 8); t.needsUpdate = true; return t; };
    own = { colour: flat(90, 87, 90), normal: flat(128, 128, 255) };
    own.colour.colorSpace = THREE.SRGBColorSpace;
    textures = own;
  }
  const sky = o.horizon || horizonFallback();
  const names = meta.layerNames, look = cfg.layers || {};
  const scale = new Array(8).fill(1), nstr = new Array(8).fill(cfg.normal ?? 1);
  names.forEach((n, i) => { scale[i] = (meta.layerScale && meta.layerScale[i]) || 1; if (look[n] && look[n].normal !== undefined) nstr[i] = look[n].normal; });
  const mean = (i) => new THREE.Vector3(...((meta.layerMeans && meta.layerMeans[i]) || [0.08, 0.08, 0.08]));
  const lava = cfg.lava || { colour: 0xff5a1a, strength: 0, reach: 1, level: 5 };
  const lc = new THREE.Color(lava.colour).convertSRGBToLinear().multiplyScalar(lava.strength);
  const U = {
    ...sky.uniforms,
    tCol: { value: textures.colour }, tNor: { value: textures.normal },
    uUvRange: { value: meta.uvRange || 1 },
    uScale: { value: scale }, uNStr: { value: nstr }, uMean: { value: [mean(0), mean(1)] },
    uMacro: { value: new THREE.Vector3(cfg.macro[0], cfg.macro[1], cfg.macro[2] ?? 0.6) },
    uSunComp: { value: 1 }, uFill: { value: cfg.fill }, uGlow: { value: cfg.glow }, uTime: { value: 0 },
    uFlicker: { value: new THREE.Vector2(cfg.flicker[0], cfg.flicker[1]) },
    uLava: { value: new THREE.Vector4(lc.r, lc.g, lc.b, lava.level) }, uLavaReach: { value: lava.reach },
  };
  const material = villageMaterial(U);

  // ---- the cells ----
  const meshes = parseVillageGlb(o.glb);
  const cells = meta.cells.map((c) => {
    const lods = c.lods.map((tris, l) => {
      const m = tris ? meshes.get(`${c.name}__lod${l}`) : null;
      if (!m) return null;
      const mesh = cellMesh(m, material, `${meta.id}:${c.name}:${l}`);
      mesh.castShadow = l <= (cfg.shadowLevel ?? 0);
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    });
    return { def: c, lods, level: -1, raw: -1, centre: c.centre || [0, 0, 0], radius: c.radius || 0, lo: c.lo || null, hi: c.hi || null };
  });

  // ---- the cells' groups (`group` a side): at the levels from `groupFrom` on, a group whose cells are all that coarse
  // is one mesh, its cells' own meshes merged (once, here: the levels' points twice on the GPU, its draws a quarter)
  const from = cfg.groupFrom ?? 1, nl = meta.lodFar.length;
  const groups = villageGroups(meta.cells, cfg.group || 1).map((ids) => {
    const members = ids.map((i) => cells[i]);
    const lods = new Array(nl).fill(null), tris = new Array(nl).fill(0);
    if (members.length > 1) {
      for (let l = from; l < nl; l++) {
        const parts = [];
        for (const c of members) {
          const m = c.def.lods[l] ? meshes.get(`${c.def.name}__lod${l}`) : null;
          if (m) { parts.push(m); tris[l] += c.def.lods[l]; }
        }
        if (parts.length < 2) continue;
        const mesh = cellMesh(mergeMeshes(parts), material, `${meta.id}:group:${members[0].def.key}:${l}`);
        mesh.castShadow = l <= (cfg.shadowLevel ?? 0);
        mesh.receiveShadow = true;
        group.add(mesh);
        lods[l] = mesh;
      }
    }
    return { members, lods, tris, level: -1, whole: lods.some(Boolean) };
  });

  // ---- what moves: its lava falls, fires and smoke ----
  const fx = o.water && cfg.fx ? createVillageFx({ meta, falls: meshes.get('lavafalls__lod0'), water: o.water, cfg: cfg.fx, time: U.uTime, group }) : null;

  // ---- what is solid, once ----
  const solid = { mounds: 0, decks: 0 };
  if (o.ground && o.collision) {
    const { mounds, decks } = villageCollision(meta, o.collision);
    for (const m of mounds) o.ground.addMound(m);
    for (const d of decks) o.ground.addDeck(d);
    solid.mounds = mounds.length; solid.decks = decks.length;
  }

  const stats = { cells: cells.length, groups: groups.filter((g) => g.whole).length, drawn: 0, triangles: 0, calls: 0, ...solid, fx: fx ? fx.stats : null };
  // each level's distance (the pack's, x lodScale); the ladder's lod rung brings the changes of level nearer (setPerf),
  // the last level's reach - how far off the village is drawn at all - is kept
  const far0 = meta.lodFar.map((d) => d * (cfg.lodScale || 1)), far = far0.slice();
  const cy = Math.cos(P.yaw), sy = Math.sin(P.yaw);

  /**
   * Follow the viewer: each cell at the level its distance is worth, a group whose cells are all coarse as one mesh.
   * @param {number} dt seconds
   * @param {{x:number, y:number, z:number}} at the viewer
   * @param {number} sunComp what undoes the dimming of the scene's sun (atmosphere.js)
   * @param {number} [night] 0..1: how lit the villages are by the hour (atmosphere.js glow)
   */
  function update(dt, at, sunComp, night = 0) {
    U.uTime.value += dt;
    U.uSunComp.value = sunComp;
    U.uGlow.value = cfg.glow * (1 + (cfg.night || 0) * night);
    // the viewer in the model's frame
    const dx = at.x - P.at[0], dz = at.z - P.at[1], ly = (at.y ?? P.y) - P.y;
    const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
    // each cell's level by its distance (kept while its group is drawn whole: the band's hysteresis holds either way)
    for (const c of cells) c.raw = villageLevel(cellDistance(lx, ly, lz, c), far, c.raw, cfg.hysteresis || 0);
    let drawn = 0, triangles = 0, calls = 0;
    for (const g of groups) {
      let w = g.whole ? groupLevel(g.members, from) : -1;
      if (w >= 0 && !g.lods[w]) w = -1;
      if (w !== g.level) {
        if (g.level >= 0) g.lods[g.level].visible = false;
        if (w >= 0) g.lods[w].visible = true;
        g.level = w;
      }
      if (w >= 0) { calls++; triangles += g.tris[w]; drawn += g.members.length; }
      for (const c of g.members) {
        let l = w >= 0 ? -1 : c.raw;
        while (l >= 0 && !c.lods[l]) l = l + 1 < c.lods.length ? l + 1 : -1;    // (a level the cell has nothing at: the next)
        if (l !== c.level) {
          if (c.level >= 0 && c.lods[c.level]) c.lods[c.level].visible = false;
          if (l >= 0) c.lods[l].visible = true;
          c.level = l;
        }
        if (l >= 0) { drawn++; calls++; triangles += c.def.lods[l]; }
      }
    }
    stats.drawn = drawn; stats.calls = calls; stats.triangles = triangles;
    if (fx) fx.update(at);
  }

  /**
   * The performance ladder's levels (matanui.js setPerf): the cells change to a coarser level at `lod` (0..1) of each
   * level's distance (the last level's reach kept: the village is not lost from far off); what moves keeps `effects`
   * (0..1) of its optional parts.
   * @param {{lod?:number, effects?:number}} levels
   */
  function setPerf(levels) {
    const k = levels && levels.lod > 0 ? Math.min(1, levels.lod) : 1;
    for (let l = 0; l < far.length - 1; l++) far[l] = far0[l] * k;
    if (fx) fx.setPerf(levels);
  }

  function dispose() {
    for (const c of cells) for (const m of c.lods) if (m) m.geometry.dispose();
    for (const g of groups) for (const m of g.lods) if (m) m.geometry.dispose();
    material.dispose();
    if (fx) fx.dispose();
    if (own) { own.colour.dispose(); own.normal.dispose(); }
  }

  return { group, id: meta.id, meta, cells, stats, uniforms: U, material, fx, update, setPerf, dispose };
}
