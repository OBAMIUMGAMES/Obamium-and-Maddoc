/**
 * The open world's ground material (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Ground materials").
 *
 * One material for the whole island. Each triangle of a terrain tile carries the ground materials of its
 * three corners (terrainTiles.js); the shader samples them from one array texture (a layer per material:
 * colour, and a height in alpha) and blends them across the triangle, the higher-standing one winning, so
 * sand runs into grass along the texture's own grain. Steep faces are textured from the side, not from
 * above (no stretched rock).
 *
 * The island also carries its far-view colour (surface.png, one pixel per height sample: the materials' mean
 * colours with the pipeline's slow tint, softened over a few metres; its alpha is the baked sun shadow). Far
 * from the viewer the ground is drawn in that colour alone. Near him the textures are bent toward it: the
 * blend is multiplied by (far-view colour / the mean colour of what was blended), so on average the near
 * ground has exactly the far ground's colour. The 2 m steps of the material grid never show as steps of
 * colour, only as a change of grain, and nothing shifts where the textures give way to the far view.
 *
 * The materials are photographs (MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Terrain mappings"), and a photograph's
 * grain repeats where a drawing's would not show: seen from above, every material is read twice, the second
 * reading turned, scaled and shifted, and a slow noise over the ground (two octaves, `antiTile.noise` m) decides
 * which reading a place shows, the higher-standing grain winning where they meet. Both readings share the
 * material's mean colour, so the blend changes the grain and never the colour (only pixels in the noise's
 * crossover read both).
 *
 * Over that: a bump from the materials' heights near the viewer, and three.js's own lights, shadow map and
 * fog (the material is a MeshLambertMaterial with its colour and normal stages replaced).
 */
import * as THREE from 'three';
import { HORIZON_GLSL, horizonFallback } from './horizon.js';

const VERT_PARS = /* glsl */`
attribute vec3 aMat;
varying vec3 vMat;
varying vec3 vBary;
varying vec3 vWPos;
varying vec3 vWNrm;
`;
const VERT_MAIN = /* glsl */`
vMat = aMat;
int mnCorner = gl_VertexID - (gl_VertexID / 3) * 3;
vBary = vec3(mnCorner == 0 ? 1.0 : 0.0, mnCorner == 1 ? 1.0 : 0.0, mnCorner == 2 ? 1.0 : 0.0);
vWPos = position;   // tiles are built in world space
vWNrm = normal;
`;
const FRAG_PARS = /* glsl */`
uniform mediump sampler2DArray tLayers;
uniform sampler2D tSurface;
uniform vec4 uSurf;      // world x0, z0 of the first sample; 1 / (nx * cell), 1 / (nz * cell)
uniform vec2 uSurfHalf;  // half a pixel
uniform float uTile;     // 1 / metres per texture repeat
uniform float uBump;
uniform float uSunComp;  // undoes the dimming of the scene's sun where the viewer stands in baked shadow (atmosphere.js)
uniform vec3 uMean[MN_LAYERS];   // each material's mean colour (linear)
uniform sampler2D tCanopy;   // the canopy from above, coarse: its colour x its cover (sRGB), its cover
uniform vec4 uCanopy;        // its grid: origin (x, z), 1 / size (x, z)
uniform vec2 uCanopyK;       // how much of the far view under closed canopy is the canopy's colour; how much of the sun the ground under it had lost
uniform vec2 uFar;       // metres from the viewer: where the far-view colour begins to take over, and where it has
uniform float uFill;     // how much of the light still reaches ground in shadow, bounced (0..1)
uniform vec3 uWet;       // the shore the sea has wet: m above the sea it reaches, m below which it is all wet, how much darker
${HORIZON_GLSL}
varying vec3 vMat;
varying vec3 vBary;
varying vec3 vWPos;
varying vec3 vWNrm;
#if MN_HOLES > 0
uniform vec4 uHole[MN_HOLES];      // a cave mouth's opening in the ground: its middle (x, z), cos and sin of its turn
uniform vec3 uHoleBox[MN_HOLES];   // its half sizes across and along, and the height under which the ground is cut away
#endif

#if MN_ANTI
uniform vec4 uAnti;      // 1 / metres of the noise that picks a reading; cos, sin of the second reading's turn; its scale
float mnHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float mnValue(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mnHash(i), mnHash(i + vec2(1.0, 0.0)), f.x), mix(mnHash(i + vec2(0.0, 1.0)), mnHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// one material seen from above: its two readings, mixed where the noise crosses over, the higher grain winning
vec4 mnTop(float id, vec2 uv, vec2 gx, vec2 gy, vec2 uv2, vec2 g2x, vec2 g2y, float k) {
  if (k < 0.01) return textureGrad(tLayers, vec3(uv, id), gx, gy);
  if (k > 0.99) return textureGrad(tLayers, vec3(uv2, id), g2x, g2y);
  vec4 a = textureGrad(tLayers, vec3(uv, id), gx, gy);
  vec4 b = textureGrad(tLayers, vec3(uv2, id), g2x, g2y);
  return mix(a, b, clamp((b.a - a.a) * 1.5 + (k - 0.5) * 3.0 + 0.5, 0.0, 1.0));
}
#endif

vec3 mnPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}
`;
const FRAG_COLOR = /* glsl */`
#if MN_HOLES > 0
// a cave's mouth: the ground inside the porch, below its roof, is not there (structures.js builds what is)
for (int mnH = 0; mnH < MN_HOLES; mnH++) {
  vec2 mnD = vWPos.xz - uHole[mnH].xy;
  vec2 mnL = vec2(mnD.x * uHole[mnH].z - mnD.y * uHole[mnH].w, mnD.x * uHole[mnH].w + mnD.y * uHole[mnH].z);
  if (abs(mnL.x) < uHoleBox[mnH].x && abs(mnL.y) < uHoleBox[mnH].y && vWPos.y < uHoleBox[mnH].z) discard;
}
#endif
vec3 mnN = normalize(vWNrm);
vec4 mnSrf = texture2D(tSurface, (vWPos.xz - uSurf.xy) * uSurf.zw + uSurfHalf);
vec3 mnMacro = pow(mnSrf.rgb, vec3(2.2));                      // the far-view colour (stored as sRGB)
float mnFar = smoothstep(uFar.x, uFar.y, length(vViewPosition));
vec4 mnCol = vec4(mnMacro, 0.5);
if (mnFar < 0.999) {
  vec3 mnIds = floor(vMat + 0.5);
  // steep faces are textured from the side: 0 on the flat .. 1 from about 60 degrees
  float mnSteep = smoothstep(0.30, 0.52, 1.0 - mnN.y);
  vec2 uvT = vWPos.xz * uTile, uvX = vWPos.zy * uTile, uvZ = vWPos.xy * uTile;
  vec2 gTx = dFdx(uvT), gTy = dFdy(uvT), gXx = dFdx(uvX), gXy = dFdy(uvX), gZx = dFdx(uvZ), gZy = dFdy(uvZ);
  float mnSide = smoothstep(0.3, 0.7, abs(mnN.x) / max(abs(mnN.x) + abs(mnN.z), 1e-4));
  bool mnOne = mnIds.x == mnIds.y && mnIds.y == mnIds.z;       // most triangles: one material
  vec4 c0 = vec4(0.0), c1 = vec4(0.0), c2 = vec4(0.0);
  if (mnSteep < 0.999) {
#if MN_ANTI
    vec2 mnQ = vWPos.xz * uAnti.x;
    float mnK = smoothstep(0.36, 0.64, 0.65 * mnValue(mnQ) + 0.35 * mnValue(mnQ * 2.7 + 17.3));
    mat2 mnR = mat2(uAnti.y, uAnti.z, -uAnti.z, uAnti.y) * uAnti.w;
    vec2 uv2 = mnR * uvT + vec2(0.37, 0.61), g2x = mnR * gTx, g2y = mnR * gTy;
    c0 = mnTop(mnIds.x, uvT, gTx, gTy, uv2, g2x, g2y, mnK);
    if (!mnOne) { c1 = mnTop(mnIds.y, uvT, gTx, gTy, uv2, g2x, g2y, mnK); c2 = mnTop(mnIds.z, uvT, gTx, gTy, uv2, g2x, g2y, mnK); }
#else
    c0 = textureGrad(tLayers, vec3(uvT, mnIds.x), gTx, gTy);
    if (!mnOne) { c1 = textureGrad(tLayers, vec3(uvT, mnIds.y), gTx, gTy); c2 = textureGrad(tLayers, vec3(uvT, mnIds.z), gTx, gTy); }
#endif
  }
  if (mnSteep > 0.001) {
    vec4 s0 = mix(textureGrad(tLayers, vec3(uvZ, mnIds.x), gZx, gZy), textureGrad(tLayers, vec3(uvX, mnIds.x), gXx, gXy), mnSide);
    c0 = mix(c0, s0, mnSteep);
    if (!mnOne) {
      vec4 s1 = mix(textureGrad(tLayers, vec3(uvZ, mnIds.y), gZx, gZy), textureGrad(tLayers, vec3(uvX, mnIds.y), gXx, gXy), mnSide);
      vec4 s2 = mix(textureGrad(tLayers, vec3(uvZ, mnIds.z), gZx, gZy), textureGrad(tLayers, vec3(uvX, mnIds.z), gXx, gXy), mnSide);
      c1 = mix(c1, s1, mnSteep); c2 = mix(c2, s2, mnSteep);
    }
  }
  vec4 mnTex = c0;
  vec3 mnMean = uMean[int(mnIds.x)];
  if (!mnOne) {
    // across the triangle: each corner's material by its share, the higher-standing one pushing through
    vec3 wgt = vBary * (0.3 + vec3(c0.a, c1.a, c2.a));
    float top = max(wgt.x, max(wgt.y, wgt.z));
    wgt = max(wgt - top * 0.6, 0.0);
    wgt /= (wgt.x + wgt.y + wgt.z);
    mnTex = c0 * wgt.x + c1 * wgt.y + c2 * wgt.z;
    mnMean = mnMean * wgt.x + uMean[int(mnIds.y)] * wgt.y + uMean[int(mnIds.z)] * wgt.z;
  }
  // the textures, bent to the far-view colour (within reason: a pale neighbour does not bleach rock to chalk)
  vec3 mnNear = mnTex.rgb * clamp(mnMacro / max(mnMean, vec3(0.003)), 0.4, 2.5);
  mnCol = vec4(mix(mnNear, mnMacro, mnFar), mnTex.a);
}
float mnShade = mnSrf.a;
if (mnFar > 0.001) {
  // far away the ground under trees is their canopy, in the open sky's light
  vec4 mnCan = texture2D(tCanopy, (vWPos.xz - uCanopy.xy) * uCanopy.zw);
  mnCol.rgb = mix(mnCol.rgb, pow(mnCan.rgb / max(mnCan.a, 0.004), vec3(2.2)), mnCan.a * uCanopyK.x * mnFar);
  mnShade = mix(mnShade, min(1.0, mnShade / max(1.0 - uCanopyK.y * mnCan.a, 0.25)), mnFar);
}
// the island's horizon: the sun (or the moon) behind a mountain or a wall from here
mnShade *= mnSky(vWPos.xz);
// the shore: sand and rock the sea has wet, under it and up to its reach above it, darker; its edge follows the grain
mnCol.rgb *= 1.0 - uWet.z * (1.0 - smoothstep(uWet.y, uWet.x, vWPos.y + (mnCol.a - 0.5) * 0.3));
diffuseColor.rgb = mnCol.rgb;
float mnHeight = mnCol.a;
`;
const FRAG_NORMAL = /* glsl */`
{
  float mnNear = 1.0 - smoothstep(24.0, 80.0, length(vViewPosition));
  if (mnNear > 0.0) normal = mnPerturb(-vViewPosition, normal, vec2(dFdx(mnHeight), dFdy(mnHeight)) * uBump * mnNear);
}
`;
const FRAG_LIGHT = /* glsl */`
{
  // the island's shadows (the canopy's, the horizon's); what the light lays on the land around still reaches shaded ground, bounced
  vec3 mnSun = reflectedLight.directDiffuse * uSunComp;
  reflectedLight.directDiffuse = mnSun * mnShade;
  reflectedLight.indirectDiffuse += mnSun * (1.0 - mnShade) * uFill;
}
`;

/**
 * @param {object} o
 * @param {THREE.DataArrayTexture} o.layers one layer per ground material: rgb colour, a height
 * @param {THREE.Texture} o.surface the island's far-view colour (rgb, sRGB bytes) and the canopy's shade (a: 1 in the open)
 * @param {{uniforms:object}} [o.horizon] the island's horizon (horizon.js createHorizon, or horizonFallback): its
 *   shaders' uniforms; the light is shaded by it wherever it stands in the sky
 * @param {{nx:number, nz:number, x0:number, z0:number, cell:number}} o.grid the height grid surface.png matches
 * @param {THREE.Vector3[]} o.means each material's mean colour, linear (layerMeans)
 * @param {number} [o.tileMeters] metres per repeat of the material textures
 * @param {number[]} [o.far] metres: where the far-view colour begins to replace the textures, and where it has
 * @param {number} [o.fill] how much of the sun's light reaches ground in baked shadow, bounced (0..1)
 * @param {number[]} [o.wet] the shore the sea has wet (CONFIG.matanui.water.shore): [m above the sea it reaches, m
 *   above it below which it is all wet, how much darker it is (0..1)]; absent: no wet shore
 * @param {{texture:THREE.Texture, grid:{nx:number, nz:number, x0:number, z0:number, cell:number}, cover:number, shade:number}} [o.canopy]
 *   the canopy from above on a coarse grid (colour x cover, cover), how much of the far view it takes and how much
 *   of the sun the ground under it was baked without
 * @param {{noise:number, turn:number, scale:number}} [o.antiTile] the second reading of every material from above:
 *   metres of the noise that chooses between the readings, the second's turn (radians) and scale; absent: one reading
 * @param {{x:number, z:number, hx:number, hz:number, yaw:number, top:number}[]} [o.holes] where the ground is cut
 *   away for a cave's mouth: boxes turned as the layout turns its pieces (structuresData.js placePoint), the
 *   ground inside them gone below `top`
 */
export function createTerrainMaterial(o) {
  const g = o.grid, c = o.canopy, sky = o.horizon || horizonFallback();
  let none = null;
  if (!c) { none = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); none.needsUpdate = true; }
  const uniforms = {
    tCanopy: { value: c ? c.texture : none },
    uCanopy: { value: c ? new THREE.Vector4(c.grid.x0 - c.grid.cell / 2, c.grid.z0 - c.grid.cell / 2, 1 / (c.grid.nx * c.grid.cell), 1 / (c.grid.nz * c.grid.cell)) : new THREE.Vector4(0, 0, 1, 1) },
    uCanopyK: { value: new THREE.Vector2(c ? c.cover : 0, c ? c.shade : 0) },
    tLayers: { value: o.layers },
    tSurface: { value: o.surface },
    uSurf: { value: new THREE.Vector4(g.x0, g.z0, 1 / (g.nx * g.cell), 1 / (g.nz * g.cell)) },
    uSurfHalf: { value: new THREE.Vector2(0.5 / g.nx, 0.5 / g.nz) },
    uTile: { value: 1 / (o.tileMeters || 6) },
    uBump: { value: o.bump ?? 0.55 },
    uSunComp: { value: 1 },
    uMean: { value: o.means },
    uFar: { value: new THREE.Vector2(o.far ? o.far[0] : 150, o.far ? o.far[1] : 320) },
    uFill: { value: o.fill ?? 0.12 },
    uWet: { value: new THREE.Vector3(...(o.wet || [1, 0, 0])) },
  };
  const anti = o.antiTile;
  if (anti) uniforms.uAnti = { value: new THREE.Vector4(1 / anti.noise, Math.cos(anti.turn), Math.sin(anti.turn), anti.scale) };
  const holes = o.holes || [];
  if (holes.length) {
    uniforms.uHole = { value: holes.map((q) => new THREE.Vector4(q.x, q.z, Math.cos(q.yaw || 0), Math.sin(q.yaw || 0))) };
    uniforms.uHoleBox = { value: holes.map((q) => new THREE.Vector3(q.hx, q.hz, q.top)) };
  }
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, sky.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#define MN_LAYERS ${o.means.length}\n#define MN_HOLES ${holes.length}\n#define MN_ANTI ${anti ? 1 : 0}\n${FRAG_PARS}`)
      .replace('#include <map_fragment>', FRAG_COLOR)
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `matanui-terrain-8-${o.means.length}-${holes.length}-${anti ? 1 : 0}`;
  mat.userData.uniforms = uniforms;
  return mat;
}

/**
 * The materials' array texture from raw RGBA layers.
 * @param {Uint8Array} data size * size * 4 * count bytes, layer after layer (sRGB colour, linear height in alpha)
 */
export function layerTexture(data, size, count, anisotropy = 1) {
  const tex = new THREE.DataArrayTexture(data, size, size, count);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * The mean colour of each layer in linear light (what the GPU averages when it shrinks the texture), from every
 * `stride`-th texel each way. Pure.
 * @param {Uint8Array} data layers of size * size RGBA texels, sRGB colour
 * @returns {number[][]} one [r, g, b] per layer, 0..1
 */
export function layerMeans(data, size, count, stride = 4) {
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; lut[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
  const out = [];
  for (let l = 0; l < count; l++) {
    let r = 0, g = 0, b = 0, n = 0;
    const o = l * size * size * 4;
    for (let y = 0; y < size; y += stride) for (let x = 0; x < size; x += stride) {
      const p = o + (y * size + x) * 4;
      r += lut[data[p]]; g += lut[data[p + 1]]; b += lut[data[p + 2]]; n++;
    }
    out.push([r / n, g / n, b / n]);
  }
  return out;
}

/**
 * Stand-in material layers: each material's mean colour broken by tiling value noise (used until the baked
 * textures are loaded, and by tests of the pipeline's plumbing).
 * @param {{color:number[]}[]} materials
 */
export function placeholderLayers(materials, size = 128) {
  const data = new Uint8Array(size * size * 4 * materials.length);
  const lattice = (seed, n) => { const a = new Float32Array(n * n); let s = seed * 2654435761 >>> 0; for (let i = 0; i < a.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; a[i] = s / 4294967296; } return a; };
  const sample = (L, n, u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), tx = x - i, ty = y - j;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = L[(j % n) * n + (i % n)], b = L[(j % n) * n + ((i + 1) % n)], c = L[((j + 1) % n) * n + (i % n)], d = L[((j + 1) % n) * n + ((i + 1) % n)];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  materials.forEach((m, layer) => {
    const A = lattice(layer * 7 + 1, 4), B = lattice(layer * 7 + 2, 12), C = lattice(layer * 7 + 3, 40);
    const o = layer * size * size * 4;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = sample(A, 4, u, v) * 0.5 + sample(B, 12, u, v) * 0.32 + sample(C, 40, u, v) * 0.18;
      const k = 0.78 + n * 0.44, p = o + (y * size + x) * 4;
      data[p] = Math.min(255, m.color[0] * k); data[p + 1] = Math.min(255, m.color[1] * k); data[p + 2] = Math.min(255, m.color[2] * k);
      data[p + 3] = Math.round(n * 255);
    }
  });
  return { data, size, count: materials.length };
}
