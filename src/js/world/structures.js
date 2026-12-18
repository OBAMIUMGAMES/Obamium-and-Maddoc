/**
 * Villages and landmarks, drawn (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, sections 5 and 7.4): the pieces of the
 * architecture kits where the pipeline set them (island.json `structures`; the rules are in structuresData.js).
 *
 * A site is a few hundred pieces that never move. It is ONE mesh per material, made when the viewer comes within
 * sight of it, at the level of detail its distance is worth: everything, then its masses and its lights, then
 * its silhouette (the kits' three levels). A fortress is seen from the mountain as it is from its own gate; the
 * number of draw calls does not grow with the number of its stones.
 *
 * Materials, by the kit part's material name:
 *   stone   masonry: the colour the kit gives, broken by one of the ground's own rock textures (seen from the side
 *           it faces) and laid in courses of blocks on upright faces, in slabs on level ones (a part's colour
 *           alpha says how much: 0 for a single stone)
 *   fibre   what grew (leaf, seaweed, woven mat, cane): the kit's colour broken by another of the ground's
 *           textures, as stone is, never coursed
 *   earth   what was moulded or packed (a dome of sand, a wall of snow or ice): likewise, with a texture of its own
 *   paint   the colour as given (a hut's shell, a door)
 *   glow    light of its own: a window, a flame, a doorway's fire. Not lit, never shaded, shown in the colour the
 *           kit gives (no tone mapping), wavering a little; a flame's tip sways (the colour's alpha says how much)
 *   halo    light thrown on what is behind it (a torch's on its wall, a brazier's on the ground): added to it
 *   cave    rock under the ground: the kit's colour broken by a rock texture, as stone is, but lit by nothing: no
 *           sky or sun reaches it, and the colour the kit gives is the rock as lamp light shows it. The lamps'
 *           own pools are halos over it.
 *   water   water under the ground (Onu-Koro's stream): its own light, broken by ripples that run downstream, flecks
 *           of lamp light on their crests (streamMaterial; the island's own water is water.js)
 * Stone and paint are lit by the scene's lights and take the island's large baked shadows and the sun's shadow map.
 *
 * A site under the ground (island.json `cave`) is drawn by other rules than its distance alone: `deep` (a cavern)
 * only while the viewer is in a cave; `mouth` (a porch and the tunnel behind it) as any site and also in a cave.
 * Deep in a cave the sites of the open air are not drawn at all.
 *
 * What is solid is given to the ground rules once, when the island is built: boxes and circles to walk round,
 * decks to walk on.
 */
import * as THREE from 'three';
import { mergeSite, siteLevel, groundObstacle, groundDeck, lampLight } from './structuresData.js';
import { HORIZON_GLSL, horizonFallback } from './horizon.js';
import { CONFIG } from '../config.js';

const LIT = ['stone', 'fibre', 'earth', 'paint'];        // (these take and throw the sun's shadows)

const VERT_PARS = /* glsl */`
#ifdef MN_PAINT
uniform float uTime;          // (paint: a standard's cloth moves in the wind)
#endif
attribute vec4 aCol;
varying vec4 vCol;
varying vec3 vObj;
varying vec3 vObjN;
varying vec2 vWXZ;
`;
const VERT_MAIN = /* glsl */`
#ifdef MN_PAINT
// the colour's alpha is how far the wind may move a vertex (m): nothing at a rod, most at a free end. Both faces of a
// cloth carry one normal, so they move as one. Slow swells along the cloth, a faster ripple down it.
if (aCol.a > 0.0) {
  float mnWp = uTime * 1.5 + position.x * 0.8 + position.z * 0.8;
  transformed += normal * (aCol.a * (0.075 * sin(mnWp + position.y * 0.55) + 0.035 * sin(uTime * 3.1 + position.y * 1.9 + position.x * 1.3)));
}
#endif
vCol = aCol; vObj = position; vObjN = normal;
vWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;
`;
const FRAG_PARS = /* glsl */`
uniform mediump sampler2DArray tLayers;
${HORIZON_GLSL}
uniform vec3 uStoneMean;
uniform vec4 uCourse;
uniform vec2 uGrain, uJoint;       // (uGrain: how far the texture may darken or lighten the colour, per material)
uniform float uLayer, uTile, uBlock, uSunComp, uFill, uCave;
varying vec4 vCol;
varying vec3 vObj;
varying vec3 vObjN;
varying vec2 vWXZ;
`;
const FRAG_COLOR = /* glsl */`
vec3 mnC = pow(vCol.rgb, vec3(2.2));                   // (kits store sRGB)
#ifdef MN_STONE
{
  vec3 mnN = normalize(vObjN);
  vec3 mnW = abs(mnN); mnW = mnW * mnW * mnW; mnW /= (mnW.x + mnW.y + mnW.z);
  vec3 mnQ = vObj * uTile;
  vec3 mnTex = texture(tLayers, vec3(mnQ.zy, uLayer)).rgb * mnW.x + texture(tLayers, vec3(mnQ.xz, uLayer)).rgb * mnW.y + texture(tLayers, vec3(mnQ.xy, uLayer)).rgb * mnW.z;
  mnC *= clamp(mnTex / max(uStoneMean, vec3(0.01)), uGrain.x, uGrain.y);
  // masonry: courses of blocks along an upright face, slabs on a level one; each a little off its neighbours'
  // tone, the joints dark. Both fade out where a pixel covers more than a joint, then more than a block.
  float mnLevel = step(0.82, abs(mnN.y));
  vec2 mnT = mix(vec2(dot(vObj.xz, normalize(vec2(-mnN.z, mnN.x) + vec2(1e-4, 0.0))), vObj.y), vObj.xz, mnLevel);
  vec2 mnCell = mix(uCourse.xy, uCourse.zw, mnLevel);
  float mnRow = floor(mnT.y / mnCell.y);
  vec2 mnBk = vec2(mnT.x / mnCell.x + fract(sin(mnRow * 91.7) * 43758.5453), mnT.y / mnCell.y);
  vec2 mnEdge = min(fract(mnBk), 1.0 - fract(mnBk)) * mnCell;
  float mnPx = max(fwidth(mnT.x), fwidth(mnT.y));       // metres a pixel covers
  float mnJoint = (1.0 - smoothstep(uJoint.x, uJoint.x + mnPx, min(mnEdge.x, mnEdge.y))) * clamp(1.5 - mnPx / (uJoint.x * 3.0), 0.0, 1.0);
  float mnTone = (fract(sin(dot(floor(mnBk), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * clamp(1.0 - mnPx / (mnCell.y * 0.35), 0.0, 1.0);
  mnC *= (1.0 + uBlock * mnTone * vCol.a) * (1.0 - uJoint.y * mnJoint * vCol.a);
}
#endif
diffuseColor.rgb = mnC;
`;
const FRAG_LIGHT = /* glsl */`
#ifdef MN_CAVE
{
  // under the ground: neither sky nor sun; the colour is the rock as its lamps show it
  reflectedLight.directDiffuse = vec3(0.0);
  reflectedLight.indirectDiffuse = diffuseColor.rgb * uCave;
}
#else
{
  // the island's large shadows (a mountain's, the sun or the moon behind it); the light's shadow map does the near ones
  float mnShade = mnSky(vWXZ);
  vec3 mnSun = reflectedLight.directDiffuse * uSunComp;
  reflectedLight.directDiffuse = mnSun * mnShade;
  reflectedLight.indirectDiffuse += mnSun * (1.0 - mnShade) * uFill;
}
#endif
`;

/**
 * Stone, fibre or paint: lit by the scene, shaded by the island. `kind`: 'stone' (textured: stone and fibre both),
 * 'paint', or 'cave' (textured as stone, lit by nothing). `U`: the uniforms every structure shares, `own`: this
 * material's (its texture layer, its grain).
 */
function litMaterial(kind, U, own) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, own);
    const def = kind === 'cave' ? '#define MN_STONE\n#define MN_CAVE\n' : `#define MN_${kind.toUpperCase()}\n`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${kind === 'paint' ? '#define MN_PAINT\n' : ''}${VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${def}${FRAG_PARS}`)
      .replace('#include <map_fragment>', FRAG_COLOR)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `matanui-structure-5-${kind}`;      // (one program a kind: the kits differ in uniforms only)
  return mat;
}

/**
 * What gives light of its own: the colour as given times `uGlow`, wavering by `uFlicker` [how much, how fast]; a
 * vertex moves in the wind by its colour's alpha times `uSway` m (a flame's tip).
 */
function glowMaterial(U) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCol;\nuniform float uTime, uGlow, uSway;\nuniform vec2 uFlicker;\nvarying vec3 vGlow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float mnPh = position.x * 1.7 + position.z * 2.3;
        transformed.xz += vec2(sin(uTime * 6.3 + mnPh + position.y * 2.0), cos(uTime * 5.1 + mnPh * 1.3 + position.y * 1.6)) * (aCol.a * uSway);
        vGlow = pow(aCol.rgb, vec3(2.2)) * uGlow * (1.0 + uFlicker.x * sin(uTime * uFlicker.y + mnPh + position.y * 0.9));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb = vGlow;');
  };
  mat.customProgramCacheKey = () => 'matanui-structure-glow-2';
  return mat;
}

/**
 * Water under the ground (kit material `water`: Onu-Koro's stream). No sky lies over it and no sun reaches it, so
 * unlike the island's water (water.js) it reflects nothing: it shows the light of its own the kit gives it (the
 * colour as given times `uGlow`), broken by ripples that run downstream the rivers' way - two copies of the pattern
 * half a cycle apart, cross-faded, so it never smears however long it runs - with flecks of the cavern's lamp light
 * on their crests. The way it runs is its normals' lean (the kit leans them toward it: nothing lights this water,
 * so they serve no other end). `U.uStream`: [m/s it runs, s a copy runs before it is laid down again, m per repeat
 * of its ripples, how far they brighten and darken it]; `U.uFleck`: [how bright a fleck is, the ripple height
 * (0..1) above which a crest catches the light]; `U.uMineral` (rgb linear, how far the kit's colour gives way to it)
 * and `U.uStream2` [how bright it is shown, how strong a milky mineral film drifting on it]: its own look, darker and
 * stonier than the island's water. Everything moves by the shader's time alone.
 */
function streamMaterial(U) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCol;\nuniform float uGlow;\nvarying vec3 vGlow;\nvarying vec2 vFlow, vWXZ;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGlow = pow(aCol.rgb, vec3(2.2)) * uGlow;
        vFlow = normal.xz / max(length(normal.xz), 1e-4);
        vWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tRipple, tNoise;\nuniform float uTime;\nuniform vec4 uStream, uMineral;\nuniform vec2 uFleck, uStream2;\nvarying vec3 vGlow;\nvarying vec2 vFlow, vWXZ;')
      .replace('#include <map_fragment>', `
        float mnPh = fract(uTime / uStream.y), mnPh2 = fract(uTime / uStream.y + 0.5), mnW = abs(mnPh * 2.0 - 1.0);
        vec2 mnRun = vFlow * uStream.x * uStream.y;                  // (how far a copy is carried over its cycle)
        vec2 mnA = (vWXZ - mnRun * mnPh) / uStream.z, mnB = (vWXZ - mnRun * mnPh2) / uStream.z + 0.37;
        vec4 mnRa = texture2D(tRipple, mnA), mnRb = texture2D(tRipple, mnB);
        float mnN = mix(texture2D(tNoise, mnA * 0.31).r, texture2D(tNoise, mnB * 0.31).r, mnW);
        float mnSlope = mix(mnRa.x + mnRa.y, mnRb.x + mnRb.y, mnW) - 1.0;    // (the ripples' faces: toward the light or away)
        float mnFleck = mix(smoothstep(uFleck.y, uFleck.y + 0.08, mnRa.a), smoothstep(uFleck.y, uFleck.y + 0.08, mnRb.a), mnW);
        // its own look: the kit's colour giving way to the rock's mineral colour (at the kit colour's brightness), shown
        // darker, a milky film of it drifting slowly on the water
        vec3 mnStone = uMineral.rgb * (dot(vGlow, vec3(0.2126, 0.7152, 0.0722)) / max(dot(uMineral.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-3));
        float mnFilm = smoothstep(0.55, 0.85, texture2D(tNoise, vWXZ / 23.0 + fract(uTime * vec2(0.004, 0.0023))).a) * uStream2.y;
        vec3 mnOwn = mix(mix(vGlow, mnStone, uMineral.a) * uStream2.x, mnStone * 1.7, mnFilm);
        diffuseColor.rgb = mnOwn * max(0.0, 1.0 + uStream.w * (mnSlope * 1.6 + (mnN - 0.5) * 0.8)) + vec3(0.7, 0.95, 0.9) * (uFleck.x * mnFleck);`);
  };
  mat.customProgramCacheKey = () => 'matanui-structure-stream-2';
  return mat;
}

/**
 * Molten rock (kit material `lava`: Ta-Koro's fire wells, culverts, falls and pools). Like water under the ground it
 * is lit by nothing and shows the light of its own the kit gives it (the colour as given times `uGlow`: how hot it
 * is there), broken by a crust that runs the way it flows: two reads of the island's noise carried along that way
 * at `uLava.x` m/s, `uLava.y` m to a repeat, cooling to dark crust where the noise is low by `uLava.z`, and shown
 * `uLava.w` times as bright. The way it flows is its normals (the kit sets them so: nothing lights lava, so they
 * serve no other end); a fall's run down, a channel's along. Everything moves by the shader's time alone. With
 * `tLavaTex` (a village's photographed lava: its strip's layer `uLavaLayer`, mean colour and metres a repeat in
 * `uLavaTex`) the hot colour is also broken by that picture, carried the same way.
 */
function lavaMaterial(U) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false });
  const pictured = !!(U.tLavaTex && U.tLavaTex.value);
  if (pictured) mat.defines = { MN_LAVA_TEX: '' };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCol;\nuniform float uGlow;\nvarying vec3 vGlow;\nvarying vec2 vRun;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGlow = pow(aCol.rgb, vec3(2.2)) * uGlow;
        vec3 mnW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vec3 mnF = normalize(mat3(modelMatrix) * normal + vec3(0.0, 1e-4, 0.0));
        vec3 mnAcross = normalize(cross(mnF, abs(mnF.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
        vRun = vec2(dot(mnW, mnAcross), dot(mnW, mnF));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tNoise;
        uniform float uTime;
        uniform vec4 uLava;
        varying vec3 vGlow;
        varying vec2 vRun;
        #ifdef MN_LAVA_TEX
        uniform mediump sampler2DArray tLavaTex;
        uniform vec4 uLavaTex;     // (its mean colour, linear; metres a repeat)
        uniform float uLavaLayer;
        #endif`)
      .replace('#include <map_fragment>', `
        vec2 mnP = vec2(vRun.x, vRun.y - uTime * uLava.x) / uLava.y;
        float mnA = texture2D(tNoise, mnP).r, mnB = texture2D(tNoise, mnP * 2.3 + vec2(0.31, -uTime * uLava.x * 0.6 / uLava.y)).g;
        float mnHeat = dot(vGlow, vec3(0.2126, 0.7152, 0.0722));
        float mnCrust = smoothstep(0.62, 0.30, mnA * 0.65 + mnB * 0.35 + mnHeat * 0.15) * uLava.z;
        vec3 mnHot = vGlow * (0.8 + 0.6 * mnB);
        #ifdef MN_LAVA_TEX
        // the photographed lava (its own strip's layer, uLavaTex.w m a repeat), carried the same way, as a share of its mean
        vec3 mnPic = texture(tLavaTex, vec3(vec2(vRun.x, vRun.y - uTime * uLava.x) / uLavaTex.w, uLavaLayer)).rgb;
        mnHot *= clamp(mnPic / max(uLavaTex.rgb, vec3(0.01)), 0.55, 1.7);
        #endif
        diffuseColor.rgb = mix(mnHot, vGlow * vec3(0.10, 0.045, 0.03), mnCrust) * uLava.w;`);
  };
  mat.customProgramCacheKey = () => `matanui-structure-lava-3${pictured ? '-pictured' : ''}`;
  return mat;
}

/** Light thrown on what is behind it: added to the picture, `uHalo` times the colour given, wavering with the flames. */
function haloMaterial(U) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false, fog: false, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCol;\nuniform float uTime, uHalo;\nuniform vec2 uFlicker;\nvarying vec3 vGlow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float mnLife = 1.0;
        if (aCol.a > 0.0) {
          // a spark (Build.ember): its corners' normals point from its middle; it lifts off, drifts, shrinks and goes out
          // (the corners' normals are stored in 8 bits: the middle is rounded to its 0.1 m cell, so every corner agrees on it)
          vec3 mnMid = floor((position - normal * 0.11) * 10.0 + 0.5) * 0.1;
          float mnH = fract(sin(dot(mnMid.xz + mnMid.y, vec2(12.9898, 78.233))) * 43758.5453);
          float mnAge = fract(uTime * (0.14 + 0.12 * mnH) + mnH * 7.0);
          transformed = mnMid + normal * (0.11 * (1.0 - mnAge))
            + vec3(sin(uTime * 1.7 + mnH * 40.0) * 0.6 * mnAge, mnAge * aCol.a * 6.0, cos(uTime * 1.3 + mnH * 30.0) * 0.6 * mnAge);
          mnLife = (1.0 - mnAge) * smoothstep(0.0, 0.1, mnAge);
        }
        vGlow = pow(aCol.rgb, vec3(2.2)) * uHalo * mnLife * (1.0 + uFlicker.x * sin(uTime * uFlicker.y * 0.7 + floor(position.x * 0.2) + floor(position.z * 0.2)));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb = vGlow;');
  };
  mat.customProgramCacheKey = () => 'matanui-structure-halo-3';
  return mat;
}

/**
 * @param {object} o
 * @param {object} o.world decodeWorld()'s result
 * @param {{uniforms:object}} [o.horizon] the island's horizon (horizon.js): the large shadows, wherever the light stands
 * @param {{kits:string[], sites:object[]}} o.data island.json `structures`
 * @param {Map<string, Map<string, {lods:object[][]}>>} o.kits kit name -> parseKit()'s result
 * @param {import('./ground.js').Ground} o.ground it is given the sites' solid things and decks
 * @param {THREE.DataArrayTexture} o.layers the ground materials' textures
 * @param {number[][]} o.means their mean colours, linear (terrainMaterial.js layerMeans)
 * @param {number[]} [o.tiles] metres one repeat of each one's texture covers (terrainMaterial.js materialTiles): a
 *   kit's stone, fibre or earth is read at that size times cfg.stoneScale (absent: CONFIG's terrain tileMeters)
 * @param {{texture:THREE.Texture, names:string[], metres:number[], means:number[][]}} [o.kitLayers] a village's own
 *   materials (loader.js stripLayers / packedTextures), named in cfg by '@layer:ground' (the ground's `ground` without them)
 * @param {object} o.cfg CONFIG.matanui.structures
 * @param {{ripple:THREE.Texture, noise:THREE.Texture}} [o.water] the island water's own patterns (water.js
 *   `textures`), which water under the ground moves too; without them it is shown still, in its own light
 */
export function createStructures(o) {
  const { world, data, ground, cfg } = o;
  const group = new THREE.Group();
  group.name = 'structures';
  const layerOf = (name) => Math.max(0, world.meta.materials.findIndex((m) => m.name === name));

  // the island's large shadows: its horizon toward wherever the light stands (horizon.js)
  const sky = o.horizon || horizonFallback();
  const U = {
    ...sky.uniforms,
    tLayers: { value: o.layers },
    uTile: { value: 1 / (CONFIG.matanui.terrain.tileMeters * cfg.stoneScale) },
    uCourse: { value: new THREE.Vector4(...cfg.course) }, uJoint: { value: new THREE.Vector2(cfg.joint[0], cfg.joint[1]) }, uBlock: { value: cfg.block },
    uSunComp: { value: 1 }, uFill: { value: cfg.fill }, uCave: { value: cfg.caveLight },
    uTime: { value: 0 }, uGlow: { value: cfg.glow }, uHalo: { value: cfg.halo }, uSway: { value: cfg.sway }, uFlicker: { value: new THREE.Vector2(cfg.flicker[0], cfg.flicker[1]) },
  };
  // water under the ground: the island water's patterns, run as cfg.stream says (still without them: see streamMaterial)
  const st = cfg.stream || { flow: [0, 1], ripple: [1, 0], fleck: [0, 1] };
  const still = !(o.water && o.water.ripple && o.water.noise);
  const W = {
    tRipple: { value: still ? null : o.water.ripple }, tNoise: { value: still ? null : o.water.noise },
    uStream: { value: new THREE.Vector4(still ? 0 : st.flow[0], st.flow[1], st.ripple[0], still ? 0 : st.ripple[1]) },
    uFleck: { value: new THREE.Vector2(still ? 0 : st.fleck[0], st.fleck[1]) },
    // its own look (cfg.stream.mineral: the colour the kit's gives way to, how far, how bright it is shown, the film)
    uMineral: { value: new THREE.Vector4(...(st.mineral ? new THREE.Color(st.mineral[0]).toArray() : [0, 0, 0]), st.mineral ? st.mineral[1] : 0) },
    uStream2: { value: new THREE.Vector2(st.mineral ? st.mineral[2] : 1, st.mineral && !still ? st.mineral[3] : 0) },
  };
  // materials: stone, fibre and earth per kit (each its own ground texture), the rest shared
  const paint = litMaterial('paint', U, { uGrain: { value: new THREE.Vector2(1, 1) } });
  const glow = glowMaterial(U), halo = haloMaterial(U), stream = streamMaterial({ ...U, ...W });
  // molten rock: the island water's noise carried the way it flows (still without it), as cfg.lava says
  const lv = cfg.lava || { flow: 0, repeat: 8, crust: 0, bright: 1 };
  // (and, where the village's own materials hold one, its photographed lava: o.kitLayers 'lava')
  const lk = o.kitLayers ? o.kitLayers.names.indexOf('lava') : -1;
  const lavaPic = lk >= 0 ? { tLavaTex: { value: o.kitLayers.texture }, uLavaLayer: { value: lk },
    uLavaTex: { value: new THREE.Vector4(...o.kitLayers.means[lk], o.kitLayers.metres[lk]) } } : {};
  const lava = lavaMaterial({ ...U, ...lavaPic, tNoise: { value: still ? null : o.water.noise }, uLava: { value: new THREE.Vector4(still ? 0 : lv.flow, lv.repeat, still ? 0 : lv.crust, lv.bright) } });
  const textured = new Map();
  /**
   * A kit's stone or fibre: the ground texture `cfg[what]` names for it, within `grain`. A name '@layer:ground' is one of
   * the village's own materials (o.kitLayers: its strip's layer `layer`), or, without them, the ground's `ground`.
   */
  const texturedOf = (what, kit, grain) => {
    const key = `${what}:${kit}`;
    if (!textured.has(key)) {
      let name = cfg[what][kit] || cfg[what].default, own = null;
      if (name.startsWith('@')) {
        const [layerName, fallback] = name.slice(1).split(':');
        const k = o.kitLayers ? o.kitLayers.names.indexOf(layerName) : -1;
        if (k >= 0) own = { tLayers: { value: o.kitLayers.texture }, layer: k, mean: o.kitLayers.means[k], metres: o.kitLayers.metres[k] * cfg.stoneScale };
        name = fallback || cfg[what].default;
      }
      const layer = own ? own.layer : layerOf(name), mean = own ? own.mean : o.means[layer];
      const metres = own ? own.metres : ((o.tiles && o.tiles[layer]) || CONFIG.matanui.terrain.tileMeters) * cfg.stoneScale;   // (its texture at its true size)
      // (a village's own material is photographed masonry, paving or rock: its blocks and joints are its own, not drawn)
      const mine = own ? { tLayers: own.tLayers, uBlock: { value: 0 }, uJoint: { value: new THREE.Vector2(cfg.joint[0], 0) } } : {};
      textured.set(key, litMaterial(what === 'cave' ? 'cave' : 'stone', U, { ...mine, uLayer: { value: layer }, uTile: { value: 1 / metres }, uStoneMean: { value: new THREE.Vector3(mean[0], mean[1], mean[2]) }, uGrain: { value: new THREE.Vector2(grain[0], grain[1]) } }));
    }
    return textured.get(key);
  };
  const materialOf = (name, kit) => (name === 'stone' ? texturedOf('stone', kit, cfg.grain) : name === 'fibre' ? texturedOf('fibre', kit, cfg.fibreGrain)
    : name === 'earth' ? texturedOf('earth', kit, cfg.earthGrain) : name === 'cave' ? texturedOf('cave', kit, cfg.caveGrain) : name === 'paint' ? paint : name === 'halo' ? halo
      : name === 'water' ? stream : name === 'lava' ? lava : glow);

  const stats = { sites: data.sites.length, drawn: 0, triangles: 0, built: 0, obstacles: 0, decks: 0 };

  // ---- what is solid, once ----
  for (const s of data.sites) {
    for (const ob of s.obstacles || []) { ground.addObstacle(groundObstacle(ob, ground.terrain(ob.x, ob.z))); stats.obstacles++; }
    for (const d of s.decks || []) { ground.addDeck(groundDeck(d)); stats.decks++; }
  }

  // the lamps under the ground: [x, y, z, reach] each (what lights a body down there: lightAt)
  const lamps = [];
  for (const s of data.sites) for (const l of s.lights || []) lamps.push(l);

  // ---- the sites ----
  const sites = data.sites.map((s) => {
    // a site's pieces about its own middle (small numbers for the GPU), by the kit they are of
    const y0 = ground.terrain(s.at[0], s.at[1]);
    const byKit = new Map();
    for (const p of s.pieces) {
      const kit = p.m.slice(0, p.m.indexOf('/'));
      if (!byKit.has(kit)) byKit.set(kit, []);
      byKit.get(kit).push({ m: p.m.slice(kit.length + 1), x: p.x - s.at[0], y: p.y - y0, z: p.z - s.at[1], yaw: p.yaw, s: p.s || 1 });
    }
    const holder = new THREE.Group();
    holder.name = s.id;
    holder.position.set(s.at[0], y0, s.at[1]);
    holder.updateMatrixWorld(true);
    group.add(holder);
    return { def: s, byKit, holder, level: -1, meshes: [], triangles: 0 };
  });

  function clear(site) {
    for (const m of site.meshes) { site.holder.remove(m); m.geometry.dispose(); }
    site.meshes.length = 0;
    site.triangles = 0;
  }

  /** Make a site's meshes at `level` (the kits' level of detail; a model that has none at that level is not drawn from that far). */
  function build(site, level) {
    clear(site);
    for (const [kitName, pieces] of site.byKit) {
      const kit = o.kits.get(kitName);
      if (!kit) continue;                                            // (a kit not made yet: its pieces are not drawn)
      const merged = mergeSite(pieces, (name) => { const m = kit.get(name); return (m && m.lods[level]) || null; });
      for (const [material, a] of merged) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
        geo.setAttribute('aCol', new THREE.BufferAttribute(a.color, 4, true));
        geo.setIndex(new THREE.BufferAttribute(a.index, 1));
        geo.computeBoundingSphere();
        geo.computeBoundingBox();
        const lit = LIT.includes(material);
        const mesh = new THREE.Mesh(geo, materialOf(material, kitName));
        if (material === 'halo') mesh.renderOrder = 2;                 // (after the water and the lava it may lie over)
        mesh.name = `${site.def.id}:${kitName}:${material}:${level}`;
        mesh.castShadow = lit && level === 0;
        mesh.receiveShadow = lit;
        mesh.matrixAutoUpdate = false;
        site.holder.add(mesh);
        mesh.updateMatrixWorld(true);
        site.meshes.push(mesh);
        site.triangles += a.index.length / 3;
      }
    }
    site.level = level;
    stats.built++;
  }

  /**
   * Follow the viewer: each site at the level its distance is worth.
   * @param {number} dt seconds
   * @param {{x:number, z:number}} at the viewer
   * @param {number} sunComp what undoes the dimming of the scene's sun (atmosphere.js)
   * @param {boolean} [inCave] the viewer stands in a cave
   * @param {boolean} [deep] ... so deep that nothing of the open air is seen
   * @param {number} [night] 0..1: how lit the villages are by the hour (atmosphere.js glow)
   */
  function update(dt, at, sunComp, inCave = false, deep = false, night = 0) {
    U.uTime.value += dt;
    U.uSunComp.value = sunComp;
    // what gives light of its own shines more at night, and its halo more again (the lamps under the ground are as made)
    const n = cfg.night || [0, 0];
    U.uGlow.value = cfg.glow * (1 + n[0] * night);
    U.uHalo.value = cfg.halo * (1 + n[1] * night);
    let drawn = 0, triangles = 0;
    for (const site of sites) {
      const cave = site.def.cave;
      // (a cavern is made ready while the viewer is near one of its mouths, and shown once he is under the ground)
      let d = Math.max(0, Math.hypot(at.x - site.def.at[0], at.z - site.def.at[1]) - site.def.radius);
      for (const m of site.def.mouths || []) d = Math.min(d, Math.hypot(at.x - m[0], at.z - m[1]));
      const level = siteLevel(d, cfg, site.level);
      if (level !== site.level) { if (level < 0) { clear(site); site.level = -1; } else build(site, level); }
      site.holder.visible = cave === 'deep' ? inCave : cave === 'mouth' ? true : !deep;
      if (site.level >= 0 && site.holder.visible) { drawn++; triangles += site.triangles; }
    }
    stats.drawn = drawn; stats.triangles = triangles;
  }

  /** How much lamp light reaches (x, y, z) under the ground, 0..1 (structuresData.js lampLight). */
  const lightAt = (x, y, z) => lampLight(lamps, x, y, z);

  function dispose() {
    for (const site of sites) clear(site);
    paint.dispose(); glow.dispose(); halo.dispose(); stream.dispose(); lava.dispose();
    for (const m of textured.values()) m.dispose();
  }

  return { group, stats, uniforms: U, sites, update, lightAt, dispose };
}
