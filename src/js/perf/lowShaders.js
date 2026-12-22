/**
 * Shader patches for the GPU budget of low-end phones (the Galaxy Tab S9 FE's Mali-G68, 0.39.4-0.39.5), applied to
 * three's shader library before any material compiles.
 *
 * cheapShadowFilter: three r170's PCFShadowMap reads the sun's shadow map 17 times on every pixel that receives a
 * shadow (each read an RGBA-packed depth, unfiltered), on the whole island and the arenas' floors. On the low class
 * the filter becomes the 4 nearest texels blended by the pixel's place between them - the soft edge of a bilinear
 * percentage-closer filter - for a quarter of the reads. (Side by side at the Great Telescope, 1170x540, its edge is
 * as stepped as the 17 reads' - the steps are the map's own texels -; a 5-read cross a texel out drew lighter, patchy
 * shadows and was not kept.) Pure string work: exported for the unit test.
 *
 * capPointSprites: a point sprite sized by its distance (the arenas' drifting dust, PointsMaterial) grows without
 * bound as it nears the camera - a mote half a metre off is hundreds of pixels across, blended over a good part of
 * the screen for a frame or two. Its size on screen is capped at `px`.
 */
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { SHIFT_MOST, SHIFT_STEPS } from './shadowCache.js';

/** The PCF branch of three's shadowmap_pars_fragment, from its #if to the PCF_SOFT #elif. */
const PCF_BRANCH = /#if defined\( SHADOWMAP_TYPE_PCF \)[\s\S]*?(?=#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \))/;

const FOUR_TAP = `#if defined( SHADOWMAP_TYPE_PCF )
			// (the low class: the four nearest texels, blended by where the pixel falls between them - perf/lowShaders.js)
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			vec2 st = shadowCoord.xy * shadowMapSize - 0.5;
			vec2 f = fract( st );
			vec2 uv = ( floor( st ) + 0.5 ) * texelSize;
			shadow = mix(
				mix( texture2DCompare( shadowMap, uv, shadowCoord.z ), texture2DCompare( shadowMap, uv + vec2( texelSize.x, 0.0 ), shadowCoord.z ), f.x ),
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, texelSize.y ), shadowCoord.z ), texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ), f.x ),
				f.y );
		`;

/**
 * The shadow chunk with its directional/spot PCF filter replaced by the four-texel one (the point lights' cube
 * filter is left as it is). Returns the chunk unchanged when its PCF branch is not found (another three).
 * @param {string} chunk three's shadowmap_pars_fragment
 */
export function cheapShadowFilter(chunk) {
  return PCF_BRANCH.test(chunk) ? chunk.replace(PCF_BRANCH, FOUR_TAP) : chunk;
}

/**
 * A points vertex shader with its sprites' size on screen capped at `px`.
 * @param {string} vert three's points vertex shader
 * @param {number} px the largest a sprite is drawn, pixels
 */
export function capPointSize(vert, px) {
  const cap = `gl_PointSize = min( gl_PointSize, ${px.toFixed(1)} );`;
  if (vert.includes(cap)) return vert;
  return vert.replace(/(#include <logdepthbuf_vertex>)/, `${cap}\n\t$1`);
}

/** Apply the low class's patches (call once, before the first render). */
export function applyLowShaders() {
  THREE.ShaderChunk.shadowmap_pars_fragment = cheapShadowFilter(THREE.ShaderChunk.shadowmap_pars_fragment);
}

/** The share of a kept map its shadows are shown in. */
const KEPT_INNER = CONFIG.matanui.atmosphere.shadow.inner / CONFIG.matanui.atmosphere.shadow.half;

/** The end of three's getShadow (the directional and spot lights'; the first in its chunk). */
const SHADOW_END = 'return mix( 1.0, shadow, shadowIntensity );';

/**
 * The shadow chunk with a map's shadows thinning out over the last twelfth of it toward each edge: a shadow the map's
 * edge crossed ended in a straight line over the ground, moving along with the player. Where the still world's map is kept
 * (shadowCache.js) that square is a smaller one round the player, its offset packed in the light's shadow intensity. Unchanged if already so, or
 * when three's chunk is another.
 * @param {string} chunk three's shadowmap_pars_fragment
 */
export function fadeShadowEdge(chunk) {
  const at = chunk.indexOf(SHADOW_END);
  if (at < 0 || chunk.includes('mnEdge')) return chunk;
  return `${chunk.slice(0, at)}vec2 mnEdge = shadowCoord.xy - 0.5;
		float mnSide = 0.5;
		if ( shadowIntensity > 1.5 ) {
			float mnShift = floor( shadowIntensity * 0.5 ), mnU = floor( mnShift / 512.0 );
			shadowIntensity -= mnShift * 2.0;
			mnEdge -= ( vec2( mnU, mnShift - mnU * 512.0 ) - ${(SHIFT_MOST + 1).toFixed(1)} ) / ${SHIFT_STEPS.toFixed(1)};
			mnSide *= ${KEPT_INNER.toFixed(6)};
		}
		shadowIntensity *= smoothstep( 0.0, 0.17 * mnSide, mnSide - max( abs( mnEdge.x ), abs( mnEdge.y ) ) );
		${chunk.slice(at)}`;
}

/** Thin every shadow map out toward its edges (all classes; once, before the first render). */
export function applyShadowEdge() {
  THREE.ShaderChunk.shadowmap_pars_fragment = fadeShadowEdge(THREE.ShaderChunk.shadowmap_pars_fragment);
}

/** Cap every PointsMaterial's sprites at `px` on screen (all classes). */
export function capPointSprites(px) {
  THREE.ShaderLib.points.vertexShader = capPointSize(THREE.ShaderLib.points.vertexShader, px);
}
