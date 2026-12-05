/**
 * THE TRAVERSAL DEBUG VIEW (developer; F6, or `__game.trav.debug()`): what the controller sees around the player -
 * the registered faces (green: their outline, a line every metre of the climbable area, their outward normal) and ledges (yellow: the anchors the hands take) and
 * ladders (cyan) near him; the VAULT probe's last answer (its ray, the obstacle's near and far sides, the landing;
 * green when it may vault, red when refused); the automatic dive's edge and entry point; the predicted landing; his
 * collider (the circle at his feet and his head); the ground's normal under him (green while it can be stood on, red
 * where it is slid down); the water (blue) and lava (orange) within a few metres, marked at their surface; the path
 * his body took over the last two seconds, coloured by mode (a mantle, a vault, a dive, a fall: their trajectories as
 * played) - and a panel of its state: the HUD up and why, the mode, the clip playing, the speed, SPRINT, what CLIMB
 * and VAULT would do, the fluid underfoot, the slope (rise over run and degrees), the landing predicted in the air and
 * the last one with its impact. Off, it costs nothing.
 *
 * The permanent network (design/mata-nui/env-overhaul/ROUTES.md) adds, near him: each face's climbing volume (the box
 * in front of it where CLIMB takes it, for his size), the entry anchors (cyan, with the way a climber faces) and the
 * mantle destinations (magenta), the vaultable obstacles' boxes (orange) - and to the panel the nearest routes with
 * their validation. PAGE DOWN / PAGE UP (with the view on) teleport to the next / previous route or vault of the
 * network: the developer's route tour (__game.trav.routeList() lists them, __game.trav.teleport(id) goes to one).
 */
import * as THREE from 'three';
import { fluidHere } from './probes.js';

const MAX = 8192; // line vertices
const COL = {
  face: [0.3, 1, 0.45], ledge: [1, 0.86, 0.2], ladder: [0.3, 0.9, 1], ok: [0.35, 1, 0.35], bad: [1, 0.3, 0.25],
  ray: [1, 1, 1], dive: [0.4, 0.7, 1], land: [1, 0.55, 0.9], body: [1, 1, 1], volume: [0.2, 0.62, 0.3], vault: [1, 0.6, 0.15],
  entry: [0.3, 1, 1], mantle: [1, 0.3, 0.95],
  water: [0.25, 0.6, 1], lava: [1, 0.45, 0.1], collider: [0.85, 0.85, 0.95],
};
/** The path's colour by mode (the moves placed along a trajectory stand out; the rest is grey). */
const PATH = { mantle: [1, 0.86, 0.2], hangJump: [1, 0.86, 0.2], vault: [0.35, 1, 0.35], dive: [0.4, 0.7, 1], air: [1, 0.55, 0.9], slide: [1, 0.6, 0.3], ladder: [0.3, 0.9, 1], climb: [0.3, 1, 0.45] };
const PATH_N = 120;   // positions kept (two seconds at 60 frames a second)
/** The fluids marked around him: within FLUID_R m, every FLUID_STEP m. */
const FLUID_R = 9, FLUID_STEP = 1.5;
const _fl = { kind: 0, level: 0, depth: 0 };

/**
 * @param {{scene:THREE.Scene, teleport?:(id:string)=>boolean, list?:()=>{id:string}[]}} opts `teleport` and `list`: the
 *   route tour's (main.js: __game.trav.teleport, the network's route list)
 * @returns {{on:boolean, toggle:(on?:boolean)=>boolean, update:(p:object, sw:object|null)=>void, tour:(step:number)=>string|null, dispose:()=>void}}
 */
export function createTraversalDebug({ scene, teleport = null, list = null }) {
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  // (drawn over everything, in its own colours: no fog, no tone mapping)
  const mat = new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95, fog: false, toneMapped: false });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.renderOrder = 999;
  lines.visible = false;
  scene.add(lines);
  let panel = null, n = 0, on = false;
  // the body's recent path: x, y, z and the mode of each of the last PATH_N frames (a ring)
  const path = new Float32Array(PATH_N * 3), pathMode = new Array(PATH_N).fill(null);
  let pathN = 0, pathAt = 0;

  const seg = (ax, ay, az, bx, by, bz, c) => {
    if (n + 2 > MAX) return;
    pos.set([ax, ay, az, bx, by, bz], n * 3);
    col.set([c[0], c[1], c[2], c[0], c[1], c[2]], n * 3);
    n += 2;
  };
  const cross = (x, y, z, s, c) => { seg(x - s, y, z, x + s, y, z, c); seg(x, y, z - s, x, y, z + s, c); seg(x, y - s, z, x, y + s, z, c); };

  /** A box's twelve edges (centre x, z; yaw; half sizes; from y0 to y1). */
  const boxLines = (x, z, yaw, hw, hd, y0, y1, c) => {
    const nx = Math.sin(yaw), nz = Math.cos(yaw), ux = Math.cos(yaw), uz = -Math.sin(yaw);
    const P = (su, sn) => [x + ux * hw * su + nx * hd * sn, z + uz * hw * su + nz * hd * sn];
    const q = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)];
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4];
      seg(a[0], y0, a[1], b[0], y0, b[1], c); seg(a[0], y1, a[1], b[0], y1, b[1], c); seg(a[0], y0, a[1], a[0], y1, a[1], c);
    }
  };
  function drawRoutes(R, p) {
    if (!R) return;
    const out = p.trav ? p.trav.R + p.trav.cfg.climb.reach : 2;
    for (const it of R.near(p.pos.x, p.pos.z, 60)) {
      if (it.kind === 'vault') {
        boxLines(it.x, it.z, it.yaw, it.w / 2, it.d / 2, it.base, it.top, COL.vault);
        cross(it.x, it.top + 0.05, it.z, 0.25, COL.vault);
        continue;
      }
      if (it.kind === 'anchor') {
        const c = it.what === 'mantle' ? COL.mantle : COL.entry;
        cross(it.x, it.y + 0.08, it.z, 0.4, c);
        seg(it.x, it.y + 0.08, it.z, it.x + Math.sin(it.facing) * 0.9, it.y + 0.08, it.z + Math.cos(it.facing) * 0.9, c);
        continue;
      }
      if (it.kind === 'face') {
        // its climbing volume: the box in front of it within his reach (where CLIMB takes it)
        const ox = it.nx * out, oz = it.nz * out;
        seg(it.ax + ox, it.y0, it.az + oz, it.bx + ox, it.y0, it.bz + oz, COL.volume);
        seg(it.ax + ox, it.y1, it.az + oz, it.bx + ox, it.y1, it.bz + oz, COL.volume);
        seg(it.ax + ox, it.y0, it.az + oz, it.ax + ox, it.y1, it.az + oz, COL.volume);
        seg(it.bx + ox, it.y0, it.bz + oz, it.bx + ox, it.y1, it.bz + oz, COL.volume);
        seg(it.ax, it.y0, it.az, it.ax + ox, it.y0, it.az + oz, COL.volume); seg(it.bx, it.y0, it.bz, it.bx + ox, it.y0, it.bz + oz, COL.volume);
        seg(it.ax, it.y1, it.az, it.ax + ox, it.y1, it.az + oz, COL.volume); seg(it.bx, it.y1, it.bz, it.bx + ox, it.y1, it.bz + oz, COL.volume);
        seg(it.ax, it.y0, it.az, it.bx, it.y0, it.bz, COL.face);
        seg(it.ax, it.y1, it.az, it.bx, it.y1, it.bz, COL.face);
        seg(it.ax, it.y0, it.az, it.ax, it.y1, it.az, COL.face);
        seg(it.bx, it.y0, it.bz, it.bx, it.y1, it.bz, COL.face);
        for (let y = it.y0 + 1; y < it.y1 - 0.2; y += 1) seg(it.ax, y, it.az, it.bx, y, it.bz, COL.face);   // (the climbable area: a line a metre)
        const mx = (it.ax + it.bx) / 2, mz = (it.az + it.bz) / 2, my = (it.y0 + it.y1) / 2;
        seg(mx, my, mz, mx + it.nx, my, mz + it.nz, COL.face);   // (its outward normal)
      } else if (it.kind === 'ledge') {
        seg(it.ax, it.y + 0.03, it.az, it.bx, it.y + 0.03, it.bz, COL.ledge);
        seg(it.ax, it.y + 0.06, it.az, it.bx, it.y + 0.06, it.bz, COL.ledge);
      } else if (it.kind === 'ladder') {
        seg(it.foot.x, it.foot.y, it.foot.z, it.top.x, it.top.y, it.top.z, COL.ladder);
        cross(it.exit.x, it.exit.y + 0.05, it.exit.z, 0.3, COL.ladder);
        cross(it.foot.x, it.foot.y + 0.05, it.foot.z, 0.3, COL.ladder);
      }
    }
  }

  function drawProbes(tr, p) {
    const f = tr.f, y = f.pos.y + 0.15;
    const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
    seg(f.pos.x, y, f.pos.z, f.pos.x + fx * 1.5, y, f.pos.z + fz * 1.5, COL.body);
    const v = tr.dbg.vault;
    if (v && v.near !== undefined) {
      const c = v.ok ? COL.ok : COL.bad;
      seg(f.pos.x, y, f.pos.z, f.pos.x + fx * v.near, y, f.pos.z + fz * v.near, COL.ray);
      const top = v.top ?? y;
      seg(f.pos.x + fx * v.near, top, f.pos.z + fz * v.near, f.pos.x + fx * v.far, top, f.pos.z + fz * v.far, c);
      seg(f.pos.x + fx * v.near, y, f.pos.z + fz * v.near, f.pos.x + fx * v.near, top, f.pos.z + fz * v.near, c);
      if (v.land) cross(v.land.x, v.land.y + 0.05, v.land.z, 0.35, c);
    }
    const d = tr.dbg.dive;
    if (d && d.edge) {
      cross(d.edge.x, d.edge.y + 0.05, d.edge.z, 0.3, COL.dive);
      seg(d.edge.x, d.edge.y, d.edge.z, d.entry.x, d.level, d.entry.z, COL.dive);
      cross(d.entry.x, d.level, d.entry.z, 0.4, COL.dive);
    }
    if (tr.mode === 'air' && tr.tImp > 0) {
      const x = f.pos.x + f.vel.x * tr.tImp, z = f.pos.z + f.vel.z * tr.tImp;
      cross(x, tr.g.height(x, z, f.pos.y) + 0.05, z, 0.4, COL.land);
    }
  }

  /** His collider (its circle at his feet and at his head, joined), the ground's normal under him. */
  function drawBody(tr) {
    const f = tr.f, R = tr.R, H = tr.H, x = f.pos.x, y = f.pos.y, z = f.pos.z;
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * Math.PI * 2, a1 = ((i + 1) / 16) * Math.PI * 2;
      const x0 = x + Math.cos(a0) * R, z0 = z + Math.sin(a0) * R, x1 = x + Math.cos(a1) * R, z1 = z + Math.sin(a1) * R;
      seg(x0, y + 0.04, z0, x1, y + 0.04, z1, COL.collider);
      seg(x0, y + H, z0, x1, y + H, z1, COL.collider);
      if (i % 4 === 0) seg(x0, y + 0.04, z0, x0, y + H, z0, COL.collider);
    }
    const g = tr.g, e = 0.5;
    const gy = g.height(x, z, y);
    const hx = (g.height(x + e, z, y) - g.height(x - e, z, y)) / (2 * e), hz = (g.height(x, z + e, y) - g.height(x, z - e, y)) / (2 * e);
    const l = Math.hypot(hx, 1, hz);
    const steep = Math.hypot(hx, hz) > tr.cfg.slide.enter;
    seg(x, gy, z, x - (hx / l) * 1.6, gy + 1.6 / l, z - (hz / l) * 1.6, steep ? COL.bad : COL.ok);
  }

  /** The water and the lava within FLUID_R m: a small cross at their surface every FLUID_STEP m. */
  function drawFluids(tr) {
    const f = tr.f, g = tr.g;
    for (let dx = -FLUID_R; dx <= FLUID_R; dx += FLUID_STEP) {
      for (let dz = -FLUID_R; dz <= FLUID_R; dz += FLUID_STEP) {
        const x = f.pos.x + dx, z = f.pos.z + dz;
        const w = fluidHere(g, x, z, f.pos.y + 2, _fl);
        if (!w.kind || w.depth <= 0) continue;
        const c = w.kind === 2 ? COL.lava : COL.water;
        seg(x - 0.25, w.level + 0.02, z, x + 0.25, w.level + 0.02, z, c);
        seg(x, w.level + 0.02, z - 0.25, x, w.level + 0.02, z + 0.25, c);
      }
    }
  }

  /** The body's path over the last PATH_N frames, coloured by the mode it was in. */
  function drawPath(tr) {
    const f = tr.f;
    path.set([f.pos.x, f.pos.y + 0.05, f.pos.z], pathAt * 3);
    pathMode[pathAt] = tr.mode;
    pathAt = (pathAt + 1) % PATH_N;
    pathN = Math.min(PATH_N, pathN + 1);
    for (let k = 1; k < pathN; k++) {
      const i = (pathAt - k - 1 + PATH_N) % PATH_N, j = (i + 1) % PATH_N;
      const c = PATH[pathMode[j]] || [0.6, 0.6, 0.6];
      seg(path[i * 3], path[i * 3 + 1], path[i * 3 + 2], path[j * 3], path[j * 3 + 1], path[j * 3 + 2], c);
    }
  }

  /** The clip with the most weight on him now (its name, time and weight). */
  function topClip(f) {
    const acts = f.inst && f.inst.actions;
    if (!acts) return '-';
    let best = null, bw = 0;
    for (const [name, a] of Object.entries(acts)) {
      const w = a.getEffectiveWeight ? a.getEffectiveWeight() : 0;
      if (w > bw) { bw = w; best = [name, a]; }
    }
    return best ? `${best[0]} ${best[1].time.toFixed(2)}s (w ${bw.toFixed(2)})` : '-';
  }

  function text(tr, p, sw) {
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'trav-debug';
      panel.style.cssText = 'position:fixed;left:4px;bottom:28%;z-index:9000;pointer-events:none;white-space:pre;font:600 11px/1.35 ui-monospace,Menlo,Consolas,monospace;color:#eaf6ff;background:rgba(0,0,0,.62);padding:4px 7px;border-left:2px solid #46e6ff';
      document.body.appendChild(panel);
    }
    const f = tr.f, a = tr.avail, fl = tr.fl, D = tr.dbg;
    const hs = Math.hypot(f.vel.x, f.vel.z);
    const v = D.vault ? (D.vault.ok ? `${D.vault.kind} h${D.vault.h.toFixed(2)} d${D.vault.depth.toFixed(2)}` : `no (${D.vault.reason})`) : '-';
    panel.textContent = [
      'TRAVERSAL (F6)',
      `hud    ${sw ? (sw.engaged ? `COMBAT (${sw.why})` : 'EXPLORE') : '-'}${tr.active ? '  [controller]' : '  [own moves]'}`,
      `mode   ${tr.mode}${tr.mode === 'air' ? ' ' + tr.airKind : ''}  state ${f.state}  t ${tr.t.toFixed(2)}`,
      `clip   ${topClip(f)}`,
      `speed  ${tr.speed.toFixed(2)} (body ${hs.toFixed(2)})  vy ${f.vel.y.toFixed(2)}  ${tr.sprint ? 'SPRINT' : ''}`,
      `CLIMB  ${a.climb ? 'yes' : 'no'}   VAULT ${a.vault ? 'yes' : 'no'}   plan ${D.plan || '-'}`,
      `vault  ${v}`,
      `fluid  ${['-', 'water', 'lava', 'sea'][fl.kind] || fl.kind}  depth ${fl.depth.toFixed(2)}  heat ${tr.heat.toFixed(2)}`,
      `slope  ${D.slope.toFixed(2)} (${(Math.atan(D.slope) * 180 / Math.PI).toFixed(0)} deg, slid from ${(Math.atan(tr.cfg.slide.enter) * 180 / Math.PI).toFixed(0)})   ground ${f.onGround ? 'yes' : 'no'}  y ${f.pos.y.toFixed(2)}`,
      tr.mode === 'air' && tr.tImp > 0 ? `fall   lands in ${tr.tImp.toFixed(2)} s at ${tr.vImp.toFixed(1)} m/s${tr.pre ? ' - ' + tr.pre : ''}` : `fall   -`,
      `land   ${D.land || '-'}  impact ${D.impact.toFixed(1)} m/s  (normal from ${tr.cfg.landing.soft}, hard from ${tr.cfg.landing.hard})`,
      `hp     ${f.hp.toFixed(1)} / ${f.maxHp}`,
      `routes ${nearestRoutes(tr.routes, f.pos)}`,
      `tour   PgDn / PgUp${tourAt >= 0 && list ? `: ${tourAt + 1} of ${list().length} (${tourId})` : ''}`,
    ].join('\n');
  }

  /** The three network routes nearest him: their ids, how far, their height and validation. */
  function nearestRoutes(R, pos) {
    if (!R || !R.info || !R.info.size) return '-';
    const all = [...R.info.values()].map((i) => ({ i, d: Math.hypot(i.x - pos.x, i.z - pos.z) })).sort((a, b) => a.d - b.d).slice(0, 3);
    return all.map(({ i, d }) => `${i.id} ${d.toFixed(0)}m ${i.h.toFixed(0)}m ${i.status}`).join('  ');
  }

  // the route tour: the next or previous entry of the network's list, teleported to
  let tourAt = -1, tourId = '';
  function tour(step) {
    const L = list ? list() : [];
    if (!L.length || !teleport) return null;
    tourAt = ((tourAt < 0 ? (step > 0 ? -1 : 0) : tourAt) + step + L.length) % L.length;
    tourId = L[tourAt].id;
    teleport(tourId);
    return tourId;
  }
  const onKey = (e) => {
    if (!on || e.repeat || (e.code !== 'PageDown' && e.code !== 'PageUp')) return;
    e.preventDefault();
    tour(e.code === 'PageDown' ? 1 : -1);
  };
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKey);

  return {
    get on() { return on; },
    toggle(v = !on) {
      on = !!v;
      lines.visible = on;
      if (!on && panel) { panel.remove(); panel = null; }
      return on;
    },
    /** One frame: the player's controller and the HUD switch (`sw`). */
    update(p, sw = null) {
      if (!on) return;
      n = 0;
      const tr = p && p.trav;
      if (tr) {
        drawRoutes(tr.routes, p);
        drawProbes(tr, p);
        drawBody(tr);
        drawFluids(tr);
        drawPath(tr);
        text(tr, p, sw);
      }
      geo.setDrawRange(0, n);
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    tour,
    dispose() { scene.remove(lines); geo.dispose(); mat.dispose(); if (panel) panel.remove(); if (typeof window !== 'undefined') window.removeEventListener('keydown', onKey); },
  };
}
