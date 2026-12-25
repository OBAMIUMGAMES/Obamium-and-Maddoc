// The review page: plays the baked moves (tools/parkour/bake.py) on the game's own fighters.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = (id) => document.getElementById(id);
const FOLK = {
  tonua: { name: 'Tonua', size: '1.75 m', style: 'Quick and always showing off: whatever is low enough he goes over heels over head, and he lands running.' },
  tahu: { name: 'Super Tahu', size: '3.0 m', style: 'Athletic and fluid, with a slightly longer stride for the height.' },
  toaku: { name: 'Toaku', size: '3.6 m', style: 'Athletic and powerful: one strong push, long flight, soft landing.' },
  dreadnought: { name: 'Dreadnought', size: '5.2 m', style: 'Heavy and deliberate: strength and reach in place of jumps, and every step sinks.' },
};
const ORDER = ['tonua', 'tahu', 'toaku', 'dreadnought'];
const HOW = {
  'short_vault/Narrow fence': ['Low and thin, so no hand is needed: one long stride over it and the run carries on.', 'Low enough to step over. The lead leg swings high, the arms balance the weight, and the front foot lands hard.'],
  'short_vault/Narrow fence/tonua': 'A jump off both feet and a tucked front flip clean over the fence, straight back into the run.',
  'short_vault/Low wall/tonua': 'No hands: a side flip over the top of the wall, landing already running.',
  'short_vault/Low rock/tonua': 'One step on top is all it takes to turn the rock into a springboard for a side flip.',
  'wide_vault/Wide rock/tonua': 'Up onto the rock in stride, then a front flip off its far edge.',
  'vault_slide/tonua': 'A one-arm vault with both legs swung wide of the body, feet first onto the ground and down into the slide in the same movement.',
  'wall_dive/From a ledge/tonua': 'Off the edge with a front flip on the way down, then on running.',
  'wall_dive/Off a wall/tonua': 'Up the wall, a turn and a hard push off it, and a front flip before the feet touch the ground.',
  short_vault: ['One hand takes the top for a moment, the legs swing past, and the feet land already running.', 'One leg goes over first, an arm takes the weight on the top, and the body turns across before it drops down the far side.'],
  'short_vault/Low rock/toaku': 'Room on top for one foot: a step up and off the far side without breaking the run.',
  'short_vault/Low rock/tahu': 'Room on top for one foot: a step up and off the far side without breaking the run.',
  wide_vault: ['Too wide for one hand: a dive onto both, the knees come through between the arms, and the landing is already a stride.', 'Too wide to stride. An arm bears the weight on the rock while the legs come across one after the other, then the knees take the drop.'],
  'wide_vault/Wide boulder/tonua': 'Too wide to vault: a dive right across, hands down on the far side, and a roll back up into the run.',
  vault_slide: ['Feet first over the rock, straight down onto the hip, and the slide spends the speed before the run goes on.', 'Feet first over the rock on one arm, then the whole mass drops into a low, short slide.'],
  mantle: ['Hands on the edge, chest over, press, and a foot up. Higher edges need a jump first.', 'The hands reach the edge from the ground. The arms press the body up in one slow heave, and a leg follows.'],
  wall_climb: ['A step or two up the face, then hand over hand. As soon as the edge is in reach the next hold is the ledge itself.', 'Reach does the work: few, long holds with a pause to settle the weight, and the ledge is taken as soon as a hand gets to it.'],
  ledge_ascent: ['A jump and one step on the face to catch the edge, a short hang, then pull, chest over and up.', 'Barely a jump: the edge is caught, the body swings in, and the arms haul it up in stages.'],
  ledge_descent: ['Turn round at the edge, hands down, legs lowered to a full hang, then let go and land facing out.', 'A slow turn, one knee, then the arms let the weight down. The drop left over is small, and it still lands heavily.'],
  ground_slide: ['Down onto one hip with the other leg stretched ahead, a hand trails behind, and the back leg pushes up into the run.', 'More of a plough than a glide: it starts slower, stops sooner and needs a big push to stand again.'],
  wall_dive: ['A push from the edge or the wall into a stretched dive, hands first, then a roll across one shoulder.', 'A shove off with both legs, low and long. The landing is on one knee and a fist, because that mass does not dive onto its shoulders.'],
  landing: ['Small drops are run off, straight drops sink into the knees, and high or fast ones roll across the back to spend the speed.', 'Small drops sink the knees. Bigger ones put a knee and a fist on the ground, and it takes a real push to get back up.'],
};
const howOf = (c, who) => { const t = HOW[`${c.by}/${c.variant}/${who}`] || HOW[`${c.by}/${who}`] || HOW[`${c.by}/${c.variant}`] || HOW[c.by] || ''; return typeof t === 'string' ? t : t[who === 'dreadnought' ? 1 : 0]; };
const LIMBS = { hL: 0xff5a36, hR: 0xff5a36, fL: 0xffffff, fR: 0xffffff };

// ------------------------------------------------------------------ stage
const canvas = $('view');
const gl = new THREE.WebGLRenderer({ canvas, antialias: true });
gl.setPixelRatio(Math.min(devicePixelRatio, 2));
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 0.95;
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xb8cfd2, 45, 150);
scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45;
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), f = g.createLinearGradient(0, 0, 0, 256);
  f.addColorStop(0, '#5e93a8'); f.addColorStop(0.42, '#a9c6cc'); f.addColorStop(0.52, '#c9d6d0'); f.addColorStop(1, '#c9d6d0'); g.fillStyle = f; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, toneMapped: false })));
}
scene.add(new THREE.HemisphereLight(0xdfeef2, 0x8a7a66, 1.15));
const sun = new THREE.DirectionalLight(0xfff0d8, 3.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const cam = new THREE.PerspectiveCamera(34, 1, 0.05, 700);
const orbit = new OrbitControls(cam, canvas); orbit.enableDamping = true; orbit.dampingFactor = 0.12; orbit.maxPolarAngle = 1.6; orbit.minDistance = 1; orbit.maxDistance = 90;

const pics = new THREE.TextureLoader();
const pic = (f, rgb) => { const t = pics.load(f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (rgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const STONE = new THREE.MeshStandardMaterial({ map: pic('rock.jpg', true), normalMap: pic('rock_n.jpg'), color: 0xb9b6b0, roughness: 0.95, vertexColors: true });
const SAND = new THREE.MeshStandardMaterial({ map: pic('gravel.jpg', true), normalMap: pic('gravel_n.jpg'), color: 0xaeb0ae, roughness: 1 });
const BARK = new THREE.MeshStandardMaterial({ map: pic('wood.jpg', true), normalMap: pic('wood_n.jpg'), roughness: 0.95 });
{
  const g = new THREE.CircleGeometry(170, 48); g.rotateX(-Math.PI / 2); const p = g.attributes.position, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 3.4, p.getZ(i) / 3.4);
  const m = new THREE.Mesh(g, SAND); m.receiveShadow = true; scene.add(m);
}
const wob = (x, y, z) => Math.sin(x * 1.7 + y * 2.3 + 1.1) * Math.sin(z * 1.9 - y * 1.3 + 0.4) * 0.6 + Math.sin(x * 4.1 - z * 3.7 + y * 3.1) * 0.4;

/** A rock (or a plain stone wall) from the very functions the hands and feet were fitted to, so contacts sit on it. */
function rock(b, props, T, w, row) {
  const a = props.rough || 0, s = props.seed || 0, k = 0.42;
  let [z0, z1] = b.z; const [y0, y1] = b.y;
  if (!b.over && z0 === 0) z1 += 5;
  if (!b.over && z1 === 0) z0 -= 5;
  const D = z1 - z0, W = w, nx = 26, ny = Math.min(40, Math.max(6, Math.round((y1 - y0) * 16))), nz = Math.min(60, Math.max(4, Math.round(D * 14)));
  const g = new THREE.BoxGeometry(W, y1 - y0, D, nx, ny, nz).toNonIndexed(), p = g.attributes.position, uv = g.attributes.uv, nor = g.attributes.normal, col = new Float32Array(p.count * 3);
  const natural = a > 0;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i) + (y0 + y1) / 2, z = p.getZ(i) + (z0 + z1) / 2;
    const up = (y - y0) / (y1 - y0), ex = x, ez = z;
    const far = natural && !(row && !b.over) ? THREE.MathUtils.smoothstep(Math.abs(x), 0.30, W / 2) : 0;                 // (outside the part anyone touches it is freer)
    const face = -a * (0.5 + 0.5 * Math.sin(ex * 9 + s) * Math.cos(y * 7 + 1.7 * s));
    const front = Math.max(0, 1 - (z - z0) / Math.min(0.3, D / 2)), back = Math.max(0, 1 - (z1 - z) / Math.min(0.3, D / 2));
    y += Math.max(0, up * 2 - 1) * a * (0.6 * Math.sin(ex / k * 2.1 + s) + 0.4 * Math.sin(ez / k * 2.7 + 1.3 * s + 0.6));
    if (z0 === 0 || b.over) z += face * front; if (z1 === 0 || b.over) z -= face * back;
    if (natural) {
      const n = wob(x * 3 + s, y * 3, z * 3);
      y -= up * far * (0.16 * Math.min(1, y1) + 0.10 * n); z += (front - back) * far * (0.10 + 0.08 * n);
      x += Math.sign(x) * far * (0.10 * (1 - up) + 0.09 * n);
    }
    p.setXYZ(i, x * T, y * T, z * T);
    const n = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))], S = natural ? 2.4 : 3.6;
    if (n[1] > 0.5) uv.setXY(i, x * T / S, z * T / S); else if (n[0] > 0.5) uv.setXY(i, z * T / S, y * T / S); else uv.setXY(i, x * T / S, y * T / S);
    const tone = (0.72 + 0.28 * THREE.MathUtils.smoothstep(y * T, 0, 0.7)) * (0.94 + 0.06 * wob(x * 5, y * 5, z * 5)); col[i * 3] = tone; col[i * 3 + 1] = tone * 0.98; col[i * 3 + 2] = tone * 0.94;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(natural ? toCreasedNormals(g, 0.75) : g, STONE); if (!natural) g.computeVertexNormals();
  m.castShadow = m.receiveShadow = true; return m;
}
function beam(x0, x1, y, z, r) {
  const g = new THREE.CylinderGeometry(r, r * 1.04, Math.abs(x1 - x0), 14, 1), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * Math.abs(x1 - x0) / 1.2, u.getX(i) * 2);
  g.rotateZ(Math.PI / 2); const m = new THREE.Mesh(g, BARK); m.position.set((x0 + x1) / 2, y, z); m.castShadow = m.receiveShadow = true; return m;
}
function post(x, z, h, r) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, h, 10), BARK); m.position.set(x, h / 2, z); m.castShadow = m.receiveShadow = true; return m; }
function course(clip, T, w, row) {
  const G = new THREE.Group();
  for (const b of clip.boxes) {
    const W = Math.min(b.w || 1.1, w / T);
    if (b.kind === 'trunk') {
      const h = b.y[1] - b.y[0], d = b.z[1] - b.z[0], r = Math.min(h, d) / 2 * T, X = W * T * 0.5, z = (b.z[0] + b.z[1]) / 2 * T;
      G.add(beam(-X, X, b.y[0] * T + r, z, r)); for (const s of [-1, 1]) G.add(post(s * X * 0.94, z, b.y[0] * T + r * 2.4, r * 0.8));
    } else if (b.kind === 'fence') {
      const r = Math.min(0.09, (b.z[1] - b.z[0]) / 2) * T * 0.8, X = W * T * 0.5, z = (b.z[0] + b.z[1]) / 2 * T, H = b.y[1] * T;
      if (b.z[1] - b.z[0] > 0.12) { G.add(rock({ ...b, kind: 'rock' }, clip.props, T, W)); continue; }
      G.add(beam(-X, X, H - r, z, r), beam(-X, X, H * 0.45, z, r * 0.8)); for (const q of [-0.92, 0, 0.92]) G.add(post(X * q, z, H - r * 0.4, r * 1.05));
    } else G.add(rock(b, clip.props, T, row && !b.over ? w / T : W, row));
  }
  // a staff with a band for every metre, so sizes can be read
  const top = Math.max(1, ...clip.boxes.map((b) => b.y[1] * T)), n = Math.ceil(top + 0.3), x = (Math.min(clip.boxes[0]?.w || 1.1, w / T) * T / 2 + 0.35 + 0.05 * T);
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf4f1e6 : 0xd6492a, roughness: 0.8 })); m.position.set(x, i + 0.5, -0.1); m.castShadow = true; G.add(m); }
  return G;
}
for (let i = 0; i < 22; i++) {                                                                       // (rocks round the yard)
  const a = i * 2.399 + 0.4, d = 50 + (i * 37 % 45), T = 3 + (i * 13 % 8), m = rock({ z: [-0.5, 0.5], y: [-0.1, 0.5 + (i * 7 % 5) / 8], over: true }, { rough: 0.10, seed: i }, T, 1.5);
  m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); m.rotation.y = i; m.castShadow = false; scene.add(m);
}

// ------------------------------------------------------------------ fighters
const F = {};
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const got = {};
async function grab(url, total) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url} did not load`);
  const parts = [], rd = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; got[url] = Math.min(n, total); progress(); }
  got[url] = total; progress(); const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out.buffer;
}
let need = 1; const progress = () => { $('bar').value = Object.values(got).reduce((a, b) => a + b, 0) / need; };
async function fighter(who, sizes) {
  const [mesh, bin, meta] = await Promise.all([grab(`${who}.glb`, sizes[0]), grab(`${who}.bin`, sizes[1]), fetch(`${who}.json`).then((r) => r.json())]);
  const g = await loader.parseAsync(mesh, ''), root = g.scene, bones = {};
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o.isBone || o.type === 'Object3D') { const n = o.name.split(':').pop().replace('mixamorig', ''); if (!bones[n] || o.isBone) bones[n] = o; }
    if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }
  });
  const list = meta.bones.map((n) => bones[n]), hips = list[meta.bones.indexOf('Hips')], B = list.length;
  if (list.some((b) => !b)) throw new Error(`${who}: bones missing`);
  const above = hips.parent.matrixWorld.clone().invert(), Q = new Int16Array(bin, 0, meta.frames * B * 4), P = new Float32Array(bin, meta.frames * B * 8, meta.frames * 3);
  const T = meta.tall, body = new THREE.Group(); root.scale.setScalar(T * meta.scale); body.add(root); body.visible = false; scene.add(body);
  for (const c of meta.clips) { c.by ??= c.move; c.pre = cycle(c, -1); c.post = cycle(c, 1); }
  function cycle(c, dir) {                                                                           // the run's own period at either end, to run on beyond the clip
    const e = dir > 0 ? c.at + c.n - 1 : c.at; let best = [1e9, 0];
    for (let p = 6; p < Math.min(48, c.n - 4); p++) {
      const f = e - dir * p; let d = 0;
      for (let b = 0; b < B; b++) { let s = 0; for (let k = 0; k < 4; k++) s += Q[(e * B + b) * 4 + k] * Q[(f * B + b) * 4 + k]; d += 1 - Math.abs(s) / 32767 ** 2; }
      if (d / B < best[0]) best = [d / B, p];
    }
    const [d, p] = best, dz = (P[e * 3 + 2] - P[(e - dir * p) * 3 + 2]) * dir;
    return d < 0.004 && dz / p > 0.004 ? { p, dz } : null;
  }
  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), v = new THREE.Vector3();
  const at = (c, f) => {                                                                             // frame -> [row, forward shift]
    if (f < 0) { if (!c.pre) return [c.at, 0]; const { p, dz } = c.pre, k = Math.ceil(-f / p); return [c.at + f + k * p, -k * dz]; }
    if (f > c.n - 1) { if (!c.post) return [c.at + c.n - 1, 0]; const { p, dz } = c.post, k = Math.ceil((f - c.n + 1) / p); return [c.at + f - k * p, k * dz]; }
    return [c.at + f, 0];
  };
  const hip = (c, f, out) => { const [r, z] = at(c, f); return out.set(P[r * 3], P[r * 3 + 1], P[r * 3 + 2] + z); };
  const h0 = new THREE.Vector3(), h1 = new THREE.Vector3();
  function pose(c, t) {
    const x = t * meta.fps, f = Math.floor(x), u = x - f, a = at(c, f)[0], b = at(c, f + 1)[0];
    for (let i = 0; i < B; i++) {
      const A = (a * B + i) * 4, C = (b * B + i) * 4;
      q0.set(Q[A], Q[A + 1], Q[A + 2], Q[A + 3]).normalize(); q1.set(Q[C], Q[C + 1], Q[C + 2], Q[C + 3]).normalize(); list[i].quaternion.slerpQuaternions(q0, q1, u);
    }
    hip(c, f, h0); hip(c, f + 1, h1); h0.lerp(h1, u); hips.position.copy(v.copy(h0).divideScalar(meta.scale)).applyMatrix4(above);
    return h0;
  }
  return F[who] = { who, T, meta, body, pose, P };
}

// ------------------------------------------------------------------ state, lanes
const S = { who: 'toaku', move: 'short_vault', variant: 0, speed: 1, play: true, t: 0, cam: 'side', holds: true };
let lanes = [], span = [0, 1], yard = new THREE.Group(); scene.add(yard);
const marks = new THREE.Group(); scene.add(marks);
const disc = new THREE.CircleGeometry(1, 20);
const clipsOf = (who, move) => F[who].meta.clips.filter((c) => c.move === move);
function lay(keep) {
  yard.traverse((o) => o.geometry && o.geometry.dispose()); yard.clear(); marks.clear(); $('tags').replaceChildren();
  const all = S.who === 'all', folk = all ? ORDER : [S.who]; let x = 0; lanes = [];
  for (const w of ORDER) F[w].body.visible = folk.includes(w);
  for (const w of folk) {
    const f = F[w], list = clipsOf(w, S.move), c = pickVariant(w, list), half = (all ? 0.55 : 0.95) * Math.max(f.T, all ? 2.3 : 0) * 0.92;
    x += half; const lane = { f, c, x, key: c.marks[Math.min(1, c.marks.length - 1)][0] }; x += half + (all && c.boxes[0]?.over !== false ? 0.55 : 0); lanes.push(lane);
    const g = course(c, f.T, half * 2, all); yard.add(g); lane.g = g;
    lane.dots = c.contacts.map((k) => { const m = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: LIMBS[k.limb], transparent: true, opacity: 0.85, depthTest: false })); m.renderOrder = 5; m.scale.setScalar(0.035 * f.T); m.visible = false; marks.add(m); return m; });
    const pts = []; for (let i = 0; i < c.n; i++) { const r = (c.at + i) * 3; pts.push(new THREE.Vector3(f.P[r], f.P[r + 1], f.P[r + 2]).multiplyScalar(f.T)); }
    const zAt = (t) => f.P[(c.at + Math.max(0, Math.min(c.n - 1, Math.round(t * 30)))) * 3 + 2]; lane.rides = c.contacts.map((k) => Math.abs(zAt(k.t1) - zAt(k.t0)) > 0.25);   // (a foot or hand that slides along has no fixed mark)
    lane.path = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xd6492a, transparent: true, opacity: 0.7 })); marks.add(lane.path);
    if (all) { const s = document.createElement('span'); s.textContent = `${FOLK[w].name}${S.move === 'same' ? `: ${NAMES[c.kind === 'hurdle' && w === 'dreadnought' ? 'stride' : c.kind] || NAMES[c.by]}` : ''}`; $('tags').append(s); lane.tag = s; }
  }
  const mid = x / 2; for (const l of lanes) { l.x = -(mid - l.x); l.f.body.position.x = l.x; l.g.position.x = l.x; l.path.position.x = l.x; l.c.contacts.forEach((k, i) => l.dots[i].position.set(l.x + k.at[0] * l.f.T, k.at[1] * l.f.T, k.at[2] * l.f.T)); }
  // everyone meets the obstacle at the same moment
  const key = Math.max(...lanes.map((l) => l.key)); for (const l of lanes) l.off = key - l.key;
  const first = Math.min(...lanes.map((l) => l.off)), end = Math.max(...lanes.map((l) => l.off + l.c.n / 30));
  span = [all ? Math.max(first, key - 1.3) : first, end + 0.15];
  if (!keep) S.t = span[0];
  const T = Math.max(...lanes.map((l) => l.f.T)); sun.shadow.camera.left = sun.shadow.camera.bottom = -T * 3.4 - x / 2; sun.shadow.camera.right = sun.shadow.camera.top = T * 3.4 + x / 2; sun.shadow.camera.far = 90; sun.shadow.camera.updateProjectionMatrix();
  texts(); place(true);
}
const pickVariant = (w, list) => list[Math.min(S.variant, list.length - 1)];
const NAMES = { short_vault: 'short vault', wide_vault: 'long vault', mantle: 'mantle', ledge_ascent: 'ledge catch', wall_climb: 'wall climb', hurdle: 'hurdle', stride: 'strides over', speed: 'one-hand vault', step: 'step vault', kong: 'long vault', over: 'climbs over' };

// ------------------------------------------------------------------ camera
const VIEWS = { side: ['Side', -1, 0.16, 0.02], quarter: ['Front corner', -0.72, 0.30, 0.78], back: ['Behind', -0.72, 0.34, -0.8], other: ['Far side', 1, 0.2, 0.15] };
const aim = new THREE.Vector3(), want = new THREE.Vector3(), tmp = new THREE.Vector3();
function look() {
  let z = 0, y = 0; for (const l of lanes) { z += l.h.z * l.f.T; y = Math.max(y, l.h.y * l.f.T); } z /= lanes.length;
  const T = Math.max(...lanes.map((l) => l.f.T)); want.set(S.who === 'all' ? (lanes[0].x + lanes.at(-1).x) / 2 - 0.12 * (lanes.at(-1).x - lanes[0].x) : 0, S.who === 'all' ? y * 0.62 : y * 0.8 + 0.08 * T, z);
}
/** Everything a fighter takes up at a moment, from the point looked at: head to feet, elbow to elbow. */
function* takes() { for (const l of lanes) for (const y of [-Math.min(l.h.y, 0.56), 0.56]) for (const x of [-0.3, 0.3]) yield tmp2.set(l.x + x * l.f.T, (l.h.y + y) * l.f.T, l.h.z * l.f.T).sub(want); }
const tmp2 = new THREE.Vector3(), slide = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), D = new THREE.Vector3();
/** How far off, and how far to the side, the camera has to be for nobody to leave the picture at any moment of the move. */
function fit() {
  const all = S.who === 'all', [, x, y, z] = VIEWS[S.cam]; D.set(x, all ? Math.max(y, 0.3) : y, all && S.cam === 'side' ? 0.35 : z).normalize(); R.crossVectors(tmp.set(0, 1, 0), D).normalize(); U.crossVectors(D, R);
  const v = Math.tan(cam.fov * Math.PI / 360), ky = v * 0.86, kx = v * cam.aspect * 0.92, m = [-1e9, -1e9, -1e9, -1e9], t0 = S.t;
  for (let i = 0; i <= 24; i++) {
    S.t = span[0] + (span[1] - span[0]) * i / 24; tick(0); look();
    for (const p of takes()) { const a = p.dot(D), r = p.dot(R), u = p.dot(U); m[0] = Math.max(m[0], a + r / kx); m[1] = Math.max(m[1], a - r / kx); m[2] = Math.max(m[2], a + u / ky); m[3] = Math.max(m[3], a - u / ky); }
  }
  S.t = t0; tick(0); slide.copy(R).multiplyScalar((m[0] - m[1]) / 2 * kx).addScaledVector(U, (m[2] - m[3]) / 2 * ky);
  return Math.max((m[0] + m[1]) / 2, (m[2] + m[3]) / 2, all ? 0 : 3.4 * lanes[0].f.T);
}
function place(hard) {
  tick(0); look(); aim.copy(want); if (!hard) return;
  const d = fit(); look(); aim.copy(want);
  orbit.target.copy(aim).add(slide); cam.position.copy(orbit.target).addScaledVector(D, d); if (cam.position.y < 0.3) cam.position.y = 0.3; orbit.update();
}
function follow(dt) {
  look(); const k = dt > 0 ? 1 - Math.exp(-dt * 9) : 1; tmp.copy(want).sub(aim); if (tmp.length() > 6) tmp.multiplyScalar(1); else { tmp.z *= 1 - Math.exp(-dt * 30); tmp.y *= k; tmp.x *= k; }
  aim.add(tmp); orbit.target.add(tmp); cam.position.add(tmp);
  sun.position.copy(aim).add(tmp.set(-16, 26, -9)); sun.target.position.copy(aim);
}

// ------------------------------------------------------------------ the clock
function tick(dt) {
  if (dt && S.play) { S.t += dt * S.speed; if (S.t > span[1]) { S.t = span[0]; for (const l of lanes) l.h = null; jump = true; } }
  for (const l of lanes) {
    const t = S.t - l.off; l.t = t; l.h = l.f.pose(l.c, t).clone();
    l.path.visible = S.holds; l.c.contacts.forEach((k, i) => { l.dots[i].visible = S.holds && !l.rides[i] && t >= k.t0 - 0.01 && t <= Math.max(k.t1, k.t0 + 0.08); l.dots[i].quaternion.copy(cam.quaternion); });
  }
}
let jump = false, last = 0, dirty = true;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (now - last) / 1000); last = now;
  tick(dt); if (jump) { jump = false; look(); tmp.copy(want).sub(aim); aim.add(tmp); orbit.target.add(tmp); cam.position.add(tmp); } else follow(dt);
  orbit.update(); gl.render(scene, cam);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const put = [];
  for (const l of lanes) if (l.tag) {                                                                  // a name over each head, gone when the head is out of the picture
    tmp.set(l.x, (l.h.y + 0.60) * l.f.T, l.h.z * l.f.T).project(cam); const e = l.tag, cx = (tmp.x * 0.5 + 0.5) * w, out = tmp.z > 1 || cx < 0 || cx > w || tmp.y < -1 || tmp.y > 1.05; if (e.hidden !== out) e.hidden = out; if (out) continue;
    const tw = e.offsetWidth, th = e.offsetHeight + 2, x = Math.max(2, Math.min(w - tw - 2, cx - tw / 2)); let y = (0.5 - tmp.y * 0.5) * h - th - 2;
    for (const p of [...put].sort((a, b) => b.y - a.y)) if (x < p.x + p.w && x + tw > p.x && y < p.y + th && y + th > p.y) y = p.y - th;
    y = Math.max(2, y); put.push({ x, y, w: tw }); e.style.transform = `translate(${x}px,${y}px)`;
  }
  if (!dragging) $('scrub').value = (S.t - span[0]) / (span[1] - span[0]) * 1000;
  const l = lanes[0], ph = [...l.c.marks].reverse().find((m) => l.t >= m[0] - 0.02), say = S.who === 'all' ? l.c.label : ph ? ph[1] : 'running in'; if ($('phase').textContent !== say) $('phase').textContent = say;
}

// ------------------------------------------------------------------ the controls
const btn = (label, on, go, small) => { const b = document.createElement('button'); b.textContent = label; if (small) { const s = document.createElement('small'); s.textContent = small; b.append(s); } if (on !== null) b.setAttribute('aria-pressed', on); b.onclick = go; return b; };
function draw() {
  $('who').replaceChildren(...['toaku', 'tahu', 'tonua', 'dreadnought'].map((w) => btn(FOLK[w].name, S.who === w, () => { const was = S.who === 'all'; S.who = w; S.variant = 0; if (was) S.cam = 'side'; redo(); }, FOLK[w].size)), btn('All four together', S.who === 'all', () => { S.who = 'all'; S.cam = facing(); redo(); }));
  const any = F.toaku.meta.clips, seen = [...new Map(any.map((c) => [c.move, c.label]))];
  $('moves').replaceChildren(...seen.map(([m, label]) => btn(label, S.move === m, () => { S.move = m; S.variant = 0; if (m === 'same') S.who = 'all'; if (S.who === 'all') S.cam = facing(); redo(); })));
  const w = S.who === 'all' ? 'toaku' : S.who; $('variants').replaceChildren(...clipsOf(w, S.move).map((c, i) => btn(c.variant, S.variant === i, () => { S.variant = i; if (S.who === 'all') S.cam = facing(); redo(); })));
  $('speeds').replaceChildren(...[[1, 'Full'], [0.5, 'Half'], [0.2, 'Slow']].map(([v, n]) => btn(n, S.speed === v, () => { S.speed = v; draw(); })));
  $('cams').replaceChildren(...Object.entries(VIEWS).map(([k, v]) => btn(v[0], S.cam === k, () => { S.cam = k; draw(); place(true); })), btn('Contacts', S.holds, () => { S.holds = !S.holds; draw(); }));
  $('play').innerHTML = S.play ? '<svg viewBox="0 0 24 24"><path d="M5 3h5v18H5zM14 3h5v18h-5z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M5 2l16 10L5 22z"/></svg>'; $('play').setAttribute('aria-label', S.play ? 'Pause' : 'Play');
}
function texts() {
  const l = lanes[0], c = l.c;
  $('ticks').replaceChildren(...(S.who === 'all' ? [] : c.marks).map(([t]) => { const i = document.createElement('i'); i.style.left = `calc(8px + (100% - 16px) * ${(t + l.off - span[0]) / (span[1] - span[0])})`; return i; }));
  if (S.who === 'all') {
    $('how').textContent = S.move === 'same' ? 'The same obstacle, in real metres. Each fighter measures it against their own height and reach and answers with the move that fits.' : 'Each on an obstacle of the same relative size, timed to meet it together. The smaller the body, the quicker the contact.';
    $('size').textContent = 'The red and white staff has one band per metre.'; return;
  }
  $('how').textContent = `${howOf(c, l.f.who)} ${FOLK[l.f.who].style}`;
  const T = l.f.T, b = c.boxes[0], m = (v) => `${(v * T).toFixed(1)} m`, dur = `${(c.n / 30).toFixed(1)} s with the run-up`;
  $('size').textContent = !b ? dur : b.kind === 'trunk' ? `${m(b.y[0])} clear under the trunk. ${dur}.` : `${m(b.y[1])} high${b.over ? `, ${m(b.z[1] - b.z[0])} across` : ''}, ${Math.round(b.y[1] * 100)}% of their height. ${dur}.`;
}
const facing = () => (S.who === 'all' ? (clipsOf('toaku', S.move)[S.variant]?.boxes.some((b) => !b.over && b.z[0] === 0 && b.kind !== 'trunk') ? 'back' : 'quarter') : 'side');
function redo() { draw(); lay(); }
let dragging = false;
$('scrub').oninput = (e) => { S.t = span[0] + e.target.value / 1000 * (span[1] - span[0]); if (S.play) { S.play = false; draw(); } };
$('scrub').onpointerdown = () => { dragging = true; }; addEventListener('pointerup', () => { dragging = false; });
$('play').onclick = () => { S.play = !S.play; draw(); };
addEventListener('keydown', (e) => {
  if (e.target.id === 'scrub') return;
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('play').click(); }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { S.play = false; S.t = Math.max(span[0], Math.min(span[1], S.t + (e.key === 'ArrowRight' ? 1 : -1) / 30)); draw(); }
});
const size = () => { const r = $('stage').getBoundingClientRect(); if (!r.width || !r.height) return; gl.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); };
const watch = new ResizeObserver(() => { size(); if (lanes.length) place(true); }); watch.observe($('stage'));
try {
  const sizes = await fetch('sizes.json').then((r) => r.json()); need = Object.values(sizes).flat().reduce((a, b) => a + b, 0);
  await Promise.all(ORDER.map((w) => fighter(w, sizes[w])));
  size(); draw(); lay(); $('wait').hidden = true; window.PARKOUR = { S, F, cam, redo, draw, place, span: () => span, lanes: () => lanes, ready: true }; requestAnimationFrame(frame);
} catch (e) { $('waitText').textContent = `This did not load: ${e.message}. Reload the page to try again.`; $('bar').remove(); console.error(e); }
