#!/usr/bin/env node
/**
 * THE GREAT SWORD PACK INSPECTED from its keyframes (not its file names): every clip of the pack (one GLB per FBX,
 * tools/greatsword/pack-convert.py) posed on its own skeleton frame by frame and measured - what the body does (the
 * hips' travel and turn, crouching, airborne frames, the feet planted), what the hands do (both on the handle or one,
 * where), and what the sword they hold does. The pack's FBX carry no sword, but on every frame both hands hold it the
 * line from the lower palm to the upper is its handle: its direction in the right hand's frame is measured over every
 * two-handed frame of the pack (one grip throughout: the spread says how well it holds), and with it the implied
 * blade's tip is followed through every frame - its speed (the blows and when they land), its lowest point (a strike
 * into the ground), the direction it moves at its fastest (a horizontal cleave, a vertical chop...). And a loop's
 * seam: how far its last frame is from its first.
 *
 *   node tools/greatsword/pack-inspect.mjs <glb_dir> [--json <out.json>] [--sheets <dir>] [--only <substring>]
 *
 * Source units: metres (the X Bot stands 1.8 m tall); +Z his facing at the start, +X his left.
 */
import * as THREE from 'three';
import { readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadSource } from './retarget.mjs';
import { render, contactSheet } from './raster.mjs';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : null; };
const dir = args[0], jsonOut = opt('json'), sheets = opt('sheets'), only = opt('only');
// the sheets: how many moments, from which views (3q: his front right; left: his left side; top: from above, his front up)
const nCells = +(opt('cells') || 8), views = (opt('views') || '3q,left').split(','), span = opt('span') ? opt('span').split(',').map(Number) : null;
if (sheets) mkdirSync(sheets, { recursive: true });
const D = 180 / Math.PI;
const files = readdirSync(dir).filter((f) => f.endsWith('.glb') && (!only || f.includes(only))).sort();
const wp = (b) => b.getWorldPosition(new THREE.Vector3());
const wq = (b) => b.getWorldQuaternion(new THREE.Quaternion());
const TWO = 0.2;     // m between the palms: both hands on the handle
const BLADE = 1.2;   // m from the right palm to the implied blade's point (a greatsword at the X Bot's size)
const POMMEL = 0.3;  // m from the right palm to the pommel
// the sheets' skeleton: [from, to, thickness, colour] (his left blue, his right red)
const L = [0.35, 0.55, 0.95], R = [0.95, 0.4, 0.35], C = [0.75, 0.75, 0.78];
const SEGMENTS = [['Hips', 'Spine', 0.05, C], ['Spine', 'Spine1', 0.06, C], ['Spine1', 'Spine2', 0.07, C], ['Spine2', 'Neck', 0.04, C], ['Neck', 'Head', 0.04, C], ['Head', 'HeadTop_End', 0.07, C]];
for (const [S, col] of [['Left', L], ['Right', R]]) {
  SEGMENTS.push(['Spine2', `${S}Shoulder`, 0.03, col], [`${S}Shoulder`, `${S}Arm`, 0.035, col], [`${S}Arm`, `${S}ForeArm`, 0.035, col], [`${S}ForeArm`, `${S}Hand`, 0.03, col], [`${S}Hand`, `${S}HandMiddle1`, 0.03, col],
    ['Hips', `${S}UpLeg`, 0.04, col], [`${S}UpLeg`, `${S}Leg`, 0.045, col], [`${S}Leg`, `${S}Foot`, 0.04, col], [`${S}Foot`, `${S}ToeBase`, 0.035, col], [`${S}ToeBase`, `${S}Toe_End`, 0.03, col]);
}
const JOINTS = [...new Set(SEGMENTS.flatMap((s) => [s[0], s[1]]))];

/** Every frame of a clip: the joints that say what it does. */
function sampleClip(src, fps = 30) {
  const n = Math.max(1, Math.round(src.duration * fps));
  const F = [];
  for (let f = 0; f <= n; f++) {
    src.pose(Math.min(src.duration, f / fps));
    const b = src.bones;
    const lat = wp(b.LeftUpLeg).sub(wp(b.RightUpLeg));
    F.push({
      t: f / fps, hips: wp(b.Hips), yaw: Math.atan2(-lat.z, lat.x), head: wp(b.Head),
      rp: wp(b.RightHandMiddle1), lp: wp(b.LeftHandMiddle1), rq: wq(b.RightHand),
      lt: wp(b.LeftToeBase), rt: wp(b.RightToeBase), la: wp(b.LeftFoot), ra: wp(b.RightFoot),
      local: Object.fromEntries(Object.entries(b).map(([k, o]) => [k, o.quaternion.clone()])),
      joints: Object.fromEntries(JOINTS.filter((k) => b[k]).map((k) => [k, wp(b[k])])),
    });
  }
  return F;
}

// THE SWORD'S AXIS in the right hand's frame: every two-handed frame of the pack (the lower palm to the upper)
const clips = [];
for (const f of files) {
  const src = await loadSource(join(dir, f));
  clips.push({ name: f.replace(/\.glb$/, ''), src, F: sampleClip(src) });
}
const axisOf = (fr) => fr.rp.clone().sub(fr.lp).normalize().applyQuaternion(fr.rq.clone().invert());
const all = [];
for (const c of clips) {
  c.axes = c.F.filter((fr) => fr.rp.distanceTo(fr.lp) < TWO && fr.rp.distanceTo(fr.lp) > 0.04).map(axisOf);
  all.push(...c.axes);
}
const mean = (vs) => vs.reduce((a, v) => a.add(v), new THREE.Vector3()).normalize();
const AXIS = mean(all);
const spread = (vs, m) => (vs.length ? Math.max(...vs.map((v) => v.angleTo(m) * D)) : null);
console.log(`SWORD AXIS (right hand's frame, ${all.length} two-handed frames of ${clips.length} clips): [${AXIS.toArray().map((v) => v.toFixed(4)).join(', ')}]  spread: 90% within ${(() => { const a = all.map((v) => v.angleTo(AXIS) * D).sort((x, y) => x - y); return a[Math.floor(a.length * 0.9)]?.toFixed(1); })()} deg`);

/** The implied blade on a frame: its tip and pommel. */
function blade(fr) {
  const ax = AXIS.clone().applyQuaternion(fr.rq);
  return { tip: fr.rp.clone().addScaledVector(ax, BLADE), pommel: fr.rp.clone().addScaledVector(ax, -POMMEL), ax };
}

// EVERY CLIP MEASURED
const report = {};
for (const c of clips) {
  const F = c.F, n = F.length, fps = 30, f0 = F[0];
  // in the character's own frame (the armature's: +Z his facing, +X his left - every clip of the pack is authored so,
  // its pelvis turned side-on in the guard): forward, his left, up
  const fwd = new THREE.Vector3(0, 0, 1), left = new THREE.Vector3(1, 0, 0);
  const body = (v) => ({ f: v.dot(fwd), l: v.dot(left), u: v.y });
  const travel = body(F[n - 1].hips.clone().sub(f0.hips));
  const turns = F.map((fr) => Math.atan2(Math.sin(fr.yaw - f0.yaw), Math.cos(fr.yaw - f0.yaw)) * D);
  // turn unwrapped (a spin passes 180)
  const unw = [turns[0]];
  for (let i = 1; i < n; i++) { let d = turns[i] - turns[i - 1]; d -= 360 * Math.round(d / 360); unw.push(unw[i - 1] + d); }
  const hd = F.map((fr) => fr.rp.distanceTo(fr.lp));
  const twoH = hd.map((d) => d < TWO);
  const B = F.map(blade);
  const tipV = B.map((b, i) => { const a = B[Math.max(0, i - 1)].tip, z = B[Math.min(n - 1, i + 1)].tip; return z.clone().sub(a).multiplyScalar(fps / Math.max(1, Math.min(n - 1, i + 1) - Math.max(0, i - 1))); });
  const speed = tipV.map((v) => v.length());
  const vmax = Math.max(...speed), at = speed.indexOf(vmax);
  // the blows: local maxima of the tip's speed above 45% of the clip's fastest, at least 0.2 s apart
  const peaks = [];
  for (let i = 1; i < n - 1; i++) if (speed[i] >= speed[i - 1] && speed[i] > speed[i + 1] && speed[i] > Math.max(3, 0.45 * vmax)) {
    if (peaks.length && (i - peaks[peaks.length - 1].i) / fps < 0.2) { if (speed[i] > peaks[peaks.length - 1].v) peaks[peaks.length - 1] = { i, v: speed[i] }; } else peaks.push({ i, v: speed[i] });
  }
  const peakInfo = peaks.map(({ i, v }) => {
    const d = body(tipV[i].clone().normalize()), tp = body(B[i].tip.clone().sub(F[i].hips));
    return { t: +F[i].t.toFixed(3), v: +v.toFixed(1), dir: [d.f, d.l, d.u].map((x) => +x.toFixed(2)), tipAt: [tp.f, tp.l, B[i].tip.y].map((x) => +x.toFixed(2)), twoHanded: twoH[i] };
  });
  const tipLow = Math.min(...B.map((b) => b.tip.y)), tipLowAt = B.findIndex((b) => b.tip.y === tipLow);
  const rest = { la: Math.min(...F.map((fr) => fr.la.y)), ra: Math.min(...F.map((fr) => fr.ra.y)), lt: Math.min(...F.map((fr) => fr.lt.y)), rt: Math.min(...F.map((fr) => fr.rt.y)) };
  const air = F.map((fr) => fr.lt.y > rest.lt + 0.08 && fr.rt.y > rest.rt + 0.08 && fr.la.y > rest.la + 0.08 && fr.ra.y > rest.ra + 0.08);
  const plant = (key) => F.map((fr, i) => fr[key].y < rest[key[0] === 'l' ? 'lt' : 'rt'] + 0.03 && F[Math.min(n - 1, i + 1)][key].distanceTo(F[Math.max(0, i - 1)][key]) * fps / 2 < 0.4);
  const pl = plant('lt'), pr = plant('rt');
  // the loop's seam: the last frame against the first (every bone's local turn; the hips' height)
  const keys = Object.keys(f0.local);
  const seam = keys.reduce((s, k) => s + F[n - 1].local[k].angleTo(f0.local[k]), 0) / keys.length * D;
  const seamMax = Math.max(...keys.filter((k) => !/Hips/.test(k)).map((k) => F[n - 1].local[k].angleTo(f0.local[k]) * D));
  const runs = (arr) => { const r = []; for (let i = 0; i < n;) { let j = i; while (j < n && arr[j] === arr[i]) j++; if (arr[i]) r.push([+F[i].t.toFixed(2), +F[j - 1].t.toFixed(2)]); i = j; } return r; };
  const hipsY = F.map((fr) => fr.hips.y);
  const r = {
    frames: n, duration: +((n - 1) / fps).toFixed(3),
    travel: [travel.f, travel.l, travel.u].map((x) => +x.toFixed(2)),
    maxReach: +Math.max(...F.map((fr) => body(fr.hips.clone().sub(f0.hips)).f)).toFixed(2),
    turn: +unw[n - 1].toFixed(0), turnRange: [+Math.min(...unw).toFixed(0), +Math.max(...unw).toFixed(0)],
    twoHanded: +(twoH.filter(Boolean).length / n).toFixed(2), twoHandedRuns: runs(twoH),
    palms: [+Math.min(...hd).toFixed(2), +Math.max(...hd).toFixed(2)],
    tipMax: +vmax.toFixed(1), tipMaxAt: +F[at].t.toFixed(3), blows: peakInfo,
    tipLow: +tipLow.toFixed(2), tipLowAt: +F[tipLowAt].t.toFixed(3),
    hipsY: [+Math.min(...hipsY).toFixed(2), +Math.max(...hipsY).toFixed(2)], hipsY0: +hipsY[0].toFixed(2), hipsYEnd: +hipsY[n - 1].toFixed(2),
    headLow: +Math.min(...F.map((fr) => fr.head.y)).toFixed(2),
    airborne: runs(air), plantL: +(pl.filter(Boolean).length / n).toFixed(2), plantR: +(pr.filter(Boolean).length / n).toFixed(2),
    seam: +seam.toFixed(1), seamMax: +seamMax.toFixed(0), seamHips: +Math.abs(F[n - 1].hips.y - f0.hips.y).toFixed(3),
    axis: c.axes.length ? { n: c.axes.length, spread: +spread(c.axes, AXIS).toFixed(0) } : null,
  };
  report[c.name] = r;
  const blows = r.blows.map((b) => `${b.t}s ${b.v}m/s dir[f${b.dir[0]} l${b.dir[1]} u${b.dir[2]}] tip[f${b.tipAt[0]} l${b.tipAt[1]} y${b.tipAt[2]}]${b.twoHanded ? '' : ' 1H'}`).join('; ');
  console.log(`${c.name.padEnd(34)} ${String(r.frames).padStart(3)}f ${r.duration.toFixed(2)}s travel f${r.travel[0]} l${r.travel[1]} (max f${r.maxReach}) turn ${r.turn} [${r.turnRange}] 2H ${Math.round(r.twoHanded * 100)}% palms ${r.palms[0]}-${r.palms[1]} hips ${r.hipsY[0]}-${r.hipsY[1]} (${r.hipsY0}->${r.hipsYEnd}) head>=${r.headLow} tipLow ${r.tipLow}@${r.tipLowAt} air ${JSON.stringify(r.airborne)} plant ${r.plantL}/${r.plantR} seam ${r.seam}/${r.seamMax} axis ${r.axis ? r.axis.spread : '-'}\n${''.padEnd(36)}blows: ${blows || '-'}`);

  // THE CONTACT SHEET: the source skeleton (and the implied sword) at eight moments, from his front-right and his left
  if (sheets) {
    const cells = [];
    const a = span ? Math.round(span[0] * fps) : 0, z = span ? Math.min(n - 1, Math.round(span[1] * fps)) : n - 1;
    const times = Array.from({ length: nCells }, (_, i) => Math.round(a + (i * (z - a)) / (nCells - 1)));
    for (const view of views) for (const i of times) cells.push({ img: stick(F[i], B[i], view, f0), label: `${F[i].t.toFixed(2)}s ${view}${twoH[i] ? '' : ' 1H'} ${speed[i].toFixed(0)}m/s` });
    await contactSheet(cells, Math.min(nCells, 10), join(sheets, `${c.name}${opt('suffix') || ''}.jpg`), { title: `${c.name} (${r.duration.toFixed(2)} s)` });
  }
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ axis: AXIS.toArray(), blade: BLADE, clips: report }, null, 1));

/** A frame drawn as the skeleton's segments (boxes) and the implied sword (gold), on a ground grid. */
function stick(fr, bl, view, f0) {
  const segs = [], J = fr.joints;
  for (const [a, b, r, col] of SEGMENTS) if (J[a] && J[b]) segs.push(box(J[a], J[b], r, col));
  segs.push(box(bl.pommel, bl.tip, 0.022, [1.0, 0.82, 0.38]));
  const [yd, pd] = { '3q': [-38, 8], left: [90, 8], front: [0, 8], top: [0, 80] }[view];
  const yaw = yd * Math.PI / 180, pitch = pd * Math.PI / 180, d = view === 'top' ? 5.6 : 4.6;
  const c = [fr.hips.x, 0.95, fr.hips.z]; // (the camera follows the hips: a clip that travels stays in frame)
  const eye = [c[0] + Math.sin(yaw) * Math.cos(pitch) * d, c[1] + Math.sin(pitch) * d, c[2] + Math.cos(yaw) * Math.cos(pitch) * d];
  return render(segs, { eye, target: c, fov: 38 }, { width: 170, height: 200 });
}

/** A box from a to b, `r` thick (a mesh for the rasteriser). */
function box(a, b, r, color) {
  const d = b.clone().sub(a), len = d.length() || 1e-6;
  const z = d.clone().divideScalar(len), x = new THREE.Vector3(0, 1, 0).cross(z);
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
  x.normalize().multiplyScalar(r);
  const y = z.clone().cross(x).normalize().multiplyScalar(r);
  const pts = [];
  for (const e of [a, b]) for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push(e.clone().addScaledVector(x, sx).addScaledVector(y, sy));
  const positions = new Float32Array(pts.flatMap((p) => p.toArray()));
  const q = (a0, b0, c0, d0) => [a0, b0, c0, a0, c0, d0];
  const indices = new Uint32Array([...q(0, 1, 2, 3), ...q(4, 7, 6, 5), ...q(0, 4, 5, 1), ...q(1, 5, 6, 2), ...q(2, 6, 7, 3), ...q(3, 7, 4, 0)]);
  return { positions, indices, color };
}
