#!/usr/bin/env node
/**
 * An unrigged copy of a character for the auto-rigger (tools/autorig/README.md): the mesh as it stands at the file's own
 * bind pose, in metres-free source units, with no skeleton, clips, textures or names. The vertices keep their order, so
 * the rig that comes back can be carried onto the ORIGINAL file by position (apply_rig.py): the returned mesh itself is
 * never used, which is how textures, materials, proportions and scale stay exactly the owner's.
 *
 *   node tools/autorig/strip.mjs <model.glb> <unrigged.glb> [--plain <plain.glb>]
 *
 * --plain also writes the file with nothing removed but Blender-readable (meshopt and quantization undone, WebP as PNG).
 * The input is only read. Prints one line of JSON: vertices, triangles, bounds, pieces.
 */
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import * as THREE from 'three';
import { resolve } from 'node:path';

/** @returns {Promise<NodeIO>} a reader that knows every compression our models use */
export async function reader() {
  await MeshoptDecoder.ready;
  return new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'draco3d.decoder': await draco3d.createDecoderModule() });
}

/**
 * Every triangle primitive's positions and normals in the world, at the pose the nodes rest in (skinning applied).
 * @param {import('@gltf-transform/core').Document} doc
 * @returns {{position: Float32Array, normal: Float32Array|null, index: Uint32Array}[]}
 */
export function restMeshes(doc) {
  const out = [], M = new THREE.Matrix4(), v = new THREE.Vector3(), s = new THREE.Vector3();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(), skin = node.getSkin();
    if (!mesh) continue;
    const world = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    const bones = skin && skin.listJoints().map((j, i) => new THREE.Matrix4().fromArray(j.getWorldMatrix())
      .multiply(M.fromArray(skin.getInverseBindMatrices() ? skin.getInverseBindMatrices().getElement(i, []) : new THREE.Matrix4().elements)));
    for (const p of mesh.listPrimitives()) {
      if (p.getMode() !== 4) continue;
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), n = P.getCount();
      const position = new Float32Array(n * 3), normal = N ? new Float32Array(n * 3) : null, e = [], j = [], w = [];
      for (let i = 0; i < n; i++) {
        let m = world;
        if (bones && J) {
          J.getElement(i, j); W.getElement(i, w);
          const sum = w[0] + w[1] + w[2] + w[3] || 1, k = new THREE.Matrix4().multiplyScalar(0);
          for (let c = 0; c < 4; c++) if (w[c] > 0) for (let q = 0; q < 16; q++) k.elements[q] += bones[j[c]].elements[q] * w[c] / sum;
          m = k;
        }
        v.fromArray(P.getElement(i, e)).applyMatrix4(m).toArray(position, i * 3);
        if (N) s.fromArray(N.getElement(i, e)).applyMatrix3(new THREE.Matrix3().getNormalMatrix(m)).normalize().toArray(normal, i * 3);
      }
      const I = p.getIndices();
      out.push({ position, normal, index: I ? Uint32Array.from(I.getArray()) : Uint32Array.from({ length: n }, (_, i) => i) });
    }
  }
  return out;
}

/** The number of separate pieces: vertices joined by a triangle or standing at the same place. */
export function pieces({ position, index }) {
  const n = position.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), at = new Map();
  const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < n; i++) {
    const k = [0, 1, 2].map((c) => Math.round(position[i * 3 + c] * 1e5)).join();
    if (at.has(k)) up[root(i)] = root(at.get(k)); else at.set(k, i);
  }
  for (let t = 0; t < index.length; t += 3) { up[root(index[t])] = root(index[t + 1]); up[root(index[t + 2])] = root(index[t + 1]); }
  return new Set(Array.from({ length: n }, (_, i) => root(i))).size;
}

/** @param {ReturnType<typeof restMeshes>} meshes @returns {Document} the bare mesh, one node, no names from the source */
export function bare(meshes) {
  const doc = new Document(), buffer = doc.createBuffer(), mesh = doc.createMesh('model');
  const mat = doc.createMaterial('grey').setBaseColorFactor([0.6, 0.6, 0.6, 1]).setRoughnessFactor(0.9).setMetallicFactor(0);
  for (const m of meshes) {
    const p = doc.createPrimitive().setMaterial(mat)
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(m.position).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(m.index).setBuffer(buffer));
    if (m.normal) p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(m.normal).setBuffer(buffer));
    mesh.addPrimitive(p);
  }
  doc.createScene().addChild(doc.createNode('model').setMesh(mesh));
  return doc;
}

if (process.argv[1] && import.meta.url === `file://${resolve(process.argv[1])}`) {
  const args = process.argv.slice(2), pi = args.indexOf('--plain'), plain = pi >= 0 ? args.splice(pi, 2)[1] : null, [src, out] = args;
  if (!out || [out, plain].some((f) => f && resolve(f) === resolve(src))) { console.error('usage: node tools/autorig/strip.mjs <model.glb> <unrigged.glb> [--plain <plain.glb>] (never onto the input)'); process.exit(1); }
  const io = await reader(), doc = await io.read(src), meshes = restMeshes(doc);
  await io.write(out, bare(meshes));
  if (plain) {
    // (our compressed models bind their vertices in a box of their own: each skinned mesh back in the rig's own units)
    await doc.transform(dequantize()); let k = 0;
    for (const node of doc.getRoot().listNodes()) {
      const skin = node.getSkin(), buffer = doc.getRoot().listBuffers()[0]; if (!node.getMesh()) continue;
      for (const p of node.getMesh().listPrimitives()) if (p.getMode() === 4) {
        const m = meshes[k++]; if (!skin) continue;
        p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(m.position).setBuffer(buffer));
        if (m.normal) p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(m.normal).setBuffer(buffer));
      }
      if (skin) skin.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setBuffer(buffer).setArray(Float32Array.from(skin.listJoints().flatMap((j) => new THREE.Matrix4().fromArray(j.getWorldMatrix()).invert().elements))));
    }
    await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'png' }));
    for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization|webp/i.test(e.extensionName)) e.dispose();
    await io.write(plain, doc);
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes) m.position.forEach((x, i) => { lo[i % 3] = Math.min(lo[i % 3], x); hi[i % 3] = Math.max(hi[i % 3], x); });
  console.log(JSON.stringify({ vertices: meshes.reduce((n, m) => n + m.position.length / 3, 0), triangles: meshes.reduce((n, m) => n + m.index.length / 3, 0), min: lo.map((x) => +x.toFixed(4)), max: hi.map((x) => +x.toFixed(4)), pieces: meshes.map(pieces) }));
}
