/**
 * The open world's ground material (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Ground materials"; the corrective
 * pass's terrain section: production/env-overhaul/corrective/terrain.md).
 *
 * One material for the whole island. Each triangle of a terrain tile carries the ground materials of its
 * three corners (terrainTiles.js); the shader samples them from one array texture (a layer per material:
 * colour, and a height in alpha) and blends them across the triangle, the higher-standing one winning, so
 * sand runs into grass along the texture's own grain. Steep faces are textured from the side, not from
 * above (no stretched rock).
 *
 * The island also carries its far-view colour (surface.png, one pixel per height sample: the materials' mean
 * colours with the pipeline's slow tint, softened over a few metres; its alpha is the baked sun shadow). The
 * textures are bent toward it: the blend is multiplied by (far-view colour / the mean colour of what was blended),
 * so on average the near ground has exactly the far ground's colour; the 2 m steps of the material grid never show
 * as steps of colour, only as a change of grain, and nothing shifts where the textures give way to the far view.
 * The bend is held to a range of brightness and a much narrower range of hue (`look.bend`, groundBend): the far-view
 * colour is softened and the textures' blend is sharp, so beside every border between two unlike materials an
 * unbounded ratio tinted one side blue and the other yellow (the terrain overhaul's "outlines").
 *
 * Each material is read at its own true size (island.json `tile`: metres one repeat of its photograph covers; the
 * world is 1 m to the unit), and three scales of detail are laid over one another: the photograph's own grain (the
 * micro scale, faded out between `look.detail` m), a medium layer of 2-60 m forms read near and far (`look.medium`:
 * the sheet's medium slot, one reading turned off the world's axes and moved about by the slow variation's broad
 * octave, so its 60 m repeat never lines up: 0.29 read it twice, turned against each other), and the far-view colour
 * with the land's slow variation (the macro scale). The texture sheet is mipmapped and read trilinearly, with up to
 * `anisotropy` samples at a slant (terrain config; lower it on a phone that struggles).
 *
 * What keeps the photographs from reading as tiles (`antiTile`, `look`):
 *  - the photographs are kept from repeating in one of two ways (`antiTile.mode`). 'patch', the game's: the ground is
 *    split into patches about `antiTile.cell` m across, the cells of a triangular lattice turned `lean` off the world's
 *    axes, moved about by the slow variation (`wander`) and weighted unequally (`unequal`), so they are polygons of
 *    unequal size whose rows never line up; each patch reads every material shifted, scaled and turned anywhere on
 *    the circle by its own hashed numbers, and where two patches meet their readings are mixed over a seam about a
 *    metre wide (`seam`), the higher grain winning. One reading a pixel inside a patch, two near a border (about
 *    28% of the ground). (0.29 split the ground into 4 bands of one noise with 4-5 readings for the whole island,
 *    turned -34, +8, -18, +24 degrees in turn and meeting along a narrow seam: on the 1 m ash the owner's S24 showed
 *    diamonds and chevrons - production/perf-overhaul/phase3-terrain.md. 0.27-0.28 used 13 m patches in 8 bands.)
 *    'hex', the alternative, measured and kept for a device with room for it (three readings a pixel: on the
 *    software renderer the whole frame takes 40-95% longer than with patches, design/mata-nui/
 *    MATA_NUI_GEOLOGY_OVERHAUL.md): every reading of a material is made on a lattice of triangles a little smaller
 *    than its own repeat (Mikkelsen's hex tiling): each lattice point reads the photograph shifted by its own
 *    random offset and turned by its own small angle, and inside a triangle the three readings meet along the grain
 *    (the higher-standing one wins within a narrow band: no cross-fade blur, no loss of contrast) - near the viewer;
 *    where a texel is smaller than a pixel (`antiTile.even`, in mip levels) they are mixed by the lattice's smooth
 *    shares instead and the contrast given back about the material's mean (`antiTile.keep`). No stretch of
 *    ground repeats its neighbour, so a scan keeps its own broad light and shade and is never evened flat to hide a
 *    grid. The lattice is laid in world space in each material's own repeats: it is the same on both sides of a
 *    terrain tile's edge, at every level of the quadtree. Gradients are given explicitly (textureGrad), so the mip
 *    level is the ground's, not the jump of an offset. Materials whose pattern must stay whole are read plain
 *    (`antiTile.plain`: the paving), those with a direction are shifted but not turned (`antiTile.straight`: strata,
 *    wind ripples); steep faces, read from the side, are shifted along the face and never turned (strata lie level);
 *  - a material photographed from far above (an aerial scan of 15 m and more: island.json `grain`) is too coarse under
 *    the viewer's feet: within `look.grain` m it takes the fine grain of a close-range material of its own kind;
 *  - with distance the textures are read more blurred (`look.blur`), and between `look.detail` metres their grain
 *    fades into the far-view colour: past that no texture is read at all, and nothing shimmers;
 *  - over everything, near and far alike, the land's slow variation of brightness and colour (`look.vary`: two
 *    octaves of noise), so that no two hillsides are the same flat colour.
 * Steep ground shows its region's rock (`look.rockOf`): none on walkable slopes, more the steeper, all of it past the
 * climbable limit (`look.steep` against CONFIG.matanui.ground), the rock pushing through where it stands higher than
 * the soft ground (snow, sand and grass lie in its cracks); steep ground is banded by strata along the height
 * (`look.strata`). The brightest ground (snow, pale sand) is brought down toward its neighbours (`look.knee`).
 *
 * Over that: a bump from the materials' heights near the viewer, and three.js's own lights, shadow map and
 * fog (the material is a MeshLambertMaterial with its colour and normal stages replaced).
 */
import * as THREE from 'three';
import { HORIZON_GLSL, horizonFallback } from './horizon.js';
import { STYLE_GLSL, STYLE_SHADER_VERSION } from './style.js';
import { CONFIG } from '../config.js';

const VERT_PARS = /* glsl */`
attribute vec3 aMat;
varying vec3 vMat;
varying vec3 vBary;
varying vec3 vWPos;
varying vec3 vWNrm;
`;
// (the cliffs' modules, cliffs.js: a batch's copy, its own place, turn and size; its ground's material where a colour
// would be; and per corner how open it lies, how sharp its edge is, and whether it is the turf over a crest)
const VERT_PARS_CLIFF = /* glsl */`
attribute vec4 aCliff;
uniform float uCliffGround;   // (a landmark of the island's stone: its ground, where a batch's copies each have their own)
varying vec3 vCliff;
`;
const VERT_MAIN_CLIFF = /* glsl */`
#ifdef USE_BATCHING
// (its ground, the ground of the next region's stone near by, and how much of that it shows: 03_export.py cliffs)
vec3 mnOwn = getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
vMat = mnOwn.rgr;
mat4 mnPlace = batchingMatrix;
#else
vec3 mnOwn = vec3(uCliffGround, uCliffGround, 0.0);
vMat = mnOwn.rgr;
mat4 mnPlace = modelMatrix;
#endif
vBary = vec3(1.0 - mnOwn.b, mnOwn.b, 0.0);
vWPos = (mnPlace * vec4(position, 1.0)).xyz;
vWNrm = mat3(mnPlace) * normal;
vCliff = aCliff.xyz;
// (a piece of bare rock - 0.25 on its ground's number, cliffs.js: what lies flat on it is its stone, no ground)
vCliff.z = max(vCliff.z, 0.25 * step(0.1, mnOwn.r - floor(mnOwn.r + 0.05)));
`;
const VERT_MAIN = /* glsl */`
vMat = aMat;
int mnCorner = gl_VertexID - (gl_VertexID / 3) * 3;
vBary = vec3(mnCorner == 0 ? 1.0 : 0.0, mnCorner == 1 ? 1.0 : 0.0, mnCorner == 2 ? 1.0 : 0.0);
vWPos = position;   // tiles are built in world space
vWNrm = normal;
`;
const FRAG_PARS = /* glsl */`
${STYLE_GLSL}
uniform mediump sampler2DArray tLayers;
uniform sampler2D tSurface;
uniform MN_HP vec4 uSurf;      // world x0, z0 of the first sample; 1 / (nx * cell), 1 / (nz * cell)
uniform vec2 uSurfHalf;  // half a pixel
uniform float uTile;     // 1 / metres per texture repeat
uniform float uBump;
uniform float uSunComp;  // undoes the dimming of the scene's sun where the viewer stands in baked shadow (atmosphere.js)
uniform vec3 uMean[MN_LAYERS];   // each material's mean colour (linear)
// each material: its rock (what steep ground of it shows; its own id: itself), how many times its texture repeats in a
// reading's repeat (its true size), its medium detail's channel and amount (materialKeys)
uniform vec4 uMatK[MN_LAYERS];
uniform vec4 uBend;      // the far view's hold on the textures: their brightness's ratio, least and most; their hue's (groundBend)
#if MN_MED >= 0
uniform vec4 uMed;       // the medium detail: 1 / m of its repeat, the cos and sin of its turn off the world's axes, m the slow noise moves it
uniform float uMedK;     // how much its one reading's forms are raised (two readings were read until the performance overhaul)
#endif
#if MN_CLIFF
uniform float uMoss;     // how far a stone's moss is a growth of its own (createTerrainMaterial moss); nought: turf on what lies flat
#endif
uniform vec4 uEdge;      // where rock meets other ground, the edge noise's two octaves: the cos and sin of the first's turn off the world's axes, of the second's
uniform vec3 uEdgeK;     // 1 / m of the first octave, how much finer the second is, the second's share
uniform sampler2D tCanopy;   // the canopy from above, coarse: its colour x its cover (sRGB), its cover
uniform MN_HP vec4 uCanopy;        // its grid: origin (x, z), 1 / size (x, z)
uniform vec2 uCanopyK;       // how much of the far view under closed canopy is the canopy's colour; how much of the sun the ground under it had lost
uniform vec2 uFar;       // metres from the viewer: where the canopy's colour begins to take over the ground under it, and where it has
uniform float uFill;     // how much of the light still reaches ground in shadow, bounced (0..1)
uniform vec3 uWet;       // the shore the sea has wet: m above the sea it reaches, m below which it is all wet, how much darker
uniform vec4 uDetail;    // m from the viewer: the grain begins to fade, it is gone; blur growth per m; m the side readings wander
uniform vec3 uSteep;     // rise over run: rock begins to show, rock covers; how far the slow noise moves that line
uniform vec4 uStrata;    // 1 / m of the strata's bands, their +- brightness, m they wander, m where the finest variation is gone
uniform vec4 uVary;      // the land's slow variation: 1 / m of its noise, +- brightness, +- fullness of colour, +- warmth
uniform vec2 uKnee;      // albedo balance: linear luminance above which ground is brought down, the slope it keeps above it
${HORIZON_GLSL}
varying vec3 vMat;
varying vec3 vBary;
varying MN_HP vec3 vWPos;
varying vec3 vWNrm;
#if MN_HOLES > 0
uniform MN_HP vec4 uHole[MN_HOLES];      // a cave mouth's opening in the ground: its middle (x, z), cos and sin of its turn
uniform MN_HP vec3 uHoleBox[MN_HOLES];   // its half sizes across and along, and the height under which the ground is cut away
#endif

// the place's readings, set once per fragment (the colour stage) and shared by every material it samples
vec2 mnUA, mnGA1, mnGA2, mnUB, mnGB1, mnGB2;   // from above: patch a's reading and patch b's (uv, gradients)
vec2 mnUX, mnGX1, mnGX2, mnUZ, mnGZ1, mnGZ2;   // from the side: square on to the nearest diagonal, and to the nearer of x and z
float mnPick, mnSteep, mnSide;                  // between patch a (0) and b (1); from above (0) .. the side (1); the axis (0) .. the diagonal (1)

float mnHash(MN_HP vec2 p) {
  MN_HP vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 mnHash2(MN_HP vec2 p) {
  MN_HP vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float mnValue(MN_HP vec2 p) {
  MN_HP vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mnHash(i), mnHash(i + vec2(1.0, 0.0)), f.x), mix(mnHash(i + vec2(0.0, 1.0)), mnHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec2 mnValue2(MN_HP vec2 p) {
  MN_HP vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mnHash2(i), mnHash2(i + vec2(1.0, 0.0)), f.x), mix(mnHash2(i + vec2(0.0, 1.0)), mnHash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
float mnValue1(MN_HP float x) {
  MN_HP float i = floor(x), f = fract(x);
  return mix(mnHash(vec2(i, 3.7)), mnHash(vec2(i + 1.0, 3.7)), f * f * (3.0 - 2.0 * f));
}
// where rock meets other ground: two octaves of value noise over the place (its height too: it runs up a face), each
// turned off the world's axes and off the mesh's diagonals (edgeLines). One octave on a lattice turned 45 degrees laid
// the rock's edges along the terrain's own triangles, a 6 m diamond pattern on Ta-Wahi's slopes
float mnEdgeAt(MN_HP vec3 p) {
  MN_HP vec2 a = vec2(uEdge.x * p.x - uEdge.y * p.z, p.y + 0.7 * (uEdge.y * p.x + uEdge.x * p.z)) * uEdgeK.x;
  MN_HP vec2 b = vec2(uEdge.z * p.x - uEdge.w * p.z, p.y + 0.7 * (uEdge.w * p.x + uEdge.z * p.z)) * (uEdgeK.x * uEdgeK.y) + 31.7;
  float n = mnValue(a) * (1.0 - uEdgeK.z) + mnValue(b) * uEdgeK.z;
  // (two octaves summed spread less than one: brought back to one's spread)
  return (n - 0.5) * 2.2 * inversesqrt((1.0 - uEdgeK.z) * (1.0 - uEdgeK.z) + uEdgeK.z * uEdgeK.z);
}
// a texture bent toward the far-view colour: its brightness, and within narrow limits its hue (groundBend)
vec3 mnBendOf(vec3 macro, vec3 mean) {
  const vec3 L = vec3(0.2126, 0.7152, 0.0722);
  float lm = max(dot(macro, L), 0.003), lt = max(dot(mean, L), 0.003);
  vec3 ct = mean / lt;
  vec3 h = clamp((macro / lm) / max(ct, vec3(0.003)), uBend.z, uBend.w);
  return clamp(lm / lt, uBend.x, uBend.y) * h / max(dot(ct * h, L), 0.003);   // (the brightness kept: hue only from h)
}
// a material's medium detail: its channel's weight (MN_MED)
vec4 mnMedOf(float id) {
  vec4 k = uMatK[int(id)];
  return vec4(equal(vec4(k.z), vec4(0.0, 1.0, 2.0, 3.0))) * k.w;
}
// the corners' shares across the triangle, the higher-standing grain pushing through (heights 0..1)
vec3 mnShares(vec3 h) {
  vec3 w = vBary * (0.3 + h);
  float top = max(w.x, max(w.y, w.z));
  w = max(w - top * 0.6, 0.0);
  return w / (w.x + w.y + w.z);
}

#if MN_ANTI >= 1
uniform vec4 uHex;       // (the lattice: the blend band between two readings, of a lattice triangle's shares; how far the higher grain pushes;) m from the viewer where an aerial scan takes a close one's grain fully, and where none of it
// each material: (the lattice: lattice triangles along one of its repeats - 0: read plain -, the tangent of its
// readings' largest turn,) the layer whose grain it takes near the viewer (-1: none), how much of it
uniform vec4 uMatA[MN_LAYERS];
float mnGrainK;          // how much of the close grain this fragment takes (0 past uHex.w)
#endif
#if MN_ANTI == 1
uniform vec4 uAnti;      // 1 / m between the patches' middles; that in the readings' repeats (m / tileMeters); half the blend band; how far the higher grain moves the border
uniform vec4 uAntiQ;     // the patches' lattice: the cos and sin of its turn off the world's axes; how far the slow noise moves it (in patches); how unequal the patches are
uniform float uAntiS;    // each patch's scale +-
#endif
#if MN_ANTI == 1 || MN_ANTI == 3
vec2 mnU0, mnG01, mnG02;   // the plain reading (the paving: antiTile.plain)
vec2 mnSA, mnSB;           // patch a's and b's readings shifted and scaled, not turned (a ground with a direction: antiTile.straight)
float mnKA, mnKB;          // their scales
#endif
#if MN_ANTI == 3
uniform vec4 uVirt;      // 1 / m of the index noise; how many readings it walks through; half the blend band; how far the higher grain moves the border
uniform float uVirtS;    // each reading's scale +-
// one of the virtual readings (stylized: antiTile.virtual): reading i shifted, turned anywhere on the circle and scaled by
// its own hashed numbers (none shared island-wide); a ground with a direction only shifted and scaled (virtualReading)
void mnVirtOf(float i, vec2 uv, vec2 gx, vec2 gy, out vec2 u, out vec2 g1, out vec2 g2, out vec2 su, out float k) {
  vec2 h = mnHash2(vec2(i, 17.3));
  vec2 d = fract(h.yx * vec2(5.731, 3.917) + h * 1.618) * 2.0 - 1.0;
  d *= inversesqrt(max(dot(d, d), 1e-4));
  mat2 r = mat2(d.x, d.y, -d.y, d.x);
  k = 1.0 + (fract(h.x * 9.137 + h.y * 4.271) - 0.5) * 2.0 * uVirtS;
  vec2 o = h * 97.0;
  u = r * uv * k + o; g1 = r * gx * k; g2 = r * gy * k;
  su = uv * k + o;
}
// the two readings a place lies between (Inigo Quilez's virtual texture offsets, technique 3): a smooth noise over the
// place walks through uVirt.y readings; a place takes the reading below its value (a) and the one above (b), and mnPick
// how far between them it lies. Where the noise passes a whole number the two sides read the same reading: no seam
void mnVirtual(vec2 p, vec2 uv, vec2 gx, vec2 gy) {
  float n = mnValue(p * uVirt.x) * 0.62 + mnValue(p * (uVirt.x * 2.3) + 5.3) * 0.38;
  float v = n * uVirt.y, i = floor(v);
  mnPick = v - i;
  mnVirtOf(i, uv, gx, gy, mnUA, mnGA1, mnGA2, mnSA, mnKA);
  if (mnPick > 0.5 - uVirt.z - uVirt.w) mnVirtOf(i + 1.0, uv, gx, gy, mnUB, mnGB1, mnGB2, mnSB, mnKB);
}
#endif
#if MN_ANTI == 1
// one patch's reading from above: its own shift, a whole turn and a scale, all from its lattice point's hash (no two
// patches alike, none shared island-wide; the turn is a unit vector: no sine, no cosine). The reading is turned about the
// point itself, so its numbers stay small and keep their precision far from the world's origin (patchReading)
void mnPatchOf(vec2 v, vec2 h, vec2 uv, vec2 gx, vec2 gy, out vec2 u, out vec2 g1, out vec2 g2, out vec2 su, out float k) {
  vec2 d = fract(h.yx * vec2(5.731, 3.917) + h * 1.618) * 2.0 - 1.0;
  d *= inversesqrt(max(dot(d, d), 1e-4));
  mat2 r = mat2(d.x, d.y, -d.y, d.x);
  k = 1.0 + (fract(h.x * 9.137 + h.y * 4.271) - 0.5) * 2.0 * uAntiS;
  vec2 q = vec2(v.x + 0.5 * v.y, 0.8660254 * v.y);                        // the point, unskewed (lattice units)
  vec2 l = uv - vec2(uAntiQ.x * q.x - uAntiQ.y * q.y, uAntiQ.y * q.x + uAntiQ.x * q.y) * uAnti.y;
  u = r * l * k + h; g1 = r * gx * k; g2 = r * gy * k;
  su = l * k + h;
}
// the two patches a place lies between (patchAt): a triangular lattice of points 1 / uAnti.x m apart, turned off the
// world's axes and moved about by the slow noise; each point owns the ground nearest it, weighted by its own number (so
// the patches are of unequal size); a place takes the nearest point's reading (a) and, near a border, the next one's (b).
// mnPick: where between them it lies (0 deep in a, 0.5 on the border), from the three shares, so that it is continuous
// everywhere but at the one place where three patches meet
void mnPatches(vec2 p, vec2 warp, vec2 uv, vec2 gx, vec2 gy) {
  vec2 q = vec2(uAntiQ.x * p.x + uAntiQ.y * p.y, -uAntiQ.y * p.x + uAntiQ.x * p.y) * uAnti.x + warp * uAntiQ.z;
  vec2 sk = vec2(q.x - 0.57735027 * q.y, 1.15470054 * q.y);
  vec2 b = floor(sk);
  vec3 f = vec3(sk - b, 0.0);
  f.z = 1.0 - f.x - f.y;
  float s = step(0.0, -f.z), s2 = 2.0 * s - 1.0;
  vec3 e = vec3(-f.z * s2, s - f.y * s2, s - f.x * s2);
  vec2 v0 = b + vec2(s), v1 = b + vec2(s, 1.0 - s), v2 = b + vec2(1.0 - s, s);
  vec2 h0 = mnHash2(v0 + 0.37), h1 = mnHash2(v1 + 0.37), h2 = mnHash2(v2 + 0.37);
  e *= 1.0 + (fract(vec3(h0.x, h1.x, h2.x) * 3.71 + vec3(h0.y, h1.y, h2.y) * 6.13) - 0.5) * (2.0 * uAntiQ.w);
  float e1 = max(e.x, max(e.y, e.z)), e3 = min(e.x, min(e.y, e.z)), e2 = e.x + e.y + e.z - e1 - e3;
  bool ax = e.x >= e1, ay = !ax && e.y >= e1;
  vec2 va = ax ? v0 : (ay ? v1 : v2), ha = ax ? h0 : (ay ? h1 : h2);
  bool bx = !ax && e.x >= e2, by = !bx && !ay && e.y >= e2;
  vec2 vb = bx ? v0 : (by ? v1 : v2), hb = bx ? h0 : (by ? h1 : h2);
  mnPick = (e2 - e3) / max(e1 + e2 - 2.0 * e3, 1e-5);
  mnPatchOf(va, ha, uv, gx, gy, mnUA, mnGA1, mnGA2, mnSA, mnKA);
  if (mnPick >= 0.5 - uAnti.z - uAnti.w) mnPatchOf(vb, hb, uv, gx, gy, mnUB, mnGB1, mnGB2, mnSB, mnKB);
}
#endif
#if MN_ANTI == 2
uniform vec4 uHexK;      // a layer's side (px); the mip levels between which the grain stops choosing between readings (from, to); how much of the lost contrast is given back
// one reading of a material on its lattice (hex tiling): three shifted, turned readings, the higher grain winning.
// (One texture call in a loop, not three written out: the whole ground is then a handful of sampling sites, which is
// what a phone's driver - and the software renderer the checks run in - has to compile.)
vec4 mnHex(vec2 uv, vec2 g1, vec2 g2, float id, float cells, float turn) {
  if (cells <= 0.0) return textureGrad(tLayers, vec3(uv, id), g1, g2);
  vec2 q = uv * cells;
  vec2 sk = vec2(q.x - 0.57735027 * q.y, 1.15470054 * q.y);     // the lattice, skewed square
  vec2 b = floor(sk);
  vec3 f = vec3(sk - b, 0.0);
  f.z = 1.0 - f.x - f.y;
  float s = step(0.0, -f.z), s2 = 2.0 * s - 1.0;
  vec3 e = vec3(-f.z * s2, s - f.y * s2, s - f.x * s2);         // the three points' shares (they sum to 1)
  vec4 c[3];
  for (int i = 0; i < 3; i++) {
    vec2 v = b + (i == 0 ? vec2(s) : (i == 1 ? vec2(s, 1.0 - s) : vec2(1.0 - s, s)));
    vec2 o = mnHash2(v + id * 7.31);
    // (a turn by its tangent: no sine, no cosine)
    float t = (fract((o.x + o.y) * 5.37) - 0.5) * (2.0 * turn), n = inversesqrt(1.0 + t * t);
    mat2 r = mat2(n, t * n, -t * n, n);
    c[i] = textureGrad(tLayers, vec3(r * uv + o, id), r * g1, r * g2);
  }
  // near, the three readings meet along the grain: the higher-standing one wins within the band
  vec3 h = e + vec3(c[0].a, c[1].a, c[2].a) * uHex.y;
  h = max(h - (max(h.x, max(h.y, h.z)) - uHex.x), 0.0);
  h /= h.x + h.y + h.z;
  // further off a texel is smaller than a pixel, and a choice made texel by texel between three unrelated readings is
  // made pixel by pixel between three unrelated colours: salt and pepper. There the readings are mixed by the lattice's
  // own smooth shares, and the contrast three averaged readings lose is given back about the material's mean
  // (Heitz and Neyret's variance-preserving blend): nothing is chosen, so nothing flickers
  float lod = 0.5 * log2(max(max(dot(g1, g1), dot(g2, g2)) * uHexK.x * uHexK.x, 1e-8));
  float far = smoothstep(uHexK.y, uHexK.z, lod);
  vec3 w = mix(h, e, far);
  vec4 m = c[0] * w.x + c[1] * w.y + c[2] * w.z;
  vec4 mean = vec4(uMean[int(id)], 0.5);
  return max(mix(m, mean + (m - mean) * inversesqrt(dot(w, w)), far * uHexK.w), 0.0);
}
#endif
#if MN_ANTI == 2
// one material as the slope shows it: from above on gentle ground, from the side on steep (the nearer axis, the nearer diagonal), each
// reading on the material's lattice (at its own true size: the readings are in repeats of uTile, the material's texture
// repeats uMatK.y times in one). From the side u runs along the face and v up: strata lie level, so those readings are
// shifted, never turned.
vec4 mnLayer(float id) {
  float s = uMatK[int(id)].y;
  vec4 a = uMatA[int(id)];
  vec3 share = vec3(1.0 - mnSteep, mnSteep * (1.0 - mnSide), mnSteep * mnSide);
  vec4 c = vec4(0.0);
  for (int p = 0; p < 3; p++) {
    if (share[p] < 0.001) continue;
    vec2 uv = p == 0 ? mnUA : (p == 1 ? mnUZ : mnUX);
    vec2 g1 = p == 0 ? mnGA1 : (p == 1 ? mnGZ1 : mnGX1), g2 = p == 0 ? mnGA2 : (p == 1 ? mnGZ2 : mnGX2);
    c += mnHex(uv * s, g1 * s, g2 * s, id, a.x, p == 0 ? a.y : 0.0) * share[p];
  }
  if (a.z >= 0.0 && mnGrainK * share.x > 0.001) {
    // an aerial scan under the viewer's feet: the fine grain of a close-range material, about its own mean
    float sg = uMatK[int(a.z)].y;
    vec4 g = textureGrad(tLayers, vec3(mnUA * sg, a.z), mnGA1 * sg, mnGA2 * sg);
    float k = a.w * mnGrainK * share.x;
    c.rgb *= mix(vec3(1.0), g.rgb / max(uMean[int(a.z)], vec3(0.004)), k);
    c.a = mix(c.a, g.a, k * 0.7);
  }
  return c;
}
#else
// one material seen from above (each at its own true size: the readings are in repeats of uTile, the material's
// texture repeats uMatK.y times in one)
vec4 mnTopOf(float id) {
  float s = uMatK[int(id)].y;
#if MN_ANTI == 1
  // patch a's reading, and near a border b's too: the higher grain wins within a band, so the two meet along the grain
  // (patchBlend). The paving is read whole; a ground with a direction is shifted and scaled, never turned
  vec2 m = uMatA[int(id)].xy;
  if (m.x <= 0.0) return textureGrad(tLayers, vec3(mnU0 * s, id), mnG01 * s, mnG02 * s);
  bool st = m.y <= 0.0;
  vec4 a = st ? textureGrad(tLayers, vec3(mnSA * s, id), mnG01 * (mnKA * s), mnG02 * (mnKA * s))
              : textureGrad(tLayers, vec3(mnUA * s, id), mnGA1 * s, mnGA2 * s);
  if (mnPick < 0.5 - uAnti.z - uAnti.w) return a;
  vec4 b = st ? textureGrad(tLayers, vec3(mnSB * s, id), mnG01 * (mnKB * s), mnG02 * (mnKB * s))
              : textureGrad(tLayers, vec3(mnUB * s, id), mnGB1 * s, mnGB2 * s);
  return mix(a, b, smoothstep(0.5 - uAnti.z, 0.5 + uAnti.z, mnPick + (b.a - a.a) * uAnti.w));
#elif MN_ANTI == 3
  // reading a, reading b, or near the middle between them both: the higher grain wins within a band (virtualBlend)
  vec2 m = uMatA[int(id)].xy;
  if (m.x <= 0.0) return textureGrad(tLayers, vec3(mnU0 * s, id), mnG01 * s, mnG02 * s);
  bool st = m.y <= 0.0;
  float lo = 0.5 - uVirt.z - uVirt.w, hi = 0.5 + uVirt.z + uVirt.w;
  vec4 a = vec4(0.0), b = vec4(0.0);
  if (mnPick < hi) a = st ? textureGrad(tLayers, vec3(mnSA * s, id), mnG01 * (mnKA * s), mnG02 * (mnKA * s))
                          : textureGrad(tLayers, vec3(mnUA * s, id), mnGA1 * s, mnGA2 * s);
  if (mnPick <= lo) return a;
  b = st ? textureGrad(tLayers, vec3(mnSB * s, id), mnG01 * (mnKB * s), mnG02 * (mnKB * s))
         : textureGrad(tLayers, vec3(mnUB * s, id), mnGB1 * s, mnGB2 * s);
  if (mnPick >= hi) return b;
  return mix(a, b, smoothstep(0.5 - uVirt.z, 0.5 + uVirt.z, mnPick + (b.a - a.a) * uVirt.w));
#else
  return textureGrad(tLayers, vec3(mnUA * s, id), mnGA1 * s, mnGA2 * s);
#endif
}
#if MN_ANTI == 3
// the two readings of a steep face a place lies between, as mnVirtual's from above but only shifted and scaled (its
// strata stay level): read plainly, a rock face repeated every tile - rows of the same crack up Mount Ihu
vec3 mnVA, mnVB;         // each reading's shift, and its scale
float mnVPick;
vec3 mnSideShift(float i) {
  vec2 h = mnHash2(vec2(i, 41.7));
  return vec3(h * 61.0, 1.0 + (fract(h.x * 9.137 + h.y * 4.271) - 0.5) * 3.0 * uVirtS);
}
void mnSideVirtual(vec3 p) {
  vec2 q = p.xz + p.y * vec2(0.7, -0.6);
  float v = (mnValue(q * uVirt.x + 11.7) * 0.62 + mnValue(q * (uVirt.x * 2.3) + 3.9) * 0.38) * uVirt.y, i = floor(v);
  mnVPick = v - i;
  mnVA = mnSideShift(i); mnVB = mnSideShift(i + 1.0);
}
vec4 mnSideRead(vec2 uv, vec2 g1, vec2 g2, float s, float id) {
  float lo = 0.5 - uVirt.z - uVirt.w, hi = 0.5 + uVirt.z + uVirt.w;
  vec4 a = vec4(0.0);
  if (mnVPick < hi) a = textureGrad(tLayers, vec3((uv * mnVA.z + mnVA.xy) * s, id), g1 * (mnVA.z * s), g2 * (mnVA.z * s));
  if (mnVPick <= lo) return a;
  vec4 b = textureGrad(tLayers, vec3((uv * mnVB.z + mnVB.xy) * s, id), g1 * (mnVB.z * s), g2 * (mnVB.z * s));
  if (mnVPick >= hi) return b;
  return mix(a, b, smoothstep(0.5 - uVirt.z, 0.5 + uVirt.z, mnVPick + (b.a - a.a) * uVirt.w));
}
#else
vec4 mnSideRead(vec2 uv, vec2 g1, vec2 g2, float s, float id) { return textureGrad(tLayers, vec3(uv * s, id), g1 * s, g2 * s); }
#endif
// one material seen from the side (u along the face, v up: strata lie level)
vec4 mnSideOf(float id) {
  float s = uMatK[int(id)].y;
  if (mnSide < 0.001) return mnSideRead(mnUZ, mnGZ1, mnGZ2, s, id);
  if (mnSide > 0.999) return mnSideRead(mnUX, mnGX1, mnGX2, s, id);
  return mix(mnSideRead(mnUZ, mnGZ1, mnGZ2, s, id), mnSideRead(mnUX, mnGX1, mnGX2, s, id), mnSide);
}
// one material as the slope shows it
vec4 mnLayer(float id) {
  vec4 c;
  if (mnSteep < 0.001) c = mnTopOf(id);
  else if (mnSteep > 0.999) c = mnSideOf(id);
  else c = mix(mnTopOf(id), mnSideOf(id), mnSteep);
#if MN_ANTI == 1
  // an aerial scan under the viewer's feet: the fine grain of a close-range material, about its own mean
  vec4 a = uMatA[int(id)];
  float k = a.w * mnGrainK * (1.0 - mnSteep);
  if (a.z >= 0.0 && k > 0.001) {
    float sg = uMatK[int(a.z)].y;
    vec4 g = textureGrad(tLayers, vec3(mnUA * sg, a.z), mnGA1 * sg, mnGA2 * sg);
    c.rgb *= mix(vec3(1.0), g.rgb / max(uMean[int(a.z)], vec3(0.004)), k);
    c.a = mix(c.a, g.a, k * 0.7);
  }
#endif
  return c;
}
#endif

#if MN_LITE
// (the low device class) one material as the slope shows it: one reading from above and, on steep ground, one from the
// side (the nearest of eight ways), at explicit mip levels (lt, ls: the caller's, + the material's own scale) - no anti-tiling
// readings, no gradients carried: a few registers. The full path spilled its registers to memory on a Mali-G68
// (malioc: 64-230 load/store cycles a pixel; the Tab S9 FE drew the ground in about 100 ms a frame)
vec4 mnLiteOf(float id, MN_HP vec2 ut, MN_HP vec2 us, float lt, float ls) {
  float s = uMatK[int(id)].y, l = log2(s);
  vec4 c = mnSteep < 0.999 ? textureLod(tLayers, vec3(ut * s, id), lt + l) : vec4(0.0);
  if (mnSteep > 0.001) c = mix(c, textureLod(tLayers, vec3(us * s, id), ls + l), mnSteep);
  return c;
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
#if !MN_CLIFF
// a wall one cell wide (the ground's grid is 3 m): its corners' normals lean half way to the flat ground above and below, so
// the slope they carry across its two triangles ran the grass down it and the sand up it in a row of teeth. There the
// wall's own triangles say how steep it is, and it is rock from foot to crest (not under snow, which lies in such places)
MN_HP vec3 mnFace = cross(dFdx(vWPos), dFdy(vWPos));
mnFace *= mnFace.y < 0.0 ? -1.0 : 1.0;
float mnWall = smoothstep(1.3, 1.9, length(mnFace.xz) / max(mnFace.y, 1e-9)) * (1.0 - dot(vBary, vec3(equal(floor(vMat + 0.5), vec3(MN_SNOW)))));
if (mnWall > 0.001) mnN = normalize(mix(mnN, normalize(mnFace), mnWall));
#endif
float mnDist = length(vViewPosition);
// how level a face lies, whichever way it looks: a cliff's underside (an overhang, the roof of Naho Falls' hollow) is read
// straight on too - read from the side its rock ran out into long streaks
#if MN_CLIFF
#define MN_LEVEL abs(mnN.y)
#define MN_ROCK_LEAN (mnN.y < 0.0 ? smoothstep(0.25, 0.33, 1.0 + mnN.y) : smoothstep(0.1, 0.18, 1.0 - mnN.y))
#else
#define MN_LEVEL mnN.y
#define MN_ROCK_LEAN smoothstep(0.1, 0.18, 1.0 - mnN.y)
#endif
// (how much of its grain the bared rock keeps: all of it on a wall. A slope of 35 to 50 degrees, read from the side like a
// wall, drew the cracks out along itself, longer the gentler - thatch round every headland: there it is worn smooth)
#if MN_CLIFF
#define MN_ROCK_CALM 1.0
#else
#define MN_ROCK_CALM mix(0.3, 1.0, smoothstep(0.30, 0.50, 1.0 - mnN.y))
#endif
#if MN_CLIFF
// (a face stands over the edge between two grounds: its shade and light are read a little before it)
vec4 mnSrf = texture2D(tSurface, (vWPos.xz + mnN.xz * 3.5 - uSurf.xy) * uSurf.zw + uSurfHalf);
// (its ground's own colour, not the map's under it - but for the turf on its crest, which goes over into the ground there)
mnSrf.rgb = mix(pow(mix(uMean[int(vMat.x + 0.5)], uMean[int(vMat.y + 0.5)], vBary.y), vec3(1.0 / 2.2)), mnSrf.rgb, 0.75 * smoothstep(0.35, 0.65, vCliff.z));
#else
vec4 mnSrf = texture2D(tSurface, (vWPos.xz - uSurf.xy) * uSurf.zw + uSurfHalf);
#endif
vec3 mnMacro = pow(mnSrf.rgb, vec3(2.2));                      // the far-view colour (stored as sRGB)
#if MN_STYLE >= 1
mnMacro = mnPaint(mnMacro);                                    // (stylized: graded to the palette, near and far alike - style.js)
#endif
float mnFar = smoothstep(uFar.x, uFar.y, mnDist);
// the land's slow variation, two octaves (x: brightness, y: colour); the finer one is gone where it would be a few pixels
vec2 mnVar1 = (mnValue2(vWPos.xz * uVary.x) - 0.5) * 1.4;
#if MN_LITE
vec2 mnVar = mnVar1;                                           // (the low device class: the broad octave only)
#else
vec2 mnVar = mnVar1 + (mnValue2(vWPos.xz * (uVary.x * 3.1) + 7.7) - 0.5) * (0.7 * (1.0 - smoothstep(uStrata.w * 0.5, uStrata.w, mnDist)));
#endif
// rise over run, and the rock it bares: none on walkable ground, all of it past the climbable limit
float mnSlope = length(mnN.xz) / max(mnN.y, 0.05);
// (snow lies steeper than grass or sand: to about 51 degrees, gone at 61)
float mnSnow = dot(vBary, vec3(equal(floor(vMat + 0.5), vec3(MN_SNOW))));
float mnRockK = smoothstep(uSteep.x, uSteep.y, mnSlope / (1.0 + mnSnow * mix(-0.08, 1.5, smoothstep(MN_SNOWLINE))) - uSteep.z * (0.5 + 0.5 * clamp(mnVar.y, -1.0, 1.0)));
#if MN_CLIFF
mnRockK = max(max(mnRockK, 1.0 - smoothstep(0.22, 0.36, vCliff.x)), max(smoothstep(0.42, 0.62, 1.0 - mnN.y), smoothstep(0.1, 0.2, vCliff.z))) * (1.0 - smoothstep(0.35, 0.65, vCliff.z));   // (the turf over a crest is ground whatever its slope; and where next to no light comes - a cave's floor - it is bare rock)
if (uMoss > 0.0) {
  // an old carving's moss (Naho Falls' mask): not turf on whatever lies flat - it covered every ledge of the mask edge to
  // edge, one side the other's mirror (the owner) - but a growth of its own: cushions where a broad noise has it take, thick
  // where the stone is sheltered, ragged tongues of it creeping down from the ledges, bare stone between
  float mnTake = mnEdgeAt(vWPos * 0.42 + 13.0), mnCreep = mnEdgeAt(vec3(vWPos.x * 1.7, vWPos.y * 0.45, vWPos.z * 1.7) + 5.0);
  float mnGrow = 0.92 * smoothstep(-0.05, 0.9, mnN.y) + 0.62 * mnTake + 0.42 * mnCreep + 0.55 * (0.62 - vCliff.x);
  mnRockK = mix(mnRockK, max(1.0 - smoothstep(0.66, 0.9, mnGrow), 1.0 - smoothstep(0.1, 0.24, vCliff.x)), uMoss);
}
#endif
vec3 mnIds = floor(vMat + 0.5);
bool mnOne = mnIds.x == mnIds.y && mnIds.y == mnIds.z;         // most triangles: one material
// each corner's rock: where two meet (the lava's crust and Ta-Wahi's basalt) they blend smoothly over the triangles
// (rock A: corner x's; rock B: the other one; t: B's share, linear across each triangle, so continuous over its edges)
vec3 mnRocks = vec3(uMatK[int(mnIds.x)].x, uMatK[int(mnIds.y)].x, uMatK[int(mnIds.z)].x);
float mnRockId = mnRocks.x, mnRockB = mnRocks.y != mnRocks.x ? mnRocks.y : mnRocks.z;
float mnWa = vBary.x + (mnRocks.y == mnRockId ? vBary.y : 0.0) + (mnRocks.z == mnRockId ? vBary.z : 0.0);
float mnWb = mnRockB == mnRockId ? 0.0 : (mnRocks.y == mnRockB ? vBary.y : 0.0) + (mnRocks.z == mnRockB ? vBary.z : 0.0);
float mnRockT = mnWb < 0.001 ? 0.0 : mnWb / (mnWa + mnWb);
float mnShow = (mnOne && mnRockId == mnIds.x) ? 0.0 : mnRockK;   // (ground that is its own rock shows nothing through)
// far off: the far-view colour, and where rock shows, the rock's own mean colour under the place's tint
vec3 mnW = mnOne ? vec3(1.0, 0.0, 0.0) : mnShares(vec3(0.5));
vec3 mnMean = uMean[int(mnIds.x)] * mnW.x + uMean[int(mnIds.y)] * mnW.y + uMean[int(mnIds.z)] * mnW.z;
vec3 mnBend = mnBendOf(mnMacro, mnMean);
// where rock meets other ground a 5 m noise places its edge (near: with the grain; far: on the rock's weight itself):
// the slope and the materials change on the 3 m grid, and an edge drawn by them alone is a row of teeth. (Only where
// rock shows: elsewhere it is never used)
float mnEdge = mnShow > 0.001 ? mnEdgeAt(vWPos) : 0.0;
// far off: the noise only inside the edge (none where no rock shows or where it covers all), gone where it would be pixels
float mnFarRock = clamp(mnShow + mnEdge * mnShow * (1.0 - mnShow) * (1.0 - smoothstep(uStrata.w * 0.5, uStrata.w, mnDist)), 0.0, 1.0);
#if MN_STYLE >= 1
vec3 mnRockMean = mix(uMean[int(mnRockId)], uMean[int(mnRockB)], mnRockT);
// (the tint is the ground's own beside its mean; under snow it says nothing of the rock, and beside snow the blurred
// white would light the rock up: a pale fringe and a row of teeth where Mount Ihu's snow country ends)
vec3 mnRockTint = mix(min(mnBend, vec3(1.12)), vec3(1.0), mnSnow);
#if !MN_CLIFF
// (its brightness, hardly its hue: grass at one corner and earth under it in the map made the rock beside it pink)
mnRockTint = mix(vec3(dot(mnRockTint, vec3(0.2126, 0.7152, 0.0722))), mnRockTint, 0.15);
#endif
vec3 mnRockBase = mnPaint(mnRockMean * mnRockTint);               // (the rock's colour far off is also its base near: style.js mnStroke)
vec4 mnCol = vec4(mix(mnMacro, mnRockBase, mnFarRock), 0.5);
#else
vec4 mnCol = vec4(mix(mnMacro, mix(uMean[int(mnRockId)], uMean[int(mnRockB)], mnRockT) * mnBend, mnFarRock), 0.5);
#endif
// how far the materials' own pictures are drawn: whole to uDetail.x and gone by uDetail.y on steep ground, which faces the
// viewer (cliffs, mountainsides); flat ground, seen at a slant, lets go at MN_FLAT of that
float mnReach = mix(MN_FLAT, 1.0, smoothstep(0.18, 0.42, 1.0 - mnN.y));
float mnDetail = 1.0 - smoothstep(uDetail.x * mnReach, uDetail.y * mnReach, mnDist);
// far off a picture is drawn larger (MN_FAR_TILE of its repeats a metre): a few metres' repeat over a whole mountainside
// read as fish scales. The change is a dither by the pixel between 110 and 230 m
MN_HP float mnTile = uTile * (smoothstep(110.0, 230.0, mnDist) > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.998 + 0.001 ? MN_FAR_TILE : 1.0);
#if MN_LITE
if (mnDetail > 0.001) {
  // (the low device class: mnLiteOf - the corners' materials and the rock written out, no loop, no array)
  float mnBlur = 1.0 + max(mnDist - uDetail.x, 0.0) * uDetail.z;
#if MN_STYLE >= 1
  mnBlur *= uStyP.x;
#endif
  // the mip levels from the place's own footprint (metres a pixel, from above and in full): the longer axis less one
  // level at most, so grazing ground stays sharp without anisotropic reads
  MN_HP vec3 mnPx = dFdx(vWPos), mnPy = dFdy(vWPos);
  float mnK = log2(float(textureSize(tLayers, 0).x) * mnTile * mnBlur);
  MN_HP float mnTa = dot(mnPx.xz, mnPx.xz), mnTb = dot(mnPy.xz, mnPy.xz), mnSa = dot(mnPx, mnPx), mnSb = dot(mnPy, mnPy);
  float mnLt = mnK + max(0.5 * log2(max(min(mnTa, mnTb), 1e-10)), 0.5 * log2(max(max(mnTa, mnTb), 1e-10)) - 1.0);
  float mnLs = mnK + max(0.5 * log2(max(min(mnSa, mnSb), 1e-10)), 0.5 * log2(max(max(mnSa, mnSb), 1e-10)) - 1.0);
  vec2 mnWarp = mnVar * (uDetail.w * mnTile);
  MN_HP vec2 mnUT = vWPos.xz * mnTile;
  // (square on to the nearest of eight ways, as the full path)
  MN_HP vec2 mnAn = abs(mnN.xz);
  MN_HP vec2 mnUS = (min(mnAn.x, mnAn.y) > 0.414 * max(mnAn.x, mnAn.y) ? vec2((vWPos.x + (mnN.x * mnN.z < 0.0 ? 1.0 : -1.0) * vWPos.z) * 0.70710678, vWPos.y)
    : (mnAn.x > mnAn.y ? vWPos.zy : vWPos.xy)) * mnTile + vec2(mnWarp.x, mnWarp.y * 0.5);
  mnSteep = smoothstep(0.25, 0.33, 1.0 - MN_LEVEL);
  vec4 mnTex = mnShow < 0.999 ? mnLiteOf(mnIds.x, mnUT, mnUS, mnLt, mnLs) : vec4(0.0);
  vec3 mnMeanN = mnMean;
  if (mnShow < 0.999 && !mnOne) {
    vec4 mnL1 = mnLiteOf(mnIds.y, mnUT, mnUS, mnLt, mnLs), mnL2 = mnLiteOf(mnIds.z, mnUT, mnUS, mnLt, mnLs);
    vec3 wgt = mnShares(vec3(mnTex.a, mnL1.a, mnL2.a));
    mnTex = mnTex * wgt.x + mnL1 * wgt.y + mnL2 * wgt.z;
    mnMeanN = uMean[int(mnIds.x)] * wgt.x + uMean[int(mnIds.y)] * wgt.y + uMean[int(mnIds.z)] * wgt.z;
  }
  vec3 mnBendN = mnBendOf(mnMacro, mnMeanN);
#if MN_STYLE >= 1
  const vec3 mnLw = vec3(0.2126, 0.7152, 0.0722);
  vec4 mnNear = vec4(mnStroke(mnPaint(mnMeanN * mnBendN), dot(mnTex.rgb, mnLw) / max(dot(mnMeanN, mnLw), 0.004)), mnTex.a);
#else
  vec4 mnNear = vec4(mnTex.rgb * mnBendN, mnTex.a);
#endif
  if (mnShow > 0.001) {
    float mnSteepG = mnSteep;
    mnSteep = MN_ROCK_LEAN;                // (bared rock from the side as soon as the ground tilts: the full path)
    vec4 mnR = mnLiteOf(mnRockT < 0.999 ? mnRockId : mnRockB, mnUT, mnUS, mnLt, mnLs);
    mnSteep = mnSteepG;
    float mnRk = mnShow > 0.999 ? 1.0 : smoothstep(-0.15, 0.15, (mnR.a - mnTex.a) * 0.5 + mnEdge + (mnShow - 0.5) * 3.4);
#if MN_STYLE >= 1
    mnNear = mix(mnNear, vec4(mnStroke(mnRockBase, 1.0 + (dot(mnR.rgb, mnLw) / max(dot(mnRockMean, mnLw), 0.004) - 1.0) * MN_ROCK_CALM), mnR.a), mnRk);
#else
    mnNear = mix(mnNear, vec4(mnR.rgb * mnBendN, mnR.a), mnRk);
#endif
  }
  mnCol = mix(mnCol, mnNear, mnDetail);
}
#else
if (mnDetail > 0.001) {
  // past the first metres the textures are read more blurred with distance: their grain fades and never shimmers
  float mnBlur = 1.0 + max(mnDist - uDetail.x, 0.0) * uDetail.z;
#if MN_STYLE >= 1
  mnBlur *= uStyP.x;      // (stylized: read softer - no photographic grain, only the forms)
#endif
  vec2 uvT = vWPos.xz * mnTile;
  vec2 gTx = dFdx(vWPos.xz) * (mnTile * mnBlur), gTy = dFdy(vWPos.xz) * (mnTile * mnBlur);
  // from the side: the slow noise moves the readings a little (no two repeats alike; the strata undulate)
  vec2 mnWarp = mnVar * (uDetail.w * mnTile);
  // (a face is read square on to the nearest of eight ways, not of four: read along x or z alone, a face between the two
  // stretched its rock by two fifths and drew the cracks slanting across it, one way and the other as it turned - the
  // Mangai's walls were combed like hair)
  bool mnOnX = abs(mnN.x) > abs(mnN.z);
  float mnTurn = mnN.x * mnN.z < 0.0 ? 1.0 : -1.0;
  MN_HP vec3 mnPx = dFdx(vWPos), mnPy = dFdy(vWPos);
  mnUX = vec2((vWPos.x + mnTurn * vWPos.z) * 0.70710678, vWPos.y) * mnTile + vec2(mnWarp.x, mnWarp.y * 0.5);
  mnUZ = (mnOnX ? vWPos.zy : vWPos.xy) * mnTile + vec2(mnWarp.x, mnWarp.y * 0.5);
  mnGX1 = vec2((mnPx.x + mnTurn * mnPx.z) * 0.70710678, mnPx.y) * (mnTile * mnBlur); mnGX2 = vec2((mnPy.x + mnTurn * mnPy.z) * 0.70710678, mnPy.y) * (mnTile * mnBlur);
  mnGZ1 = (mnOnX ? mnPx.zy : mnPx.xy) * (mnTile * mnBlur); mnGZ2 = (mnOnX ? mnPy.zy : mnPy.xy) * (mnTile * mnBlur);
#if MN_ANTI == 1
  // from above: the patch this place belongs to (a), the next one (b), and where between them it lies
  mnU0 = uvT; mnG01 = gTx; mnG02 = gTy;
  mnPatches(vWPos.xz, mnVar, uvT, gTx, gTy);
#elif MN_ANTI == 3
  // from above: the two virtual readings this place lies between (stylized)
  mnU0 = uvT; mnG01 = gTx; mnG02 = gTy;
  mnVirtual(vWPos.xz, uvT, gTx, gTy);
  mnSideVirtual(vWPos);
#else
  mnUA = uvT; mnGA1 = gTx; mnGA2 = gTy; mnPick = 0.0;
#endif
#if MN_ANTI >= 1
  mnGrainK = 1.0 - smoothstep(uHex.z, uHex.w, mnDist);
#endif
  // from above on gentle ground, from the side on steep (the turn between them about 45 degrees)
  mnSteep = smoothstep(0.25, 0.33, 1.0 - MN_LEVEL);
  mnSide = smoothstep(0.32, 0.52, min(abs(mnN.x), abs(mnN.z)) / max(max(abs(mnN.x), abs(mnN.z)), 1e-4));
  // what this fragment reads: its three corners' materials (one, where they are the same) and the rock or two rocks
  // its slope bares - one call of mnLayer in a loop (see mnHex: a handful of sampling sites in the whole program)
  float mnSteepG = mnSteep, mnSteepR = MN_ROCK_LEAN;
  vec4 mnL[5];
  vec3 mnIdsA = mnIds;
  // (the low device class: where two rocks meet, the nearer one alone - no fifth reading)
  bool mnRock2 = MN_LITE == 0 && mnShow > 0.001 && mnRockT > 0.001 && mnRockT < 0.999;
  for (int i = 0; i < 5; i++) {
    bool want = i == 0 ? mnShow < 0.999 : (i < 3 ? (mnShow < 0.999 && !mnOne) : (i == 3 ? mnShow > 0.001 : mnRock2));
    if (!want) { mnL[i] = vec4(0.0); continue; }
    // (bared rock from the side as soon as the ground tilts: its cracks run down the slope - read from above they ran
    // one way over the whole island, and swirled where a round hill's slope turned past them)
    mnSteep = i < 3 ? mnSteepG : mnSteepR;
    mnL[i] = mnLayer(i < 3 ? mnIdsA[i] : (i == 3 ? (mnRockT < 0.999 ? mnRockId : mnRockB) : mnRockB));
  }
  mnSteep = mnSteepG;
  vec4 mnTex = mnL[0];
  vec3 mnMeanN = mnMean;
  if (mnShow < 0.999 && !mnOne) {
    // across the triangle: each corner's material by its share, the higher-standing one pushing through
    vec3 wgt = mnShares(vec3(mnL[0].a, mnL[1].a, mnL[2].a));
    mnTex = mnL[0] * wgt.x + mnL[1] * wgt.y + mnL[2] * wgt.z;
    mnMeanN = uMean[int(mnIds.x)] * wgt.x + uMean[int(mnIds.y)] * wgt.y + uMean[int(mnIds.z)] * wgt.z;
  }
  // the textures, bent to the far-view colour: its brightness, and its hue only a little (no outline along a border;
  // a pale neighbour does not bleach rock to chalk)
  vec3 mnBendN = mnBendOf(mnMacro, mnMeanN);
#if MN_STYLE >= 1
  // (stylized: the materials' means as the far view bends them, painted, in two soft tones about the texture's brightness
  // against its mean - the colour from the painted palette and the map, the textures giving only light and shade)
  const vec3 mnLw = vec3(0.2126, 0.7152, 0.0722);
  vec4 mnNear = vec4(mnStroke(mnPaint(mnMeanN * mnBendN), dot(mnTex.rgb, mnLw) / max(dot(mnMeanN, mnLw), 0.004)), mnTex.a);
#else
  vec4 mnNear = vec4(mnTex.rgb * mnBendN, mnTex.a);
#endif
  if (mnShow > 0.001) {
    // the rock pushes through where it stands higher than the ground, the more the steeper: soft ground fills its cracks;
    // the edge noise (mnEdge) decides where its edges run, the grain only how they fray. (Weights: at a share of 0 or 1
    // the noise and the grain together cannot pass the edge, so nothing pops where a rock begins to be read or stops.)
    vec4 mnR = mnL[3];
    if (mnRock2) mnR = mix(mnR, mnL[4], smoothstep(-0.15, 0.15, (mnL[4].a - mnR.a) * 0.5 - mnEdge * 0.5 + (mnRockT - 0.5) * 3.4));
    float mnRk = mnShow > 0.999 ? 1.0 : smoothstep(-0.15, 0.15, (mnR.a - mnTex.a) * 0.5 + mnEdge + (mnShow - 0.5) * 3.4);
#if MN_STYLE >= 1
    mnNear = mix(mnNear, vec4(mnStroke(mnRockBase, 1.0 + (dot(mnR.rgb, mnLw) / max(dot(mnRockMean, mnLw), 0.004) - 1.0) * MN_ROCK_CALM), mnR.a), mnRk);
#else
    mnNear = mix(mnNear, vec4(mnR.rgb * mnBendN, mnR.a), mnRk);
#endif
  }
  mnCol = mix(mnCol, mnNear, mnDetail);
}
#endif
#if MN_MED >= 0
{
  // the medium detail: aerial forms of 2-60 m, near and far alike, so the ground past the textures' reach keeps the forms
  // of its rock, grass, sand and snow (weaker on steep faces, which it reads from above)
  // (one reading, turned off the world's axes and moved about by the slow noise's broad octave: no two of its 60 m repeats
  // line up. Two readings, the second larger and turned, were read until the performance overhaul: a texture fetch more on
  // every pixel of ground, near and far - mediumAt)
  MN_HP vec2 mnMp = vWPos.xz + mnVar1 * uMed.w;
  vec4 mnM = (texture(tLayers, vec3(vec2(uMed.y * mnMp.x - uMed.z * mnMp.y, uMed.z * mnMp.x + uMed.y * mnMp.y) * uMed.x, float(MN_MED))) - 0.5) * uMedK;
  vec4 mnMk = mnMedOf(mnIds.x) * mnW.x + mnMedOf(mnIds.y) * mnW.y + mnMedOf(mnIds.z) * mnW.z;
  mnMk = mix(mnMk, mix(mnMedOf(mnRockId), mnMedOf(mnRockB), mnRockT) * MN_ROCK_CALM, mnFarRock);
  mnCol.rgb *= max(1.0 + dot(mnM, mnMk) * (1.0 - 0.6 * smoothstep(0.25, 0.6, 1.0 - mnN.y)), 0.2);
}
#endif
#if MN_CLIFF
// (dark in the clefts and at the foot, the arrises catching the light; in a hollow's depth - Naho Falls' mouth - all but black)
mnCol.rgb *= mix(vec3(1.0), vec3(0.60, 0.70, 0.62), uMoss * (1.0 - mnRockK));      // (moss: deeper than the grass)
mnCol.rgb *= mix(0.06, 1.0, smoothstep(0.0, 0.12, vCliff.x)) * mix(0.40, 1.05, smoothstep(0.12, 0.85, vCliff.x)) * (1.0 + (vCliff.y - 0.5) * 0.55 * (1.0 - vCliff.z));
#endif
// strata: bands along the height on steep ground, wandering up and down with the slow noise (the fine ones fade far off)
MN_HP float mnBy = (vWPos.y + mnVar.x * uStrata.z) * uStrata.x;
float mnBand = smoothstep(0.15, 0.85, mnValue1(mnBy)) - 0.5
#if MN_LITE == 0
  + (smoothstep(0.15, 0.85, mnValue1(mnBy * 2.7 + 3.1)) - 0.5) * (0.6 * (1.0 - smoothstep(uStrata.w * 0.5, uStrata.w, mnDist)))
#endif
  ;
mnCol.rgb *= 1.0 + mnBand * uStrata.y * smoothstep(0.3, 0.8, mnRockK);   // (on rock: none on the grass of a gentle slope)
// the slow variation: brighter or darker; warmer and fuller, or cooler and paler
float mnLum = dot(mnCol.rgb, vec3(0.2126, 0.7152, 0.0722));
mnCol.rgb = max(mix(vec3(mnLum), mnCol.rgb, 1.0 + mnVar.y * uVary.z), 0.0) * (1.0 + mnVar.x * uVary.y)
  * vec3(1.0 + mnVar.y * uVary.w, 1.0, 1.0 - mnVar.y * uVary.w);
#if MN_STYLE >= 1
// (stylized: the land's gradient - low ground warmer, high ground cooler, far ground toward the sky's hue: style.js)
mnCol.rgb = mnGradient(mnCol.rgb, vWPos.y, mnDist);
#endif
// albedo balance: the brightest ground (snow, ice, pale sand) brought down toward its neighbours
mnLum = dot(mnCol.rgb, vec3(0.2126, 0.7152, 0.0722));
if (mnLum > uKnee.x) mnCol.rgb *= (uKnee.x + (mnLum - uKnee.x) * uKnee.y) / mnLum;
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
#if MN_LITE
  float mnNear = 1.0 - smoothstep(12.0, 40.0, length(vViewPosition));   // (the low device class: relief nearer only)
#else
  float mnNear = 1.0 - smoothstep(24.0, 80.0, length(vViewPosition));
#endif
#if MN_STYLE >= 1
  mnNear *= uStyC.w;        // (stylized: a softer relief)
#endif
  if (mnNear > 0.0) normal = mnPerturb(-vViewPosition, normal, vec2(dFdx(mnHeight), dFdy(mnHeight)) * uBump * mnNear);
}
`;
const FRAG_LIGHT = /* glsl */`
{
  // the island's shadows (the canopy's, the horizon's); what the light lays on the land around still reaches shaded ground, bounced
#if MN_STYLE >= 3
  mnShade = mix(mnShade, 1.0, uStyL.z);   // (stylized: the canopy's shade softened - light through the gaps)
#endif
  vec3 mnSun = reflectedLight.directDiffuse * uSunComp;
#if MN_STYLE >= 3 && NUM_DIR_LIGHTS > 0
  // (stylized light: the sun wrapped past the terminator - soft forms, no hard black side - style.js)
  float mnNdl = dot(normal, directionalLights[0].direction);
  mnSun += directionalLights[0].color * ((max((mnNdl + uStyL.x) / (1.0 + uStyL.x), 0.0) - max(mnNdl, 0.0)) * uSunComp) * BRDF_Lambert(diffuseColor.rgb);
#endif
  reflectedLight.directDiffuse = mnSun * mnShade;
  reflectedLight.indirectDiffuse += mnSun * (1.0 - mnShade) * uFill;
#if MN_CLIFF && NUM_HEMI_LIGHTS > 0
  // (an underside gets the ground's light alone, and Ga-Wahi's is the green of its grass: a rock's roof looked like turf)
  vec3 mnUnder = hemisphereLights[0].groundColor;
  reflectedLight.indirectDiffuse *= mix(vec3(1.0), dot(mnUnder, vec3(0.2126, 0.7152, 0.0722)) / max(mnUnder, vec3(0.02)), 0.8 * smoothstep(0.1, 0.7, -mnN.y));
#endif
#if MN_STYLE >= 3
  reflectedLight.directDiffuse *= uStySun;          // warm sun, cool shade
  reflectedLight.indirectDiffuse *= uStyShade;
#endif
}
`;

/** The shader's program version: raised whenever the shader's text changes (three.js caches programs by key). */
export const TERRAIN_SHADER_VERSION = 27;

let LITE = false;
// (the low device class) the ground's fragment shader in half precision by default: on a Mali-G68 the full-precision
// shader needed more registers than a thread has and spilled them to memory (malioc: 64-230 load/store cycles a
// pixel; in half precision about 10, and no spilling). What needs metres or texture coordinates stays full precision,
// marked MN_HP: the world position and the readings and noise made from it, the grids' origins - and three's depth
// unpacking and shadow lookups (LITE_HIGHP)
const LITE_PRECISION = 'precision mediump float;\n#define MN_HP highp\n';
const LITE_HIGHP = (inc) => `precision highp float;\n${inc}\nprecision mediump float;`;
/**
 * The low device class's ground shader (perf/deviceClass.js; main.js sets it once before the island is built): the
 * fine octaves of the slow noise and of the strata dropped, one rock where two meet, the relief to 40 m instead of 80.
 * Since 0.39.3 also: half precision but for positions and coordinates (LITE_PRECISION), and each material read once
 * from above and once from the side at explicit mip levels, without the anti-tiling readings (mnLiteOf). The
 * materials, their textures and the palette stay. A compile-time variant (its own program key).
 */
export function setTerrainLite(on) { LITE = !!on; }

/**
 * Each material's rock as the shader reads it (`look.rockOf`: one material id per material). A material without a
 * valid entry (missing, not a whole number, out of range) is its own rock: nothing shows through it. Pure.
 * @param {number[]} [rockOf]
 * @param {number} count how many materials
 * @returns {Float32Array}
 */
export function rockIds(rockOf, count) {
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const r = rockOf ? rockOf[i] : undefined;
    out[i] = Number.isInteger(r) && r >= 0 && r < count ? r : i;
  }
  return out;
}

/**
 * How much of its rock ground of `slope` (rise over run) bares, 0..1: the shader's rule (mnRockK). The slow noise
 * (`v`, -1..1) moves the line toward steeper ground by up to `look.jitter`, never below `look.steep[0]`. Pure.
 * @param {number} slope
 * @param {{steep:number[], jitter?:number}} look
 * @param {number} [v]
 */
export function rockCover(slope, look, v = 0) {
  const [a, b] = look.steep, j = look.jitter || 0;
  const s = slope - j * (0.5 + 0.5 * Math.max(-1, Math.min(1, v)));
  const t = Math.max(0, Math.min(1, (s - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Linear luminance after the albedo balance (the shader's knee): unchanged up to `knee[0]`, above it rising only
 * `knee[1]` as fast. Pure.
 * @param {number} lum
 * @param {number[]} knee
 */
export function albedoKnee(lum, knee) {
  return lum > knee[0] ? knee[0] + (lum - knee[0]) * knee[1] : lum;
}

/**
 * How the shader bends a texture toward the far-view colour (its mnBendOf): its brightness by the far view's over the
 * blend's mean's, within [bend[0], bend[1]]; its hue (each channel's share of the luminance) by the far view's over
 * the mean's, within [bend[2], bend[3]] (then scaled to keep the brightness). The far view is the means softened over a few metres, so along a border it is
 * a mix of both sides: copied channel by channel (the old rule) it painted each side in the other's colour, a yellow
 * line on the snow and a blue one on the sand. Pure.
 * @param {number[]} macro the far-view colour there (linear)
 * @param {number[]} mean the mean colour of what was blended there (linear)
 * @param {number[]} bend look.bend
 * @returns {number[]} the factor per channel
 */
export function groundBend(macro, mean, bend) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lm = Math.max(macro[0] * 0.2126 + macro[1] * 0.7152 + macro[2] * 0.0722, 0.003);
  const lt = Math.max(mean[0] * 0.2126 + mean[1] * 0.7152 + mean[2] * 0.0722, 0.003);
  const k = clamp(lm / lt, bend[0], bend[1]), L = [0.2126, 0.7152, 0.0722];
  const h = [0, 1, 2].map((i) => clamp((macro[i] / lm) / Math.max(mean[i] / lt, 0.003), bend[2], bend[3]));
  const norm = Math.max(h.reduce((sum, v, i) => sum + (mean[i] / lt) * v * L[i], 0), 0.003);
  return h.map((v) => (k * v) / norm);
}

/**
 * Metres one repeat of each material's texture covers (island.json `tile`: 05_textures.py tile_m, a scan's own size);
 * a material without one: `fallback`. Pure.
 * @param {{tile?:number}[]} materials
 * @param {number} fallback
 */
export function materialTiles(materials, fallback) {
  return materials.map((m) => (m && Number.isFinite(m.tile) && m.tile > 0 ? m.tile : fallback));
}

/**
 * Each material's numbers as the shader reads them (uMatK): its rock (rockIds), how many times its texture repeats in
 * `tileMeters` (its true size against the readings', which are made in repeats of `tileMeters`), its medium detail's
 * channel and amount (island.json `med`, times look.medium.amount; none without). Pure.
 * @param {{tile?:number, med?:number[]}[]} materials
 * @param {object} look
 * @param {number} tileMeters
 * @returns {number[][]} [rock, scale, channel, amount] per material
 */
export function materialKeys(materials, look, tileMeters) {
  const n = materials.length, rocks = rockIds(look.rockOf, n), tiles = materialTiles(materials, tileMeters);
  const amount = look.medium ? look.medium.amount ?? 1 : 0;
  return materials.map((m, i) => {
    const med = m && Array.isArray(m.med) && m.med.length === 2 && m.med[0] >= 0 && m.med[0] <= 3 ? m.med : [0, 0];
    return [rocks[i], tileMeters / tiles[i], med[0], med[1] * amount];
  });
}

/**
 * How the ground's textures are kept from repeating (CONFIG.matanui.terrain.antiTile): 2 the lattice of shifted,
 * turned readings (`mode` 'hex'), 1 the patches of 0.27 (`mode` 'patch', or a config without a mode), 0 one plain
 * reading (absent). Pure.
 * @param {{mode?:string}|null} [anti]
 */
export function antiTileMode(anti) {
  if (!anti) return 0;
  return anti.mode === 'hex' ? 2 : anti.mode === 'none' ? 0 : 1;
}

/**
 * Each material's lattice as the shader reads it (uMatA, `mode` 'hex'): [lattice triangles along one repeat of its
 * texture (1 / `size`; 0: read plain, `plain`), the tangent of its readings' largest turn (`turn` radians; 0 for a
 * material with a direction, `straight`), the layer whose fine grain it takes near the viewer (island.json `grain`: a
 * material's name; -1: none), how much of it (`grain`)]. Pure.
 * @param {{name?:string, grain?:string}[]} materials island.json `materials`
 * @param {{size?:number, turn?:number, plain?:number[], straight?:number[], grain?:number}} anti
 * @returns {number[][]}
 */
export function materialLattice(materials, anti) {
  const size = anti.size > 0 ? anti.size : 0.8, tan = Math.tan(Math.max(0, Math.min(1.2, anti.turn || 0)));
  const plain = anti.plain || [], straight = anti.straight || [];
  return materials.map((m, i) => {
    const g = m && m.grain ? materials.findIndex((q) => q && q.name === m.grain) : -1;
    return [plain.includes(i) ? 0 : 1 / size, straight.includes(i) ? 0 : tan, g >= 0 && g !== i ? g : -1, g >= 0 && g !== i ? anti.grain ?? 1 : 0];
  });
}

/**
 * How the three readings of a lattice triangle are mixed (the shader's mnHex, for tests and tools). Near the viewer the
 * higher-standing reading wins within `band`, pushed by `lift` x its height; as the photograph is minified - `lod` its
 * mip level, 0 where a texel is a pixel - that choice gives way, between `even[0]` and `even[1]`, to the lattice's own
 * shares, which no height enters: from `even[1]` on the mix is as smooth as the lattice, and nothing is chosen pixel
 * by pixel. `gain`: by how much the mix's contrast about the material's mean is raised there (three averaged readings
 * lose contrast: 1 for one reading, up to the square root of 3 for three equal ones, times `keep`). Pure.
 * @param {number[]} shares the lattice's three shares (latticeAt), summing to 1
 * @param {number[]} heights the three readings' heights, 0..1
 * @param {number} lod the readings' mip level
 * @param {{band?:number, lift?:number, even?:number[], keep?:number}} anti
 * @returns {{weights:number[], gain:number, far:number}}
 */
export function latticeBlend(shares, heights, lod, anti) {
  const band = anti.band ?? 0.2, lift = anti.lift ?? 0.3, even = anti.even || [-1, 0.5], keep = anti.keep ?? 0.8;
  let h = shares.map((e, i) => e + heights[i] * lift);
  const top = Math.max(...h);
  h = h.map((v) => Math.max(v - (top - band), 0));
  const sum = h[0] + h[1] + h[2];
  const t = Math.min(1, Math.max(0, (lod - even[0]) / (even[1] - even[0]))), far = t * t * (3 - 2 * t);
  const weights = h.map((v, i) => (v / sum) * (1 - far) + shares[i] * far);
  const norm = 1 / Math.sqrt(weights[0] ** 2 + weights[1] ** 2 + weights[2] ** 2);
  return { weights, gain: 1 + (norm - 1) * far * keep, far };
}

/**
 * One place on a material's lattice (the shader's mnHex, for tests and tools): the three lattice points round `u, v`
 * (in the material's repeats) and their shares. The shares are continuous everywhere and sum to 1; on a triangle's
 * edge the far point's share is 0, so both triangles that share the edge blend the same two readings. Pure.
 * @param {number} u
 * @param {number} v
 * @param {number} cells lattice triangles along one repeat
 * @returns {{points:number[][], shares:number[]}}
 */
export function latticeAt(u, v, cells) {
  const qx = u * cells, qy = v * cells;
  const sx = qx - 0.57735027 * qy, sy = 1.15470054 * qy;
  const bx = Math.floor(sx), by = Math.floor(sy);
  const fx = sx - bx, fy = sy - by, fz = 1 - fx - fy;
  const s = -fz >= 0 ? 1 : 0, s2 = 2 * s - 1;
  return { points: [[bx + s, by + s], [bx + s, by + 1 - s], [bx + 1 - s, by + s]], shares: [-fz * s2, s - fy * s2, s - fx * s2] };
}

/**
 * The shader's hash of a lattice point (mnHash2, Dave Hoskins' hash22): two numbers in 0..1. Pure (doubles here, floats
 * on the GPU: the same numbers to about 1e-5 for the lattice's small whole coordinates).
 * @param {number} x
 * @param {number} y
 * @returns {number[]}
 */
export function cellHash(x, y) {
  const fr = (v) => v - Math.floor(v);
  let a = fr(x * 0.1031), b = fr(y * 0.1030), c = fr(x * 0.0973);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return [fr((a + b) * c), fr((a + c) * b)];
}

/**
 * The stylized look's anti-tiling (CONFIG.matanui.terrain.antiTile.virtual; the shader's MN_ANTI 3) with its defaults:
 * `on`, `metres` of the index noise's cells, `count` readings it walks through, `band` half the blend band and `lift` how
 * far the higher grain moves the border (both in units of one step between two readings), `scale` +- of each reading.
 * `virtual: false` turns it off (one plain reading a material, the look before 0.37). Pure.
 * @param {object} anti antiTile
 */
export function virtualConfig(anti) {
  const v = anti && anti.virtual;
  if (v === false || !anti || antiTileMode(anti) === 0) return { on: false, metres: 8, count: 8, band: 0.12, lift: 0.08, scale: 0 };
  const a = v || {};
  return { on: true, metres: a.metres > 0 ? a.metres : 8, count: a.count > 1 ? a.count : 8, band: a.band ?? 0.12, lift: a.lift ?? 0.08, scale: a.scale ?? 0.08 };
}

/**
 * How much of reading b a place takes (the shader's mnTopOf, MN_ANTI 3): none while `pick` (how far from reading a toward
 * b, 0..1) is under 0.5 - band - lift, all of it past 0.5 + band + lift, and between, the one whose grain stands higher
 * (`ha`, `hb`: the two readings' heights 0..1) wins within the band. Pure.
 * @returns {{weight:number, reads:number}} b's share, and how many textures the place reads (1 or 2)
 */
export function virtualBlend(pick, ha, hb, anti) {
  const V = virtualConfig(anti), lo = 0.5 - V.band - V.lift, hi = 0.5 + V.band + V.lift;
  if (pick <= lo) return { weight: 0, reads: 1 };
  if (pick >= hi) return { weight: 1, reads: 1 };
  const t = Math.min(1, Math.max(0, (pick + (hb - ha) * V.lift - (0.5 - V.band)) / (2 * V.band)));
  return { weight: t * t * (3 - 2 * t), reads: 2 };
}

/**
 * One virtual reading (the shader's mnVirtOf): reading `i`'s shift (in repeats), turn (radians, anywhere on the circle)
 * and scale (+-`scale`), from its own hash - no two alike, none shared island-wide. Pure.
 * @param {number} i the reading's number
 * @param {object} anti
 */
export function virtualReading(i, anti) {
  const V = virtualConfig(anti), h = cellHash(i, 17.3), fr = (v) => v - Math.floor(v);
  const dx = fr(h[1] * 5.731 + h[0] * 1.618) * 2 - 1, dy = fr(h[0] * 3.917 + h[1] * 1.618) * 2 - 1;
  return { shift: [h[0] * 97, h[1] * 97], turn: Math.atan2(dy, dx), scale: 1 + (fr(h[0] * 9.137 + h[1] * 4.271) - 0.5) * 2 * V.scale };
}

/**
 * The patches' numbers (CONFIG.matanui.terrain.antiTile, `mode` 'patch') with their defaults: `cell` m between the
 * patches' middles, `lean` radians their lattice is turned off the world's axes, `wander` m the slow noise moves it,
 * `unequal` how much one patch's share of the ground may outweigh its neighbour's (0: a regular honeycomb), `scale` +-
 * of each patch's reading, `seam` [half the blend band, how far the higher grain moves the border] in pick units (patchAt:
 * 0.5 on a border, falling 1 / `cell` per metre away from it). Pure.
 * @param {object} anti
 */
export function patchConfig(anti) {
  const a = anti || {};
  return { cell: a.cell > 0 ? a.cell : 5, lean: a.lean ?? 0.13, wander: a.wander ?? 0, unequal: a.unequal ?? 0, scale: a.scale ?? 0, seam: a.seam || [0.04, 0.04] };
}

/**
 * The two patches a place lies between (the shader's mnPatches, for tests and tools). The patches' middles are a
 * triangular lattice `cell` m apart, turned `lean` off the world's axes and moved by `warp` (the slow noise x `wander`,
 * metres); each lattice point owns the ground nearest it, its share weighted by its own number (`unequal`), so the
 * patches are polygons of unequal size and no two rows line up. `a` is the point whose patch the place is in, `b` the
 * next; `pick` how far toward b (0 deep in a, 0.5 on their border); it is continuous everywhere but at the single
 * place where three patches meet. Pure.
 * @param {number} x world metres
 * @param {number} z world metres
 * @param {object} anti antiTile (patchConfig)
 * @param {number[]} [warp] the slow noise there (mnVar), -1..1 about
 * @returns {{a:number[], b:number[], pick:number, shares:number[], points:number[][]}}
 */
export function patchAt(x, z, anti, warp = [0, 0]) {
  const P = patchConfig(anti), c = Math.cos(P.lean), s = Math.sin(P.lean), w = P.wander / P.cell;
  const qx = (c * x + s * z) / P.cell + warp[0] * w, qy = (-s * x + c * z) / P.cell + warp[1] * w;
  const { points, shares } = latticeAt(qx, qy, 1);
  const e = shares.map((v, i) => { const h = cellHash(points[i][0] + 0.37, points[i][1] + 0.37); const fr = h[0] * 3.71 + h[1] * 6.13; return v * (1 + (fr - Math.floor(fr) - 0.5) * 2 * P.unequal); });
  const order = [0, 1, 2].sort((i, j) => e[j] - e[i] || i - j);
  const [e1, e2, e3] = order.map((i) => e[i]);
  return { a: points[order[0]], b: points[order[1]], pick: (e2 - e3) / Math.max(e1 + e2 - 2 * e3, 1e-5), shares: e, points };
}

/**
 * One patch's reading (the shader's mnPatchOf): from its lattice point's hash, a shift (0..1 of a reading's repeat), a
 * turn anywhere on the circle (the grounds have no direction; a material with one is never turned: antiTile.straight)
 * and a scale within +-`scale`. Pure.
 * @param {number[]} point the lattice point (patchAt's a or b)
 * @param {object} anti
 * @returns {{shift:number[], turn:number, scale:number}}
 */
export function patchReading(point, anti) {
  const P = patchConfig(anti), h = cellHash(point[0] + 0.37, point[1] + 0.37), fr = (v) => v - Math.floor(v);
  const dx = fr(h[1] * 5.731 + h[0] * 1.618) * 2 - 1, dy = fr(h[0] * 3.917 + h[1] * 1.618) * 2 - 1;
  return { shift: h, turn: Math.atan2(dy, dx), scale: 1 + (fr(h[0] * 9.137 + h[1] * 4.271) - 0.5) * 2 * P.scale };
}

/**
 * How much of patch b's reading a place takes (the shader's mnTopOf): none while `pick` is under 0.5 - seam[0] -
 * seam[1] (one texture read there), else the higher-standing grain (`ha`, `hb`: the readings' heights, 0..1) wins within
 * a band of +-seam[0] about a border it moves by up to seam[1]. Symmetric: a and b swapped give the other's share. Pure.
 * @param {number} pick patchAt's pick
 * @param {number} ha
 * @param {number} hb
 * @param {object} anti
 */
export function patchBlend(pick, ha, hb, anti) {
  const [band, lift] = patchConfig(anti).seam;
  if (pick < 0.5 - band - lift) return 0;
  const t = Math.min(1, Math.max(0, (pick + (hb - ha) * lift - (0.5 - band)) / (2 * band)));
  return t * t * (3 - 2 * t);
}

/**
 * The rock's edge noise (CONFIG.matanui.terrain.look.edge) with its defaults: `metres` of the first octave, the two
 * octaves' `turns` off the world's axes (radians), how much `fine`r the second is, its `share`. Pure.
 * @param {object} [edge]
 */
export function edgeNoise(edge) {
  const e = edge || {};
  return { metres: e.metres > 0 ? e.metres : 5, turns: e.turns || [0.4, -0.39], fine: e.fine ?? 2.3, share: e.share ?? 0.35 };
}

/**
 * The directions, on the ground, of the lines of the edge noise's two lattices (mnEdgeAt): degrees 0..90 from the world's
 * x axis (a lattice's lines run two ways, a right angle apart). The terrain's mesh runs at 0 and 45 degrees (its cells
 * and their alternating diagonals: terrainTiles.js); a noise lattice along them lays the rock's edges along the mesh. Pure.
 * @param {object} [edge]
 * @returns {number[]}
 */
export function edgeLines(edge) {
  const { turns } = edgeNoise(edge), deg = (r) => ((((-r * 180) / Math.PI) % 90) + 90) % 90;
  return turns.map(deg);
}

/**
 * The slow variation's broad octave at a place (the shader's mnVar1: value noise over `vary.noise` m, about -0.7..0.7
 * each way): what moves the medium detail's reading about and the patches' lattice. Pure.
 * @param {number} x
 * @param {number} z
 * @param {{noise?:number}} vary look.vary
 * @returns {number[]}
 */
export function slowNoise(x, z, vary) {
  const px = x / ((vary && vary.noise) || 50), pz = z / ((vary && vary.noise) || 50);
  const ix = Math.floor(px), iz = Math.floor(pz);
  let fx = px - ix, fz = pz - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const h00 = cellHash(ix, iz), h10 = cellHash(ix + 1, iz), h01 = cellHash(ix, iz + 1), h11 = cellHash(ix + 1, iz + 1);
  return [0, 1].map((k) => ((h00[k] + (h10[k] - h00[k]) * fx) * (1 - fz) + (h01[k] + (h11[k] - h01[k]) * fx) * fz - 0.5) * 1.4);
}

/**
 * Where the medium detail is read at a place (the shader's one reading, in its repeats): the place moved by the slow
 * noise (`warp`, slowNoise) x `wander` m, turned `turn` off the world's axes, over `metres` a repeat. Pure.
 * @param {number} x
 * @param {number} z
 * @param {number[]} warp
 * @param {{metres:number, turn?:number, wander?:number}} medium look.medium
 * @returns {number[]}
 */
export function mediumAt(x, z, warp, medium) {
  const px = x + warp[0] * (medium.wander || 0), pz = z + warp[1] * (medium.wander || 0);
  const c = Math.cos(medium.turn || 0), s = Math.sin(medium.turn || 0);
  return [(c * px - s * pz) / medium.metres, (s * px + c * pz) / medium.metres];
}

/** The ground's look when the caller gives none: CONFIG.matanui.terrain.look (absent: none of it). */
function configLook() {
  const t = CONFIG.matanui && CONFIG.matanui.terrain;
  return (t && t.look) || {};
}

/**
 * @param {object} o
 * @param {THREE.DataArrayTexture} o.layers one layer per ground material: rgb colour, a height
 * @param {THREE.Texture} o.surface the island's far-view colour (rgb, sRGB bytes) and the canopy's shade (a: 1 in the open)
 * @param {{uniforms:object}} [o.horizon] the island's horizon (horizon.js createHorizon, or horizonFallback): its
 *   shaders' uniforms; the light is shaded by it wherever it stands in the sky
 * @param {{nx:number, nz:number, x0:number, z0:number, cell:number}} o.grid the height grid surface.png matches
 * @param {THREE.Vector3[]} o.means each material's mean colour, linear (layerMeans)
 * @param {{tile?:number, med?:number[]}[]} [o.materials] island.json `materials`: each one's texture size and medium
 *   detail (materialKeys); absent: every texture `tileMeters`, no medium detail
 * @param {number} [o.medium] the array's layer that holds the medium detail (loader.js groundLayers); absent or -1: none
 * @param {number} [o.tileMeters] metres per repeat of the readings (a material's own texture: its `tile`)
 * @param {number[]} [o.far] metres: where the canopy's colour begins to replace the ground under it, and where it has
 * @param {number} [o.fill] how much of the sun's light reaches ground in baked shadow, bounced (0..1)
 * @param {number[]} [o.wet] the shore the sea has wet (CONFIG.matanui.water.shore): [m above the sea it reaches, m
 *   above it below which it is all wet, how much darker it is (0..1)]; absent: no wet shore
 * @param {{texture:THREE.Texture, grid:{nx:number, nz:number, x0:number, z0:number, cell:number}, cover:number, shade:number}} [o.canopy]
 *   the canopy from above on a coarse grid (colour x cover, cover), how much of the far view it takes and how much
 *   of the sun the ground under it was baked without
 * @param {{mode?:string, size?:number, turn?:number, band?:number, lift?:number, plain?:number[], straight?:number[], grain?:number, grainNear?:number[], noise?:number, levels?:number, scale?:number}} [o.antiTile]
 *   how the textures are kept from repeating (CONFIG.matanui.terrain.antiTile; antiTileMode, materialLattice); absent:
 *   one plain reading
 * @param {{register:Function, uniforms:object}} [o.style] the semi-stylized look's switch (style.js createStyle): the
 *   material takes part (MN_STYLE); absent: never stylized
 * @param {boolean|number} [o.cliff] for the cliffs' batches (cliffs.js; true) or a landmark of the island's own stone (its
 *   ground's material id) instead of the terrain's tiles; `share`: the ground's
 *   material's own uniforms, taken as they are
 * @param {object} [o.look] the ground's look (CONFIG.matanui.terrain.look, its default): `detail` [m, m] where the
 *   grain fades, `blur`, `warp`, `steep` [rise over run, rise over run], `jitter`, `rockOf`, `strata`, `vary`, `knee`
 * @param {{x:number, z:number, hx:number, hz:number, yaw:number, top:number}[]} [o.holes] where the ground is cut
 *   away for a cave's mouth: boxes turned as the layout turns its pieces (structuresData.js placePoint), the
 *   ground inside them gone below `top`
 */
export function createTerrainMaterial(o) {
  const g = o.grid, c = o.canopy, sky = o.horizon || horizonFallback();
  const look = o.look || configLook();
  let none = null;
  if (!c) { none = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); none.needsUpdate = true; }
  const detail = look.detail || o.far || [150, 320];
  const steep = look.steep || [9, 10];                       // (no look: no rock bared)
  const st = look.strata || {}, va = look.vary || {}, knee = look.knee || [10, 1];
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
    uMatK: { value: materialKeys(o.materials || o.means.map(() => ({})), look, o.tileMeters || 6).map((k) => new THREE.Vector4(...k)) },
    uBend: { value: new THREE.Vector4(...(look.bend || [0.4, 2.5, 0.4, 2.5])) },
    uFar: { value: new THREE.Vector2(o.far ? o.far[0] : 150, o.far ? o.far[1] : 320) },
    uFill: { value: o.fill ?? 0.12 },
    uWet: { value: new THREE.Vector3(...(o.wet || [1, 0, 0])) },
    uDetail: { value: new THREE.Vector4(detail[0], detail[1], look.blur || 0, look.warp || 0) },
    uSteep: { value: new THREE.Vector3(steep[0], steep[1], look.jitter || 0) },
    uStrata: { value: new THREE.Vector4(1 / (st.band || 5), st.amount || 0, st.wander || 0, st.far || 600) },
    uVary: { value: new THREE.Vector4(1 / (va.noise || 50), va.bright || 0, va.colour || 0, va.warm || 0) },
    uKnee: { value: new THREE.Vector2(knee[0], knee[1]) },
  };
  const medium = Number.isInteger(o.medium) && o.medium >= 0 && look.medium ? o.medium : -1;
  if (medium >= 0) {
    const md = look.medium;
    uniforms.uMed = { value: new THREE.Vector4(1 / md.metres, Math.cos(md.turn || 0), Math.sin(md.turn || 0), md.wander || 0) };
    uniforms.uMedK = { value: md.gain ?? 1 };
  }
  const edge = edgeNoise(look.edge);
  uniforms.uEdge = { value: new THREE.Vector4(Math.cos(edge.turns[0]), Math.sin(edge.turns[0]), Math.cos(edge.turns[1]), Math.sin(edge.turns[1])) };
  uniforms.uEdgeK = { value: new THREE.Vector3(1 / edge.metres, edge.fine, edge.share) };
  const anti = o.antiTile, antiMode = antiTileMode(anti);
  if (antiMode === 1) {
    const P = patchConfig(anti), tm = o.tileMeters || 6;
    uniforms.uAnti = { value: new THREE.Vector4(1 / P.cell, P.cell / tm, P.seam[0], P.seam[1]) };
    uniforms.uAntiQ = { value: new THREE.Vector4(Math.cos(P.lean), Math.sin(P.lean), P.wander / P.cell, P.unequal) };
    uniforms.uAntiS = { value: P.scale };
  }
  if (antiMode >= 1) {
    const near = anti.grainNear || [14, 45];
    uniforms.uHex = { value: new THREE.Vector4(anti.band ?? 0.2, anti.lift ?? 0.3, near[0], near[1]) };
    uniforms.uMatA = { value: materialLattice(o.materials || o.means.map(() => ({})), anti).map((k) => new THREE.Vector4(...k)) };
  }
  if (antiMode >= 1) {
    const V = virtualConfig(anti);
    uniforms.uVirt = { value: new THREE.Vector4(1 / V.metres, V.count, V.band, V.lift) };
    uniforms.uVirtS = { value: V.scale };
  }
  if (antiMode === 2) {
    const even = anti.even || [-1, 0.5];
    uniforms.uHexK = { value: new THREE.Vector4((o.layers && o.layers.image && o.layers.image.width) || 512, even[0], even[1], anti.keep ?? 0.8) };
  }
  const holes = o.holes || [];
  if (holes.length) {
    uniforms.uHole = { value: holes.map((q) => new THREE.Vector4(q.x, q.z, Math.cos(q.yaw || 0), Math.sin(q.yaw || 0))) };
    uniforms.uHoleBox = { value: holes.map((q) => new THREE.Vector3(q.hx, q.hz, q.top)) };
  }
  if (o.share) Object.assign(uniforms, o.share);                // (the cliffs' material: the ground's own numbers, whatever changes them)
  const cliff = o.cliff !== undefined && o.cliff !== false;
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  if (o.style) o.style.register(mat);
  const styleLevel = () => (mat.defines && mat.defines.MN_STYLE) || 0;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, sky.uniforms, o.style ? o.style.uniforms : {});
    if (cliff) { shader.uniforms.uCliffGround = { value: typeof o.cliff === 'number' ? o.cliff : 0 }; shader.uniforms.uMoss = { value: o.moss || 0 }; }
    // (stylized: the virtual readings - one a pixel over most of the ground, two near the middle between them; the
    // painted tones did not hide the repeats of one plain reading)
    const anti = styleLevel() >= 1 ? (antiMode >= 1 && virtualConfig(o.antiTile).on ? 3 : 0) : antiMode;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}${cliff ? VERT_PARS_CLIFF : ''}`)
      .replace('#include <color_vertex>', cliff ? '' : '#include <color_vertex>')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${cliff ? VERT_MAIN_CLIFF : VERT_MAIN}`)
      // (a tile's skirt, known by its short normals - terrainTiles.js buildTile: drawn as if 4 m further from the eye than
      // it is, so that where two tiles meet, one a little lower than the other, the ground is always before it; a true crack still shows it)
      .replace('#include <project_vertex>', cliff ? '#include <project_vertex>' : '#include <project_vertex>\nif (dot(normal, normal) < 0.5) gl_Position.z -= projectionMatrix[3][2] * 4.0 / (max(gl_Position.w, 0.1) + 4.0);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#define MN_LAYERS ${o.means.length}\n#define MN_FLAT 0.45\n#define MN_FAR_TILE 0.36\n#define MN_SNOWLINE ${(look.snowline || [0, 1]).map((v) => v.toFixed(1)).join(', ')}, vWPos.y\n#define MN_SNOW ${((o.materials || []).findIndex((m) => m && m.name === 'snow')).toFixed(1)}\n#define MN_CLIFF ${cliff ? 1 : 0}\n${cliff ? 'varying vec3 vCliff;\n' : ''}#define MN_MED ${medium}\n#define MN_HOLES ${holes.length}\n#define MN_ANTI ${anti}\n#define MN_LITE ${LITE ? 1 : 0}\n${LITE ? LITE_PRECISION : '#define MN_HP\n'}${mat.defines && 'MN_STYLE' in mat.defines ? '' : '#define MN_STYLE 0\n'}${FRAG_PARS}`)
      .replace('#include <packing>', LITE ? LITE_HIGHP('#include <packing>') : '#include <packing>')
      .replace('#include <shadowmap_pars_fragment>', LITE ? LITE_HIGHP('#include <shadowmap_pars_fragment>') : '#include <shadowmap_pars_fragment>')
      .replace('#include <color_fragment>', cliff ? '' : '#include <color_fragment>')
      .replace('#include <map_fragment>', FRAG_COLOR)
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `${cliff ? 'cliff-' : ''}matanui-terrain-${TERRAIN_SHADER_VERSION}-${o.means.length}-${holes.length}-${antiMode}-${virtualConfig(o.antiTile).on ? 'v' : ''}-${medium}-s${styleLevel()}-${STYLE_SHADER_VERSION}-l${+LITE}`;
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
