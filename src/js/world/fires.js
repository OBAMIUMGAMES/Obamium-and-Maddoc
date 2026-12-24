/**
 * The fires of the villages' braziers, lamps and baskets: every flame of the island in one draw call. A flame is a card
 * that turns about the upright to face the eye; its body is drawn by the shader (tongues that rise, lean and part), with
 * a soft glow round it. No light is cast: the warmth on the stone round a fire is baked into its piece's corner tones
 * (tools/landmarks/ta_city.py `warmth`).
 *
 * Where they burn comes with the landmarks: a piece's `fires` in assets/world/landmarks/landmarks.json, in its own frame
 * [[x, y, z, r, h]...] - the coals' middle, the bowl's radius, the flame's height (m).
 */
import * as THREE from 'three';

const VERT = /* glsl */`
attribute vec3 aAt;
attribute vec3 aFire;                     // the bowl's radius, the flame's height, its own time
uniform float uFar;
varying vec2 vP;
varying float vSeed, vFade;
void main() {
  vec3 at = (modelMatrix * vec4(aAt, 1.0)).xyz;
  vec3 to = cameraPosition - at;
  float d = length(to);
  vec3 side = normalize(vec3(to.z, 0.0, -to.x) + vec3(1e-5, 0.0, 0.0));
  // (its card: 3.4 bowls wide, from under the coals to over the tip; a little toward the eye, before its own bowl's far rim)
  vec2 q = vec2(position.x * 3.4 * aFire.x, (position.y * 1.75 - 0.3) * aFire.y);
  at += side * q.x + vec3(0.0, q.y, 0.0);
  vP = vec2(q.x / aFire.x, q.y / aFire.y);
  vSeed = aFire.z;
  vFade = 1.0 - smoothstep(uFar * 0.7, uFar, d);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}`;
const FRAG = /* glsl */`
uniform float uTime;
varying vec2 vP;
varying float vSeed, vFade;
float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float t = uTime + vSeed * 17.0, y = max(vP.y, 0.0);
  float n = noise(vec2(vP.x * 1.7 + vSeed * 9.0, vP.y * 2.2 - t * 2.3)) * 0.65 + noise(vec2(vP.x * 3.9 - vSeed * 5.0, vP.y * 4.6 - t * 3.7)) * 0.35;
  float lean = sin(t * 1.7 + y * 3.0) * 0.12 + sin(t * 3.1 - y * 4.0) * 0.06;
  float x = vP.x + (lean + (n - 0.5) * 0.9) * y;
  float w = 0.95 * pow(max(0.0, 1.0 - y / 1.12), 0.72) * (0.72 + 0.5 * y * (1.0 - y)) + 0.02;
  float body = 1.0 - abs(x) / w - y * (0.75 - n) * 1.1;
  body = body * smoothstep(-0.12, 0.05, vP.y) - smoothstep(0.88, 1.12, y) * 0.5;      // (no threads over its tip)
  float a = smoothstep(0.02, 0.16, body);
  // its colours in soft steps, as the island is painted: a red edge, orange, a pale heart low in it
  vec3 c = mix(vec3(0.86, 0.13, 0.015), vec3(1.0, 0.36, 0.03), smoothstep(0.08, 0.30, body));
  c = mix(c, vec3(1.0, 0.70, 0.16), smoothstep(0.34, 0.52, body));
  c = mix(c, vec3(1.0, 0.92, 0.55), smoothstep(0.62, 0.82, body) * (1.0 - 0.6 * y));
  // the glow round it
  vec2 g = vec2(vP.x / 1.7, (vP.y - 0.42) / (vP.y > 0.42 ? 1.03 : 0.72));
  float halo = pow(max(0.0, 1.0 - dot(g, g)), 2.0) * (0.24 + 0.05 * sin(t * 7.0 + vSeed * 40.0));
  float k = max(a, halo);
  gl_FragColor = vec4(mix(vec3(1.0, 0.38, 0.07), c, a), k * vFade);
  if (gl_FragColor.a < 0.004) discard;
  #include <colorspace_fragment>
}`;

/**
 * Every place a fire burns, from the landmarks' listing and where their copies stand.
 * @param {{id:string, fires?:number[][]}[]} marks the listing's landmarks
 * @param {(L:object)=>{matrix:THREE.Matrix4, s?:number}[]} placesOf where a landmark stands
 * @returns {{x:number, y:number, z:number, r:number, h:number}[]}
 */
export function firePlaces(marks, placesOf) {
  const out = [], v = new THREE.Vector3();
  for (const L of marks) {
    if (!L.fires || !L.fires.length) continue;
    for (const c of placesOf(L)) for (const [x, y, z, r, h] of L.fires) {
      v.set(x, y, z).applyMatrix4(c.matrix);
      out.push({ x: v.x, y: v.y, z: v.z, r: r * (c.s || 1), h: h * (c.s || 1) });
    }
  }
  return out;
}

/**
 * The fires, drawn.
 * @param {{x:number, y:number, z:number, r:number, h:number}[]} places
 * @param {{far:number, size:number}} cfg CONFIG.matanui.landmarks.fires: how far one is seen (m); times its size
 */
export function createFires(places, cfg) {
  const n = places.length, at = new Float32Array(n * 3), fire = new Float32Array(n * 3);
  const mid = new THREE.Vector3(), box = new THREE.Box3();
  places.forEach((p, i) => {
    at.set([p.x, p.y, p.z], i * 3);
    // (each its own moment, from where it stands: the same every time the island is made)
    const s = Math.sin(p.x * 12.9898 + p.z * 78.233) * 43758.5453;
    fire.set([p.r * cfg.size, p.h * 1.3 * cfg.size, s - Math.floor(s)], i * 3);
    box.expandByPoint(mid.set(p.x, p.y, p.z));
  });
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 3));
  geo.setAttribute('aFire', new THREE.InstancedBufferAttribute(fire, 3));
  geo.instanceCount = n;
  geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  geo.boundingSphere.radius += 4;
  const uniforms = { uTime: { value: 0 }, uFar: { value: cfg.far } };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'fires';
  mesh.renderOrder = 6;
  const s = geo.boundingSphere;
  return {
    mesh,
    count: n,
    /** @param {{x:number, z:number}} viewer @param {number} time s @param {boolean} hidden nothing of the open air is drawn */
    update(viewer, time, hidden) {
      uniforms.uTime.value = time % 600;
      mesh.visible = !hidden && Math.hypot(viewer.x - s.center.x, viewer.z - s.center.z) - s.radius < cfg.far;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
