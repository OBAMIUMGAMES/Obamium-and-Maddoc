/**
 * MATA NUI's GPU texture pack (dist/world/matanui-gpu.js, built by tools/build-web.mjs): the island's largest pictures
 * as ASTC in KTX 2.0 containers, mip levels and all, made by tools/matanui/10_compress.mjs, and its listing (gpu.json:
 * each texture's source and size, the ground layers' mean colours). The game adds this script only where the GPU samples
 * ASTC (src/js/world/gpuTextures.js); the build deflates the containers and they are inflated here.
 */
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import list from '../../../../assets/world/matanui/gpu/gpu.json';
import ground from 'optional:../../../../assets/world/matanui/gpu/ground.ktx2';
import foliage from 'optional:../../../../assets/world/matanui/gpu/foliage.ktx2';
import cover from 'optional:../../../../assets/world/matanui/gpu/cover.ktx2';
import barkC from 'optional:../../../../assets/world/matanui/gpu/barkC.ktx2';
import barkN from 'optional:../../../../assets/world/matanui/gpu/barkN.ktx2';
import rockC from 'optional:../../../../assets/world/matanui/gpu/rockC.ktx2';
import rockN from 'optional:../../../../assets/world/matanui/gpu/rockN.ktx2';

// the landmarks' pictures (tools/landmarks/game_export.mjs), as ASTC: colour and normal map per material
import lm_toa_head_toa_head_c from 'optional:../../../../assets/world/landmarks/gpu/toa_head_toa_head_c.ktx2';
import lm_toa_head_toa_head_n from 'optional:../../../../assets/world/landmarks/gpu/toa_head_toa_head_n.ktx2';
import lm_toa_head_outcrop_c from 'optional:../../../../assets/world/landmarks/gpu/toa_head_outcrop_c.ktx2';
import lm_toa_head_outcrop_n from 'optional:../../../../assets/world/landmarks/gpu/toa_head_outcrop_n.ktx2';
import lm_toa_head_terrace_c from 'optional:../../../../assets/world/landmarks/gpu/toa_head_terrace_c.ktx2';
import lm_toa_head_terrace_n from 'optional:../../../../assets/world/landmarks/gpu/toa_head_terrace_n.ktx2';
import lm_toa_head_viaduct_c from 'optional:../../../../assets/world/landmarks/gpu/toa_head_viaduct_c.ktx2';
import lm_toa_head_viaduct_n from 'optional:../../../../assets/world/landmarks/gpu/toa_head_viaduct_n.ktx2';
import lm_great_telescope_env_stack_c from 'optional:../../../../assets/world/landmarks/gpu/great_telescope_env_stack_c.ktx2';
import lm_great_telescope_env_stack_n from 'optional:../../../../assets/world/landmarks/gpu/great_telescope_env_stack_n.ktx2';
import lm_great_telescope_env_cliff_c from 'optional:../../../../assets/world/landmarks/gpu/great_telescope_env_cliff_c.ktx2';
import lm_great_telescope_env_cliff_n from 'optional:../../../../assets/world/landmarks/gpu/great_telescope_env_cliff_n.ktx2';
import lm_great_telescope_telescope_base_c from 'optional:../../../../assets/world/landmarks/gpu/great_telescope_telescope_base_c.ktx2';
import lm_great_telescope_telescope_base_n from 'optional:../../../../assets/world/landmarks/gpu/great_telescope_telescope_base_n.ktx2';
import lm_great_telescope_telescope_arm_c from 'optional:../../../../assets/world/landmarks/gpu/great_telescope_telescope_arm_c.ktx2';
import lm_great_telescope_telescope_arm_n from 'optional:../../../../assets/world/landmarks/gpu/great_telescope_telescope_arm_n.ktx2';
import lm_kini_temple_kini_temple_c from 'optional:../../../../assets/world/landmarks/gpu/kini_temple_kini_temple_c.ktx2';
import lm_kini_temple_kini_temple_n from 'optional:../../../../assets/world/landmarks/gpu/kini_temple_kini_temple_n.ktx2';
import lm_kini_temple_kini_tower_c from 'optional:../../../../assets/world/landmarks/gpu/kini_temple_kini_tower_c.ktx2';
import lm_kini_temple_kini_tower_n from 'optional:../../../../assets/world/landmarks/gpu/kini_temple_kini_tower_n.ktx2';
import lm_kini_temple_kini_metal_c from 'optional:../../../../assets/world/landmarks/gpu/kini_temple_kini_metal_c.ktx2';
import lm_kini_temple_kini_metal_n from 'optional:../../../../assets/world/landmarks/gpu/kini_temple_kini_metal_n.ktx2';
import lm_kini_temple_kini_shrine_c from 'optional:../../../../assets/world/landmarks/gpu/kini_temple_kini_shrine_c.ktx2';
import lm_kini_temple_kini_shrine_n from 'optional:../../../../assets/world/landmarks/gpu/kini_temple_kini_shrine_n.ktx2';
import lm_onu_mouth_po_po_rock_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_po_po_rock_c.ktx2';
import lm_onu_mouth_po_po_rock_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_po_po_rock_n.ktx2';
import lm_onu_mouth_po_po_stone_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_po_po_stone_c.ktx2';
import lm_onu_mouth_po_po_stone_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_po_po_stone_n.ktx2';
import lm_onu_mouth_ko_ko_rock_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ko_ko_rock_c.ktx2';
import lm_onu_mouth_ko_ko_rock_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ko_ko_rock_n.ktx2';
import lm_onu_mouth_ko_ko_stone_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ko_ko_stone_c.ktx2';
import lm_onu_mouth_ko_ko_stone_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ko_ko_stone_n.ktx2';
import lm_onu_mouth_pn_pn_rock_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_pn_pn_rock_c.ktx2';
import lm_onu_mouth_pn_pn_rock_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_pn_pn_rock_n.ktx2';
import lm_onu_mouth_pn_pn_stone_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_pn_pn_stone_c.ktx2';
import lm_onu_mouth_pn_pn_stone_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_pn_pn_stone_n.ktx2';
import lm_onu_mouth_ta_ta_rock_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ta_ta_rock_c.ktx2';
import lm_onu_mouth_ta_ta_rock_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ta_ta_rock_n.ktx2';
import lm_onu_mouth_ta_ta_stone_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ta_ta_stone_c.ktx2';
import lm_onu_mouth_ta_ta_stone_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ta_ta_stone_n.ktx2';
import lm_onu_mouth_le_le_rock_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_le_le_rock_c.ktx2';
import lm_onu_mouth_le_le_rock_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_le_le_rock_n.ktx2';
// the village Suvas and Po-Koro's carvers' yard (suva.py, po_carvings.py: from the owner's models)
import lm_suva_ta_suva_ta_stone_c from 'optional:../../../../assets/world/landmarks/gpu/suva_ta_suva_ta_stone_c.ktx2';
import lm_suva_ta_suva_ta_stone_n from 'optional:../../../../assets/world/landmarks/gpu/suva_ta_suva_ta_stone_n.ktx2';
import lm_suva_ta_suva_ta_masks_c from 'optional:../../../../assets/world/landmarks/gpu/suva_ta_suva_ta_masks_c.ktx2';
import lm_suva_ta_suva_ta_masks_n from 'optional:../../../../assets/world/landmarks/gpu/suva_ta_suva_ta_masks_n.ktx2';
import lm_suva_ta_suva_ta_gold_c from 'optional:../../../../assets/world/landmarks/gpu/suva_ta_suva_ta_gold_c.ktx2';
import lm_suva_ta_suva_ta_gold_n from 'optional:../../../../assets/world/landmarks/gpu/suva_ta_suva_ta_gold_n.ktx2';
import lm_suva_ga_suva_ga_stone_c from 'optional:../../../../assets/world/landmarks/gpu/suva_ga_suva_ga_stone_c.ktx2';
import lm_suva_ga_suva_ga_stone_n from 'optional:../../../../assets/world/landmarks/gpu/suva_ga_suva_ga_stone_n.ktx2';
import lm_suva_ga_suva_ga_masks_c from 'optional:../../../../assets/world/landmarks/gpu/suva_ga_suva_ga_masks_c.ktx2';
import lm_suva_ga_suva_ga_masks_n from 'optional:../../../../assets/world/landmarks/gpu/suva_ga_suva_ga_masks_n.ktx2';
import lm_suva_ga_suva_ga_gold_c from 'optional:../../../../assets/world/landmarks/gpu/suva_ga_suva_ga_gold_c.ktx2';
import lm_suva_ga_suva_ga_gold_n from 'optional:../../../../assets/world/landmarks/gpu/suva_ga_suva_ga_gold_n.ktx2';
import lm_suva_po_suva_po_stone_c from 'optional:../../../../assets/world/landmarks/gpu/suva_po_suva_po_stone_c.ktx2';
import lm_suva_po_suva_po_stone_n from 'optional:../../../../assets/world/landmarks/gpu/suva_po_suva_po_stone_n.ktx2';
import lm_suva_po_suva_po_masks_c from 'optional:../../../../assets/world/landmarks/gpu/suva_po_suva_po_masks_c.ktx2';
import lm_suva_po_suva_po_masks_n from 'optional:../../../../assets/world/landmarks/gpu/suva_po_suva_po_masks_n.ktx2';
import lm_suva_po_suva_po_gold_c from 'optional:../../../../assets/world/landmarks/gpu/suva_po_suva_po_gold_c.ktx2';
import lm_suva_po_suva_po_gold_n from 'optional:../../../../assets/world/landmarks/gpu/suva_po_suva_po_gold_n.ktx2';
import lm_suva_le_suva_le_stone_c from 'optional:../../../../assets/world/landmarks/gpu/suva_le_suva_le_stone_c.ktx2';
import lm_suva_le_suva_le_stone_n from 'optional:../../../../assets/world/landmarks/gpu/suva_le_suva_le_stone_n.ktx2';
import lm_suva_le_suva_le_masks_c from 'optional:../../../../assets/world/landmarks/gpu/suva_le_suva_le_masks_c.ktx2';
import lm_suva_le_suva_le_masks_n from 'optional:../../../../assets/world/landmarks/gpu/suva_le_suva_le_masks_n.ktx2';
import lm_suva_le_suva_le_gold_c from 'optional:../../../../assets/world/landmarks/gpu/suva_le_suva_le_gold_c.ktx2';
import lm_suva_le_suva_le_gold_n from 'optional:../../../../assets/world/landmarks/gpu/suva_le_suva_le_gold_n.ktx2';
import lm_suva_ko_suva_ko_stone_c from 'optional:../../../../assets/world/landmarks/gpu/suva_ko_suva_ko_stone_c.ktx2';
import lm_suva_ko_suva_ko_stone_n from 'optional:../../../../assets/world/landmarks/gpu/suva_ko_suva_ko_stone_n.ktx2';
import lm_suva_ko_suva_ko_masks_c from 'optional:../../../../assets/world/landmarks/gpu/suva_ko_suva_ko_masks_c.ktx2';
import lm_suva_ko_suva_ko_masks_n from 'optional:../../../../assets/world/landmarks/gpu/suva_ko_suva_ko_masks_n.ktx2';
import lm_suva_ko_suva_ko_gold_c from 'optional:../../../../assets/world/landmarks/gpu/suva_ko_suva_ko_gold_c.ktx2';
import lm_suva_ko_suva_ko_gold_n from 'optional:../../../../assets/world/landmarks/gpu/suva_ko_suva_ko_gold_n.ktx2';
import lm_po_carvings_po_carvings_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_carvings_po_carvings_stone_c.ktx2';
import lm_po_carvings_po_carvings_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_carvings_po_carvings_stone_n.ktx2';
import lm_po_hut_a_po_hut_a_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_hut_a_po_hut_a_stone_c.ktx2';
import lm_po_hut_a_po_hut_a_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_hut_a_po_hut_a_stone_n.ktx2';
import lm_po_hut_b_po_hut_b_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_hut_b_po_hut_b_stone_c.ktx2';
import lm_po_hut_b_po_hut_b_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_hut_b_po_hut_b_stone_n.ktx2';
import lm_po_hut_c_po_hut_c_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_hut_c_po_hut_c_stone_c.ktx2';
import lm_po_hut_c_po_hut_c_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_hut_c_po_hut_c_stone_n.ktx2';
import lm_po_hut_d_po_hut_d_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_hut_d_po_hut_d_stone_c.ktx2';
import lm_po_hut_d_po_hut_d_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_hut_d_po_hut_d_stone_n.ktx2';
import lm_po_spire_a_po_spire_a_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_spire_a_po_spire_a_stone_c.ktx2';
import lm_po_spire_a_po_spire_a_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_spire_a_po_spire_a_stone_n.ktx2';
import lm_po_spire_b_po_spire_b_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_spire_b_po_spire_b_stone_c.ktx2';
import lm_po_spire_b_po_spire_b_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_spire_b_po_spire_b_stone_n.ktx2';
import lm_po_mesa_c_po_mesa_c_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_mesa_c_po_mesa_c_stone_c.ktx2';
import lm_po_mesa_c_po_mesa_c_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_mesa_c_po_mesa_c_stone_n.ktx2';
import lm_po_boulder_d_po_boulder_d_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_boulder_d_po_boulder_d_stone_c.ktx2';
import lm_po_boulder_d_po_boulder_d_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_boulder_d_po_boulder_d_stone_n.ktx2';
import lm_po_gate_po_gate_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_gate_po_gate_stone_c.ktx2';
import lm_po_gate_po_gate_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_gate_po_gate_stone_n.ktx2';
import lm_po_pebbles_po_pebbles_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_pebbles_po_pebbles_stone_c.ktx2';
import lm_po_pebbles_po_pebbles_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_pebbles_po_pebbles_stone_n.ktx2';
import lm_po_stall_a_po_stall_a_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_stall_a_po_stall_a_stone_c.ktx2';
import lm_po_stall_a_po_stall_a_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_stall_a_po_stall_a_stone_n.ktx2';
import lm_po_stall_a_po_stall_a_cloth_c from 'optional:../../../../assets/world/landmarks/gpu/po_stall_a_po_stall_a_cloth_c.ktx2';
import lm_po_stall_a_po_stall_a_cloth_n from 'optional:../../../../assets/world/landmarks/gpu/po_stall_a_po_stall_a_cloth_n.ktx2';
import lm_po_stall_b_po_stall_b_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_stall_b_po_stall_b_stone_c.ktx2';
import lm_po_stall_b_po_stall_b_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_stall_b_po_stall_b_stone_n.ktx2';
import lm_po_stall_b_po_stall_b_cloth_c from 'optional:../../../../assets/world/landmarks/gpu/po_stall_b_po_stall_b_cloth_c.ktx2';
import lm_po_stall_b_po_stall_b_cloth_n from 'optional:../../../../assets/world/landmarks/gpu/po_stall_b_po_stall_b_cloth_n.ktx2';
import lm_ta_hut_a_ta_hut_a_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_hut_a_ta_hut_a_stone_c.ktx2';
import lm_ta_hut_a_ta_hut_a_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_hut_a_ta_hut_a_stone_n.ktx2';
import lm_ta_hut_b_ta_hut_b_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_hut_b_ta_hut_b_stone_c.ktx2';
import lm_ta_hut_b_ta_hut_b_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_hut_b_ta_hut_b_stone_n.ktx2';
import lm_ta_hut_c_ta_hut_c_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_hut_c_ta_hut_c_stone_c.ktx2';
import lm_ta_hut_c_ta_hut_c_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_hut_c_ta_hut_c_stone_n.ktx2';
import lm_ta_vakama_ta_vakama_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_vakama_ta_vakama_stone_c.ktx2';
import lm_ta_vakama_ta_vakama_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_vakama_ta_vakama_stone_n.ktx2';
import lm_ta_wall_ta_wall_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_wall_ta_wall_stone_c.ktx2';
import lm_ta_wall_ta_wall_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_wall_ta_wall_stone_n.ktx2';
import lm_ta_wall_door_ta_wall_door_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_wall_door_ta_wall_door_stone_c.ktx2';
import lm_ta_wall_door_ta_wall_door_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_wall_door_ta_wall_door_stone_n.ktx2';
import lm_ta_wall_stair_ta_wall_stair_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_wall_stair_ta_wall_stair_stone_c.ktx2';
import lm_ta_wall_stair_ta_wall_stair_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_wall_stair_ta_wall_stair_stone_n.ktx2';
import lm_ta_tower_ta_tower_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_tower_ta_tower_stone_c.ktx2';
import lm_ta_tower_ta_tower_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_tower_ta_tower_stone_n.ktx2';
import lm_ta_gate_ta_gate_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_gate_ta_gate_stone_c.ktx2';
import lm_ta_gate_ta_gate_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_gate_ta_gate_stone_n.ktx2';
import lm_ta_bridge_ta_bridge_rock_c from 'optional:../../../../assets/world/landmarks/gpu/ta_bridge_ta_bridge_rock_c.ktx2';
import lm_ta_bridge_ta_bridge_rock_n from 'optional:../../../../assets/world/landmarks/gpu/ta_bridge_ta_bridge_rock_n.ktx2';
import lm_ta_torches_ta_torches_pale_c from 'optional:../../../../assets/world/landmarks/gpu/ta_torches_ta_torches_pale_c.ktx2';
import lm_ta_torches_ta_torches_pale_n from 'optional:../../../../assets/world/landmarks/gpu/ta_torches_ta_torches_pale_n.ktx2';
import lm_ta_brazier_ta_brazier_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_brazier_ta_brazier_stone_c.ktx2';
import lm_ta_brazier_ta_brazier_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_brazier_ta_brazier_stone_n.ktx2';
import lm_ta_cart_ta_cart_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_cart_ta_cart_stone_c.ktx2';
import lm_ta_cart_ta_cart_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_cart_ta_cart_stone_n.ktx2';
import lm_ta_merlon_ta_merlon_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ta_merlon_ta_merlon_stone_c.ktx2';
import lm_ta_merlon_ta_merlon_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ta_merlon_ta_merlon_stone_n.ktx2';
import lm_po_turaga_po_turaga_stone_c from 'optional:../../../../assets/world/landmarks/gpu/po_turaga_po_turaga_stone_c.ktx2';
import lm_po_turaga_po_turaga_stone_n from 'optional:../../../../assets/world/landmarks/gpu/po_turaga_po_turaga_stone_n.ktx2';

const registry = window.__worldData || (window.__worldData = {});
/**
 * @returns {{list:object, files:Object<string, Uint8Array>}} the listing (gpu.json) and each texture's KTX 2.0 bytes
 *   by name (one not made yet is absent); `landmarks`: the landmarks' by `<id>_<material>` ({c, n}: KTX 2.0 bytes)
 */
registry['matanui-gpu'] = () => ({
  list,
  files: Object.fromEntries(Object.entries({ ground, foliage, cover, barkC, barkN, rockC, rockN }).filter(([, b]) => b.length).map(([k, b]) => [k, unzlibSync(b)])),
  landmarks: Object.fromEntries(Object.entries({ toa_head_toa_head: [lm_toa_head_toa_head_c, lm_toa_head_toa_head_n], toa_head_outcrop: [lm_toa_head_outcrop_c, lm_toa_head_outcrop_n], toa_head_terrace: [lm_toa_head_terrace_c, lm_toa_head_terrace_n], toa_head_viaduct: [lm_toa_head_viaduct_c, lm_toa_head_viaduct_n], great_telescope_env_stack: [lm_great_telescope_env_stack_c, lm_great_telescope_env_stack_n], great_telescope_env_cliff: [lm_great_telescope_env_cliff_c, lm_great_telescope_env_cliff_n], great_telescope_telescope_base: [lm_great_telescope_telescope_base_c, lm_great_telescope_telescope_base_n], great_telescope_telescope_arm: [lm_great_telescope_telescope_arm_c, lm_great_telescope_telescope_arm_n], kini_temple_kini_temple: [lm_kini_temple_kini_temple_c, lm_kini_temple_kini_temple_n], kini_temple_kini_tower: [lm_kini_temple_kini_tower_c, lm_kini_temple_kini_tower_n], kini_temple_kini_shrine: [lm_kini_temple_kini_shrine_c, lm_kini_temple_kini_shrine_n], kini_temple_kini_metal: [lm_kini_temple_kini_metal_c, lm_kini_temple_kini_metal_n], onu_mouth_po_po_rock: [lm_onu_mouth_po_po_rock_c, lm_onu_mouth_po_po_rock_n], onu_mouth_po_po_stone: [lm_onu_mouth_po_po_stone_c, lm_onu_mouth_po_po_stone_n], onu_mouth_ko_ko_rock: [lm_onu_mouth_ko_ko_rock_c, lm_onu_mouth_ko_ko_rock_n], onu_mouth_ko_ko_stone: [lm_onu_mouth_ko_ko_stone_c, lm_onu_mouth_ko_ko_stone_n], onu_mouth_pn_pn_rock: [lm_onu_mouth_pn_pn_rock_c, lm_onu_mouth_pn_pn_rock_n], onu_mouth_pn_pn_stone: [lm_onu_mouth_pn_pn_stone_c, lm_onu_mouth_pn_pn_stone_n], onu_mouth_ta_ta_rock: [lm_onu_mouth_ta_ta_rock_c, lm_onu_mouth_ta_ta_rock_n], onu_mouth_ta_ta_stone: [lm_onu_mouth_ta_ta_stone_c, lm_onu_mouth_ta_ta_stone_n], onu_mouth_le_le_rock: [lm_onu_mouth_le_le_rock_c, lm_onu_mouth_le_le_rock_n], suva_ta_suva_ta_stone: [lm_suva_ta_suva_ta_stone_c, lm_suva_ta_suva_ta_stone_n], suva_ta_suva_ta_masks: [lm_suva_ta_suva_ta_masks_c, lm_suva_ta_suva_ta_masks_n], suva_ta_suva_ta_gold: [lm_suva_ta_suva_ta_gold_c, lm_suva_ta_suva_ta_gold_n], suva_ga_suva_ga_stone: [lm_suva_ga_suva_ga_stone_c, lm_suva_ga_suva_ga_stone_n], suva_ga_suva_ga_masks: [lm_suva_ga_suva_ga_masks_c, lm_suva_ga_suva_ga_masks_n], suva_ga_suva_ga_gold: [lm_suva_ga_suva_ga_gold_c, lm_suva_ga_suva_ga_gold_n], suva_po_suva_po_stone: [lm_suva_po_suva_po_stone_c, lm_suva_po_suva_po_stone_n], suva_po_suva_po_masks: [lm_suva_po_suva_po_masks_c, lm_suva_po_suva_po_masks_n], suva_po_suva_po_gold: [lm_suva_po_suva_po_gold_c, lm_suva_po_suva_po_gold_n], suva_le_suva_le_stone: [lm_suva_le_suva_le_stone_c, lm_suva_le_suva_le_stone_n], suva_le_suva_le_masks: [lm_suva_le_suva_le_masks_c, lm_suva_le_suva_le_masks_n], suva_le_suva_le_gold: [lm_suva_le_suva_le_gold_c, lm_suva_le_suva_le_gold_n], suva_ko_suva_ko_stone: [lm_suva_ko_suva_ko_stone_c, lm_suva_ko_suva_ko_stone_n], suva_ko_suva_ko_masks: [lm_suva_ko_suva_ko_masks_c, lm_suva_ko_suva_ko_masks_n], suva_ko_suva_ko_gold: [lm_suva_ko_suva_ko_gold_c, lm_suva_ko_suva_ko_gold_n], po_carvings_po_carvings_stone: [lm_po_carvings_po_carvings_stone_c, lm_po_carvings_po_carvings_stone_n], po_hut_a_po_hut_a_stone: [lm_po_hut_a_po_hut_a_stone_c, lm_po_hut_a_po_hut_a_stone_n], po_hut_b_po_hut_b_stone: [lm_po_hut_b_po_hut_b_stone_c, lm_po_hut_b_po_hut_b_stone_n], po_hut_c_po_hut_c_stone: [lm_po_hut_c_po_hut_c_stone_c, lm_po_hut_c_po_hut_c_stone_n], po_hut_d_po_hut_d_stone: [lm_po_hut_d_po_hut_d_stone_c, lm_po_hut_d_po_hut_d_stone_n], po_turaga_po_turaga_stone: [lm_po_turaga_po_turaga_stone_c, lm_po_turaga_po_turaga_stone_n], po_spire_a_po_spire_a_stone: [lm_po_spire_a_po_spire_a_stone_c, lm_po_spire_a_po_spire_a_stone_n], po_spire_b_po_spire_b_stone: [lm_po_spire_b_po_spire_b_stone_c, lm_po_spire_b_po_spire_b_stone_n], po_mesa_c_po_mesa_c_stone: [lm_po_mesa_c_po_mesa_c_stone_c, lm_po_mesa_c_po_mesa_c_stone_n], po_boulder_d_po_boulder_d_stone: [lm_po_boulder_d_po_boulder_d_stone_c, lm_po_boulder_d_po_boulder_d_stone_n], po_gate_po_gate_stone: [lm_po_gate_po_gate_stone_c, lm_po_gate_po_gate_stone_n], po_pebbles_po_pebbles_stone: [lm_po_pebbles_po_pebbles_stone_c, lm_po_pebbles_po_pebbles_stone_n], po_stall_a_po_stall_a_stone: [lm_po_stall_a_po_stall_a_stone_c, lm_po_stall_a_po_stall_a_stone_n], po_stall_a_po_stall_a_cloth: [lm_po_stall_a_po_stall_a_cloth_c, lm_po_stall_a_po_stall_a_cloth_n], po_stall_b_po_stall_b_stone: [lm_po_stall_b_po_stall_b_stone_c, lm_po_stall_b_po_stall_b_stone_n], po_stall_b_po_stall_b_cloth: [lm_po_stall_b_po_stall_b_cloth_c, lm_po_stall_b_po_stall_b_cloth_n], ta_hut_a_ta_hut_a_stone: [lm_ta_hut_a_ta_hut_a_stone_c, lm_ta_hut_a_ta_hut_a_stone_n], ta_hut_b_ta_hut_b_stone: [lm_ta_hut_b_ta_hut_b_stone_c, lm_ta_hut_b_ta_hut_b_stone_n], ta_hut_c_ta_hut_c_stone: [lm_ta_hut_c_ta_hut_c_stone_c, lm_ta_hut_c_ta_hut_c_stone_n], ta_vakama_ta_vakama_stone: [lm_ta_vakama_ta_vakama_stone_c, lm_ta_vakama_ta_vakama_stone_n], ta_wall_ta_wall_stone: [lm_ta_wall_ta_wall_stone_c, lm_ta_wall_ta_wall_stone_n], ta_wall_door_ta_wall_door_stone: [lm_ta_wall_door_ta_wall_door_stone_c, lm_ta_wall_door_ta_wall_door_stone_n], ta_wall_stair_ta_wall_stair_stone: [lm_ta_wall_stair_ta_wall_stair_stone_c, lm_ta_wall_stair_ta_wall_stair_stone_n], ta_tower_ta_tower_stone: [lm_ta_tower_ta_tower_stone_c, lm_ta_tower_ta_tower_stone_n], ta_gate_ta_gate_stone: [lm_ta_gate_ta_gate_stone_c, lm_ta_gate_ta_gate_stone_n], ta_bridge_ta_bridge_rock: [lm_ta_bridge_ta_bridge_rock_c, lm_ta_bridge_ta_bridge_rock_n], ta_torches_ta_torches_pale: [lm_ta_torches_ta_torches_pale_c, lm_ta_torches_ta_torches_pale_n], ta_brazier_ta_brazier_stone: [lm_ta_brazier_ta_brazier_stone_c, lm_ta_brazier_ta_brazier_stone_n], ta_cart_ta_cart_stone: [lm_ta_cart_ta_cart_stone_c, lm_ta_cart_ta_cart_stone_n], ta_merlon_ta_merlon_stone: [lm_ta_merlon_ta_merlon_stone_c, lm_ta_merlon_ta_merlon_stone_n] }).filter(([, [c, n]]) => c.length && n.length).map(([k, [c, n]]) => [k, { c: unzlibSync(c), n: unzlibSync(n) }])),
});
