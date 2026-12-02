/**
 * SUPER GALAXY MACHINEGUN IMPACT's arena effects (design/super-galaxy-mgi.md), registered with the ultimate
 * framework by name and used from CONFIG.ultimates.galaxyMGI's timeline (`{ type: 'fx', fx: '<name>' }`), in the
 * storyboard's neon green (#00FF66-#39FF14):
 *   galaxyBurst     the energy arms bursting out of his back (rings, sparks, a flash)
 *   galaxyGather    the charge before the dash: dust and motes drawn in to his feet, pulses of green across the ground
 *   galaxyDash      the dash: green after-images and streaks behind him, dust off the ground, speed lines rushing
 *                   past along his run (camera-facing ribbons)
 *   galaxyImpact    the opener's impact: a flash on the target, rings thrown out from the blow, sparks, dust
 *   galaxyBarrage   every blow of the barrage (the cinematic's 'hit' bus - the same frame the damage lands): a flash
 *                   where it lands, sparks, a ring now and then, the camera's rhythmic pulse and jolt - all growing
 *                   with the barrage, restrained so the blows stay readable
 *   galaxySurge     the barrage steps up a gear: a ring of energy bursting off him, a flash, a jolt
 *   galaxyConverge  the compression: green energy streaming from the arms into his right fist, the fist blazing
 *   galaxyFinal     the final blow: a sphere of green energy bursting from the target, rings, shockwaves, light
 *   galaxyPillar    the planetary release: a column of green light shooting out of the arena into the sky
 * They reuse the game's pooled particles, rings, after-images and the fire system's light (no light is added: that
 * would recompile every lit material) and add a few pooled meshes of their own, built once and hidden by the
 * framework's cleanup. Nothing is allocated per frame.
 */
import * as THREE from 'three';
import { blowPoint } from '../energyArms.js';
import { scheduleHits } from './ultimateSystem.js';

const GREEN = 0x39ff6a, NEON = 0x39ff14, PALE = 0xdfffe4, MINT = 0x8dffa8;

const RING_VERT = `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_FRAG = `varying vec2 vP; uniform float uAlpha, uInner; uniform vec3 uColor;
void main() { float r = length(vP); float e = (r - uInner) / (1.0 - uInner); float a = smoothstep(0.0, 0.45, e) * smoothstep(1.0, 0.7, e) * uAlpha;
  gl_FragColor = vec4(mix(uColor, vec3(0.92, 1.0, 0.92), smoothstep(0.55, 0.85, e)) * a * 2.0, 1.0); }`;
const SHELL_VERT = `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main() { vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const SHELL_FRAG = `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform vec3 uColor; uniform float uAlpha, uTime;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float n = n2(vec2(atan(vP.z, vP.x) * 4.0 + uTime * 2.0, vP.y * 5.0 - uTime * 6.0));
  vec3 c = mix(vec3(0.9, 1.0, 0.9), uColor, smoothstep(0.0, 0.7, f)); float a = uAlpha * (0.3 + 1.1 * pow(f, 1.5)) * (0.6 + 0.6 * n);
  gl_FragColor = vec4(c * a * 1.6, 1.0); }`;
const STREAK_VERT = `attribute float aA; attribute float aU; varying float vA; varying float vU; void main() { vA = aA; vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const STREAK_FRAG = `varying float vA; varying float vU; uniform vec3 uColor;
void main() { float a = vA * smoothstep(0.0, 0.35, vU) * smoothstep(1.0, 0.8, vU); gl_FragColor = vec4(mix(uColor, vec3(0.92, 1.0, 0.92), vU * vU) * a * 1.6, 1.0); }`;
const PILLAR_VERT = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main() { vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const PILLAR_FRAG = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform vec3 uColor; uniform float uAlpha, uTime;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main() { float core = pow(abs(dot(normalize(vN), normalize(vV))), 1.2); float n = n2(vec2(vUv.x * 12.0, vUv.y * 6.0 - uTime * 9.0));
  float a = uAlpha * (0.35 + 0.9 * core) * (0.65 + 0.5 * n) * smoothstep(1.0, 0.55, vUv.y) * smoothstep(0.0, 0.04, vUv.y);
  gl_FragColor = vec4(mix(uColor, vec3(0.95, 1.0, 0.95), core * 0.8) * a * 2.0, 1.0); }`;

/**
 * Register the effects.
 * @param {import('./ultimateSystem.js').UltimateSystem} sys
 * @param {{scene:THREE.Scene, fx:object, fire:object, map:()=>object, bounds:()=>object, sound?:(name:string,p?:object)=>void, armsCfg:()=>object}} kit
 */
export function registerGalaxyFx(sys, kit) {
  const { scene, fx, fire } = kit;
  const R = Math.random;
  const ground = (x, z) => (kit.map() ? kit.map().groundHeight(x, z) : 0);
  const additive = (vert, frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra });
  const made = [];
  const keep = (o) => { o.visible = false; o.frustumCulled = false; scene.add(o); made.push(o); return o; };
  const v = new THREE.Vector3(), w = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);

  // ---- pooled impact rings: flat rings facing along the blow (a punch's shockwave in the air)
  const ringGeo = new THREE.RingGeometry(0.72, 1, 64, 1);
  const rings = [];
  const ringPool = () => {
    if (!rings.length) for (let i = 0; i < 10; i++) rings.push({ m: keep(new THREE.Mesh(ringGeo, additive(RING_VERT, RING_FRAG, { uAlpha: { value: 0 }, uInner: { value: 0.72 }, uColor: { value: new THREE.Color(GREEN) } }, { side: THREE.DoubleSide }))), t: 0, dur: 0, r0: 0, r1: 0, on: false });
    return rings;
  };
  let ri = 0;
  /** A ring at `at` facing `dir`, swelling r0 -> r1 m over `dur` s. */
  function ring(at, dir, r0, r1, dur, color = GREEN) {
    const P = ringPool(), r = P[ri = (ri + 1) % P.length];
    r.m.position.copy(at);
    r.m.quaternion.setFromUnitVectors(Z, w.copy(dir).normalize());
    r.m.material.uniforms.uColor.value.set(color);
    r.m.visible = true; r.on = true; r.t = 0; r.dur = dur; r.r0 = r0; r.r1 = r1;
    r.m.scale.setScalar(r0);
  }
  function stepRings(dt) {
    for (const r of rings) {
      if (!r.on) continue;
      r.t += dt;
      const k = Math.min(1, r.t / r.dur), e = 1 - (1 - k) * (1 - k);
      r.m.scale.setScalar(r.r0 + (r.r1 - r.r0) * e);
      r.m.material.uniforms.uAlpha.value = (1 - k) * Math.min(1, k * 8);
      if (k >= 1) { r.on = false; r.m.visible = false; }
    }
  }

  // ---- pooled flashes: soft green bursts where blows land (sprites on the shared glow texture of fx.glow are only 4;
  // these are the barrage's own)
  const flashTex = (() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(220,255,225,0.85)'); r.addColorStop(0.6, 'rgba(60,255,110,0.3)'); r.addColorStop(1, 'rgba(0,255,80,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const flashes = [];
  const flashPool = () => {
    if (!flashes.length) for (let i = 0; i < 14; i++) flashes.push({ s: keep(new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))), t: 0, dur: 0, size: 1, on: false });
    return flashes;
  };
  let fi = 0;
  function flash(at, size, dur = 0.12, color = 0xffffff) {
    const P = flashPool(), f = P[fi = (fi + 1) % P.length];
    f.s.position.copy(at); f.s.material.color.set(color); f.s.renderOrder = 12;
    f.s.visible = true; f.on = true; f.t = 0; f.dur = dur; f.size = size;
  }
  function stepFlashes(dt) {
    for (const f of flashes) {
      if (!f.on) continue;
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.s.scale.setScalar(f.size * (0.6 + 0.6 * k));
      f.s.material.opacity = 1 - k * k;
      if (k >= 1) { f.on = false; f.s.visible = false; }
    }
  }

  // ---- speed lines: thin camera-facing ribbons, still in the world, that a fast body rushes past
  const STREAKS = 40;
  let speed = null;
  const speedMesh = () => {
    if (!speed) {
      const g = new THREE.BufferGeometry(), n = STREAKS * 4;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
      const u = new Float32Array(n), idx = [];
      for (let i = 0; i < STREAKS; i++) { u.set([0, 0, 1, 1], i * 4); idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); }
      g.setAttribute('aU', new THREE.BufferAttribute(u, 1));
      g.setIndex(idx);
      const m = keep(new THREE.Mesh(g, additive(STREAK_VERT, STREAK_FRAG, { uColor: { value: new THREE.Color(MINT) } }, { side: THREE.DoubleSide })));
      m.renderOrder = 11;
      speed = { m, lines: Array.from({ length: STREAKS }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), t: 0, max: 0, w: 0, on: false })), next: 0 };
    }
    return speed;
  };
  const _r = new THREE.Vector3(), _e = new THREE.Vector3();
  /** A streak from `from` back along `dir` for `len` m, `w` m wide, alive `life` s. */
  function streak(from, dir, len, w, life) {
    const S = speedMesh(), L = S.lines[S.next = (S.next + 1) % STREAKS];
    L.a.copy(from); L.b.copy(from).addScaledVector(dir, -len); L.w = w; L.t = 0; L.max = life; L.on = true;
    S.m.visible = true;
  }
  /** Lay the streaks out facing `eye`, fading out over their lives. */
  function stepStreaks(dt, eye) {
    if (!speed) return;
    const P = speed.m.geometry.attributes.position, A = speed.m.geometry.attributes.aA;
    let any = false;
    speed.lines.forEach((L, i) => {
      if (L.on) { L.t += dt; if (L.t >= L.max) L.on = false; }
      const k = L.on ? 1 - L.t / L.max : 0;
      if (L.on) {
        any = true;
        _e.subVectors(L.a, L.b);
        _r.subVectors(eye, L.a).cross(_e);
        if (_r.lengthSq() < 1e-9) _r.set(0, 1, 0);
        _r.normalize().multiplyScalar(L.w * 0.5);
        P.setXYZ(i * 4, L.b.x - _r.x, L.b.y - _r.y, L.b.z - _r.z); P.setXYZ(i * 4 + 1, L.b.x + _r.x, L.b.y + _r.y, L.b.z + _r.z);
        P.setXYZ(i * 4 + 2, L.a.x - _r.x, L.a.y - _r.y, L.a.z - _r.z); P.setXYZ(i * 4 + 3, L.a.x + _r.x, L.a.y + _r.y, L.a.z + _r.z);
      }
      for (let j = 0; j < 4; j++) A.setX(i * 4 + j, k * k);
    });
    P.needsUpdate = true; A.needsUpdate = true;
    if (!any) speed.m.visible = false;
  }

  // ---- the final blow's sphere of energy and the release's pillar of light (one each, lazily built)
  let shell = null, pillar = null, disc = null;
  const shellMesh = () => shell || (shell = keep(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), additive(SHELL_VERT, SHELL_FRAG, { uColor: { value: new THREE.Color(GREEN) }, uAlpha: { value: 0 }, uTime: { value: 0 } }, { side: THREE.DoubleSide }))));
  const pillarMesh = () => {
    if (!pillar) {
      const g = new THREE.CylinderGeometry(1, 1.25, 1, 28, 1, true);
      g.translate(0, 0.5, 0);
      pillar = keep(new THREE.Mesh(g, additive(PILLAR_VERT, PILLAR_FRAG, { uColor: { value: new THREE.Color(NEON) }, uAlpha: { value: 0 }, uTime: { value: 0 } }, { side: THREE.DoubleSide })));
      disc = keep(new THREE.Mesh(new THREE.CircleGeometry(1, 48), additive(RING_VERT, RING_FRAG, { uAlpha: { value: 0 }, uInner: { value: 0.0 }, uColor: { value: new THREE.Color(GREEN) } })));
      disc.rotation.x = -Math.PI / 2;
    }
    return pillar;
  };

  // the pooled pieces advance once a frame, whichever running effect asks first (several run at once)
  let stepC = null, stepT = -1;
  const stepPools = (c, dt) => { if (stepC === c && stepT === c.t) return; stepC = c; stepT = c.t; stepRings(dt); stepFlashes(dt); };
  const busy = () => rings.some((r) => r.on) || flashes.some((f) => f.on);
  /** An instance that only keeps the pooled pieces moving until they are done. */
  const ticker = (c) => ({ update(k, dt) { stepPools(c, dt); return busy(); } });

  sys.addCleanup(() => {
    for (const o of made) o.visible = false;
    for (const r of rings) r.on = false;
    for (const f of flashes) f.on = false;
    if (speed) for (const L of speed.lines) L.on = false;
    fire.clearBoost();
  });

  /** For one shader compile ahead of the cinematic. */
  sys.warmGalaxy = () => { ringPool(); flashPool(); shellMesh(); pillarMesh(); speedMesh(); return [rings[0].m, flashes[0].s, shell, pillar, disc, speed.m]; };

  const target = (c) => (c.targets && c.targets[0]) || null;
  /** The target's middle (or a point ahead of him when there is none). */
  const middle = (c, out) => {
    const t = target(c), a = c.attacker;
    if (t) return out.set(t.pos.x, t.pos.y + (t.height || 2) * 0.55, t.pos.z);
    return out.set(a.pos.x + Math.sin(a.facing) * 3, a.pos.y + a.height * 0.55, a.pos.z + Math.cos(a.facing) * 3);
  };
  /** The blow's direction: from him to the target, level. */
  const blowDir = (c, out) => { const a = c.attacker; return out.set(Math.sin(a.facing), 0, Math.cos(a.facing)); };

  // ---------------------------------------------------------------- the arms burst out
  sys.registerEffect('galaxyBurst', (c) => {
    const a = c.attacker, h = a.height || 3.6;
    v.set(a.pos.x - Math.sin(a.facing) * 0.35, a.pos.y + h * 0.78, a.pos.z - Math.cos(a.facing) * 0.35);
    fx.sparks(v, 46, NEON, 13);
    fx.sparks(v, 18, PALE, 9);
    fx.shockwave(w.set(a.pos.x, a.pos.y + 0.2, a.pos.z), h * 2.2, GREEN, 0.5);
    fx.shockwave(w.set(a.pos.x, a.pos.y + h * 0.7, a.pos.z), h * 1.3, PALE, 0.35);
    flash(v, h * 1.1, 0.3, MINT);
    ring(v, w.set(-Math.sin(a.facing), 0.3, -Math.cos(a.facing)), h * 0.2, h * 0.9, 0.35, NEON);
    return ticker(c);
  });

  // ---------------------------------------------------------------- the charge before the dash
  sys.registerEffect('galaxyGather', (c) => {
    const a = c.attacker;
    let acc = 0, pulse = 0;
    return {
      update(k, dt) {
        const h = a.height || 3.6, gy = ground(a.pos.x, a.pos.z);
        acc += dt; pulse -= dt;
        // a pulse of green across the ground at his feet, quicker as it builds
        if (pulse <= 0) { pulse = 0.34 - 0.18 * k; fx.shockwave(w.set(a.pos.x, gy + 0.1, a.pos.z), h * (1.1 + 0.8 * k), k > 0.6 ? NEON : GREEN, 0.3); }
        while (acc >= 0.02) {
          acc -= 0.02;
          // dust and motes drawn in to him from all round, rising as they come
          const ang = R() * Math.PI * 2, r = h * (1.2 + R() * 1.4), life = 0.3 + R() * 0.2;
          const x = a.pos.x + Math.sin(ang) * r, z = a.pos.z + Math.cos(ang) * r;
          fx.emit({ x, y: gy + 0.15 + R() * h * 0.3, z, vx: (a.pos.x - x) / life, vy: 1 + R() * 2.5 * k, vz: (a.pos.z - z) / life, g: 0, s: 0.1 + R() * 0.12, max: life, r: 0.35, gC: 1, b: 0.5, drag: 0.4 });
          if (R() < 0.5) fx.emit({ x, y: gy + 0.1, z, vx: (a.pos.x - x) / (life * 1.4), vy: 0.4, vz: (a.pos.z - z) / (life * 1.4), g: 1, s: 0.3 + R() * 0.3, max: life * 1.4, r: 0.72, gC: 0.6, b: 0.42, drag: 0.6 }, true);
        }
        stepPools(c, dt);
      },
    };
  });

  // ---------------------------------------------------------------- the dash
  sys.registerEffect('galaxyDash', (c) => {
    const a = c.attacker;
    let acc = 0, lacc = 0;
    fx.dust(a.pos, 14, 4.5, 1.4);
    const dir = new THREE.Vector3(), at = new THREE.Vector3();
    return {
      update(k, dt) {
        acc += dt; lacc += dt;
        const h = a.height || 3.6, fx2 = Math.sin(a.facing), fz = Math.cos(a.facing);
        // speed lines: streaks hung in the air round his line of run, ahead of him and beside, that he tears past
        dir.set(fx2, 0, fz);
        while (lacc >= 0.008) {
          lacc -= 0.008;
          const ang = R() * Math.PI * 2, rad = h * (0.35 + R() * 0.9), ahead = h * (-0.4 + R() * 2.2);
          at.set(a.pos.x + fx2 * ahead + fz * Math.cos(ang) * rad, a.pos.y + h * 0.55 + Math.sin(ang) * rad * 0.75, a.pos.z + fz * ahead - fx2 * Math.cos(ang) * rad);
          if (at.y < a.pos.y + 0.15) at.y = a.pos.y + 0.15 + R() * 0.3;
          streak(at, dir, h * (0.9 + R() * 1.6), 0.02 + R() * 0.035, 0.12 + R() * 0.1);
        }
        if (c.director.camera) stepStreaks(dt, c.director.camera.position);
        while (acc >= 0.025) {
          acc -= 0.025;
          // after-images streaming off his body (the game's green ghost-fist trails), dust off the ground
          for (let i = 0; i < 2; i++) {
            const up = h * (0.35 + R() * 0.5), side = (R() - 0.5) * h * 0.35;
            v.set(a.pos.x - fx2 * 0.4 + fz * side, a.pos.y + up, a.pos.z - fz * 0.4 - fx2 * side);
            fx.fistGhost(v, a.facing, 1.4 + R() * 1.6);
          }
          fx.emit({ x: a.pos.x - fx2 * 0.6, y: a.pos.y + 0.2, z: a.pos.z - fz * 0.6, vx: -fx2 * 3 + (R() - 0.5) * 2, vy: 1 + R() * 2, vz: -fz * 3 + (R() - 0.5) * 2, g: 3, s: 0.35 + R() * 0.3, max: 0.5 + R() * 0.4, r: 0.75, gC: 0.66, b: 0.48, drag: 1.2 }, true);
        }
        stepPools(c, dt);
      },
      stop() {
        // the last streaks fade on their own (a short tail after the stop)
        let left = 0.25;
        const tail = { update(k, dt) { left -= dt; if (c.director.camera) stepStreaks(dt, c.director.camera.position); return left > 0; } };
        c.persist.push(tail);
      },
    };
  });

  // ---------------------------------------------------------------- the barrage steps up
  sys.registerEffect('galaxySurge', (c, ev) => {
    const a = c.attacker, h = a.height || 3.6, s = ev.scale ?? 1;
    v.set(a.pos.x, a.pos.y + h * 0.62, a.pos.z);
    flash(v, h * 1.2 * s, 0.25, MINT);
    ring(v, w.set(0, 1, 0), h * 0.3, h * 2.2 * s, 0.35, NEON);
    ring(v, w.set(Math.sin(a.facing), 0.25, Math.cos(a.facing)), h * 0.2, h * 1.4 * s, 0.3, PALE);
    fx.sparks(v, Math.round(30 * s), NEON, 14);
    fx.shockwave(w.set(a.pos.x, ground(a.pos.x, a.pos.z) + 0.15, a.pos.z), h * 2.4 * s, GREEN, 0.45);
    c.director.kick(0, 1.2 * s, 3 * s);
    return ticker(c);
  });

  // ---------------------------------------------------------------- the opener's impact
  sys.registerEffect('galaxyImpact', (c, ev) => {
    const t = target(c), a = c.attacker, s = ev.scale ?? 1, h = a.height || 3.6;
    middle(c, v);
    if (t) { w.set(a.pos.x - t.pos.x, 0, a.pos.z - t.pos.z).normalize(); v.addScaledVector(w, (t.radius || 0.8) * 0.6); }
    blowDir(c, w);
    flash(v, h * 1.3 * s, 0.32, 0xffffff);
    ring(v, w, h * 0.12, h * 1.05 * s, 0.32, NEON);
    ring(v, w, h * 0.08, h * 0.65 * s, 0.22, PALE);
    ring(v.clone().addScaledVector(w, 0.6), w, h * 0.1, h * 0.8 * s, 0.4, GREEN);
    fx.sparks(v, 60, NEON, 18);
    fx.sparks(v, 22, PALE, 12);
    const gx = t ? t.pos.x : v.x, gz = t ? t.pos.z : v.z, gy = ground(gx, gz);
    fx.shockwave(w.set(gx, gy + 0.15, gz), h * 2.6 * s, GREEN, 0.45);
    fx.shockwave(w.set(gx, gy + 0.15, gz), h * 1.4 * s, PALE, 0.3);
    fx.dust(w.set(gx, gy, gz), 22, 6, 2);
    fire.setBoost(160 * s, v.x, v.y, v.z, GREEN, h * 5);
    const at = v.clone();
    let left = 0.3;
    return { update(k, dt) { stepPools(c, dt); left -= dt; if (left <= 0) fire.clearBoost(); else fire.setBoost(160 * s * (left / 0.3), at.x, at.y, at.z, GREEN, h * 5); return left > 0 || busy(); }, stop() { fire.clearBoost(); } };
  });

  // ---------------------------------------------------------------- every blow of the barrage
  sys.registerEffect('galaxyBarrage', (c) => {
    const a = c.attacker, S = kit.armsCfg().spread, B = c.def.schedules && c.def.schedules.barrage;
    const N = Math.max(1, B ? scheduleHits(B).length : 48);
    const p = new THREE.Vector3(), dir = new THREE.Vector3();
    let n = 0, lastSound = -1;
    const off = c.on('hit', (e) => {
      if (!e.event || e.event.schedule !== 'barrage') return;
      // k: how far into the barrage (its three gears: under 0.3, to 0.68, the frenzy after)
      const t = e.target, k = Math.min(1, e.i / N), frenzy = k > 0.68, h = a.height || 3.6;
      blowPoint(a, t, { i: e.i, arm: e.arm ?? 'P' }, S, p);
      blowDir(c, dir);
      flash(p, h * (0.13 + 0.17 * k), 0.08 + 0.03 * k, e.arm === 'P' ? 0xeaffea : MINT);
      fx.sparks(p, 4 + Math.round(8 * k), NEON, 8 + 7 * k);
      if (n % (frenzy ? 2 : k > 0.3 ? 3 : 4) === 0) ring(p, dir, 0.2, 1.0 + 1.6 * k, 0.15, n % 2 ? PALE : NEON);
      if (n % 6 === 0) fx.dust(w.set(t.pos.x, ground(t.pos.x, t.pos.z), t.pos.z), 4, 3, 1);
      // the camera's rhythm: a light pulse of shake on the blows and a small jolt now and then - enough to feel
      // them, never so much the punches cannot be followed
      c.director.shake(0.07 + 0.11 * k);
      if (n % 3 === 0) c.director.kick((R() - 0.5) * (0.5 + 0.9 * k), (R() - 0.3) * (0.4 + 0.5 * k), 0.25 + 0.6 * k);
      // (one blow's sound at a time: under a frenzy of 30 a second they would only pile up into noise)
      if (kit.sound && c.t - lastSound >= 0.07 - 0.03 * k) { lastSound = c.t; kit.sound('galaxyHit', { k, own: e.arm === 'P' }); }
      n++;
    });
    let out = false;
    return {
      update(k, dt) { stepPools(c, dt); return !out || busy(); },
      fadeOut() { out = true; off(); },
      stop() { off(); },
    };
  });

  // ---------------------------------------------------------------- the compression
  sys.registerEffect('galaxyConverge', (c, ev) => {
    const a = c.attacker, arms = a.galaxyArms;
    const hand = new THREE.Vector3();
    let g = null, acc = 0;
    return {
      update(k, dt) {
        if (!(c.host.boneOf && c.host.boneOf(a, 'RightHand', hand))) hand.set(a.pos.x, a.pos.y + a.height * 0.6, a.pos.z);
        if (!g) g = fx.glow(hand, 1, GREEN, 0);
        g.sp.position.copy(hand);
        const sz = (a.height || 3.6) * (0.2 + 0.42 * k * k);
        g.sp.scale.set(sz, sz, 1);
        acc += dt;
        while (acc >= 0.012) {
          acc -= 0.012;
          // motes drawn in from the energy fists and from all round him
          const src = arms && R() < 0.6 ? arms.fists()[(R() * 4) | 0] : v.set(hand.x + (R() - 0.5) * 6, hand.y + (R() - 0.3) * 4, hand.z + (R() - 0.5) * 6);
          const life = 0.18 + R() * 0.12;
          fx.emit({ x: src.x, y: src.y, z: src.z, vx: (hand.x - src.x) / life, vy: (hand.y - src.y) / life, vz: (hand.z - src.z) / life, g: 0, s: 0.12 + R() * 0.14, max: life, r: 0.35, gC: 1, b: 0.5, drag: 0 });
        }
        stepPools(c, dt);
      },
      stop() { if (g) fx.glowOff(g); g = null; },
    };
  });

  // ---------------------------------------------------------------- the final blow
  sys.registerEffect('galaxyFinal', (c) => {
    const t = target(c), a = c.attacker, h = a.height || 3.6;
    middle(c, v);
    if (t) { w.set(a.pos.x - t.pos.x, 0, a.pos.z - t.pos.z).normalize(); v.addScaledVector(w, (t.radius || 0.8) * 0.5); }
    const at = v.clone(), dir = blowDir(c, new THREE.Vector3());
    const sh = shellMesh();
    sh.position.copy(at); sh.visible = true;
    flash(at, h * 3.2, 0.5, 0xffffff);
    for (let i = 0; i < 3; i++) ring(at.clone().addScaledVector(dir, i * 0.9), dir, h * 0.15, h * (2.2 + i * 0.9), 0.45 + i * 0.12, i === 1 ? PALE : NEON);
    fx.sparks(at, 140, NEON, 26);
    fx.sparks(at, 50, PALE, 16);
    const gx = t ? t.pos.x : at.x, gz = t ? t.pos.z : at.z, gy = ground(gx, gz);
    fx.shockwave(w.set(gx, gy + 0.15, gz), h * 6, GREEN, 0.8);
    fx.shockwave(w.set(gx, gy + 0.15, gz), h * 3.5, PALE, 0.5);
    fx.shockwave(w.set(gx, gy + 0.15, gz), h * 9, NEON, 1.1);
    fx.crack(w.set(gx, gy, gz), 4, a.facing);
    fx.dust(w.set(gx, gy, gz), 40, 10, 3);
    for (let i = 0; i < 30; i++) {
      const ang = R() * Math.PI * 2, sp = 8 + R() * 10, grey = 0.35 + R() * 0.25;
      fx.emit({ x: gx, y: gy + 0.4, z: gz, vx: Math.sin(ang) * sp * 0.6, vy: sp * (0.5 + R() * 0.7), vz: Math.cos(ang) * sp * 0.6, g: 24, s: 0.16 + R() * 0.25, max: 1 + R() * 0.7, r: grey * 1.05, gC: grey * 0.9, b: grey * 0.65, drag: 0.3 });
    }
    // (the sphere swells and burns out over its own second, real time: the hit-stop holds the world, not the light)
    let u = 0;
    return {
      update(k, dt) {
        stepPools(c, dt);
        u = Math.min(1, u + dt / 1.0);
        sh.scale.setScalar(h * (0.4 + 2.6 * (1 - (1 - u) ** 3)));
        sh.material.uniforms.uAlpha.value = Math.min(1, u * 8) * (1 - u) * 1.2;
        sh.material.uniforms.uTime.value = c.t;
        fire.setBoost(700 * (1 - u), at.x, at.y + h, at.z, GREEN, h * 9);
        if (u >= 1) { sh.visible = false; fire.clearBoost(); }
        return u < 1 || busy();
      },
      stop() { sh.visible = false; fire.clearBoost(); },
    };
  });

  // ---------------------------------------------------------------- the planetary release
  sys.registerEffect('galaxyPillar', (c) => {
    const t = target(c), a = c.attacker, B = kit.bounds();
    const x = t ? t.pos.x : a.pos.x, z = t ? t.pos.z : a.pos.z, y = ground(x, z);
    const P = pillarMesh();
    const top = Math.max(60, B.radius * 2.2), rad = Math.max(3, B.radius * 0.09);
    P.position.set(x, y, z); P.visible = true;
    disc.position.set(x, y + 0.25, z); disc.visible = true;
    fx.shockwave(w.set(x, y + 0.2, z), B.radius * 1.2, NEON, 0.8);
    return {
      update(k, dt) {
        const e = 1 - (1 - k) ** 3;
        P.scale.set(rad * (0.4 + 0.9 * e), top * Math.min(1, k * 3), rad * (0.4 + 0.9 * e));
        P.material.uniforms.uAlpha.value = Math.min(1, k * 5);
        P.material.uniforms.uTime.value = c.t;
        disc.scale.setScalar(rad * (1.5 + 5 * e));
        disc.material.uniforms.uAlpha.value = Math.min(1, k * 4) * 0.8;
        fire.setBoost(900 * Math.min(1, k * 4), x, y + rad * 2, z, GREEN, B.radius * 5);
        stepPools(c, dt);
      },
      stop() { P.visible = false; disc.visible = false; fire.clearBoost(); },
    };
  });
}
