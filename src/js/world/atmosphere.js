/**
 * The open world's sky, air and light (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, "Atmosphere").
 *
 * Every region has its own air: the colour of its sky and of its haze, how thick the haze is, the colour and
 * strength of its sunlight and of its ambient light, its cloud cover (CONFIG.matanui.atmosphere.regions). The
 * viewer's air is the blend of the regions around him by their share of the ground he stands on, eased over a
 * few seconds, so walking from the Motara desert into Le-Wahi's jungle turns dust into green mist without a
 * border. The hour bends all of it (daynight.js): the sun or the moon lights the island from where it stands,
 * the hour's colours take over the region's sky, haze, clouds and light as far as the hour's key says, and the
 * night sky has its stars and its moon. Under the ground the hour changes nothing (Onu-Koro keeps its lamps).
 *
 * One sky dome (always around the camera, drawn at the far plane), one fog whose colour is the sky's horizon
 * (distant mountains fade into the sky they stand against), one hemisphere light, one directional light (the sun
 * by day, the moon by night) with a shadow map that follows the viewer.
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
uniform vec3 uZenith, uHorizon, uSunDir, uSunColor, uCloudLit, uCloudDark, uMoonDir, uMoonColor, uTwilight;
uniform float uCover, uTime, uGlow, uSunVis, uMoonVis, uStars, uTwilightK;
uniform vec4 uSkyK;   // the moon's disc (cos of its radius); the stars: share of cells with one, cells around the sky, twinkle
uniform sampler2D tNoise;
varying vec3 vDir;
float mnHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, 1.0 - pow(1.0 - h, 2.6));
  // dawn's and dusk's glow, low in the sky and strongest toward the sun
  if (uTwilightK > 0.001) {
    float sl = length(uSunDir.xz), dl = length(d.xz);
    float toward = sl > 1e-4 && dl > 1e-4 ? max(dot(d.xz / dl, uSunDir.xz / sl), 0.0) : 0.0;
    col = mix(col, uTwilight, uTwilightK * exp(-h * 7.0) * (0.3 + 0.7 * toward * toward));
  }
  // the stars: one at a random place in some cells of a grid around the sky, faint low down (the haze)
  if (uStars > 0.001 && d.y > 0.0) {
    vec3 p = d * uSkyK.z, c = floor(p);
    float r = mnHash(c);
    if (r < uSkyK.y) {
      vec3 at = c + 0.25 + 0.5 * vec3(mnHash(c + 17.0), mnHash(c + 41.0), mnHash(c + 73.0));
      float tw = 1.0 - uSkyK.w + uSkyK.w * sin(uTime * (1.3 + 3.0 * r / uSkyK.y) + r * 400.0);
      col += vec3(0.86, 0.9, 1.0) * smoothstep(0.2, 0.0, length(p - at)) * tw * uStars * smoothstep(0.03, 0.3, d.y) * (0.35 + 0.65 * mnHash(c + 5.0));
    }
  }
  float s = max(dot(d, uSunDir), 0.0);
  // the sun's own glow in the haze, then its disc
  col += uSunColor * (pow(s, 6.0) * 0.16 + pow(s, 40.0) * 0.3) * uGlow * uSunVis;
  col = mix(col, vec3(1.0, 0.97, 0.9), smoothstep(0.99965, 0.99985, s) * uGlow * uSunVis);
  // the moon: a faint halo, then its disc
  float m = max(dot(d, uMoonDir), 0.0);
  col += uMoonColor * pow(m, 80.0) * 0.07 * uMoonVis * uGlow;
  col = mix(col, uMoonColor, smoothstep(uSkyK.x - 0.00005, uSkyK.x, m) * uMoonVis * uGlow);
  // clouds on a flat ceiling, thinning to nothing at the horizon
  if (d.y > 0.015 && uCover > 0.01) {
    vec2 uv = d.xz / (d.y + 0.18);
    float n = texture2D(tNoise, uv * 0.11 + uTime * vec2(0.0012, 0.0005)).a * 0.62 + texture2D(tNoise, uv * 0.37 - uTime * vec2(0.0019, 0.0011)).r * 0.38;
    float edge = 1.0 - uCover;
    float dens = smoothstep(edge, edge + 0.28, n) * smoothstep(0.015, 0.2, d.y);
    float lit = 0.55 + 0.45 * smoothstep(edge + 0.3, edge, n) + 0.35 * pow(s, 8.0) * uSunVis;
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

const right = new THREE.Vector3(), up = new THREE.Vector3(), at = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/**
 * `p` moved by less than a texel so that it lies on the shadow map's own grid: whole texels along the light camera's
 * right and up (three's lookAt from the sun: right = y x dir, up = dir x right). Pure.
 */
export function snapAcross(p, dir, texel, out) {
  right.crossVectors(UP, dir);
  if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
  right.normalize();
  up.crossVectors(dir, right).normalize();
  const r = p.x * right.x + p.y * right.y + p.z * right.z, u = p.x * up.x + p.y * up.y + p.z * up.z;
  const dr = Math.round(r / texel) * texel - r, du = Math.round(u / texel) * texel - u;
  return out.set(p.x + right.x * dr + up.x * du, p.y + right.y * dr + up.y * du, p.z + right.z * dr + up.z * du);
}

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

/** A look that changes nothing (an island without a day). */
const NO_HOUR = { zenith: [0, 0, 0, 0], horizon: [0, 0, 0, 0], light: [0, 0, 0, 0], skyLight: [0, 0, 0, 0], groundLight: [0, 0, 0, 0], cloudLit: [0, 0, 0, 0],
  cloudDark: [0, 0, 0, 0], twilight: [0, 0, 0, 0], ambient: 1, fog: 1, stars: 0, glow: 0, lightPower: 1, water: 1 };

/** Which of an hour's bends (daynight.js lookAt) each colour of the air takes. */
const BENT = { zenith: 'zenith', horizon: 'horizon', sun: 'light', skyLight: 'skyLight', groundLight: 'groundLight', cloudLit: 'cloudLit', cloudDark: 'cloudDark' };

/**
 * The air as the hour shows it (pure; tested): each colour bent toward the hour's as far as its key says, the haze,
 * the light and the ambient light by the hour's numbers; `amount` 0..1 of all that (0: under the ground, where the
 * hour changes nothing). `out.water`: how bright the water's own colour is.
 * @param {object} air a blended air (blendAir)
 * @param {object} look the hour's look (daynight.js lookAt)
 */
export function bendAir(air, look, amount, out) {
  for (const k of AIR_KEYS) {
    const o = out[k] || (out[k] = [0, 0, 0]), b = look[BENT[k]], t = b[3] * amount;
    for (let c = 0; c < 3; c++) o[c] = air[k][c] + (b[c] - air[k][c]) * t;
  }
  const by = (v) => 1 + (v - 1) * amount;
  out.density = air.density * by(look.fog);
  out.sunPower = air.sunPower * by(look.lightPower);
  out.ambientPower = air.ambientPower * by(look.ambient);
  out.cover = air.cover;
  out.water = by(look.water);
  return out;
}

/**
 * @param {object} o
 * @param {number[]} o.sun unit vector toward the sun (world) when there is no day (`day` absent: the sun stands still)
 * @param {string[]} o.regions the regions' ids in the order their weights come
 * @param {object} o.cfg CONFIG.matanui.atmosphere
 * @param {object} [o.day] the island's clock (daynight.js createDay): where the sun and the moon are, the hour's look
 * @param {{moon:number[], stars:number[]}} [o.sky] CONFIG.matanui.daynight.sky: the moon's disc, the stars
 */
export function createAtmosphere({ sun: sunDir, regions, cfg, day = null, sky: skyCfg = null }) {
  const group = new THREE.Group();
  group.name = 'atmosphere';
  const airs = regions.map((id) => airOf(cfg.regions[id]));
  const rest = airOf(cfg.regions.sea);
  const now = blendAir(airs, regions.map(() => 0), rest, {});
  const shown = bendAir(now, NO_HOUR, 0, {});              // the air as the hour shows it (what everything reads)
  const target = {};

  const noise = new THREE.DataTexture(noiseBytes(128, 7), 128, 128, THREE.RGBAFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter; noise.minFilter = THREE.LinearMipmapLinearFilter; noise.generateMipmaps = true;
  noise.needsUpdate = true;

  const dir = new THREE.Vector3(sunDir[0], sunDir[1], sunDir[2]).normalize();
  const moonCfg = skyCfg ? skyCfg.moon : [0.99978, 0xe8eeff], starCfg = skyCfg ? skyCfg.stars : [0, 120, 0];
  const U = {
    uZenith: { value: new THREE.Vector3() }, uHorizon: { value: new THREE.Vector3() }, uSunDir: { value: dir.clone() },
    uSunColor: { value: new THREE.Vector3() }, uCloudLit: { value: new THREE.Vector3() }, uCloudDark: { value: new THREE.Vector3() },
    uCover: { value: 0 }, uTime: { value: 0 }, uGlow: { value: 1 }, tNoise: { value: noise },
    uSunVis: { value: 1 }, uMoonDir: { value: new THREE.Vector3(0, -1, 0) }, uMoonVis: { value: 0 }, uMoonColor: { value: new THREE.Vector3(...rgb(moonCfg[1])) },
    uStars: { value: 0 }, uTwilight: { value: new THREE.Vector3() }, uTwilightK: { value: 0 },
    uSkyK: { value: new THREE.Vector4(moonCfg[0], starCfg[0], starCfg[1], starCfg[2]) },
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

  let sunScale = 1, dark = 0, lamp = 0, t = 0, glow = 0;
  const ug = cfg.underground, lampSky = rgb(ug.sky), lampGround = rgb(ug.ground), haze = rgb(ug.haze);
  const mix = (a, b, k, c) => a[c] + (b[c] - a[c]) * k;
  const smooth = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  /** The scene's lights as numbers, for what lights itself in its own shader (props.js: the merged rings). */
  const lighting = { dir, sun: new THREE.Color(), sky: new THREE.Color(), ground: new THREE.Color() };
  /** Where the light comes from now: the sun or the moon (a light under the horizon still points a little down). */
  const aim = () => {
    if (!day) return;
    const L = day.state.lightDir;
    dir.set(L[0], Math.max(L[1], 0.06), L[2]).normalize();
  };
  const apply = () => {
    if (day) {
      bendAir(now, day.state.look, 1 - dark, shown);
      shown.sunPower *= day.state.lightFade;
    } else bendAir(now, NO_HOUR, 0, shown);
    const a = shown;
    U.uZenith.value.fromArray(a.zenith); U.uHorizon.value.fromArray(a.horizon);
    U.uSunColor.value.fromArray(a.sun); U.uCloudLit.value.fromArray(a.cloudLit); U.uCloudDark.value.fromArray(a.cloudDark);
    U.uCover.value = a.cover; U.uGlow.value = 1 - dark;
    if (day) {
      const st = day.state, look = st.look;
      U.uSunDir.value.fromArray(st.sun.dir);
      U.uSunVis.value = smooth(-1.5, 0.5, st.sun.el);
      U.uMoonDir.value.fromArray(st.moon.dir);
      U.uMoonVis.value = smooth(-1.5, 0.5, st.moon.el);
      U.uStars.value = look.stars * (1 - dark);
      U.uTwilight.value.fromArray(look.twilight);
      U.uTwilightK.value = look.twilight[3] * (1 - dark);
      glow = look.glow * (1 - dark);
    } else U.uSunDir.value.copy(dir);
    // (under the ground the far air is the lamps' haze: rock stands dark against it)
    fog.color.setRGB(mix(a.horizon, haze, dark, 0), mix(a.horizon, haze, dark, 1), mix(a.horizon, haze, dark, 2), THREE.SRGBColorSpace);
    // (a cave's air ends in darkness a short way off)
    const openFar = cfg.fogReach / Math.max(1e-6, a.density);
    fog.far = openFar + (ug.fogFar - openFar) * dark * dark;
    // under the ground the sky's light gives way to the lamps': warm from above, earth-dark from below, and
    // stronger the nearer a lamp stands (`lamp`, 0..1)
    hemi.color.setRGB(mix(a.skyLight, lampSky, dark, 0), mix(a.skyLight, lampSky, dark, 1), mix(a.skyLight, lampSky, dark, 2), THREE.SRGBColorSpace);
    hemi.groundColor.setRGB(mix(a.groundLight, lampGround, dark, 0), mix(a.groundLight, lampGround, dark, 1), mix(a.groundLight, lampGround, dark, 2), THREE.SRGBColorSpace);
    hemi.intensity = a.ambientPower * (1 - dark * ug.ambientCut) * (1 + dark * ug.lampGain * lamp);
    sun.color.setRGB(a.sun[0], a.sun[1], a.sun[2], THREE.SRGBColorSpace);
    sun.intensity = a.sunPower * sunScale * (1 - dark);
    lighting.sun.copy(sun.color).multiplyScalar(sun.intensity);
    lighting.sky.copy(hemi.color).multiplyScalar(hemi.intensity);
    lighting.ground.copy(hemi.groundColor).multiplyScalar(hemi.intensity);
  };
  aim();
  apply();

  return {
    group, fog, sun, hemi, sky,
    /** The air as it is shown right now (the water and the terrain read the horizon, the zenith and the light from it). */
    get air() { return shown; },
    /** The air of a place by its region weights, wherever the viewer is (what is lit once, far away, is lit with it). */
    airAt(weights, out = {}) { return blendAir(airs, weights, rest, out); },
    /** Unit vector toward the light that casts the shadows: the sun, or the moon at night. */
    get sunDir() { return dir; },
    /** The scene's lights as numbers (linear colour times intensity): { dir, sun, sky, ground }. */
    get lighting() { return lighting; },
    /** How lit the villages are by the hour, 0 (day) .. 1 (night); 0 under the ground (the lamps there are their own). */
    get glow() { return glow; },
    /**
     * What the terrain multiplies its sunlight by: the scene's sun dims where the viewer stands in the shadow of
     * the island's mountains (so he and everything near him are lit as the ground around them is), and the
     * ground, which carries that shadow itself, undoes that.
     */
    get sunCompensation() { return 1 / (sunScale * (1 - dark) || 1e-3); },
    /** How far from daylight the viewer is right now, 0..1 (eased toward what `update` was last given). */
    get dark() { return dark; },
    /**
     * @param {number} dt
     * @param {{x:number, y:number, z:number}} focus the viewer
     * @param {number[]} weights one per region, as given to createAtmosphere
     * @param {number} shade 0..1: how much of the light reaches the viewer past the island's horizon (horizon.js)
     * @param {number} [under] 0..1: how far underground the viewer is (no sun, no sky light)
     * @param {boolean} [snap] no easing (a new place: the loading screen; a jump of the clock)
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
      aim();
      apply();
      // the shadow map follows the viewer, snapped to its own texels (no shimmer as he walks or falls): along the two axes
      // of the map's own picture, across the light - not the world's x and z, which let it slide with his height
      const texel = (cfg.shadow.half * 2) / cfg.shadow.size;
      snapAcross(focus, dir, texel, at);
      sun.target.position.copy(at);
      sun.position.set(at.x + dir.x * cfg.shadow.distance, at.y + dir.y * cfg.shadow.distance, at.z + dir.z * cfg.shadow.distance);
    },
    dispose() { sky.geometry.dispose(); sky.material.dispose(); noise.dispose(); },
  };
}
