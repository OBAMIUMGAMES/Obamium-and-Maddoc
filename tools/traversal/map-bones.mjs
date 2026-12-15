#!/usr/bin/env node
/**
 * A fighter's BONE MAP for the traversal library (tools/traversal/bonemaps/<id>.json): which source bone (the Y Bot's
 * Mixamo skeleton, tools/traversal/convert.py's `_reference.glb`) drives which bone of the fighter's rig. Written once
 * per character and kept in the repository: the bake (tools/traversal/bake.mjs) reads it, so a new character reuses the
 * whole animation library by adding its map - nothing else of the pipeline changes.
 *
 *   node tools/traversal/map-bones.mjs <id> <rig.glb> <reference.glb> [--write]
 *
 * Bones are matched by name: Mixamo's own (`mixamorig:LeftArm`, with or without the prefix) first, then the usual
 * other conventions (Unreal's `upperarm_l`, Blender's `upper_arm.L`, `thigh_r` ...). What is found is printed; with
 * --write the map is written (an existing map keeps its hand-made fields: corrections, notes, exclude).
 * Every source bone the rig lacks and every rig bone without a source is listed: a finger-less rig keeps its hands
 * as they are bound; an accessory bone (a weapon, a cape) rides its animated parent unchanged.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { loadRig, shortName } from '../greatsword/rig.mjs';
import { loadSource } from '../greatsword/retarget.mjs';

const args = process.argv.slice(2);
const write = args.includes('--write');
const [id, rigFile, refFile] = args.filter((a) => !a.startsWith('--'));
if (!id || !rigFile || !refFile) { console.error('usage: node tools/traversal/map-bones.mjs <id> <rig.glb> <reference.glb> [--write]'); process.exit(1); }

const rig = await loadRig(rigFile);
const ref = await loadSource(refFile).catch(() => null) || await loadReference(refFile);
const srcNames = Object.keys(ref.bones);

/** Other naming conventions -> Mixamo short names (lower-cased keys, sides as _l/_r, .l/.r or left/right). */
const SYNONYMS = {
  pelvis: 'Hips', hips: 'Hips', root_hips: 'Hips',
  spine_01: 'Spine', spine01: 'Spine', spine: 'Spine', spine_02: 'Spine1', spine1: 'Spine1', spine_03: 'Spine2', spine2: 'Spine2', chest: 'Spine2',
  neck_01: 'Neck', neck: 'Neck', head: 'Head',
  clavicle: 'Shoulder', shoulder: 'Shoulder', upperarm: 'Arm', upper_arm: 'Arm', arm: 'Arm', lowerarm: 'ForeArm', forearm: 'ForeArm', hand: 'Hand',
  thigh: 'UpLeg', upleg: 'UpLeg', upperleg: 'UpLeg', calf: 'Leg', shin: 'Leg', leg: 'Leg', lowerleg: 'Leg', foot: 'Foot', ball: 'ToeBase', toe: 'ToeBase', toebase: 'ToeBase',
};
const SIDED = new Set(['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase']);

/** The Mixamo short name a rig bone stands for, or null. */
function mixamoName(raw) {
  const n = shortName(raw).replace(/^mixamorig\d*/i, '');
  if (srcNames.includes(n)) return n;
  let side = null, base = n.toLowerCase();
  const m = base.match(/^(left|right)(.*)$/) || base.match(/^(.*?)[._-]?(l|r|left|right)$/);
  if (m) {
    if (m[1] === 'left' || m[1] === 'right') { side = m[1] === 'left' ? 'Left' : 'Right'; base = m[2]; } else { side = /^l/.test(m[2]) ? 'Left' : 'Right'; base = m[1]; }
  }
  base = base.replace(/^[._-]+|[._-]+$/g, '');
  const syn = SYNONYMS[base];
  if (!syn) return null;
  const name = SIDED.has(syn) ? (side ? side + syn : null) : syn;
  return name && srcNames.includes(name) ? name : null;
}

const bones = {}, unmapped = [];
for (const b of rig.list) {
  const t = shortName(b.name), s = mixamoName(b.name);
  if (s && !Object.values(bones).includes(s)) bones[t] = s; else unmapped.push(t);
}
const missing = srcNames.filter((s) => !Object.values(bones).includes(s));
const file = `tools/traversal/bonemaps/${id}.json`;
const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const out = {
  id,
  rig: rigFile,
  source: 'Mixamo Y Bot (assets/source/traversal/animations.zip, Y Bot.fbx)',
  bones,
  unmapped,
  sourceWithoutTarget: missing,
  exclude: old.exclude || [],
  corrections: old.corrections || {},
  notes: old.notes || '',
};
console.log(`${id}: ${Object.keys(bones).length} bones mapped; rig bones without a source: ${unmapped.join(', ') || 'none'}; source bones the rig lacks: ${missing.length ? missing.join(', ') : 'none'}`);
if (write) { writeFileSync(file, JSON.stringify(out, null, 2) + '\n'); console.log('wrote', file); }

/** The reference skeleton (a bind pose, no animation): its bones by short name. */
async function loadReference(f) {
  const { gltfIO, sanitize } = await import('../greatsword/rig.mjs');
  const io = await gltfIO();
  const doc = await io.read(f);
  const bonesOut = {};
  for (const n of doc.getRoot().listNodes()) if (/mixamorig/.test(n.getName())) bonesOut[shortName(sanitize(n.getName()))] = n;
  return { bones: bonesOut };
}
