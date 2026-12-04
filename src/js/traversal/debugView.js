/**
 * THE TRAVERSAL DEBUG VIEW (developer; F6, or `__game.trav.debug()`): what the controller sees around the player -
 * the registered faces (green), ledges (yellow) and ladders (cyan) near him, the VAULT probe's last answer (its ray, the
 * obstacle's near and far sides, the landing; green when it may vault, red when refused), the automatic dive's edge and
 * entry, the predicted landing - and a panel of its state: the mode, the speed, SPRINT, what CLIMB and VAULT would do,
 * the fluid underfoot, the slope, the last landing and its impact, which HUD is up and why. Off, it costs nothing.
 */
import * as THREE from 'three';

const MAX = 4096; // line vertices
const COL = {
  face: [0.3, 1, 0.45], ledge: [1, 0.86, 0.2], ladder: [0.3, 0.9, 1], ok: [0.35, 1, 0.35], bad: [1, 0.3, 0.25],
  ray: [1, 1, 1], dive: [0.4, 0.7, 1], land: [1, 0.55, 0.9], body: [1, 1, 1],
};

/**
 * @param {{scene:THREE.Scene}} opts
 * @returns {{on:boolean, toggle:(on?:boolean)=>boolean, update:(p:object, sw:object|null)=>void, dispose:()=>void}}
 */
export function createTraversalDebug({ scene }) {
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.renderOrder = 999;
  lines.visible = false;
  scene.add(lines);
  let panel = null, n = 0, on = false;

  const seg = (ax, ay, az, bx, by, bz, c) => {
    if (n + 2 > MAX) return;
    pos.set([ax, ay, az, bx, by, bz], n * 3);
    col.set([c[0], c[1], c[2], c[0], c[1], c[2]], n * 3);
    n += 2;
  };
  const cross = (x, y, z, s, c) => { seg(x - s, y, z, x + s, y, z, c); seg(x, y, z - s, x, y, z + s, c); seg(x, y - s, z, x, y + s, z, c); };

  function drawRoutes(R, p) {
    if (!R) return;
    for (const it of R.near(p.pos.x, p.pos.z, 60)) {
      if (it.kind === 'face') {
        seg(it.ax, it.y0, it.az, it.bx, it.y0, it.bz, COL.face);
        seg(it.ax, it.y1, it.az, it.bx, it.y1, it.bz, COL.face);
        seg(it.ax, it.y0, it.az, it.ax, it.y1, it.az, COL.face);
        seg(it.bx, it.y0, it.bz, it.bx, it.y1, it.bz, COL.face);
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
      `speed  ${tr.speed.toFixed(2)} (body ${hs.toFixed(2)})  vy ${f.vel.y.toFixed(2)}  ${tr.sprint ? 'SPRINT' : ''}`,
      `CLIMB  ${a.climb ? 'yes' : 'no'}   VAULT ${a.vault ? 'yes' : 'no'}   plan ${D.plan || '-'}`,
      `vault  ${v}`,
      `fluid  ${['-', 'water', 'lava', 'sea'][fl.kind] || fl.kind}  depth ${fl.depth.toFixed(2)}  heat ${tr.heat.toFixed(2)}`,
      `slope  ${D.slope.toFixed(2)}   ground ${f.onGround ? 'yes' : 'no'}  y ${f.pos.y.toFixed(2)}`,
      `land   ${D.land || '-'}  impact ${D.impact.toFixed(1)} m/s`,
      `hp     ${f.hp.toFixed(1)} / ${f.maxHp}`,
    ].join('\n');
  }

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
        text(tr, p, sw);
      }
      geo.setDrawRange(0, n);
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    dispose() { scene.remove(lines); geo.dispose(); mat.dispose(); if (panel) panel.remove(); },
  };
}
