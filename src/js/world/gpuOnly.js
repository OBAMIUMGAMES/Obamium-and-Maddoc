/**
 * Geometry that is drawn and never read again: once its numbers are on the GPU the page lets go of its own copy of them
 * (as the pictures do, gpuTextures.js). On a phone both lie in the same memory, so what was drawn once was held twice.
 * Its bounds must have been worked out, and nothing may change it: a part that moves by its own numbers keeps them.
 * @param {import('three').BufferGeometry} geo
 * @returns {import('three').BufferGeometry} the same
 */
export function onGpuOnly(geo) {
  for (const a of [...Object.values(geo.attributes), geo.index]) if (a) a.onUpload(letGo);
  return geo;
}
/** (an empty array of the same kind: `count` and the kind stay readable) */
function letGo() { this.array = new this.array.constructor(0); }
