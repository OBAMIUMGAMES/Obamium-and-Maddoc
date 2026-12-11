/**
 * INFERNO SLAM's PLANETARY DESTRUCTION (design/ultimates.md): a separate, lightweight space scene the
 * framework renders instead of the arena (`scene` event 'planet'), driven by the ultimate's timeline through
 * cues: glow -> crack -> energy -> destabilize -> hold -> explode -> aftermath.
 *
 * The planet is the supplied storyboard's Spherus Magna (assets/cinematics/spherus-magna.jpg, built from its
 * establishing panel by tools/build-planet.mjs), on a sphere cut into Voronoi plates - ONE mesh and ONE draw
 * call: the plates' drift, separation and flight (and their tumbling) are computed in its vertex shader; the
 * light, the atmosphere, the fractures spreading from the impact point (two networks: the plates' fault lines
 * and finer branches), the heat and the cooling in its fragment shader. Around it: a star field (one Points),
 * a faint nebula, the storyboard's sun flare, an interior glow, energy jets rising from the cracks (one
 * Points, animated on the GPU), the explosion (flash, fireballs, rays, a shockwave ring and shell) and debris
 * (one Points). Nothing is simulated on the CPU per fragment; everything is built once (when the match that
 * can use it starts, or at the ultimate's activation) and released after the result screen.
 *
 * TOAKU's SUPER GALAXY MACHINEGUN IMPACT reuses this very scene - the same planet, sky, camera and cue mechanism -
 * through its own cues, which leave the planet whole: greenSurge (a green flash erupting from the surface where the
 * blow's energy comes out) -> greenWave (a luminous green shockwave racing over the surface, the atmosphere lit, a
 * shell swelling into space) -> calm. `reset()` puts everything back before each use (the scene is kept between
 * them).
 */
import * as THREE from 'three';
import planetJpg from '../../../assets/cinematics/spherus-magna.jpg';

const PLATES = 28, BRANCHES = 56;
const IMPACT = new THREE.Vector3(-0.16, 0.2, 0.966).normalize(); // where the blow lands (the planet's frame, facing the camera)

/** The shader's fault-line wander (warp in PLANET_FRAG), in JS. */
function warpJS(p, out) {
  const { x, y, z } = p, S = Math.sin;
  out.set(
    x + 0.085 * (S(y * 5.1 + 1.3) + S(z * 7.3 + 0.4)) + 0.022 * S(y * 17.0 + 0.3),
    y + 0.085 * (S(z * 4.7 + 2.1) + S(x * 6.1 + 1.1)) + 0.022 * S(z * 15.0 + 1.7),
    z + 0.085 * (S(x * 5.3 + 0.7) + S(y * 6.7 + 2.9)) + 0.022 * S(x * 19.0 + 2.2),
  );
  return out.normalize();
}
/** Deterministic random. */
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
/** `n` roughly even directions (Fibonacci, jittered). */
function spread(n, seed, jitter = 0.18) {
  const r = rng(seed), out = [];
  for (let k = 0; k < n; k++) {
    const z = 1 - (2 * (k + 0.5)) / n, rr = Math.sqrt(1 - z * z), a = k * 2.399963229728653;
    out.push(new THREE.Vector3(rr * Math.cos(a) + (r() - 0.5) * jitter, rr * Math.sin(a) + (r() - 0.5) * jitter, z + (r() - 0.5) * jitter).normalize());
  }
  return out;
}

const NOISE = `
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

const PLANET_VERT = `
uniform float uDrift, uShake, uClock, uBoom, uSpeed;
attribute vec4 aPlate;   // xyz: the plate's centre direction, w: its random 0..1
attribute vec4 aSpin;    // xyz: tumble axis, w: tumble rate
varying vec3 vRest;      // where this point sits on the intact planet (texturing, cracks)
varying vec3 vN;         // its normal, turned with its plate
varying vec3 vView;
varying float vPlateR;
vec3 rotA(vec3 v, vec3 a, float t) { float c = cos(t), s = sin(t); return v * c + cross(a, v) * s + a * dot(a, v) * (1.0 - c); }
void main() {
  vRest = position;
  vPlateR = aPlate.w;
  vec3 dir = aPlate.xyz;
  vec3 pivot = dir * 0.985;
  // destabilizing: each plate rises a little on its own and trembles
  float lift = uDrift * (0.018 + 0.03 * aPlate.w) + uShake * 0.006 * sin(uClock * 31.0 + aPlate.w * 57.0);
  // the explosion: thrown outward (fast, then slowing), tumbling about its own axis
  float t = max(0.0, uBoom);
  float travel = uSpeed * (0.55 + aPlate.w) * (1.0 - exp(-t * 0.9)) / 0.9 + t * 0.08;
  float ang = aSpin.w * t;
  vec3 local = rotA(position - pivot, aSpin.xyz, ang);
  vec3 p = pivot + local + dir * (lift + travel);
  vN = rotA(normalize(position), aSpin.xyz, ang);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const PLANET_FRAG = `
uniform sampler2D uMap;
uniform vec3 uSeedsA[${PLATES}];
uniform vec3 uSeedsB[${BRANCHES}];
uniform vec3 uImpact, uSun;
uniform float uGlow, uCrack, uBranch, uWiden, uHeat, uCool, uFade, uClock, uBoom, uWave, uWaveA;
uniform vec3 uGlowCol, uWaveCol;
varying vec3 vRest; varying vec3 vN; varying vec3 vView; varying float vPlateR;
${NOISE}
// the fault lines' wander: smooth sines (exact on the GPU and in JS, so the jets found in JS sit on the drawn cracks)
vec3 warp(vec3 p) {
  vec3 w = vec3(sin(p.y * 5.1 + 1.3) + sin(p.z * 7.3 + 0.4), sin(p.z * 4.7 + 2.1) + sin(p.x * 6.1 + 1.1), sin(p.x * 5.3 + 0.7) + sin(p.y * 6.7 + 2.9));
  vec3 v = vec3(sin(p.y * 17.0 + 0.3), sin(p.z * 15.0 + 1.7), sin(p.x * 19.0 + 2.2));
  return normalize(p + 0.085 * w + 0.022 * v);
}
vec2 vor(vec3 p) {
  float f1 = 9.0, f2 = 9.0;
  for (int i = 0; i < ${PLATES}; i++) { float d = 1.0 - dot(p, uSeedsA[i]); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
  return vec2(f1, f2);
}
vec2 vorB(vec3 p) {
  float f1 = 9.0, f2 = 9.0;
  for (int i = 0; i < ${BRANCHES}; i++) { float d = 1.0 - dot(p, uSeedsB[i]); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
  return vec2(f1, f2);
}
void main() {
  vec3 p = normalize(vRest);
  vec2 uv = vec2(atan(p.x, p.z) / 6.2831853 + 0.5, asin(clamp(p.y, -1.0, 1.0)) / 3.1415927 + 0.5);
  vec3 alb = texture2D(uMap, uv).rgb;
  vec3 N = normalize(vN);
  vec3 V = normalize(vView);
  // the inner side of a plate: molten rock, cooling after the blast
  if (!gl_FrontFacing) {
    vec3 lava = mix(vec3(1.0, 0.35, 0.04), vec3(0.12, 0.008, 0.0), uCool) * (1.1 - 0.6 * uCool);
    gl_FragColor = linearToOutputTexel(vec4(lava * uFade, 1.0));
    return;
  }
  // the sun from the upper left (as in the storyboard), soft terminator, a little bounce
  float nl = dot(N, normalize(uSun));
  float lit = smoothstep(-0.12, 0.85, nl);
  vec3 col = alb * (0.02 + 1.25 * lit) * vec3(1.04, 1.0, 0.95);
  // atmosphere: a thin blue rim on the lit side (burning orange as the planet heats up)
  float fr = pow(1.0 - max(0.0, dot(N, V)), 4.0);
  vec3 atm = mix(vec3(0.16, 0.34, 0.85), vec3(1.0, 0.4, 0.08), uHeat);
  col += atm * fr * (0.15 + 0.85 * smoothstep(-0.2, 0.7, nl)) * (1.0 - uBoom * 0.5) * 0.55;
  // fractures: the plates' fault lines and finer branches, revealed by a ragged front from the impact
  vec3 q = warp(p);
  vec2 a = vor(q), b = vorB(q);
  float ea = a.y - a.x, eb = b.y - b.x;
  float ang = acos(clamp(dot(p, uImpact), -1.0, 1.0));
  float front = uCrack * 3.3 + 0.35 * (vn(p * 5.0 + 3.0) - 0.5);
  float revealA = smoothstep(front, front - 0.22, ang);
  float revealB = smoothstep(front - 0.35, front - 0.6, ang) * uBranch;
  float wA = 0.0018 + 0.010 * uWiden, wB = 0.0009 + 0.004 * uWiden;
  float crackA = (1.0 - smoothstep(0.0, wA, ea)) * revealA;
  float crackB = (1.0 - smoothstep(0.0, wB, eb)) * revealB * 0.85;
  float halo = (1.0 - smoothstep(0.0, wA * 6.0, ea)) * revealA * (0.25 + 0.75 * uWiden);
  float c = max(crackA, crackB);
  vec3 hot = mix(vec3(1.0, 0.32, 0.03), vec3(1.0, 0.78, 0.3), smoothstep(0.3, 0.9, c));
  hot = mix(hot, vec3(1.0, 0.97, 0.85), smoothstep(0.85, 1.0, c) * (0.4 + 0.6 * uHeat));
  float heatK = (1.0 - uCool * 0.85);
  col = mix(col, col * 0.55, halo * 0.6);
  col += hot * c * (1.5 + 2.5 * uHeat) * heatK + vec3(1.0, 0.38, 0.06) * halo * (0.5 + 1.2 * uHeat) * heatK;
  // the first glow where the blow lands, and the interior shining through as it destabilizes
  float spot = exp(-ang * ang / (0.0035 + 0.02 * uGlow)) * uGlow;
  col += uGlowCol * spot * 3.0;
  // a shockwave racing over the surface from the impact, the ground behind it still glowing, the air lit (the
  // planet itself untouched)
  if (uWaveA > 0.0) {
    float wf = uWave * 3.3;
    float band = exp(-pow((ang - wf) / (0.045 + 0.09 * uWave), 2.0));
    float behind = smoothstep(wf + 0.05, wf - 0.45, ang) * (1.0 - 0.7 * uWave);
    col += uWaveCol * (band * 2.4 + behind * 0.4) * uWaveA * (0.55 + 0.45 * lit);
    col += uWaveCol * fr * uWaveA * (0.35 + 0.9 * band);
  }
  col += vec3(1.0, 0.42, 0.08) * uHeat * uHeat * 0.35 * (0.6 + 0.4 * vn(p * 6.0 + uClock));
  // the texture was decoded to linear light: back to the display's colour space (the painting's own colours)
  gl_FragColor = linearToOutputTexel(vec4(col * uFade, 1.0));
}`;

const SKY_VERT = `varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAG = `varying vec3 vD; uniform float uFade;
${NOISE}
float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vn(p); p *= 2.1; a *= 0.5; } return v; }
void main() {
  float n = fbm(vD * 3.0 + 7.0), m = fbm(vD * 6.0 - 3.0);
  vec3 c = vec3(0.004, 0.004, 0.012);
  c += vec3(0.10, 0.05, 0.20) * smoothstep(0.55, 0.85, n) * 0.55;    // faint violet nebula
  c += vec3(0.04, 0.08, 0.20) * smoothstep(0.6, 0.9, m) * 0.45;      // and blue
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

const STAR_VERT = `attribute float aSize; attribute float aPhase; attribute vec3 aCol; uniform float uTime, uFade; varying vec3 vC;
void main() { vC = aCol * (0.7 + 0.3 * sin(uTime * (1.3 + aPhase) + aPhase * 20.0)) * uFade; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize; gl_Position = projectionMatrix * mv; }`;
const STAR_FRAG = `varying vec3 vC; void main() { vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vC * a, 1.0); }`;

/** Energy jets from the cracks: each particle loops up out of its crack once the fracture front has passed it. */
const JET_VERT = `attribute vec3 aBase; attribute float aSeed; attribute float aReveal; uniform float uTime, uFront, uEnergy, uScale, uBoom;
varying float vA;
void main() {
  float life = fract(uTime * (0.55 + aSeed * 0.6) + aSeed * 7.0);
  float on = smoothstep(aReveal + 0.1, aReveal - 0.15, uFront * 3.3) * uEnergy * (1.0 - smoothstep(0.0, 0.25, uBoom));
  vec3 p = aBase * (1.0 + life * (0.1 + 0.22 * aSeed));
  vA = on * (1.0 - life) * (0.6 + 0.4 * aSeed);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uScale * (0.06 + 0.05 * aSeed) / -mv.z * (1.0 - life * 0.5);
  gl_Position = projectionMatrix * mv;
}`;
const JET_FRAG = `varying float vA; void main() { vec2 d = gl_PointCoord - 0.5; float r = length(d); float a = smoothstep(0.5, 0.0, r) * vA; gl_FragColor = vec4(vec3(1.0, 0.62, 0.2) * a * 2.0 + vec3(1.0, 0.95, 0.8) * a * smoothstep(0.25, 0.0, r), 1.0); }`;

/** Debris: thrown outward from the blast, slowing, cooling from white-hot to dark red, fading. */
const DEB_VERT = `attribute vec3 aDir; attribute float aSpeed; attribute float aSize; uniform float uBoom, uScale, uFade;
varying float vT; varying float vA;
void main() {
  float t = max(0.0, uBoom);
  vec3 p = aDir * (0.9 + aSpeed * (1.0 - exp(-t * 0.7)) / 0.7 + 0.05 * t);
  vT = clamp(t * (0.25 + 0.35 * aSize), 0.0, 1.0);
  vA = step(0.0001, uBoom) * uFade;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uScale * aSize * 0.05 / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const DEB_FRAG = `varying float vT; varying float vA; void main() { vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.15, length(d)) * vA;
  vec3 c = mix(vec3(1.0, 0.92, 0.7), vec3(1.0, 0.42, 0.08), smoothstep(0.0, 0.35, vT)); c = mix(c, vec3(0.32, 0.05, 0.02), smoothstep(0.35, 1.0, vT));
  gl_FragColor = vec4(c * a * (1.6 - vT), 1.0); }`;

// (RingGeometry's uvs are planar: the ring's own radius drives its edge glow)
const RING_FRAG = `varying float vR; uniform vec3 uColor; uniform float uAlpha; void main() { float e = (vR - 0.86) / 0.14; float a = smoothstep(0.0, 0.55, e) * smoothstep(1.0, 0.8, e); gl_FragColor = vec4(uColor * a * uAlpha * 2.0, 1.0); }`;
const RING_VERT = `varying float vR; void main() { vR = length(position.xy); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SHELL_VERT = `varying vec3 vN; varying vec3 vV; void main() { vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const SHELL_FRAG = `varying vec3 vN; varying vec3 vV; uniform vec3 uColor; uniform float uAlpha; void main() { float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5); gl_FragColor = vec4(uColor * f * uAlpha * 1.8, 1.0); }`;

/** Canvas sprites: a soft glow, a billowing fireball, radial rays. */
function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = () => canvasTex(128, (g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,240,210,0.9)'); r.addColorStop(0.5, 'rgba(255,160,60,0.35)'); r.addColorStop(1, 'rgba(255,90,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
});
const fireTex = () => canvasTex(256, (g, s) => {
  const R = rng(5);
  for (let i = 0; i < 90; i++) {
    const a = R() * Math.PI * 2, d = Math.pow(R(), 0.7) * s * 0.3, x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d, rad = s * (0.08 + R() * 0.16);
    const r = g.createRadialGradient(x, y, 0, x, y, rad);
    const hot = R();
    r.addColorStop(0, `rgba(255,${Math.round(150 + hot * 100)},${Math.round(40 + hot * 120)},0.55)`); r.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  }
});
const raysTex = () => canvasTex(512, (g, s) => {
  const R = rng(11);
  g.translate(s / 2, s / 2);
  for (let i = 0; i < 70; i++) {
    const a = R() * Math.PI * 2, len = s * (0.22 + R() * 0.28), w = 1 + R() * 3.5;
    const gr = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
    gr.addColorStop(0, 'rgba(255,240,200,0.9)'); gr.addColorStop(0.4, 'rgba(255,170,60,0.5)'); gr.addColorStop(1, 'rgba(255,90,0,0)');
    g.strokeStyle = gr; g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * len, Math.sin(a) * len); g.stroke();
  }
});

/**
 * Build the planet scene (once per use; `dispose` frees all of it).
 * @param {{renderer:THREE.WebGLRenderer}} kit
 */
export function buildPlanetScene(kit) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.05, 2000);
  camera.position.set(0, 0.32, 4.6);
  camera.lookAt(0, 0, 0);
  const owned = [];
  const own = (o) => { owned.push(o); return o; };

  // ---- the texture (decoded from the embedded JPEG; until it is ready the planet shows a sand colour)
  const map = own(new THREE.Texture());
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearFilter; map.generateMipmaps = false; map.wrapS = THREE.RepeatWrapping;
  let ready = false;
  const placeholder = own(new THREE.DataTexture(new Uint8Array([176, 132, 86, 255]), 1, 1));
  placeholder.colorSpace = THREE.SRGBColorSpace; placeholder.needsUpdate = true;
  const decode = (async () => {
    const blob = new Blob([planetJpg], { type: 'image/jpeg' });
    const img = typeof createImageBitmap === 'function' ? await createImageBitmap(blob) : await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); });
    map.image = img; map.needsUpdate = true; ready = true;
    pm.uniforms.uMap.value = map;
  })().catch((e) => { if (typeof console !== 'undefined') console.warn('[planet] texture', e); });

  // ---- sky and stars
  const sky = new THREE.Mesh(own(new THREE.SphereGeometry(900, 32, 16)), own(new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: { uFade: { value: 1 } }, side: THREE.BackSide, depthWrite: false })));
  scene.add(sky);
  const NS = 1600, R = rng(3), sp = new Float32Array(NS * 3), ss = new Float32Array(NS), sph = new Float32Array(NS), sc = new Float32Array(NS * 3);
  for (let i = 0; i < NS; i++) {
    const z = R() * 2 - 1, a = R() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    sp.set([r * Math.cos(a) * 600, z * 600, r * Math.sin(a) * 600], i * 3);
    const b = Math.pow(R(), 3);
    ss[i] = 1.2 + b * 2.6; sph[i] = R() * 3;
    const tint = R();
    sc.set(tint < 0.2 ? [0.7, 0.8, 1] : tint > 0.88 ? [1, 0.85, 0.65] : [1, 1, 1], i * 3);
    for (let k = 0; k < 3; k++) sc[i * 3 + k] *= 0.35 + b * 0.9;
  }
  const sg = own(new THREE.BufferGeometry());
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aSize', new THREE.BufferAttribute(ss, 1)); sg.setAttribute('aPhase', new THREE.BufferAttribute(sph, 1)); sg.setAttribute('aCol', new THREE.BufferAttribute(sc, 3));
  const starMat = own(new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: { uTime: { value: 0 }, uFade: { value: 1 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(new THREE.Points(sg, starMat));

  // ---- the planet: an icosphere cut into Voronoi plates, one mesh
  const seedsA = spread(PLATES, 21, 0.35), seedsB = spread(BRANCHES, 77, 0.3);
  const ico = own(new THREE.IcosahedronGeometry(1, 5));
  const pos = ico.attributes.position.array, nv = pos.length / 3;
  const plateOf = new Int16Array(nv / 3);
  const centre = seedsA.map(() => new THREE.Vector3());
  const tc = new THREE.Vector3(), tw0 = new THREE.Vector3();
  for (let t = 0; t < nv / 3; t++) {
    tc.set(0, 0, 0);
    for (let k = 0; k < 3; k++) tc.x += pos[(t * 3 + k) * 3], tc.y += pos[(t * 3 + k) * 3 + 1], tc.z += pos[(t * 3 + k) * 3 + 2];
    tc.normalize();
    const wc = warpJS(tc, tw0);
    let best = 0, bd = -2;
    for (let i = 0; i < PLATES; i++) { const d = wc.dot(seedsA[i]); if (d > bd) { bd = d; best = i; } }
    plateOf[t] = best;
    centre[best].add(tc);
  }
  for (const c of centre) c.normalize();
  const R2 = rng(99);
  const plateRand = seedsA.map(() => R2()), spin = seedsA.map(() => { const v = new THREE.Vector3(R2() - 0.5, R2() - 0.5, R2() - 0.5).normalize(); return [v.x, v.y, v.z, 0.6 + R2() * 1.6]; });
  const aPlate = new Float32Array(nv * 4), aSpin = new Float32Array(nv * 4);
  for (let v = 0; v < nv; v++) {
    const p = plateOf[Math.floor(v / 3)], c = centre[p];
    aPlate.set([c.x, c.y, c.z, plateRand[p]], v * 4);
    aSpin.set(spin[p], v * 4);
  }
  ico.setAttribute('aPlate', new THREE.BufferAttribute(aPlate, 4));
  ico.setAttribute('aSpin', new THREE.BufferAttribute(aSpin, 4));
  const pm = own(new THREE.ShaderMaterial({
    vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG, side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: placeholder }, uSeedsA: { value: seedsA }, uSeedsB: { value: seedsB }, uImpact: { value: IMPACT.clone() }, uSun: { value: new THREE.Vector3(-0.62, 0.5, 0.6).normalize() },
      uGlow: { value: 0 }, uCrack: { value: 0 }, uBranch: { value: 0 }, uWiden: { value: 0 }, uHeat: { value: 0 }, uCool: { value: 0 }, uFade: { value: 1 },
      uDrift: { value: 0 }, uShake: { value: 0 }, uClock: { value: 0 }, uBoom: { value: -1 }, uSpeed: { value: 3.4 },
      uGlowCol: { value: new THREE.Color(1.0, 0.65, 0.25) }, uWave: { value: 0 }, uWaveA: { value: 0 }, uWaveCol: { value: new THREE.Color(0.25, 1.0, 0.4) },
    },
  }));
  const planet = new THREE.Mesh(ico, pm);
  planet.frustumCulled = false;
  const spinner = new THREE.Group();
  spinner.rotation.set(0.12, 0.25, 0.08); // a slight tilt; it turns slowly about its own axis
  spinner.add(planet);
  scene.add(spinner);

  // ---- glows: the sun behind the upper-left limb (as on the storyboard), the interior, the blast
  const gt = own(glowTex()), ft = own(fireTex()), rt = own(raysTex());
  const sprite = (tex, color, scale, opacity, z = 0) => {
    const m = own(new THREE.SpriteMaterial({ map: tex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity }));
    const s = new THREE.Sprite(m);
    s.scale.setScalar(scale);
    s.position.z = z;
    scene.add(s);
    return s;
  };
  const sun = sprite(gt, 0xffe1b0, 2.4, 0.85); sun.position.set(-1.05, 0.95, -1.2);
  const sunWide = sprite(gt, 0xff9a50, 6, 0.25); sunWide.position.copy(sun.position);
  const core = sprite(gt, 0xffa040, 2.6, 0);
  const impactGlow = sprite(gt, 0xffb050, 0.25, 0);
  const flash = sprite(gt, 0xffffff, 1, 0); flash.material.depthTest = false; flash.renderOrder = 10;
  const fires = [0, 1, 2].map((i) => { const s = sprite(ft, [0xffb060, 0xff7020, 0xff4a10][i], 1, 0); s.material.rotation = i * 2.1; s.renderOrder = 6; return s; });
  const rays = sprite(rt, 0xffd9a0, 1, 0); rays.renderOrder = 7;

  // ---- energy jets along the cracks (positions found once: points on the plates' fault lines)
  const NJ = 900, jb = new Float32Array(NJ * 3), js = new Float32Array(NJ), jr = new Float32Array(NJ);
  const R3 = rng(31), q = new THREE.Vector3(), tw = new THREE.Vector3();
  for (let n = 0, guard = 0; n < NJ && guard < 200000; guard++) {
    const z = R3() * 2 - 1, a = R3() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    q.set(r * Math.cos(a), z, r * Math.sin(a));
    const wq = warpJS(q, tw);
    let f1 = 9, f2 = 9;
    for (const s of seedsA) { const d = 1 - wq.dot(s); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
    if (f2 - f1 > 0.006) continue;
    jb.set([q.x, q.y, q.z], n * 3); js[n] = R3(); jr[n] = Math.acos(Math.max(-1, Math.min(1, q.dot(IMPACT))));
    n++;
  }
  const jg = own(new THREE.BufferGeometry());
  jg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NJ * 3), 3)); // (placed in the shader)
  jg.setAttribute('aBase', new THREE.BufferAttribute(jb, 3)); jg.setAttribute('aSeed', new THREE.BufferAttribute(js, 1)); jg.setAttribute('aReveal', new THREE.BufferAttribute(jr, 1));
  const jm = own(new THREE.ShaderMaterial({ vertexShader: JET_VERT, fragmentShader: JET_FRAG, uniforms: { uTime: { value: 0 }, uFront: { value: 0 }, uEnergy: { value: 0 }, uScale: { value: 600 }, uBoom: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const jets = new THREE.Points(jg, jm);
  jets.frustumCulled = false;
  planet.add(jets);

  // ---- debris
  const ND = 700, dd = new Float32Array(ND * 3), dsp = new Float32Array(ND), dsz = new Float32Array(ND), R4 = rng(57);
  for (let i = 0; i < ND; i++) {
    const z = R4() * 2 - 1, a = R4() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    dd.set([r * Math.cos(a), z, r * Math.sin(a)], i * 3); dsp[i] = 1.5 + R4() * 5.5; dsz[i] = 0.5 + R4() * 1.8;
  }
  const dg = own(new THREE.BufferGeometry());
  dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ND * 3), 3));
  dg.setAttribute('aDir', new THREE.BufferAttribute(dd, 3)); dg.setAttribute('aSpeed', new THREE.BufferAttribute(dsp, 1)); dg.setAttribute('aSize', new THREE.BufferAttribute(dsz, 1));
  const dm = own(new THREE.ShaderMaterial({ vertexShader: DEB_VERT, fragmentShader: DEB_FRAG, uniforms: { uBoom: { value: -1 }, uScale: { value: 600 }, uFade: { value: 1 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const debris = new THREE.Points(dg, dm);
  debris.frustumCulled = false;
  scene.add(debris);

  // ---- the shockwave: a ring in the planet's plane of the blast and an expanding shell
  const ringMat = own(new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, uniforms: { uColor: { value: new THREE.Color(1, 0.75, 0.4) }, uAlpha: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const ring = new THREE.Mesh(own(new THREE.RingGeometry(0.86, 1, 128, 1)), ringMat);
  ring.rotation.set(-1.18, 0.12, 0.2);
  ring.visible = false;
  scene.add(ring);
  const shellMat = own(new THREE.ShaderMaterial({ vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, uniforms: { uColor: { value: new THREE.Color(1, 0.6, 0.25) }, uAlpha: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const shell = new THREE.Mesh(own(new THREE.SphereGeometry(1, 48, 32)), shellMat);
  shell.visible = false;
  scene.add(shell);
  // ---- SUPER GALAXY MACHINEGUN IMPACT: a ring riding the surface wave's front and a shell of light swelling off it
  const waveRingMat = own(new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, uniforms: { uColor: { value: new THREE.Color(0.35, 1, 0.45) }, uAlpha: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const waveRing = new THREE.Mesh(own(new THREE.RingGeometry(0.86, 1, 128, 1)), waveRingMat);
  waveRing.visible = false;
  scene.add(waveRing);
  const waveShellMat = own(new THREE.ShaderMaterial({ vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, uniforms: { uColor: { value: new THREE.Color(0.3, 1, 0.42) }, uAlpha: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const waveShell = new THREE.Mesh(own(new THREE.SphereGeometry(1, 48, 32)), waveShellMat);
  waveShell.visible = false;
  scene.add(waveShell);
  const surgeRays = sprite(rt, 0x7dff9a, 0.4, 0); surgeRays.renderOrder = 8;

  // ---- the clock and the cues
  const S = { t: 0, boomAt: -1, heat: 0, fade: 1, after: 0, surge: 0, surgeOn: false, wave: 0, waveOn: false, calm: 0 };
  const U = pm.uniforms;
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (k) => k * k * (3 - 2 * k);
  const cues = {
    /** A small but intensely bright glow where the blow landed. */
    glow: () => ({ update(k) { U.uGlow.value = ease(k); } }),
    /** Fractures spreading outward from it, branching. */
    crack: () => ({ update(k) { U.uCrack.value = 0.05 + k * 0.95; U.uBranch.value = ease(Math.min(1, k * 1.4)); U.uWiden.value = 0.35 * k; } }),
    /** Energy escaping through the cracks. */
    energy: () => ({ update(k) { jm.uniforms.uEnergy.value = ease(Math.min(1, k * 1.6)); } }),
    /** The planet destabilizing: plates rising, trembling, the interior shining through. */
    destabilize: () => ({ update(k) { U.uDrift.value = ease(k); U.uShake.value = k; U.uWiden.value = lerp(0.35, 0.8, k); S.heat = lerp(0, 0.75, ease(k)); } }),
    /** The held breath: the light from inside peaks. */
    hold: () => ({ update(k) { S.heat = lerp(0.75, 1, k); U.uDrift.value = 1 + 0.6 * k; U.uWiden.value = lerp(0.8, 1, k); } }),
    /** It breaks apart: fragments thrown out, the flash, the fireball, the rays, the shockwave, the debris. */
    explode: () => { S.boomAt = S.t; ring.visible = true; shell.visible = true; return { update(k) { U.uCool.value = ease(Math.min(1, k * 1.3)); } }; },
    /** The light fades; the remains drift. */
    aftermath: () => ({ update(k) { S.after = k; } }),
    // ---- SUPER GALAXY MACHINEGUN IMPACT (the planet is not destroyed)
    /** A green flash erupting from the surface where the blow's energy comes out. */
    greenSurge: () => { S.surgeOn = true; impactGlow.material.color.set(0x8dffa8); U.uGlowCol.value.setRGB(0.35, 1.0, 0.5); return { update(k) { S.surge = k; U.uGlow.value = Math.min(1, k * 2.5) * (1 - 0.35 * k); } }; },
    /** A luminous green shockwave racing out over the surface and swelling into space. */
    greenWave: () => { S.waveOn = true; waveRing.visible = true; waveShell.visible = true; return { update(k) { S.wave = k; } }; },
    /** The light settles: the planet, intact, turning on. */
    calm: () => ({ update(k) { S.calm = k; } }),
  };

  const tmpV = new THREE.Vector3(), size = new THREE.Vector2();
  function update(dt) {
    S.t += dt;
    const t = S.t;
    kit.renderer.getSize(size);
    if (size.y > 0 && Math.abs(camera.aspect - size.x / size.y) > 1e-3) { camera.aspect = size.x / size.y; camera.updateProjectionMatrix(); }
    const scale = (size.y || 720) * kit.renderer.getPixelRatio();
    jm.uniforms.uScale.value = scale; dm.uniforms.uScale.value = scale;
    spinner.rotation.y = 0.25 + t * 0.03;
    U.uClock.value = t;
    U.uHeat.value = S.heat;
    jm.uniforms.uTime.value = t;
    jm.uniforms.uFront.value = U.uCrack.value;
    starMat.uniforms.uTime.value = t;
    // the impact glow sprite sits on the impact point (it turns with the planet)
    tmpV.copy(IMPACT).multiplyScalar(1.01).applyMatrix4(planet.matrixWorld);
    impactGlow.position.copy(tmpV);
    impactGlow.material.opacity = Math.min(1, U.uGlow.value * 1.4) * (S.boomAt < 0 ? 1 : 0);
    impactGlow.scale.setScalar(0.18 + 0.45 * U.uGlow.value + 0.2 * S.heat);
    // the interior glow (around the limb, through the gaps)
    core.material.opacity = Math.min(1, S.heat * 1.1) * (S.boomAt < 0 ? 1 : 0);
    core.scale.setScalar(2.3 + S.heat * 0.9 + Math.sin(t * 23) * 0.04 * S.heat);
    sun.material.opacity = 0.85 * (1 - S.heat * 0.6) * S.fade;
    sunWide.material.opacity = 0.25 * (1 - S.heat * 0.6) * S.fade;
    if (S.boomAt >= 0) {
      const b = t - S.boomAt;
      U.uBoom.value = b; jm.uniforms.uBoom.value = b; dm.uniforms.uBoom.value = b;
      // the flash: blinding, then gone; the fireballs swell and burn out; the rays spin out and fade
      const f = Math.max(0, 1 - b / 0.55);
      flash.material.opacity = f * f; flash.scale.setScalar(2 + b * 26);
      fires.forEach((s, i) => { const g = Math.min(1, b / 0.25); s.scale.setScalar((1.6 + i * 0.5) * (1 + b * (1.3 + i * 0.3))); s.material.opacity = g * Math.max(0, 1 - b / (2.2 + i * 0.5)) * 0.9; s.material.rotation += dt * (0.2 + i * 0.15) * (i % 2 ? -1 : 1); });
      rays.scale.setScalar(3 + b * 9); rays.material.opacity = Math.max(0, 1 - b / 1.5) * 0.9; rays.material.rotation = b * 0.15;
      // the shockwave: a ring racing out through the blast's plane, a shell swelling into space
      const rr = 1.1 + b * 4.5;
      ring.scale.setScalar(rr); ringMat.uniforms.uAlpha.value = Math.max(0, 1 - b / 2.6) * (0.6 + 0.4 * Math.min(1, b * 4));
      shell.scale.setScalar(1 + b * 2.8); shellMat.uniforms.uAlpha.value = Math.max(0, 1 - b / 1.6) * 0.8;
      // afterwards everything that glowed fades; the remains go dark
      const fade = 1 - S.after * 0.55;
      U.uFade.value = fade * S.fade; dm.uniforms.uFade.value = (1 - S.after * 0.75) * S.fade;
    }
    U.uFade.value = Math.min(U.uFade.value, S.fade);
    if (S.surgeOn || S.waveOn) updateGreen();
  }

  const _imp = new THREE.Vector3(), _q = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1);
  /** SUPER GALAXY MACHINEGUN IMPACT's light on and around the intact planet. */
  function updateGreen() {
    const calm = 1 - S.calm;
    _imp.copy(IMPACT).applyQuaternion(planet.getWorldQuaternion(_q)).normalize();
    // the surge: a flash out of the surface and rays bursting from it
    const sk = S.surge;
    if (S.surgeOn) {
      flash.position.copy(_imp).multiplyScalar(1.02);
      flash.material.color.set(0xd8ffe0);
      flash.material.opacity = Math.max(0, 1 - sk * 1.6) * calm;
      flash.scale.setScalar(0.3 + sk * 2.4);
      surgeRays.position.copy(flash.position);
      surgeRays.material.opacity = Math.sin(Math.min(1, sk) * Math.PI) * 0.9 * calm;
      surgeRays.scale.setScalar(0.4 + sk * 2.2);
      surgeRays.material.rotation = sk * 0.4;
      impactGlow.material.opacity = Math.min(1, sk * 3) * (0.55 + 0.45 * (1 - S.wave)) * calm;
      impactGlow.scale.setScalar(0.3 + sk * 0.6);
    }
    // the wave: its front races over the surface (the shader), a ring rides it, a shell of light swells off the planet
    if (S.waveOn) {
      const wk = 1 - (1 - S.wave) * (1 - S.wave);
      const fadeW = (1 - Math.max(0, (S.wave - 0.7) / 0.3)) * calm;
      U.uWave.value = wk;
      U.uWaveA.value = Math.min(1, S.wave * 6) * fadeW;
      const ang = Math.min(Math.PI * 0.98, wk * 3.3);
      waveRing.position.copy(_imp).multiplyScalar(Math.cos(ang) * 1.012);
      waveRing.quaternion.setFromUnitVectors(_z, _imp);
      waveRing.scale.setScalar(Math.max(0.02, Math.sin(ang) * 1.012));
      waveRingMat.uniforms.uAlpha.value = Math.min(1, S.wave * 5) * fadeW * 0.9;
      waveShell.scale.setScalar(1.0 + wk * 0.32);
      waveShellMat.uniforms.uAlpha.value = Math.min(1, S.wave * 4) * fadeW * 0.75;
    }
  }

  /** Back to the intact, quiet planet (the scene is reused: SUPER GALAXY MACHINEGUN IMPACT can strike again). */
  function reset() {
    Object.assign(S, { t: 0, boomAt: -1, heat: 0, fade: 1, after: 0, surge: 0, surgeOn: false, wave: 0, waveOn: false, calm: 0 });
    U.uGlow.value = 0; U.uCrack.value = 0; U.uBranch.value = 0; U.uWiden.value = 0; U.uHeat.value = 0; U.uCool.value = 0; U.uFade.value = 1;
    U.uDrift.value = 0; U.uShake.value = 0; U.uBoom.value = -1; U.uWave.value = 0; U.uWaveA.value = 0;
    U.uGlowCol.value.setRGB(1.0, 0.65, 0.25);
    impactGlow.material.color.set(0xffb050); impactGlow.material.opacity = 0;
    flash.material.color.set(0xffffff); flash.material.opacity = 0;
    surgeRays.material.opacity = 0;
    jm.uniforms.uEnergy.value = 0; jm.uniforms.uBoom.value = 0; dm.uniforms.uBoom.value = -1; dm.uniforms.uFade.value = 1;
    for (const f of fires) f.material.opacity = 0;
    rays.material.opacity = 0;
    ring.visible = false; shell.visible = false; waveRing.visible = false; waveShell.visible = false;
    ringMat.uniforms.uAlpha.value = 0; shellMat.uniforms.uAlpha.value = 0; waveRingMat.uniforms.uAlpha.value = 0; waveShellMat.uniforms.uAlpha.value = 0;
    starMat.uniforms.uFade.value = 1;
    camera.position.set(0, 0.32, 4.6); camera.lookAt(0, 0, 0);
  }

  // the result screen keeps this scene: the remains drift away and fade over `afterFade` s
  function fadeOut(dt, dur = 9) { S.fade = Math.max(0, S.fade - dt / dur); starMat.uniforms.uFade.value = 0.55 + 0.45 * S.fade; }

  function dispose() {
    for (const o of owned) if (o.dispose) o.dispose();
    if (map.image && map.image.close) map.image.close();
    scene.clear();
  }

  return {
    scene, camera, update, dispose, fadeOut, reset,
    /** A phase of the destruction (the ultimate's `cue` events). */
    cue(name) { const c = cues[name]; return c ? c() : null; },
    get ready() { return ready; },
    decode,
    state: S,
    /** Shader warm-up (KHR_parallel_shader_compile when available: no hitch at the cut). */
    compile(renderer) {
      const hidden = [ring, shell, waveRing, waveShell].filter((m) => !m.visible);
      for (const m of hidden) m.visible = true;
      const done = () => { for (const m of hidden) m.visible = false; };
      if (renderer.compileAsync) return renderer.compileAsync(scene, camera).then(done, done);
      renderer.compile(scene, camera); done(); return Promise.resolve();
    },
  };
}
