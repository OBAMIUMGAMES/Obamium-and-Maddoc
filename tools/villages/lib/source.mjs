// Reading a village's source GLB into plain parts: one per drawn primitive of every node, its geometry moved into the
// file's own frame (the node's world matrix applied), with its material's name, colour, textures and flags. No
// geometry is shared between parts afterwards; `mesh` says which parts were one mesh (simplification works on those).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

/** One NodeIO with the decoders a source may need (meshopt; Draco sources are not expected and fail loudly). */
export async function sourceIO() {
  await MeshoptDecoder.ready;
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
}

/** 4 x 4 column-major matrix product a * b. */
function mul(a, b) {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}

/** The inverse-transpose of a matrix's upper 3 x 3 (for normals), row-major 3 x 3; `flip` when it mirrors. */
export function normalMatrix(m) {
  const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  // the cofactors over the determinant, row-major: the inverse's transpose
  const n = [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((v) => v / det);
  return { n, flip: det < 0 };
}

/**
 * The parts of a GLB.
 * @param {Uint8Array|string} src the file's bytes or path
 * @returns {Promise<{parts:object[], materials:object[], images:object[]}>} `parts`: { node, mesh, prim, material
 *   (index), position, normal, uv (Float32Array), index (Uint32Array), matrix (its node's world matrix, column-major) }, `materials`: { name, color [r,g,b,a] linear,
 *   emissive [r,g,b] (times its strength), doubleSided, alphaMode, textures {base, normal, orm} (image indices) },
 *   `images`: { name, uri, mimeType, bytes }
 */
export async function readSource(src) {
  const io = await sourceIO();
  const doc = typeof src === 'string' ? await io.read(src) : await io.readBinary(src);
  const root = doc.getRoot();
  const textures = root.listTextures();
  const images = textures.map((t) => ({ name: t.getName(), uri: t.getURI(), mimeType: t.getMimeType(), bytes: t.getImage() }));
  const texIndex = (t) => (t ? textures.indexOf(t) : -1);
  const materials = root.listMaterials().map((m) => {
    const es = m.getExtension('KHR_materials_emissive_strength');
    const k = es ? es.getEmissiveStrength() : 1;
    return {
      name: m.getName(), color: m.getBaseColorFactor(), emissive: m.getEmissiveFactor().map((v) => v * k),
      doubleSided: m.getDoubleSided(), alphaMode: m.getAlphaMode(), metallic: m.getMetallicFactor(), roughness: m.getRoughnessFactor(),
      textures: { base: texIndex(m.getBaseColorTexture()), normal: texIndex(m.getNormalTexture()), orm: texIndex(m.getMetallicRoughnessTexture()), emissive: texIndex(m.getEmissiveTexture()) },
      normalScale: m.getNormalScale(),
    };
  });
  const matIndex = new Map(root.listMaterials().map((m, i) => [m, i]));
  const meshIndex = new Map(root.listMeshes().map((m, i) => [m, i]));
  const parts = [];
  const visit = (node, parent) => {
    const world = mul(parent, Float64Array.from(node.getMatrix()));
    const mesh = node.getMesh();
    if (mesh) {
      const { n, flip } = normalMatrix(world);
      mesh.listPrimitives().forEach((p, pi) => {
        if (p.getMode() !== 4) return;
        const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), T = p.getAttribute('TEXCOORD_0'), I = p.getIndices();
        const count = P.getCount(), position = new Float32Array(count * 3), normal = new Float32Array(count * 3), uv = new Float32Array(count * 2);
        const v = [0, 0, 0], w = [0, 0, 0];
        for (let k = 0; k < count; k++) {
          P.getElement(k, v);
          for (let r = 0; r < 3; r++) position[k * 3 + r] = world[r] * v[0] + world[4 + r] * v[1] + world[8 + r] * v[2] + world[12 + r];
          if (N) {
            N.getElement(k, w);
            // (n: the inverse-transpose, row-major)
            const x = n[0] * w[0] + n[1] * w[1] + n[2] * w[2], y = n[3] * w[0] + n[4] * w[1] + n[5] * w[2], z = n[6] * w[0] + n[7] * w[1] + n[8] * w[2];
            const l = Math.hypot(x, y, z) || 1;
            normal[k * 3] = x / l; normal[k * 3 + 1] = y / l; normal[k * 3 + 2] = z / l;
          }
          if (T) { const t = T.getElement(k, [0, 0]); uv[k * 2] = t[0]; uv[k * 2 + 1] = t[1]; }
        }
        let index;
        if (I) index = Uint32Array.from(I.getArray());
        else index = Uint32Array.from({ length: count }, (_, i) => i);
        if (flip) for (let t = 0; t < index.length; t += 3) { const s = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = s; }
        parts.push({ node: node.getName(), mesh: meshIndex.get(mesh), prim: pi, material: matIndex.get(p.getMaterial()) ?? -1, position, normal, uv, index, hasNormal: !!N, hasUv: !!T, matrix: world });
      });
    }
    for (const c of node.listChildren()) visit(c, world);
  };
  const I4 = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  for (const scene of root.listScenes()) for (const node of scene.listChildren()) visit(node, I4);
  return { parts, materials, images };
}
