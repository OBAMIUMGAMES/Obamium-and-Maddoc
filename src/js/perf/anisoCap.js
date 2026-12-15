/**
 * The quality ladder's cap on anisotropic filtering, held where the value is set: the WebGL context's texParameterf.
 *
 * three.js sets a texture's anisotropic filtering at every upload (WebGLTextures setTextureParameters), and a texture
 * shares its GPU texture with every clone of it (one per image and set of parameters): a clone drawn for the first
 * time uploads the image again and sets the shared texture's filtering back to its own value, without a new texture
 * being counted. Setting the cap on the textures once (main.js setAniso) misses every upload after it; held at the
 * call, it covers them all. The value three records (`__currentAnisotropy`) stays its own, so lifting the cap
 * (main.js setAniso(0)) gives every texture back what three gave it.
 *
 * Design: design/mata-nui/TA_KORO_PERFORMANCE_REGRESSION.md section 8.4 (the shader rung, CONFIG.perf.levels.aniso).
 *
 * @param {{ texParameterf: Function }} gl the renderer's context (renderer.getContext())
 * @param {number} pname EXT_texture_filter_anisotropic's TEXTURE_MAX_ANISOTROPY_EXT
 * @param {() => number} cap the most a texture may be filtered now, read at each call (0 or less: no cap)
 * @returns {() => void} undo: the context's own texParameterf back
 */
export function capAnisotropy(gl, pname, cap) {
  const own = Object.prototype.hasOwnProperty.call(gl, 'texParameterf');
  const set = gl.texParameterf;
  gl.texParameterf = function texParameterf(target, name, value) {
    if (name === pname) {
      const c = cap();
      if (c > 0 && value > c) value = c;
    }
    return set.call(this, target, name, value);
  };
  return () => {
    if (own) gl.texParameterf = set;
    else delete gl.texParameterf;
  };
}
