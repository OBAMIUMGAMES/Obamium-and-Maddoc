/**
 * ONU-KORO's pictures as JPEG (dist/world/onu-tex.js, built by tools/build-web.mjs): where the GPU has no ASTC
 * (tools/onu/textures.mjs).
 */
import t_rock_c from 'optional:../../../../assets/world/onu/tex/rock_c.jpg';
import t_rock_n from 'optional:../../../../assets/world/onu/tex/rock_n.jpg';
import t_earth_c from 'optional:../../../../assets/world/onu/tex/earth_c.jpg';
import t_earth_n from 'optional:../../../../assets/world/onu/tex/earth_n.jpg';
import t_cobble_c from 'optional:../../../../assets/world/onu/tex/cobble_c.jpg';
import t_cobble_n from 'optional:../../../../assets/world/onu/tex/cobble_n.jpg';
import t_slab_c from 'optional:../../../../assets/world/onu/tex/slab_c.jpg';
import t_slab_n from 'optional:../../../../assets/world/onu/tex/slab_n.jpg';
import t_clay_c from 'optional:../../../../assets/world/onu/tex/clay_c.jpg';
import t_clay_n from 'optional:../../../../assets/world/onu/tex/clay_n.jpg';
import t_metal_c from 'optional:../../../../assets/world/onu/tex/metal_c.jpg';
import t_metal_n from 'optional:../../../../assets/world/onu/tex/metal_n.jpg';
import t_wood_c from 'optional:../../../../assets/world/onu/tex/wood_c.jpg';
import t_wood_n from 'optional:../../../../assets/world/onu/tex/wood_n.jpg';
import t_weave_c from 'optional:../../../../assets/world/onu/tex/weave_c.jpg';
import t_weave_n from 'optional:../../../../assets/world/onu/tex/weave_n.jpg';

const registry = window.__worldData || (window.__worldData = {});
/** @returns {{tex:Object<string,{c:Uint8Array,n:Uint8Array}>}} each material's colour and normal map (JPEG bytes) */
registry['onu-tex'] = () => ({
  tex: Object.fromEntries(Object.entries({ rock: [t_rock_c, t_rock_n], earth: [t_earth_c, t_earth_n], cobble: [t_cobble_c, t_cobble_n], slab: [t_slab_c, t_slab_n], clay: [t_clay_c, t_clay_n], metal: [t_metal_c, t_metal_n], wood: [t_wood_c, t_wood_n], weave: [t_weave_c, t_weave_n] }).filter(([, [c, n]]) => c.length && n.length).map(([k, [c, n]]) => [k, { c, n }])),
});
