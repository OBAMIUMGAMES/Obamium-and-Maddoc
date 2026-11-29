/**
 * WEAPON DEBUG GIZMOS (a development aid, created only by the test harness: `window.__game.debugWeapon`):
 * drawn in the world after a fighter's pose is final -
 *  - both hands' frames at their fist centres (green: along the fingers, red: toward the thumb, blue: out of
 *    the back of the hand)
 *  - the weapon's pivot (white), its primary (magenta) and secondary (cyan) grip points, the fists' centres
 *    (yellow): the hands grip the handle when yellow sits on magenta / cyan
 *  - the handle (white line, pommel to guard) and the blade (orange, base to tip)
 *  - the blade's recent sweep (the last `history` segments: red while the swing's active window is open and
 *    can strike, grey otherwise) and every enemy the current swing has struck (red markers)
 *  - the block's coverage (a purple fan on the ground over the frontal angle) while the fighter blocks
 * Pure three.js; nothing here runs in play.
 */
import * as THREE from 'three';
import { handFrame } from './weapons.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();
const COL = { along: 0x40ff60, thumb: 0xff4040, palmN: 0x4080ff, handle: 0xffffff, blade: 0xff9a20, sweepOn: 0xff2020, sweepOff: 0x9090a0 };

function sphere(color, r) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 }));
  m.renderOrder = 50; m.frustumCulled = false;
  return m;
}

export class WeaponGizmos {
  /**
   * @param {THREE.Scene} scene
   * @param {{history?:number, axisLength?:number}} [o]
   */
  constructor(scene, o = {}) {
    this.scene = scene;
    this.history = o.history || 40;
    this.axisLength = o.axisLength || 0.45;
    this.group = new THREE.Group();
    this.group.name = 'weapon-gizmos';
    // lines: 2 hands x 3 axes + handle + blade = 8 segments; the sweep: history segments
    const n = (8 + this.history) * 2;
    this.linePos = new Float32Array(n * 3);
    this.lineCol = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.lineCol, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.95 }));
    this.lines.renderOrder = 49; this.lines.frustumCulled = false;
    this.group.add(this.lines);
    this.marks = {
      pivot: sphere(0xffffff, 0.09), primary: sphere(0xff40ff, 0.11), secondary: sphere(0x40ffff, 0.11),
      fistR: sphere(0xffe040, 0.075), fistL: sphere(0xffe040, 0.075),
    };
    for (const m of Object.values(this.marks)) this.group.add(m);
    this.hitMarks = [];
    for (let i = 0; i < 12; i++) { const m = sphere(0xff3030, 0.3); m.visible = false; this.group.add(m); this.hitMarks.push(m); }
    // the block fan: a sector mesh on the ground, rebuilt when the angle changes
    this.fan = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xa64dff, transparent: true, opacity: 0.28, depthTest: false, side: THREE.DoubleSide }));
    this.fan.renderOrder = 48; this.fan.frustumCulled = false; this.fan.visible = false;
    this.group.add(this.fan);
    this.fanAngle = -1;
    this.sweep = []; // [{a:Vector3, b:Vector3, on:boolean}]
    scene.add(this.group);
  }

  seg(i, a, b, color) {
    const k = i * 6, c = _c.set(color);
    this.linePos[k] = a.x; this.linePos[k + 1] = a.y; this.linePos[k + 2] = a.z;
    this.linePos[k + 3] = b.x; this.linePos[k + 4] = b.y; this.linePos[k + 5] = b.z;
    this.lineCol[k] = c.r; this.lineCol[k + 1] = c.g; this.lineCol[k + 2] = c.b;
    this.lineCol[k + 3] = c.r; this.lineCol[k + 4] = c.g; this.lineCol[k + 5] = c.b;
  }

  /** Draw the gizmos for fighter `f` (after its pose is final). */
  update(f, dt = 0) {
    const W = f && f.weapon, B = f && f.inst && f.inst.bones;
    this.group.visible = !!(W && W.attached && B);
    if (!this.group.visible) return;
    f.root.updateMatrixWorld(true);
    let i = 0;
    const L = this.axisLength;
    for (const side of ['Right', 'Left']) {
      const F = handFrame(B, side, W.def.grip.inset);
      if (!F.hand) { for (let k = 0; k < 3; k++) this.seg(i++, _v.set(0, -99, 0), _v, 0); continue; }
      const grip = W.grip || W.grips.default;
      const centre = side === (W.def.hand || 'Right') ? (grip.centre || F.palm) : (grip.off && grip.off.centre) || F.palm;
      const o = F.hand.localToWorld(_v.copy(centre)).clone();
      F.hand.getWorldQuaternion(_q);
      this.seg(i++, o, _w.copy(F.along).applyQuaternion(_q).multiplyScalar(L).add(o), COL.along);
      this.seg(i++, o, _w.copy(F.thumb).applyQuaternion(_q).multiplyScalar(L).add(o), COL.thumb);
      this.seg(i++, o, _w.copy(F.palmN).applyQuaternion(_q).multiplyScalar(L * 0.7).add(o), COL.palmN);
      this.marks[side === 'Right' ? 'fistR' : 'fistL'].position.copy(o);
    }
    const pommel = W.point(0, new THREE.Vector3()), guard = W.point(W.def.guard, new THREE.Vector3());
    const base = new THREE.Vector3(), tip = new THREE.Vector3();
    W.bladePoints(base, tip);
    this.seg(i++, pommel, guard, COL.handle);
    this.seg(i++, base, tip, COL.blade);
    this.marks.pivot.position.copy(pommel);
    W.primaryGrip(this.marks.primary.position);
    W.secondaryGrip(this.marks.secondary.position);
    // the sweep history: this frame's blade, red while the swing can strike
    const live = !!(f.swingActive ? f.swingActive() : (f.swing && f.swing.h && f.clipT >= f.swing.h.active[0] && f.clipT <= f.swing.h.active[1]));
    this.sweep.push({ a: base.clone(), b: tip.clone(), on: live });
    while (this.sweep.length > this.history) this.sweep.shift();
    for (let k = 0; k < this.history; k++) {
      const s = this.sweep[this.sweep.length - 1 - k];
      if (s) this.seg(i++, s.a, s.b, s.on ? COL.sweepOn : COL.sweepOff); else this.seg(i++, _v.set(0, -99, 0), _v, 0);
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
    this.lines.geometry.attributes.color.needsUpdate = true;
    this.lines.geometry.setDrawRange(0, i * 2);
    // enemies struck by the swing in progress
    const hit = f.sweep && f.swing ? [...f.sweep.hit] : [];
    this.hitMarks.forEach((m, k) => { const e = hit[k]; m.visible = !!e; if (e) { if (e.center) e.center(m.position); else m.position.copy(e.pos); } });
    // the block's coverage
    const blocking = f.blocking && f.blocking();
    this.fan.visible = !!blocking;
    if (blocking) {
      const ang = f.blockAngle ? f.blockAngle() : Math.PI * 0.78, r = 3.2;
      if (this.fanAngle !== ang) {
        this.fanAngle = ang;
        const n = 18, pos = [0, 0, 0];
        for (let k = 0; k <= n; k++) { const a = -ang / 2 + (ang * k) / n; pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); }
        const idx = []; for (let k = 1; k <= n; k++) idx.push(0, k, k + 1);
        this.fan.geometry.dispose();
        this.fan.geometry = new THREE.BufferGeometry();
        this.fan.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        this.fan.geometry.setIndex(idx);
      }
      this.fan.position.set(f.pos.x, f.pos.y + 0.05, f.pos.z);
      this.fan.rotation.set(0, f.facing, 0);
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.lines.geometry.dispose(); this.lines.material.dispose();
    for (const m of [...Object.values(this.marks), ...this.hitMarks, this.fan]) { m.geometry.dispose(); m.material.dispose(); }
  }
}
const _c = new THREE.Color();
