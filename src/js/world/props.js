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
 *   cutting A block keeps its things farthest-ending first. Every frame its draw range is cut to the run of them
 *           that can show from where the camera stands (cutBlocks, propsData.js drawSpan), and a block with none is
 *           not drawn. A thing still sent while wholly out of its window (an instance too) has its vertices put
 *           outside the view by the shader (FADE_GONE): the GPU clips it instead of shading it only to throw every
 *           pixel away.
 *   solid   Trunks and rocks stop bodies: obstacles are added to the ground rules for the cells around the
 *           viewer, nearest cell first for up to `solid.ms` ms a frame (at once within `solid.now` m), and taken back
 *           from the cells he has left `solid.release` m behind (propsData.js solidStream).
 *
 * Leaves and painted parts that are open (a palm's fronds, a harakeke's blades, a bamboo's culms) are merged with
 * their back faces too: the merged rings draw one side only, and a frond seen from behind must not be missing.
 *
 * Materials, by the kit part's material name: `stone` (the ground's own rock texture, from the side it is seen;
 * its upward faces take the colour of the ground it lies on: snow, sand, moss), `bark` (its own colour with a
 * ground texture's grain), `paint` (its own colour), `leaf` (its own colour, two-sided, moved by the wind), and the
 * flora kit's two (tools/envassets/flora_kit.py; the environment overhaul): `card` (alpha-cut leaf cards from real
 * plant pictures in the foliage atlas, two-sided, moved by the wind, lit by the crown's own normals; their alpha is
 * held up as the atlas's mip levels thin it, so that a crown does not melt away with distance) and `scanbark`
 * (scanned bark from the bark sheet - its cell by TEXCOORD_1 - with its relief as a normal map and its crevices'
 * occlusion). The merged rings draw cards from the same atlas, alpha-cut, and scanned bark in its cell's mean colour.
 * All are shaded by the canopy low down (none in the crowns) and everywhere by the island's horizon toward the sun or
 * the moon (horizon.js), as the ground is; the merged rings are lit on the GPU, per vertex, by the lights of the hour.
 */
import * as THREE from 'three';
import { forEachNear, modelExtent, nextBlock, blockStale, blockKey, viewWedge, mostWithin, kindOf, instanceKind, KIND, fadeEdges, fadeBand, hasRep, leadPoint, cellAt, propFoot, propSeat, propObstacles, pieceNear, solidStream, moundGrid, farReach,
  byReach, sheetTone, spanLimits, drawSpan, blockSpan, coarserLevel, sheetMeans, SHEET_FULL, CROWN_LIT, backNormal, ringNormalLength, levelSinks, detailKinds, detailLeast } from './propsData.js';
import { drawnHeight, levelLattice } from './terrainTiles.js';
import { HORIZON_GLSL, horizonFallback } from './horizon.js';
import { STYLE_GLSL, STYLE_SHADER_VERSION } from './style.js';
import { CONFIG } from '../config.js';

const KINDS = ['stone', 'bark', 'paint', 'leaf', 'card', 'scanbark', 'scan'];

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
/**
 * Whether a thing is wholly out of its window at distance d (its edges ein, eout; ein < 0: none), with a metre to
 * spare: its vertices are put outside the view, so that the GPU clips its triangles instead of shading every pixel
 * of it only to throw each away (FADE_DISCARD). The metre covers the merged rings' feet, kept in quarter metres off
 * each vertex: every vertex of a thing agrees.
 */
const FADE_GONE = /* glsl */`
bool mnGone(float d, float ein, float eout) {
#ifdef MN_HARDLOD
  // (the hard switch, setHardLod: shown where the dither's value 0.5 would show it - exactly one of a thing's two
  // representations at any distance, the switch at the middle of its band)
  return (ein >= 0.0 && mnFadeT(d, ein) <= 0.5) || mnFadeT(d, eout) > 0.5;
#else
  return (ein >= 0.0 && mnFadeT(d + 1.0, ein) <= 0.0) || mnFadeT(d - 1.0, eout) >= 1.0;
#endif
}`;
const FADE_DISCARD = /* glsl */`
#ifndef MN_HARDLOD
{
  float mnN = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (mnN >= vFade.x || mnN < vFade.y) discard;
}
#endif`;

/**
 * The hard level switch (design/mata-nui/OPEN_WORLD_OPTIMISATION.md, "Prop shaders"; perf/deviceClass.js: the low class).
 * The crossfade's dither throws pixels away (FADE_DISCARD), and a shader that may throw a pixel away keeps a tiled
 * mobile GPU (Mali, Adreno) from rejecting hidden pixels early: every rock and trunk pays for it, fading or not. With
 * the hard switch the opaque props' shaders have no discard at all: a thing changes representation at the middle of
 * its band, in the vertex stage (mnGone), the same picture otherwise. Read when a material is first compiled: set it
 * before the island is built.
 */
let HARD_LOD = false;
export function setHardLod(on) { HARD_LOD = !!on; }
// the low device class's props (CONFIG.matanui.props.low): the instances' detail handed to the rings sooner, and the
// sun's shadow taken from casters no further than `casterMost` m (the Tab S9 FE at Fau Swamp, 0.39.4: the props 28 ms
// of 53, the shadow pass 19 ms, 443k triangles, mostly crowns 100-150 m off throwing long shadows at a low sun)
let LOW_PROPS = false;
/** Use the low class's props settings in the next createProps (set before the world is built). */
export function setLowProps(on) { LOW_PROPS = !!on; }
const hardDef = () => (HARD_LOD ? '#define MN_HARDLOD\n' : '');
/**
 * A far canopy as many crowns (the horizon's sheet: the owner on 0.34.0, Le-Wahi's far forest as "green blobs"): each
 * cell of a world grid MN_CLUMP metres across holds one crown, lighter on its side toward the sun and at its middle,
 * darker in the gaps between crowns; only on crown surfaces (vClump.w, a crown's half-length normal), and gone where a
 * cell is too few pixels to read (no shimmer far off). Its mean brightness is about 1: the sheet keeps its tone.
 */
const CLUMP_GLSL = /* glsl */`
#ifdef MN_CLUMP
varying vec4 vClump;
uniform vec3 uLDir;
vec2 mnHash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}
float mnClump(vec4 w) {
  // (the grid slides with height, so a steep side of the canopy crosses crowns as it rises instead of drawing each
  //  crown as a vertical streak down it)
  vec2 q = w.xz + vec2(0.92) * w.y;
  float px = length(fwidth(w.xz)), amp = w.w * (1.0 - smoothstep(MN_CLUMP * 0.18, MN_CLUMP * 0.4, px));
  // (not on a forest's steep edge: there the crowns' cells ran down the wall as streaks - the owner on 0.39.0, "the far
  //  trees appear like blobs with lines on them"; the wall keeps its plain shade)
  amp *= smoothstep(0.3, 0.65, abs(normalize(cross(dFdx(w.xyz), dFdy(w.xyz))).y));
  if (amp <= 0.0) return 1.0;
  vec2 c = q / MN_CLUMP, ip = floor(c), fp = fract(c), r1 = vec2(0.0);
  float d1 = 8.0, d2 = 8.0, hv = 0.5;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), h = mnHash2(ip + g), r = g + 0.12 + 0.76 * h - fp;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; r1 = r; hv = h.x; } else if (d < d2) { d2 = d; }
  }
  float gap = 1.0 - smoothstep(0.0, 0.35, sqrt(d2) - sqrt(d1));           // (where two crowns meet)
  vec2 s = normalize(uLDir.xz + vec2(1e-4));
  float sun = clamp(-dot(r1, s) * 1.6, -1.0, 1.0);                          // (the crown's side toward the sun)
  float k = (1.06 + 0.26 * sun) * (0.9 + 0.2 * hv) * (1.0 - 0.42 * gap);
  return mix(1.0, k, amp);
}
#endif`;
/** The coarse levels a thing keeps a sink for (the terrain's four levels less the finest), and the merged rings' bytes for them: this many metres each, to within SINK_MOST either way. */
const SINKS = 3, SINK_Q = 0.125, SINK_MOST = 127 * SINK_Q;
/**
 * The ground drawn under a thing (the terrain overhaul): the level the terrain draws over its foot (terrainTiles.js
 * drawnLevels, one byte a finest tile's square) picks how far it is moved to stand on that level's ground - its sinks
 * on the three coarse levels (propsData.js levelSinks; none on the finest, nor where no tiles say).
 */
const SINK_GLSL = /* glsl */`
uniform sampler2D tLevel;
uniform vec4 uLevelGrid;     // the squares' west and north edge, 1 / a square's size (m)
float mnSink(vec2 foot, vec3 sink) {
  ivec2 n = textureSize(tLevel, 0);
  ivec2 q = clamp(ivec2(floor((foot - uLevelGrid.xy) * uLevelGrid.z)), ivec2(0), n - 1);
  float lv = texelFetch(tLevel, q, 0).r * 255.0;
  return lv < 0.5 ? sink.x : lv < 1.5 ? sink.y : lv < 2.5 ? sink.z : 0.0;
}`;
/**
 * The see-through (the corrective pass, spec section 7): a leaf or a card between the camera and the player, nearer
 * the line from the one to his chest (uSeeAt) than the outer radius, and over his head's height (a crown, not a bush
 * he runs past) or right before the camera, is dithered away - all of it within the inner
 * radius - by the same noise as the crossfade (a discard: nothing is sorted or blended). uSee: (on, outer radius²,
 * 1 / (outer² - inner²)). What lies beyond him is left; near the camera, the radius is about the camera. About a
 * dozen operations a fragment of the leaf kinds while it is on, none while off (a uniform's branch); the shadows
 * stay (the depth material has none of it).
 */
/** The see-through's uniform from its config ({ at, r: [inner, outer] m, most }): (off, outer², 1 / (outer² - inner²)). */
function seeUniform(see) {
  const r0 = see ? see.r[0] : 1, r1 = see ? Math.max(see.r[1], see.r[0] + 0.01) : 1.01;
  return new THREE.Vector3(0, r1 * r1, 1 / (r1 * r1 - r0 * r0));
}
const SEE_DISCARD = /* glsl */`
#if defined(MN_LEAF) || defined(MN_CARD)
if (uSee.x > 0.5) {
  vec3 mnSv = uSeeAt - uEye, mnSp = vec3(vWXZ.x, vSeeY, vWXZ.y) - uEye;
  float mnSt = dot(mnSp, mnSv) / max(dot(mnSv, mnSv), 1e-4);
  vec3 mnSq = mnSp - mnSv * clamp(mnSt, 0.0, 1.0);
  float mnSk = clamp((uSee.y - dot(mnSq, mnSq)) * uSee.z, 0.0, 1.0) * (1.0 - smoothstep(0.94, 1.02, mnSt));
  // (a crown over him, not a bush at his feet: a bush he ran past went at his heels and came up again before the camera -
  // the owner's "assets popping up in front of me", 0.50.0. What the camera itself is in still goes)
  mnSk *= max(smoothstep(1.6, 2.4, vSeeY - uSeeAt.y), 1.0 - smoothstep(1.2, 2.4, length(mnSp)));
  if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < mnSk) discard;
}
#endif`;

/**
 * The sun's shadow on a leaf or a leaf card (perf overhaul phase 2, audit 04 B1): one read of the sun's map per
 * vertex, as the grass takes it (groundCover.js), in place of three's soft filter per pixel - a leaf mesh does not
 * receive shadows (props.js build: receiveShadow false), and its light is multiplied by this in FRAG_LIGHT. The read is
 * lifted toward the light by uLeafLift (depth units; config props.leafShadowLift m) so that a leaf's own quad in the
 * map does not shadow it. Inside the map's square only; outside it the sun is unshadowed, as three's own read is.
 */
const LEAF_SUN = /* glsl */`
vLeafSun = 1.0;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
{
  vec4 mnSc = directionalShadowMatrix[0] * mnWp;
  mnSc.xyz /= mnSc.w;
  if (mnSc.x > 0.0 && mnSc.x < 1.0 && mnSc.y > 0.0 && mnSc.y < 1.0 && mnSc.z < 1.0) {
    // (three.js packs the depth into RGBA: its unpackRGBAToDepth)
    float mnDepth = dot(texture2D(directionalShadowMap[0], mnSc.xy), vec4(255.0 / 256.0, 255.0 / 65536.0, 255.0 / 16777216.0, 1.0 / 16777216.0));
    vLeafSun = step(mnSc.z - uLeafLift, mnDepth);
  }
}
#endif`;

const VERT_PARS = /* glsl */`
attribute vec4 aCol;
attribute vec4 aLook;        // per instance: the texture layer (stone, bark), the ground material under it, its shade,
                             // its sink on the 6 m level (an instance is never drawn as far as the coarser ones)
attribute vec2 aFade;        // per instance: its level's inner and outer edge, m (inner < 0: none)
uniform float uTime;
varying vec2 vFade;
${FADE_T}
${FADE_GONE}
${SINK_GLSL}
varying vec4 vCol;
varying vec4 vLook;
varying vec3 vObj;
varying vec3 vObjN;
varying vec2 vPUv;
varying vec2 vWXZ;
#if defined(MN_LEAF) || defined(MN_CARD)
varying float vSeeY;         // its height (world m): the see-through's (SEE_DISCARD)
varying float vLeafSun;      // the sun's shadow map at the vertex (1: lit): LEAF_SUN
uniform float uLeafLift;     // (depth units: the read lifted toward the light)
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];   // (three.js declares the map's matrix in this stage, the map only in the other)
#endif
#endif
#if defined(MN_SCANBARK) || defined(MN_SCAN)
attribute vec2 aCell;        // the detail sheet's cell (x); a scanned rock: how much of its own colour it keeps (y)
varying vec2 vCell;
#endif
`;
const VERT_MAIN = /* glsl */`
vCol = aCol; vLook = aLook; vPUv = uv;
transformed.y += mnSink(instanceMatrix[3].xz, vec3(aLook.w)) / length(instanceMatrix[1].xyz);   // (on the ground drawn under it)
#if defined(MN_SCANBARK) || defined(MN_SCAN)
vCell = aCell;
#endif
vObj = position * length(instanceMatrix[0].xyz);     // metres on the model, whatever its size
vObjN = normal;
#if defined(MN_LEAF) || defined(MN_CARD)
{
  float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
  transformed.xz += vec2(sin(uTime * 1.3 + ph + position.y * 0.3), cos(uTime * 1.1 + ph * 1.3 + position.y * 0.27)) * (uSway * aCol.a);
}
#endif
{
  vec4 mnWp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  vWXZ = mnWp.xz;
#if defined(MN_LEAF) || defined(MN_CARD)
  vSeeY = mnWp.y;
  ${LEAF_SUN}
#endif
}
{
  float mnD = length(instanceMatrix[3].xz - uEye.xz);   // (by its foot: the whole instance fades as one)
  vFade = vec2(aFade.x < 0.0 ? 1.0 : mnFadeT(mnD, aFade.x), mnFadeT(mnD, aFade.y));
}
`;
// (an instance wholly out of its level's window: clipped, not drawn and thrown away pixel by pixel)
const GONE_INSTANCE = /* glsl */`
if (mnGone(length(instanceMatrix[3].xz - uEye.xz), aFade.x, aFade.y)) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
`;
const FRAG_PARS = /* glsl */`
${STYLE_GLSL}
uniform mediump sampler2DArray tLayers;
uniform sampler2D tSurface;
uniform vec4 uSurf;
uniform vec2 uSurfHalf;
uniform vec4 uMean[MN_LAYERS];   // each ground material's mean colour (linear); w: 1 / m of its texture's repeat (its true size)
uniform float uTile, uCap, uSunComp, uFill, uThrough;
${HORIZON_GLSL}
uniform vec2 uLeafHue, uCrown;
uniform sampler2D tFoliage, tBarkC, tBarkN;
uniform vec2 uFlora;         // the foliage atlas's width (px); how much a card's alpha is raised per mip level
uniform vec4 uBark;          // the bark sheet: cells across, cells down, a cell's margin (0..1 of it), the relief's strength
uniform sampler2D tRockC, tRockN;
uniform vec4 uRock;          // the rock sheets: cells across, cells down, a cell's margin, the colour sheet's mip level of one texel a cell
uniform float uRockRelief;
#if defined(MN_SCANBARK) || defined(MN_SCAN)
varying vec2 vCell;
#endif
varying vec4 vCol;
varying vec4 vLook;
varying vec3 vObj;
varying vec3 vObjN;
varying vec2 vPUv;
varying vec2 vWXZ;
varying vec2 vFade;
#if defined(MN_LEAF) || defined(MN_CARD)
uniform vec3 uEye, uSeeAt, uSee;
varying float vSeeY;
varying float vLeafSun;
#endif
`;
const FRAG_COLOR = /* glsl */`
vec3 mnOwn = pow(vCol.rgb, vec3(2.2));                 // (kits store sRGB)
#if MN_STYLE >= 2
// (stylized: the ground's painted colour where the thing stands - its crown's hue and a rock's sky-facing cap come from
// it; FRAG_LIGHT reads the same reading's shade: no texture read more)
vec4 mnSrfP = texture2D(tSurface, (vWXZ - uSurf.xy) * uSurf.zw + uSurfHalf);
vec3 mnGnd = mnPaint(pow(mnSrfP.rgb, vec3(2.2)));
float mnUpN = normalize(vObjN).y;
const vec3 mnLw = vec3(0.2126, 0.7152, 0.0722);
#endif
#if defined(MN_STONE)
  vec3 mnW = abs(normalize(vObjN)); mnW = mnW * mnW * mnW; mnW /= (mnW.x + mnW.y + mnW.z);
  vec3 mnQ = vObj * (uTile * uMean[int(vLook.x + 0.5)].w);
  vec3 mnTex = texture(tLayers, vec3(mnQ.zy, vLook.x)).rgb * mnW.x + texture(tLayers, vec3(mnQ.xz, vLook.x)).rgb * mnW.y + texture(tLayers, vec3(mnQ.xy, vLook.x)).rgb * mnW.z;
  vec3 mnC = mix(mnTex * mnOwn, uMean[int(vLook.y + 0.5)].rgb * (0.7 + 0.3 * mnOwn.r), vCol.a * uCap);
#if MN_STYLE >= 2
  {
    // (stylized: the stone's mean in two soft tones about its texture's brightness, its top capped with the ground's colour)
    vec3 mnM = uMean[int(vLook.x + 0.5)].rgb;
    float mnR = dot(mnTex, mnLw) / max(dot(mnM, mnLw), 0.004);
    vec3 mnS = mnStroke(mnPaint(mnM * mnOwn), mnR);
    mnS = mix(mnS, mnPaint(uMean[int(vLook.y + 0.5)].rgb) * (0.7 + 0.3 * mnOwn.r), vCol.a * uCap);
    float mnCapK = smoothstep(uStyF.w - 0.12, uStyF.w + 0.12, mnUpN + (mnR - 1.0) * 0.3) * uStyF.z;
    mnC = mix(mnS, mnGnd * mix(0.85, 1.1, smoothstep(0.8, 1.2, mnR)), mnCapK);
  }
#endif
#elif defined(MN_BARK)
  vec3 mnGrain = texture(tLayers, vec3(vPUv.x * 2.0, vPUv.y, vLook.x)).rgb / max(uMean[int(vLook.x + 0.5)].rgb, vec3(0.01));
  vec3 mnC = mnOwn * clamp(mnGrain, 0.45, 1.8);
#if MN_STYLE >= 2
  mnC = mnPaint(mnOwn) * mix(0.85, 1.12, smoothstep(0.8, 1.2, dot(mnGrain, mnLw)));   // (stylized: two tones, no photographic grain)
#endif
#elif defined(MN_LEAF)
  float mnHue = vLook.y / 15.0 - 0.5;                    // (each plant a little warmer or cooler than its kind)
  vec3 mnC = mnOwn * vec3(1.0 + uLeafHue.x * mnHue, 1.0, 1.0 - uLeafHue.y * mnHue);
#elif defined(MN_CARD)
  vec4 mnA = texture2D(tFoliage, vPUv);
  {
    // (a card's alpha is averaged away in the atlas's smaller mip levels: raise it with the level, or a crown thins out)
    vec2 mnTs = vPUv * uFlora.x;
    float mnLod = max(0.0, 0.5 * log2(max(dot(dFdx(mnTs), dFdx(mnTs)), dot(dFdy(mnTs), dFdy(mnTs)))));
    if (mnA.a * (1.0 + mnLod * uFlora.y) < 0.5) discard;
  }
  float mnHue = vLook.y / 15.0 - 0.5;
  vec3 mnC = mnA.rgb * mnOwn * vec3(1.0 + uLeafHue.x * mnHue, 1.0, 1.0 - uLeafHue.y * mnHue);
#elif defined(MN_SCANBARK)
  // its cell of the sheet; a tiling cell repeats (its edges kept a margin in from the next cell's)
  float mnCi = floor(vCell.x + 0.5);
  vec2 mnBuv = (vec2(mod(mnCi, uBark.x), floor(mnCi / uBark.x)) + clamp(fract(vPUv), uBark.z, 1.0 - uBark.z)) / uBark.xy;
  vec2 mnBdx = dFdx(vPUv) / uBark.xy, mnBdy = dFdy(vPUv) / uBark.xy;
  vec3 mnBarkN = textureGrad(tBarkN, mnBuv, mnBdx, mnBdy).rgb;   // the relief's normal (xy) and the crevices' occlusion (z)
  vec3 mnC = textureGrad(tBarkC, mnBuv, mnBdx, mnBdy).rgb * mnOwn * (0.35 + 0.65 * mnBarkN.z);
#elif defined(MN_SCAN)
  // a scanned rock (tools/envassets/scan_rocks.py): its own picture in its cell of the sheets (its own coordinates, 0..1
  // in the cell); the island's stone under it (as every rock takes it, triplanar) given the scan's light and shade by the
  // scan's brightness against its cell's mean, mixed with the scan's own colour as far as the model keeps it (vCell.y)
  float mnCi = floor(vCell.x + 0.5);
  vec2 mnCell = vec2(mod(mnCi, uRock.x), floor(mnCi / uRock.x));
  vec2 mnRuv = (mnCell + clamp(vPUv, uRock.z, 1.0 - uRock.z)) / uRock.xy;
  vec2 mnRdx = dFdx(vPUv) / uRock.xy, mnRdy = dFdy(vPUv) / uRock.xy;
  vec3 mnRockN = textureGrad(tRockN, mnRuv, mnRdx, mnRdy).rgb;   // the relief's normal (xy) and its hollows' occlusion (z)
  vec3 mnScan = textureGrad(tRockC, mnRuv, mnRdx, mnRdy).rgb;
  vec3 mnCellMean = textureLod(tRockC, (mnCell + 0.5) / uRock.xy, uRock.w).rgb;
  vec3 mnW = abs(normalize(vObjN)); mnW = mnW * mnW * mnW; mnW /= (mnW.x + mnW.y + mnW.z);
  vec3 mnQ = vObj * (uTile * uMean[int(vLook.x + 0.5)].w);
  vec3 mnTex = texture(tLayers, vec3(mnQ.zy, vLook.x)).rgb * mnW.x + texture(tLayers, vec3(mnQ.xz, vLook.x)).rgb * mnW.y + texture(tLayers, vec3(mnQ.xy, vLook.x)).rgb * mnW.z;
  const vec3 mnLum = vec3(0.2126, 0.7152, 0.0722);
  float mnL = clamp(dot(mnScan, mnLum) / max(dot(mnCellMean, mnLum), 0.02), 0.25, 2.2);
  vec3 mnC = mix(mnTex * mnL, mnScan, vCell.y) * mnOwn * (0.35 + 0.65 * mnRockN.z);
  mnC = mix(mnC, uMean[int(vLook.y + 0.5)].rgb * (0.7 + 0.3 * mnL), vCol.a * uCap);
#if MN_STYLE >= 2
  {
    // (stylized: the stone's mean in two soft tones about the scan's brightness, its hollows kept, its top capped with
    // the ground's colour)
    vec3 mnM = uMean[int(vLook.x + 0.5)].rgb;
    float mnR = mnL * dot(mnTex, mnLum) / max(dot(mnM, mnLum), 0.004);
    vec3 mnS = mnStroke(mnPaint(mix(mnM, mnCellMean, vCell.y) * mnOwn), mnR) * (0.55 + 0.45 * mnRockN.z);
    mnS = mix(mnS, mnPaint(uMean[int(vLook.y + 0.5)].rgb) * (0.7 + 0.3 * mnL), vCol.a * uCap);
    float mnCapK = smoothstep(uStyF.w - 0.12, uStyF.w + 0.12, mnUpN + (mnR - 1.0) * 0.3) * uStyF.z;
    mnC = mix(mnS, mnGnd * mix(0.85, 1.1, smoothstep(0.8, 1.2, mnR)), mnCapK);
  }
#endif
#else
  vec3 mnC = mnOwn;
#endif
#if MN_STYLE >= 2 && (defined(MN_LEAF) || defined(MN_CARD))
{
  // (stylized foliage: the crown graded dark and cool where its leaves face down to light and warm where they face the
  // sky, its hue drawn toward the ground's painted colour - one palette for the land and what grows on it)
  float mnG = 0.5 + 0.5 * mnUpN;
  mnC = mnPaint(mnC) * mix(1.0 - uStyF.y, 1.0 + uStyF.y * 0.6, mnG) * mix(uStyCool, uStyWarm, mnG);
  float mnLc = dot(mnC, mnLw);
  mnC = mix(mnC, mnGnd * (mnLc / max(dot(mnGnd, mnLw), 0.004)), uStyF.x);
}
#elif MN_STYLE >= 2 && defined(MN_SCANBARK)
  mnC = mnPaint(mnC);
#endif
diffuseColor.rgb = mnC * vLook.z;
`;
const FRAG_NORMAL = /* glsl */`
#if defined(MN_SCANBARK) || defined(MN_SCAN)
{
  // the tangent frame from the screen-space change of the position and the bark's coordinates (no tangents stored)
  vec3 mnQ0 = dFdx(-vViewPosition), mnQ1 = dFdy(-vViewPosition);
  vec2 mnS0 = dFdx(vPUv), mnS1 = dFdy(vPUv);
  vec3 mnQ1p = cross(mnQ1, normal), mnQ0p = cross(normal, mnQ0);
  vec3 mnT = mnQ1p * mnS0.x + mnQ0p * mnS1.x, mnB = mnQ1p * mnS0.y + mnQ0p * mnS1.y;
  float mnDet = max(dot(mnT, mnT), dot(mnB, mnB));
  float mnSc = mnDet == 0.0 ? 0.0 : inversesqrt(mnDet);
#ifdef MN_SCAN
  vec2 mnXY = (mnRockN.xy * 2.0 - 1.0) * uRockRelief;
#else
  vec2 mnXY = (mnBarkN.xy * 2.0 - 1.0) * uBark.w;
#endif
  normal = normalize(mat3(mnT * mnSc, mnB * mnSc, normal) * vec3(mnXY, sqrt(max(0.0, 1.0 - dot(mnXY, mnXY)))));
}
#endif
#ifdef MN_CROWNLIT
normal = normalize(vNormal);     // (a card or a leaf is lit by its crown's normal from either side: no flip for its back)
#endif
`;
const FRAG_LIGHT = /* glsl */`
#if defined(MN_CROWNLIT) && NUM_DIR_LIGHTS > 0
  // the light through the leaves (propsData sunOn): uThrough of the sun on a leaf's far side shows through it, in
  // the canopy's shade and the horizon's as the sun's own light is (below). Not through the shadow map: a crown's own
  // leaves shadow all of its underside from the sun (the kit's occlusion tint darkens a crown's inside instead)
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) reflectedLight.directDiffuse += directionalLights[i].color * (uThrough * max(-dot(normal, directionalLights[i].direction), 0.0)) * BRDF_Lambert(diffuseColor.rgb);
#endif
#if defined(MN_LEAF) || defined(MN_CARD)
#if MN_STYLE >= 3
  reflectedLight.directDiffuse *= max(vLeafSun, uStyL.y);   // (stylized: a crown keeps some sun in its own shadow - style.js)
#else
  reflectedLight.directDiffuse *= vLeafSun;   // (the sun's shadow read per vertex: LEAF_SUN; the mesh receives none per pixel)
#endif
#endif
{
  // low down: the canopy's shade (the trees' own included); up in the crowns: none. Everywhere: the island's horizon
#if MN_STYLE >= 2
  float mnShade = mix(mnSrfP.a, 1.0, smoothstep(uCrown.x, uCrown.y, vObj.y)) * mnSky(vWXZ);
#else
  float mnShade = mix(texture2D(tSurface, (vWXZ - uSurf.xy) * uSurf.zw + uSurfHalf).a, 1.0, smoothstep(uCrown.x, uCrown.y, vObj.y)) * mnSky(vWXZ);
#endif
#if MN_STYLE >= 3
  mnShade = mix(mnShade, 1.0, uStyL.z);   // (stylized: the canopy's shade softened - light through the gaps)
#endif
  vec3 mnSun = reflectedLight.directDiffuse * uSunComp;
#if MN_STYLE >= 3 && NUM_DIR_LIGHTS > 0 && !defined(MN_LEAF) && !defined(MN_CARD)
  // (stylized light: the sun wrapped past the terminator - style.js; the crowns have their light through the leaves)
  float mnNdl = dot(normal, directionalLights[0].direction);
  mnSun += directionalLights[0].color * ((max((mnNdl + uStyL.x) / (1.0 + uStyL.x), 0.0) - max(mnNdl, 0.0)) * uSunComp) * BRDF_Lambert(diffuseColor.rgb);
#endif
  reflectedLight.directDiffuse = mnSun * mnShade;
  reflectedLight.indirectDiffuse += mnSun * (1.0 - mnShade) * uFill;
#if MN_STYLE >= 3 && NUM_DIR_LIGHTS > 0 && !defined(MN_LEAF) && !defined(MN_CARD)
  // (light off the ground and the leaves about it, most under a canopy: a trunk's side away from the sun was near black)
  reflectedLight.indirectDiffuse += directionalLights[0].color * BRDF_Lambert(diffuseColor.rgb) * (uSunComp * 0.42 * (1.0 - 0.75 * min(mnShade, mnSrfP.a)));   // (up a trunk too: the canopy over it, not its height)
#endif
#if MN_STYLE >= 3 && NUM_DIR_LIGHTS > 0 && (defined(MN_LEAF) || defined(MN_CARD))
  // (a crown lit within by its own leaves: seen from below - Le-Koro stands among them - its side to the sun and away were both near black)
  reflectedLight.indirectDiffuse += directionalLights[0].color * BRDF_Lambert(diffuseColor.rgb) * vec3(1.05, 1.1, 0.7) * (uSunComp * uStyL.w * (1.0 - 0.6 * vLeafSun));
#endif
#if MN_STYLE >= 3
  reflectedLight.directDiffuse *= uStySun;          // warm sun, cool shade
  reflectedLight.indirectDiffuse *= uStyShade;
#endif
}
`;

/**
 * The material of one kind of kit part (shared uniforms: the ground's textures, the baked shadow, the wind). An
 * instance stands on the ground the terrain draws under its foot (mnSink; its sink on the 6 m level in aLook.w). Its
 * shadow is not moved: the sun's map covers only the ground about the viewer, which is drawn at the finest.
 */
function propMaterial(kind, U, layerCount, style = null) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: kind === 'leaf' || kind === 'card' ? THREE.DoubleSide : THREE.FrontSide });
  if (style) style.register(mat);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, style ? style.uniforms : {});
    const def = `#define MN_${kind.toUpperCase()}\n#define MN_LAYERS ${layerCount}\n${CROWN_LIT.has(kind) ? '#define MN_CROWNLIT\n' : ''}${style ? '' : '#define MN_STYLE 0\n'}`;
    shader.vertexShader = hardDef() + shader.vertexShader
      .replace('#include <common>', `#include <common>\n${def}uniform float uSway;\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${GONE_INSTANCE}`);
    shader.fragmentShader = hardDef() + shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${def}${FRAG_PARS}`)
      .replace('#include <clipping_planes_fragment>', `${FADE_DISCARD}\n${SEE_DISCARD}\n#include <clipping_planes_fragment>`)
      .replace('#include <map_fragment>', FRAG_COLOR)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_NORMAL}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `matanui-prop-11-${kind}-${layerCount}-h${+HARD_LOD}-s${(mat.defines && mat.defines.MN_STYLE) || 0}-${STYLE_SHADER_VERSION}`;
  return mat;
}

/**
 * What an instance of one kind of part throws into the sun's shadow map: the same wind and the same crossfade as
 * it is drawn with (by the distance from the frame's camera, not the sun's), so that a thing's shadow is cast by
 * the level that is drawn and never by one that has faded out.
 * @param {string} kind one of KINDS ('card' is cut by the foliage atlas's alpha)
 * @param {object} U the props' shared uniforms (uBand, uEye, tFoliage, uFlora are read here)
 * @returns {THREE.MeshDepthMaterial}
 */
export function propDepthMaterial(kind, U) {
  // (three's shadow pass copies the drawn material's map, alphaTest and side onto this one - WebGLShadowMap
  // getDepthMaterial - and a card's drawn material has neither map nor alphaTest: so a card's cut is made here, in its
  // own chunk with its own uniform, or the crowns cast solid quads; audit 04 B2. No wind in the shadow pass: a leaf's
  // sway is 0.1 m, a fraction of a texel of the sun's map, and a still shadow map can be kept between frames)
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uBand: U.uBand, uEye: U.uEye, tFoliage: U.tFoliage, uFlora: U.uFlora });
    shader.vertexShader = hardDef() + shader.vertexShader
      .replace('#include <common>', `#include <common>\n#define MN_${kind.toUpperCase()}\nattribute vec2 aFade;\nvarying vec2 vFade;\nvarying vec2 vPUv;\n${FADE_T}\n${FADE_GONE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPUv = uv;
        {
          float mnD = length(instanceMatrix[3].xz - uEye.xz);
          vFade = vec2(aFade.x < 0.0 ? 1.0 : mnFadeT(mnD, aFade.x), mnFadeT(mnD, aFade.y));
        }`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${GONE_INSTANCE}`);
    shader.fragmentShader = hardDef() + shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#define MN_${kind.toUpperCase()}\nvarying vec2 vFade;\nvarying vec2 vPUv;\nuniform sampler2D tFoliage;\nuniform vec2 uFlora;`)
      .replace('#include <clipping_planes_fragment>', `${FADE_DISCARD}
        #ifdef MN_CARD
        {
          // (the card's cut: its leaves' shadow, not its quad's - by the drawn card's rule, its alpha raised by
          // cardMip a mip level: the sun sees a crown at the atlas's small mips, where a leaflet's alpha averages
          // under 0.5, and a fixed cut there thinned a palm's shadow to streaks)
          vec2 mnTs = vPUv * uFlora.x;
          float mnLod = max(0.0, 0.5 * log2(max(dot(dFdx(mnTs), dFdx(mnTs)), dot(dFdy(mnTs), dFdy(mnTs)))));
          if (texture2D(tFoliage, vPUv).a * (1.0 + mnLod * uFlora.y) < 0.5) discard;
        }
        #endif
        #include <clipping_planes_fragment>`);
  };
  mat.customProgramCacheKey = () => `matanui-prop-depth-7-${kind}-h${+HARD_LOD}`;
  return mat;
}

/**
 * A merged ring's material: each vertex carries its colour (sRGB) and how much of the light the canopy lets through
 * there (alpha), and is lit on the GPU, per vertex, by the scene's lights as they are now (`L`: the light's direction
 * and colour, the sky's and the ground's, linear times intensity; `uFarK` [ambient, light]) through the island's
 * horizon - the same sums as the instances' shader, so the rings follow the day as everything else does. Every
 * vertex also carries its thing's foot (`aThing.xy`: its offset from the vertex, quarter metres about 128) and the
 * ring's two edges for it (`aThing.zw`, in `unit` m): the whole thing fades in and out together, by the same rule as
 * the instances. And its sinks on the three coarse levels of the drawn ground (`aSink`, SINK_Q m a unit; propsData.js
 * levelSinks): it stands on the level the terrain draws under its foot (mnSink).
 */
function ringMaterial(U, L, unit, side = THREE.FrontSide, card = false, gone = true, style = null, clump = 0) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: card ? THREE.DoubleSide : side });
  if (style) style.register(mat);
  // (a ring's crowns, far off, as many crowns: CLUMP_GLSL at `clump` metres a crown; not on cards)
  if (clump > 0 && !card) mat.defines = Object.assign(mat.defines || {}, { MN_CLUMP: clump.toFixed(2) });
  if (card) { mat.map = U.tFoliage.value; mat.alphaTest = 0.5; }
  const u = { uUnit: { value: unit } };
  mat.userData.uniforms = u;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, L, u, style ? style.uniforms : {});
    shader.vertexShader = hardDef() + shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aThing;
        attribute vec4 aSink;
        ${SINK_GLSL}
        uniform float uUnit, uSunComp, uFill, uThrough;
        uniform vec3 uLDir, uLSun, uLSky, uLGround;
        uniform vec2 uFarK;
        ${HORIZON_GLSL}
        ${style ? STYLE_GLSL : '#define MN_STYLE 0'}
        varying vec2 vFade;
        varying vec3 vLit;
        ${card ? `#if MN_STYLE >= 2
        uniform mediump sampler2D tSurface;
        uniform highp vec4 uSurf;
        uniform highp vec2 uSurfHalf;
        varying vec3 vTone, vGnd;
        #endif` : ''}
        #ifdef MN_CLUMP
        varying vec4 vClump;
        #endif
        ${FADE_T}
        ${FADE_GONE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.y += mnSink(transformed.xz + (aThing.xy - 128.0) * 0.25, aSink.xyz * ${SINK_Q.toFixed(4)});`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          float mnD = length(transformed.xz + (aThing.xy - 128.0) * 0.25 - uEye.xz);
          vFade = vec2(mnFadeT(mnD, aThing.z * uUnit), mnFadeT(mnD, aThing.w * uUnit));
          ${gone || HARD_LOD ? 'if (mnGone(mnD, aThing.z * uUnit, aThing.w * uUnit)) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);' : ''}
          vec3 mnW = (modelMatrix * vec4(transformed, 1.0)).xyz, mnN = normalize(mat3(modelMatrix) * normal);
          float mnS = color.a * mnSky(mnW.xz), mnNL = dot(mnN, uLDir);
          // (a crown's normal is stored at half length, ringNormalLength: the sun on its far side shows through it, sunOn)
          float mnL = (max(mnNL, 0.0) + (dot(normal, normal) < 0.5 ? uThrough * max(-mnNL, 0.0) : 0.0)) * uSunComp * (mnS + (1.0 - mnS) * uFill);
          #if MN_STYLE >= 3
          vLit = (uLSun * uStySun * mnL * uFarK.y + mix(uLGround, uLSky, 0.5 + 0.5 * mnN.y) * uStyShade * uFarK.x) * RECIPROCAL_PI;
          #else
          vLit = (uLSun * mnL * uFarK.y + mix(uLGround, uLSky, 0.5 + 0.5 * mnN.y) * uFarK.x) * RECIPROCAL_PI;
          #endif
          ${card ? `#if MN_STYLE >= 2
          {
            // (a crown graded as the instances' is, FRAG_COLOR: dark and cool below, light and warm above, its hue drawn
            // toward the ground's where it stands - without it a sunlit tree turned from yellow to plain green where the ring took it over)
            float mnG = 0.5 + 0.5 * mnN.y;
            vTone = mix(1.0 - uStyF.y, 1.0 + uStyF.y * 0.6, mnG) * mix(uStyCool, uStyWarm, mnG);
            vGnd = mnPaint(pow(textureLod(tSurface, (transformed.xz + (aThing.xy - 128.0) * 0.25 - uSurf.xy) * uSurf.zw + uSurfHalf, 0.0).rgb, vec3(2.2)));
            vGnd /= max(dot(vGnd, vec3(0.2126, 0.7152, 0.0722)), 0.004);
          }
          #endif` : ''}
          #ifdef MN_CLUMP
          vClump = vec4(mnW, dot(normal, normal) < 0.5 ? 1.0 : 0.0);
          #endif
        }`);
    shader.fragmentShader = hardDef() + shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${style ? '' : '#define MN_STYLE 0\n'}${STYLE_GLSL}\nvarying vec2 vFade;\nvarying vec3 vLit;\n${card ? '#if MN_STYLE >= 2\nvarying vec3 vTone, vGnd;\n#endif\n' : ''}${CLUMP_GLSL}`)
      .replace('#include <color_fragment>', `${FADE_DISCARD}
        #if MN_STYLE >= 2 && ${+card}
        {
          vec3 mnC = mnPaint(pow(vColor.rgb, vec3(2.2))) * vTone;
          diffuseColor.rgb *= mix(mnC, vGnd * dot(mnC, vec3(0.2126, 0.7152, 0.0722)), uStyF.x) * vLit;
        }
        #elif MN_STYLE >= 2
        diffuseColor.rgb *= mnPaint(pow(vColor.rgb, vec3(2.2))) * vLit;   // (stylized: the far crowns in the near ones' palette)
        #else
        diffuseColor.rgb *= pow(vColor.rgb, vec3(2.2)) * vLit;
        #endif
        #ifdef MN_CLUMP
        diffuseColor.rgb *= mnClump(vClump);
        #endif
        #ifdef USE_MAP
        {
          vec2 mnTs = vMapUv * uFlora.x;
          diffuseColor.a *= 1.0 + uFlora.y * max(0.0, 0.5 * log2(max(dot(dFdx(mnTs), dFdx(mnTs)), dot(dFdy(mnTs), dFdy(mnTs)))));
        }
        #endif`);
    if (card) shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uFlora;');
  };
  mat.customProgramCacheKey = () => `matanui-prop-ring-10-${side}-${card}-${gone}-h${+HARD_LOD}-s${(mat.defines && mat.defines.MN_STYLE) || 0}-c${(mat.defines && mat.defines.MN_CLUMP) || 0}-${STYLE_SHADER_VERSION}`;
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

/** One square of a level no sink is kept for: without the terrain's tiles, every thing stands on the finest ground. */
function levelFallback() {
  const t = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
  t.needsUpdate = true;
  return t;
}

/** One grey texel for each of the scanned rocks' sheets (a build without them still draws, plainly). */
function rockFallback() {
  const texel = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
  return { colour: texel(128, 128, 128, 255), relief: texel(128, 128, 255, 255), sheet: null };
}

/** One grey texel for each of the flora kit's pictures (a build without them still draws, plainly). */
function floraFallback() {
  const texel = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
  return { atlas: texel(128, 140, 100, 255), barkC: texel(110, 96, 80, 255), barkN: texel(128, 128, 255, 255), bark: null };
}

/** How far the light may turn (the cosine of the angle) before what throws a shadow is chosen again. */
const LIGHT_TURN = Math.cos(2 * Math.PI / 180);

const srgbToLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** A typed array that grows: `a` holds it, `length` of it is filled. */
class Run {
  constructor(Type) { this.Type = Type; this.a = new Type(4096); this.length = 0; }
  /** Room for `n` more; the index of the first. */
  more(n) {
    const at = this.length, need = at + n;
    if (need > this.a.length) { const b = new this.Type(Math.max(need, this.a.length * 2)); b.set(this.a.subarray(0, at)); this.a = b; }
    this.length = need;
    return at;
  }
  push(...v) { const at = this.more(v.length); for (let i = 0; i < v.length; i++) this.a[at + i] = v[i]; }
  /** A copy of what is filled. */
  cut() { return this.a.slice(0, this.length); }
}
/** The sphere round points `pos` (their box's middle, as three's computeBoundingSphere). */
function sphereOf(pos, out) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, r = 0;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i] - cx, y = pos[i + 1] - cy, z = pos[i + 2] - cz; r = Math.max(r, x * x + y * y + z * z); }
  out.center.set(cx, cy, cz); out.radius = Math.sqrt(r);
  return out;
}
const linearToSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/**
 * @param {object} o
 * @param {{register:Function, uniforms:object}} [o.style] the semi-stylized look's switch (style.js createStyle);
 *   absent: never stylized
 * @param {object} o.world decodeWorld()'s result
 * @param {object} o.store parseProps()'s result
 * @param {Map<string, object>} o.kits kit name -> parseKit()'s result
 * @param {import('./ground.js').Ground} o.ground heights; it is given the solid things as obstacles
 * @param {THREE.DataArrayTexture} o.layers the ground materials' textures
 * @param {number[][]} o.means their mean colours, linear (terrainMaterial.js layerMeans)
 * @param {number[]} [o.tiles] metres one repeat of each one's texture covers (terrainMaterial.js materialTiles); a rock
 *   reads its stone at that size times cfg.stoneScale (absent: every one CONFIG's terrain tileMeters)
 * @param {THREE.Texture} o.surface the island's far-view colour and the canopy's shade (surface.png)
 * @param {number[]} o.sun unit vector toward the light at first (update() is given it as it moves)
 * @param {{uniforms:object}} [o.horizon] the island's horizon (horizon.js): the mountains' shadows, wherever the light is
 * @param {?(x:number, z:number) => number} o.canopyAt how much of the sky the trees close there (0..1); null when the
 *   island's data has no canopy (then none shades, and only the models named in `sheet.apart` stand on their own)
 * @param {number} o.canopyShade how much of the sun the ground under closed canopy loses
 * @param {object} o.cfg CONFIG.matanui.props
 * @param {{atlas:THREE.Texture, barkC:THREE.Texture, barkN:THREE.Texture, bark:object}} [o.flora] the flora kit's
 *   pictures (matanui.js floraTextures): the foliage atlas, the bark sheet's colour and relief, its layout
 *   (barkdetail.json). Without them its cards and bark draw from one grey texel.
 */
export function createProps(o) {
  const { world, store, ground } = o;
  const low = LOW_PROPS && o.cfg.low ? o.cfg.low : null;
  const cfg = low ? { ...o.cfg, detail: { ...o.cfg.detail, ...low.detail } } : o.cfg;
  const canopyAt = o.canopyAt || (() => 0);
  const g = world.grid, materials = world.meta.materials;
  const layerOf = (name) => Math.max(0, materials.findIndex((m) => m.name === name));
  const group = new THREE.Group();
  group.name = 'props';
  const F = cfg.fade;
  // the one schedule the instances and the rings share (propsData.js fadeEdges)
  const rule = { fine: cfg.detail.fine, near: cfg.detail.near, kinds: detailKinds(cfg.detail), mid: cfg.mid, far: cfg.far, reach: cfg.reach, plantReach: F.plantReach, unit: F.unit };
  const band = F.band;

  const sky = o.horizon || horizonFallback();
  const flora = o.flora || floraFallback();
  const barkCells = flora.bark ? flora.bark.cells : [];
  const barkCols = flora.bark ? flora.bark.cols : 1, barkRows = flora.bark ? Math.ceil(flora.bark.count / flora.bark.cols) : 1;
  // the scanned rocks' sheets (tools/envassets/scan_rocks.py; loader.js rockTextures): colour, relief, their layout
  const rock = o.rock || rockFallback();
  const rockCols = rock.sheet ? rock.sheet.cols : 1, rockRows = rock.sheet ? Math.ceil(rock.sheet.count / rock.sheet.cols) : 1;
  const rockWide = rock.colour.image && rock.colour.image.width ? rock.colour.image.width : rockCols;
  const rockMean = rock.sheet ? sheetMeans(rock.sheet.cells, SHEET_FULL.rock) : [];   // (its means are bytes)
  const U = {
    ...sky.uniforms,
    tFoliage: { value: flora.atlas }, tBarkC: { value: flora.barkC }, tBarkN: { value: flora.barkN },
    uFlora: { value: new THREE.Vector2(flora.atlas.image && flora.atlas.image.width ? flora.atlas.image.width : 1, cfg.cardMip) },
    uBark: { value: new THREE.Vector4(barkCols, barkRows, cfg.barkMargin, cfg.barkRelief) },
    tRockC: { value: rock.colour }, tRockN: { value: rock.relief },
    uRock: { value: new THREE.Vector4(rockCols, rockRows, cfg.rockMargin ?? 0.004, Math.max(0, Math.log2(rockWide / rockCols))) },
    uRockRelief: { value: cfg.rockRelief ?? 1 },
    tLayers: { value: o.layers }, tSurface: { value: o.surface },
    uSurf: { value: new THREE.Vector4(g.x0, g.z0, 1 / (g.nx * g.cell), 1 / (g.nz * g.cell)) },
    uSurfHalf: { value: new THREE.Vector2(0.5 / g.nx, 0.5 / g.nz) },
    uMean: { value: o.means.map((c, i) => new THREE.Vector4(c[0], c[1], c[2], 1 / ((o.tiles && o.tiles[i]) || CONFIG.matanui.terrain.tileMeters))) },
    uTile: { value: 1 / cfg.stoneScale }, uCap: { value: cfg.cap }, uSunComp: { value: 1 }, uFill: { value: cfg.fill }, uThrough: { value: cfg.through || 0 },
    uLeafHue: { value: new THREE.Vector2(cfg.leafHue[0], cfg.leafHue[1]) }, uCrown: { value: new THREE.Vector2(cfg.crown[0], cfg.crown[1]) },
    uTime: { value: 0 }, uSway: { value: cfg.sway },
    // LEAF_SUN's lift toward the light, in the sun's depth units (its shadow camera spans 1 .. 2 x the shadow distance m)
    uLeafLift: { value: (cfg.leafShadowLift ?? 0.35) / Math.max(1, CONFIG.matanui.atmosphere.shadow.distance * 2 - 1) },
    uBand: { value: new THREE.Vector3(band[0], band[1], band[2]) }, uEye: { value: new THREE.Vector3() },
    // the see-through (SEE_DISCARD): the point on him the camera keeps in view; (on, outer², 1 / (outer² - inner²))
    uSeeAt: { value: new THREE.Vector3() }, uSee: { value: seeUniform(cfg.see) },
    // the level the terrain draws over each finest tile's square (terrainTiles.js): without the tiles, one square of a
    // level no sink is kept for (every thing on the finest ground)
    tLevel: { value: o.terrain ? o.terrain.levelTexture : levelFallback() },
    uLevelGrid: { value: o.terrain ? o.terrain.levelGrid : new THREE.Vector4(0, 0, 0, 1) },
  };
  const mats = Object.fromEntries(KINDS.map((k) => [k, propMaterial(k, U, o.means.length, o.style || null)]));
  const depthMats = Object.fromEntries(KINDS.map((k) => [k, propDepthMaterial(k, U)]));
  // a rock's stone: an index into the data's own list of stones (island.json props.stones); older data gave the
  // ground material it lay on, read through cfg.stoneOf
  const stoneNames = world.meta.props && world.meta.props.stones;
  const stoneLayer = stoneNames ? stoneNames.map(layerOf) : cfg.stoneOf.map(layerOf);
  const cellsFor = (m) => Math.ceil(m / store.cell);
  const E = new Float32Array(5);                                    // (scratch: one thing's edges)
  /** A thing's edges (propsData.js fadeEdges): model m at size s, drawn as `kind` (an instance's: kindAt). */
  const edgesOf = (m, s, out = E, kind = m.kind) => fadeEdges(m.span * s, kind, rule, out, m.goneK, m.midK);
  // how far out an instance of a level can be wanted: its outer edge, the half band past it, the refresh to spare
  const spare = (e) => e + fadeBand(e, band) / 2 + cfg.refresh;

  // shadows of both instance levels: those that can throw one into the sun's shadow map come first in each mesh,
  // whichever way the camera faces, and the shadow pass draws only those
  function shadowCount() { this.userData.full = this.count; this.count = Math.min(this.count, this.userData.shadow); }
  function shadowDone() { this.count = this.userData.full; }
  // the shadow camera's frame (atmosphere.js: it looks down the light's direction at the viewer, `shadowHalf` m to
  // either side): x across the light, y up its view. The light moves with the hour: the frame with it (aimShadow)
  const sz = new THREE.Vector3(o.sun[0], o.sun[1], o.sun[2]).normalize();
  const sx = new THREE.Vector3(), sy = new THREE.Vector3(), lastLight = new THREE.Vector3();
  const aimShadow = (d) => { sz.copy(d).normalize(); sx.set(sz.z, 0, -sz.x).normalize(); sy.crossVectors(sz, sx); };
  aimShadow(sz);
  const shadowHalf = o.shadowHalf || 0;
  /** Whether a thing (foot at x, y, z; `top` m tall, `r` m about its stem) can throw a shadow into the map about the viewer. */
  const castsInto = (x, y, z, top, r) => {
    const dx = x - viewer.x, dy = y - viewer.y, dz = z - viewer.z, h = shadowHalf + r + cfg.refresh;
    if (Math.abs(dx * sx.x + dz * sx.z) > h) return false;
    const y0 = dx * sy.x + dy * sy.y + dz * sy.z, y1 = y0 + top * sy.y;
    return Math.max(y0, y1) >= -h && Math.min(y0, y1) <= h;
  };

  // ---- the models: two instanced levels (an instanced mesh per material), the two coarse ones kept as plain arrays ----
  // which models are ground (config props.mound): every model of its classes, and the models it names
  const moundClasses = new Set(cfg.mound ? cfg.mound.classes : []), moundModels = new Set(cfg.mound ? cfg.mound.models : []);
  const moundNoClimb = new Set(cfg.mound ? cfg.mound.noClimb : []);
  const moundOf = (m) => !!cfg.mound && (moundClasses.has(m.class) || moundModels.has(m.name));
  const models = store.models.map((m, index) => {
    const kit = o.kits.get(m.kit), src = kit && kit.get(m.name);
    if (!src) return null;                                           // (a kit not made yet: its instances are not drawn)
    const ext = modelExtent(src, cfg.rootSpan ?? Infinity), barkLayer = layerOf(cfg.bark[m.name] || cfg.bark[m.kit] || cfg.bark.default);
    const kind = kindOf(m), span = ext.span;
    // how far it is worth drawing (m per m of span): as far as its coarsest level's faces still cover a few pixels each
    const coarsest = src.lods[3] || src.lods[2] || src.lods[0];
    const coarseTris = coarsest.reduce((t, part) => t + part.index.length / 3, 0);
    const goneK = farReach(cfg.reach, coarseTris, cfg.farFaces);
    // ... and (a rock) from how far that level already looks whole: its faces `midFaces` px² each (propsData fadeEdges)
    const midK = cfg.midFaces ? farReach(Infinity, coarseTris, [cfg.farFaces[0], cfg.midFaces]) : Infinity;
    // how many each level can ever hold of it: the most found anywhere within its widest instance's reach
    const widest = fadeEdges(span * m.scale[1], kind, rule, new Float32Array(5), goneK, midK);
    const caps = [widest[0] > 0 ? mostWithin(store, index, cellsFor(spare(widest[0]))) : 0, widest[1] > widest[0] ? mostWithin(store, index, cellsFor(spare(widest[1]))) : 0];
    const levels = [0, 1].map((lod) => (caps[lod] ? (src.lods[lod] || src.lods[0]) : []).map((part) => {
      const kindOfPart = KINDS.includes(part.material) ? part.material : 'paint';
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
      geo.setAttribute('aCol', new THREE.BufferAttribute(part.color, 4, true));
      if (kindOfPart === 'scanbark' || kindOfPart === 'scan') geo.setAttribute('aCell', new THREE.BufferAttribute(part.cell || new Float32Array(part.position.length / 3 * 2), 2));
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
      // (leaves and leaf cards take the sun's shadow per vertex, LEAF_SUN: not three's soft filter per pixel)
      mesh.castShadow = true; mesh.receiveShadow = !(kindOfPart === 'leaf' || kindOfPart === 'card');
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
    // the horizon's own level of a rock: its fourth clustered down to about `horizonFaces[0]` faces (propsData
    // coarserLevel), drawn on the instances small enough for those faces to cover no more than `horizonFaces[1]` px²
    // each where the horizon begins (`far[0]`), on the screen of farFaces; a bigger one keeps its fourth there
    let low = null, horizonMost = 0;
    if (kind === KIND.ROCK && cfg.horizonFaces && src.lods[3]) {
      const parts = coarserLevel(src.lods[3], cfg.horizonFaces[0]);
      if (parts !== src.lods[3]) {
        low = parts;
        horizonMost = Math.sqrt(cfg.horizonFaces[1] * parts.reduce((t, part) => t + part.index.length / 3, 0)) * cfg.far[0] / (cfg.farFaces[0] * span);
      }
    }
    // the coarse levels, merged into the rings: an open leaf or painted part is merged with its back faces too
    const coarse = [src.lods[2] || null, src.lods[3] || null, low].map((parts) => parts && parts.map((part) => ({
      part, kind: KINDS.includes(part.material) ? part.material : 'paint',
      twoSided: (part.material === 'leaf' || part.material === 'paint') && openEdges(part) > 0,
    })));
    // (the flora kit's crowns: their cards take their colour from the atlas. A plant or a log closes no sky: no crown)
    const own = m.crownRGB && m.crown > 0 ? m.crownRGB.map(srgbToLinear) : null;
    // (a rock, a log, a stump: the ground's - the height grid of its drawn top, ground.js addMound)
    const mound = moundOf(m) ? moundGrid(src.lods[0], { cell: cfg.mound.cell, cells: cfg.mound.cells, scale: (m.scale[0] + m.scale[1]) / 2 }) : null;
    return { def: m, kind, levels, coarse, horizonMost, top: ext.top, reach: ext.reach, span, goneK, midK, barkLayer, crown: own || (cn ? crown.map((c) => c / cn) : null), crownR: m.crown || 0,
      mound, climb: !moundNoClimb.has(m.name) };
  });
  // the near ring's radius: the furthest any instance can be wanted
  const nearMost = Math.max(0, ...models.map((m) => {
    if (!m) return 0;
    const e = fadeEdges(m.span * m.def.scale[1], m.kind, rule, new Float32Array(5), m.goneK, m.midK);
    return e[1] > 0 ? spare(e[1]) : 0;
  }));
  // ... and a small plant's: the cells beyond it are read without their plants (propsData.js forEachNear)
  const plantMost = Math.max(0, ...models.map((m) => {
    if (!m || m.kind !== KIND.PLANT) return 0;
    const e = fadeEdges(m.span * m.def.scale[1], m.kind, rule, new Float32Array(5), m.goneK, m.midK);
    return e[1] > 0 ? spare(e[1]) : 0;
  }));

  // ---- which crowned trees stand on their own (propsData.js instanceKind): each keeps its far level out to its reach
  // in the horizon ring, and the sheet is raised only over the rest, the closed forest ----
  const lone = new Uint8Array(store.count);
  let lonely = 0;
  for (let p = 0; p < store.count; p++) {
    const m = models[store.model(p)];
    if (m && m.kind === KIND.TREE && instanceKind(m.def, o.canopyAt ? o.canopyAt(store.x(p), store.z(p)) : 1, cfg.sheet) === KIND.LONE) { lone[p] = 1; lonely++; }
  }
  /** The kind instance p (of model m) is drawn as. */
  const kindAt = (p, m) => (lone[p] ? KIND.LONE : m.kind);

  const stats = { lone: lonely, near: 0, fine: 0, shadows: 0, refills: 0, solids: 0, obstacles: 0, solidCells: 0, solidPending: 0, solidMs: 0, midBlocks: 0, midTriangles: 0, farBlocks: 0, farTriangles: 0, horizonBlocks: 0, horizonTriangles: 0, ringDrawn: 0, built: 0, buildMs: 0, lead: 0 };

  /** The look of instance i: [texture layer, the layer whose mean colour caps a stone (a plant: its hue), shade] for a part of `kind`. */
  const lookOf = (i, kind, barkLayer, out) => {
    const hue = store.hue(i);
    const stony = kind === 'stone' || kind === 'scan';
    out[0] = stony ? stoneLayer[hue] ?? 0 : barkLayer;
    out[1] = stony ? out[0] : hue;                          // (a stone's cap takes its own stone's colour)
    out[2] = cfg.shade[0] + (cfg.shade[1] - cfg.shade[0]) * store.shade(i) / 15;
    return out;
  };

  // ---- where each instance rests: on the ground at its axis, a rock with a foot (propsData propFoot) at the lowest
  // ground under it, a cliff with a back sunk into its hill (propsData propSeat; worked out once per instance, when
  // first needed) ----
  const seats = new Float32Array(store.count).fill(NaN);
  const terrainAt = (x, z) => ground.terrain(x, z);
  // ... and on each coarse level of the drawn ground (propsData levelSinks; the shader picks the one drawn under it:
  // mnSink), worked out once per instance, when first needed
  const coarse = o.terrain ? Math.min(SINKS, o.terrain.layout.levels - 1) : 0;
  const drawnAt = coarse ? (L, x, z) => drawnHeight(world.field, o.terrain.layout, L, x, z) : null;
  const lattices = coarse ? Array.from({ length: coarse }, (_, L) => levelLattice(o.terrain.layout, L)) : [], latticeAt = (L) => lattices[L];
  const sinks = coarse ? new Float32Array(store.count * SINKS).fill(NaN) : null, sinkOut = new Float32Array(coarse), NO_SINK = new Float32Array(SINKS);
  /** Instance i's sinks on the coarse levels (m, within what the rings keep): SINKS values from sinks[i * SINKS]. */
  function sinkOf(i, m, x, z, s) {
    if (!coarse || !m || store.lift(i)) return NO_SINK;                // (on a terrace: that does not sink with the drawn ground)
    const q = i * SINKS;
    if (sinks[q] !== sinks[q]) {
      levelSinks(m.def, x, z, s, store.yaw(i), terrainAt, drawnAt, sinkOut, world.field, latticeAt);
      for (let L = 0; L < SINKS; L++) sinks[q + L] = L < coarse ? Math.max(-SINK_MOST, Math.min(SINK_MOST, sinkOut[L])) : 0;
    }
    return sinks.subarray(q, q + SINKS);
  }
  /** The height instance `i` (of model `m`, at x, z, size s) stands at. */
  function seat(i, m, x, z, s) {
    if (!m || !(propFoot(m.def) || m.def.back)) return ground.terrain(x, z) + store.lift(i);
    let y = seats[i];
    if (y !== y) y = seats[i] = propSeat(m.def, x, z, s, store.yaw(i), terrainAt, world.field) + store.lift(i);
    return y;
  }

  // ---- near: refill the instanced meshes from what stands in the camera's wedge ----
  const look3 = [0, 0, 0];
  const last = { x: Infinity, z: Infinity, dx: 0, dz: 0, half: 0, all: true };
  // which level's mesh holds each instance since the last refill (for checks: `presence`)
  const held = [new Uint32Array(store.count), new Uint32Array(store.count)], seen = new Uint32Array(store.count);
  let refillNo = 0;
  // how far from the viewer a thing may stand and still shade the map's far edge (the sun at its height, the
  // tallest crown, the margin)
  const tallest = Math.max(0, ...models.map((m) => (m ? m.top * m.def.scale[1] : 0)));
  // (the light moves with the hour: worked out at each refill, for where it stands then)
  const shadowReach = () => Math.min((shadowHalf + 16 + cfg.refresh) / Math.max(0.25, sz.y) + tallest, low ? low.casterMost : Infinity);
  /** Upload the first n items of an instanced attribute. */
  const upTo = (attr, n) => { attr.clearUpdateRanges(); attr.addUpdateRange(0, n * attr.itemSize); attr.needsUpdate = true; };
  /** Put instance i into the meshes of one level, with that level's two edges. */
  function put(lv, lod, i, x, z, s, ein, eout) {
    const a = store.yaw(i), c = Math.cos(a) * s, sn = Math.sin(a) * s, py = seat(i, models[store.model(i)], x, z, s);
    const sink6 = sinkOf(i, models[store.model(i)], x, z, s)[SINKS - 1];   // (an instance is drawn on the 6 m level at the coarsest)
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
      L[k * 4] = look3[0]; L[k * 4 + 1] = look3[1]; L[k * 4 + 2] = look3[2]; L[k * 4 + 3] = sink6;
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
      const s = store.size(i), d = Math.sqrt(dx * dx + dz * dz), e = edgesOf(m, s, E, kindAt(i, m));
      if (e[1] <= 0 || d >= spare(e[1]) || (!shadow && see && !see(dx, dz, m.reach * s + cfg.refresh))) return;
      let any = false;
      if (e[0] > 0 && d < spare(e[0])) { put(m.levels[0], 0, i, x + dx, z + dz, s, -1, e[0]); fine++; any = true; }
      if (e[1] > e[0] && d > e[0] - fadeBand(e[0], band) / 2 - cfg.refresh) { put(m.levels[1], 1, i, x + dx, z + dz, s, e[0], e[1]); any = true; }
      if (any) n++;
    };
    // first those that can throw a shadow into the map about the viewer, in every direction: each mesh draws only
    // its first ones into the shadow map
    if (shadowHalf > 0) {
      // (a plant further from the eye than any is drawn is not taken: those cells are read without theirs)
      const plantsTo = plantMost + Math.hypot(viewer.x - x, viewer.z - z);
      forEachNear(store, viewer.x, viewer.z, shadowReach(), (i, dx, dz) => {
        const m = models[store.model(i)];
        if (!m) return;
        const px = viewer.x + dx, pz = viewer.z + dz, s = store.size(i);
        if (castsInto(px, ground.terrain(px, pz) + store.lift(i), pz, m.top * s, m.reach * s)) take(i, px - x, pz - z, true);
      }, plantsTo);
    }
    let shadows = 0;
    for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) { p.mesh.userData.shadow = p.mesh.count; shadows += p.mesh.count; }
    forEachNear(store, x, z, nearMost, (i, dx, dz) => take(i, dx, dz, false), plantMost);
    for (const m of models) if (m) for (const lv of m.levels) for (const p of lv) {
      p.mesh.visible = p.mesh.count > 0;
      p.mesh.castShadow = p.mesh.userData.shadow > 0;               // (none of its instances casts: out of the shadow pass)
      // (only the instances filled go up to the GPU, not the whole capacity)
      if (p.mesh.count) { upTo(p.mesh.instanceMatrix, p.mesh.count); upTo(p.look, p.mesh.count); upTo(p.fade, p.mesh.count); }
    }
    stats.near = n; stats.fine = fine; stats.shadows = shadows; stats.refills++;
    last.x = x; last.z = z; last.all = !see;
    lastLight.copy(sz);
  }

  // ---- mid, far and horizon: one merged mesh per block of cells ----
  // (lit on the GPU by the scene's lights as they are each frame: ringMaterial; `L` is what update() keeps current)
  const L = {
    uLDir: { value: sz.clone() }, uLSun: { value: new THREE.Color() }, uLSky: { value: new THREE.Color() }, uLGround: { value: new THREE.Color() },
    uFarK: { value: new THREE.Vector2(cfg.farLight[0], cfg.farLight[1]) },
  };
  const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  /** How much of the light the canopy lets through `up` m above the foot of a thing where the canopy shades `under` (0..1). */
  const through = (under, up) => under + (1 - under) * smooth(cfg.crown[0], cfg.crown[1], up);
  const toByte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  /** A colour channel (linear, 0..1) as its sRGB byte, from a table: a block of the mid ring asks for some fifty thousand. */
  const SRGB = new Uint8Array(16385).map((_, i) => toByte(linearToSrgb(i / 16384)));
  const srgbByte = (v) => SRGB[v >= 1 ? 16384 : v > 0 ? (v * 16384 + 0.5) | 0 : 0];
  // One block's vertex arrays as it is built: typed arrays that grow and are used again for the next block (runs()). As
  // plain arrays they were 5-10 MB of garbage a block, and collecting it stopped the owner's tablet for 100 ms at a time.
  const spareRuns = [];
  const runs = () => { const B = spareRuns.pop() || { pos: new Run(Float32Array), col: new Run(Uint8Array), nrm: new Run(Int8Array), thing: new Run(Uint8Array), sink: new Run(Int8Array), idx: new Run(Uint32Array), uv: new Run(Uint16Array) }; for (const k in B) B[k].length = 0; return B; };
  const sinkByte = (v) => Math.max(-127, Math.min(127, Math.round(v / SINK_Q)));
  // a scanned bark cell's mean colour (linear), for the merged rings: they draw it without its picture
  const barkMean = sheetMeans(barkCells, SHEET_FULL.bark);
  /**
   * Merge instance p (model m, size s), at representation `rep` from its kit level `level`, into the buffers: placed,
   * coloured, with its normals and the canopy's shade where it stands; each vertex carrying its foot and its two
   * edges in `unit` m.
   */
  function mergeThing(B0, p, m, s, level, rep, unit, BC = B0) {
    // (the horizon's level on an instance small enough for it; else, or a model without it, the next finer level)
    const parts = (level === 2 && s <= m.horizonMost ? m.coarse[2] : null) || m.coarse[Math.min(level, 1)] || m.coarse[0];
    if (!parts) return 0;
    const e = edgesOf(m, s, E, kindAt(p, m));
    const ein = Math.round(e[rep - 1] / unit), eout = Math.round(e[rep] / unit);
    const x = store.x(p), z = store.z(p), y = seat(p, m, x, z, s), a = store.yaw(p), c = Math.cos(a), sn = Math.sin(a);
    const under = 1 - o.canopyShade * canopyAt(x, z), hue = store.hue(p) / 15 - 0.5;
    const sk = sinkOf(p, m, x, z, s), s0 = sinkByte(sk[0]), s1 = sinkByte(sk[1]), s2 = sinkByte(sk[2]);
    let tris = 0;
    for (const entry of parts) {
      const { kind, twoSided } = entry, card = kind === 'card', B = card ? BC : B0;
      if (card && BC === B0) continue;                       // (a ring without a material for cards does not draw them)
      lookOf(p, kind, m.barkLayer, look3);
      const { P, N, L, cap, keep, scan, uv, I } = entry.flat || (entry.flat = flatPart(entry.part, kind));
      const leaf = kind === 'leaf' || card, t0 = leaf ? 1 + cfg.leafHue[0] * hue : 1, t2 = leaf ? 1 - cfg.leafHue[1] * hue : 1;
      const stone = kind === 'stone' || kind === 'scan', M0 = stone ? o.means[look3[0]] : null, M1 = stone ? o.means[look3[1]] : null, shade = look3[2];
      const nv = P.length / 3, nk = 127 * ringNormalLength(kind);             // (a crown's at half length: lit through from behind)
      for (let side = 0; side < (twoSided && !card ? 2 : 1); side++) {
        const flip = side ? backNormal(kind) : 1;                             // (a back face: CROWN_LIT keeps its normal)
        const base = B.pos.length / 3, i3 = B.pos.more(nv * 3), i4 = B.col.more(nv * 4);
        B.nrm.more(nv * 3); B.thing.more(nv * 4); B.sink.more(nv * 4);
        const pos = B.pos.a, nrm = B.nrm.a, col = B.col.a, thing = B.thing.a, sink = B.sink.a;
        if (card) { const u = B.uv.more(nv * 2); B.uv.a.set(uv, u); }
        for (let v = 0, j = 0, q = i4, w = i3; v < nv; v++, j += 3, q += 4, w += 3) {
          const lx = P[j] * s, ly = P[j + 1] * s, lz = P[j + 2] * s, vx = x + lx * c + lz * sn, vz = z - lx * sn + lz * c;
          pos[w] = vx; pos[w + 1] = y + ly; pos[w + 2] = vz;
          nrm[w] = Math.round((N[j] * c + N[j + 2] * sn) * flip * nk);
          nrm[w + 1] = Math.round(N[j + 1] * flip * nk);
          nrm[w + 2] = Math.round((-N[j] * sn + N[j + 2] * c) * flip * nk);
          let r = L[j], g = L[j + 1], b = L[j + 2];
          if (stone) {
            // (a scanned rock far away: the island's stone and its scan's mean colour, mixed as near)
            const k = cap[v] * cfg.cap, n = 1 - k, own = 1 - keep[v];
            r = (M0[0] * own + scan[j]) * r * n + M1[0] * k;
            g = (M0[1] * own + scan[j + 1]) * g * n + M1[1] * k;
            b = (M0[2] * own + scan[j + 2]) * b * n + M1[2] * k;
          }
          col[q] = srgbByte(r * t0 * shade); col[q + 1] = srgbByte(g * shade); col[q + 2] = srgbByte(b * t2 * shade);
          col[q + 3] = toByte(through(under, ly));
          // its foot from this vertex in quarter metres (a forest giant's crown reaches 28 m: within the byte's 32)
          thing[q] = Math.max(0, Math.min(255, Math.round((x - vx) * 4) + 128)); thing[q + 1] = Math.max(0, Math.min(255, Math.round((z - vz) * 4) + 128));
          thing[q + 2] = ein; thing[q + 3] = eout;
          sink[q] = s0; sink[q + 1] = s1; sink[q + 2] = s2; sink[q + 3] = 0;
        }
        const at = B.idx.more(I.length), idx = B.idx.a, o1 = side ? 2 : 1, o2 = side ? 1 : 2;
        for (let j = 0; j < I.length; j += 3) { idx[at + j] = base + I[j]; idx[at + j + 1] = base + I[j + o1]; idx[at + j + 2] = base + I[j + o2]; }
        tris += I.length / 3;
      }
    }
    return tris;
  }
  /** What mergeThing reads of a part, once for all its instances: its colour linear (a bark cell's mean in it), a scanned rock's share of its own. */
  function flatPart(part, kind) {
    const P = Float32Array.from(part.position), N = Float32Array.from(part.normal), C = part.color, n = P.length / 3;
    const L = new Float32Array(n * 3), cap = new Float32Array(n), keep = new Float32Array(n), scan = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) {
      const cell = part.cell ? Math.round(part.cell[v * 2]) : -1, bark = kind === 'scanbark' && cell >= 0 ? barkMean[cell] : null, rock = kind === 'scan' && cell >= 0 ? rockMean[cell] : null;
      if (rock) keep[v] = part.cell[v * 2 + 1];
      cap[v] = C[v * 4 + 3] / 255;
      for (let ch = 0; ch < 3; ch++) {
        L[v * 3 + ch] = srgbToLinear(C[v * 4 + ch] / 255) * (bark ? bark[ch] : 1);
        if (rock) scan[v * 3 + ch] = rock[ch] * keep[v];
      }
    }
    return { P, N, L, cap, keep, scan, I: Uint32Array.from(part.index), uv: kind === 'card' ? Uint16Array.from(part.uv, (u) => Math.round(u * 65535)) : null };
  }
  /** One block's mesh from its buffers (null when it holds nothing). */
  function blockMesh(B, material, name) {
    if (!B.idx.length) return null;
    const n = B.pos.length / 3, pos = B.pos.cut();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(B.col.cut(), 4, true));
    geo.setAttribute('normal', new THREE.BufferAttribute(B.nrm.cut(), 3, true));
    geo.setAttribute('aThing', new THREE.BufferAttribute(B.thing.cut(), 4));
    geo.setAttribute('aSink', new THREE.BufferAttribute(B.sink.cut(), 4));
    if (B.uv.length) geo.setAttribute('uv', new THREE.BufferAttribute(B.uv.cut(), 2, true));
    geo.setIndex(new THREE.BufferAttribute(n > 65535 ? B.idx.cut() : Uint16Array.from(B.idx.a.subarray(0, B.idx.length)), 1));
    geo.boundingSphere = sphereOf(pos, new THREE.Sphere());
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    return { mesh, tris: B.idx.length / 3 };
  }
  /** Every instance in block (bx, bz) of `B` cells a side (and in a cell's border round it, when `border`). */
  function eachIn(bx, bz, B, fn, border = 0, plants = true) {
    for (let k = Math.max(0, bz * B - border); k < Math.min(store.rows, (bz + 1) * B + border); k++) for (let i = Math.max(0, bx * B - border); i < Math.min(store.cols, (bx + 1) * B + border); i++) {
      const cell = k * store.cols + i;
      // (`plants` false: a cell's tail of small plants is not read - parseProps `smallFrom`)
      for (let p = store.offsets[cell], e = plants ? store.offsets[cell + 1] : store.smallFrom[cell]; p < e; p++) {
        const m = models[store.model(p)];
        if (m) fn(p, m, i >= bx * B && i < (bx + 1) * B && k >= bz * B && k < (bz + 1) * B);
      }
    }
  }
  /**
   * A ring of merged blocks (with `cardMaterial`, a block's foliage cards are a mesh of their own).
   * @param {number} rep the representation it draws (2: mid, 3: far, 4: the horizon's rocks and lone trees)
   * @param {number} level which of a model's coarse levels it is made of (0: the kits' third, 1: their fourth, 2: a
   *   rock's horizon level where its instance is small enough, mergeThing)
   * @param {number} B cells along a block's side
   * @param {number} reach how far from the camera blocks are built, m
   * @param {number} [inner] where the ring begins, m (no block is built nearer)
   */
  function makeRing(name, rep, level, B, reach, material, unit, inner = 0, sheet = false, cardMaterial = null) {
    const blocks = new Map();
    // A block is built a thing at a time (a generator that gives the frame back once the frame's budget, `until`, is
    // spent), so a large block is spread over several frames instead of one long stall (audit 04 B6).
    let until = Infinity;
    const over = () => performance.now() >= until;
    function* build(bx, bz) {
      const buf = runs(), cards = cardMaterial ? runs() : buf;
      try {
      let tris = 0;
      // its things, farthest-ending first (byReach), with their edges in the ring as the shader has them: what the
      // block cannot show from where the viewer stands is then a head and a tail of its index buffer (cutBlocks)
      const things = [];
      eachIn(bx, bz, B, (p, m, inside) => {
        if (!inside) return;
        const s = store.size(p), e = edgesOf(m, s, E, kindAt(p, m));
        if (hasRep(e, rep)) things.push({ p, m, s, ein: Math.round(e[rep - 1] / unit) * unit, eout: Math.round(e[rep] / unit) * unit });
      }, 0, rep <= 2);                                               // (a plant is drawn no further than the mid ring)
      things.sort(byReach);
      if (over()) yield;
      const n = things.length + (sheet ? 1 : 0);
      const ein = new Float32Array(n), eout = new Float32Array(n), at = new Uint32Array(n + 1), atCards = cards !== buf ? new Uint32Array(n + 1) : at;
      let j = 0;
      if (sheet) {                                                   // (the sheet first: it reaches the horizon)
        buildSheet(bx, bz, B, buf, unit);
        ein[0] = Math.round(cfg.far[0] / unit) * unit; eout[0] = Math.round(cfg.far[1] / unit) * unit;
        j = 1; at[1] = buf.idx.length;
      }
      for (const t of things) {
        tris += mergeThing(buf, t.p, t.m, t.s, level, rep, unit, cards);
        ein[j] = t.ein; eout[j] = t.eout; j++;
        at[j] = buf.idx.length; if (atCards !== at) atCards[j] = cards.idx.length;
        if (over()) yield;
      }
      const plain = blockMesh(buf, material, `${name}:${bx}:${bz}`);
      if (over()) yield;
      const leaves = cards !== buf ? blockMesh(cards, cardMaterial, `${name}:${bx}:${bz}:cards`) : null;
      if (!plain && !leaves) return null;
      if (plain) plain.mesh.userData.at = at;
      if (leaves) leaves.mesh.userData.at = atCards;
      const { lim, minIn } = spanLimits(ein, eout, band, 1);
      const cut = { lim, minIn, meshes: [plain, leaves].filter(Boolean).map((b) => b.mesh) };
      if (!leaves) return { mesh: plain.mesh, tris: plain.tris, ...cut };
      if (!plain) return { mesh: leaves.mesh, tris: leaves.tris, ...cut };
      // (both: one object for the ring to add and drop)
      const both = new THREE.Group();
      both.name = `${name}:${bx}:${bz}`;
      both.add(plain.mesh, leaves.mesh);
      both.matrixAutoUpdate = false;
      return { mesh: both, tris: plain.tris + leaves.tris, ...cut };
      } finally { spareRuns.push(buf); if (cards !== buf) spareRuns.push(cards); }   // (given up half way too)
    }
    let pending = null;                     // the block being built: { bx, bz, key, it }
    const drop = (obj) => obj.traverse((c) => { if (c.geometry) c.geometry.dispose(); });
    return {
      name, blocks, B,
      /**
       * Build the nearest block the ring lacks about (x, z) - or about where the viewer is heading, `lead` - and
       * drop the ones left behind; false when there was nothing to build.
       */
      step(x, z, lead, deadline = Infinity) {
        until = deadline;
        // (a block half built that the viewer has left behind is given up)
        if (pending && blockStale(store, B, pending.bx, pending.bz, x, z, reach * cfg.keep, inner, reach * (cfg.keep - 1), lead)) { pending.it.return(); pending = null; }
        if (!pending) {
          const want = nextBlock(store, B, x, z, reach, (i, k) => blocks.has(blockKey(i, k)), inner, lead);
          if (want) pending = { bx: want[0], bz: want[1], key: blockKey(want[0], want[1]), it: build(want[0], want[1]) };
        }
        const worked = !!pending;
        if (pending) {
          let r;
          do r = pending.it.next(); while (!r.done && performance.now() < until);
          if (r.done) {
            const b = r.value;
            blocks.set(pending.key, b);
            if (b) { group.add(b.mesh); stats[`${name}Triangles`] += b.tris; stats.built++; }
            pending = null;
          }
        }
        for (const [key, b] of blocks) {
          if (!blockStale(store, B, key % 4096, Math.floor(key / 4096), x, z, reach * cfg.keep, inner, reach * (cfg.keep - 1), lead)) continue;
          if (b) { group.remove(b.mesh); drop(b.mesh); stats[`${name}Triangles`] -= b.tris; }
          blocks.delete(key);
        }
        stats[`${name}Blocks`] = blocks.size;
        return worked;
      },
      /** Whether the block that holds instance p is built (it is drawn there, if this ring draws it). */
      holds(p) {
        const c = cellAt(store, store.x(p), store.z(p));
        return blocks.has(blockKey(Math.floor((c % store.cols) / B), Math.floor(Math.floor(c / store.cols) / B)));
      },
      dispose() { for (const b of blocks.values()) if (b) drop(b.mesh); material.dispose(); if (cardMaterial) cardMaterial.dispose(); },
    };
  }
  /**
   * The horizon's sheet over block (bx, bz): a grid of `sheet.cell` m; a point under a crown is raised to it (the
   * highest that covers it, domed: full height at its middle, `sheet.edge` of it at its rim), a point under none
   * stays on the ground, and only the squares that touch a crown are drawn. Trees of the cells around the block
   * count too, so that neighbouring sheets meet; a lone tree does not (it is drawn by itself, kindAt). It is drawn
   * from far[0] to far[1], by each point's own distance.
   */
  function buildSheet(bx, bz, B, buf, unit) {
    const rough = cfg.sheet.rough || 0, SC = cfg.sheet.cell, n = Math.round(B * store.cell / SC), w = n + 3;             // (one point more all round: for the slopes at the edge)
    const x0 = store.x0 + bx * B * store.cell, z0 = store.z0 + bz * B * store.cell;
    const top = new Float32Array(w * w).fill(-Infinity), tone = new Float32Array(w * w * 3), tall = new Float32Array(w * w);
    let any = false;
    eachIn(bx, bz, B, (p, m) => {
      if (!m.crown || lone[p]) return;
      const s = store.size(p), x = store.x(p), z = store.z(p), R = Math.max(m.crownR * s, SC * 0.72), T = m.top * s;
      const a0 = Math.max(-1, Math.ceil((x - R - x0) / SC)), a1 = Math.min(n + 1, Math.floor((x + R - x0) / SC));
      const b0 = Math.max(-1, Math.ceil((z - R - z0) / SC)), b1 = Math.min(n + 1, Math.floor((z + R - z0) / SC));
      if (a0 > a1 || b0 > b1) return;
      const y = ground.terrain(x, z) + store.lift(p), hue = store.hue(p) / 15 - 0.5, shade = cfg.shade[0] + (cfg.shade[1] - cfg.shade[0]) * store.shade(p) / 15;
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
        const dx = x0 + a * SC - x, dz = z0 + b * SC - z, d2 = (dx * dx + dz * dz) / (R * R);
        if (d2 > 1) continue;
        const hgt = y + T * (cfg.sheet.edge + (1 - cfg.sheet.edge) * (1 - d2)), v = (b + 1) * w + a + 1;
        if (hgt <= top[v]) continue;
        top[v] = hgt; tall[v] = T;
        tone[v * 3] = m.crown[0] * shade * (1 + cfg.leafHue[0] * hue); tone[v * 3 + 1] = m.crown[1] * shade; tone[v * 3 + 2] = m.crown[2] * shade * (1 - cfg.leafHue[1] * hue);
        any = true;
      }
    }, 1, false);                                                    // (no plant closes the sky)
    if (!any) return;
    // every point's place and height: under a crown the crown, elsewhere the ground; a little off the grid, the same in every block
    const px = new Float32Array(w * w), py = new Float32Array(w * w), pz = new Float32Array(w * w);
    const gx = Math.round((x0 - store.x0) / SC), gz = Math.round((z0 - store.z0) / SC);
    for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++) {
      const v = (b + 1) * w + a + 1, h1 = Math.sin((gx + a) * 12.9898 + (gz + b) * 78.233) * 43758.5453, h2 = Math.sin((gx + a) * 39.3468 + (gz + b) * 11.135) * 24634.6345;
      px[v] = x0 + a * SC + ((h1 - Math.floor(h1)) - 0.5) * SC * cfg.sheet.jitter; pz[v] = z0 + b * SC + ((h2 - Math.floor(h2)) - 0.5) * SC * cfg.sheet.jitter;
      // (a crown's top is not a smooth dome: each point up or down by `rough` of its tree's height, the same in every
      //  block - from far off the canopy reads as clumps of crowns, not as green hills: the owner on 0.34.0, Le-Wahi)
      const h3 = Math.sin((gx + a) * 63.7264 + (gz + b) * 10.873) * 31415.9265;
      py[v] = top[v] > -Infinity ? top[v] + tall[v] * rough * ((h3 - Math.floor(h3)) - 0.5) : ground.terrain(px[v], pz[v]) - 0.5;
    }
    const used = new Int32Array(w * w).fill(-1);
    const ein = Math.round(cfg.far[0] / unit), eout = Math.round(cfg.far[1] / unit);
    const point = (a, b) => {
      const v = (b + 1) * w + a + 1;
      if (used[v] >= 0) return used[v];
      // its slope from the points around it; lit as the trees are
      const nx = py[v - 1] - py[v + 1], nz = py[v - w] - py[v + w], ny = 2 * SC, nl = Math.hypot(nx, ny, nz) / (127 * ringNormalLength(top[v] > -Infinity ? 'crown' : 'ground'));
      let r = tone[v * 3], g2 = tone[v * 3 + 1], b2 = tone[v * 3 + 2];
      if (top[v] > -Infinity) {
        // (a crown's leaves in sun and in shade: lighter where the point stands above its neighbours - a crown's top -
        //  darker in the hollows between crowns, and mottled point by point; sheetTone)
        const k = sheetTone(py[v], (py[v - 1] + py[v + 1] + py[v - w] + py[v + w]) / 4, tall[v], (gx + a) * 7.123 + (gz + b) * 3.917, cfg.sheet);
        r *= k; g2 *= k; b2 *= k;
      } else {                                      // on the ground at a forest's edge: its neighbours' colour, in their shade
        let cnt = 0; r = g2 = b2 = 0;
        for (const q of [v - 1, v + 1, v - w, v + w, v - w - 1, v - w + 1, v + w - 1, v + w + 1]) if (top[q] > -Infinity) { r += tone[q * 3]; g2 += tone[q * 3 + 1]; b2 += tone[q * 3 + 2]; cnt++; }
        const k = cfg.sheet.skirt / Math.max(1, cnt); r *= k; g2 *= k; b2 *= k;
      }
      used[v] = buf.pos.length / 3;
      buf.pos.push(px[v], py[v], pz[v]);
      buf.col.push(srgbByte(r), srgbByte(g2), srgbByte(b2), 255);
      buf.nrm.push(Math.round(nx / nl), Math.round(ny / nl), Math.round(nz / nl));
      buf.thing.push(128, 128, ein, eout);                             // (a point of the sheet fades by its own distance)
      // (... and stands on the ground drawn under it: moved as the ground there is on each coarse level)
      if (coarse) { const f = ground.terrain(px[v], pz[v]); const sinkAt = (L) => (L < coarse ? sinkByte(drawnAt(L, px[v], pz[v]) - f) : 0); buf.sink.push(sinkAt(0), sinkAt(1), sinkAt(2), 0); } else buf.sink.push(0, 0, 0, 0);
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
  const mid = makeRing('mid', 2, 0, cfg.block[0], cfg.mid, ringMaterial(U, L, F.unit, THREE.FrontSide, false, true, o.style || null), F.unit, 0, false, ringMaterial(U, L, F.unit, THREE.DoubleSide, true, true, o.style || null));
  // (it begins where the first fourth level can begin: a rock's, as soon as its middle level ends, with midFaces)
  const farInner = cfg.midFaces ? Math.min(cfg.mid, detailLeast(cfg.detail)) : cfg.mid;
  const far = makeRing('far', 3, 1, cfg.block[1], farTo, ringMaterial(U, L, F.unit, THREE.FrontSide, false, true, o.style || null), F.unit, farInner, false, ringMaterial(U, L, F.unit, THREE.DoubleSide, true, true, o.style || null));
  // (the sheet is seen from under its edge too; the horizon's rocks and lone trees share its blocks, the trees' far
  // pictures as cards)
  const horizon = makeRing('horizon', 4, 2, cfg.block[2], horizonTo, ringMaterial(U, L, F.unit * 4, THREE.DoubleSide, false, false, o.style || null, cfg.sheet.clump || 0), F.unit * 4, farTo, true,
    ringMaterial(U, L, F.unit * 4, THREE.DoubleSide, true, true, o.style || null));
  const rings = [mid, far, horizon];
  const ringOff = new Set();   // (the benchmark's A/B: rings left out by name - setRingOff)

  // ---- each block draws only the run of its things that can show from where the viewer stands ----
  const spanAt = [0, 0], run = [0, 0];
  /**
   * Cut every built block's draw range to its things that can show from (x, z) (drawSpan: those gone before the
   * block's nearest point, and those not begun by its farthest corner, are left out); a block with none is not drawn
   * at all. What is left out is what the shaders would have thrown away pixel by pixel.
   */
  function cutBlocks(x, z) {
    let drawn = 0;
    for (const ring of rings) for (const [key, b] of ring.blocks) {
      if (!b) continue;
      blockSpan(store, ring.B, key % 4096, Math.floor(key / 4096), x, z, spanAt);
      drawSpan(b.lim, b.minIn, spanAt[0], spanAt[1], run);
      const off = ringOff.size > 0 && ringOff.has(ring.name);
      for (const mesh of b.meshes) {
        const at = mesh.userData.at, from = at[run[0]], to = at[run[1]];
        mesh.geometry.setDrawRange(from, to - from);
        mesh.visible = !off && to > from;
        drawn += (to - from) / 3;
      }
    }
    stats.ringDrawn = drawn;
  }

  // ---- solid: trunks and rocks as obstacles round the viewer: nearest cell first within a budget, let go far behind ----
  // (of a solid's tiers up a prop's sides, the pieces the ground round them - or a deck beside them, a village's or a
  // route module's, all laid before the first frame - brings a body to: propsData pieceNear)
  const near = pieceNear(terrainAt, { decks: (x, z, lo, hi) => ground.deckBetween(x, z, lo, hi) });
  const solids = solidStream(store, cfg.solid, (p) => {
    const m = models[store.model(p)];
    if (!m) return null;
    const px = store.x(p), pz = store.z(p), s = store.size(p);
    // a rock, a log, a stump: ground, the height grid of its drawn top where it is drawn (stood and landed on, a wall
    // only where it rises more than a step over a body's feet)
    if (m.mound) return [{ shape: 'mound', x: px, z: pz, s, yaw: store.yaw(p), y: seat(p, m, px, pz, s), g: m.mound, climb: m.climb, id: p }];
    if (!m.def.collider) return null;
    // (its fitted pieces - a giant's trunk and roots - or a circle of its collider)
    return propObstacles(m.def, px, pz, s, store.yaw(p), seat(p, m, px, pz, s), m.top, cfg.stepOver, near);
  }, (o) => (o.shape === 'mound' ? ground.addMound(o) : ground.addObstacle(o)), (k) => (k.mound ? ground.removeMound(k) : ground.removeObstacle(k)));

  // where the rings are centred: the camera once one has been seen, the viewer until then; where he is heading
  const eye = { x: 0, z: 0, seen: false };
  const viewer = { x: 0, y: 0, z: 0 };
  const vel = { x: 0, z: 0, vx: 0, vz: 0, set: false };
  const lead = { x: 0, z: 0 };
  const dir = new THREE.Vector3();
  const margin = cfg.wedge * Math.PI / 180;

  return {
    group, stats, uniforms: U, store, rule, band,
    /** How high each model stands at size 1 (m; 0: a model with nothing to draw). */
    tops: models.map((m) => (m ? m.top : 0)),
    /**
     * @param {number} dt
     * @param {{x:number, z:number}} at the viewer (what bodies collide with is made solid around him, and let go far behind him)
     * @param {number} sunComp what undoes the scene light's dimming in the island's shadow (atmosphere.sunCompensation)
     * @param {boolean} [all] build everything in reach now, solids too (a new place, behind the loading screen)
     * @param {{dir:THREE.Vector3, sun:THREE.Color, sky:THREE.Color, ground:THREE.Color}} [light] the scene's lights now
     *   (atmosphere.lighting): the rings are lit by them, and what throws a shadow is chosen along the light's direction
     */
    update(dt, at, sunComp, all = false, light = null) {
      U.uTime.value += dt;
      U.uSunComp.value = sunComp;
      if (light) {
        L.uLDir.value.copy(light.dir); L.uLSun.value.copy(light.sun); L.uLSky.value.copy(light.sky); L.uLGround.value.copy(light.ground);
        aimShadow(light.dir);
      }
      solids.step(at.x, at.z, all);
      const ss = solids.stats;
      stats.solids = ss.solids; stats.obstacles = ss.obstacles; stats.solidCells = ss.cells; stats.solidPending = ss.pending; stats.solidMs = ss.ms;
      viewer.x = at.x; viewer.y = at.y || 0; viewer.z = at.z;
      // the see-through (SEE_DISCARD): the leaves between the camera and his chest are dithered away while the camera
      // follows him (within `most` m of him: not a far camera's view of the island)
      if (cfg.see) {
        U.uSeeAt.value.set(at.x, (at.y || 0) + cfg.see.at, at.z);
        U.uSee.value.x = U.uEye.value.distanceToSquared(U.uSeeAt.value) < cfg.see.most * cfg.see.most ? 1 : 0;
      }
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
      const until = t0 + F.buildMs;
      for (;;) {
        if (!mid.step(eye.x, eye.z, lead, until) && !far.step(eye.x, eye.z, lead, until) && !horizon.step(eye.x, eye.z, lead, until)) break;
        if (performance.now() >= until) break;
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
      cutBlocks(eye.x, eye.z);
      const moved = Math.hypot(eye.x - last.x, eye.z - last.z) > cfg.refresh || sz.dot(lastLight) < LIGHT_TURN;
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
    /**
     * The performance ladder's detail rung (CONFIG.perf.levels.lod): the finest level's reach x `k` (0..1); the
     * middle level takes over sooner. The instances are refilled at the next view; the rings are not rebuilt.
     * @param {number} k
     */
    /** The benchmark's A/B: leave the ring `name` ('mid', 'far', 'horizon') out of the picture (true) or not. */
    setRingOff(name, off) { if (off) ringOff.add(name); else ringOff.delete(name); },
    setDetail(k) {
      const v = Math.max(0.25, Math.min(1, k || 1));
      if (v === (rule.fineScale ?? 1)) return;
      rule.fineScale = v;
      last.x = Infinity;                                  // (refill at the next view)
    },
    /** A thing's edges (propsData.js fadeEdges), for checks. */
    edgesOf(p, out = new Float32Array(5)) { const m = models[store.model(p)]; return m ? edgesOf(m, store.size(p), out, kindAt(p, m)) : out.fill(0); },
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
    },
  };
}
