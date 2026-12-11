/**
 * A small CPU rasteriser for animation QA in Node (no GPU, no browser): z-buffered, flat-shaded triangles from
 * any camera, a ground grid, PNG out. It draws DREADNOUGHT's CPU-skinned mesh and the greatsword exactly where
 * the pose puts them, so key poses can be inspected from the front, side, back and three-quarter views while
 * the clips are authored (the game's own renderer and Blender check the finished clips).
 */
import * as THREE from 'three';
import sharp from 'sharp';

const _v = new THREE.Vector3();

/**
 * Render meshes into an RGB buffer.
 * @param {{positions:Float32Array, indices:Uint32Array|Uint16Array, color:number[]|Float32Array, perVertex?:boolean}[]} meshes
 *   colour: [r,g,b] 0..1, or per-vertex Float32Array (rgb per vertex) with perVertex
 * @param {{eye:number[], target:number[], fov?:number}} cam
 * @param {{width?:number, height?:number, bg?:number[], grid?:boolean, gridY?:number, marks?:{p:number[], c:number[], r?:number}[]}} o
 * @returns {{data:Uint8Array, width:number, height:number}}
 */
export function render(meshes, cam, o = {}) {
  const W = o.width || 360, H = o.height || 360;
  const data = new Uint8Array(W * H * 3), zb = new Float32Array(W * H).fill(Infinity);
  const bg = o.bg || [0.16, 0.16, 0.19];
  for (let y = 0; y < H; y++) {
    const k = 1 - 0.25 * (y / H);
    for (let x = 0; x < W; x++) { const i = (y * W + x) * 3; data[i] = bg[0] * 255 * k; data[i + 1] = bg[1] * 255 * k; data[i + 2] = bg[2] * 255 * k; }
  }
  const camera = new THREE.PerspectiveCamera(cam.fov || 35, W / H, 0.01, 100);
  camera.position.fromArray(cam.eye);
  camera.up.set(0, 1, 0);
  camera.lookAt(new THREE.Vector3().fromArray(cam.target));
  camera.updateMatrixWorld(true);
  const VP = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
  const project = (x, y, z, out) => {
    const cx = VP[0] * x + VP[4] * y + VP[8] * z + VP[12], cy = VP[1] * x + VP[5] * y + VP[9] * z + VP[13];
    const cz = VP[2] * x + VP[6] * y + VP[10] * z + VP[14], cw = VP[3] * x + VP[7] * y + VP[11] * z + VP[15];
    out[0] = ((cx / cw) * 0.5 + 0.5) * W; out[1] = (1 - ((cy / cw) * 0.5 + 0.5)) * H; out[2] = cw;
    return cw > 0.02;
  };
  // ground grid (drawn under everything): lines every 0.25 units on y = gridY
  if (o.grid !== false) {
    const gy = o.gridY ?? 0, a = [0, 0, 0], b = [0, 0, 0];
    const line = (x0, z0, x1, z1, shade) => {
      if (!project(x0, gy, z0, a) || !project(x1, gy, z1, b)) return;
      const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))) + 1;
      for (let s = 0; s <= n; s++) {
        const u = s / n, px = Math.round(a[0] + (b[0] - a[0]) * u), py = Math.round(a[1] + (b[1] - a[1]) * u);
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const i = (py * W + px) * 3; data[i] = data[i + 1] = data[i + 2] = shade;
      }
    };
    for (let g = -3; g <= 3.001; g += 0.25) { const sh = Math.abs(g) < 1e-6 ? 120 : 70; line(g, -3, g, 3, sh); line(-3, g, 3, g, sh); }
  }
  const L1 = new THREE.Vector3(0.45, 0.8, 0.55).normalize(), L2 = new THREE.Vector3(-0.6, 0.3, -0.5).normalize();
  const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nrm = new THREE.Vector3();
  for (const m of meshes) {
    const P = m.positions, I = m.indices, col = m.color;
    for (let t = 0; t < I.length; t += 3) {
      const ia = I[t], ib = I[t + 1], ic = I[t + 2];
      if (!project(P[ia * 3], P[ia * 3 + 1], P[ia * 3 + 2], A) || !project(P[ib * 3], P[ib * 3 + 1], P[ib * 3 + 2], B) || !project(P[ic * 3], P[ic * 3 + 1], P[ic * 3 + 2], C)) continue;
      const minX = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), maxX = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
      const minY = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), maxY = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
      if (minX > maxX || minY > maxY) continue;
      const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
      if (Math.abs(area) < 1e-9) continue;
      // face normal (world) for shading, both sides lit
      e1.set(P[ib * 3] - P[ia * 3], P[ib * 3 + 1] - P[ia * 3 + 1], P[ib * 3 + 2] - P[ia * 3 + 2]);
      e2.set(P[ic * 3] - P[ia * 3], P[ic * 3 + 1] - P[ia * 3 + 1], P[ic * 3 + 2] - P[ia * 3 + 2]);
      nrm.crossVectors(e1, e2).normalize();
      _v.set(cam.eye[0] - P[ia * 3], cam.eye[1] - P[ia * 3 + 1], cam.eye[2] - P[ia * 3 + 2]);
      if (nrm.dot(_v) < 0) nrm.negate();
      const lit = 0.32 + 0.58 * Math.max(0, nrm.dot(L1)) + 0.22 * Math.max(0, nrm.dot(L2));
      let r, g, b;
      if (m.perVertex) { r = (col[ia * 3] + col[ib * 3] + col[ic * 3]) / 3; g = (col[ia * 3 + 1] + col[ib * 3 + 1] + col[ic * 3 + 1]) / 3; b = (col[ia * 3 + 2] + col[ib * 3 + 2] + col[ic * 3 + 2]) / 3; }
      else { r = col[0]; g = col[1]; b = col[2]; }
      const R = Math.min(255, r * lit * 255), G = Math.min(255, g * lit * 255), Bc = Math.min(255, b * lit * 255);
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5, py = y + 0.5;
          const w0 = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) / area;
          const w1 = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * A[2] + w1 * B[2] + w2 * C[2];
          const i = y * W + x;
          if (z >= zb[i]) continue;
          zb[i] = z;
          data[i * 3] = R; data[i * 3 + 1] = G; data[i * 3 + 2] = Bc;
        }
      }
    }
  }
  // marks (points of interest: hit points, contacts) drawn on top
  for (const mk of o.marks || []) {
    if (!project(mk.p[0], mk.p[1], mk.p[2], A)) continue;
    const r = mk.r || 3;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const x = Math.round(A[0]) + dx, y = Math.round(A[1]) + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = (y * W + x) * 3; data[i] = mk.c[0] * 255; data[i + 1] = mk.c[1] * 255; data[i + 2] = mk.c[2] * 255;
    }
  }
  return { data, width: W, height: H };
}

/** A grid of rendered frames with labels drawn by sharp (SVG text), written as a JPEG/PNG. */
export async function contactSheet(cells, cols, file, o = {}) {
  const w = cells[0].img.width, h = cells[0].img.height, lab = o.label ?? 18, head = o.title ? 30 : 0;
  const rows = Math.ceil(cells.length / cols);
  const W = w * cols, H = head + rows * (h + lab);
  const composites = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i], x = (i % cols) * w, y = head + Math.floor(i / cols) * (h + lab);
    composites.push({ input: await sharp(Buffer.from(c.img.data), { raw: { width: w, height: h, channels: 3 } }).png().toBuffer(), left: x, top: y + lab });
    if (c.label) composites.push({ input: Buffer.from(svgText(c.label, w, lab, 12)), left: x, top: y });
  }
  if (o.title) composites.push({ input: Buffer.from(svgText(o.title, W, head, 16, '#f0c870')), left: 0, top: 0 });
  const img = sharp({ create: { width: W, height: H, channels: 3, background: { r: 18, g: 16, b: 26 } } }).composite(composites);
  await (file.endsWith('.png') ? img.png() : img.jpeg({ quality: 85 })).toFile(file);
  return file;
}

function svgText(text, w, h, size, color = '#ffffff') {
  const esc = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#000"/><text x="5" y="${h - 5}" font-family="DejaVu Sans, sans-serif" font-size="${size}" fill="${color}">${esc}</text></svg>`;
}
