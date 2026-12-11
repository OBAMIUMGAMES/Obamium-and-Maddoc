/**
 * Arena effects for cinematic ultimates (design/ultimates.md), registered with the framework by name and used
 * from an ultimate's timeline (`{ type: 'fx', fx: '<name>', ... }`). Each returns an instance the framework
 * updates and stops; none allocates per frame. They reuse the game's own systems wherever one exists (the
 * pooled fire columns of fireFx.js, the particles / shockwave rings of fx.js) and add only what is missing:
 * a pooled ground fire ring, a ground fracture decal, an explosion dome, concentric energy rings, a warm light
 * and a screen-space heat haze. Everything is sized from the arena's own bounds - never a fixed arena.
 */
import * as THREE from 'three';

const NOISE2 = `
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm2(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * n2(p); p *= 2.03; a *= 0.5; } return v; }`;

/** A flat ring of flames: radius from the ring mesh's scale, the band's flames from noise. */
const RING_VERT = `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING_FRAG = `varying vec2 vP; uniform float uTime, uAlpha, uInner; uniform vec3 uColor;
${NOISE2}
void main() {
  float r = length(vP), ang = atan(vP.y, vP.x);
  float band = smoothstep(uInner, 1.0, r) * smoothstep(1.0, 0.97, r);
  float fl = fbm2(vec2(ang * 9.0, r * 6.0 - uTime * 3.0));
  float a = band * (0.45 + 0.9 * fl) * uAlpha;
  vec3 c = mix(uColor, vec3(1.0, 0.92, 0.6), smoothstep(0.6, 1.0, fl * band));
  gl_FragColor = vec4(c * a * 2.0, 1.0);
}`;
/** Glowing fractures on the ground, revealed from the centre outward (2D Voronoi edges). */
const CRACK_VERT = `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const CRACK_FRAG = `varying vec2 vP; uniform float uFront, uAlpha, uScale, uTime; uniform vec3 uColor;
${NOISE2}
vec2 hh(vec2 p) { return vec2(h2(p), h2(p + 19.19)); }
void main() {
  vec2 p = vP * uScale + 0.35 * vec2(n2(vP * 3.0), n2(vP * 3.0 + 7.0));
  vec2 i = floor(p); float f1 = 9.0, f2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = hh(i + g); float d = length(g + o - fract(p)); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
  float r = length(vP);
  float reveal = smoothstep(uFront, uFront - 0.08, r + 0.06 * (n2(vP * 6.0) - 0.5));
  float edge = 1.0 - smoothstep(0.0, 0.07, f2 - f1);
  float halo = 1.0 - smoothstep(0.0, 0.3, f2 - f1);
  float flick = 0.8 + 0.2 * sin(uTime * 13.0 + r * 30.0);
  float a = (edge + halo * 0.25) * reveal * uAlpha * flick * smoothstep(1.0, 0.92, r);
  gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.95, 0.7), edge) * a * 2.2, 1.0);
}`;
/** The explosion dome: churning fire, brighter at the core, a burning rim. */
const DOME_VERT = `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main() { vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const DOME_FRAG = `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float uTime, uAlpha; uniform vec3 uColor;
${NOISE2}
void main() {
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float n = fbm2(vec2(atan(vP.z, vP.x) * 3.0 + uTime * 0.6, vP.y * 4.0 - uTime * 2.2));
  vec3 c = mix(vec3(1.0, 0.95, 0.75), uColor, smoothstep(0.1, 0.8, f));
  c = mix(c, vec3(0.6, 0.08, 0.0), smoothstep(0.85, 1.0, f) * 0.5);
  float a = uAlpha * (0.45 + 0.75 * n) * (0.4 + 0.9 * f);
  gl_FragColor = vec4(c * a * 1.8, 1.0);
}`;
/** Screen-space heat haze: the frame (copied after it is drawn) seen through shimmering refraction. */
const HAZE_VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const HAZE_FRAG = `varying vec2 vUv; uniform sampler2D uFrame; uniform vec2 uRes; uniform float uTime, uStrength;
${NOISE2}
void main() {
  vec2 s = gl_FragCoord.xy / uRes;
  float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(0.0, 0.1, vUv.y) * smoothstep(1.0, 0.6, vUv.y);
  vec2 o = vec2(n2(vec2(vUv.x * 9.0, vUv.y * 5.0 - uTime * 3.2)) - 0.5, n2(vec2(vUv.x * 7.0 + 3.0, vUv.y * 6.0 - uTime * 4.1)) - 0.5);
  gl_FragColor = vec4(texture2D(uFrame, s + o * uStrength * edge).rgb, 1.0);
}`;

/**
 * Register the arena effects with an UltimateSystem.
 * @param {import('./ultimateSystem.js').UltimateSystem} sys
 * @param {{scene:THREE.Scene, camera:THREE.Camera, renderer:THREE.WebGLRenderer, fx:object, fire:object, map:()=>object, bounds:()=>object}} kit
 */
export function registerCineFx(sys, kit) {
  const { scene, fx, fire } = kit;
  const v = new THREE.Vector3();
  const R = Math.random;
  const ground = (x, z) => (kit.map() ? kit.map().groundHeight(x, z) : 0);
  const inside = (x, z, m = 2) => { const B = kit.bounds(); return Math.hypot(x - B.x, z - B.z) < B.radius - m; };
  const additive = (vert, frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra });
  const made = [], ringsPool = [];
  const lazy = (make) => { let o = null; return () => o || (o = make(), made.push(o), o); };
  // nothing of an ultimate's arena effects outlives it (its end, an abort, the next match)
  sys.addCleanup(() => {
    for (const o of made) {
      if (o.isMesh) o.visible = false;
      if (o.dome) o.dome.visible = false;
      if (o.tex) { o.tex.dispose(); o.tex = null; }
    }
    for (const m of ringsPool) m.visible = false;
    fire.clearBoost();
  });

  /** Build every effect mesh now and return them, for one shader compile ahead of the cinematic. */
  sys.warmEffects = () => { const list = [ringMesh(), crackMesh(), domeParts().dome, haze().mesh]; if (!ringsPool.length) sys.effects.groundRings({ attacker: { height: 3, pos: new THREE.Vector3() }, t: 0 }, { count: 1 }).stop(); return list.concat(ringsPool.slice(0, 1)); };

  // ---------------------------------------------------------------- SCENE 1
  /** Embers floating up around a body (`who`), `rate` per second, rising over `rise` s, until released. */
  sys.registerEffect('emberField', (c, ev) => {
    const f = c.attacker;
    let w = 0, out = false, acc = 0;
    const col = new THREE.Color(ev.color ?? 0xffa040);
    return {
      update(k, dt) {
        w = out ? Math.max(0, w - dt / 0.5) : Math.min(1, w + dt / (ev.rise || 1));
        acc += dt * (ev.rate || 60) * w;
        const h = f.height || 3, rr = (ev.radius || 0.9) * h;
        while (acc >= 1) {
          acc -= 1;
          const a = R() * Math.PI * 2, d = rr * (0.35 + R() * 0.75);
          fx.emit({ x: f.pos.x + Math.sin(a) * d, y: f.pos.y + R() * h * 1.1, z: f.pos.z + Math.cos(a) * d, vx: (R() - 0.5) * 0.8, vy: 0.8 + R() * 2.2, vz: (R() - 0.5) * 0.8,
            g: -0.6, s: 0.08 + R() * 0.12, max: 1 + R() * 1.2, r: col.r, gC: col.g * (0.75 + R() * 0.25), b: col.b, drag: 0.4 });
        }
        return !(out && w <= 0);
      },
      fadeOut() { out = true; },
    };
  });

  /** A warm light on the attacker (left alone by the light dimming), rising over `rise` s. */
  sys.registerEffect('auraLight', (c, ev) => {
    // the fire system's own light, borrowed (adding a light mid-game would recompile every lit material)
    let w = 0, out = false;
    return {
      update(k, dt) {
        const f = c.attacker;
        w = out ? Math.max(0, w - dt / 0.4) : Math.min(1, w + dt / (ev.rise || 1));
        fire.setBoost((ev.intensity ?? 40) * w * (0.9 + 0.1 * Math.sin(c.t * 31)), f.pos.x + Math.sin(f.facing) * f.height * 0.5, f.pos.y + f.height * 0.7, f.pos.z + Math.cos(f.facing) * f.height * 0.5, ev.color ?? 0xff8a2a, (f.height || 3) * 6);
        return !(out && w <= 0);
      },
      fadeOut() { out = true; },
      stop() { fire.clearBoost(); },
    };
  });

  /** Heat distortion around the attacker: the drawn frame copied and refracted through a billboard. */
  const haze = lazy(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.ShaderMaterial({ vertexShader: HAZE_VERT, fragmentShader: HAZE_FRAG, uniforms: { uFrame: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uStrength: { value: 0 } }, depthWrite: false, depthTest: false, transparent: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    const hs = new THREE.Scene();
    hs.add(mesh);
    return { mesh, mat, hs, tex: null, size: new THREE.Vector2() };
  });
  sys.registerEffect('heatHaze', (c, ev) => {
    if (!kit.renderer || !kit.renderer.capabilities.isWebGL2) return null;
    const H = haze();
    let w = 0, out = false, broken = false;
    return {
      update(k, dt) {
        w = out ? Math.max(0, w - dt / 0.3) : Math.min(1, w + dt / (ev.rise || 1));
        const f = c.attacker;
        H.mesh.position.set(f.pos.x, f.pos.y, f.pos.z);
        H.mesh.scale.set(f.height * 1.25, f.height * 1.35, 1);
        H.mesh.quaternion.copy(kit.camera.quaternion);
        H.mat.uniforms.uTime.value = c.t;
        H.mat.uniforms.uStrength.value = (ev.strength ?? 0.01) * w;
        return !(out && w <= 0);
      },
      /** After the frame is drawn: copy it, draw the refracting billboard over it. */
      postRender(renderer) {
        if (broken || w <= 0.01 || c.view) return;
        try {
          renderer.getDrawingBufferSize(H.size);
          if (!H.tex || H.tex.image.width !== H.size.x || H.tex.image.height !== H.size.y) {
            if (H.tex) H.tex.dispose();
            H.tex = new THREE.FramebufferTexture(H.size.x, H.size.y);
          }
          renderer.copyFramebufferToTexture(H.tex);
          H.mat.uniforms.uFrame.value = H.tex;
          H.mat.uniforms.uRes.value.copy(H.size);
          const ac = renderer.autoClear;
          renderer.autoClear = false;
          renderer.render(H.hs, kit.camera);
          renderer.autoClear = ac;
        } catch (e) { broken = true; }
      },
      fadeOut() { out = true; },
      stop() { if (H.tex) { H.tex.dispose(); H.tex = null; } },
    };
  });

  // ---------------------------------------------------------------- SCENE 2
  /** A ground shockwave from the impact out to `radius` m over `dur` s (two of the game's shockwave rings). */
  sys.registerEffect('groundShockwave', (c, ev) => {
    const at = { x: c.impact.x, y: c.impact.y + 0.15, z: c.impact.z };
    fx.shockwave(at, ev.radius ?? 25, ev.color ?? 0xffb060, ev.dur ?? 1);
    fx.shockwave(at, (ev.radius ?? 25) * 0.45, 0xfff0c0, (ev.dur ?? 1) * 0.6);
    fx.crack(at, 3.5, c.attacker.facing);
    return null;
  });

  /**
   * INFERNO SLAM's eruption: the original crown of five columns round the attacker (open on the camera's side,
   * as the move always had it), then `waves` rings of columns racing outward at `speed` m/s.
   */
  sys.registerEffect('slamGeysers', (c, ev) => {
    const f = c.attacker, o = f.pos;
    for (let i = 0; i < (ev.crown ?? 5); i++) {
      const a = f.facing + Math.PI + (i - 2) * 0.62;
      const x = o.x + Math.sin(a) * 4.4, z = o.z + Math.cos(a) * 4.4;
      fire.erupt({ x, y: ground(x, z), z, delay: 0.03 * Math.abs(i - 2), radius: 0.7, height: 7 });
    }
    let n = 0;
    for (let w = 1; w <= (ev.waves ?? 4); w++) {
      const r = 4.4 + w * (ev.spacing ?? 7);
      const count = Math.min(ev.perWave ?? 12, Math.max(5, Math.round((2 * Math.PI * r) / ((ev.spacing ?? 7) * 1.6))));
      for (let i = 0; i < count; i++) {
        const a = f.facing + ((i + (w % 2) * 0.5) / count) * Math.PI * 2;
        // the columns nearest the camera's line (in front of him) wait for the outer waves: he stays in view
        if (w === 1 && Math.abs(Math.atan2(Math.sin(a - f.facing), Math.cos(a - f.facing))) < 0.55) continue;
        const x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r;
        if (!inside(x, z, 1.5)) continue;
        fire.erupt({ x, y: ground(x, z), z, delay: r / (ev.speed ?? 16) + R() * 0.08, radius: (ev.radius ?? 1.4) * (0.8 + R() * 0.4), height: (ev.height ?? 12) * (0.75 + R() * 0.5) });
        n++;
      }
    }
    return null;
  });

  /** Rocks and dust thrown up by the impact. */
  sys.registerEffect('groundDebris', (c, ev) => {
    const at = c.impact;
    for (let i = 0; i < (ev.count ?? 40); i++) {
      const a = R() * Math.PI * 2, s = (ev.speed ?? 12) * (0.4 + R() * 0.6);
      const grey = 0.35 + R() * 0.25;
      fx.emit({ x: at.x + Math.sin(a) * 0.8, y: at.y + 0.3, z: at.z + Math.cos(a) * 0.8, vx: Math.sin(a) * s * 0.6, vy: s * (0.6 + R() * 0.7), vz: Math.cos(a) * s * 0.6,
        g: 24, s: 0.18 + R() * 0.3, max: 1 + R() * 0.8, r: grey * 1.1, gC: grey * 0.85, b: grey * 0.6, drag: 0.3 });
    }
    fx.dust(at, 18, 7, 2.4);
    fx.sparks({ x: at.x, y: at.y + 1, z: at.z }, 40, 0xffb050, 16);
    return null;
  });

  // ---------------------------------------------------------------- SCENE 3
  const ringMesh = lazy(() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 160, 1), additive(RING_VERT, RING_FRAG, { uTime: { value: 0 }, uAlpha: { value: 0 }, uInner: { value: 0.82 }, uColor: { value: new THREE.Color(0xff7a1a) } }, { depthTest: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 8; m.frustumCulled = false;
    scene.add(m);
    return m;
  });
  /** A ring of fire racing out from the impact to `reach` x the arena's radius over `dur` s. */
  sys.registerEffect('fireRing', (c, ev) => {
    const m = ringMesh(), B = kit.bounds();
    m.material.uniforms.uColor.value.set(ev.color ?? 0xff7a1a);
    m.position.set(c.impact.x, c.impact.y + 0.3, c.impact.z);
    m.visible = true;
    const reach = B.radius * (ev.reach ?? 1.3);
    return {
      update(k) {
        const r = 2 + (reach - 2) * (1 - (1 - k) * (1 - k));
        m.scale.setScalar(r);
        m.material.uniforms.uTime.value = c.t;
        m.material.uniforms.uAlpha.value = Math.min(1, k * 6) * (1 - Math.max(0, k - 0.75) / 0.25);
      },
      stop() { m.visible = false; },
    };
  });

  const crackMesh = lazy(() => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 96), additive(CRACK_VERT, CRACK_FRAG, { uFront: { value: 0 }, uAlpha: { value: 0 }, uScale: { value: 14 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(0xff9a2a) } }, { depthTest: false }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 7; m.frustumCulled = false;
    scene.add(m);
    return m;
  });
  /** Glowing fractures spreading over the ground from the impact (`reach` x the arena's radius) over `dur` s. */
  sys.registerEffect('groundFractures', (c, ev) => {
    const m = crackMesh(), B = kit.bounds(), U = m.material.uniforms;
    const size = B.radius * (ev.reach ?? 1.2);
    m.position.set(c.impact.x, c.impact.y + 0.2, c.impact.z);
    m.scale.setScalar(size);
    U.uScale.value = size / 7; // cells about 7 m across whatever the arena's size
    U.uColor.value.set(ev.color ?? 0xff9a2a);
    m.visible = true;
    let held = 0;
    return {
      update(k, dt) {
        U.uFront.value = k;
        U.uTime.value = c.t;
        U.uAlpha.value = Math.min(1, k * 4);
        if (k >= 1) held += dt;
      },
      stop() { U.uFront.value = 1; },
      // it stays lit until the cinematic leaves the arena (its stop at the end hides it)
    };
  });

  const domeParts = lazy(() => {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), additive(DOME_VERT, DOME_FRAG, { uTime: { value: 0 }, uAlpha: { value: 0 }, uColor: { value: new THREE.Color(0xff6a10) } }, { side: THREE.DoubleSide }));
    dome.visible = false; dome.renderOrder = 9; dome.frustumCulled = false;
    scene.add(dome);
    return { dome };
  });
  /** The arena explodes: a fire dome swelling past the arena's edge (`reach` x its radius) over `dur` s. */
  sys.registerEffect('arenaExplosion', (c, ev) => {
    const P = domeParts(), B = kit.bounds();
    const reach = B.radius * (ev.reach ?? 1.8);
    P.dome.position.set(c.impact.x, c.impact.y, c.impact.z);
    P.dome.visible = true;
    for (let i = 0; i < 14; i++) {
      const a = R() * Math.PI * 2, d = R() * B.radius * 0.8;
      fx.explode({ x: c.impact.x + Math.sin(a) * d, y: ground(c.impact.x + Math.sin(a) * d, c.impact.z + Math.cos(a) * d) + 1, z: c.impact.z + Math.cos(a) * d });
    }
    return {
      update(k) {
        const e = 1 - (1 - k) ** 3;
        P.dome.scale.set(4 + reach * e, (4 + reach * e) * 0.72, 4 + reach * e);
        P.dome.material.uniforms.uTime.value = c.t;
        P.dome.material.uniforms.uAlpha.value = Math.min(1, k * 5);
        fire.setBoost(900 * Math.min(1, k * 4), c.impact.x, c.impact.y + B.radius * 0.3, c.impact.z, 0xffa040, B.radius * 6);
      },
      stop() { P.dome.visible = false; fire.clearBoost(); },
    };
  });

  /** Concentric energy rings under a body (`who`, default attacker): `count` rings, colour, rising and turning. */
  sys.registerEffect('groundRings', (c, ev) => {
    const n = ev.count ?? 4, f = c.attacker;
    while (ringsPool.length < n) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 96, 1), additive(RING_VERT, RING_FRAG, { uTime: { value: 0 }, uAlpha: { value: 0 }, uInner: { value: 0.9 }, uColor: { value: new THREE.Color(0xa64dff) } }, { side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2; m.visible = false; m.frustumCulled = false;
      scene.add(m); ringsPool.push(m);
    }
    const rings = ringsPool.slice(0, n);
    rings.forEach((m) => { m.visible = true; m.material.uniforms.uColor.value.set(ev.color ?? 0xa64dff); });
    return {
      update(k) {
        rings.forEach((m, i) => {
          const r = (f.height || 3) * (0.5 + i * 0.45) * (0.6 + 0.4 * Math.min(1, k * 3));
          m.position.set(f.pos.x, ground(f.pos.x, f.pos.z) + 0.08 + i * 0.02, f.pos.z);
          m.scale.setScalar(r);
          m.rotation.z = c.t * (0.6 + i * 0.25) * (i % 2 ? -1 : 1);
          m.material.uniforms.uTime.value = c.t;
          m.material.uniforms.uAlpha.value = Math.min(1, k * 4) * (1 - Math.max(0, k - 0.85) / 0.15);
        });
      },
      stop() { rings.forEach((m) => { m.visible = false; }); },
    };
  });

  /** Arena-wide geysers spreading out from the impact (the map's own fire spots, then points across its floor). */
  sys.registerEffect('arenaGeysers', (c, ev) => {
    const B = kit.bounds(), o = c.impact, map = kit.map();
    const spots = (map && map.fireSpots ? map.fireSpots() : []).map((s) => ({ x: s.x, z: s.z, y: s.y }));
    while (spots.length < (ev.count ?? 36)) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * (B.radius - 3);
      spots.push({ x: B.x + Math.sin(a) * d, z: B.z + Math.cos(a) * d });
    }
    spots.sort((p, q) => Math.hypot(p.x - o.x, p.z - o.z) - Math.hypot(q.x - o.x, q.z - o.z));
    const far = Math.max(1, ...spots.map((s) => Math.hypot(s.x - o.x, s.z - o.z)));
    spots.slice(0, ev.count ?? 36).forEach((s) => {
      const d = Math.hypot(s.x - o.x, s.z - o.z);
      fire.erupt({ x: s.x, y: s.y ?? ground(s.x, s.z), z: s.z, delay: (d / far) * (ev.speed ?? 1.4) + R() * 0.1, radius: (ev.radius ?? 2.2) * (0.75 + R() * 0.5), height: (ev.height ?? 20) * (0.7 + R() * 0.6), burn: 2 });
    });
    return null;
  });
}
