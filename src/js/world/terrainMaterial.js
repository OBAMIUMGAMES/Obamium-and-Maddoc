/**
 * The open world's ground material (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Ground materials").
 *
 * One material for the whole island. Each triangle of a terrain tile carries the ground materials of its
 * three corners (terrainTiles.js); the shader samples them from one array texture (a layer per material:
 * colour, and a height in alpha) and blends them across the triangle, the higher-standing one winning, so
 * sand runs into grass along the texture's own grain. Steep faces are textured from the side, not from
 * above (no stretched rock). Over that: the island's baked tint and its baked sun shadow (surface.png, one
 * pixel per height sample), a bump from the materials' heights near the viewer, and three.js's own lights,
 * shadow map and fog (the material is a MeshLambertMaterial with its colour and normal stages replaced).
 */
import * as THREE from 'three';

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
varying vec3 vMat;
varying vec3 vBary;
varying vec3 vWPos;
varying vec3 vWNrm;

vec3 mnPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}
`;
const FRAG_COLOR = /* glsl */`
vec3 mnN = normalize(vWNrm);
vec3 mnIds = floor(vMat + 0.5);
// steep faces are textured from the side: 0 on the flat .. 1 from about 60 degrees
float mnSteep = smoothstep(0.30, 0.52, 1.0 - mnN.y);
vec2 uvT = vWPos.xz * uTile, uvX = vWPos.zy * uTile, uvZ = vWPos.xy * uTile;
vec2 gTx = dFdx(uvT), gTy = dFdy(uvT), gXx = dFdx(uvX), gXy = dFdy(uvX), gZx = dFdx(uvZ), gZy = dFdy(uvZ);
float mnSide = smoothstep(0.3, 0.7, abs(mnN.x) / max(abs(mnN.x) + abs(mnN.z), 1e-4));
bool mnOne = mnIds.x == mnIds.y && mnIds.y == mnIds.z;       // most triangles: one material
vec4 c0 = vec4(0.0), c1 = vec4(0.0), c2 = vec4(0.0);
if (mnSteep < 0.999) {
  c0 = textureGrad(tLayers, vec3(uvT, mnIds.x), gTx, gTy);
  if (!mnOne) { c1 = textureGrad(tLayers, vec3(uvT, mnIds.y), gTx, gTy); c2 = textureGrad(tLayers, vec3(uvT, mnIds.z), gTx, gTy); }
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
vec4 mnCol = c0;
if (!mnOne) {
  // across the triangle: each corner's material by its share, the higher-standing one pushing through
  vec3 wgt = vBary * (0.3 + vec3(c0.a, c1.a, c2.a));
  float top = max(wgt.x, max(wgt.y, wgt.z));
  wgt = max(wgt - top * 0.6, 0.0);
  wgt /= (wgt.x + wgt.y + wgt.z);
  mnCol = c0 * wgt.x + c1 * wgt.y + c2 * wgt.z;
}
vec4 mnSrf = texture2D(tSurface, (vWPos.xz - uSurf.xy) * uSurf.zw + uSurfHalf);
diffuseColor.rgb = mnCol.rgb * mnSrf.rgb * 2.0;
float mnShade = mnSrf.a;
float mnHeight = mnCol.a;
`;
const FRAG_NORMAL = /* glsl */`
{
  float mnNear = 1.0 - smoothstep(24.0, 80.0, length(vViewPosition));
  if (mnNear > 0.0) normal = mnPerturb(-vViewPosition, normal, vec2(dFdx(mnHeight), dFdy(mnHeight)) * uBump * mnNear);
}
`;
const FRAG_LIGHT = /* glsl */`
reflectedLight.directDiffuse *= mnShade * uSunComp;            // the island's own baked shadow
reflectedLight.indirectDiffuse *= 0.82 + 0.18 * mnShade;
`;

/**
 * @param {object} o
 * @param {THREE.DataArrayTexture} o.layers one layer per ground material: rgb colour, a height
 * @param {THREE.Texture} o.surface the island's tint (rgb, neutral 0.5) and baked sun visibility (a)
 * @param {{nx:number, nz:number, x0:number, z0:number, cell:number}} o.grid the height grid surface.png matches
 * @param {number} [o.tileMeters] metres per repeat of the material textures
 */
export function createTerrainMaterial(o) {
  const g = o.grid;
  const uniforms = {
    tLayers: { value: o.layers },
    tSurface: { value: o.surface },
    uSurf: { value: new THREE.Vector4(g.x0, g.z0, 1 / (g.nx * g.cell), 1 / (g.nz * g.cell)) },
    uSurfHalf: { value: new THREE.Vector2(0.5 / g.nx, 0.5 / g.nz) },
    uTile: { value: 1 / (o.tileMeters || 6) },
    uBump: { value: o.bump ?? 0.55 },
    uSunComp: { value: 1 },
  };
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <map_fragment>', FRAG_COLOR)
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => 'matanui-terrain-2';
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
