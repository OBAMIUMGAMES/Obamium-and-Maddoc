/**
 * The island's night grade (design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Day and night"; the owner's
 * specification, section 17: "nighttime must remain atmospheric but sufficiently visible for comfortable mobile
 * exploration"). What the eye does at night, applied where every tone-mapped material ends:
 *
 * - colours give up their saturation toward the night's moonlit blue (`mnTint` at luminance 1), as far as
 *   `amount` says; a light bright enough keeps its own colour (luminance `keepFrom` .. `keepTo`: lamps, lava,
 *   lightstones, the fighters' energy), as colour vision does at night;
 * - the blackest shadows lift toward a deep blue (`lift`, after the tone curve), so a forest floor under the
 *   canopy at midnight still reads on a phone instead of going to black in the filmic curve's toe.
 *
 * One shared pair of uniforms reaches every built-in material (three.js copies a material's uniforms from its
 * ShaderLib entry, and a typed array is copied by reference), and the island's own ShaderMaterials that ask for it
 * (water.js: `gradeUniforms()`). Materials that are not tone-mapped (the villages' lamp glows, debug lines) are not
 * graded. All zero (the default, and everywhere but the island) changes nothing.
 */
import * as THREE from 'three';

/** x: how far colours go to the night's tint (0..1); y: lift of the blacks; z, w: the luminance range over which a
 * light keeps its own colour. */
export const GRADE = new Float32Array(4);
/** The night's colour at luminance 1 (linear). */
export const TINT = new Float32Array([1, 1, 1]);
/**
 * The semi-stylized look's grade (style.js, level 3; all zero: none). x: how much saturation is given back before the
 * filmic curve takes it (miHoYo set the stock ACES grade aside as not their style - design/mata-nui/STYLIZED_POC.md);
 * y: the split toning after it (shade cooler, light warmer); z, w: -.
 */
export const STYLE_GRADE = new Float32Array(4);

const PARS = /* glsl */`
uniform vec4 mnGrade;
uniform vec3 mnTint;
uniform vec4 mnStyG;
vec3 mnGradeIn(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(c, l * mnTint, mnGrade.x * (1.0 - smoothstep(mnGrade.z, mnGrade.w, l)));
}
`;
const BODY = /* glsl */`
#if defined( TONE_MAPPING )
  gl_FragColor.rgb = mnGradeIn(gl_FragColor.rgb);
  if (mnStyG.x > 0.0) {
    float mnL = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor.rgb = max(mix(vec3(mnL), gl_FragColor.rgb, 1.0 + mnStyG.x), 0.0);
  }
  gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
  if (mnStyG.y > 0.0) {
    float mnL = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor.rgb *= mix(vec3(1.0), mix(vec3(0.94, 0.98, 1.07), vec3(1.04, 1.01, 0.95), smoothstep(0.15, 0.7, mnL)), mnStyG.y);
  }
  gl_FragColor.rgb += mnGrade.y * mnTint * (1.0 - gl_FragColor.rgb);
#endif
`;

let installed = false;
/**
 * Teach three.js the grade (once, before the first material compiles): the tone-mapping chunks carry it, every
 * ShaderLib entry holds the shared uniforms.
 */
export function installNightGrade() {
  if (installed) return;
  installed = true;
  THREE.ShaderChunk.tonemapping_pars_fragment += PARS;
  THREE.ShaderChunk.tonemapping_fragment = BODY;
  for (const lib of Object.values(THREE.ShaderLib)) {
    if (!lib || !lib.uniforms) continue;
    lib.uniforms.mnGrade = { value: GRADE };
    lib.uniforms.mnTint = { value: TINT };
    lib.uniforms.mnStyG = { value: STYLE_GRADE };
  }
}

/** The grade's uniforms for a ShaderMaterial that includes three's tone-mapping chunks. */
export const gradeUniforms = () => ({ mnGrade: { value: GRADE }, mnTint: { value: TINT }, mnStyG: { value: STYLE_GRADE } });

/**
 * Set the grade (pure on its arguments; tested): `amount` and `lift` 0..1 (the hour's, times how far the viewer is
 * from under the ground), `keep` [from, to] luminance, `tint` linear rgb (scaled to luminance 1 here).
 */
export function setGrade(amount, lift, keep, tint, grade = GRADE, out = TINT) {
  grade[0] = Math.max(0, Math.min(1, amount));
  grade[1] = Math.max(0, lift);
  grade[2] = keep[0];
  grade[3] = Math.max(keep[0] + 1e-3, keep[1]);
  const l = 0.2126 * tint[0] + 0.7152 * tint[1] + 0.0722 * tint[2] || 1;
  for (let c = 0; c < 3; c++) out[c] = tint[c] / l;
}

/** No grade (leaving the island). */
export function clearGrade(grade = GRADE) { grade[0] = grade[1] = 0; }
