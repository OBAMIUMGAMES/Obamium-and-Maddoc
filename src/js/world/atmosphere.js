/**
 * The open world's sky, air and light (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Atmosphere").
 *
 * Every region has its own air: the colour of its sky and of its haze, how thick the haze is, the colour and
 * strength of its sunlight and of its ambient light, its cloud cover (CONFIG.matanui.atmosphere.regions). The
 * viewer's air is the blend of the regions around him by their share of the ground he stands on, eased over a
 * few seconds, so walking from the Motara desert into Le-Wahi's jungle turns dust into green mist without a
 * border. The sun never moves (the island's large shadows are baked for it).
 *
 * One sky dome (always around the camera, drawn at the far plane), one fog whose colour is the sky's horizon
 * (distant mountains fade into the sky they stand against), one hemisphere light, one sun with a shadow map
 * that follows the viewer.
 *
 * The fog is the linear kind the arenas use, not an exponential one: three.js builds a separate shader for
 * every material per fog kind, and the fighters, the robots and every effect are already compiled for the
 * linear kind. It runs from the viewer to `fogReach / density` m (three.js eases it with a smoothstep, which
 * over that span is within a few percent of 1 - exp(-(d * density)^2)).
 */
import * as THREE from 'three';
import { noiseBytes } from './noise.js';

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);   // around the camera, whatever it does
  gl_Position = p.xyww;                                                 // at the far plane
}`;
const SKY_FRAG = /* glsl */`
uniform vec3 uZenith, uHorizon, uSunDir, uSunColor, uCloudLit, uCloudDark;
uniform float uCover, uTime, uGlow;
uniform sampler2D tNoise;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, 1.0 - pow(1.0 - h, 2.6));
  float s = max(dot(d, uSunDir), 0.0);
  // the sun's own glow in the haze, then its disc
  col += uSunColor * (pow(s, 6.0) * 0.16 + pow(s, 40.0) * 0.3) * uGlow;
  col = mix(col, vec3(1.0, 0.97, 0.9), smoothstep(0.99965, 0.99985, s) * uGlow);
  // clouds on a flat ceiling, thinning to nothing at the horizon
  if (d.y > 0.015 && uCover > 0.01) {
    vec2 uv = d.xz / (d.y + 0.18);
    float n = texture2D(tNoise, uv * 0.11 + uTime * vec2(0.0012, 0.0005)).a * 0.62 + texture2D(tNoise, uv * 0.37 - uTime * vec2(0.0019, 0.0011)).r * 0.38;
    float edge = 1.0 - uCover;
    float dens = smoothstep(edge, edge + 0.28, n) * smoothstep(0.015, 0.2, d.y);
    float lit = 0.55 + 0.45 * smoothstep(edge + 0.3, edge, n) + 0.35 * pow(s, 8.0);
    col = mix(col, mix(uCloudDark, uCloudLit, clamp(lit, 0.0, 1.0)), dens * 0.92);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const rgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

/** One region's air as numbers ready to blend (colours as sRGB triplets). */
function airOf(a) {
  return {
    zenith: rgb(a.zenith), horizon: rgb(a.horizon), density: a.density,
    sun: rgb(a.sun[0]), sunPower: a.sun[1],
    skyLight: rgb(a.ambient[0]), groundLight: rgb(a.ambient[1]), ambientPower: a.ambient[2],
    cover: a.clouds[0], cloudLit: rgb(a.clouds[1]), cloudDark: rgb(a.clouds[2]),
  };
}
const AIR_KEYS = ['zenith', 'horizon', 'sun', 'skyLight', 'groundLight', 'cloudLit', 'cloudDark'];
const AIR_NUMS = ['density', 'sunPower', 'ambientPower', 'cover'];

/**
 * Blend airs by weights (pure; tested): `airs[i]` with `weights[i]`, the remainder of 1 going to `rest`.
 * @returns the blended air, written into `out`
 */
export function blendAir(airs, weights, rest, out) {
  let sum = 0;
  for (const w of weights) sum += w;
  const scale = sum > 1 ? 1 / sum : 1, wr = Math.max(0, 1 - sum * scale);
  for (const k of AIR_KEYS) {
    const o = out[k] || (out[k] = [0, 0, 0]);
    for (let c = 0; c < 3; c++) { let v = rest[k][c] * wr; for (let i = 0; i < airs.length; i++) v += airs[i][k][c] * weights[i] * scale; o[c] = v; }
  }
  for (const k of AIR_NUMS) { let v = rest[k] * wr; for (let i = 0; i < airs.length; i++) v += airs[i][k] * weights[i] * scale; out[k] = v; }
  return out;
}

/**
 * @param {object} o
 * @param {number[]} o.sun unit vector toward the sun (world)
 * @param {string[]} o.regions the regions' ids in the order their weights come
 * @param {object} o.cfg CONFIG.matanui.atmosphere
 */
export function createAtmosphere({ sun: sunDir, regions, cfg }) {
  const group = new THREE.Group();
  group.name = 'atmosphere';
  const airs = regions.map((id) => airOf(cfg.regions[id]));
  const rest = airOf(cfg.regions.sea);
  const now = blendAir(airs, regions.map(() => 0), rest, {});
  const target = {};

  const noise = new THREE.DataTexture(noiseBytes(128, 7), 128, 128, THREE.RGBAFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.generateMipmaps = true;
  noise.needsUpdate = true;

  const dir = new THREE.Vector3(sunDir[0], sunDir[1], sunDir[2]).normalize();
  const U = {
    uZenith: { value: new THREE.Vector3() }, uHorizon: { value: new THREE.Vector3() }, uSunDir: { value: dir.clone() },
    uSunColor: { value: new THREE.Vector3() }, uCloudLit: { value: new THREE.Vector3() }, uCloudDark: { value: new THREE.Vector3() },
    uCover: { value: 0 }, uTime: { value: 0 }, uGlow: { value: 1 }, tNoise: { value: noise },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({ uniforms: U, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.frustumCulled = false;
  sky.renderOrder = 900;          // after the opaque world: only the pixels nothing covered
  sky.matrixAutoUpdate = false;
  group.add(sky);

  const fog = new THREE.Fog(0xffffff, 0, 2000);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x808080, 1);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(cfg.shadow.size, cfg.shadow.size);
  const sc = sun.shadow.camera, half = cfg.shadow.half;
  sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = cfg.shadow.distance * 2;
  sun.shadow.bias = cfg.shadow.bias;
  sun.shadow.normalBias = cfg.shadow.normalBias;
  group.add(sun);
  group.add(sun.target);

  let sunScale = 1, dark = 0, lamp = 0, t = 0;
  const ug = cfg.underground, lampSky = rgb(ug.sky), lampGround = rgb(ug.ground), haze = rgb(ug.haze);
  const mix = (a, b, k, c) => a[c] + (b[c] - a[c]) * k;
  const apply = () => {
    U.uZenith.value.fromArray(now.zenith); U.uHorizon.value.fromArray(now.horizon);
    U.uSunColor.value.fromArray(now.sun); U.uCloudLit.value.fromArray(now.cloudLit); U.uCloudDark.value.fromArray(now.cloudDark);
    U.uCover.value = now.cover; U.uGlow.value = 1 - dark;
    // (under the ground the far air is the lamps' haze: rock stands dark against it)
    fog.color.setRGB(mix(now.horizon, haze, dark, 0), mix(now.horizon, haze, dark, 1), mix(now.horizon, haze, dark, 2), THREE.SRGBColorSpace);
    // (a cave's air ends in darkness a short way off)
    const openFar = cfg.fogReach / Math.max(1e-6, now.density);
    fog.far = openFar + (ug.fogFar - openFar) * dark * dark;
    // under the ground the sky's light gives way to the lamps': warm from above, earth-dark from below, and
    // stronger the nearer a lamp stands (`lamp`, 0..1)
    hemi.color.setRGB(mix(now.skyLight, lampSky, dark, 0), mix(now.skyLight, lampSky, dark, 1), mix(now.skyLight, lampSky, dark, 2), THREE.SRGBColorSpace);
    hemi.groundColor.setRGB(mix(now.groundLight, lampGround, dark, 0), mix(now.groundLight, lampGround, dark, 1), mix(now.groundLight, lampGround, dark, 2), THREE.SRGBColorSpace);
    hemi.intensity = now.ambientPower * (1 - dark * ug.ambientCut) * (1 + dark * ug.lampGain * lamp);
    sun.color.setRGB(now.sun[0], now.sun[1], now.sun[2], THREE.SRGBColorSpace);
    sun.intensity = now.sunPower * sunScale * (1 - dark);
  };
  apply();

  return {
    group, fog, sun, hemi, sky,
    /** The blended air right now (the water and the terrain read the horizon, the zenith and the sun from it). */
    get air() { return now; },
    /** The air of a place by its region weights, wherever the viewer is (what is lit once, far away, is lit with it). */
    airAt(weights, out = {}) { return blendAir(airs, weights, rest, out); },
    get sunDir() { return dir; },
    /**
     * What the terrain multiplies its sunlight by: the scene's sun dims where the viewer stands in the island's
     * baked shadow (so he and everything near him are lit as the ground around them is), and the ground,
     * which carries the baked shadow itself, undoes that.
     */
    get sunCompensation() { return 1 / (sunScale * (1 - dark) || 1e-3); },
    /** How far from daylight the viewer is right now, 0..1 (eased toward what `update` was last given). */
    get dark() { return dark; },
    /**
     * @param {number} dt
     * @param {{x:number, y:number, z:number}} focus the viewer
     * @param {number[]} weights one per region, as given to createAtmosphere
     * @param {number} shade 0..1: how much of the sun reaches the viewer through the island's baked shadows
     * @param {number} [under] 0..1: how far underground the viewer is (no sun, no sky light)
     * @param {boolean} [snap] no easing (a new place: the loading screen)
     * @param {number} [lampLight] 0..1: how much lamp light reaches the viewer there (under the ground only)
     */
    update(dt, focus, weights, shade = 1, under = 0, snap = false, lampLight = 0) {
      t += dt;
      U.uTime.value = t;
      blendAir(airs, weights, rest, target);
      const k = snap ? 1 : Math.min(1, dt * cfg.ease);
      for (const key of AIR_KEYS) for (let c = 0; c < 3; c++) now[key][c] += (target[key][c] - now[key][c]) * k;
      for (const key of AIR_NUMS) now[key] += (target[key] - now[key]) * k;
      const want = cfg.shadeFloor + (1 - cfg.shadeFloor) * shade;
      sunScale += (want - sunScale) * (snap ? 1 : Math.min(1, dt * 2.5));
      dark += (under - dark) * (snap ? 1 : Math.min(1, dt * 2));
      if (Math.abs(under - dark) < 0.004) dark = under;              // (it arrives: eased alone it never would)
      lamp += (lampLight - lamp) * (snap ? 1 : Math.min(1, dt * 4));
      apply();
      // the shadow map follows the viewer, snapped to its own texels (no shimmer as he walks)
      const texel = (cfg.shadow.half * 2) / cfg.shadow.size;
      const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
      sun.target.position.set(fx, focus.y, fz);
      sun.position.set(fx + dir.x * cfg.shadow.distance, focus.y + dir.y * cfg.shadow.distance, fz + dir.z * cfg.shadow.distance);
    },
    dispose() { sky.geometry.dispose(); sky.material.dispose(); noise.dispose(); },
  };
}
