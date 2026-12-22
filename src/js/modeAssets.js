/**
 * EACH MODE HOLDS ITS OWN (design/mata-nui/OPEN_WORLD_OPTIMISATION.md, "Memory"): on the island nothing of the fights'
 * is on the GPU - the arenas, the Bohrok, Sidorak, the fighters not chosen - and in a fight (the horde, VS MODE)
 * nothing of the island is in memory at all.
 *
 * What the fights are made of is small and is kept by the page (it is read once, at the start): only its GPU copies are
 * let go here, and three sends them again when they are next drawn. The island is large: it is let go whole, and read
 * again behind the loading screen (main.js releaseWorlds).
 */

/** Every texture a material shows, whether a property or a shader's uniform. */
export function texturesOf(material, out = new Set()) {
  for (const v of Object.values(material)) if (v && v.isTexture) out.add(v);
  for (const u of Object.values(material.uniforms || {})) {
    const v = u && u.value;
    if (v && v.isTexture) out.add(v);
    else if (Array.isArray(v)) for (const t of v) if (t && t.isTexture) out.add(t);
  }
  return out;
}

/**
 * The GPU's copies of everything under `roots` let go: geometries, instances' places, pictures. What was drawn into (a
 * render target: a reflection map) has no other copy and stays; so does what `keep` holds.
 * @param {Iterable<THREE.Object3D>} roots
 * @param {Set<object>} [keep] geometries and textures still in use elsewhere (inUse)
 * @param {boolean} [whole] for good: the materials and their shaders too
 */
export function freeGpu(roots, keep = new Set(), whole = false) {
  const seen = new Set(), textures = new Set();
  let geometries = 0;
  for (const root of roots) if (root) root.traverse((o) => {
    if (o.geometry && !keep.has(o.geometry) && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); geometries++; }
    if (o.isInstancedMesh && !seen.has(o.instanceMatrix)) { seen.add(o.instanceMatrix); o.dispose(); }
    if (o.isLight && o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }       // (made again with its first shadow)
    for (const m of [].concat(o.material || [], o.customDepthMaterial || [])) if (!seen.has(m)) { seen.add(m); texturesOf(m, textures); if (whole) m.dispose(); }
  });
  let pictures = 0;
  for (const t of textures) if (!t.isRenderTargetTexture && !keep.has(t)) { t.dispose(); pictures++; }
  return { geometries, pictures };
}

/** The geometries and textures under `roots`: what freeGpu is to leave alone. */
export function inUse(roots) {
  const out = new Set();
  for (const root of roots) if (root) root.traverse((o) => {
    if (o.geometry) out.add(o.geometry);
    for (const m of [].concat(o.material || [])) texturesOf(m, out);
  });
  return out;
}
