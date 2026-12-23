/**
 * ONU-KORO's pictures as JPEG (dist/world/onu-tex.js, built by tools/build-web.mjs): where the GPU has no ASTC
 * (tools/onu/textures.mjs).
 */
import t_rock_c from 'optional:../../../../assets/world/onu/tex/rock_c.jpg';
import t_rock_n from 'optional:../../../../assets/world/onu/tex/rock_n.jpg';
import t_hewn_c from 'optional:../../../../assets/world/onu/tex/hewn_c.jpg';
import t_hewn_n from 'optional:../../../../assets/world/onu/tex/hewn_n.jpg';
import t_block_c from 'optional:../../../../assets/world/onu/tex/block_c.jpg';
import t_block_n from 'optional:../../../../assets/world/onu/tex/block_n.jpg';
import t_slab_c from 'optional:../../../../assets/world/onu/tex/slab_c.jpg';
import t_slab_n from 'optional:../../../../assets/world/onu/tex/slab_n.jpg';
import t_cobble_c from 'optional:../../../../assets/world/onu/tex/cobble_c.jpg';
import t_cobble_n from 'optional:../../../../assets/world/onu/tex/cobble_n.jpg';
import t_earth_c from 'optional:../../../../assets/world/onu/tex/earth_c.jpg';
import t_earth_n from 'optional:../../../../assets/world/onu/tex/earth_n.jpg';
import t_lava_c from 'optional:../../../../assets/world/onu/tex/lava_c.jpg';
import t_lava_n from 'optional:../../../../assets/world/onu/tex/lava_n.jpg';
import t_metal_c from 'optional:../../../../assets/world/onu/tex/metal_c.jpg';
import t_metal_n from 'optional:../../../../assets/world/onu/tex/metal_n.jpg';
import t_suva_stone_c from 'optional:../../../../assets/world/onu/tex/suva_stone_c.jpg';
import t_suva_stone_n from 'optional:../../../../assets/world/onu/tex/suva_stone_n.jpg';
import t_suva_masks_c from 'optional:../../../../assets/world/onu/tex/suva_masks_c.jpg';
import t_suva_masks_n from 'optional:../../../../assets/world/onu/tex/suva_masks_n.jpg';
import t_suva_gold_c from 'optional:../../../../assets/world/onu/tex/suva_gold_c.jpg';
import t_suva_gold_n from 'optional:../../../../assets/world/onu/tex/suva_gold_n.jpg';

const registry = window.__worldData || (window.__worldData = {});
/** @returns {{tex:Object<string,{c:Uint8Array,n:Uint8Array}>}} each material's colour and normal map (JPEG bytes) */
registry['onu-tex'] = () => ({
  tex: Object.fromEntries(Object.entries({ rock: [t_rock_c, t_rock_n], hewn: [t_hewn_c, t_hewn_n], block: [t_block_c, t_block_n], slab: [t_slab_c, t_slab_n], cobble: [t_cobble_c, t_cobble_n], earth: [t_earth_c, t_earth_n], lava: [t_lava_c, t_lava_n], metal: [t_metal_c, t_metal_n], suva_stone: [t_suva_stone_c, t_suva_stone_n], suva_masks: [t_suva_masks_c, t_suva_masks_n], suva_gold: [t_suva_gold_c, t_suva_gold_n] }).filter(([, [c, n]]) => c.length && n.length).map(([k, [c, n]]) => [k, { c, n }])),
});
