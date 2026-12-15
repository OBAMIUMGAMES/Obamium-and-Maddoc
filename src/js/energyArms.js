/**
 * SUPER GALAXY MACHINEGUN IMPACT's ENERGY ARMS (design/super-galaxy-mgi.md): four extra arms of green energy
 * that burst out of TOAKU's upper back for the length of his cinematic ultimate - a temporary effect on his
 * existing skeleton. His model, its proportions, armour, mask, textures and materials are left exactly as they
 * are: nothing here touches his mesh.
 *
 * Each arm is TOAKU's own arm made of energy: the triangles of his real shoulder armour, upper arm, forearm and closed
 * fist, baked out of his model (tools/energyarms/bake.mjs -> assets/models/energy-arms.glb; the left arm for the arms
 * on his left, the right for those on his right), skinned with his own weights to four groups - the shoulder, the
 * upper arm, the forearm, the hand - and drawn as semi-transparent neon-green energy: his armour's facets lit where
 * they face you, a glowing outline, glowing seams along his armour's creases, pulses running down the arm toward the
 * fist (brightest), a slight flicker, wisps drifting off it.
 *
 * Each arm is articulated - shoulder, upper arm, elbow, forearm, fist. Its shoulder is fixed to his upper back (an
 * anchor on the Spine2 bone at a point measured on the bind pose, so it follows his torso through every move), its
 * elbow is solved by two-bone IK and always bent outward and back (away from his body: the arms never pass through
 * him), its fist is driven by the choreography below: a pose (menace, dash, ready, compress, recoil) or a punch -
 * out to a point on the target's front at the exact moment the ultimate's schedule lands that blow
 * (scheduleHits: the damage, these fists and the impact effects all read the same list). The arm mesh follows that
 * solved chain: its shoulder rides the anchor, its upper arm spans shoulder -> elbow, its forearm elbow -> wrist, and
 * its fist sits on the fist's point, his elbow's point turned the way the elbow bends.
 *
 * Mobile cost: the four arms in one buffer (~2,100 triangles skinned on the GPU, 16 matrices) drawn twice - a depth
 * pass, then the energy on the nearest surface only (no overdraw of hidden plates) - and one Points call for the
 * fists' glow. Built once per fighter; nothing allocated per frame.
 */
import * as THREE from 'three';
import { attachAtBindPose } from './characterModel.js';
import { seededRandom } from './ultimate/ultimateSystem.js';

const ARM_VERT = `attribute vec3 aRim; attribute vec3 aEdge; attribute vec4 aGroups; attribute vec2 aFx; attribute float aArm;
uniform mat4 uBones[16]; uniform vec4 uFade; uniform float uTime;
varying vec3 vN; varying vec3 vR; varying vec3 vE; varying vec3 vV; varying float vFade; varying float vAlong; varying float vFlick;
void main() {
  // his own skinning, four groups per arm: shoulder, upper arm, forearm, hand
  int b = int(aArm + 0.5) * 4;
  mat4 m = uBones[b] * aGroups.x + uBones[b + 1] * aGroups.y + uBones[b + 2] * aGroups.z + uBones[b + 3] * aGroups.w;
  vec4 wp = modelMatrix * (m * vec4(position, 1.0));
  mat3 nm = mat3(modelMatrix) * mat3(m);
  vN = normalize(nm * normal);
  vR = normalize(nm * aRim);
  vE = aEdge;
  vV = cameraPosition - wp.xyz;
  float f = aArm < 0.5 ? uFade.x : aArm < 1.5 ? uFade.y : aArm < 2.5 ? uFade.z : uFade.w;
  vFade = f * aFx.y;
  vAlong = aFx.x;
  vFlick = 0.92 + 0.08 * sin(uTime * 47.0 + aArm * 2.3) * sin(uTime * 29.0 + aArm * 1.1);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
// (fading out in front of the lens: a close-up never looks through a wall of glowing arm; `uNear` = the fade's start
// and end distance, then where the veil starts and is full - up close the arms only glow, they tint nothing)
const NEAR = 'smoothstep(uNear.x, uNear.y, length(vV))';
/**
 * The energy: only the arm's outer surface (the depth pass below keeps the nearest one), so it reads as his arm, not
 * a tangle of overlapping plates - its facets (his own hard normals) lit where they face you, a hot outline (smooth
 * normals), glowing seams along his armour's creases (the mechanical detail), pulses running down the arm toward the
 * fist, the fist brightest; premultiplied, so it both glows and tints what lies behind it green (`uLook`: body,
 * facets, outline, veil; `uFist`: the fist's extra; `uSeam`: the seams').
 */
const ARM_FRAG = `uniform vec3 uColor, uRim; uniform vec4 uLook, uNear; uniform float uTime, uOpacity, uFlow, uFist, uSeam;
varying vec3 vN; varying vec3 vR; varying vec3 vE; varying vec3 vV; varying float vFade; varying float vAlong; varying float vFlick;
void main() {
  vec3 v = normalize(vV);
  // his armour's creases as glowing seams, a pixel or so wide whatever the distance (thinning out far away)
  vec3 d = vE / max(fwidth(vE), vec3(1e-5));
  float seam = (1.0 - smoothstep(0.5, 1.5, min(min(d.x, d.y), d.z))) * smoothstep(30.0, 10.0, length(vV));
  float facet = pow(abs(dot(normalize(vN), v)), 1.5);
  float rim = pow(1.0 - abs(dot(normalize(vR), v)), 2.2);
  float flow = 1.0 - uFlow + uFlow * (0.5 + 0.5 * sin(vAlong * 24.0 - uTime * 14.0));
  float k = vFade * ${NEAR};
  // the fist burns brightest: where the blows come from
  float fist = 1.0 + uFist * smoothstep(0.78, 0.92, vAlong);
  vec3 emit = uColor * (uLook.x + uLook.y * facet) * (0.8 + 0.4 * flow) + uRim * (rim * uLook.z + seam * uSeam) + vec3(0.75, 1.0, 0.75) * pow(facet, 8.0) * 0.1;
  float veil = (uLook.w + 0.25 * rim + 0.2 * seam) * smoothstep(uNear.z, uNear.w, length(vV));
  gl_FragColor = vec4(emit * uOpacity * vFlick * fist * k, veil * k);
}`;
/** The depth pass: the arms' nearest surface only (none where they have faded out: nothing invisible hides anything). */
const DEPTH_FRAG = `uniform vec4 uNear; varying vec3 vV; varying float vFade;
void main() { if (vFade * ${NEAR} < 0.04) discard; gl_FragColor = vec4(0.0); }`;
const GLOW_VERT = `attribute float aSize; attribute float aAlpha; uniform float uScale; varying float vA;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aAlpha * smoothstep(0.9, 2.4, -mv.z); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`;
const GLOW_FRAG = `uniform vec3 uColor; varying float vA;
void main() { vec2 d = gl_PointCoord - 0.5; float r = length(d); float a = smoothstep(0.5, 0.0, r) * vA;
  gl_FragColor = vec4(uColor * a * 1.1 + vec3(0.85, 1.0, 0.85) * a * 0.6 * smoothstep(0.2, 0.0, r), 1.0); }`;

const Y = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
const _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _I = new THREE.Quaternion();
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Arm i: 0 upper-left, 1 upper-right, 2 lower-left, 3 lower-right (his left is +x on the model). */
export const ARM_SIDE = [1, -1, 1, -1];
export const ARM_UPPER = [true, true, false, false];

/**
 * Two-bone IK: the elbow of a limb from `S` (shoulder) to `T` (fist) with segment lengths `a`, `b`, bent toward
 * `pole`. A fist out of reach is brought back to it (stretching first, up to `stretch` x the lengths).
 * Writes the elbow to `outE` and the reachable fist to `outT`; returns the stretch used.
 */
export function solveLimb(S, T, a, b, pole, outE, outT, stretch = 1) {
  _a.subVectors(T, S);
  let d = _a.length();
  if (d < 1e-5) { _a.set(0, -1, 0); d = 1e-5; } else _a.divideScalar(d);
  let k = 1;
  const reach = (a + b) * 0.999;
  if (d > reach) { k = Math.min(stretch, d / reach); a *= k; b *= k; }
  const dd = Math.min(d, (a + b) * 0.999);
  outT.copy(S).addScaledVector(_a, dd);
  const x = (a * a - b * b + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  _b.copy(pole).addScaledVector(_a, -pole.dot(_a));
  if (_b.lengthSq() < 1e-8) _b.copy(Y).addScaledVector(_a, -_a.y);
  if (_b.lengthSq() < 1e-8) _b.set(1, 0, 0);
  _b.normalize();
  outE.copy(S).addScaledVector(_a, x).addScaledVector(_b, h);
  return k;
}

/**
 * Where a blow of the ultimate's schedule lands on the target (world): on its front, toward the attacker, spread
 * over its torso by the arm that throws it (the upper arms higher, the lower ones lower and wider, his own fists in
 * the middle) - deterministic per blow, so the fist, the damage and the flash agree.
 * @param {object} a the attacker; @param {object} t the target; @param {{i:number, arm:(number|string)}} h the blow
 * @param {object} S the spread (CONFIG.toaku.galaxy.arms.spread)
 */
export function blowPoint(a, t, h, S, out = new THREE.Vector3()) {
  const r = seededRandom(1013 + h.i * 7919);
  const th = t.height || 2, tr = t.radius || 0.8;
  let dx = a.pos.x - t.pos.x, dz = a.pos.z - t.pos.z;
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  // his left as seen from the target: the side the arm's fist comes from
  const lx = -dz, lz = dx;
  const P = h.arm === 'P' ? S.own : ARM_UPPER[h.arm] ? S.upper : S.lower;
  const side = (h.arm === 'P' ? (r() * 2 - 1) : ARM_SIDE[h.arm] * (P.side[0] + r() * (P.side[1] - P.side[0]))) * th;
  const up = (P.up[0] + r() * (P.up[1] - P.up[0])) * th;
  out.set(t.pos.x + dx * tr * (S.front ?? 0.65) + lx * side, t.pos.y + th * 0.55 + up, t.pos.z + dz * tr * (S.front ?? 0.65) + lz * side);
  return out;
}

// ---------------------------------------------------------------- his arms as energy: the baked mesh
/**
 * A limb segment's frame as a matrix: origin `o`, +Y along `axis` (a unit vector), +Z toward `out` (made
 * perpendicular to the axis: the side the elbow's point faces), +X = Y x Z; the axes scaled by `across` (X, Z) and
 * `along` (Y). The baked arms' reference frames and the energy arms' frames are both built here, so they agree.
 */
export function segmentFrame(o, axis, out, across, along, m) {
  _y.copy(axis);
  _z.copy(out).addScaledVector(_y, -out.dot(_y));
  if (_z.lengthSq() < 1e-10) _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
  if (_z.lengthSq() < 1e-10) _z.set(1, 0, 0).addScaledVector(_y, -_y.x);
  _z.normalize();
  _x.crossVectors(_y, _z);
  m.makeBasis(_x.multiplyScalar(across), _y.multiplyScalar(along), _z.multiplyScalar(across));
  return m.setPosition(o);
}

/** Read one GLB's JSON and binary chunk (the format tools/energyarms/bake.mjs writes: plain accessors, no extensions). */
function readGlb(bytes) {
  const u8 = ArrayBuffer.isView(bytes) ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('energy arms: not a GLB');
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(u8.subarray(20, 20 + jsonLen)));
  const bin = 28 + jsonLen; // the binary chunk's data, after its 8-byte header
  const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const accessor = (i) => {
    const A = json.accessors[i], V = json.bufferViews[A.bufferView], n = SIZE[A.type], ct = A.componentType;
    const cs = ct === 5126 || ct === 5125 ? 4 : ct === 5123 ? 2 : 1, stride = V.byteStride || n * cs;
    const base = bin + (V.byteOffset || 0) + (A.byteOffset || 0);
    const get = ct === 5126 ? (o) => dv.getFloat32(o, true) : ct === 5125 ? (o) => dv.getUint32(o, true) : ct === 5123 ? (o) => dv.getUint16(o, true) : (o) => dv.getUint8(o);
    const scale = A.normalized ? 1 / (cs === 2 ? 65535 : 255) : 1;
    const out = ct === 5126 || A.normalized ? new Float32Array(A.count * n) : ct === 5125 ? new Uint32Array(A.count * n) : ct === 5123 ? new Uint16Array(A.count * n) : new Uint8Array(A.count * n);
    for (let k = 0; k < A.count; k++) for (let j = 0; j < n; j++) out[k * n + j] = get(base + k * stride + j * cs) * scale;
    return out;
  };
  return { json, accessor };
}

/**
 * The baked arms (assets/models/energy-arms.glb) ready to skin: per side (L, R) the geometry's arrays, its reference
 * joints, segment lengths and the inverse reference frame of each group (shoulder, upper arm, forearm, hand).
 * @param {Uint8Array|ArrayBuffer} bytes
 */
export function parseArmMesh(bytes) {
  const { json, accessor } = readGlb(bytes);
  const sides = {};
  for (const mesh of json.meshes) {
    const p = mesh.primitives[0], A = p.attributes, R = mesh.extras;
    const v3 = (a) => new THREE.Vector3().fromArray(a);
    const S = v3(R.S), E = v3(R.E), W = v3(R.W), out = v3(R.out);
    const up = _u.subVectors(E, S).normalize().clone(), fore = new THREE.Vector3().subVectors(W, E).normalize();
    const inv = [
      new THREE.Matrix4().makeTranslation(-S.x, -S.y, -S.z),
      segmentFrame(S, up, out, 1, 1, new THREE.Matrix4()).invert(),
      segmentFrame(E, fore, out, 1, 1, new THREE.Matrix4()).invert(),
      segmentFrame(W, fore, out, 1, 1, new THREE.Matrix4()).invert(),
    ];
    sides[R.side === 'Right' ? 'R' : 'L'] = {
      position: accessor(A.POSITION), normal: accessor(A.NORMAL), rim: accessor(A._RIM), edge: accessor(A._EDGE), groups: accessor(A._GROUPS), fx: accessor(A._FX), index: accessor(p.indices),
      ref: R, S, E, W, out, up, upper: S.distanceTo(E), fore: E.distanceTo(W), knuckles: R.knuckles, sourceHeight: R.sourceHeight || 1.7, inv,
    };
  }
  if (!sides.L || !sides.R) throw new Error('energy arms: the mesh needs a left and a right arm');
  return sides;
}

let ARM_MESH = null;
/** The game's energy-arm mesh (main.js registers the embedded GLB once; tests read it from disk). */
export function useArmMesh(bytes) { ARM_MESH = bytes ? parseArmMesh(bytes) : null; return ARM_MESH; }
/** The registered mesh (null until useArmMesh). */
export function armMesh() { return ARM_MESH; }

/**
 * The four skin matrices of one energy arm (world): its baked side's groups placed on the solved chain.
 * The upper arm spans S -> E, the forearm E -> the wrist, the fist (unstretched) from the wrist so that its knuckles
 * reach `reach` (world) past T; every segment turned so that his elbow's point faces `bend`. The shoulder - the
 * pauldron - rides `q` (his torso's orientation: the anchor's), turned `padFollow` of the way with the upper arm.
 * @param {object} side parseArmMesh(...).L or .R
 * @param {THREE.Vector3} S @param {THREE.Vector3} E @param {THREE.Vector3} T the solved shoulder, elbow, fist (world)
 * @param {THREE.Vector3} bend the elbow's outward side (unit, world)
 * @param {THREE.Quaternion} q the shoulder's orientation (world)
 * @param {number} s the arm's scale (world metres per metre of the source model)
 * @param {number} reach how far past T the knuckles reach (world metres)
 * @param {number} padFollow 0..1: how far the shoulder turns with the upper arm
 * @param {THREE.Matrix4[]} out four matrices: shoulder, upper arm, forearm, hand
 */
export function armSkin(side, S, E, T, bend, q, s, reach, padFollow, out) {
  // the upper arm: shoulder -> elbow
  _a.subVectors(E, S);
  const lu = Math.max(1e-5, _a.length());
  _a.divideScalar(lu);
  out[1].multiplyMatrices(segmentFrame(S, _a, bend, s, lu / side.upper, _m), side.inv[1]);
  // the forearm: elbow -> wrist, the wrist short of T by the fist's length (less its reach past T)
  _c.subVectors(T, E);
  const lf = Math.max(1e-5, _c.length());
  _c.divideScalar(lf);
  const lw = Math.max(0.2 * lf, lf - (side.knuckles * s - reach));
  _w.copy(E).addScaledVector(_c, lw);
  out[2].multiplyMatrices(segmentFrame(E, _c, bend, s, lw / side.fore, _m), side.inv[2]);
  // the fist: rigid, at the wrist
  out[3].multiplyMatrices(segmentFrame(_w, _c, bend, s, s, _m), side.inv[3]);
  // the shoulder: his torso's turn, partly following the upper arm's swing away from its reference direction
  _q2.copy(q);
  if (padFollow > 0) {
    _u.copy(side.up).applyQuaternion(q);
    _q3.setFromUnitVectors(_u, _a);
    _q2.premultiply(_q3.slerp(_I, 1 - padFollow));
  }
  out[0].multiplyMatrices(_m.compose(S, _q2, _s.set(s, s, s)), side.inv[0]);
  return out;
}

/** The four arms of one fighter (made when his first ultimate starts; reused). */
export class EnergyArms {
  /**
   * @param {object} f the fighter (TOAKU: `inst` with Spine2, `pos`, `facing`, `height`)
   * @param {object} cfg CONFIG.toaku.galaxy.arms
   * @param {object} [mesh] the arm mesh (parseArmMesh; default: the registered one)
   */
  constructor(f, cfg, mesh = ARM_MESH) {
    this.f = f;
    this.cfg = cfg;
    const h = f.height || 3.6;
    this.h = h;
    // the shoulders: fixed to his upper back (bind-pose points, source units, on Spine2)
    this.anchors = cfg.anchors.map((p) => attachAtBindPose(f.inst, 'Spine2', p, new THREE.Object3D()));
    this.mesh = mesh;
    this.bones = Array.from({ length: 16 }, () => new THREE.Matrix4());
    this.boneSets = [0, 1, 2, 3].map((i) => this.bones.slice(i * 4, i * 4 + 4)); // each arm's four (shared matrices)
    const L = cfg.look;
    const shared = { uBones: { value: this.bones }, uFade: { value: new THREE.Vector4() }, uTime: { value: 0 }, uNear: { value: new THREE.Vector4(...L.near) } };
    this.mat = new THREE.ShaderMaterial({
      vertexShader: ARM_VERT, fragmentShader: ARM_FRAG,
      uniforms: {
        ...shared, uColor: { value: new THREE.Color(cfg.color) }, uRim: { value: new THREE.Color(cfg.rim) }, uOpacity: { value: cfg.opacity }, uFlow: { value: 0.35 },
        uLook: { value: new THREE.Vector4(L.body, L.facet, L.outline, L.veil) }, uFist: { value: L.fist }, uSeam: { value: L.seam },
      },
      transparent: true, depthWrite: false, side: THREE.FrontSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.depthMat = new THREE.ShaderMaterial({ vertexShader: ARM_VERT, fragmentShader: DEPTH_FRAG, uniforms: shared, transparent: true, colorWrite: false, depthWrite: true, side: THREE.FrontSide });
    this.group = new THREE.Group();
    if (mesh) {
      // after every other effect of the cinematic (its flashes show through the arms, veiled, not hidden by them)
      const geo = this.geometry(mesh);
      this.depthPass = new THREE.Mesh(geo, this.depthMat);
      this.limbs = new THREE.Mesh(geo, this.mat);
      this.depthPass.renderOrder = 13; this.limbs.renderOrder = 13.5;
      for (const m of [this.depthPass, this.limbs]) { m.frustumCulled = false; this.group.add(m); }
    }
    // the fists' glow: one point each
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    gg.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(4), 1));
    gg.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(4), 1));
    this.glowMat = new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, uniforms: { uColor: { value: new THREE.Color(cfg.color) }, uScale: { value: 380 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.glow = new THREE.Points(gg, this.glowMat);
    this.glow.frustumCulled = false;
    this.glow.renderOrder = 12.5; // under the fists' energy: a hot core seen through them
    this.group.add(this.glow);
    this.group.visible = false;
    // per arm: the shoulder, elbow and fist this frame; the fist's smoothed target; its punch; its grow/fade
    this.arm = [0, 1, 2, 3].map(() => ({ S: new THREE.Vector3(), E: new THREE.Vector3(), T: new THREE.Vector3(), cur: new THREE.Vector3(), want: new THREE.Vector3(), from: new THREE.Vector3(), punch: -1, fade: 0, grow: 0, ready: false, heat: 0, bend: new THREE.Vector3() }));
    this.time = 0;
    this.fade = 0;
    this.wispK = 0;
  }

  /** The four arms' geometry in one buffer: his left arm for arms 0 and 2, his right for 1 and 3 (aArm = the arm). */
  geometry(mesh) {
    const parts = [0, 1, 2, 3].map((i) => (ARM_SIDE[i] > 0 ? mesh.L : mesh.R));
    const nv = parts.reduce((s, p) => s + p.position.length / 3, 0), ni = parts.reduce((s, p) => s + p.index.length, 0);
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), rim = new Float32Array(nv * 3), edge = new Float32Array(nv * 3), grp = new Float32Array(nv * 4), fx = new Float32Array(nv * 2), arm = new Float32Array(nv);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, k = 0;
    parts.forEach((p, i) => {
      const n = p.position.length / 3;
      pos.set(p.position, v * 3); nrm.set(p.normal, v * 3); rim.set(p.rim, v * 3); edge.set(p.edge, v * 3); grp.set(p.groups, v * 4); fx.set(p.fx, v * 2); arm.fill(i, v, v + n);
      for (let j = 0; j < p.index.length; j++) idx[k++] = p.index[j] + v;
      v += n;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('aRim', new THREE.BufferAttribute(rim, 3));
    g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 3));
    g.setAttribute('aGroups', new THREE.BufferAttribute(grp, 4));
    g.setAttribute('aFx', new THREE.BufferAttribute(fx, 2));
    g.setAttribute('aArm', new THREE.BufferAttribute(arm, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }

  /** Into the scene the fighter is in (once). */
  attach() {
    const parent = this.f.root && this.f.root.parent;
    if (parent && this.group.parent !== parent) parent.add(this.group);
  }

  /** A pose's fist point for arm i (`v` = [out, up, forward] in his heights from the shoulder; out = away from him). */
  posePoint(i, v, out) {
    const f = this.f, h = this.h, s = ARM_SIDE[i];
    const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
    const lx = fz, lz = -fx; // his left
    const S = this.arm[i].S;
    return out.set(S.x + lx * v[0] * s * h + fx * v[2] * h, S.y + v[1] * h, S.z + lz * v[0] * s * h + fz * v[2] * h);
  }

  /** The elbow's bend for arm i: outward and back from him (and up for the upper pair, down for the lower). */
  pole(i, out) {
    const f = this.f, P = ARM_UPPER[i] ? this.cfg.pole.upper : this.cfg.pole.lower, s = ARM_SIDE[i];
    const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
    return out.set(fz * P[0] * s + fx * P[2], P[1], -fx * P[0] * s + fz * P[2]);
  }

  /** The shoulders this frame (after his pose: world matrices fresh). */
  readShoulders() { for (let i = 0; i < 4; i++) this.anchors[i].getWorldPosition(this.arm[i].S); }

  /**
   * Drive the arms for the cinematic's clock `t` (the fighter's own `galT`) - see the file header.
   * ctx: { M (markers), hits (the schedule [{t, arm, i}]), base (its start on t), target, dt, world }
   */
  perform(t, ctx) {
    const C = this.cfg, M = ctx.M, dt = ctx.dt;
    this.time += dt;
    this.readShoulders();
    if (t < M.emerge) { this.hide(); return; }
    this.attach();
    this.group.visible = true;
    const emergeK = smooth(M.emerge, M.emerge + C.emerge, t);
    const dissolve = t >= M.back ? smooth(M.back, M.back + C.dissolve, t) : 0;
    const P = C.poses;
    for (let i = 0; i < 4; i++) {
      const A = this.arm[i], up = ARM_UPPER[i] ? 'upper' : 'lower';
      A.grow = 0.18 + 0.82 * emergeK;
      A.fade = emergeK * (1 - dissolve);
      // the pose the phase asks for (a little life in it: breathing, trembling as the energy gathers)
      const charging = M.charge !== undefined && t >= M.charge && t < M.dash;
      let v;
      if (t < M.dash) v = (charging && P.charge ? P.charge : P.menace)[up];
      else if (t < M.contact) v = P.dash[up];
      else if (t < M.barrage) v = P.ready[up];
      else if (t < M.compress) v = P.chamber[up];
      else if (t < M.strike) v = P.compress[up];
      else v = P.recoil[up];
      this.posePoint(i, v, A.want);
      const quake = charging || (t >= M.compress && t < M.strike);
      const sway = (quake ? 0.012 : t < M.dash ? 0.025 : 0.008) * this.h;
      const w = this.time * (quake ? 38 : 2.4) + i * 1.7;
      A.want.x += Math.sin(w) * sway; A.want.y += Math.sin(w * 1.3 + 0.7) * sway; A.want.z += Math.cos(w * 0.9) * sway;
      if (t < M.emerge + C.emerge) {
        // bursting out of his back: from just behind the shoulder, out to the pose
        const back = this.posePoint(i, [0.02, 0.0, -0.06], _p);
        A.want.lerpVectors(back, A.want, emergeK);
      }
      // a punch of the schedule (energy arms only), else ease toward the pose
      const pk = this.punchAt(i, t, ctx, A);
      if (pk === null) {
        if (!A.ready) { A.cur.copy(A.want); A.ready = true; }
        A.cur.lerp(A.want, 1 - Math.exp(-(t >= M.strike && t < M.strike + 0.2 ? 30 : C.follow) * dt));
        A.heat = Math.max(0, A.heat - dt * 4);
      }
      this.pole(i, _d);
      const L = this.h * A.grow;
      solveLimb(A.S, A.cur, C.upper * L, C.fore * L, _d, A.E, A.T, C.stretch);
      // the side the elbow bends out to, as the solver bent it (the arm mesh turns his elbow's point that way)
      _a.subVectors(A.T, A.S).normalize();
      A.bend.copy(_d).addScaledVector(_a, -_d.dot(_a));
      if (A.bend.lengthSq() < 1e-8) A.bend.copy(Y).addScaledVector(_a, -_a.y);
      A.bend.normalize();
    }
    this.write(dissolve);
    if (ctx.world) {
      if (dissolve > 0 && dissolve < 1) this.dust(ctx.world, dt);
      else if (dissolve === 0) this.wisps(ctx.world, dt);
    }
    if (dissolve >= 1) this.hide();
  }

  /**
   * Arm i's punch at clock t, if one is under way: out along an accelerating path to the blow's point on the target,
   * landing at the blow's time, then back toward the pose. Returns its progress (null: none).
   */
  punchAt(i, t, ctx, A) {
    const tgt = ctx.target, C = this.cfg;
    if (!ctx.hits || !tgt || t < ctx.base - 0.3 || t > ctx.end) { A.punch = -1; return null; }
    if (this.planFor !== ctx.hits || this.planBase !== ctx.base) this.plan(ctx);
    const hold = C.punch.hold ?? 0;
    for (const P of this.plans[i]) {
      if (t < P.at - P.ext) break;
      if (t > P.at + hold + P.ret) continue;
      blowPoint(this.f, tgt, P.h, C.spread, _c);
      if (A.punch !== P.h.i) { A.punch = P.h.i; A.from.copy(A.cur); }
      const f = this.f, lx = Math.cos(f.facing) * ARM_SIDE[i], lz = -Math.sin(f.facing) * ARM_SIDE[i], h = this.h;
      if (t <= P.at) {
        const k = (t - (P.at - P.ext)) / P.ext, e = k * k; // accelerating into the blow
        // a straight, or a hook bowed out from the arm's own side, or an uppercut from below: the fist's path is a
        // curve through a point pushed off the line by `arc` - it still meets the blow point at its moment
        _p.lerpVectors(A.from, _c, 0.5);
        _p.x += lx * P.arc[0] * h; _p.y += P.arc[1] * h; _p.z += lz * P.arc[0] * h;
        const u = 1 - e;
        A.cur.set(u * u * A.from.x + 2 * u * e * _p.x + e * e * _c.x, u * u * A.from.y + 2 * u * e * _p.y + e * e * _c.y, u * u * A.from.z + 2 * u * e * _p.z + e * e * _c.z);
        A.heat = 1;
        const hot = ctx.intensity || 0;
        if (ctx.world && Math.random() < 0.45 + 0.55 * hot) {
          // the afterimages and trail behind the fist (thicker as the barrage reaches its frenzy)
          _p.subVectors(A.cur, A.E);
          ctx.world.fx.fistGhost(A.cur, Math.atan2(_p.x, _p.z), 0.9 + Math.random() * 0.6 + hot * 0.6);
          if (hot > 0.68 && ctx.world.fx.emit) ctx.world.fx.emit({ x: A.cur.x, y: A.cur.y, z: A.cur.z, vx: -_p.x * 1.5, vy: 0.3, vz: -_p.z * 1.5, g: 0, s: 0.12 + 0.12 * hot, max: 0.18, r: 0.3, gC: 1, b: 0.45, drag: 3 });
        }
        return k;
      }
      // on the target for `hold` (the blow lands on the first frame past its time: the fist is there), then back -
      // toward its pose, each time a little off it (`back`): no two recoils alike, the arms never fall in step
      const k = Math.max(0, (t - P.at - hold) / P.ret);
      _p.copy(A.want);
      _p.x += lx * P.back[0] * h; _p.y += P.back[1] * h; _p.z += lz * P.back[0] * h;
      const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
      _p.x += fx * P.back[2] * h; _p.z += fz * P.back[2] * h;
      A.cur.lerpVectors(_c, _p, 1 - (1 - k) * (1 - k));
      A.heat = 1 - k;
      return 1;
    }
    A.punch = -1;
    return null;
  }

  /**
   * Each arm's punches of the schedule: when each lands, how long its fist takes out and back (from its neighbours),
   * and its shape - deterministic per blow (`punch.styles`): a straight, a hook or an uppercut (`arc` [side, up] in
   * his heights; hooks and uppercuts grow commoner as the barrage goes on), and where its recoil goes (`back`).
   */
  plan(ctx) {
    const C = this.cfg, S = C.punch.styles || {};
    const span = ctx.hits.length ? ctx.hits[ctx.hits.length - 1].t || 1 : 1;
    this.planFor = ctx.hits; this.planBase = ctx.base;
    this.plans = [0, 1, 2, 3].map((i) => {
      const list = ctx.hits.filter((h) => h.arm === i).map((h) => ({ h, at: ctx.base + h.t, ext: 0, ret: 0, arc: [0, 0], back: [0, 0, 0] }));
      list.forEach((P, n) => {
        const prev = n > 0 ? list[n - 1].at : -Infinity, next = n + 1 < list.length ? list[n + 1].at : Infinity;
        P.ext = Math.min(C.punch.ext, (P.at - prev) * 0.5);
        P.ret = Math.min(C.punch.ret, Math.max(0.02, (next - P.at) * 0.45 - (C.punch.hold ?? 0)));
        const r = seededRandom(5101 + P.h.i * 977), u = Math.min(1, P.h.t / span), roll = r();
        const hook = S.hook ? S.hook[0] + (S.hook[1] - S.hook[0]) * u : 0, upper = S.upper ? S.upper[0] + (S.upper[1] - S.upper[0]) * u : 0;
        if (roll < hook) P.arc = [(S.hookArc || 0.2) * (0.7 + 0.6 * r()), (r() - 0.5) * 0.06];
        else if (roll < hook + upper) P.arc = [(r() - 0.5) * 0.06, -(S.upperArc || 0.18) * (0.7 + 0.6 * r()) * (ARM_UPPER[i] ? 0.6 : 1)];
        const b = S.back || 0.05;
        P.back = [(r() - 0.5) * 2 * b, (r() - 0.5) * 2 * b, (r() - 0.5) * 2 * b];
      });
      return list;
    });
  }

  /** The arm's scale this frame (world metres per source metre): his arm x `mesh.scale`, growing as it bursts out. */
  scaleOf(A) {
    const K = this.cfg.mesh;
    return (this.h / (this.mesh ? this.mesh.L.sourceHeight : 1.7)) * K.scale * (K.grow0 + (1 - K.grow0) * A.grow);
  }

  /** The skin matrices, fades and glows from the solved arms. */
  write(dissolve) {
    const C = this.cfg, h = this.h, K = C.mesh;
    const fade = this.mat.uniforms.uFade.value;
    for (let i = 0; i < 4; i++) {
      const A = this.arm[i];
      fade.setComponent(i, A.fade);
      if (!this.mesh) continue;
      this.anchors[i].getWorldQuaternion(_q);
      armSkin(ARM_SIDE[i] > 0 ? this.mesh.L : this.mesh.R, A.S, A.E, A.T, A.bend, _q, this.scaleOf(A), K.reach * h * A.grow, K.padFollow, this.boneSets[i]);
    }
    this.mat.uniforms.uTime.value = this.time;
    this.mat.uniforms.uOpacity.value = C.opacity * (1 + 0.6 * dissolve);
    const G = this.glow.geometry.attributes;
    for (let i = 0; i < 4; i++) {
      const A = this.arm[i];
      G.position.setXYZ(i, A.T.x, A.T.y, A.T.z);
      G.aSize.setX(i, C.glow * h * (0.6 + 0.4 * A.heat));
      G.aAlpha.setX(i, A.fade * (0.35 + 0.45 * A.heat));
    }
    G.position.needsUpdate = true; G.aSize.needsUpdate = true; G.aAlpha.needsUpdate = true;
  }

  /** A point on arm A's chain (u: 0 shoulder .. 0.5 elbow .. 1 fist). */
  along(A, u, out) { return u < 0.5 ? out.lerpVectors(A.S, A.E, u * 2) : out.lerpVectors(A.E, A.T, (u - 0.5) * 2); }

  /** While they live: a few green wisps drifting off the arms (their soft, unstable edges). */
  wisps(world, dt) {
    const K = this.cfg.mesh;
    this.wispK += dt * (K.wisps || 0);
    while (this.wispK >= 1) {
      this.wispK -= 1;
      const A = this.arm[(Math.random() * 4) | 0];
      if (A.fade < 0.3) continue;
      this.along(A, 0.15 + Math.random() * 0.85, _p);
      const r = 0.05 * this.h;
      world.fx.emit({ x: _p.x + (Math.random() - 0.5) * r, y: _p.y + (Math.random() - 0.5) * r, z: _p.z + (Math.random() - 0.5) * r, vx: (Math.random() - 0.5) * 0.8, vy: 0.4 + Math.random() * 0.9, vz: (Math.random() - 0.5) * 0.8, g: -0.5, s: 0.05 + Math.random() * 0.08, max: 0.35 + Math.random() * 0.4, r: 0.25, gC: 1, b: 0.4, drag: 0.8 });
    }
  }

  /** Dissolving: green motes shed along the limbs. */
  dust(world, dt) {
    const n = Math.max(1, Math.round(dt * 160));
    for (let k = 0; k < n; k++) {
      const A = this.arm[(Math.random() * 4) | 0], u = Math.random();
      if (u < 0.5) _p.lerpVectors(A.S, A.E, u * 2); else _p.lerpVectors(A.E, A.T, (u - 0.5) * 2);
      world.fx.emit({ x: _p.x, y: _p.y, z: _p.z, vx: (Math.random() - 0.5) * 1.6, vy: 0.6 + Math.random() * 1.8, vz: (Math.random() - 0.5) * 1.6, g: -0.8, s: 0.09 + Math.random() * 0.12, max: 0.6 + Math.random() * 0.7, r: 0.25, gC: 1, b: 0.4, drag: 0.6 });
    }
  }

  /** Hidden (and every arm back to rest for the next time). */
  hide() {
    this.group.visible = false;
    for (const A of this.arm) { A.ready = false; A.punch = -1; A.fade = 0; A.heat = 0; }
  }

  /** The fists' points this frame (tests, effects). */
  fists() { return this.arm.map((A) => A.T); }

  /** For one shader compile ahead of time: shown, out of sight. */
  warm() { this.attach(); this.group.visible = true; return [this.group]; }

  dispose() {
    if (this.group.parent) this.group.parent.remove(this.group);
    for (const a of this.anchors) if (a.parent) a.parent.remove(a);
    if (this.limbs) this.limbs.geometry.dispose();
    this.glow.geometry.dispose();
    this.mat.dispose(); this.depthMat.dispose(); this.glowMat.dispose();
  }
}
