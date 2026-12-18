#!/usr/bin/env node
/**
 * TOAKU'S RUNTIME MODEL, stage 2 of the character build (stage 1: tools/toaku/rig.mjs).
 *
 *   node tools/toaku/build.mjs [--rig build/toaku/toaku-rig.glb] [--clips assets/source/toaku/toaku-0.30.0.glb]
 *     [--out assets/models/toaku.glb] [--lod 24000,10000,3000] [--color 2048] [--normal 1024] [--report file.json]
 *
 *  1. MESH LEVELS: the rig's mesh (42,074 triangles) simplified by meshoptimizer into three levels sharing its skin:
 *     LOD0 with the mask (every vertex the Head bone carries) and the hands (Hand and finger bones) locked - they keep
 *     every triangle - and LOD1 / LOD2 for a fighter far from the camera (src/js/characterModel.js picks one by his
 *     size on the screen). Simplification only removes vertices: the ones kept keep their exact skin weights, UVs and
 *     normals; UV seams and hard edges are respected (normals and UVs weigh in the error).
 *  2. CLIPS: every clip of 0.30.0's model (the clip source) retargeted onto the new skeleton, keeping its name and its
 *     timing (tools/traversal/retarget.mjs: rotations only, rest poses reconciled bone by bone, the hips' height scaled
 *     by the legs' ratio, their ground travel kept as the source's so root-motion moves cover the same distance), then lined up with the ground frame by frame: the new body's lowest point put where the old
 *     body's lowest point was (no foot through the floor, no foot floating, whatever the armour's shape). Every gameplay
 *     timing in config.js (clip seconds: hits, contacts, surges) therefore still holds.
 *  3. TEXTURES: colour and normal maps (4K in the export) to WebP at --color / --normal px; one material, one draw.
 *     These are the fallback for a GPU without ASTC: phones sample the ASTC copies tools/toaku/gpu.mjs makes (stage 3).
 *  4. meshopt compression and quantisation (EXT_meshopt_compression, KHR_mesh_quantization), as every fighter.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import * as THREE from 'three';
import { EXTTextureWebP } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { dedup, meshopt, prune, resample, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { gltfIO, loadRig } from '../greatsword/rig.mjs';
import { createRetarget } from '../traversal/retarget.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const RIG = opt('rig', 'build/toaku/toaku-rig.glb');
const CLIPS = opt('clips', 'assets/source/toaku/toaku-0.30.0.glb');
const OUT = opt('out', 'assets/models/toaku.glb');
const LODS = opt('lod', '24000,10000,3000').split(',').map(Number);
const COLOR = Number(opt('color', 2048)), NORMAL = Number(opt('normal', 1024));
const FPS = 30;
const REPORT = opt('report', null);
const report = { rig: RIG, clipSource: CLIPS, lods: [], clips: {} };

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = (await gltfIO()).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(RIG);
const root = doc.getRoot();
const buffer = root.listBuffers()[0];
const skin = root.listSkins()[0];
const joints = skin.listJoints();
const short = (n) => n.replace(/^mixamorig:?/, '');
const meshNode = root.listNodes().find((n) => n.getMesh() && n.getSkin() === skin);
const prim = meshNode.getMesh().listPrimitives()[0];

// ------------------------------------------------------------------------------------------------ 1. mesh levels
{
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), UV = prim.getAttribute('TEXCOORD_0');
  const J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0');
  const n = P.getCount();
  const pos = new Float32Array(P.getArray());
  const attr = new Float32Array(n * 5), e = [0, 0, 0];
  for (let i = 0; i < n; i++) { N.getElement(i, e); attr.set(e, i * 5); UV.getElement(i, e); attr.set([e[0], e[1]], i * 5 + 3); }
  const idx = new Uint32Array(prim.getIndices().getArray());
  // locked at LOD0: the mask and the hands
  const lockBones = new Set(joints.map((j, i) => [short(j.getName()), i]).filter(([nm]) => /^(Head|HeadTop_End|headfront|(Left|Right)Hand.*)$/.test(nm)).map(([, i]) => i));
  const lock = new Uint8Array(n), jj = [0, 0, 0, 0], ww = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    J.getElement(i, jj); W.getElement(i, ww);
    let s = 0; for (let k = 0; k < 4; k++) if (lockBones.has(jj[k])) s += ww[k];
    if (s >= 0.5) lock[i] = 1;
  }
  const lockedTris = (() => { let c = 0; for (let t = 0; t < idx.length; t += 3) if (lock[idx[t]] && lock[idx[t + 1]] && lock[idx[t + 2]]) c++; return c; })();
  const levels = [];
  LODS.forEach((tris, level) => {
    const [out, err] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attr, 5, [0.6, 0.6, 0.6, 1.5, 1.5], level === 0 ? lock : null, Math.min(idx.length, tris * 3), [0.02, 0.05, 0.3][level] ?? 0.3, level >= 2 ? ['Permissive'] : []);
    levels.push(out);
    report.lods.push({ level, target: tris, triangles: out.length / 3, error: +err.toFixed(5), locked: level === 0 ? lockedTris : 0 });
  });
  // LOD0 replaces the primitive's indices; LOD1 / LOD2 are more primitives on more skinned nodes over the same skin
  // and the same vertex data (compacted to the vertices they use by prune/dedup below - each level its own buffers)
  const mkIdx = (a) => doc.createAccessor().setType('SCALAR').setArray(a).setBuffer(buffer);
  prim.setIndices(mkIdx(levels[0]));
  meshNode.setName('Toaku_LOD0'); meshNode.getMesh().setName('Toaku_LOD0');
  for (let l = 1; l < levels.length; l++) {
    // its own copy of the vertex data, compacted to the vertices this level uses
    const used = new Int32Array(n).fill(-1); let k = 0;
    const lidx = new Uint32Array(levels[l].length);
    for (let t = 0; t < levels[l].length; t++) { const v = levels[l][t]; if (used[v] < 0) used[v] = k++; lidx[t] = used[v]; }
    const copyAttr = (A) => {
      const size = A.getElementSize(), src = A.getArray(), dst = new src.constructor(k * size);
      for (let v = 0; v < n; v++) if (used[v] >= 0) for (let c = 0; c < size; c++) dst[used[v] * size + c] = src[v * size + c];
      return doc.createAccessor().setType(A.getType()).setArray(dst).setNormalized(A.getNormalized()).setBuffer(buffer);
    };
    const p = doc.createPrimitive().setMaterial(prim.getMaterial()).setIndices(mkIdx(lidx));
    for (const sem of prim.listSemantics()) p.setAttribute(sem, copyAttr(prim.getAttribute(sem)));
    const mesh = doc.createMesh(`Toaku_LOD${l}`).addPrimitive(p);
    const node = doc.createNode(`Toaku_LOD${l}`).setMesh(mesh).setSkin(skin);
    meshNode.getParentNode() ? meshNode.getParentNode().addChild(node) : root.listScenes()[0].addChild(node);
  }
}

// ------------------------------------------------------------------------------------------------ 2. clips
const rig = await loadRig(RIG);
const srcRig = await loadRig(CLIPS);
const identity = { bones: Object.fromEntries(Object.keys(rig.bones).filter((b) => srcRig.bones[b]).map((b) => [b, b])) };
const lowest = (r) => { const s = r.skinned(); let m = Infinity; for (let i = 1; i < s.length; i += 3) m = Math.min(m, s[i]); return m; };
const nodeByName = new Map(joints.map((j) => [j.getName(), j]));
for (const [name, clip] of Object.entries(srcRig.clips)) {
  const src = { bones: srcRig.bones, rest: srcRig.rest, pose: (t) => srcRig.pose(clip, t) };
  // the hips' ground travel kept as the source's: the kick's, the roll's and the get-up's distances are gameplay
  const R = createRetarget(src, rig, identity, { travelScale: 1 });
  const frames = Math.max(2, Math.round(clip.duration * FPS) + 1);
  const times = new Float32Array(frames);
  const rot = rig.list.map(() => new Float32Array(frames * 4));
  const hipsPos = new Float32Array(frames * 3);
  let worstGround = 0, shift = 0;
  for (let f = 0; f < frames; f++) {
    const t = Math.min(clip.duration, f / FPS);
    times[f] = t;
    R.frame(t);
    // the source's lowest point at this time (R.frame posed the source at t) vs the new body's
    const srcLow = lowest(srcRig);
    const tgtLow = lowest(rig);
    const dy = srcLow - tgtLow;
    shift = Math.max(shift, Math.abs(dy));
    rig.bones.Hips.position.y += dy; // the hips' parent is the identity armature
    rig.armature.updateMatrixWorld(true);
    worstGround = Math.max(worstGround, Math.abs(lowest(rig) - srcLow));
    rig.list.forEach((b, i) => rot[i].set(b.quaternion.toArray(), f * 4));
    hipsPos.set(rig.bones.Hips.position.toArray(), f * 3);
  }
  const anim = doc.createAnimation(name);
  const input = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer);
  const animated = new Set(Object.values(identity.bones));
  rig.list.forEach((b, i) => {
    const sn = short(b.name);
    if (!animated.has(sn)) return; // end bones and bones without a source keep their bind
    const node = nodeByName.get(joints[i].getName());
    const out = doc.createAccessor().setType('VEC4').setArray(rot[i]).setBuffer(buffer);
    const s = doc.createAnimationSampler().setInput(input).setOutput(out).setInterpolation('LINEAR');
    anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath('rotation').setSampler(s));
  });
  const hipsNode = joints[rig.list.indexOf(rig.bones.Hips)];
  const hs = doc.createAnimationSampler().setInput(input).setOutput(doc.createAccessor().setType('VEC3').setArray(hipsPos).setBuffer(buffer)).setInterpolation('LINEAR');
  anim.addSampler(hs).addChannel(doc.createAnimationChannel().setTargetNode(hipsNode).setTargetPath('translation').setSampler(hs));
  report.clips[name] = { duration: +clip.duration.toFixed(4), frames, legScale: +R.legScale.toFixed(4), groundShiftMax: +shift.toFixed(4), groundResidual: +worstGround.toFixed(5) };
  console.log(`  ${name}: ${clip.duration.toFixed(3)} s, ${frames} frames, ground shift <= ${shift.toFixed(3)} (residual ${worstGround.toExponential(1)})`);
}

// ------------------------------------------------------------------------------------------------ 3-4. textures, compression
const mat = prim.getMaterial();
mat.setName('Toaku');
const colorTex = mat.getBaseColorTexture(), normalTex = mat.getNormalTexture();
const tmp = mkdtempSync(join(tmpdir(), 'toaku-'));
async function toWebp(tex, px, quality, name) {
  const img = await sharp(Buffer.from(tex.getImage())).resize(px, px, { kernel: 'lanczos3' }).webp({ quality, effort: 6 }).toBuffer();
  tex.setImage(img).setMimeType('image/webp').setURI(`${name}.webp`).setName(name);
  return img.length;
}
report.textures = {
  color: { px: COLOR, bytes: await toWebp(colorTex, COLOR, 86, 'toaku_color') },
  normal: { px: NORMAL, bytes: await toWebp(normalTex, NORMAL, 90, 'toaku_normal') },
};
doc.createExtension(EXTTextureWebP).setRequired(true);
console.log('before transform: skins', root.listSkins().length, 'nodes', root.listNodes().length, 'meshes', root.listMeshes().length);
await doc.transform(resample({ tolerance: 1e-4 }), dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }));
console.log('after transform: skins', root.listSkins().length, 'nodes', root.listNodes().length, 'meshes', root.listMeshes().length);
mkdirSync(dirname(OUT), { recursive: true });
await io.write(OUT, doc);
const { statSync } = await import('node:fs');
report.bytes = statSync(OUT).size;
console.log(JSON.stringify({ out: OUT, bytes: report.bytes, lods: report.lods, textures: report.textures }, null, 1));
if (REPORT) writeFileSync(REPORT, JSON.stringify(report, null, 1));
void tmp; void textureCompress;
