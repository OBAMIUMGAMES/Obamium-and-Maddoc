/**
 * THE USSAL CRABS in their stalls (the owner: "they only play their idle animations and a claw snap animation dealing
 * damage if a character gets too close, they do not wander around"). They breathe; whoever comes too near is snapped at,
 * and hurt if still in reach of the claws as they shut. Posed only while someone is near, drawn only within sight.
 * Model and clips: assets/world/onu/ussal.glb (tools/onu/ussal.mjs, from the owner's own model).
 */
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

export class Ussals {
  /**
   * @param {{scene:THREE.Object3D, animations:THREE.AnimationClip[]}} gltf clips named Idle and Claw_Snap
   * @param {number[][]} places [x, y, z, facing, size]
   * @param {object} cfg CONFIG.onu.ussal
   * @param {import('./ground.js').Ground} ground they are in the way of bodies
   */
  constructor(gltf, places, cfg, ground) {
    this.cfg = cfg;
    this.group = new THREE.Group();
    this.group.name = 'ussals';
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      o.material = new THREE.MeshLambertMaterial({ map: m.map, normalMap: m.normalMap, color: new THREE.Color(cfg.shade, cfg.shade, cfg.shade) });
      o.frustumCulled = false; o.castShadow = o.receiveShadow = false;
    });
    const clip = (n) => gltf.animations.find((c) => c.name === n);
    this.all = places.map(([x, y, z, facing, size], i) => {
      const o = clone(gltf.scene), mixer = new THREE.AnimationMixer(o);
      o.position.set(x, y, z); o.rotation.y = facing; o.scale.setScalar(size);
      this.group.add(o);
      const idle = mixer.clipAction(clip('Idle')), snap = mixer.clipAction(clip('Claw_Snap'));
      snap.setLoop(THREE.LoopOnce, 1);
      idle.play(); idle.time = i * 1.3;
      mixer.update(0);
      ground.addObstacle({ shape: 'circle', x, z, r: cfg.body * size, y0: y - 1, y1: y + cfg.tall * size, id: 'ussal' });
      return { o, x, y, z, facing, size, mixer, idle, snap, rest: i * 0.6, t: -1, hit: false };
    });
  }

  /**
   * A frame.
   * @param {{x:number, y:number, z:number}} p the player's feet
   * @param {number} radius the player's own
   * @param {(crab:object) => void} hurt called as claws shut on the player
   */
  update(dt, p, radius, hurt) {
    const C = this.cfg;
    for (const c of this.all) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) - radius;
      c.o.visible = d < C.seen;
      if (d > C.awake) continue;
      c.rest -= dt;
      const near = d < C.near * c.size && Math.abs(p.y - c.y) < 2.5;
      if (near && c.t < 0 && c.rest <= 0) {
        c.t = 0; c.hit = false;
        c.snap.reset().fadeIn(0.1).play(); c.idle.fadeOut(0.12);
      }
      if (c.t >= 0) {
        c.t += dt;
        if (!c.hit && c.t >= C.shut) {
          c.hit = true;
          const off = Math.atan2(dx, dz) - c.facing, turn = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
          if (d < C.reach * c.size && turn < C.arc && Math.abs(p.y - c.y) < 2) hurt(c);
        }
        if (c.t >= c.snap.getClip().duration - 0.2) { c.t = -1; c.rest = C.rest; c.snap.fadeOut(0.2); c.idle.reset().fadeIn(0.2).play(); }
      }
      c.mixer.update(dt);
    }
  }
}
