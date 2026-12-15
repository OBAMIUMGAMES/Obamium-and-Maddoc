/**
 * The world map screen (design/mata-nui/MATA_NUI_WORLD_BIBLE.md, section 4): the chart of the island as built
 * (tools/matanui/08_chart.py), the places' names, and the player where he really stands and faces.
 *
 * One canvas, drawn only while the screen is open. The chart is an image; everything written or marked on it is
 * drawn over it at the screen's own resolution, so names stay sharp at any zoom. One finger drags, two fingers
 * pinch, a double tap or the wheel zooms, a tap on a place tells how far it is and which way.
 *
 * Layers: `surface`, and `under` for Onu-Wahi's caverns. The underground layer shows the surface as a ghost and
 * what lies below it; it is chosen by itself when the player is underground.
 *
 * The developer's layer (the owner's specification, section 20; on while the traversal debug view is, F6 or the pause
 * menu's TRAVERSAL switch): the permanent climbing network's routes (at their foot, a line to the top each leads to),
 * the vaultable obstacles and the ladders, coloured by their validation, with a legend; a tap on one tells what it is
 * and GO THERE teleports the player to it.
 *
 * FAST TRAVEL (fastTravel.js; main.js gives `travel` when it opens the map): a destination's mark carries a gold ring
 * once he has been there, and is drawn faded with a padlock until then (a legend says which is which). Its card says
 * FAST TRAVEL, or why not now (a fight, enemies near, off his feet: the block main.js read as the map opened), or that
 * it is locked; FAST TRAVEL asks again (TRAVEL TO <NAME>? - CONFIRM / CANCEL) before it hands the destination back.
 *
 * All positions come through mapView.js (world metres <-> chart pixels <-> screen pixels).
 */
import {
  worldToChart, toScreen, fitScale, clampView, zoomAbout, pinch, centreOn, viewAround, placeLabels, pickMarker,
  scaleBar, arrowPoints, bearing, markersFor, caveShapes, devCounts } from './mapView.js';

const TAU = Math.PI * 2;

/**
 * @param {object} o
 * @param {HTMLElement} o.root the screen's element (#world-map) with its canvas and controls (src/index.html)
 * @param {object} o.cfg CONFIG.matanui.map
 */
export function createWorldMap({ root, cfg }) {
  const $ = (sel) => root.querySelector(sel);
  const canvas = $('#wm-canvas'), ctx = canvas.getContext('2d');
  const info = $('#wm-info'), note = $('#wm-note'), go = $('#wm-go');
  const trip = $('#wm-travel'), tripGo = $('#wm-travel-go'), tripNo = $('#wm-travel-no');
  const S = { open: false, layer: 'surface', view: { u: 0, v: 0, s: 1 }, vp: { w: 1, h: 1 }, dpr: 1, frame: null, marks: [], drawn: [], labels: [], unnamed: [], layout: null, picked: null, t: 0, raf: 0, onClose: null, player: null, meta: null, chart: null, me: null, caves: [],
    dev: null, devDrawn: [], devPick: null, travel: null, confirm: null };
  const TR = cfg.travel;
  const fonts = () => getComputedStyle(root).getPropertyValue('--display').trim() || 'sans-serif';

  const limits = () => ({ min: fitScale(S.vp, S.frame, cfg.margin), max: cfg.maxScale });
  const zoom = () => S.view.s / fitScale(S.vp, S.frame, cfg.margin);
  const setView = (v) => { S.view = clampView(v, S.vp, S.frame, limits()); };

  function resize() {
    const r = canvas.getBoundingClientRect();
    S.dpr = Math.min(2, window.devicePixelRatio || 1);
    S.vp = { w: Math.max(1, r.width), h: Math.max(1, r.height) };
    canvas.width = Math.round(S.vp.w * S.dpr); canvas.height = Math.round(S.vp.h * S.dpr);
    if (S.frame) setView(S.view);
  }

  // ---- drawing ----
  const colourOf = (region) => cfg.colours[region] || cfg.colours.none;
  /** A place's sign, by its kind, centred on (x, y). */
  function sign(m, x, y) {
    const c = colourOf(m.region), k = m.kind, trav = S.travel ? S.travel.state(m.id) : null;
    if (trav === 'locked') ctx.globalAlpha = TR.lockedAlpha;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(8, 10, 14, .9)'; ctx.lineWidth = 3;
    const path = () => {
      ctx.beginPath();
      if (k === 'koro') ctx.arc(x, y, 6.5, 0, TAU);
      else if (k === 'temple') { ctx.moveTo(x, y - 8.5); ctx.lineTo(x + 8.5, y); ctx.lineTo(x, y + 8.5); ctx.lineTo(x - 8.5, y); ctx.closePath(); }
      else if (k === 'mountain') { ctx.moveTo(x, y - 8); ctx.lineTo(x + 8, y + 6); ctx.lineTo(x - 8, y + 6); ctx.closePath(); }
      else if (k === 'kini') { ctx.moveTo(x, y - 5.5); ctx.lineTo(x + 5.5, y + 4.5); ctx.lineTo(x - 5.5, y + 4.5); ctx.closePath(); }
      else if (k === 'structure') ctx.rect(x - 4, y - 4, 8, 8);
      else ctx.arc(x, y, k === 'shore' ? 3 : 3.6, 0, TAU);
    };
    path(); ctx.stroke();
    const hollow = m.below || k === 'kini' || k === 'shore';
    const watery = k === 'lake' || k === 'bay' || k === 'river';
    ctx.fillStyle = hollow ? 'rgba(8, 10, 14, .55)' : k === 'mountain' ? '#f4f6f8' : k === 'temple' ? cfg.colours.none : watery ? (cfg.lava.includes(m.id) ? '#ffb040' : '#8fd3ff') : c;
    path(); ctx.fill();
    ctx.strokeStyle = k === 'mountain' ? '#5d6670' : hollow ? c : '#ffffff'; ctx.lineWidth = hollow ? 2 : 1.6;
    path(); ctx.stroke();
    if (k === 'koro' && !m.below) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 2, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (trav === 'open') travelRing(x, y);
    else if (trav === 'locked') padlock(x + 8, y - 9);
  }
  /** A destination he can travel to: a gold ring about its sign. */
  function travelRing(x, y) {
    ctx.beginPath(); ctx.arc(x, y, 11, 0, TAU);
    ctx.strokeStyle = 'rgba(6, 8, 12, .9)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = TR.colour; ctx.lineWidth = 2; ctx.stroke();
  }
  /** A destination not yet visited: a small padlock beside its sign. */
  function padlock(x, y) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y - 1.5, 2.4, Math.PI, 0);
    ctx.strokeStyle = 'rgba(6, 8, 12, .95)'; ctx.lineWidth = 3.6; ctx.stroke();
    ctx.strokeStyle = TR.lock; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = 'rgba(6, 8, 12, .95)'; ctx.fillRect(x - 4.4, y - 1.9, 8.8, 7.2);
    ctx.fillStyle = TR.lock; ctx.fillRect(x - 3.4, y - 0.9, 6.8, 5.2);
  }
  /** What the destinations' marks mean, while there are any on the map. */
  function travelLegend() {
    const x = 18, y = S.vp.h - 76;
    travelRing(x, y); text('FAST TRAVEL', x + 18, y, 9.5, TR.colour, 800, 1.5);
    padlock(x, y + 22); text('NOT YET VISITED', x + 18, y + 22, 9.5, 'rgba(230, 236, 242, .8)', 700, 1.5);
  }

  function text(str, x, y, px, fill, weight = 700, spacing = 0, align = 'left') {
    ctx.font = `${weight} ${px}px ${fonts()}`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2.5, px * 0.28); ctx.strokeStyle = 'rgba(6, 8, 12, .88)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = fill; ctx.fillText(str, x, y);
  }

  // ---- the developer's layer ----
  const D = cfg.dev;
  const devColour = (m) => (m.kind === 'vault' ? D.colours.vault : m.kind === 'ladder' ? D.colours.ladder : D.colours[m.status] || D.colours.unchecked);
  /** A mark's symbol at (x, y): a route a triangle pointing up, a vault a diamond, a ladder an upright bar with rungs. */
  function devSymbol(kind, x, y, c) {
    const r = kind === 'route' ? D.size : D.size * 0.8;
    ctx.beginPath();
    if (kind === 'route') { ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.95, y + r * 0.65); ctx.lineTo(x - r * 0.95, y + r * 0.65); ctx.closePath(); }
    else if (kind === 'vault') { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); }
    else ctx.rect(x - r * 0.62, y - r, r * 1.24, r * 2);
    ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(6, 8, 12, .92)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = c; ctx.fill();
    if (kind === 'ladder') {
      ctx.strokeStyle = 'rgba(6, 8, 12, .8)'; ctx.lineWidth = 1;
      ctx.beginPath(); for (const k of [-0.45, 0, 0.45]) { ctx.moveTo(x - r * 0.62, y + k * r); ctx.lineTo(x + r * 0.62, y + k * r); } ctx.stroke();
    }
  }
  /** A mark of the network on the chart: the way from its foot to the top it leads to, then its symbol. */
  function devSign(d) {
    const c = devColour(d);
    if (d.tx !== null) {
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(d.sx, d.sy); ctx.lineTo(d.tx, d.ty);
      ctx.strokeStyle = 'rgba(6, 8, 12, .85)'; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = c; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.beginPath(); ctx.arc(d.tx, d.ty, 2.6, 0, TAU); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = 'rgba(6, 8, 12, .9)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    devSymbol(d.kind, d.sx, d.sy, c);
  }
  /** The legend: what the layer shows, how many of each passed its check, what a tap does. */
  function devLegend() {
    const c = S.dev.counts, x = 14, rows = [
      ['route', `${c.route} CLIMBING ROUTES`, `${c.routePass} PASS`, D.colours.pass],
      ['vault', `${c.vault} VAULTS`, `${c.vaultPass} PASS`, D.colours.vault],
      ['ladder', `${c.ladder} LADDERS`, '', D.colours.ladder],
    ];
    const title = 'DEVELOPER · TRAVERSAL NETWORK';
    ctx.font = `800 9px ${fonts()}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
    const w = Math.max(214, ctx.measureText(title).width + 22), y0 = 62, h = 30 + rows.length * 17 + (c.fail ? 15 : 0) + 18;
    ctx.fillStyle = 'rgba(5, 10, 14, .8)'; ctx.fillRect(x - 6, y0 - 12, w, h);
    ctx.fillStyle = D.colours.pass; ctx.fillRect(x - 6, y0 - 12, 3, h);
    text(title, x + 2, y0, 9, D.colours.title, 800, 2);
    rows.forEach(([kind, label, pass, col], i) => {
      const y = y0 + 20 + i * 17;
      devSymbol(kind, x + 8, y, col);
      text(label, x + 20, y, 10.5, '#fff', 700, 1);
      if (pass) text(pass, x + w - 18, y, 10, col, 700, 1, 'right');
    });
    let y = y0 + 20 + rows.length * 17;
    if (c.fail) { text(`${c.fail} FAILED - SEE ROUTES.MD`, x + 2, y, 10, D.colours.fail, 800, 1); y += 15; }
    text(S.dev.go ? 'TAP A MARK, THEN GO THERE' : 'TAP A MARK FOR WHAT IT IS', x + 2, y + 1, 9, 'rgba(230, 236, 242, .75)', 600, 1);
  }

  function draw() {
    const { vp, view, frame } = S, under = S.layer === 'under';
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    const edge = S.meta.chart.edge;                                 // (beyond the chart's edge: the sea as the chart paints it there)
    ctx.fillStyle = under ? '#120d0a' : edge ? `rgb(${edge[0]}, ${edge[1]}, ${edge[2]})` : cfg.sea;
    ctx.fillRect(0, 0, vp.w, vp.h);
    // the chart (underground: the surface as a ghost, so the caverns can be placed under what the player knows)
    const [x0, y0] = toScreen(view, vp, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = under ? 0.2 : 1;
    if (S.chart) ctx.drawImage(S.chart, x0, y0, frame.w * view.s, frame.h * view.s);
    ctx.globalAlpha = 1;
    const z = zoom(), at = (x, zz) => toScreen(view, vp, ...worldToChart(frame, x, zz));

    if (under) {
      // the caves that are dug, as their floors lie: caverns, tunnels, the mine's ring
      const dug = new Set();
      ctx.fillStyle = 'rgba(226, 215, 124, .34)'; ctx.strokeStyle = 'rgba(226, 215, 124, .9)'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const c of S.caves) {
        dug.add(c.site);
        if (c.kind === 'disc') { const [cx, cy] = at(c.x, c.z); ctx.beginPath(); ctx.arc(cx, cy, c.r / frame.mpp * view.s, 0, TAU); ctx.fill(); continue; }
        ctx.beginPath();
        c.points.forEach((q, i) => { const [px, py] = at(q[0], q[1]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
        if (c.kind === 'path') { ctx.save(); ctx.strokeStyle = 'rgba(226, 215, 124, .55)'; ctx.lineWidth = Math.max(2, c.width / frame.mpp * view.s); ctx.stroke(); ctx.restore(); }
        else { ctx.closePath(); ctx.fill('evenodd'); ctx.lineWidth = 1.2; ctx.stroke(); }
      }
      // what is only known of: the cavern an underground place has reserved (its size in the island's data)
      for (const m of S.marks) {
        if (m.layer !== 'under' || dug.has(m.id)) continue;
        const site = S.meta.sites[m.id], [cx, cy] = at(m.at[0], m.at[1]);
        if (site && site.size) {
          const rx = site.size[0] / 2 / frame.mpp * view.s, ry = site.size[1] / 2 / frame.mpp * view.s;
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
          g.addColorStop(0, 'rgba(226, 215, 124, .5)'); g.addColorStop(1, 'rgba(189, 156, 81, .08)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fill();
          ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(226, 215, 124, .8)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
        }
      }
    }

    // ---- what is written: every name asks for a place; the most important are served first (mapView.js placeLabels) ----
    const names = [], taken = [];
    const measure = (str, px, weight, spacing) => {
      ctx.font = `${weight} ${px}px ${fonts()}`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
      return ctx.measureText(str).width + 4;
    };
    /** A name and the places it may take: [x, y, align] each, best first. */
    const name = (o, places) => {
      const w = measure(o.text, o.px, o.weight, o.spacing), h = o.px * 1.45;
      names.push({ ...o, places, boxes: places.map(([x, y, align]) => ({ x: align === 'left' ? x : align === 'right' ? x - w : x - w / 2, y: y - h / 2, w, h })) });
    };
    // (beside its sign: right, left, below, above, then the four corners)
    const around = (sx, sy, gap, drop) => [[sx + gap, sy, 'left'], [sx - gap, sy, 'right'], [sx, sy + drop, 'center'], [sx, sy - drop, 'center'],
      [sx + gap * 0.9, sy - drop * 0.8, 'left'], [sx + gap * 0.9, sy + drop * 0.8, 'left'], [sx - gap * 0.9, sy - drop * 0.8, 'right'], [sx - gap * 0.9, sy + drop * 0.8, 'right']];
    // (a region's name: on its land, else a line or two up or down, else out to one side over the sea)
    const drift = (sx, sy, w, d) => {
      const out = [];
      for (const dx of [0, -0.6, 0.6, -1.15, 1.15]) for (const dy of [0, -1, 1, -2, 2, -3, 3]) out.push([sx + dx * w, sy + dy * d, 'center', Math.abs(dx) * 2.2 + Math.abs(dy)]);
      return out.sort((a, b) => a[3] - b[3]);
    };

    // the player: where he stands and the way he faces (on the other layer: a ghost of where he is above or below)
    const p = S.player ? S.player() : null;
    S.me = null;
    if (p) {
      const [sx, sy] = at(p.x, p.z), here = (p.under ? 'under' : 'surface') === S.layer;
      S.me = { sx, sy, x: p.x, z: p.z, facing: p.facing, here };
      taken.push({ x: sx - 14, y: sy - 14, w: 28, h: 28 });
      if (p.name) name({ id: '@player', text: here ? p.name : `${p.name} (${p.under ? 'below' : 'above'})`, px: 10.5, weight: 800, spacing: 1.5, fill: '#fff', rank: 300 }, [[sx, sy + 27, 'center'], [sx, sy - 27, 'center'], [sx + 22, sy, 'left'], [sx - 22, sy, 'right']]);
    }

    // the places of this layer (on the surface, what lies below is marked hollow)
    const shown = markersFor(S.marks.map((m) => (under ? m : { ...m, below: m.layer === 'under', layer: 'surface' })), cfg.kinds, z, S.layer);
    S.drawn = [];
    for (const m of shown) {
      const [sx, sy] = at(m.at[0], m.at[1]);
      if (sx < -40 || sy < -20 || sx > vp.w + 40 || sy > vp.h + 20) continue;
      const big = m.kind === 'koro' || m.kind === 'temple' || m.kind === 'mountain';
      S.drawn.push({ ...m, sx, sy });
      taken.push({ x: sx - 8, y: sy - 8, w: 16, h: 16 });
      name({ id: m.id, text: m.below ? `${m.name} (below)` : m.name, px: big ? (z < 1.6 ? 11.5 : 12.5) : 10.5, weight: big ? 800 : 600, spacing: 1,
        fill: S.picked === m.id ? cfg.colours.none : '#fff', rank: m.rank + (S.picked === m.id ? 1000 : 0) }, around(sx, sy, 13, 21));      // (every place clear of its own sign)
    }

    // the developer's layer: the network's marks on this layer (their ids once the view is close enough to read them)
    S.devDrawn = [];
    if (S.dev) {
      const ids = z >= D.labelsFrom;
      for (const m of S.dev.marks) {
        if (m.layer !== S.layer) continue;
        const [sx, sy] = at(m.at[0], m.at[1]);
        if (sx < -30 || sy < -30 || sx > vp.w + 30 || sy > vp.h + 30) continue;
        const d = { ...m, sx, sy, tx: null, ty: null };
        if (m.to) [d.tx, d.ty] = at(m.to[0], m.to[1]);
        S.devDrawn.push(d);
        if (ids) name({ id: `#${m.id}`, text: m.id, px: 9.5, weight: 700, spacing: 0.5, fill: devColour(m), rank: D.rank + (S.devPick === m.id ? 1000 : 0) }, around(sx, sy, 10, 14));
      }
    }

    // the six Wahi, across their land while the whole island is in view
    if (!under && z < cfg.regionNames.until) {
      const fade = Math.min(1, (cfg.regionNames.until - z) / 0.5), px = Math.max(10.5, Math.min(22, 8.5 + 3 * z));
      for (const [id, q] of Object.entries(S.meta.chart.regionLabels || {})) {
        const [sx, sy] = at(q[0], q[1]), label = S.meta.regions.names[id] || id;
        name({ id: `@${id}`, text: label, px, weight: 800, spacing: px * 0.28, fill: colourOf(id), alpha: 0.95 * fade, rank: cfg.regionNames.rank },
          drift(sx, sy, measure(label, px, 800, px * 0.28), px * 1.6));
      }
    }

    const where = placeLabels(names, 2, taken);
    S.layout = { names, where, taken };
    for (const m of S.drawn) sign(m, m.sx, m.sy);
    for (const d of S.devDrawn) devSign(d);
    if (S.devPick) { const d = S.devDrawn.find((q) => q.id === S.devPick); if (d) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(d.sx, d.sy, 11, 0, TAU); ctx.stroke(); } }
    if (S.picked) { const m = S.drawn.find((d) => d.id === S.picked); if (m) { ctx.strokeStyle = cfg.colours.none; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.sx, m.sy, 12, 0, TAU); ctx.stroke(); } }
    if (S.me) {
      const { sx, sy, here } = S.me, pulse = 0.5 + 0.5 * Math.sin(S.t * 3.2);
      ctx.globalAlpha = here ? 1 : 0.45;
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 - 0.4 * pulse})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, 13 + 9 * pulse, 0, TAU); ctx.stroke();
      const pts = arrowPoints(sx, sy, S.me.facing, 12);
      ctx.beginPath(); pts.forEach(([ax, ay], i) => (i ? ctx.lineTo(ax, ay) : ctx.moveTo(ax, ay))); ctx.closePath();
      ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(6, 8, 12, .95)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = getComputedStyle(root).getPropertyValue('--acc').trim() || '#46e6ff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    S.labels = []; S.unnamed = [];
    names.forEach((n, i) => {
      if (where[i] < 0) { S.unnamed.push(n.id); return; }
      const [x, y, align] = n.places[where[i]];
      ctx.globalAlpha = n.alpha ?? 1;
      text(n.text, x, y + 0.5, n.px, n.fill, n.weight, n.spacing, align);
      ctx.globalAlpha = 1;
      S.labels.push(n.id);
    });

    // north, and how long a stretch of the screen is
    const bar = scaleBar(frame.mpp / view.s, Math.min(150, vp.w * 0.24)), bx = 62, by = vp.h - 22;
    ctx.strokeStyle = 'rgba(6, 8, 12, .9)'; ctx.lineWidth = 5; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + bar.px, by); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by); ctx.lineTo(bx + bar.px, by); ctx.lineTo(bx + bar.px, by - 4); ctx.stroke();
    text(bar.metres >= 1000 ? `${bar.metres / 1000} km` : `${bar.metres} m`, bx + bar.px / 2, by - 11, 10.5, '#fff', 700, 1, 'center');
    const nx = 30, ny = vp.h - 34;
    ctx.fillStyle = 'rgba(6, 8, 12, .6)'; ctx.beginPath(); ctx.arc(nx, ny, 17, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, .7)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.moveTo(nx, ny - 14); ctx.lineTo(nx + 5, ny); ctx.lineTo(nx - 5, ny); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8edf2'; ctx.beginPath(); ctx.moveTo(nx, ny + 14); ctx.lineTo(nx + 5, ny); ctx.lineTo(nx - 5, ny); ctx.closePath(); ctx.fill();
    text('N', nx, ny - 24, 10, '#fff', 800, 0, 'center');
    if (S.dev) devLegend();
    if (S.travel && S.travel.any) travelLegend();
  }

  function loop(now) {
    if (!S.open) return;
    S.t = now / 1000;
    draw();
    S.raf = requestAnimationFrame(loop);
  }

  // ---- what a tap on a place says ----
  function pick(m) {
    S.picked = m ? m.id : null;
    S.devPick = null; go.hidden = true;
    S.confirm = null; trip.hidden = true;
    if (!m) { info.hidden = true; return; }
    const p = S.player ? S.player() : null, b = p ? bearing(p.x, p.z, m.at[0], m.at[1]) : null;
    const far = b ? (b.metres >= 1000 ? `${(b.metres / 1000).toFixed(1)} km` : `${Math.round(b.metres / 10) * 10} m`) : '';
    info.innerHTML = '';
    const region = document.createElement('small'); region.textContent = (S.meta.regions.names[m.region] || '') + (m.below ? ' · UNDERGROUND' : '');
    region.style.color = colourOf(m.region);
    const name = document.createElement('b'); name.textContent = m.name;
    const way = document.createElement('span'); way.textContent = b ? `${far} ${b.compass}` : '';
    info.append(region, name, way);
    travelCard(m);
    info.hidden = false;
  }
  /**
   * A destination's part of its card: FAST TRAVEL when he can go; else why not (locked until visited, he is there,
   * or the block - a fight, enemies, his footing - as main.js read it when the map opened).
   */
  function travelCard(m) {
    const st = S.travel ? S.travel.state(m.id) : null;
    if (!st) return;
    const why = st === 'locked' ? TR.lockedText : S.travel.here(m.id) ? TR.hereText : S.travel.blocked ? `${TR.title} · ${S.travel.blocked.text}` : null;
    if (why) {
      const line = document.createElement('em'); line.className = st === 'locked' ? 'locked' : 'blocked'; line.textContent = why;
      info.append(line);
      return;
    }
    tripGo.textContent = TR.title; tripNo.hidden = true; trip.hidden = false;
  }
  /** FAST TRAVEL pressed: asked again on the card; CONFIRM hands the destination to main.js. */
  function travelPress() {
    const id = S.picked;
    if (!id || !S.travel || S.travel.state(id) !== 'open') return;
    if (S.confirm !== id) {
      S.confirm = id;
      const m = S.marks.find((q) => q.id === id);
      const ask = document.createElement('em'); ask.className = 'ask'; ask.textContent = `${TR.ask} ${(m ? m.name : id).toUpperCase()}?`;
      info.append(ask);
      tripGo.textContent = TR.confirm; tripNo.hidden = false;
      return;
    }
    S.confirm = null;
    S.travel.go(id);
  }

  /** A tap on a mark of the developer's layer: what it is, how high, its check, how far; GO THERE when it can be gone to. */
  function pickDev(d) {
    pick(null);
    if (!d) return;
    S.devPick = d.id;
    const p = S.player ? S.player() : null, b = p ? bearing(p.x, p.z, d.at[0], d.at[1]) : null;
    const far = b ? (b.metres >= 1000 ? `${(b.metres / 1000).toFixed(1)} km` : `${Math.round(b.metres / 10) * 10} m`) : '';
    info.innerHTML = '';
    const head = document.createElement('small');
    head.textContent = `${S.meta.regions.names[d.region] || d.region.toUpperCase()} · ${d.kind === 'route' ? 'CLIMBING ROUTE' : d.kind.toUpperCase()}`;
    head.style.color = devColour(d);
    const name = document.createElement('b'); name.textContent = d.id;
    const what = document.createElement('span');
    const h = Number.isFinite(d.h) ? `${d.h.toFixed(1)} m` : '';
    what.textContent = [d.kind === 'route' ? `${d.purpose}${d.tiers > 1 ? `, ${d.tiers} tiers` : ''}` : d.kind === 'vault' ? d.purpose : '', h,
      d.kind === 'ladder' ? '' : d.status.toUpperCase(), b ? `${far} ${b.compass}` : ''].filter(Boolean).join(' · ');
    info.append(head, name, what);
    info.hidden = false;
    go.hidden = !S.dev.go;
  }

  function setLayer(layer) {
    S.layer = layer === 'under' ? 'under' : 'surface';
    for (const b of root.querySelectorAll('#wm-layers button')) b.classList.toggle('on', b.dataset.layer === S.layer);
    note.textContent = S.layer === 'under' ? cfg.underNote : '';
    note.hidden = S.layer !== 'under';
    pick(null);
  }

  function centre() {
    const p = S.player ? S.player() : null;
    if (!p) return;
    const [u, v] = worldToChart(S.frame, p.x, p.z), open = viewAround(S.frame, S.vp, p.x, p.z, cfg.open);
    setView(centreOn({ ...S.view, s: Math.max(S.view.s, open.s) }, u, v));
  }

  // ---- fingers, mouse, wheel ----
  const fingers = new Map();
  let grab = null, lastTap = { t: 0, x: 0, y: 0 };
  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const regrab = () => {
    const pts = [...fingers.values()];
    grab = pts.length ? { view: { ...S.view }, a: pts[0].slice(), b: pts[1] ? pts[1].slice() : null, moved: 0, t: performance.now() } : null;
  };
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, local(e)); regrab(); e.preventDefault(); });
  canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId) || !grab) return;
    fingers.set(e.pointerId, local(e));
    const pts = [...fingers.values()];
    grab.moved = Math.max(grab.moved, Math.hypot(pts[0][0] - grab.a[0], pts[0][1] - grab.a[1]));
    if (grab.b && pts[1]) setView(pinch(grab.view, S.vp, grab.a, grab.b, pts[0], pts[1], limits()));
    else if (!grab.b) setView({ u: grab.view.u - (pts[0][0] - grab.a[0]) / grab.view.s, v: grab.view.v - (pts[0][1] - grab.a[1]) / grab.view.s, s: grab.view.s });
  });
  const lift = (e) => {
    if (!fingers.has(e.pointerId)) return;
    const [x, y] = fingers.get(e.pointerId), was = grab;
    fingers.delete(e.pointerId);
    if (was && !was.b && was.moved < 8 && performance.now() - was.t < 400 && e.type === 'pointerup') tapAt(x, y);
    regrab();
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (e) => { const [x, y] = local(e); setView(zoomAbout(S.view, S.vp, Math.exp(-e.deltaY * 0.0016), x, y, limits())); e.preventDefault(); }, { passive: false });

  /** A tap at screen point (x, y): on a place, its card; twice on the same spot, closer. */
  function tapAt(x, y) {
    const now = performance.now();
    if (now - lastTap.t < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30) {
      setView(zoomAbout(S.view, S.vp, cfg.step, x, y, limits()));
      lastTap.t = 0;
      return;
    }
    lastTap = { t: now, x, y };
    const d = S.dev ? pickMarker(S.devDrawn, x, y, D.pick) : null;      // (the developer's marks first: they are small and many)
    if (d) pickDev(d);
    else pick(pickMarker(S.drawn, x, y, cfg.pick));
  }

  // A button acts when it is pressed, not on the click that may follow: after a flick of the chart the browser
  // swallows the next tap's click (it only stops the fling), and the button would seem dead once. The click still
  // serves a keyboard or a switch, unless the press has just acted.
  // The click that follows such a press is swallowed wherever it lands: by then the button may be gone (the map
  // closed) and the click would fall on whatever lies under the finger (the HUD's pause button, as it happens).
  let pressed = -1e9;
  window.addEventListener('click', (e) => { if (performance.now() - pressed < 600) { e.stopPropagation(); e.preventDefault(); } }, true);
  const press = (el, fn) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pressed = performance.now(); fn(); });
    el.addEventListener('click', (e) => { e.preventDefault(); fn(); });      // (reached only when no press came first: a keyboard, a switch)
  };
  press($('#wm-in'), () => setView(zoomAbout(S.view, S.vp, cfg.step, S.vp.w / 2, S.vp.h / 2, limits())));
  press($('#wm-out'), () => setView(zoomAbout(S.view, S.vp, 1 / cfg.step, S.vp.w / 2, S.vp.h / 2, limits())));
  press($('#wm-me'), centre);
  press($('#wm-close'), () => { if (S.onClose) S.onClose(); });
  press(go, () => { const d = S.dev && S.dev.marks.find((m) => m.id === S.devPick); if (d && S.dev.go) S.dev.go(d); });
  press(tripGo, travelPress);
  press(tripNo, () => { const m = S.marks.find((q) => q.id === S.picked); pick(m || null); });
  for (const b of root.querySelectorAll('#wm-layers button')) press(b, () => setLayer(b.dataset.layer));
  window.addEventListener('resize', () => { if (S.open) resize(); });

  return {
    get isOpen() { return S.open; },
    /**
     * Show the map.
     * @param {object} o
     * @param {object} o.meta the island's island.json (its `chart`, `landmarks`, `sites`, `regions`)
     * @param {CanvasImageSource|null} o.chart the chart image, decoded (null: the names on an empty sea)
     * @param {() => {x:number, z:number, facing:number, name:string, under:boolean}} o.player where the player is, asked at every frame
     * @param {() => void} o.onClose what the close button does
     * @param {{marks:object[], go?:(mark:object)=>boolean}|null} [o.dev] the developer's layer (setDev)
     * @param {{state:(id:string)=>('open'|'locked'|null), here:(id:string)=>boolean, blocked:{code:string, text:string}|null, any:boolean, go:(id:string)=>void}|null} [o.travel]
     *   fast travel: a destination's state, whether he is at it, what keeps him from travelling now (null: nothing),
     *   whether the island has destinations, and what CONFIRM does
     */
    open(o) {
      S.meta = o.meta; S.chart = o.chart; S.player = o.player; S.onClose = o.onClose;
      S.dev = null; S.travel = o.travel || null; S.confirm = null;
      if (o.dev) this.setDev(o.dev);
      S.caves = caveShapes(o.meta.structures);
      const c = o.meta.chart;
      S.frame = { x0: c.x0, z0: c.z0, mpp: c.metresPerPixel, w: c.size[0], h: c.size[1] };
      S.marks = o.meta.landmarks.map((m) => ({ id: m.id, name: m.name, kind: cfg.as[m.id] || m.kind, region: m.region, layer: m.layer || 'surface', at: m.at, rank: (cfg.rank && cfg.rank[m.id]) || 0 }));
      S.open = true;
      resize();
      const p = o.player();
      setLayer(p.under ? 'under' : 'surface');
      S.view = clampView(viewAround(S.frame, S.vp, p.x, p.z, cfg.open), S.vp, S.frame, limits());
      cancelAnimationFrame(S.raf);
      S.raf = requestAnimationFrame(loop);
    },
    /**
     * The developer's layer on (its marks: mapView.js devMarks; `go`, what GO THERE does with the mark picked) or off (null).
     * @param {{marks:object[], go?:(mark:object)=>boolean}|null} dev
     */
    setDev(dev) { S.dev = dev ? { marks: dev.marks, go: dev.go || null, counts: devCounts(dev.marks) } : null; S.devDrawn = []; pick(null); },
    /** The chart image, once it is decoded (the map may open before it is). */
    setChart(image) { S.chart = image; },
    close() { S.open = false; cancelAnimationFrame(S.raf); fingers.clear(); grab = null; pick(null); S.travel = null; },
    /** Press FAST TRAVEL (then CONFIRM) on the card of the place picked (checks; a finger does the same). */
    pressTravel: travelPress,
    setLayer, centre, tapAt,
    /** Show the whole island. */
    fit() { setView({ u: S.frame.w / 2, v: S.frame.h / 2, s: 0 }); },
    /** Put world point (x, z) in the middle, `across` metres from the screen's left to its right. */
    lookAt(x, z, across) { setView(viewAround(S.frame, S.vp, x, z, across)); },
    /** Draw now (captures and checks; the screen draws itself every frame while it is open). */
    redraw() { if (S.open) draw(); },
    /** The names asked for, the boxes each could take, which one it got, and what they had to keep clear of (for checks). */
    layout() { return S.layout; },
    /** What is on the screen (for checks): the layer, the view, the places drawn and named, the player's mark. */
    state() {
      return { open: S.open, layer: S.layer, view: { ...S.view }, zoom: S.frame ? zoom() : 0, viewport: { ...S.vp }, drawn: S.drawn.map((m) => m.id), named: S.labels.slice(), unnamed: S.unnamed.slice(), picked: S.picked, me: S.me ? { ...S.me } : null,
        dev: S.dev ? { counts: { ...S.dev.counts }, drawn: S.devDrawn.map((d) => ({ id: d.id, kind: d.kind, sx: d.sx, sy: d.sy })), picked: S.devPick, go: !go.hidden } : null,
        travel: S.travel ? { button: trip.hidden ? null : tripGo.textContent, confirm: S.confirm, card: info.hidden ? '' : info.textContent,
          marks: S.drawn.filter((m) => S.travel.state(m.id)).map((m) => ({ id: m.id, state: S.travel.state(m.id), sx: m.sx, sy: m.sy })) } : null };
    },
  };
}
