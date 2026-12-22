/**
 * A MOVING BODY UNDER A SHADOW MAP DRAWN A FRAME AGO. The quality ladder redraws the sun's shadow map every other frame
 * (CONFIG.perf.levels.shadowEvery): the world stands still, so that shows nowhere - but the fighter, moved on since,
 * read the shadows of his own arms and head where they fell a step behind him, on every other frame: his shading
 * flickered as he ran and fell. His vertices look the shadow up where they were when the map was drawn: `lag` is how far
 * he has moved since (0 on a frame that draws it).
 */
import { Vector3 } from 'three';

export const shadowLag = { value: new Vector3() };
const done = new WeakSet();

/** Have a fighter's material read the shadow map through the lag (a material of a skinned body or what it carries). */
export function lagShadows(mat) {
  if (done.has(mat)) return mat;
  done.add(mat);
  const was = mat.onBeforeCompile;
  mat.onBeforeCompile = function (shader, r) {
    if (was) was.call(this, shader, r);
    shader.uniforms.uShadowLag = shadowLag;
    shader.vertexShader = `uniform vec3 uShadowLag;\n${shader.vertexShader.replace('#include <shadowmap_vertex>',
      '#if defined( USE_SHADOWMAP )\n  worldPosition.xyz -= uShadowLag;\n#endif\n#include <shadowmap_vertex>\n#if defined( USE_SHADOWMAP )\n  worldPosition.xyz += uShadowLag;\n#endif')}`;
  };
  const key = mat.customProgramCacheKey;
  mat.customProgramCacheKey = function () { return `${key ? key.call(this) : ''}|shadowlag`; };
  return mat;
}
