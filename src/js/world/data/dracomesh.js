/**
 * Unpacking the meshes the build packed with Draco (tools/dracopack.mjs, 'DMP1'): the landmarks' and the underworld's
 * geometry, the very numbers their files hold. Pure: the Draco decoder is handed in, and nothing outside `unpackMeshes`
 * is used in it, so that its text also runs in the decoder's workers (src/js/world/meshDecoder.js).
 */

/**
 * @param {object} D the Draco decoder module
 * @param {Uint8Array} bytes a packed file
 * @returns {{name?:string, position:TypedArray, normal:TypedArray, uv?:TypedArray, color?:Uint8Array, light?:Uint8Array,
 *   index:Uint16Array|Uint32Array}[]} its meshes; two stored once share their arrays. A `normal` of Int16Array is a direction in
 *   fours (x, y, z, 0), 63/64 long as a GPU's normalized numbers: the shaders make it one long
 */
export function unpackMeshes(D, bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 8 || dv.getUint32(0, true) !== 0x31504d44) throw new Error('meshes: not a packed file');
  const len = dv.getUint32(4, true), { meshes } = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + len))), base = 8 + len;
  const KIND = {
    f32: [Float32Array, D.DT_INT32, Int32Array], u16: [Uint16Array, D.DT_UINT16, Uint16Array], i16: [Int16Array, D.DT_INT16, Int16Array],
    i8: [Int8Array, D.DT_INT8, Int8Array], u8: [Uint8Array, D.DT_UINT8, Uint8Array],
  };
  const done = new Map(), dec = new D.Decoder();
  const out = meshes.map((m) => {
    if (done.has(m.at)) return { ...done.get(m.at), name: m.name };
    const buf = new D.DecoderBuffer(), mesh = new D.Mesh();
    buf.Init(new Int8Array(bytes.buffer, bytes.byteOffset + base + m.at, m.size), m.size);
    const st = dec.DecodeBufferToMesh(buf, mesh);
    if (!st.ok() || !mesh.ptr) throw new Error(`meshes: ${st.error_msg()}`);
    const n = mesh.num_points(), wide = n > 65535, g = { name: m.name };
    // (`read` fills `size` bytes of the decoder's memory; they are copied out as a `T` array)
    const copy = (T, size, read) => {
      const at = D._malloc(size);
      try { read(at); return new T(D.HEAPU8.slice(at, at + size).buffer); } finally { D._free(at); }
    };
    m.attrs.forEach((a, i) => {
      if (a.t === 'dir') {                                               // (a direction: four whole numbers of 16 bits, what a GPU reads fastest)
        const raw = copy(Int16Array, n * a.n * 2, (at) => { if (!read(mesh, i, D.DT_INT16, n * a.n * 2, at)) throw new Error('meshes: an attribute could not be read'); });
        const q = new Int16Array(n * 4);
        for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) q[v * 4 + c] = raw[v * 3 + c] * a.times;
        g[a.k] = q;
        return;
      }
      const [T, kind, R] = KIND[a.t], size = n * a.n * R.BYTES_PER_ELEMENT;
      const raw = copy(R, size, (at) => { if (!read(mesh, i, kind, size, at)) throw new Error('meshes: an attribute could not be read'); });
      if (T === R) { g[a.k] = raw; return; }
      const f = new T(raw.buffer);                                       // (in place: a float is as wide as the whole number it was)
      for (let k = 0; k < raw.length; k++) f[k] = raw[k] / a.div;
      g[a.k] = f;
    });
    const T = wide ? Uint32Array : Uint16Array, size = mesh.num_faces() * 3 * T.BYTES_PER_ELEMENT;
    g.index = copy(T, size, (at) => (wide ? dec.GetTrianglesUInt32Array(mesh, size, at) : dec.GetTrianglesUInt16Array(mesh, size, at)));
    D.destroy(mesh); D.destroy(buf);
    done.set(m.at, g);
    return g;
  });
  D.destroy(dec);
  return out;
  function read(mesh, i, kind, size, at) { return dec.GetAttributeDataArrayForAllPoints(mesh, dec.GetAttribute(mesh, i), kind, size, at); }
}

/**
 * A packed file cut into packed files of about `size` bytes each, its meshes in their order across them, for several
 * workers to unpack at once. (Meshes stored once may then be stored in two of them.)
 * @param {Uint8Array} bytes
 * @param {number} size
 * @returns {Uint8Array[]}
 */
export function splitMeshes(bytes, size) {
  if (bytes.length <= size * 1.5) return [bytes];
  const len = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true), base = 8 + len;
  const { meshes } = JSON.parse(new TextDecoder().decode(bytes.subarray(8, base))), out = [];
  let own = [], at = new Map(), n = 0;
  const cut = () => {
    if (!own.length) return;
    const table = new TextEncoder().encode(JSON.stringify({ meshes: own.map((m) => ({ ...m, at: at.get(m.at) })) })), b = new Uint8Array(8 + table.length + n);
    b.set(bytes.subarray(0, 4)); new DataView(b.buffer).setUint32(4, table.length, true); b.set(table, 8);
    for (const m of own) b.set(bytes.subarray(base + m.at, base + m.at + m.size), 8 + table.length + at.get(m.at));
    out.push(b); own = []; at = new Map(); n = 0;
  };
  for (const m of meshes) {
    own.push(m);
    if (!at.has(m.at)) { at.set(m.at, n); n += m.size; }
    if (n >= size) cut();
  }
  cut();
  return out;
}
