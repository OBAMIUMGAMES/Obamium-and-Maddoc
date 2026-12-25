// The traversal controller's test bench (src/js/traversal/): a real Fighter body (fighters.js physics) with the
// fighter's own size, his baked traversal metadata read from the committed library (assets/models/traversal/<id>.glb:
// the clips' durations, events and root curves - the numbers the controller places the body by), clips without
// tracks (no skeleton is posed: only the body's motion is under test), and a synthetic ground (tests/unit/world).
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { CONFIG } from '../../../src/js/config.js';
import { Fighter } from '../../../src/js/fighters.js';
import { Ground } from '../../../src/js/world/ground.js';
import { Traverser } from '../../../src/js/traversal/traverser.js';
import { makeWorld } from '../world/fixture.mjs';

export { makeWorld };
/** One frame at the game's rate. */
export const DT = 1 / 60;
const noop = () => {};
const quiet = () => new Proxy({}, { get: () => noop });

/**
 * A fighter's traversal metadata, read from the JSON chunk of his committed library (the GLB's root extras: what
 * GLTFLoader hands the game as `gltf.userData.traversal`). A fresh copy every call.
 * @param {'toaku'|'tahu'|'dreadnought'} id
 */
export function traversalMeta(id) {
  const buf = readFileSync(new URL(`../../../assets/models/traversal/${id}.glb`, import.meta.url));
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${id}.glb is not a GLB`);
  const len = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + len).toString('utf8')).extras.traversal;
}

/** The library as clips.js parseTraversal gives it, its clips without tracks. */
export function traversalLib(id) {
  const meta = traversalMeta(id);
  const clips = {};
  for (const [n, m] of Object.entries(meta.clips)) clips[n] = new THREE.AnimationClip(n, m.duration, []);
  return { meta, clips };
}

function fakeAction() {
  return { enabled: false, time: 0, timeScale: 1, clampWhenFinished: false, setLoop() { return this; }, play() { return this; }, setEffectiveWeight() { return this; } };
}

/** A fighter body of `kind`'s size (CONFIG[kind]) on the base class's physics, with what the controller reads of a ClipFighter. */
export class BenchFighter extends Fighter {
  constructor(kind) {
    const c = CONFIG[kind];
    super({ root: new THREE.Group(), j: {} }, { radius: c.radius, height: c.height, maxHp: c.maxHp });
    this.kind = kind;
    this.cfg = c;
    this.inst = { scale: c.height / c.sourceHeight, actions: {}, mixer: { clipAction: () => fakeAction() } };
    this.channels = [];
    this.weights = {};
    this.buffer = {};
    this.weapon = null;
  }
  /** A killing blow (statusDamage's last tick): down. */
  takeHit(dmg) {
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp <= 0) { this.alive = false; this.setState('dead'); }
    return true;
  }
}

/** The ground rules of a synthetic island with the game's own ground settings. */
export function groundOf(height, opts = {}) {
  const g = new Ground(makeWorld(height, opts), CONFIG.matanui.ground);
  g.dt = DT;
  return g;
}

/** The world a fighter's update sees: the map over `ground` and silent effects. */
export function worldOf(ground, extra = {}) {
  return {
    cfg: CONFIG,
    map: {
      ground, snapDown: CONFIG.matanui.ground.snapDown,
      groundHeight: (x, z, y) => ground.height(x, z, y),
      resolve: (px, pz, nx, nz, radius, y, g0, rules) => ground.resolve(px, pz, nx, nz, radius, y, g0, rules),
    },
    fx: quiet(), audio: quiet(), shake: noop, hitStop: noop, onPlayerHurt: noop, cinematic: () => false, enemies: [],
    ...extra,
  };
}

/**
 * A fighter of `kind` on `ground` at (x, z) - on the ground there, or at `y` - facing `facing`, his traversal
 * controller exploring.
 * @returns {{f:BenchFighter, tr:Traverser, world:object}}
 */
export function bench(kind, ground, at, opts = {}) {
  const f = new BenchFighter(kind);
  const world = worldOf(ground, opts.world);
  const tr = new Traverser(f, traversalLib(kind), { cfg: CONFIG.traversal, routes: opts.routes || null, kind });
  f.trav = tr;
  tr.explore = true;
  f.pos.set(at.x, at.y ?? ground.height(at.x, at.z, Infinity), at.z);
  f.groundY = ground.height(at.x, at.z, f.pos.y + 0.01);
  f.onGround = f.pos.y - f.groundY < 0.01;
  f.facing = at.facing || 0;
  return { f, tr, world };
}

/**
 * The control of one frame: the stick pushed `mag` (0..1) toward `yaw` (the game's yaw), and the buttons pressed
 * this frame (`jump`, `climb`, `vault`, `sprint`). `moveY`: the stick's raw up (a climber's up).
 */
export function control(mag = 0, yaw = 0, press = {}) {
  return { input: { moveX: 0, moveY: mag, ...press }, mag, wishYaw: yaw };
}

/**
 * Run the controller for `seconds` (60 frames a second), the same control every frame but the presses, which count on
 * the first frame only. `each(i)` after every frame; it may return true to stop early.
 * @returns {number} the frames run
 */
export function run(tr, world, seconds, mag = 0, yaw = 0, press = {}, each = null) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    tr.update(DT, control(mag, yaw, i === 0 ? press : {}), world);
    if (each && each(i)) return i + 1;
  }
  return n;
}
