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
import lm_onu_mouth_po_po_stone_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_po_po_stone_c.ktx2';
import lm_onu_mouth_po_po_stone_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_po_po_stone_n.ktx2';
import lm_onu_mouth_ko_ko_stone_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ko_ko_stone_c.ktx2';
import lm_onu_mouth_ko_ko_stone_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ko_ko_stone_n.ktx2';
import lm_onu_mouth_pn_pn_stone_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_pn_pn_stone_c.ktx2';
import lm_onu_mouth_pn_pn_stone_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_pn_pn_stone_n.ktx2';
import lm_onu_mouth_ta_ta_stone_c from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ta_ta_stone_c.ktx2';
import lm_onu_mouth_ta_ta_stone_n from 'optional:../../../../assets/world/landmarks/gpu/onu_mouth_ta_ta_stone_n.ktx2';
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
import lm_mason_po_sand_c from 'optional:../../../../assets/world/landmarks/gpu/mason_po_sand_c.ktx2';
import lm_mason_po_sand_n from 'optional:../../../../assets/world/landmarks/gpu/mason_po_sand_n.ktx2';
import lm_mason_po_gravel_c from 'optional:../../../../assets/world/landmarks/gpu/mason_po_gravel_c.ktx2';
import lm_mason_po_gravel_n from 'optional:../../../../assets/world/landmarks/gpu/mason_po_gravel_n.ktx2';
import lm_mason_po_rock_c from 'optional:../../../../assets/world/landmarks/gpu/mason_po_rock_c.ktx2';
import lm_mason_po_rock_n from 'optional:../../../../assets/world/landmarks/gpu/mason_po_rock_n.ktx2';
import lm_mason_po_slab_c from 'optional:../../../../assets/world/landmarks/gpu/mason_po_slab_c.ktx2';
import lm_mason_po_slab_n from 'optional:../../../../assets/world/landmarks/gpu/mason_po_slab_n.ktx2';
import lm_mason_po_cut_c from 'optional:../../../../assets/world/landmarks/gpu/mason_po_cut_c.ktx2';
import lm_mason_po_cut_n from 'optional:../../../../assets/world/landmarks/gpu/mason_po_cut_n.ktx2';
import lm_mason_po_dome_c from 'optional:../../../../assets/world/landmarks/gpu/mason_po_dome_c.ktx2';
import lm_mason_po_dome_n from 'optional:../../../../assets/world/landmarks/gpu/mason_po_dome_n.ktx2';
import lm_mason_po_wood_c from 'optional:../../../../assets/world/landmarks/gpu/mason_po_wood_c.ktx2';
import lm_mason_po_wood_n from 'optional:../../../../assets/world/landmarks/gpu/mason_po_wood_n.ktx2';
import lm_mason_po_rope_c from 'optional:../../../../assets/world/landmarks/gpu/mason_po_rope_c.ktx2';
import lm_mason_po_rope_n from 'optional:../../../../assets/world/landmarks/gpu/mason_po_rope_n.ktx2';
import lm_mason_po_weave_c from 'optional:../../../../assets/world/landmarks/gpu/mason_po_weave_c.ktx2';
import lm_mason_po_weave_n from 'optional:../../../../assets/world/landmarks/gpu/mason_po_weave_n.ktx2';
import lm_mason_po_block_c from 'optional:../../../../assets/world/landmarks/gpu/mason_po_block_c.ktx2';
import lm_mason_po_block_n from 'optional:../../../../assets/world/landmarks/gpu/mason_po_block_n.ktx2';
import lm_mason_ta_brick_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ta_brick_c.ktx2';
import lm_mason_ta_brick_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ta_brick_n.ktx2';
import lm_mason_ta_slab_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ta_slab_c.ktx2';
import lm_mason_ta_slab_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ta_slab_n.ktx2';
import lm_mason_ta_pave_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ta_pave_c.ktx2';
import lm_mason_ta_pave_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ta_pave_n.ktx2';
import lm_mason_ta_path_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ta_path_c.ktx2';
import lm_mason_ta_path_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ta_path_n.ktx2';
import lm_ta_bridge_ta_bridge_rock_c from 'optional:../../../../assets/world/landmarks/gpu/ta_bridge_ta_bridge_rock_c.ktx2';
import lm_ta_bridge_ta_bridge_rock_n from 'optional:../../../../assets/world/landmarks/gpu/ta_bridge_ta_bridge_rock_n.ktx2';
import lm_mason_le_trim_c from 'optional:../../../../assets/world/landmarks/gpu/mason_le_trim_c.ktx2';
import lm_mason_le_trim_n from 'optional:../../../../assets/world/landmarks/gpu/mason_le_trim_n.ktx2';
import lm_le_vines_le_vines_leaf_c from 'optional:../../../../assets/world/landmarks/gpu/le_vines_le_vines_leaf_c.ktx2';
import lm_le_vines_le_vines_leaf_n from 'optional:../../../../assets/world/landmarks/gpu/le_vines_le_vines_leaf_n.ktx2';
import lm_mason_ga_trim_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ga_trim_c.ktx2';
import lm_mason_ga_trim_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ga_trim_n.ktx2';
import lm_mason_ga_leaf_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ga_leaf_c.ktx2';
import lm_mason_ga_leaf_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ga_leaf_n.ktx2';
import lm_ga_lily_ga_lily_pad_c from 'optional:../../../../assets/world/landmarks/gpu/ga_lily_ga_lily_pad_c.ktx2';
import lm_ga_lily_ga_lily_pad_n from 'optional:../../../../assets/world/landmarks/gpu/ga_lily_ga_lily_pad_n.ktx2';
import lm_ga_wlily_ga_wlily_pad_c from 'optional:../../../../assets/world/landmarks/gpu/ga_wlily_ga_wlily_pad_c.ktx2';
import lm_ga_wlily_ga_wlily_pad_n from 'optional:../../../../assets/world/landmarks/gpu/ga_wlily_ga_wlily_pad_n.ktx2';
import lm_ga_wlilyc_ga_wlilyc_pad_c from 'optional:../../../../assets/world/landmarks/gpu/ga_wlilyc_ga_wlilyc_pad_c.ktx2';
import lm_ga_wlilyc_ga_wlilyc_pad_n from 'optional:../../../../assets/world/landmarks/gpu/ga_wlilyc_ga_wlilyc_pad_n.ktx2';
import lm_ga_wlilyc_ga_wlilyc_leaf_c from 'optional:../../../../assets/world/landmarks/gpu/ga_wlilyc_ga_wlilyc_leaf_c.ktx2';
import lm_ga_wlilyc_ga_wlilyc_leaf_n from 'optional:../../../../assets/world/landmarks/gpu/ga_wlilyc_ga_wlilyc_leaf_n.ktx2';
import lm_ga_stone_ga_stone_stone_c from 'optional:../../../../assets/world/landmarks/gpu/ga_stone_ga_stone_stone_c.ktx2';
import lm_ga_stone_ga_stone_stone_n from 'optional:../../../../assets/world/landmarks/gpu/ga_stone_ga_stone_stone_n.ktx2';
import lm_mason_ko_carved_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_carved_c.ktx2';
import lm_mason_ko_carved_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_carved_n.ktx2';
import lm_mason_ko_path_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_path_c.ktx2';
import lm_mason_ko_path_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_path_n.ktx2';
import lm_mason_ko_ice_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_ice_c.ktx2';
import lm_mason_ko_ice_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_ice_n.ktx2';
import lm_mason_ko_snow_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_snow_c.ktx2';
import lm_mason_ko_snow_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_snow_n.ktx2';
import lm_mason_ko_bark_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_bark_c.ktx2';
import lm_mason_ko_bark_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_bark_n.ktx2';
import lm_mason_ko_floor_c from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_floor_c.ktx2';
import lm_mason_ko_floor_n from 'optional:../../../../assets/world/landmarks/gpu/mason_ko_floor_n.ktx2';

const registry = window.__worldData || (window.__worldData = {});
/**
 * @returns {{list:object, files:Object<string, Uint8Array>}} the listing (gpu.json) and each texture's KTX 2.0 bytes
 *   by name (one not made yet is absent); `landmarks`: the landmarks' by `<id>_<material>` ({c, n}: KTX 2.0 bytes)
 */
registry['matanui-gpu'] = () => ({
  list,
  files: Object.fromEntries(Object.entries({ ground, foliage, cover, barkC, barkN, rockC, rockN }).filter(([, b]) => b.length).map(([k, b]) => [k, unzlibSync(b)])),
  landmarks: Object.fromEntries(Object.entries({ mason_le_trim: [lm_mason_le_trim_c, lm_mason_le_trim_n], le_vines_le_vines_leaf: [lm_le_vines_le_vines_leaf_c, lm_le_vines_le_vines_leaf_n], mason_ga_trim: [lm_mason_ga_trim_c, lm_mason_ga_trim_n], mason_ga_leaf: [lm_mason_ga_leaf_c, lm_mason_ga_leaf_n], ga_lily_ga_lily_pad: [lm_ga_lily_ga_lily_pad_c, lm_ga_lily_ga_lily_pad_n], ga_wlily_ga_wlily_pad: [lm_ga_wlily_ga_wlily_pad_c, lm_ga_wlily_ga_wlily_pad_n], ga_wlilyc_ga_wlilyc_pad: [lm_ga_wlilyc_ga_wlilyc_pad_c, lm_ga_wlilyc_ga_wlilyc_pad_n], ga_wlilyc_ga_wlilyc_leaf: [lm_ga_wlilyc_ga_wlilyc_leaf_c, lm_ga_wlilyc_ga_wlilyc_leaf_n], ga_stone_ga_stone_stone: [lm_ga_stone_ga_stone_stone_c, lm_ga_stone_ga_stone_stone_n], mason_ta_brick: [lm_mason_ta_brick_c, lm_mason_ta_brick_n], mason_ta_slab: [lm_mason_ta_slab_c, lm_mason_ta_slab_n], mason_ta_pave: [lm_mason_ta_pave_c, lm_mason_ta_pave_n], mason_ta_path: [lm_mason_ta_path_c, lm_mason_ta_path_n], ta_bridge_ta_bridge_rock: [lm_ta_bridge_ta_bridge_rock_c, lm_ta_bridge_ta_bridge_rock_n], mason_po_sand: [lm_mason_po_sand_c, lm_mason_po_sand_n], mason_po_gravel: [lm_mason_po_gravel_c, lm_mason_po_gravel_n], mason_po_rock: [lm_mason_po_rock_c, lm_mason_po_rock_n], mason_po_slab: [lm_mason_po_slab_c, lm_mason_po_slab_n], mason_po_cut: [lm_mason_po_cut_c, lm_mason_po_cut_n], mason_po_dome: [lm_mason_po_dome_c, lm_mason_po_dome_n], mason_po_wood: [lm_mason_po_wood_c, lm_mason_po_wood_n], mason_po_rope: [lm_mason_po_rope_c, lm_mason_po_rope_n], mason_po_weave: [lm_mason_po_weave_c, lm_mason_po_weave_n], mason_po_block: [lm_mason_po_block_c, lm_mason_po_block_n], toa_head_toa_head: [lm_toa_head_toa_head_c, lm_toa_head_toa_head_n], toa_head_outcrop: [lm_toa_head_outcrop_c, lm_toa_head_outcrop_n], toa_head_terrace: [lm_toa_head_terrace_c, lm_toa_head_terrace_n], toa_head_viaduct: [lm_toa_head_viaduct_c, lm_toa_head_viaduct_n], great_telescope_env_stack: [lm_great_telescope_env_stack_c, lm_great_telescope_env_stack_n], great_telescope_env_cliff: [lm_great_telescope_env_cliff_c, lm_great_telescope_env_cliff_n], great_telescope_telescope_base: [lm_great_telescope_telescope_base_c, lm_great_telescope_telescope_base_n], great_telescope_telescope_arm: [lm_great_telescope_telescope_arm_c, lm_great_telescope_telescope_arm_n], kini_temple_kini_temple: [lm_kini_temple_kini_temple_c, lm_kini_temple_kini_temple_n], kini_temple_kini_tower: [lm_kini_temple_kini_tower_c, lm_kini_temple_kini_tower_n], kini_temple_kini_shrine: [lm_kini_temple_kini_shrine_c, lm_kini_temple_kini_shrine_n], kini_temple_kini_metal: [lm_kini_temple_kini_metal_c, lm_kini_temple_kini_metal_n], onu_mouth_po_po_stone: [lm_onu_mouth_po_po_stone_c, lm_onu_mouth_po_po_stone_n], onu_mouth_ko_ko_stone: [lm_onu_mouth_ko_ko_stone_c, lm_onu_mouth_ko_ko_stone_n], onu_mouth_pn_pn_stone: [lm_onu_mouth_pn_pn_stone_c, lm_onu_mouth_pn_pn_stone_n], onu_mouth_ta_ta_stone: [lm_onu_mouth_ta_ta_stone_c, lm_onu_mouth_ta_ta_stone_n], suva_ta_suva_ta_stone: [lm_suva_ta_suva_ta_stone_c, lm_suva_ta_suva_ta_stone_n], suva_ta_suva_ta_masks: [lm_suva_ta_suva_ta_masks_c, lm_suva_ta_suva_ta_masks_n], suva_ta_suva_ta_gold: [lm_suva_ta_suva_ta_gold_c, lm_suva_ta_suva_ta_gold_n], suva_ga_suva_ga_stone: [lm_suva_ga_suva_ga_stone_c, lm_suva_ga_suva_ga_stone_n], suva_ga_suva_ga_masks: [lm_suva_ga_suva_ga_masks_c, lm_suva_ga_suva_ga_masks_n], suva_ga_suva_ga_gold: [lm_suva_ga_suva_ga_gold_c, lm_suva_ga_suva_ga_gold_n], suva_po_suva_po_stone: [lm_suva_po_suva_po_stone_c, lm_suva_po_suva_po_stone_n], suva_po_suva_po_masks: [lm_suva_po_suva_po_masks_c, lm_suva_po_suva_po_masks_n], suva_po_suva_po_gold: [lm_suva_po_suva_po_gold_c, lm_suva_po_suva_po_gold_n], suva_le_suva_le_stone: [lm_suva_le_suva_le_stone_c, lm_suva_le_suva_le_stone_n], suva_le_suva_le_masks: [lm_suva_le_suva_le_masks_c, lm_suva_le_suva_le_masks_n], suva_le_suva_le_gold: [lm_suva_le_suva_le_gold_c, lm_suva_le_suva_le_gold_n], suva_ko_suva_ko_stone: [lm_suva_ko_suva_ko_stone_c, lm_suva_ko_suva_ko_stone_n], suva_ko_suva_ko_masks: [lm_suva_ko_suva_ko_masks_c, lm_suva_ko_suva_ko_masks_n], suva_ko_suva_ko_gold: [lm_suva_ko_suva_ko_gold_c, lm_suva_ko_suva_ko_gold_n], mason_ko_carved: [lm_mason_ko_carved_c, lm_mason_ko_carved_n], mason_ko_path: [lm_mason_ko_path_c, lm_mason_ko_path_n], mason_ko_ice: [lm_mason_ko_ice_c, lm_mason_ko_ice_n], mason_ko_snow: [lm_mason_ko_snow_c, lm_mason_ko_snow_n], mason_ko_bark: [lm_mason_ko_bark_c, lm_mason_ko_bark_n], mason_ko_floor: [lm_mason_ko_floor_c, lm_mason_ko_floor_n] }).filter(([, [c, n]]) => c.length && n.length).map(([k, [c, n]]) => [k, { c: unzlibSync(c), n: unzlibSync(n) }])),
});
