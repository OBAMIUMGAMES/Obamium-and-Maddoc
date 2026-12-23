/** tools/autorig: the rig put on the original changes nothing else; the bare mesh is the model at rest; the Python side. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { restMeshes, bare, pieces } from '../../../tools/autorig/strip.mjs';
import { fit } from '../../../tools/autorig/fit.mjs';
import { borrow } from '../../../tools/autorig/borrow.mjs';

const ROOT = new URL('../../../', import.meta.url).pathname;
const TRIANGLES = [0, 0, 0, 1, 0, 0, 0, 1, 0, /**/ 0, 1, 0, 1, 0, 0, 1, 1, 0, /**/ 3, 0, 0, 4, 0, 0, 3, 1, 0];

/** Three triangles, two of them touching, with texture coordinates and a colour; bound to one old bone that is turned. */
function model() {
  const d = new Document(), b = d.createBuffer(), a = (t, x) => d.createAccessor().setType(t).setArray(x).setBuffer(b), n = 9;
  const mat = d.createMaterial('armour').setBaseColorFactor([1, 0.5, 0, 1]).setMetallicFactor(0.75);
  const p = d.createPrimitive().setMaterial(mat).setIndices(a('SCALAR', Uint16Array.from({ length: n }, (_, i) => i)))
    .setAttribute('POSITION', a('VEC3', new Float32Array(TRIANGLES))).setAttribute('TEXCOORD_0', a('VEC2', Float32Array.from({ length: n * 2 }, (_, i) => i / 20)))
    .setAttribute('JOINTS_0', a('VEC4', new Uint16Array(n * 4))).setAttribute('WEIGHTS_0', a('VEC4', Float32Array.from({ length: n * 4 }, (_, i) => +(i % 4 === 0))));
  const old = d.createNode('old_bone').setTranslation([0, 5, 0]), skin = d.createSkin().addJoint(old).setInverseBindMatrices(a('MAT4', new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])));
  d.createScene().addChild(old).addChild(d.createNode('body').setMesh(d.createMesh().addPrimitive(p)).setSkin(skin));
  return d;
}
const RIG = (position) => ({
  bones: [{ name: 'mixamorig:Hips', parent: -1, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 5, 0, 1] }, { name: 'mixamorig:Spine', parent: 0, matrix: [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 6, 0, 1] }],
  position: [...position], joints: Array.from({ length: 36 }, (_, i) => +(i % 4 === 0 && i >= 24)), weights: Array.from({ length: 36 }, (_, i) => +(i % 4 === 0)),
});

test('the bare mesh is the model as it stands, vertices in order, nothing else kept', () => {
  const [m] = restMeshes(model());
  assert.deepEqual([...m.position], TRIANGLES.map((v, i) => (i % 3 === 1 ? v + 5 : v)));
  assert.equal(pieces(m), 2);
  const r = bare([m]).getRoot();
  assert.equal(r.listSkins().length + r.listAnimations().length + r.listTextures().length, 0);
  assert.ok(![...r.listNodes(), ...r.listMeshes(), ...r.listMaterials()].some((x) => /old_bone|body|armour/.test(x.getName())));
});

test('a rig put on the original leaves its shape, texture coordinates and materials as they were', async () => {
  const d = model(), before = restMeshes(d)[0].position, uv = d.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('TEXCOORD_0').getArray().slice();
  await fit(d, RIG(before));
  const p = d.getRoot().listMeshes()[0].listPrimitives()[0], after = restMeshes(d)[0].position;
  after.forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 1e-5, `vertex value ${i}: ${before[i]} -> ${v}`));
  assert.deepEqual(p.getAttribute('TEXCOORD_0').getArray(), uv);
  assert.deepEqual([p.getMaterial().getName(), p.getMaterial().getMetallicFactor()], ['armour', 0.75]);
  assert.deepEqual(d.getRoot().listSkins()[0].listJoints().map((j) => j.getName()), ['mixamorig:Hips', 'mixamorig:Spine']);
  assert.ok(!d.getRoot().listNodes().some((n) => n.getName() === 'old_bone'));
});

test('a rig made for another mesh is refused', async () => {
  const position = [...restMeshes(model())[0].position];
  await assert.rejects(fit(model(), RIG(position.slice(3))), /vertices/);
  position[0] += 0.1; await assert.rejects(fit(model(), RIG(position)), /another mesh/);
});

test('no tool writes over its input, nor a rig into the game', () => {
  const run = (...a) => spawnSync('node', a, { cwd: ROOT, encoding: 'utf8' });
  const m = 'assets/models/dreadnought.glb';
  assert.equal(run('tools/autorig/strip.mjs', m, m).status, 1);
  assert.match(run('tools/autorig/fit.mjs', m, 'x.json', 'assets/models/dreadnought_new.glb').stderr, /never/);
});

test('a Mixamo skeleton with no mesh, lying under a turned armature, keeps its hips at the target\'s height', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'autorig-')), io = new NodeIO(), names = ['Hips', 'Spine', 'LeftArm', 'RightUpLeg'];
  const rig = (lying) => {
    const d = new Document(), b = d.createBuffer(), k = lying ? 100 : 1, a = (t, x) => d.createAccessor().setType(t).setArray(new Float32Array(x)).setBuffer(b);
    const j = names.map((n) => d.createNode(`mixamorig:${n}`)); j.slice(1).forEach((c) => j[0].addChild(c));
    j[0].setTranslation(lying ? [0, 0, -100] : [0, 0.5, 0]); if (lying) j[0].setRotation([-Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
    [[0, 0.1, 0], [0.2, 0.4, 0], [-0.1, -0.05, 0]].forEach((t, i) => j[i + 1].setTranslation(t.map((v) => v * k)));
    const arm = d.createNode('Armature').addChild(j[0]); if (lying) arm.setRotation([Math.SQRT1_2, 0, 0, Math.SQRT1_2]).setScale([0.01, 0.01, 0.01]);
    d.createScene().addChild(arm);
    if (lying) {                                                  // (the clip: a tenth of the hips' height up, half of it forward)
      const s = d.createAnimationSampler().setInput(a('SCALAR', [0, 1])).setOutput(a('VEC3', [0, 0, -100, 0, 50, -110]));
      d.createAnimation('Hop').addSampler(s).addChannel(d.createAnimationChannel().setTargetNode(j[0]).setTargetPath('translation').setSampler(s));
    } else {
      const skin = d.createSkin(); j.forEach((x) => skin.addJoint(x)); skin.setInverseBindMatrices(a('MAT4', j.flatMap((x) => { const t = x.getWorldTranslation(); return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -t[0], -t[1], -t[2], 1]; })));
      const p = d.createPrimitive().setAttribute('POSITION', a('VEC3', [0, 0, 0, 1, 0, 0, 0, 1, 0])).setAttribute('JOINTS_0', d.createAccessor().setType('VEC4').setArray(new Uint16Array(12)).setBuffer(b)).setAttribute('WEIGHTS_0', a('VEC4', [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]));
      d.getRoot().listScenes()[0].addChild(d.createNode('m').setMesh(d.createMesh().addPrimitive(p)).setSkin(skin));
    }
    return d;
  };
  const [src, dst, out] = ['src', 'dst', 'out'].map((n) => join(dir, `${n}.glb`));
  await io.write(src, rig(true)); await io.write(dst, rig(false));
  execFileSync('node', ['tools/retarget-clip.mjs', src, dst, out, '--align'], { cwd: ROOT, stdio: 'pipe' });
  const doc = await new NodeIO().registerExtensions((await import('@gltf-transform/extensions')).ALL_EXTENSIONS).read(out);
  const ch = doc.getRoot().listAnimations()[0].listChannels().find((c) => c.getTargetPath() === 'translation' && c.getTargetNode().getName() === 'mixamorig:Hips');
  const o = ch.getSampler().getOutput(), first = o.getElement(0, []), last = o.getElement(o.getCount() - 1, []);
  [[first, [0, 0.5, 0]], [last, [0, 0.55, 0.25]]].forEach(([got, want]) => got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-3, `${got} is not ${want}`)));
});

test('naming the generated joints; the hosted tool\'s limits (Python)', () => {
  const r = spawnSync('python3', ['-B', 'tests/unit/autorig/skeleton_test.py'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('one part mended: only the vertices of the named bone change hands', () => {
  const d = model(), old = d.getRoot().listNodes().find((n) => n.getName() === 'old_bone'), skin = d.getRoot().listSkins()[0], b = d.getRoot().listBuffers()[0];
  old.setName('mixamorig:Hips'); const head = d.createNode('mixamorig:Spine').setTranslation([0, 5, 0]); d.getRoot().listScenes()[0].addChild(head); skin.addJoint(head);
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; skin.setInverseBindMatrices(d.createAccessor().setType('MAT4').setArray(new Float32Array([...I, ...I])).setBuffer(b));
  const at = [...restMeshes(d)[0].position];
  assert.deepEqual(borrow(d, RIG(at), ['Spine']), { 'mixamorig:Hips': 3 });
  const J = d.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('JOINTS_0');
  assert.deepEqual(Array.from({ length: 9 }, (_, i) => J.getElement(i, [])[0]), [0, 0, 0, 0, 0, 0, 1, 1, 1]);
  assert.deepEqual([...restMeshes(d)[0].position], at);
  assert.throws(() => borrow(d, RIG(at.map((v) => v + 1)), ['Spine']), /another mesh/);
  assert.throws(() => borrow(d, { ...RIG(at), bones: [{ name: 'x' }, { name: 'mixamorig:Neck' }] }, ['Neck']), /has no/);
});
