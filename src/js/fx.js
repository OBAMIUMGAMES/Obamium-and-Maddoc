/**
 * Visual effects: pooled GPU particles, shockwave rings, punch after-images, floating damage numbers.
 */
import * as THREE from 'three';
import { glowTexture } from './arena.js';

const MAX = 900;

/**
 * Creates the FX system.
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} camera
 * @param {HTMLElement} overlay element for damage numbers
 */
/** An exhaust's sparks [r, g, b]: the default blue, or a fighter's own (Toaku's jets are green). */
const EXHAUST_BLUE = [0.55, 0.85, 1];

export function createFx(scene, camera, overlay) {
  // ---- particles ----
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX * 3);
  const col = new Float32Array(MAX * 3);
  const size = new Float32Array(MAX);
  const alpha = new Float32Array(MAX);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: glowTexture() }, scale: { value: 400 } },
    vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
      void main(){ vC=color; vA=alpha; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = min(size*scale/-mv.z, 160.0); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
      void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, t.a*vA); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  scene.add(points);

  // second, non-additive system for dust/smoke so it reads on bright sand
  const dustGeo = geo.clone();
  const dpos = dustGeo.attributes.position.array, dcol = dustGeo.attributes.color.array,
    dsize = dustGeo.attributes.size.array, dalpha = dustGeo.attributes.alpha.array;
  const dustMat = material.clone();
  dustMat.blending = THREE.NormalBlending;
  dustMat.uniforms.map.value = glowTexture();
  const dustPts = new THREE.Points(dustGeo, dustMat);
  dustPts.frustumCulled = false;
  scene.add(dustPts);

  let groundAt = () => 0;
  const parts = [];
  const smoke = [];
  for (let i = 0; i < MAX; i++) {
    parts.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, s: 0, r: 1, gC: 1, b: 1, drag: 0 });
    smoke.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, s: 0, r: 1, gC: 1, b: 1, drag: 0 });
  }
  let pi = 0, si = 0;

  function emit(pool, isSmoke, o) {
    const p = isSmoke ? pool[si = (si + 1) % MAX] : pool[pi = (pi + 1) % MAX];
    Object.assign(p, o);
    p.life = p.max;
    return p;
  }
  const color = new THREE.Color();

  /** Burst of hit sparks. */
  function sparks(at, count = 14, hex = 0xffd27a, speed = 9) {
    color.set(hex);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * 1.5;
      const v = speed * (0.4 + Math.random() * 0.8);
      emit(parts, false, { x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v + 2, vz: Math.sin(a) * Math.cos(e) * v,
        g: 18, s: 0.25 + Math.random() * 0.25, max: 0.25 + Math.random() * 0.3, r: color.r, gC: color.g, b: color.b, drag: 2 });
    }
    emit(parts, false, { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, g: 0, s: 2.2, max: 0.12, r: 1, gC: 0.95, b: 0.8, drag: 0 });
  }
  /** Sand puff (landings, slams, footsteps); `tint` [r, g, b] (0..1) for another ground (CONFIG.surfaces). */
  function dust(at, count = 10, spread = 3, sizeMul = 1, tint = null) {
    const r = tint ? tint[0] : 0.86, gC = tint ? tint[1] : 0.72, b = tint ? tint[2] : 0.5;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = spread * (0.5 + Math.random());
      emit(smoke, true, { x: at.x, y: at.y + 0.2, z: at.z, vx: Math.cos(a) * v, vy: 0.6 + Math.random() * 1.5, vz: Math.sin(a) * v,
        g: -0.4, s: (0.8 + Math.random() * 1.2) * sizeMul, max: 0.6 + Math.random() * 0.6, r, gC, b, drag: 2.5 });
    }
  }
  /**
   * Chunks of the ground thrown up by an impact (a slam's): `count` pieces up to `speed` m/s, falling back under
   * gravity, in the ground's colour `tint` [r, g, b] (pooled particles: nothing is allocated).
   */
  function debris(at, count = 12, speed = 8, tint = [0.7, 0.56, 0.36], size = 0.32) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, up = 0.45 + Math.random() * 0.55;
      const v = speed * (0.35 + Math.random() * 0.65), k = 0.8 + Math.random() * 0.35;
      emit(parts, false, { x: at.x + Math.cos(a) * 0.4, y: at.y + 0.15, z: at.z + Math.sin(a) * 0.4,
        vx: Math.cos(a) * v * (1 - up * 0.6), vy: v * up * 1.3, vz: Math.sin(a) * v * (1 - up * 0.6),
        g: 22, s: size * (0.6 + Math.random() * 0.9), max: 0.55 + Math.random() * 0.45, r: tint[0] * k, gC: tint[1] * k, b: tint[2] * k, drag: 0.6 });
    }
  }
  /** Thruster exhaust. */
  function exhaust(at, down = 1, tint = EXHAUST_BLUE) {
    emit(parts, false, { x: at.x + (Math.random() - 0.5) * 0.2, y: at.y, z: at.z + (Math.random() - 0.5) * 0.2,
      vx: (Math.random() - 0.5) * 1.5, vy: -8 * down - Math.random() * 3, vz: (Math.random() - 0.5) * 1.5,
      g: 0, s: 0.6 + Math.random() * 0.4, max: 0.22, r: tint[0], gC: tint[1], b: tint[2], drag: 3 });
    if (Math.random() < 0.6) emit(smoke, true, { x: at.x, y: at.y - 0.4, z: at.z, vx: (Math.random() - 0.5) * 2, vy: -2, vz: (Math.random() - 0.5) * 2,
      g: -1, s: 0.45 + Math.random() * 0.35, max: 0.45, r: 0.93, gC: 0.87, b: 0.78, drag: 2.5 });
  }
  /** Robot explosion. */
  function explode(at) {
    sparks(at, 30, 0xffa040, 12);
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      emit(smoke, true, { x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * 3, vy: 1 + Math.random() * 3, vz: Math.sin(a) * 3,
        g: -1, s: 1.4 + Math.random(), max: 0.9 + Math.random() * 0.5, r: 0.25, gC: 0.22, b: 0.2, drag: 2 });
    }
    emit(parts, false, { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, g: 0, s: 5, max: 0.18, r: 1, gC: 0.7, b: 0.3, drag: 0 });
  }

  // ---- shockwave rings ----
  // Pooled: a ring that made (and disposed) its own material made the GPU recompile the shader on
  // every throw, crash landing, kick and slam - a visible hitch on phones. The pool's materials live
  // for the whole session, so the program is compiled once (at load, see warmShaders() in main.js).
  const ringGeo = new THREE.RingGeometry(0.85, 1, 40);
  ringGeo.rotateX(-Math.PI / 2);
  const rings = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.visible = false;
    scene.add(m);
    rings.push({ m, t: 0, max: 0.35, radius: 1 });
  }
  let ri = 0;
  function shockwave(at, radius = 4, hex = 0xfff0c0, time = 0.35) {
    const r = rings[ri = (ri + 1) % rings.length];
    r.m.material.color.setHex(hex);
    r.m.material.opacity = 0.9;
    r.m.position.set(at.x, at.y + 0.15, at.z);
    r.m.scale.setScalar(0.3);
    r.m.visible = true;
    r.t = 0; r.radius = radius; r.max = time;
  }

  // ---- punch after-images for MACHINEGUN IMPACT ----
  const ghostGeo = new THREE.SphereGeometry(0.3, 10, 8);
  ghostGeo.scale(1.05, 0.95, 1.3);
  const ghosts = [];
  // normal blending: additive washes out to white over the bright sand
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0x2fe068, transparent: true, opacity: 0.55, depthWrite: false });
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(ghostGeo, ghostMat.clone());
    m.visible = false;
    scene.add(m);
    ghosts.push({ m, t: 0, max: 0.12 });
  }
  let gi = 0;
  const trailGeo = new THREE.CylinderGeometry(0.03, 0.18, 1, 6, 1, true);
  trailGeo.rotateX(Math.PI / 2);
  const trails = [];
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color: 0x7dffa8, transparent: true, opacity: 0.35, depthWrite: false }));
    m.visible = false; scene.add(m); trails.push({ m, t: 0, max: 0.1 });
  }
  let ti = 0;
  /** A ghost fist at world position `at`, facing yaw. */
  function fistGhost(at, yaw, len = 1.6) {
    const g = ghosts[gi = (gi + 1) % ghosts.length];
    g.m.visible = true; g.t = 0;
    g.m.position.copy(at); g.m.rotation.set(0, yaw, 0);
    g.m.scale.setScalar(1);
    const tr = trails[ti = (ti + 1) % trails.length];
    tr.m.visible = true; tr.t = 0;
    tr.m.position.set(at.x - Math.sin(yaw) * len / 2, at.y, at.z - Math.cos(yaw) * len / 2);
    tr.m.rotation.set(0, yaw, 0);
    tr.m.scale.set(1, 1, len);
  }

  // ---- ground crack decals (slam / hammer impacts) ----
  const crackTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 4, 128, 128, 120);
    grd.addColorStop(0, 'rgba(40,26,10,0.75)');
    grd.addColorStop(0.35, 'rgba(70,46,20,0.35)');
    grd.addColorStop(1, 'rgba(70,46,20,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(30,18,6,0.95)';
    g.lineCap = 'round';
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const branch = (x, y, a, len, w, depth) => {
      g.lineWidth = w;
      g.beginPath(); g.moveTo(x, y);
      for (let i = 0; i < 6; i++) {
        a += (rnd() - 0.5) * 0.7;
        x += Math.cos(a) * len / 6; y += Math.sin(a) * len / 6;
        g.lineTo(x, y);
        if (depth > 0 && rnd() < 0.25) { g.stroke(); branch(x, y, a + (rnd() - 0.5) * 1.6, len * 0.45, w * 0.6, depth - 1); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); }
      }
      g.stroke();
    };
    for (let i = 0; i < 9; i++) branch(128, 128, (i / 9) * Math.PI * 2 + rnd() * 0.4, 70 + rnd() * 45, 5, 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const crackGeo = new THREE.PlaneGeometry(1, 1);
  crackGeo.rotateX(-Math.PI / 2);
  const cracks = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(crackGeo, new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.visible = false; m.renderOrder = 1;
    scene.add(m);
    cracks.push({ m, t: 0 });
  }
  let ci = 0;
  /** Cracked-ground decal that fades out over a few seconds; `tint` (hex) darkens it to another ground's colour. */
  function crack(at, size = 2, yaw = 0, tint = null) {
    const c = cracks[ci = (ci + 1) % cracks.length];
    c.t = 0;
    c.m.visible = true;
    c.m.position.set(at.x, (at.y || 0) + 0.06, at.z);
    c.m.rotation.y = yaw + Math.random() * 6.28;
    c.m.scale.set(size * 2, 1, size * 2);
    c.m.material.opacity = 1;
    c.m.material.color.setHex(tint == null ? 0xffffff : tint);
  }

  // ---- lightning bolts and glows (weapon manifestations, energy effects) ----
  // Pooled jagged lines and soft sprites, created once (their shaders are compiled with the arena's).
  const BOLTS = 6, boltPts = 9;
  const bolts = [];
  for (let i = 0; i < BOLTS; i++) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(boltPts * 3), 3));
    const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xd9b3ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.visible = false; m.frustumCulled = false;
    scene.add(m);
    bolts.push({ m, t: 0, max: 0.08 });
  }
  let bi = 0;
  /**
   * A lightning bolt from `from` to `to` (world), jagged by `jag` m, lit for `life` s. Callers strike new
   * ones every few frames for a crackling discharge.
   */
  function bolt(from, to, hex = 0xd9b3ff, life = 0.08, jag = 0.6) {
    const b = bolts[bi = (bi + 1) % bolts.length];
    const a = b.m.geometry.attributes.position.array;
    for (let i = 0; i < boltPts; i++) {
      const k = i / (boltPts - 1), j = i === 0 || i === boltPts - 1 ? 0 : jag;
      a[i * 3] = from.x + (to.x - from.x) * k + (Math.random() - 0.5) * j;
      a[i * 3 + 1] = from.y + (to.y - from.y) * k + (Math.random() - 0.5) * j;
      a[i * 3 + 2] = from.z + (to.z - from.z) * k + (Math.random() - 0.5) * j;
    }
    b.m.geometry.attributes.position.needsUpdate = true;
    b.m.material.color.setHex(hex);
    b.m.material.opacity = 1;
    b.m.visible = true;
    b.t = 0; b.max = life;
  }
  const glows = [];
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.visible = false;
    scene.add(sp);
    glows.push({ sp, t: 0, max: 1, size: 1, hold: false });
  }
  let gli = 0;
  /**
   * A soft glow at `at`: `size` m across, fading over `life` s — or held (`life` <= 0) until glowOff():
   * returns a handle whose position / size the caller may keep updating.
   */
  function glow(at, size = 3, hex = 0xa64dff, life = 0.4) {
    const g = glows[gli = (gli + 1) % glows.length];
    g.sp.position.copy(at); g.sp.scale.set(size, size, 1); g.sp.material.color.setHex(hex); g.sp.material.opacity = 0.9;
    g.sp.visible = true; g.t = 0; g.max = life; g.size = size; g.hold = life <= 0;
    return g;
  }
  /** End a held glow. */
  function glowOff(g) { if (g) { g.hold = false; g.max = 0.3; g.t = 0; } }

  // ---- floating damage numbers ----
  // A fixed pool of elements, reused round-robin: MACHINEGUN IMPACT lands ~40 hits a second and
  // creating/removing a DOM node per hit cost layout work and garbage every frame.
  const NUM_POOL = 40;
  const nums = [];
  for (let i = 0; overlay && i < NUM_POOL; i++) {
    const el = document.createElement('div');
    el.className = 'dmg';
    el.style.display = 'none';
    el.appendChild(document.createElement('span'));
    overlay.appendChild(el);
    nums.push({ el, x: 0, y: 0, z: 0, t: 0, life: 0, live: false, numeric: false, value: 0, kind: '' });
  }
  let ni = 0;
  const v3 = new THREE.Vector3();
  // Clutter: a numeric hit this soon (s) and this close (m) to a live number joins it (the two values add up
  // and the number pops again) instead of stacking a second one — the slam's blade and its shockwave on one
  // body, a spin's touch and the trail's. Rapid 'small' / 'tiny' streams (MACHINEGUN IMPACT) keep their own.
  const NUM_MERGE = { within: 0.35, dist: 1.2, rise: 1.5 };
  /** Set a pooled number's look and restart its pop-in. */
  function showNum(n, value, kind) {
    const crit = typeof value === 'number' && value >= 30;
    n.el.className = 'dmg ' + kind + (crit ? ' crit' : '');
    n.el.firstChild.textContent = value;
    n.el.style.display = '';
    // restart the CSS pop-in animation on the reused element
    n.el.style.animation = 'none'; void n.el.offsetWidth; n.el.style.animation = '';
    n.t = 0;
    n.life = kind === 'small' ? 0.55 : crit || kind === 'big' ? 1.0 : 0.8;
    n.live = true;
  }
  /** Floating damage number. kind: '' | 'big' (heavy hit) | 'small' (rapid) | 'tiny'; big values get 'crit'. */
  function damageNumber(at, value, kind = '') {
    if (!nums.length) return;
    const numeric = typeof value === 'number';
    if (numeric && kind !== 'small' && kind !== 'tiny') {
      for (const m of nums) {
        if (!m.live || !m.numeric || m.t > NUM_MERGE.within) continue;
        if (Math.hypot(m.x - at.x, m.z - at.z) > NUM_MERGE.dist || Math.abs(m.y - at.y) > NUM_MERGE.rise) continue;
        m.value += value;
        showNum(m, m.value, m.kind === 'big' || kind === 'big' ? 'big' : kind);
        return;
      }
    }
    const n = nums[ni = (ni + 1) % nums.length];
    n.x = at.x + (Math.random() - 0.5) * 0.6; n.y = at.y; n.z = at.z;
    n.numeric = numeric; n.value = numeric ? value : 0; n.kind = kind;
    showNum(n, value, kind);
  }

  function update(dt) {
    for (const c of cracks) {
      if (!c.m.visible) continue;
      c.t += dt;
      c.m.material.opacity = Math.min(1, Math.max(0, (3.2 - c.t) / 1.2));
      if (c.t > 3.2) c.m.visible = false;
    }
    for (const [pool, P, Cc, S, A] of [[parts, pos, col, size, alpha], [smoke, dpos, dcol, dsize, dalpha]]) {
      for (let i = 0; i < MAX; i++) {
        const p = pool[i];
        if (p.life <= 0) { A[i] = 0; continue; }
        p.life -= dt;
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const fl = groundAt(p.x, p.z) + 0.05;
        if (p.y < fl) { p.y = fl; p.vy *= -0.3; }
        const f = Math.max(0, p.life / p.max);
        P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z;
        Cc[i * 3] = p.r; Cc[i * 3 + 1] = p.gC; Cc[i * 3 + 2] = p.b;
        S[i] = p.s * (pool === smoke ? 1 + (1 - f) * 1.5 : 0.5 + f * 0.5);
        A[i] = pool === smoke ? f * 0.55 : f;
      }
    }
    for (const g of [geo, dustGeo]) {
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
      g.attributes.size.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
    }
    for (const r of rings) {
      if (!r.m.visible) continue;
      r.t += dt;
      const f = r.t / r.max;
      r.m.scale.setScalar(0.3 + f * r.radius);
      r.m.material.opacity = 0.9 * (1 - f);
      if (f >= 1) r.m.visible = false;
    }
    for (const g of ghosts) {
      if (!g.m.visible) continue;
      g.t += dt;
      const f = g.t / g.max;
      g.m.material.opacity = 0.55 * (1 - f);
      g.m.scale.setScalar(1 + f * 0.6);
      if (f >= 1) g.m.visible = false;
    }
    for (const g of trails) {
      if (!g.m.visible) continue;
      g.t += dt;
      g.m.material.opacity = 0.35 * (1 - g.t / g.max);
      if (g.t >= g.max) g.m.visible = false;
    }
    for (const b of bolts) {
      if (!b.m.visible) continue;
      b.t += dt;
      b.m.material.opacity = Math.max(0, 1 - b.t / b.max);
      if (b.t >= b.max) b.m.visible = false;
    }
    for (const g of glows) {
      if (!g.sp.visible || g.hold) continue;
      g.t += dt;
      const f = Math.max(0, 1 - g.t / g.max);
      g.sp.material.opacity = 0.9 * f;
      g.sp.scale.set(g.size * (1 + (1 - f) * 0.5), g.size * (1 + (1 - f) * 0.5), 1);
      if (g.t >= g.max) g.sp.visible = false;
    }
    const w = overlay.clientWidth, h = overlay.clientHeight;
    for (const n of nums) {
      if (!n.live) continue;
      n.t += dt;
      v3.set(n.x, n.y + n.t * 1.6, n.z).project(camera);
      if (n.t > n.life || v3.z > 1) { n.live = false; n.el.style.display = 'none'; continue; }
      n.el.style.transform = `translate3d(${((v3.x * 0.5 + 0.5) * w) | 0}px, ${((-v3.y * 0.5 + 0.5) * h) | 0}px, 0)`;
      n.el.style.opacity = String(Math.min(1, (n.life - n.t) * 4));
    }
  }

  function clear() {
    for (const c of cracks) c.m.visible = false;
    for (const b of bolts) b.m.visible = false;
    for (const g of glows) { g.sp.visible = false; g.hold = false; }
    for (const n of nums) { n.live = false; n.el.style.display = 'none'; }
    for (const r of rings) r.m.visible = false;
    for (const p of parts) p.life = 0;
    for (const p of smoke) p.life = 0;
  }

  /** Floor height lookup for particle bounces (the active map's ground). */
  function setGround(fn) { groundAt = fn; }

  return { sparks, dust, debris, exhaust, explode, shockwave, fistGhost, crack, bolt, glow, glowOff, damageNumber, update, clear, setGround, emit: (o, isSmoke = false) => emit(isSmoke ? smoke : parts, isSmoke, o) };
}
