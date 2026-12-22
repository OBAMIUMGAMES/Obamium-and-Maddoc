// EACH MODE HOLDS ITS OWN (src/js/modeAssets.js): what is let go, and what is not.
// Task: #47 (the owner: "while in the mata nui mode the other modes shouldn't be loaded").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { freeGpu, inUse, texturesOf } from '../../src/js/modeAssets.js';

const gone = (x) => { const s = { n: 0 }; x.addEventListener('dispose', () => { s.n++; }); return s; };

test('every geometry and picture under the roots is let go once; a reflection map and what is in use stay', () => {
  const geo = new THREE.BufferGeometry(), other = new THREE.BufferGeometry(), map = new THREE.Texture(), env = new THREE.Texture(), shared = new THREE.Texture();
  env.isRenderTargetTexture = true;
  const mat = new THREE.MeshStandardMaterial({ map, envMap: env, normalMap: shared });
  const a = new THREE.Group(), b = new THREE.Group(), player = new THREE.Group();
  a.add(new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat)); b.add(new THREE.Mesh(other, mat));
  player.add(new THREE.Mesh(other, new THREE.MeshBasicMaterial({ map: shared })));
  const s = [geo, other, map, env, shared, mat].map(gone);
  freeGpu([a, b, null], inUse([player]));
  assert.deepEqual(s.map((x) => x.n), [1, 0, 1, 0, 0, 0]);
  freeGpu([a], new Set(), true);
  assert.equal(s[5].n, 1, 'for good: its material too');
});

test('a shader\'s pictures are found in its uniforms', () => {
  const t = [new THREE.Texture(), new THREE.Texture(), new THREE.Texture()];
  const m = new THREE.ShaderMaterial({ uniforms: { a: { value: t[0] }, b: { value: [t[1], t[2]] }, c: { value: 3 } } });
  assert.equal(texturesOf(m).size, 3);
});

test('a light\'s shadow map goes with its arena', () => {
  const sun = new THREE.DirectionalLight(), map = sun.shadow.map = new THREE.WebGLRenderTarget(8, 8), s = gone(map), arena = new THREE.Group();
  arena.add(sun);
  freeGpu([arena]);
  assert.equal(s.n, 1);
  assert.equal(sun.shadow.map, null);
});
