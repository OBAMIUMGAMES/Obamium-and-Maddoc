/**
 * The parkour clips of the game: cut from library.py's bakes (<dir>/<fighter>.json, .bin) and put into the fighter's
 * traversal library (assets/models/traversal/<fighter>.glb) beside the clips tools/traversal/bake.mjs made, in place
 * of the ones they replace.
 *   node tools/parkour/library.mjs <dir> [toaku tahu dreadnought tonua]
 * Order: tools/traversal/bake.mjs first (it writes the whole file), then this.
 *
 * Each clip keeps the body's own motion about a ROOT the controller moves: the root's travel (metadata `rootCurve`: rig
 * units, clip seconds, z = 0 the obstacle's near face or the wall, y = 0 the ground he comes from; `yaw` where he turns
 * round) is left out of the hips' track. `contacts`: which hand or foot is planted when, and where; `steps`: how the
 * feet stand to each other through the run in and out (to join it to the run on the right foot); `events`: the moments
 * the controller needs. src/js/traversal/parkour.js plays them.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { resample, dedup, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { LimbIk } from '../../src/js/traversal/limbIk.js';

const [dir, ...who] = process.argv.slice(2);
const FPS = 20;
/** What the parkour clips replace. */
const GONE = ['TR_Vault', 'TR_Land', 'TR_LandHard', 'TR_LandRoll', 'TR_HangJump', 'TR_Mantle', 'TR_Drop', 'TR_ClimbUp', 'TR_ClimbDown', 'TR_ClimbIdle', 'TR_SlideIn', 'TR_Slide', 'TR_SlideOut', 'TR_Hang', 'TR_ShimmyR', 'TR_ShimmyL'];
const r3 = (v) => Math.round(v * 1e3) / 1e3, r4 = (v) => Math.round(v * 1e4) / 1e4;
const clamp01 = (v) => Math.max(0, Math.min(1, v)), ss = (a, b, t) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const FINGER = /Hand(Thumb|Index|Middle|Ring|Pinky)|headfront|_End$/;

/** Each clip: its events from the bake's marks, the span kept, how its root goes. */
const CUT = {
  PK_Hurdle: vault, PK_Speed: vault, PK_Step: vault, PK_Long: vault, PK_Longer: vault,
  PK_Dash: (c, m, big) => { const e = { push: m('last push'), hip: m('on the hip'), up: m('foot under him') }; e.land = e.hip; return { e, a: e.push - (big ? 0.8 : 0.6), b: e.up + (big ? 1.0 : 0.65), y: 'over' }; },
  PK_Mantle: (c, m, big) => { const e = { push: m('last push'), hands: m('hands on'), foot: m('foot on') }; e.go = e.foot + (big ? 0.75 : 0.45); return { e, a: e.push - 0.5, b: e.foot + (big ? 1.45 : 1.0), y: 'onto', top: e.foot }; },
  PK_ClimbOn: (c, m, big) => { const L = cycle(c), e = { push: m('last step'), wall: m('foot on the wall') }; return { e, a: e.push - (big ? 0.7 : 0.5), b: L.a, y: 'up' }; },
  PK_Climb: (c) => { const L = cycle(c); return { e: {}, a: L.a, b: L.a + L.T, y: 'up', loop: L }; },
  PK_Ledge: (c, m, big) => { const e = { jump: m('jump'), catch: m('catch'), pull: m('pull'), press: m('press'), foot: m('foot up') }; e.go = e.foot + (big ? 0.7 : 0.4); return { e, a: m('gather') - 0.1, b: e.foot + (big ? 1.5 : 1.0), y: 'onto', top: e.foot }; },
  PK_Down: (c, m, big) => { const e = { turn: m('turns'), hands: m('hands on the edge'), hang: m('hangs'), release: m('lets go'), land: m('lands') }; e.recovered = e.land + (big ? 0.9 : 0.5); return { e, a: e.turn - 0.35, b: e.land + (big ? 1.1 : 0.7), y: 'down', turn: [e.turn - 0.05, e.hands, 0, 1] }; },
  PK_Slide: (c, m, big) => { const e = { hip: m('on the hip'), up: m('foot under him') }; return { e, a: e.hip - (big ? 0.7 : 0.5), b: e.up + (big ? 1.0 : 0.65), y: 'flat' }; },
  PK_Dive: (c, m, big) => { const e = air(m, big ? 'throws himself out' : 'off the edge', big); return { e, a: e.takeoff - 0.2, b: e.up + (big ? 0.95 : 0.4), y: 'air' }; },
  PK_WallDive: (c, m, big) => { const e = air(m, 'throws himself out', big); e.wall = m('foot on the wall'); return { e, a: e.wall, b: e.up + (big ? 0.95 : 0.4), y: 'air', turn: [e.wall, e.takeoff + 0.05, 1, 0] }; },
  PK_Land: (c, m, big) => { const e = air(m, 'off the edge', big); return { e, a: Math.max(e.takeoff, e.land - 0.7), b: big ? e.up + 1.0 : e.land + 1.0, y: 'air' }; },
  PK_Roll: (c, m, big) => { const e = air(m, 'off the edge', big); return { e, a: Math.max(e.takeoff, e.land - 0.6), b: e.up + (big ? 0.95 : 0.4), y: 'air' }; },
};
function vault(c, m, big) { const e = { push: m('last push'), land: m('land and run') }; return { e, a: e.push - (big ? 0.85 : 0.65), b: e.land + (big ? 0.6 : 0.42), y: 'over' }; }
/** Flight events: off the ground, first touch, back in a run or on his feet. */
function air(m, off, big) {
  const e = { takeoff: m(off), land: m('touches down') ?? m('hands down') ?? m('crashes down') };
  if (big) { e.knee = m('knee and fist'); e.up = m('pushes up'); e.recovered = e.up + 0.85; } else { e.up = m('up and running') ?? e.land + 0.45; e.recovered = m('up and running') ?? e.land + 0.85; }
  return e;
}
/** The climb's cycle: from the second hold of the right hand to its third. */
function cycle(c) {
  const h = c.contacts.filter((k) => k.limb === 'hR' && k.at[1] < c.boxes[0].y[1] - 0.05), a = h[1], b = h[2];
  return { a: a.t0, T: b.t0 - a.t0, gain: b.at[1] - a.at[1] };
}

const gauss = (v, sigma) => {                                             // (its ends carried on as they go)
  const n = v.length, w = Math.ceil(sigma * 3), out = new Float64Array(n);
  const at = (i) => (i < 0 ? v[0] + (v[0] - v[Math.min(n - 1, -i)]) : i >= n ? v[n - 1] + (v[n - 1] - v[Math.max(0, 2 * (n - 1) - i)]) : v[i]);
  for (let i = 0; i < n; i++) { let s = 0, k = 0; for (let j = -w; j <= w; j++) { const g = Math.exp(-0.5 * (j / sigma) ** 2); s += g * at(i + j); k += g; } out[i] = s / k; }
  return out;
};

async function build(id) {
  const J = JSON.parse(readFileSync(`${dir}/${id}.json`, 'utf8')), bin = readFileSync(`${dir}/${id}.bin`), B = J.bones.length, F = J.frames;
  const buf = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength), Q = new Int16Array(buf, 0, F * B * 4), P = new Float32Array(buf, F * B * 8, F * 3);
  const src = 1 / J.scale, big = id === 'dreadnought', stand = J.stand;      // shares of his height -> rig units
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  await MeshoptEncoder.ready; await MeshoptDecoder.ready;
  // his skeleton at rest, for where his feet and hands are
  const model = await io.read(existsSync(`${dir}/../${id}.glb`) && id === 'tonua' ? `${dir}/../${id}.glb` : `assets/models/${id}.glb`);
  const rest = new Map(), up = new Map();
  for (const n of model.getRoot().listSkins()[0].listJoints()) rest.set(short(n.getName()), n);
  for (const [k, n] of rest) { const p = n.getParentNode(); up.set(k, p && rest.has(short(p.getName())) ? short(p.getName()) : null); }
  const bone = (f, k, out) => { const i = (f * B + k) * 4; return out.set(Q[i] / 32767, Q[i + 1] / 32767, Q[i + 2] / 32767, Q[i + 3] / 32767).normalize(); };
  const qa = new THREE.Quaternion(), va = new THREE.Vector3();
  const end = (q, hips, name) => {                                         // (rig units, the clip's frame)
    const chain = []; for (let k = name; k; k = up.get(k)) chain.unshift(k);
    const at = new THREE.Vector3(), rot = new THREE.Quaternion();
    for (const k of chain) { if (k === 'Hips') at.copy(hips); else at.add(va.fromArray(rest.get(k).getTranslation()).applyQuaternion(rot)); rot.multiply(q.get(k) || qa.identity()); }
    return at;
  };

  const file = id === 'tonua' ? `${dir}/../traversal/tonua.glb` : `assets/models/traversal/${id}.glb`;   // (he is no playable fighter: his stays with the course)
  const doc = existsSync(file) ? await io.read(file) : new Document();
  const root = doc.getRoot(), buffer = root.listBuffers()[0] || doc.createBuffer(), scene = root.listScenes()[0] || doc.createScene('traversal');
  const meta = root.getExtras().traversal || { version: 1, id, legScale: r4(J.stand / 0.53), height: r4(src), clips: {} };
  for (const a of root.listAnimations()) if (/^PK_/.test(a.getName()) || GONE.includes(a.getName())) { delete meta.clips[a.getName()]; for (const c of a.listChannels()) c.dispose(); for (const q of a.listSamplers()) q.dispose(); a.dispose(); }
  const nodes = new Map(root.listNodes().map((n) => [short(n.getName()), n]));
  const node = (k) => { if (!nodes.has(k)) { const n = doc.createNode(rest.get(k).getName()); scene.addChild(n); nodes.set(k, n); } return nodes.get(k); };
  const keep = J.bones.map((n, k) => [n, k]).filter(([n]) => !FINGER.test(n));

  /**
   * Hanging still and along the ledge, out of the pull-up's own hang (between the catch and the pull), so that nothing
   * jumps from the one to the other: the same body, breathing; and hand over hand, the free hand and the far foot
   * going ahead together while the others hold, the body's weight swinging after them.
   */
  function hanging(L, rot, hip, at, dt) {
    const i = Math.round((L.events.catch * 0.45 + L.events.pull * 0.55) / dt), [ry, rz] = at[i], H = src;
    const top = new THREE.Object3D(), bones = {};
    for (const [k, n] of rest) { const o = bones[k] = new THREE.Object3D(); o.position.fromArray(n.getTranslation()); if (rot[i].has(k)) o.quaternion.copy(rot[i].get(k)); }
    for (const [k, p] of up) (p ? bones[p] : top).add(bones[k]);
    bones.Hips.position.fromArray(hip, i * 3);
    const ik = new LimbIk({ bones }), limbs = ['hL', 'hR', 'fL', 'fR'], home = {}, q0 = keep.map(([k]) => bones[k].quaternion.clone()), h0 = bones.Hips.position.clone();
    ik.refresh(); for (const k of limbs) home[k] = ik.limbs[k].end.clone();
    const write = (name, n, T, pose, extra) => {
      const anim = doc.createAnimation(name), times = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(n).map((_, j) => j * T / (n - 1))).setBuffer(buffer);
      const put = (k, path, arr, type) => { const s = doc.createAnimationSampler().setInput(times).setOutput(doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR'); anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node(k)).setTargetPath(path).setSampler(s)); };
      const hp = new Float32Array(n * 3), qs = keep.map(() => new Float32Array(n * 4));
      for (let j = 0; j < n; j++) {
        keep.forEach(([k], b) => bones[k].quaternion.copy(q0[b])); bones.Hips.position.copy(h0);
        const to = pose(j / (n - 1));                                      // (the body moved; where hands and feet are)
        ik.refresh(); for (const k of limbs) ik.solve(k, to[k].x, to[k].y, to[k].z);
        bones.Hips.position.toArray(hp, j * 3); keep.forEach(([k], b) => bones[k].quaternion.toArray(qs[b], j * 4));
      }
      put('Hips', 'translation', hp, 'VEC3'); keep.forEach(([k], b) => put(k, 'rotation', qs[b], 'VEC4'));
      meta.clips[name] = { duration: r4(T), events: {}, rootAt: [0, r4(ry), r4(rz)], wall: 0, ledge: L.ledge, ...extra };
    };
    const E = new THREE.Euler(), Q = new THREE.Quaternion(), roll = (k, x, y, z) => bones[k].quaternion.premultiply(Q.setFromEuler(E.set(x, y, z)));
    const wave = (p) => Math.sin(2 * Math.PI * p), Tb = big ? 3.4 : 2.6;
    write('TR_Hang', 25, Tb, (p) => { bones.Hips.position.y += 0.004 * H * wave(p); bones.Hips.position.x += 0.005 * H * wave(p + 0.2); roll('Hips', 0, 0, 0.012 * wave(p + 0.2)); return home; }, { mode: 'pose' });
    // along it: one hold a cycle for each hand
    const T = big ? 1.5 : id === 'tonua' ? 0.8 : 1.1, step = (big ? 0.3 : 0.32) * H, FREE = 0.36, ease = (k) => k * k * (3 - 2 * k), lift = Math.sin;
    for (const [name, dir] of [['TR_ShimmyR', -1], ['TR_ShimmyL', 1]]) {
      const lead = dir < 0 ? ['hR', 'fL'] : ['hL', 'fR'];
      write(name, Math.round(T * 20) + 1, T, (p) => {
        const to = {};
        for (const k of limbs) {
          const u = (p + (lead.includes(k) ? 0 : 0.5) + 1 - (k[0] === 'f' ? 0.07 : 0)) % 1, w = Math.min(1, u / FREE), up = u < FREE ? lift(Math.PI * w) : 0;
          // (where it holds, seen from the body going evenly along; middling to where it hangs still)
          to[k] = home[k].clone(); to[k].x += dir * step * (ease(w) - u - (0.5 - FREE / 2));
          if (k[0] === 'h') { to[k].y += up * 0.045 * H; to[k].z -= up * 0.012 * H; } else { to[k].z -= up * 0.05 * H; to[k].y += up * 0.02 * H; }
        }
        // his weight under the hand that holds: over to it, a little lower as he takes it, the chest turned after the free arm
        const s = Math.sin(2 * Math.PI * (p - 0.05));
        bones.Hips.position.x -= dir * 0.022 * H * s; bones.Hips.position.y += 0.012 * H * Math.sin(4 * Math.PI * (p - 0.1)) + 0.01 * H;
        roll('Hips', 0, 0, dir * 0.07 * s); roll(bones.Spine1 ? 'Spine1' : 'Spine', 0, dir * 0.08 * s, -dir * 0.04 * s);
        return to;
      }, { mode: 'loop', speed: r4(step / T), axis: 'x', dir });
    }
  }

  for (const [name, fn] of Object.entries(CUT)) {
    const c = J.clips.find((k) => k.name === (name === 'PK_ClimbOn' ? 'PK_Climb' : name));
    if (!c) throw new Error(`${id}: no ${name}`);
    const m = (w) => { const k = c.marks.find((x) => x[1] === w || (w === 'last step' && x[1] === 'last push')); return k ? k[0] : undefined; };
    const S = fn(c, m, big), T = (c.n - 1) / 30, a = Math.max(0, S.a), b = Math.min(T, S.b);
    const n = Math.max(2, Math.round((b - a) * FPS) + 1), dt = (b - a) / (n - 1), box = c.boxes[0], h = box ? box.y[1] : 0;
    // the frames at the clip's rate
    const hx = [], hy = [], hz = [], rot = [];
    for (let i = 0; i < n; i++) {
      const u = (a + i * dt) * 30, f = Math.min(c.n - 2, Math.floor(u)), k = u - f, g = c.at + f, A = (j) => P[g * 3 + j] + (P[(g + 1) * 3 + j] - P[g * 3 + j]) * k;
      hx.push(A(0)); hy.push(A(1)); hz.push(A(2));
      const q = new Map(); for (const [nm, bi] of keep) q.set(nm, bone(g, bi, new THREE.Quaternion()).slerp(bone(g + 1, bi, qa), k)); rot.push(q);
    }
    if (S.loop) {                                                          // (its end made its start, one cycle higher)
      const err = hy[n - 1] - hy[0] - S.loop.gain, ex = hx[n - 1] - hx[0], ez = hz[n - 1] - hz[0];
      for (let i = 0; i < n; i++) { const k = i / (n - 1); hy[i] -= err * k; hx[i] -= ex * k; hz[i] -= ez * k; }
      const d = new Map(); for (const [nm] of keep) d.set(nm, rot[0].get(nm).clone().multiply(rot[n - 1].get(nm).clone().invert()));
      const one = new THREE.Quaternion();
      for (let i = 0; i < n; i++) for (const [nm] of keep) { const q = d.get(nm).clone(); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); rot[i].get(nm).premultiply(one.identity().slerp(q, i / (n - 1))); }
    }
    // the root
    const e = {}; for (const [k, v] of Object.entries(S.e)) if (v !== undefined) e[k] = r3(Math.max(0, Math.min(b, v) - a));
    const at = (i) => a + i * dt, touch = (t) => { const i = Math.max(0, Math.min(n - 1, Math.round((t - a) / dt))); return hy[i]; };
    let rz = Array.from(gauss(hz, 0.10 / dt)), ry;
    if (S.loop) { rz = rz.map(() => hz.reduce((x, y) => x + y) / n); ry = hy.map((_, i) => hy[0] - stand + S.loop.gain * i / (n - 1)); }
    else if (S.y === 'flat') ry = hy.map(() => 0);
    else if (S.y === 'over') ry = Array.from(gauss(hy.map((y) => Math.max(0, y - stand)), 0.05 / dt)).map((y) => Math.max(0, y));
    else if (S.y === 'up') {
      ry = Array.from(gauss(hy.map((y) => Math.max(0, y - stand)), 0.05 / dt));
      const L = cycle(c), w = L.a - 0.35, hyL = hy[n - 1], v = L.gain / L.T;                      // (into the cycle's even climb)
      ry = ry.map((y, i) => { const k = ss(w, L.a, at(i)); return Math.max(0, y * (1 - k) + (hyL - stand - v * (L.a - at(i))) * k); });
      const zL = P[(c.at + Math.round(L.a * 30)) * 3 + 2]; let mz = 0, q = 0; for (let t = L.a; t <= L.a + L.T; t += 1 / 30) { mz += P[(c.at + Math.round(t * 30)) * 3 + 2]; q++; } mz /= q; void zL;
      rz = rz.map((z, i) => { const k = ss(w, L.a, at(i)); return z * (1 - k) + mz * k; });
    } else if (S.y === 'onto') ry = Array.from(gauss(hy.map((y, i) => { const k = ss(S.top - 0.1, S.top + 0.35, at(i)), v = Math.min(h, Math.max(0, y - stand)); return v + (h - v) * k; }), 0.04 / dt));
    else if (S.y === 'down') ry = Array.from(gauss(hy.map((y, i) => { const v = Math.min(h, y - stand), k = ss(S.e.hands - 0.1, S.e.hands + 0.25, at(i)), q = ss(S.e.release, S.e.land, at(i)); return Math.max(0, h + (v - h) * k) * (1 - q) + Math.max(0, v) * q * (at(i) < S.e.land ? 1 : 0); }), 0.03 / dt));
    else {                                                                 // (in the air: the hips' height eased to what it is as he touches down)
      const y0 = touch(S.e.takeoff) - Math.max(0, touch(S.e.takeoff) - stand), y1 = touch(S.e.land), g0 = h && name !== 'PK_WallDive' ? h : touch(S.e.takeoff) - stand;
      ry = hy.map((y, i) => (at(i) <= S.e.takeoff ? g0 : at(i) >= S.e.land ? 0 : y - (y0 + (y1 - y0) * ss(S.e.takeoff, S.e.land, at(i)))));
    }
    // the way he faces, where he turns round (the way his hips do)
    let yaw = null;
    if (S.turn) {
      const [t0, t1, k0, k1] = S.turn, i = Math.max(0, Math.min(n - 1, Math.round(((t0 + t1) / 2 - a) / dt)));
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(rot[i].get('Hips')), g = Math.atan2(f.x, f.z) >= 0 ? 1 : -1;
      yaw = hy.map((_, j) => g * Math.PI * (k0 + (k1 - k0) * ss(t0, t1, at(j))));
    }
    // the tracks
    const anim = doc.createAnimation(name), times = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(n).map((_, i) => i * dt)).setBuffer(buffer);
    const put = (k, path, arr, type) => { const s = doc.createAnimationSampler().setInput(times).setOutput(doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR'); anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node(k)).setTargetPath(path).setSampler(s)); };
    const hip = new Float32Array(n * 3), turn = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    const steps = [];
    for (let i = 0; i < n; i++) {
      va.set(hx[i], hy[i] - ry[i], hz[i] - rz[i]).multiplyScalar(src);
      if (yaw) { turn.setFromAxisAngle(Y, -yaw[i]); va.applyQuaternion(turn); rot[i].get('Hips').premultiply(turn); }
      hip.set([va.x, va.y, va.z], i * 3);
      const H0 = va.clone(), l = end(rot[i], H0, 'LeftFoot'), r = end(rot[i], H0, 'RightFoot');
      steps.push(r3(l.z - r.z), r3(l.y - r.y));
    }
    put('Hips', 'translation', hip, 'VEC3');
    for (const [nm] of keep) {
      const v = new Float32Array(n * 4); let prev = null;
      for (let i = 0; i < n; i++) { const q = rot[i].get(nm); if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); v.set([q.x, q.y, q.z, q.w], i * 4); prev = q; }
      put(nm, 'rotation', v, 'VEC4');
    }
    const M = { mode: S.loop ? 'loop' : 'once', duration: r4(b - a), events: e, rootCurve: { t: hy.map((_, i) => r3(i * dt)), p: hy.flatMap((_, i) => [0, r4(ry[i] * src), r4(rz[i] * src)]) } };
    M.contacts = c.contacts.filter((k) => k.t1 > a + 0.01 && k.t0 < b - 0.01).map((k) => [k.limb, r3(Math.max(0, k.t0 - a)), r3(Math.min(b, k.t1) - a), ...k.at.map((v) => r4(v * src))]);
    if (yaw) M.yaw = yaw.map(r3);
    if (box) M.box = [r4(box.z[0] * src), r4(box.z[1] * src), r4(h * src)];
    if (/over|onto|up|flat/.test(S.y) && !S.loop) M.steps = steps;
    if (S.loop) M.gain = r4(S.loop.gain * src);
    if (/up|onto|down/.test(S.y)) { M.ledge = r4(h * src); M.wall = 0; }                // (where the edge and the wall stand in the clip)
    meta.clips[name] = M;
    if (name === 'PK_Ledge') hanging(M, rot, hip, hy.map((_, i) => [ry[i] * src, rz[i] * src]), dt);
  }
  root.setExtras({ ...root.getExtras(), traversal: meta });
  for (const n of [...nodes.values()]) if (!n.getParentNode() && !scene.listChildren().includes(n)) scene.addChild(n);
  await doc.transform(resample({ tolerance: 1e-3 }), dedup(), prune({ keepLeaves: true }));
  for (const anim of root.listAnimations()) for (const ch of anim.listChannels()) {
    if (ch.getTargetPath() !== 'rotation') continue;
    const acc = ch.getSampler().getOutput(), v = acc.getArray();
    if (v instanceof Float32Array) acc.setArray(Int16Array.from(v, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767))).setNormalized(true);
  }
  const old = existsSync(file) ? readFileSync(file).length : 0;
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(file, doc);
  console.log(`${file}: ${root.listAnimations().length} clips, ${(old / 1024).toFixed(0)} -> ${(readFileSync(file).length / 1024).toFixed(0)} KB`);
}
function short(n) { return n.replace(/^mixamorig[:_]?/, ''); }

for (const id of who.length ? who : ['toaku', 'tahu', 'dreadnought']) await build(id);
if (process.env.META) for (const id of who.length ? who : ['toaku']) { const b = readFileSync(`assets/models/traversal/${id}.glb`); writeFileSync(process.env.META, b.subarray(20, 20 + b.readUInt32LE(12))); }
