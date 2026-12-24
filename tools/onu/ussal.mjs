// THE USSAL AS THE GAME HOLDS IT: the rigged crab (made from the owner's own model, tools/.cache/owner/, all its clips) cut
// to what the stables need - its idle and its claw snap, half its triangles, its pictures at 512.
//   node tools/onu/ussal.mjs <ussal.glb> [assets/world/onu/ussal.glb]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, resample, meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]);
for (const a of doc.getRoot().listAnimations()) if (!['Idle', 'Claw_Snap'].includes(a.getName())) { for (const s of a.listSamplers()) s.dispose(); a.dispose(); }
await doc.transform(resample(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.5, error: 0.004 }), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 86 }), prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const out = process.argv[3] || 'assets/world/onu/ussal.glb';
await io.write(out, doc);
for (const m of doc.getRoot().listMeshes()) console.log(m.getName(), m.listPrimitives().map((p) => p.getIndices().getCount() / 3), 'triangles');
for (const a of doc.getRoot().listAnimations()) console.log(a.getName(), Math.max(...a.listSamplers().map((s) => s.getInput().getMax([])[0])).toFixed(2), 's');
