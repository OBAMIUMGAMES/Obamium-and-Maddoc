/**
 * The traversal course as a page: the game's own fighters, controller, ground and clips on course.js's lanes.
 * Runs by itself lane by lane, or is played (stick, keys, touch). `window.course` is what shots.cjs drives.
 */
import * as THREE from 'three';
import { CONFIG } from '../../../src/js/config.js';
import { loadCharacterTemplate, buildCharacterInstance } from '../../../src/js/characterModel.js';
import { Toaku } from '../../../src/js/toaku.js';
import { SuperTahu } from '../../../src/js/tahu.js';
import { Dreadnought } from '../../../src/js/dreadnought.js';
import { Traverser } from '../../../src/js/traversal/traverser.js';
import { parseTraversal } from '../../../src/js/traversal/clips.js';
import { parseKit } from '../../../src/js/world/propsData.js';
import { buildCourse, Runner, LANE } from './course.js';
import { DemoTonua, tonuaConfig } from './tonua.js';
import { createFx } from '../../../src/js/fx.js';

const DT = 1 / 60, noop = () => {}, quiet = () => new Proxy({}, { get: () => noop });
const KIND = { toaku: Toaku, tahu: SuperTahu, dreadnought: Dreadnought, tonua: DemoTonua };
const q = new URLSearchParams(location.search), shots = q.has('shots');
// (in the offline app the files come as scripts: build.mjs --offline)
const bytes = async (u) => (window.__file ? window.__file(u) : new Uint8Array(await (await fetch(u)).arrayBuffer()));
const el = (id) => document.getElementById(id);

const renderer = new THREE.WebGLRenderer({ canvas: el('view'), antialias: true, preserveDrawingBuffer: shots });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xb9cbd3); scene.fog = new THREE.Fog(0xb9cbd3, 45, 110);
const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 300);
const sun = new THREE.DirectionalLight(0xfff0dc, 3.1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 13, bottom: -9, near: 1, far: 60 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target, new THREE.HemisphereLight(0xdceaf2, 0x8a7d6a, 1.25));

// the game's own dust, cracks and rings; a landing's shake and the moment everything holds
const fx = createFx(scene, cam, document.createElement('div')); let hold = 0, shaken = 0;

/** The ground: worn paving with a mark every metre and a stronger one every five, so distances are read off it. */
function paving() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#a39a89'; x.fillRect(0, 0, 512, 512);
  let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${rnd() > 0.5 ? '60,52,42' : '222,214,198'},${0.05 + rnd() * 0.08})`; const s = 2 + rnd() * 9; x.beginPath(); x.ellipse(rnd() * 512, rnd() * 512, s, s * 0.6, rnd() * 3, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(70,62,52,.35)'; x.lineWidth = 1.5; for (let i = 0; i <= 5; i++) { const p = i * 102.4; x.beginPath(); x.moveTo(p, 0); x.lineTo(p, 512); x.moveTo(0, p); x.lineTo(512, p); x.stroke(); }
  x.strokeStyle = 'rgba(60,52,44,.75)'; x.lineWidth = 4; x.strokeRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const floorMat = new THREE.MeshStandardMaterial({ map: paving(), roughness: 0.95 });
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8b8a86, roughness: 0.92, flatShading: false }), woodMat = new THREE.MeshStandardMaterial({ color: 0x8a6544, roughness: 0.85 }), rockMat = new THREE.MeshStandardMaterial({ color: 0x7e7a72, roughness: 0.95 });

const env = (() => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){vec3 c=mix(vec3(.75,.72,.66),vec3(.5,.66,.82),smoothstep(0.,.8,p.y));c=mix(c,vec3(.42,.37,.3),smoothstep(0.,-.3,p.y));gl_FragColor=vec4(c,1.);}' }))); return new THREE.PMREMGenerator(renderer).fromScene(s).texture; })();

const shown = {};
let kits = null, course = null, drawn = new THREE.Group(), fighter = null, tr = null, runner = null, lane = null, frame = 0;
scene.add(drawn);
const tpl = {}, lib = {};
async function need(kind) {
  kits = kits || Object.fromEntries(await Promise.all([['flora', 'flora'], ['scan', 'scan_rocks'], ['cliffs', 'cliffs']].map(async ([k, n]) => [k, parseKit(await bytes(`kits/${n}.glb`))])));
  if (tpl[kind]) return;
  const [m, l] = await Promise.all([bytes(`models/${kind}.glb`), bytes(`models/traversal/${kind}.glb`)]);
  tpl[kind] = await loadCharacterTemplate(m, kind === 'tonua' ? tonuaConfig : CONFIG[kind], { envMap: env, maxAnisotropy: 4, ...(kind === 'dreadnought' ? { weapons: [CONFIG.weapons.greatsword] } : {}) });
  lib[kind] = await parseTraversal(l);
}
function meshes() {
  scene.remove(drawn); drawn.traverse((o) => o.geometry && o.geometry.dispose()); drawn = new THREE.Group();
  const n = course.lanes.length, w = n * LANE + 40, f = new THREE.PlaneGeometry(w, 120); f.rotateX(-Math.PI / 2);
  const uv = f.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 5, uv.getY(i) * 24);
  const floor = new THREE.Mesh(f, floorMat); floor.position.set((n - 1) * LANE / 2, 0, -20); floor.receiveShadow = true; drawn.add(floor);
  for (const d of course.drawn) for (const p of d.parts) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.position, 3)); if (p.normal) g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3)); g.setIndex(new THREE.BufferAttribute(p.index, 1)); if (!p.normal) g.computeVertexNormals();
    const o = new THREE.Mesh(g, d.wood || p.material === 'scanbark' ? woodMat : p.material === 'stone' ? stoneMat : rockMat);
    o.position.set(d.x, d.y, d.z); o.rotation.y = d.yaw; o.scale.setScalar(d.s); o.castShadow = o.receiveShadow = true; drawn.add(o);
  }
  scene.add(drawn);
}
let world = null;
/** Fighter `kind` at the start of lane `id`. */
async function put(kind, id) {
  await need(kind);
  const c = kind === 'tonua' ? tonuaConfig : CONFIG[kind];
  if (!course || course.H !== c.height) { course = buildCourse(kits, c.height); course.H = c.height; meshes(); }
  if (fighter) scene.remove(fighter.root);
  fx.clear(); hold = shaken = 0;
  lane = course.lanes.find((l) => l.id === id) || course.lanes[0];
  fighter = new KIND[kind](c, buildCharacterInstance(tpl[kind], kind));
  fighter.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  scene.add(fighter.root);
  const g = course.ground;
  world = { cfg: CONFIG, map: { ground: g, snapDown: CONFIG.matanui.ground.snapDown, groundHeight: (x, z, y) => g.height(x, z, y), sameLevel: () => true, surfaceAt: () => 'stone', resolve: (...a) => g.resolve(...a) }, fx, audio: quiet(), shake: (a) => { shaken = Math.min(1.2, Math.max(shaken, a)); }, hitStop: (t) => { hold = Math.max(hold, t); }, onPlayerHurt: noop, onPlayerDead: noop, onCombo: noop, cinematic: () => false, enemies: [] };
  tr = new Traverser(fighter, lib[kind], { cfg: CONFIG.traversal, routes: null, kind }); fighter.trav = tr; tr.explore = true;
  // (his ways over a thing go on in their turn from one go at a lane to the next; `turn`: that one, for the pictures)
  tr.turns = window.course.turn === undefined ? shown[kind] ||= {} : new Proxy({}, { get: () => window.course.turn });
  fighter.pos.set(lane.x, lane.y, lane.z); fighter.groundY = lane.y; fighter.onGround = true; fighter.facing = lane.facing;
  runner = new Runner(lane, fighter, tr); frame = 0;
  for (let i = 0; i < 20; i++) { g.dt = DT; fighter.update(DT, { moveX: 0, moveY: 0 }, lane.facing - Math.PI, world); }
  runner = new Runner(lane, fighter, tr);
  fighter.hp = fighter.maxHp;
}
/** One frame of the game. `input` null: the lane's run. */
function step(input = null, camYaw = null) {
  const dt = DT * (hold > 0 ? CONFIG.feel.hitStopScale : 1); hold = Math.max(0, hold - DT); shaken = Math.max(0, shaken - DT * 2.5);
  fx.update(dt); course.ground.dt = dt;
  const i = input || (runner && runner.step(dt)) || { moveX: 0, moveY: 0 };
  fighter.update(dt, i, camYaw === null ? lane.facing - Math.PI : camYaw, world);
  frame++;
  return !!(runner && runner.done);
}
/** The camera `side` rad round from behind him (PI/2: from his left), `dist` x his height off. */
const look = new THREE.Vector3();
function view(side = Math.PI / 2, dist = 3.1, up = 0.28, at = null) {
  const H = fighter.height, t = at || look.set(fighter.pos.x, fighter.pos.y + H * 0.5, fighter.pos.z), a = side;
  cam.position.set(t.x + Math.sin(a) * dist * H * 1, t.y + up * H, t.z + Math.cos(a) * dist * H);
  if (shaken > 0 && !shots) { const k = shaken * shaken * 0.6 * H / 3.6; cam.position.x += (Math.random() - 0.5) * k; cam.position.y += (Math.random() - 0.5) * k; cam.position.z += (Math.random() - 0.5) * k; }
  cam.lookAt(t); sun.target.position.copy(t); sun.position.set(t.x + 9, t.y + 17, t.z + 9); sun.target.updateMatrixWorld();
}
const size = (w, h, r = 1) => { renderer.setPixelRatio(r); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
const draw = () => renderer.render(scene, cam);
window.course = { put, step, view, draw, size, THREE, scene, cam, get f() { return fighter; }, get tr() { return tr; }, get runner() { return runner; }, get course() { return course; }, get lane() { return lane; }, ready: false };

if (shots) { document.body.classList.add('shots'); window.course.ready = true; } else import('./play.js').then((m) => m.start(window.course));
