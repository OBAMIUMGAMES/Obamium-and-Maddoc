#!/usr/bin/env node
/**
 * DREADNOUGHT'S TWO BIG HORNS, SEATED: each stands in a socket on his shoulder, but was hung on the chest, so it was left
 * in the air whenever the shoulder moved (up to 0.79 m of gap over his clips). Each gets a bone of its own, a child of the
 * pauldron with its pivot in the middle of the horn's base: its place comes from the shoulder, its direction from the
 * chest (src/js/armourFollow.js, `as`). Hung on the shoulder outright it would lean 40-110 degrees, into his head.
 *
 *   node tools/characters/horns.mjs <dreadnought.glb> <out.glb>
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error('usage: horns.mjs <dreadnought.glb> <out.glb>'); process.exit(1); }
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src), root = doc.getRoot();
const body = root.listNodes().find((n) => n.getMesh() && n.getSkin()), skin = body.getSkin(), prim = body.getMesh().listPrimitives()[0];
const joints = skin.listJoints(), at = Object.fromEntries(joints.map((j, i) => [j.getName().replace('mixamorig:', ''), i]));
if (at.LeftHorn != null) { console.error('its horns are seated already: start from the model before this tool'); process.exit(1); }
const P = prim.getAttribute('POSITION'), J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0'), I = prim.getIndices().getArray(), N = P.getCount();
const boneOf = (i) => { const w = W.getElement(i, []), j = J.getElement(i, []); return j[w.indexOf(Math.max(...w))]; };

// the separate pieces: vertices joined by a triangle, or lying on one another (a seam of the texture) on one bone
const up = Int32Array.from({ length: N }, (_, i) => i);
const top = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
const key = new Map();
for (let i = 0; i < N; i++) { const k = P.getElement(i, []).map((v) => v.toFixed(6)).join() + '/' + boneOf(i); if (key.has(k)) up[top(i)] = top(key.get(k)); else key.set(k, i); }
for (let t = 0; t < I.length; t += 3) { up[top(I[t + 1])] = top(I[t]); up[top(I[t + 2])] = top(I[t]); }

const ibm = skin.getInverseBindMatrices(), M = [...ibm.getArray()];
for (const [side, s] of [['Left', 1], ['Right', -1]]) {
  // the highest piece of the chest on this side is the horn
  let tip = -1, y = -Infinity;
  for (let i = 0; i < N; i++) { const p = P.getElement(i, []); if (boneOf(i) === at.Spine2 && p[0] * s > 0.1 && p[1] > y) { y = p[1]; tip = i; } }
  const horn = []; for (let i = 0; i < N; i++) if (top(i) === top(tip)) horn.push(i);
  const pts = horn.map((i) => P.getElement(i, [])), low = Math.min(...pts.map((p) => p[1])), base = pts.filter((p) => p[1] < low + 0.03);
  const c = [0, 1, 2].map((k) => base.reduce((a, p) => a + p[k], 0) / base.length);
  if (horn.length > 400 || y - low < 0.3) throw new Error(`${side}: this is not a horn (${horn.length} vertices, ${(y - low).toFixed(2)} tall)`);
  // the middle of its base in the pauldron's frame: the new bone's place, and what its bind matrix takes off
  const pad = at[`${side}Pauldron`], b = M.slice(pad * 16, pad * 16 + 16);
  const t = [0, 1, 2].map((r) => b[r] * c[0] + b[4 + r] * c[1] + b[8 + r] * c[2] + b[12 + r]);
  const bone = doc.createNode(joints[pad].getName().replace('Pauldron', 'Horn')).setTranslation(t);
  joints[pad].addChild(bone); skin.addJoint(bone);
  const n = M.length / 16; b[12] -= t[0]; b[13] -= t[1]; b[14] -= t[2]; M.push(...b);
  const one = W.getNormalized() || W.getComponentType() === 5126 ? [1, 0, 0, 0] : [W.getMaxNormalized?.() ?? 1, 0, 0, 0];
  for (const i of horn) { J.setElement(i, [n, 0, 0, 0]); W.setElement(i, one); }
  console.log(`${side} horn: ${horn.length} vertices, base at ${c.map((v) => v.toFixed(3))}, joint ${n}`);
}
ibm.setArray(new Float32Array(M));
await io.write(out, doc);
