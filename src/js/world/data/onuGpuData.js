/**
 * ONU-KORO's GPU texture pack (dist/world/onu-gpu.js, built by tools/build-web.mjs): the underworld's pictures as ASTC
 * in KTX 2.0 containers, mip levels and all (tools/onu/textures.mjs). Added only where the GPU samples ASTC; the build
 * deflates the containers and they are inflated here.
 */
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import g_karst_c from 'optional:../../../../assets/world/onu/gpu/karst_c.ktx2';
import g_karst_n from 'optional:../../../../assets/world/onu/gpu/karst_n.ktx2';
import g_damp_c from 'optional:../../../../assets/world/onu/gpu/damp_c.ktx2';
import g_damp_n from 'optional:../../../../assets/world/onu/gpu/damp_n.ktx2';
import g_excavated_c from 'optional:../../../../assets/world/onu/gpu/excavated_c.ktx2';
import g_excavated_n from 'optional:../../../../assets/world/onu/gpu/excavated_n.ktx2';
import g_dwelling_c from 'optional:../../../../assets/world/onu/gpu/dwelling_c.ktx2';
import g_dwelling_n from 'optional:../../../../assets/world/onu/gpu/dwelling_n.ktx2';
import g_tiles_c from 'optional:../../../../assets/world/onu/gpu/tiles_c.ktx2';
import g_tiles_n from 'optional:../../../../assets/world/onu/gpu/tiles_n.ktx2';
import g_foundation_c from 'optional:../../../../assets/world/onu/gpu/foundation_c.ktx2';
import g_foundation_n from 'optional:../../../../assets/world/onu/gpu/foundation_n.ktx2';
import g_room_c from 'optional:../../../../assets/world/onu/gpu/room_c.ktx2';
import g_room_n from 'optional:../../../../assets/world/onu/gpu/room_n.ktx2';
import g_basalt_c from 'optional:../../../../assets/world/onu/gpu/basalt_c.ktx2';
import g_basalt_n from 'optional:../../../../assets/world/onu/gpu/basalt_n.ktx2';
import g_bedrock_c from 'optional:../../../../assets/world/onu/gpu/bedrock_c.ktx2';
import g_bedrock_n from 'optional:../../../../assets/world/onu/gpu/bedrock_n.ktx2';
import g_lightstone_c from 'optional:../../../../assets/world/onu/gpu/lightstone_c.ktx2';
import g_lightstone_n from 'optional:../../../../assets/world/onu/gpu/lightstone_n.ktx2';
import g_suva_stone_c from 'optional:../../../../assets/world/onu/gpu/suva_stone_c.ktx2';
import g_suva_stone_n from 'optional:../../../../assets/world/onu/gpu/suva_stone_n.ktx2';
import g_suva_masks_c from 'optional:../../../../assets/world/onu/gpu/suva_masks_c.ktx2';
import g_suva_masks_n from 'optional:../../../../assets/world/onu/gpu/suva_masks_n.ktx2';
import g_suva_gold_c from 'optional:../../../../assets/world/onu/gpu/suva_gold_c.ktx2';
import g_suva_gold_n from 'optional:../../../../assets/world/onu/gpu/suva_gold_n.ktx2';

const registry = window.__worldData || (window.__worldData = {});
/** @returns {{gpu:Object<string,{c:Uint8Array,n:Uint8Array}>}} each material's colour and normal map (KTX 2.0 bytes) */
registry['onu-gpu'] = () => ({
  gpu: Object.fromEntries(Object.entries({ karst: [g_karst_c, g_karst_n], damp: [g_damp_c, g_damp_n], excavated: [g_excavated_c, g_excavated_n], dwelling: [g_dwelling_c, g_dwelling_n], tiles: [g_tiles_c, g_tiles_n], foundation: [g_foundation_c, g_foundation_n], room: [g_room_c, g_room_n], basalt: [g_basalt_c, g_basalt_n], bedrock: [g_bedrock_c, g_bedrock_n], lightstone: [g_lightstone_c, g_lightstone_n], suva_stone: [g_suva_stone_c, g_suva_stone_n], suva_masks: [g_suva_masks_c, g_suva_masks_n], suva_gold: [g_suva_gold_c, g_suva_gold_n] }).filter(([, [c, n]]) => c.length && n.length).map(([k, [c, n]]) => [k, { c: unzlibSync(c), n: unzlibSync(n) }])),
});
