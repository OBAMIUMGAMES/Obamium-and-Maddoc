/**
 * The island's horizon: how high the land and what is built stand round every place, so that the sun and the
 * moon shade the island wherever they are in the sky (design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md, "Day and
 * night"; made by tools/matanui/03_export.py, "THE HORIZON").
 *
 * The sun and the moon cross the sky on one path (src/js/world/daynight.js): up in the east, highest in the south,
 * down in the west. For each texel of a 6 m grid and each of eight bearings along that half of the compass the data
 * holds the angle of the horizon (a byte: 0 .. `maxDeg` degrees). A light lights a texel when it stands higher than
 * the horizon toward its bearing (the two nearest bearings blended), with a soft edge `penumbra` degrees wide: the
 * shadows of the mountains and of what is built creep across the island as the day goes by, and nothing is baked
 * for one hour.
 *
 * The same numbers are read here on the CPU (what reaches the viewer: the scene's sun dims in a mountain's shadow,
 * atmosphere.js) and in every lit shader of the island (HORIZON_GLSL: the ground, what grows on it, what is built,
 * the water).
 */
import * as THREE from 'three';

/**
 * GLSL for a fragment shader: `float mnSky(vec2 worldXZ)` - 0 (the light is behind the horizon) .. 1 (it shines
 * there). Its uniforms are `uniforms` of createHorizon (or of horizonFallback, which always gives 1).
 */
export const HORIZON_GLSL = /* glsl */`
uniform mediump sampler2DArray tSky;
uniform highp vec4 uSkyGrid;  // west and north edges of the grid (m), 1 / its width and depth (m)
uniform vec4 uSkyW0, uSkyW1; // how much of each bearing's horizon is the light's (bearings 0-3, 4-7)
uniform vec2 uSkyEl;        // the light's elevation and the soft edge's half-width, in maxDeg (0..1)
float mnSky(highp vec2 wxz) {
  highp vec2 uv = (wxz - uSkyGrid.xy) * uSkyGrid.zw;
  float hor = dot(texture(tSky, vec3(uv, 0.0)), uSkyW0) + dot(texture(tSky, vec3(uv, 1.0)), uSkyW1);
  return smoothstep(-uSkyEl.y, uSkyEl.y, uSkyEl.x - hor);
}
`;

/**
 * Which bearings a light at azimuth `az` (degrees, compass) takes its horizon from: weights for the eight channels,
 * at most two of them non-zero (pure; tested).
 * @param {number[]} bearings the data's bearings, ascending (island.json `sky.bearings`)
 * @param {Float32Array|number[]} out eight weights
 */
export function bearingWeights(bearings, az, out = new Float32Array(8)) {
  out.fill(0);
  const n = bearings.length;
  if (az <= bearings[0]) { out[0] = 1; return out; }
  if (az >= bearings[n - 1]) { out[n - 1] = 1; return out; }
  let i = 0;
  while (i < n - 2 && az > bearings[i + 1]) i++;
  const t = (az - bearings[i]) / (bearings[i + 1] - bearings[i]);
  out[i] = 1 - t;
  out[i + 1] = t;
  return out;
}

/** Hermite step, as GLSL's. */
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * The horizon of the island, ready for the GPU and the CPU (null when the data has none: a build from before the
 * day and night; then horizonFallback()).
 * @param {object} world decodeWorld()'s result (its `sky` bytes and meta.sky)
 * @param {{penumbra:number}} cfg CONFIG.matanui.daynight.horizon
 */
export function createHorizon(world, cfg) {
  const s = world.meta.sky, bytes = world.sky;
  if (!s || !bytes) return null;
  const tex = new THREE.DataArrayTexture(bytes, s.nx, s.nz, 2);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  const cell = s.cell, x0 = s.x0 - cell / 2, z0 = s.z0 - cell / 2;
  const uniforms = {
    tSky: { value: tex },
    uSkyGrid: { value: new THREE.Vector4(x0, z0, 1 / (s.nx * cell), 1 / (s.nz * cell)) },
    uSkyW0: { value: new THREE.Vector4(0, 0, 0, 0) }, uSkyW1: { value: new THREE.Vector4(0, 0, 0, 1) },
    uSkyEl: { value: new THREE.Vector2(1, 0.03) },
  };
  const w = new Float32Array(8), plane = s.nx * s.nz * 4;
  const light = { az: 270, el: 90, pen: cfg.penumbra };

  /** The horizon toward the light at texel (i, k), in maxDeg (0..1). */
  const at = (i, k) => {
    i = Math.max(0, Math.min(s.nx - 1, i)); k = Math.max(0, Math.min(s.nz - 1, k));
    const o = (k * s.nx + i) * 4;
    let h = 0;
    for (let c = 0; c < 4; c++) h += (w[c] * bytes[o + c] + w[c + 4] * bytes[plane + o + c]);
    return h / 255;
  };

  return {
    texture: tex, uniforms,
    /** The light's place, as setLight was last given it. */
    get light() { return light; },
    /**
     * Where the light stands: azimuth (compass degrees), elevation (degrees). Sets the shaders' uniforms.
     * @param {number} [penumbra] the soft edge's width, degrees (default cfg.penumbra)
     */
    setLight(az, el, penumbra = cfg.penumbra) {
      light.az = az; light.el = el; light.pen = penumbra;
      bearingWeights(s.bearings, az, w);
      uniforms.uSkyW0.value.set(w[0], w[1], w[2], w[3]);
      uniforms.uSkyW1.value.set(w[4], w[5], w[6], w[7]);
      uniforms.uSkyEl.value.set(el / s.maxDeg, Math.max(1e-3, penumbra / s.maxDeg));
    },
    /** How much of the light reaches (x, z), 0..1: as the shaders see it (bilinear between texels). */
    visAt(x, z) {
      const u = (x - s.x0) / cell, v = (z - s.z0) / cell;
      const i = Math.floor(u), k = Math.floor(v), fu = u - i, fv = v - k;
      const h = (at(i, k) * (1 - fu) + at(i + 1, k) * fu) * (1 - fv) + (at(i, k + 1) * (1 - fu) + at(i + 1, k + 1) * fu) * fv;
      const e = light.el / s.maxDeg, p = Math.max(1e-3, light.pen / s.maxDeg);
      return smooth(-p, p, e - h);
    },
    dispose() { tex.dispose(); },
  };
}

/** The same uniforms for an island without a horizon: every place sees the light (mnSky gives 1). */
export function horizonFallback() {
  const tex = new THREE.DataArrayTexture(new Uint8Array(8), 1, 1, 2);
  tex.needsUpdate = true;
  return {
    texture: tex,
    uniforms: {
      tSky: { value: tex }, uSkyGrid: { value: new THREE.Vector4(0, 0, 1, 1) },
      uSkyW0: { value: new THREE.Vector4(1, 0, 0, 0) }, uSkyW1: { value: new THREE.Vector4(0, 0, 0, 0) },
      uSkyEl: { value: new THREE.Vector2(1, 0.03) },
    },
    get light() { return { az: 245, el: 42, pen: 2 }; },
    setLight() {},
    visAt: () => 1,
    dispose() { tex.dispose(); },
  };
}
