// SUPER GALAXY MACHINEGUN IMPACT's pooled arena effects (src/js/ultimate/galaxyFx.js): what they show must also go
// away - the impact flashes fade and hide, the rings swell and hide - and nothing is left on screen after the cinematic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { UltimateSystem } from '../../../src/js/ultimate/ultimateSystem.js';
import { registerGalaxyFx } from '../../../src/js/ultimate/galaxyFx.js';
import { CONFIG } from '../../../src/js/config.js';

const noop = () => {};
function rig() {
  const scene = new THREE.Scene();
  const sys = new UltimateSystem({});
  const fx = new Proxy({}, { get: () => noop });
  const fire = new Proxy({}, { get: () => noop });
  registerGalaxyFx(sys, { scene, fx, fire, map: () => ({ groundHeight: () => 0 }), bounds: () => ({ x: 0, y: 0, z: 0, radius: 40 }), armsCfg: () => CONFIG.toaku.galaxy.arms });
  const a = { pos: new THREE.Vector3(0, 0, 0), facing: 0, height: 3.6, radius: 0.9 };
  const t = { pos: new THREE.Vector3(0, 0, 1.6), facing: Math.PI, height: 3.3, radius: 0.85 };
  const c = { t: 0, attacker: a, targets: [t], def: CONFIG.ultimates.galaxyMGI, director: { shake: noop, kick: noop }, host: {}, on: () => noop };
  return { scene, sys, c };
}
const shown = (scene) => scene.children.filter((o) => o.visible && (o.isSprite || o.isMesh));

test('the opener\'s impact flash and rings play out and hide: nothing stays on screen', () => {
  // Arrange
  const { scene, sys, c } = rig();
  const inst = sys.effects.galaxyImpact(c, { scale: 1 });
  const atStart = shown(scene).length;
  // Act: one second of frames
  let alive = true;
  for (let i = 0; i < 60 && alive; i++) { c.t += 1 / 60; alive = inst.update(null, 1 / 60) !== false; }
  // Assert
  assert.ok(atStart >= 3, `the impact shows a flash and its rings (${atStart})`);
  assert.equal(alive, false, 'the effect ends');
  assert.equal(shown(scene).length, 0, 'every flash and ring hidden again');
});
