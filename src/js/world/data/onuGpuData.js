/**
 * ONU-KORO's GPU texture pack (dist/world/onu-gpu.js, built by tools/build-web.mjs): the underworld's pictures as ASTC
 * in KTX 2.0 containers, mip levels and all (tools/onu/textures.mjs). Added only where the GPU samples ASTC; the build
 * deflates the containers and they are inflated here.
 */
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import g_rock_c from 'optional:../../../../assets/world/onu/gpu/rock_c.ktx2';
import g_rock_n from 'optional:../../../../assets/world/onu/gpu/rock_n.ktx2';
import g_hewn_c from 'optional:../../../../assets/world/onu/gpu/hewn_c.ktx2';
import g_hewn_n from 'optional:../../../../assets/world/onu/gpu/hewn_n.ktx2';
import g_block_c from 'optional:../../../../assets/world/onu/gpu/block_c.ktx2';
import g_block_n from 'optional:../../../../assets/world/onu/gpu/block_n.ktx2';
import g_slab_c from 'optional:../../../../assets/world/onu/gpu/slab_c.ktx2';
import g_slab_n from 'optional:../../../../assets/world/onu/gpu/slab_n.ktx2';
import g_cobble_c from 'optional:../../../../assets/world/onu/gpu/cobble_c.ktx2';
import g_cobble_n from 'optional:../../../../assets/world/onu/gpu/cobble_n.ktx2';
import g_earth_c from 'optional:../../../../assets/world/onu/gpu/earth_c.ktx2';
import g_earth_n from 'optional:../../../../assets/world/onu/gpu/earth_n.ktx2';
import g_lava_c from 'optional:../../../../assets/world/onu/gpu/lava_c.ktx2';
import g_lava_n from 'optional:../../../../assets/world/onu/gpu/lava_n.ktx2';
import g_metal_c from 'optional:../../../../assets/world/onu/gpu/metal_c.ktx2';
import g_metal_n from 'optional:../../../../assets/world/onu/gpu/metal_n.ktx2';
import g_suva_stone_c from 'optional:../../../../assets/world/onu/gpu/suva_stone_c.ktx2';
import g_suva_stone_n from 'optional:../../../../assets/world/onu/gpu/suva_stone_n.ktx2';
import g_suva_masks_c from 'optional:../../../../assets/world/onu/gpu/suva_masks_c.ktx2';
import g_suva_masks_n from 'optional:../../../../assets/world/onu/gpu/suva_masks_n.ktx2';
import g_suva_gold_c from 'optional:../../../../assets/world/onu/gpu/suva_gold_c.ktx2';
import g_suva_gold_n from 'optional:../../../../assets/world/onu/gpu/suva_gold_n.ktx2';

const registry = window.__worldData || (window.__worldData = {});
/** @returns {{gpu:Object<string,{c:Uint8Array,n:Uint8Array}>}} each material's colour and normal map (KTX 2.0 bytes) */
registry['onu-gpu'] = () => ({
  gpu: Object.fromEntries(Object.entries({ rock: [g_rock_c, g_rock_n], hewn: [g_hewn_c, g_hewn_n], block: [g_block_c, g_block_n], slab: [g_slab_c, g_slab_n], cobble: [g_cobble_c, g_cobble_n], earth: [g_earth_c, g_earth_n], lava: [g_lava_c, g_lava_n], metal: [g_metal_c, g_metal_n], suva_stone: [g_suva_stone_c, g_suva_stone_n], suva_masks: [g_suva_masks_c, g_suva_masks_n], suva_gold: [g_suva_gold_c, g_suva_gold_n] }).filter(([, [c, n]]) => c.length && n.length).map(([k, [c, n]]) => [k, { c: unzlibSync(c), n: unzlibSync(n) }])),
});
