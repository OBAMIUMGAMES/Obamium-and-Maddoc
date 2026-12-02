/**
 * SUPER GALAXY MACHINEGUN IMPACT's ENERGY ARMS (design/super-galaxy-mgi.md): four extra arms of green energy
 * that burst out of TOAKU's upper back for the length of his cinematic ultimate - a temporary effect on his
 * existing skeleton. His model, its proportions, armour, mask, textures and materials are left exactly as they
 * are: nothing here touches his mesh.
 *
 * Each arm is articulated - shoulder, upper arm, elbow, forearm, fist. Its shoulder is fixed to his upper back (an
 * anchor on the Spine2 bone at a point measured on the bind pose, so it follows his torso through every move), its
 * elbow is solved by two-bone IK and always bent outward and back (away from his body: the arms never pass through
 * him), its fist is driven by the choreography below: a pose (menace, dash, ready, compress, recoil) or a punch -
 * out to a point on the target's front at the exact moment the ultimate's schedule lands that blow
 * (scheduleHits: the damage, these fists and the impact effects all read the same list).
 *
 * Mobile cost: two instanced draw calls (8 limb segments, 12 joints and fists: one additive fresnel shader) and one
 * Points call for the fists' glow. Built once per fighter; nothing allocated per frame.
 */
import * as THREE from 'three';
import { attachAtBindPose } from './characterModel.js';
import { seededRandom } from './ultimate/ultimateSystem.js';

const ARM_VERT = `attribute float aFade;
varying vec3 vN; varying vec3 vV; varying float vFade; varying float vY;
void main() {
  mat4 im = mat4(1.0);
#ifdef USE_INSTANCING
  im = instanceMatrix;
#endif
  vec4 wp = modelMatrix * im * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix * im) * normal);
  vV = cameraPosition - wp.xyz;
  vFade = aFade;
  vY = position.y;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const ARM_FRAG = `uniform vec3 uColor, uRim; uniform float uTime, uOpacity, uFlow;
varying vec3 vN; varying vec3 vV; varying float vFade; varying float vY;
void main() {
  // a neon tube: a white-hot core where it faces you, the green body, a soft glowing rim; energy flowing along it
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(1.0 - ndv, 1.6), core = pow(ndv, 2.5);
  float flow = 1.0 - uFlow + uFlow * (0.5 + 0.5 * sin(vY * 16.0 - uTime * 15.0));
  vec3 c = mix(uColor, uRim, rim * 0.7) + vec3(0.85, 1.0, 0.85) * core * 0.3;
  // (fading out right in front of the lens: a close-up never looks through a wall of glowing tube)
  float near = smoothstep(0.9, 2.4, length(vV));
  float a = (0.22 + 0.3 * core + 0.85 * rim) * uOpacity * vFade * (0.75 + 0.35 * flow) * near;
  gl_FragColor = vec4(c * a, 1.0);
}`;
const GLOW_VERT = `attribute float aSize; attribute float aAlpha; uniform float uScale; varying float vA;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vA = aAlpha * smoothstep(0.9, 2.4, -mv.z); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`;
const GLOW_FRAG = `uniform vec3 uColor; varying float vA;
void main() { vec2 d = gl_PointCoord - 0.5; float r = length(d); float a = smoothstep(0.5, 0.0, r) * vA;
  gl_FragColor = vec4(uColor * a * 1.1 + vec3(0.85, 1.0, 0.85) * a * 0.6 * smoothstep(0.2, 0.0, r), 1.0); }`;

const Y = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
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

/** The four arms of one fighter (made when his first ultimate starts; reused). */
export class EnergyArms {
  /**
   * @param {object} f the fighter (TOAKU: `inst` with Spine2, `pos`, `facing`, `height`)
   * @param {object} cfg CONFIG.toaku.galaxy.arms
   */
  constructor(f, cfg) {
    this.f = f;
    this.cfg = cfg;
    const h = f.height || 3.6;
    this.h = h;
    // the shoulders: fixed to his upper back (bind-pose points, source units, on Spine2)
    this.anchors = cfg.anchors.map((p) => attachAtBindPose(f.inst, 'Spine2', p, new THREE.Object3D()));
    const seg = new THREE.CylinderGeometry(cfg.taper ?? 0.78, 1, 1, 12, 1, true);
    seg.translate(0, 0.5, 0);
    const ball = new THREE.SphereGeometry(1, 14, 10);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: ARM_VERT, fragmentShader: ARM_FRAG,
      uniforms: { uColor: { value: new THREE.Color(cfg.color) }, uRim: { value: new THREE.Color(cfg.rim) }, uTime: { value: 0 }, uOpacity: { value: cfg.opacity }, uFlow: { value: 0.35 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.segs = new THREE.InstancedMesh(seg, this.mat, 8);
    this.joints = new THREE.InstancedMesh(ball, this.mat, 12);
    for (const m of [this.segs, this.joints]) {
      m.frustumCulled = false;
      m.renderOrder = 4;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    this.segFade = new THREE.InstancedBufferAttribute(new Float32Array(8), 1);
    this.jointFade = new THREE.InstancedBufferAttribute(new Float32Array(12), 1);
    seg.setAttribute('aFade', this.segFade);
    ball.setAttribute('aFade', this.jointFade);
    // the fists' glow: one point each
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    gg.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(4), 1));
    gg.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(4), 1));
    this.glowMat = new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, uniforms: { uColor: { value: new THREE.Color(cfg.color) }, uScale: { value: 380 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.glow = new THREE.Points(gg, this.glowMat);
    this.glow.frustumCulled = false;
    this.glow.renderOrder = 5;
    this.group = new THREE.Group();
    this.group.add(this.segs, this.joints, this.glow);
    this.group.visible = false;
    // per arm: the shoulder, elbow and fist this frame; the fist's smoothed target; its punch; its grow/fade
    this.arm = [0, 1, 2, 3].map(() => ({ S: new THREE.Vector3(), E: new THREE.Vector3(), T: new THREE.Vector3(), cur: new THREE.Vector3(), want: new THREE.Vector3(), from: new THREE.Vector3(), punch: -1, fade: 0, grow: 0, ready: false, heat: 0 }));
    this.time = 0;
    this.fade = 0;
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
      let v;
      if (t < M.dash) v = P.menace[up];
      else if (t < M.contact) v = P.dash[up];
      else if (t < M.barrage) v = P.ready[up];
      else if (t < M.compress) v = P.chamber[up];
      else if (t < M.strike) v = P.compress[up];
      else v = P.recoil[up];
      this.posePoint(i, v, A.want);
      const sway = (t < M.dash ? 0.025 : t >= M.compress && t < M.strike ? 0.012 : 0.008) * this.h;
      const w = this.time * (t >= M.compress && t < M.strike ? 38 : 2.4) + i * 1.7;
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
    }
    this.write(dissolve);
    if (dissolve > 0 && dissolve < 1 && ctx.world) this.dust(ctx.world, dt);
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
      if (t <= P.at) {
        const k = (t - (P.at - P.ext)) / P.ext;
        A.cur.lerpVectors(A.from, _c, k * k); // accelerating into the blow
        A.heat = 1;
        if (ctx.world && Math.random() < 0.6) {
          // the afterimages and trail behind the fist
          _p.subVectors(A.cur, A.E);
          ctx.world.fx.fistGhost(A.cur, Math.atan2(_p.x, _p.z), 0.9 + Math.random() * 0.6);
        }
        return k;
      }
      // on the target for `hold` (the blow lands on the first frame past its time: the fist is there), then back
      const k = Math.max(0, (t - P.at - hold) / P.ret);
      A.cur.lerpVectors(_c, A.want, 1 - (1 - k) * (1 - k));
      A.heat = 1 - k;
      return 1;
    }
    A.punch = -1;
    return null;
  }

  /** Each arm's punches of the schedule: when each lands, how long its fist takes out and back (from its neighbours). */
  plan(ctx) {
    const C = this.cfg;
    this.planFor = ctx.hits; this.planBase = ctx.base;
    this.plans = [0, 1, 2, 3].map((i) => {
      const list = ctx.hits.filter((h) => h.arm === i).map((h) => ({ h, at: ctx.base + h.t, ext: 0, ret: 0 }));
      list.forEach((P, n) => {
        const prev = n > 0 ? list[n - 1].at : -Infinity, next = n + 1 < list.length ? list[n + 1].at : Infinity;
        P.ext = Math.min(C.punch.ext, (P.at - prev) * 0.5);
        P.ret = Math.min(C.punch.ret, Math.max(0.02, (next - P.at) * 0.45 - (C.punch.hold ?? 0)));
      });
      return list;
    });
  }

  /** The instance matrices, fades and glows from the solved arms. */
  write(dissolve) {
    const C = this.cfg, h = this.h;
    let si = 0, ji = 0;
    for (let i = 0; i < 4; i++) {
      const A = this.arm[i], L = A.grow;
      const ru = C.radius.upper * h * (0.6 + 0.4 * L), rf = C.radius.fore * h * (0.6 + 0.4 * L), rj = C.radius.joint * h * (0.6 + 0.4 * L);
      this.segment(si++, A.S, A.E, ru, A.fade);
      this.segment(si++, A.E, A.T, rf, A.fade);
      this.ball(ji++, A.S, rj * 1.05, null, A.fade * 0.8);
      this.ball(ji++, A.E, rj * 0.92, null, A.fade * 0.8);
      _p.subVectors(A.T, A.E).normalize();
      this.ball(ji++, A.T, C.radius.fist * h * (0.5 + 0.5 * L), _p, Math.min(1, A.fade * 1.25));
    }
    this.segs.instanceMatrix.needsUpdate = true;
    this.joints.instanceMatrix.needsUpdate = true;
    this.segFade.needsUpdate = true;
    this.jointFade.needsUpdate = true;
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

  segment(n, a, b, r, fade) {
    _a.subVectors(b, a);
    const len = Math.max(1e-4, _a.length());
    _q.setFromUnitVectors(Y, _a.divideScalar(len));
    _m.compose(a, _q, _s.set(r, len, r));
    this.segs.setMatrixAt(n, _m);
    this.segFade.setX(n, fade);
  }

  ball(n, at, r, dir, fade) {
    if (dir) { _q.setFromUnitVectors(Y, dir); _m.compose(at, _q, _s.set(r * 0.92, r * 1.22, r * 0.86)); } else { _q.identity(); _m.compose(at, _q, _s.set(r, r, r)); }
    this.joints.setMatrixAt(n, _m);
    this.jointFade.setX(n, fade);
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
    this.segs.geometry.dispose(); this.joints.geometry.dispose(); this.glow.geometry.dispose();
    this.mat.dispose(); this.glowMat.dispose();
  }
}
