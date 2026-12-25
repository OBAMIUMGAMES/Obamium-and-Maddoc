/**
 * MATA NUI's data as one script (dist/world/matanui.js, built by tools/build-web.mjs as its own bundle): the
 * game does not carry the island in its main script, it adds this one to the page when the open world is first
 * entered (src/js/world/loader.js). A page opened from file:// - the APK's WebView - cannot fetch its own files,
 * but it can always run another script.
 *
 * The build deflates the .bin files and the kits (they are the pipeline's raw output in the repository); here
 * they are inflated again when the game asks for them.
 */
import { unrepack } from './repack.js';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { ready as meshReady, unpackMesh } from './meshpack.js';
import meta from '../../../../assets/world/matanui/island.json';
// the survey of the island's own climbs and obstacles, for the developer's tools (tools/matanui/traversecheck.mjs;
// src/js/traversal/network.js)
import traverse from '../../../../assets/world/matanui/traverse.json';
import height from '../../../../assets/world/matanui/height.bin';
import mat from '../../../../assets/world/matanui/mat.bin';
import fluid from '../../../../assets/world/matanui/fluid.bin';
import fluidh from '../../../../assets/world/matanui/fluidh.bin';
import regions from '../../../../assets/world/matanui/regions.bin';
// the island's horizon toward the sun's and the moon's bearings (03_export.py, "THE HORIZON"): the day and night
import sky from '../../../../assets/world/matanui/sky.bin';
import surface from '../../../../assets/world/matanui/surface.png';
import props from 'optional:../../../../assets/world/matanui/props.bin';
// the fresh water's currents (tools/matanui/11_currents.mjs)
import currents from 'optional:../../../../assets/world/matanui/currents.bin';
import chart from 'optional:../../../../assets/world/matanui/chart.webp';
import kitRocks from 'optional:../../../../assets/world/kits/rocks.glb';
import kitCliffs from 'optional:../../../../assets/world/kits/cliffs.glb';
// (the first build's plants and rocks and the first Ta-Koro and Le-Koro kits are gone: 0.52.0; tools/matanui/kits/ makes them again)
// the environment overhaul's flora (tools/envassets/flora_kit.py): its models, the bark sheet's layout (its pictures and
// the foliage atlas are in the island's texture scripts: matanuiTexData.js, matanuiGpuData.js)
import kitFlora from 'optional:../../../../assets/world/kits/flora.glb';
import barkCells from '../../../../assets/world/kits/barkdetail.json';
// the overhaul's scanned rocks (tools/envassets/scan_rocks.py): cliffs, boulders, shelves, moss rocks, stumps; their sheets'
// layout (the sheets themselves: the texture scripts)
import kitScanRocks from 'optional:../../../../assets/world/kits/scan_rocks.glb';
import rockCells from '../../../../assets/world/kits/rockdetail.json';
// the geology overhaul's ground cover (tools/envassets/cover_kit.py; tools/matanui/06_scatter.py): the ferns' meshes, the
// listing, and where they grow (the cover masks); the grass cards' and ferns' atlas is in the texture scripts
import kitCover from 'optional:../../../../assets/world/kits/cover.glb';
import coverListing from '../../../../assets/world/kits/cover.json';
import coverMasks from 'optional:../../../../assets/world/matanui/cover.bin';
// the fighters' traversal clips (tools/traversal/bake.mjs): played only on the island
import travToaku from 'optional:../../../../assets/models/traversal/toaku.glb';
import travTahu from 'optional:../../../../assets/models/traversal/tahu.glb';
import travDreadnought from 'optional:../../../../assets/models/traversal/dreadnought.glb';

// the landmarks (tools/landmarks/game_export.mjs; src/js/world/landmarks.js): their listing and each one's geometry (their
// pictures are in the texture scripts)
import landmarkList from '../../../../assets/world/landmarks/landmarks.json';
import lmToaHead from 'optional:../../../../assets/world/landmarks/toa_head.glb';
import lm_toa_amaja from 'optional:../../../../assets/world/landmarks/toa_amaja.glb';
import lm_toa_bridge from 'optional:../../../../assets/world/landmarks/toa_bridge.glb';
import lmTelescope from 'optional:../../../../assets/world/landmarks/great_telescope.glb';
import lmKiniTemple from 'optional:../../../../assets/world/landmarks/kini_temple.glb';
import lmNahoFalls from 'optional:../../../../assets/world/landmarks/naho_falls.glb';
import lmOnuMouth_po from 'optional:../../../../assets/world/landmarks/onu_mouth_po.glb';
import lmOnuMouth_ko from 'optional:../../../../assets/world/landmarks/onu_mouth_ko.glb';
import lmOnuMouth_pn from 'optional:../../../../assets/world/landmarks/onu_mouth_pn.glb';
import lmOnuMouth_ta from 'optional:../../../../assets/world/landmarks/onu_mouth_ta.glb';
import lmOnuMouth_le from 'optional:../../../../assets/world/landmarks/onu_mouth_le.glb';
import lm_suva_ta from 'optional:../../../../assets/world/landmarks/suva_ta.glb';
import lm_suva_ga from 'optional:../../../../assets/world/landmarks/suva_ga.glb';
import lm_suva_po from 'optional:../../../../assets/world/landmarks/suva_po.glb';
import lm_suva_le from 'optional:../../../../assets/world/landmarks/suva_le.glb';
import lm_suva_ko from 'optional:../../../../assets/world/landmarks/suva_ko.glb';
import lm_po_ground_0 from 'optional:../../../../assets/world/landmarks/po_ground_0.glb';
import lm_po_ground_1 from 'optional:../../../../assets/world/landmarks/po_ground_1.glb';
import lm_po_ground_2 from 'optional:../../../../assets/world/landmarks/po_ground_2.glb';
import lm_po_ground_3 from 'optional:../../../../assets/world/landmarks/po_ground_3.glb';
import lm_po_ground_4 from 'optional:../../../../assets/world/landmarks/po_ground_4.glb';
import lm_po_ground_5 from 'optional:../../../../assets/world/landmarks/po_ground_5.glb';
import lm_po_ground_6 from 'optional:../../../../assets/world/landmarks/po_ground_6.glb';
import lm_po_ground_7 from 'optional:../../../../assets/world/landmarks/po_ground_7.glb';
import lm_po_ground_8 from 'optional:../../../../assets/world/landmarks/po_ground_8.glb';
import lm_po_ground_9 from 'optional:../../../../assets/world/landmarks/po_ground_9.glb';
import lm_po_ground_10 from 'optional:../../../../assets/world/landmarks/po_ground_10.glb';
import lm_po_ground_11 from 'optional:../../../../assets/world/landmarks/po_ground_11.glb';
import lm_po_ground_12 from 'optional:../../../../assets/world/landmarks/po_ground_12.glb';
import lm_po_ground_13 from 'optional:../../../../assets/world/landmarks/po_ground_13.glb';
import lm_po_ground_14 from 'optional:../../../../assets/world/landmarks/po_ground_14.glb';
import lm_po_ground_15 from 'optional:../../../../assets/world/landmarks/po_ground_15.glb';
import lm_po_cliffs_0 from 'optional:../../../../assets/world/landmarks/po_cliffs_0.glb';
import lm_po_cliffs_1 from 'optional:../../../../assets/world/landmarks/po_cliffs_1.glb';
import lm_po_cliffs_2 from 'optional:../../../../assets/world/landmarks/po_cliffs_2.glb';
import lm_po_cliffs_3 from 'optional:../../../../assets/world/landmarks/po_cliffs_3.glb';
import lm_po_cliffs_4 from 'optional:../../../../assets/world/landmarks/po_cliffs_4.glb';
import lm_po_cliffs_5 from 'optional:../../../../assets/world/landmarks/po_cliffs_5.glb';
import lm_po_cliffs_6 from 'optional:../../../../assets/world/landmarks/po_cliffs_6.glb';
import lm_po_cliffs_7 from 'optional:../../../../assets/world/landmarks/po_cliffs_7.glb';
import lm_po_cliffs_8 from 'optional:../../../../assets/world/landmarks/po_cliffs_8.glb';
import lm_po_cliffs_9 from 'optional:../../../../assets/world/landmarks/po_cliffs_9.glb';
import lm_po_cliffs_10 from 'optional:../../../../assets/world/landmarks/po_cliffs_10.glb';
import lm_po_cliffs_11 from 'optional:../../../../assets/world/landmarks/po_cliffs_11.glb';
import lm_po_cliffs_12 from 'optional:../../../../assets/world/landmarks/po_cliffs_12.glb';
import lm_po_cliffs_13 from 'optional:../../../../assets/world/landmarks/po_cliffs_13.glb';
import lm_po_cliffs_14 from 'optional:../../../../assets/world/landmarks/po_cliffs_14.glb';
import lm_po_road_0 from 'optional:../../../../assets/world/landmarks/po_road_0.glb';
import lm_po_road_1 from 'optional:../../../../assets/world/landmarks/po_road_1.glb';
import lm_po_road_2 from 'optional:../../../../assets/world/landmarks/po_road_2.glb';
import lm_po_road_3 from 'optional:../../../../assets/world/landmarks/po_road_3.glb';
import lm_po_road_4 from 'optional:../../../../assets/world/landmarks/po_road_4.glb';
import lm_po_quarry_0 from 'optional:../../../../assets/world/landmarks/po_quarry_0.glb';
import lm_po_quarry_1 from 'optional:../../../../assets/world/landmarks/po_quarry_1.glb';
import lm_po_quarry_2 from 'optional:../../../../assets/world/landmarks/po_quarry_2.glb';
import lm_po_quarry_3 from 'optional:../../../../assets/world/landmarks/po_quarry_3.glb';
import lm_po_quarry_4 from 'optional:../../../../assets/world/landmarks/po_quarry_4.glb';
import lm_po_quarry_5 from 'optional:../../../../assets/world/landmarks/po_quarry_5.glb';
import lm_po_quarry_6 from 'optional:../../../../assets/world/landmarks/po_quarry_6.glb';
import lm_po_quarry_7 from 'optional:../../../../assets/world/landmarks/po_quarry_7.glb';
import lm_po_gorge_0 from 'optional:../../../../assets/world/landmarks/po_gorge_0.glb';
import lm_po_gorge_1 from 'optional:../../../../assets/world/landmarks/po_gorge_1.glb';
import lm_po_gorge_2 from 'optional:../../../../assets/world/landmarks/po_gorge_2.glb';
import lm_po_gorge_3 from 'optional:../../../../assets/world/landmarks/po_gorge_3.glb';
import lm_po_gorge_4 from 'optional:../../../../assets/world/landmarks/po_gorge_4.glb';
import lm_po_gorge_5 from 'optional:../../../../assets/world/landmarks/po_gorge_5.glb';
import lm_po_gate from 'optional:../../../../assets/world/landmarks/po_gate.glb';
import lm_po_gate_head from 'optional:../../../../assets/world/landmarks/po_gate_head.glb';
import lm_po_hut_one from 'optional:../../../../assets/world/landmarks/po_hut_one.glb';
import lm_po_hut_one2 from 'optional:../../../../assets/world/landmarks/po_hut_one2.glb';
import lm_po_hut_pair from 'optional:../../../../assets/world/landmarks/po_hut_pair.glb';
import lm_po_hut_pair2 from 'optional:../../../../assets/world/landmarks/po_hut_pair2.glb';
import lm_po_hut_three2 from 'optional:../../../../assets/world/landmarks/po_hut_three2.glb';
import lm_po_hut_four from 'optional:../../../../assets/world/landmarks/po_hut_four.glb';
import lm_po_hut_four2 from 'optional:../../../../assets/world/landmarks/po_hut_four2.glb';
import lm_po_hut_five from 'optional:../../../../assets/world/landmarks/po_hut_five.glb';
import lm_po_hut_row from 'optional:../../../../assets/world/landmarks/po_hut_row.glb';
import lm_po_hut_row2 from 'optional:../../../../assets/world/landmarks/po_hut_row2.glb';
import lm_po_hut_pile from 'optional:../../../../assets/world/landmarks/po_hut_pile.glb';
import lm_po_hut_pile2 from 'optional:../../../../assets/world/landmarks/po_hut_pile2.glb';
import lm_po_hut_tall from 'optional:../../../../assets/world/landmarks/po_hut_tall.glb';
import lm_po_hut_low from 'optional:../../../../assets/world/landmarks/po_hut_low.glb';
import lm_po_hut_small from 'optional:../../../../assets/world/landmarks/po_hut_small.glb';
import lm_po_hut_onewa from 'optional:../../../../assets/world/landmarks/po_hut_onewa.glb';
import lm_po_komau from 'optional:../../../../assets/world/landmarks/po_komau.glb';
import lm_po_huki_door from 'optional:../../../../assets/world/landmarks/po_huki_door.glb';
import lm_po_stair_0 from 'optional:../../../../assets/world/landmarks/po_stair_0.glb';
import lm_po_stair_1 from 'optional:../../../../assets/world/landmarks/po_stair_1.glb';
import lm_po_stair_2 from 'optional:../../../../assets/world/landmarks/po_stair_2.glb';
import lm_po_stair_3 from 'optional:../../../../assets/world/landmarks/po_stair_3.glb';
import lm_po_stair_4 from 'optional:../../../../assets/world/landmarks/po_stair_4.glb';
import lm_po_stair_5 from 'optional:../../../../assets/world/landmarks/po_stair_5.glb';
import lm_po_stair_6 from 'optional:../../../../assets/world/landmarks/po_stair_6.glb';
import lm_po_field from 'optional:../../../../assets/world/landmarks/po_field.glb';
import lm_po_goal from 'optional:../../../../assets/world/landmarks/po_goal.glb';
import lm_po_hollow from 'optional:../../../../assets/world/landmarks/po_hollow.glb';
import lm_po_mstall_a from 'optional:../../../../assets/world/landmarks/po_mstall_a.glb';
import lm_po_mstall_b from 'optional:../../../../assets/world/landmarks/po_mstall_b.glb';
import lm_po_mstall_c from 'optional:../../../../assets/world/landmarks/po_mstall_c.glb';
import lm_po_mstall_d from 'optional:../../../../assets/world/landmarks/po_mstall_d.glb';
import lm_po_mstall_e from 'optional:../../../../assets/world/landmarks/po_mstall_e.glb';
import lm_po_mstall_f from 'optional:../../../../assets/world/landmarks/po_mstall_f.glb';
import lm_po_mstall_g from 'optional:../../../../assets/world/landmarks/po_mstall_g.glb';
import lm_po_mstall_h from 'optional:../../../../assets/world/landmarks/po_mstall_h.glb';
import lm_po_goods_cloth from 'optional:../../../../assets/world/landmarks/po_goods_cloth.glb';
import lm_po_goods_fruit from 'optional:../../../../assets/world/landmarks/po_goods_fruit.glb';
import lm_po_goods_kohlii from 'optional:../../../../assets/world/landmarks/po_goods_kohlii.glb';
import lm_po_goods_masks from 'optional:../../../../assets/world/landmarks/po_goods_masks.glb';
import lm_po_goods_pots from 'optional:../../../../assets/world/landmarks/po_goods_pots.glb';
import lm_po_goods_rope from 'optional:../../../../assets/world/landmarks/po_goods_rope.glb';
import lm_po_goods_spice from 'optional:../../../../assets/world/landmarks/po_goods_spice.glb';
import lm_po_goods_stones from 'optional:../../../../assets/world/landmarks/po_goods_stones.glb';
import lm_po_goods_tools from 'optional:../../../../assets/world/landmarks/po_goods_tools.glb';
import lm_po_mast2 from 'optional:../../../../assets/world/landmarks/po_mast2.glb';
import lm_po_sail_a from 'optional:../../../../assets/world/landmarks/po_sail_a.glb';
import lm_po_sail_b from 'optional:../../../../assets/world/landmarks/po_sail_b.glb';
import lm_po_sail_c from 'optional:../../../../assets/world/landmarks/po_sail_c.glb';
import lm_po_well2 from 'optional:../../../../assets/world/landmarks/po_well2.glb';
import lm_po_pen2 from 'optional:../../../../assets/world/landmarks/po_pen2.glb';
import lm_po_lamp from 'optional:../../../../assets/world/landmarks/po_lamp.glb';
import lm_po_headblock_a from 'optional:../../../../assets/world/landmarks/po_headblock_a.glb';
import lm_po_headblock_b from 'optional:../../../../assets/world/landmarks/po_headblock_b.glb';
import lm_po_headblock_c from 'optional:../../../../assets/world/landmarks/po_headblock_c.glb';
import lm_po_matanui_big from 'optional:../../../../assets/world/landmarks/po_matanui_big.glb';
import lm_po_matanui_half from 'optional:../../../../assets/world/landmarks/po_matanui_half.glb';
import lm_po_matanui_road_a from 'optional:../../../../assets/world/landmarks/po_matanui_road_a.glb';
import lm_po_matanui_road_b from 'optional:../../../../assets/world/landmarks/po_matanui_road_b.glb';
import lm_po_letter_wall from 'optional:../../../../assets/world/landmarks/po_letter_wall.glb';
import lm_po_word_po from 'optional:../../../../assets/world/landmarks/po_word_po.glb';
import lm_po_road_head_a from 'optional:../../../../assets/world/landmarks/po_road_head_a.glb';
import lm_po_road_head_b from 'optional:../../../../assets/world/landmarks/po_road_head_b.glb';
import lm_po_road_head_c from 'optional:../../../../assets/world/landmarks/po_road_head_c.glb';
import lm_po_rubble_0 from 'optional:../../../../assets/world/landmarks/po_rubble_0.glb';
import lm_po_rubble_1 from 'optional:../../../../assets/world/landmarks/po_rubble_1.glb';
import lm_po_rubble_2 from 'optional:../../../../assets/world/landmarks/po_rubble_2.glb';
import lm_po_toa_akaku from 'optional:../../../../assets/world/landmarks/po_toa_akaku.glb';
import lm_po_toa_hau from 'optional:../../../../assets/world/landmarks/po_toa_hau.glb';
import lm_po_toa_kakama from 'optional:../../../../assets/world/landmarks/po_toa_kakama.glb';
import lm_po_toa_kaukau from 'optional:../../../../assets/world/landmarks/po_toa_kaukau.glb';
import lm_po_toa_miru from 'optional:../../../../assets/world/landmarks/po_toa_miru.glb';
import lm_po_toa_pakari from 'optional:../../../../assets/world/landmarks/po_toa_pakari.glb';
import lm_po_stand from 'optional:../../../../assets/world/landmarks/po_stand.glb';
import lm_po_derrick from 'optional:../../../../assets/world/landmarks/po_derrick.glb';
import lm_po_staging from 'optional:../../../../assets/world/landmarks/po_staging.glb';
import lm_po_tripod from 'optional:../../../../assets/world/landmarks/po_tripod.glb';
import lm_po_sledge from 'optional:../../../../assets/world/landmarks/po_sledge.glb';
import lm_po_ladder from 'optional:../../../../assets/world/landmarks/po_ladder.glb';
import lm_po_barrow from 'optional:../../../../assets/world/landmarks/po_barrow.glb';
import lm_po_tools_yard from 'optional:../../../../assets/world/landmarks/po_tools_yard.glb';
import lm_po_stack_a from 'optional:../../../../assets/world/landmarks/po_stack_a.glb';
import lm_po_stack_b from 'optional:../../../../assets/world/landmarks/po_stack_b.glb';
import lm_po_spoil_0 from 'optional:../../../../assets/world/landmarks/po_spoil_0.glb';
import lm_po_spoil_1 from 'optional:../../../../assets/world/landmarks/po_spoil_1.glb';
// Po-Koro's houses (village_po.py), standing many times
import lm_ta_hut_a from 'optional:../../../../assets/world/landmarks/ta_hut_a.glb';
import lm_ta_hut_c from 'optional:../../../../assets/world/landmarks/ta_hut_c.glb';
import lm_ta_hut_d from 'optional:../../../../assets/world/landmarks/ta_hut_d.glb';
import lm_ta_vakama from 'optional:../../../../assets/world/landmarks/ta_vakama.glb';
import lm_ta_wall from 'optional:../../../../assets/world/landmarks/ta_wall.glb';
import lm_ta_wall_stair from 'optional:../../../../assets/world/landmarks/ta_wall_stair.glb';
import lm_ta_tower from 'optional:../../../../assets/world/landmarks/ta_tower.glb';
import lm_ta_gate from 'optional:../../../../assets/world/landmarks/ta_gate.glb';
import lm_ta_shore from 'optional:../../../../assets/world/landmarks/ta_shore.glb';
import lm_ta_lamp from 'optional:../../../../assets/world/landmarks/ta_lamp.glb';
import lm_ta_brazier from 'optional:../../../../assets/world/landmarks/ta_brazier.glb';
import lm_ta_west from 'optional:../../../../assets/world/landmarks/ta_west.glb';
import lm_ta_east from 'optional:../../../../assets/world/landmarks/ta_east.glb';
import lm_ta_middle from 'optional:../../../../assets/world/landmarks/ta_middle.glb';
import lm_ta_castle from 'optional:../../../../assets/world/landmarks/ta_castle.glb';
import lm_ta_castle_top from 'optional:../../../../assets/world/landmarks/ta_castle_top.glb';
import lm_ta_life_court_e from 'optional:../../../../assets/world/landmarks/ta_life_court_e.glb';
import lm_ta_life_court_w from 'optional:../../../../assets/world/landmarks/ta_life_court_w.glb';
import lm_ta_life_end0_e from 'optional:../../../../assets/world/landmarks/ta_life_end0_e.glb';
import lm_ta_life_end0_w from 'optional:../../../../assets/world/landmarks/ta_life_end0_w.glb';
import lm_ta_life_end1_e from 'optional:../../../../assets/world/landmarks/ta_life_end1_e.glb';
import lm_ta_life_end1_w from 'optional:../../../../assets/world/landmarks/ta_life_end1_w.glb';
import lm_ta_life_end2_e from 'optional:../../../../assets/world/landmarks/ta_life_end2_e.glb';
import lm_ta_life_end2_w from 'optional:../../../../assets/world/landmarks/ta_life_end2_w.glb';
import lm_ta_life_gate_e from 'optional:../../../../assets/world/landmarks/ta_life_gate_e.glb';
import lm_ta_life_gate_w from 'optional:../../../../assets/world/landmarks/ta_life_gate_w.glb';
import lm_ta_life_hall from 'optional:../../../../assets/world/landmarks/ta_life_hall.glb';
import lm_ta_life_keep from 'optional:../../../../assets/world/landmarks/ta_life_keep.glb';
import lm_ta_life_market_en from 'optional:../../../../assets/world/landmarks/ta_life_market_en.glb';
import lm_ta_life_market_es from 'optional:../../../../assets/world/landmarks/ta_life_market_es.glb';
import lm_ta_life_market_wn from 'optional:../../../../assets/world/landmarks/ta_life_market_wn.glb';
import lm_ta_life_market_ws from 'optional:../../../../assets/world/landmarks/ta_life_market_ws.glb';
import lm_ta_life_mid1_e from 'optional:../../../../assets/world/landmarks/ta_life_mid1_e.glb';
import lm_ta_life_mid1_w from 'optional:../../../../assets/world/landmarks/ta_life_mid1_w.glb';
import lm_ta_life_roof_e from 'optional:../../../../assets/world/landmarks/ta_life_roof_e.glb';
import lm_ta_life_roof_w from 'optional:../../../../assets/world/landmarks/ta_life_roof_w.glb';
import lm_ta_life_shrine from 'optional:../../../../assets/world/landmarks/ta_life_shrine.glb';
import lm_ta_life_square from 'optional:../../../../assets/world/landmarks/ta_life_square.glb';
import lm_ta_life_yard_en from 'optional:../../../../assets/world/landmarks/ta_life_yard_en.glb';
import lm_ta_life_yard_es from 'optional:../../../../assets/world/landmarks/ta_life_yard_es.glb';
import lm_ta_life_yard_wn from 'optional:../../../../assets/world/landmarks/ta_life_yard_wn.glb';
import lm_ta_life_yard_ws from 'optional:../../../../assets/world/landmarks/ta_life_yard_ws.glb';
import lm_ta_statue from 'optional:../../../../assets/world/landmarks/ta_statue.glb';
import lm_ta_road from 'optional:../../../../assets/world/landmarks/ta_road.glb';
import lm_ta_guard from 'optional:../../../../assets/world/landmarks/ta_guard.glb';
import lm_ta_bridge from 'optional:../../../../assets/world/landmarks/ta_bridge.glb';
// Le-Koro's pieces (tools/landmarks/village_le.py)
import lm_le_city_plaza from 'optional:../../../../assets/world/landmarks/le_city_plaza.glb';
import lm_le_city_upper from 'optional:../../../../assets/world/landmarks/le_city_upper.glb';
import lm_le_city_low1 from 'optional:../../../../assets/world/landmarks/le_city_low1.glb';
import lm_le_city_mid from 'optional:../../../../assets/world/landmarks/le_city_mid.glb';
import lm_le_city_n1 from 'optional:../../../../assets/world/landmarks/le_city_n1.glb';
import lm_le_city_n2 from 'optional:../../../../assets/world/landmarks/le_city_n2.glb';
import lm_le_city_n3 from 'optional:../../../../assets/world/landmarks/le_city_n3.glb';
import lm_le_city_w1 from 'optional:../../../../assets/world/landmarks/le_city_w1.glb';
import lm_le_city_w2 from 'optional:../../../../assets/world/landmarks/le_city_w2.glb';
import lm_le_city_w3 from 'optional:../../../../assets/world/landmarks/le_city_w3.glb';
import lm_le_city_low2 from 'optional:../../../../assets/world/landmarks/le_city_low2.glb';
import lm_le_city_low3 from 'optional:../../../../assets/world/landmarks/le_city_low3.glb';
import lm_le_city_s1 from 'optional:../../../../assets/world/landmarks/le_city_s1.glb';
import lm_le_city_s2 from 'optional:../../../../assets/world/landmarks/le_city_s2.glb';
import lm_le_city_s3 from 'optional:../../../../assets/world/landmarks/le_city_s3.glb';
import lm_le_city_range from 'optional:../../../../assets/world/landmarks/le_city_range.glb';
import lm_le_city_g1 from 'optional:../../../../assets/world/landmarks/le_city_g1.glb';
import lm_le_city_g2 from 'optional:../../../../assets/world/landmarks/le_city_g2.glb';
import lm_le_city_g3 from 'optional:../../../../assets/world/landmarks/le_city_g3.glb';
import lm_le_city_stair from 'optional:../../../../assets/world/landmarks/le_city_stair.glb';
import lm_le_city_glow from 'optional:../../../../assets/world/landmarks/le_city_glow.glb';
import lm_le_hut from 'optional:../../../../assets/world/landmarks/le_hut.glb';
import lm_le_hut_b from 'optional:../../../../assets/world/landmarks/le_hut_b.glb';
import lm_le_hut3 from 'optional:../../../../assets/world/landmarks/le_hut3.glb';
import lm_le_hut_hang from 'optional:../../../../assets/world/landmarks/le_hut_hang.glb';
import lm_le_matau from 'optional:../../../../assets/world/landmarks/le_matau.glb';
import lm_le_lift_cage from 'optional:../../../../assets/world/landmarks/le_lift_cage.glb';
import lm_le_lift_rope from 'optional:../../../../assets/world/landmarks/le_lift_rope.glb';
import lm_le_vines from 'optional:../../../../assets/world/landmarks/le_vines.glb';
import lm_ga_city_square from 'optional:../../../../assets/world/landmarks/ga_city_square.glb';
import lm_ga_city_shore from 'optional:../../../../assets/world/landmarks/ga_city_shore.glb';
import lm_ga_city_field from 'optional:../../../../assets/world/landmarks/ga_city_field.glb';
import lm_ga_city_nokama from 'optional:../../../../assets/world/landmarks/ga_city_nokama.glb';
import lm_ga_city_w1 from 'optional:../../../../assets/world/landmarks/ga_city_w1.glb';
import lm_ga_city_w2 from 'optional:../../../../assets/world/landmarks/ga_city_w2.glb';
import lm_ga_city_w3 from 'optional:../../../../assets/world/landmarks/ga_city_w3.glb';
import lm_ga_city_w4 from 'optional:../../../../assets/world/landmarks/ga_city_w4.glb';
import lm_ga_city_w5 from 'optional:../../../../assets/world/landmarks/ga_city_w5.glb';
import lm_ga_city_n1 from 'optional:../../../../assets/world/landmarks/ga_city_n1.glb';
import lm_ga_city_n2 from 'optional:../../../../assets/world/landmarks/ga_city_n2.glb';
import lm_ga_city_n3 from 'optional:../../../../assets/world/landmarks/ga_city_n3.glb';
import lm_ga_city_n4 from 'optional:../../../../assets/world/landmarks/ga_city_n4.glb';
import lm_ga_city_n5 from 'optional:../../../../assets/world/landmarks/ga_city_n5.glb';
import lm_ga_city_watch from 'optional:../../../../assets/world/landmarks/ga_city_watch.glb';
import lm_ga_city_e1 from 'optional:../../../../assets/world/landmarks/ga_city_e1.glb';
import lm_ga_city_e2 from 'optional:../../../../assets/world/landmarks/ga_city_e2.glb';
import lm_ga_city_e3 from 'optional:../../../../assets/world/landmarks/ga_city_e3.glb';
import lm_ga_city_glow from 'optional:../../../../assets/world/landmarks/ga_city_glow.glb';
import lm_ga_hut from 'optional:../../../../assets/world/landmarks/ga_hut.glb';
import lm_ga_hut_b from 'optional:../../../../assets/world/landmarks/ga_hut_b.glb';
import lm_ga_hut3 from 'optional:../../../../assets/world/landmarks/ga_hut3.glb';
import lm_ga_hut_w from 'optional:../../../../assets/world/landmarks/ga_hut_w.glb';
import lm_ga_watch from 'optional:../../../../assets/world/landmarks/ga_watch.glb';
import lm_ga_nokama from 'optional:../../../../assets/world/landmarks/ga_nokama.glb';
import lm_ga_wheel from 'optional:../../../../assets/world/landmarks/ga_wheel.glb';
import lm_ga_canoe from 'optional:../../../../assets/world/landmarks/ga_canoe.glb';
import lm_ga_gate from 'optional:../../../../assets/world/landmarks/ga_gate.glb';
import lm_ga_lily from 'optional:../../../../assets/world/landmarks/ga_lily.glb';
import lm_ga_wlily from 'optional:../../../../assets/world/landmarks/ga_wlily.glb';
import lm_ga_wlilyc from 'optional:../../../../assets/world/landmarks/ga_wlilyc.glb';
import lm_ga_stone from 'optional:../../../../assets/world/landmarks/ga_stone.glb';
// Po-Koro, the carvers' city (tools/landmarks/po)
import lm_ko_west_wall from 'optional:../../../../assets/world/landmarks/ko_west_wall.glb';
import lm_ko_east_wall from 'optional:../../../../assets/world/landmarks/ko_east_wall.glb';
import lm_ko_hall from 'optional:../../../../assets/world/landmarks/ko_hall.glb';
import lm_ko_heap_0 from 'optional:../../../../assets/world/landmarks/ko_heap_0.glb';
import lm_ko_heap_1 from 'optional:../../../../assets/world/landmarks/ko_heap_1.glb';
import lm_ko_heap_2 from 'optional:../../../../assets/world/landmarks/ko_heap_2.glb';
import lm_ko_hut_a from 'optional:../../../../assets/world/landmarks/ko_hut_a.glb';
import lm_ko_hut_c from 'optional:../../../../assets/world/landmarks/ko_hut_c.glb';
import lm_ko_hut_d from 'optional:../../../../assets/world/landmarks/ko_hut_d.glb';
import lm_ko_nuju from 'optional:../../../../assets/world/landmarks/ko_nuju.glb';
import lm_ko_gate from 'optional:../../../../assets/world/landmarks/ko_gate.glb';
import lm_ko_low from 'optional:../../../../assets/world/landmarks/ko_low.glb';
import lm_ko_high from 'optional:../../../../assets/world/landmarks/ko_high.glb';
import lm_ko_sanctum from 'optional:../../../../assets/world/landmarks/ko_sanctum.glb';
import lm_ko_glacier_0 from 'optional:../../../../assets/world/landmarks/ko_glacier_0.glb';
import lm_ko_glacier_1 from 'optional:../../../../assets/world/landmarks/ko_glacier_1.glb';
import lm_ko_glacier_2 from 'optional:../../../../assets/world/landmarks/ko_glacier_2.glb';
import lm_ko_glacier_3 from 'optional:../../../../assets/world/landmarks/ko_glacier_3.glb';
import lm_ko_glacier_4 from 'optional:../../../../assets/world/landmarks/ko_glacier_4.glb';
import lm_ko_glacier_5 from 'optional:../../../../assets/world/landmarks/ko_glacier_5.glb';
import lm_ko_glacier_6 from 'optional:../../../../assets/world/landmarks/ko_glacier_6.glb';
import lm_ko_glacier_7 from 'optional:../../../../assets/world/landmarks/ko_glacier_7.glb';
import lm_ko_glacier_8 from 'optional:../../../../assets/world/landmarks/ko_glacier_8.glb';
import lm_ko_glacier_9 from 'optional:../../../../assets/world/landmarks/ko_glacier_9.glb';
import lm_ko_block from 'optional:../../../../assets/world/landmarks/ko_block.glb';
import lm_ko_chasm_0 from 'optional:../../../../assets/world/landmarks/ko_chasm_0.glb';
import lm_ko_chasm_1 from 'optional:../../../../assets/world/landmarks/ko_chasm_1.glb';
import lm_ko_chasm_2 from 'optional:../../../../assets/world/landmarks/ko_chasm_2.glb';
import lm_ko_chasm_3 from 'optional:../../../../assets/world/landmarks/ko_chasm_3.glb';
import lm_ko_tunnel from 'optional:../../../../assets/world/landmarks/ko_tunnel.glb';
import lm_ko_bridge from 'optional:../../../../assets/world/landmarks/ko_bridge.glb';
import lm_ko_thin from 'optional:../../../../assets/world/landmarks/ko_thin.glb';
import lm_ko_niche_door from 'optional:../../../../assets/world/landmarks/ko_niche_door.glb';
import lm_ko_niche_window from 'optional:../../../../assets/world/landmarks/ko_niche_window.glb';
import lm_ko_lamp from 'optional:../../../../assets/world/landmarks/ko_lamp.glb';
import lm_ko_flag from 'optional:../../../../assets/world/landmarks/ko_flag.glb';
import lm_ko_scope from 'optional:../../../../assets/world/landmarks/ko_scope.glb';
import lm_ko_roof_scope from 'optional:../../../../assets/world/landmarks/ko_roof_scope.glb';
import lm_ko_shards from 'optional:../../../../assets/world/landmarks/ko_shards.glb';

const registry = window.__worldData || (window.__worldData = {});
/**
 * The pictures the island is textured with are not here: they are in one of two scripts the game adds next
 * (loader.js): the GPU texture pack (world/matanui-gpu.js, matanuiGpuData.js) where the GPU samples ASTC, the WebP/JPEG
 * originals (world/matanui-tex.js, matanuiTexData.js) everywhere else. A device loads only the one it uses.
 * @returns {{meta:object, files:object, surfacePng:Uint8Array, props:Uint8Array|null,
 *   chart:Uint8Array|null, kits:Object<string, Uint8Array>}} `props`: what stands on the island (props.bin); `chart`:
 *   the map screen's chart (chart.webp); `kits`: the models it is made of, by kit name (a kit not built yet is absent);
 *   `traversal`: each fighter's traversal clips (assets/models/traversal/<id>.glb) by fighter id; `traverse`: the
 *   survey of the island's natural climbs and obstacles (traverse.json); `flora`: the bark sheet's layout, null without the
 *   flora kit; `rock`: the scanned rocks' sheets' layout, null without their kit; `cover`: the ground cover (its kit's bytes,
 *   its listing, the cover masks' bytes), null when a part is missing; `landmarks`: the landmarks' listing and each one's
 *   geometry by id (landmarks.js)
 */
// (async: the kits' and landmarks' models are packed by the build, tools/meshpack.mjs, and the decoder starts first)
registry.matanui = async () => { await meshReady; return {
  meta,
  traverse,
  files: { height: unzlibSync(height), mat: unzlibSync(mat), fluid: unzlibSync(fluid), fluidh: unzlibSync(fluidh), regions: unzlibSync(regions), sky: unrepack(unzlibSync(sky)) },
  surfacePng: surface,
  props: props.length ? props : null,
  currents: currents.length ? unzlibSync(currents) : null,
  chart: chart.length ? chart : null,
  kits: Object.fromEntries(Object.entries({ rocks: kitRocks, cliffs: kitCliffs, flora: kitFlora, scan_rocks: kitScanRocks }).filter(([, bytes]) => bytes.length).map(([name, bytes]) => [name, unpackMesh(unzlibSync(bytes))])),
  flora: kitFlora.length ? { bark: barkCells } : null,
  rock: kitScanRocks.length ? { sheet: rockCells } : null,
  cover: kitCover.length && coverMasks.length && meta.cover ? { kit: unpackMesh(unzlibSync(kitCover)), listing: coverListing, masks: unzlibSync(coverMasks) } : null,
  landmarks: { list: landmarkList, files: Object.fromEntries(Object.entries({ toa_amaja: lm_toa_amaja, toa_bridge: lm_toa_bridge, ta_hut_a: lm_ta_hut_a, ta_hut_c: lm_ta_hut_c, ta_hut_d: lm_ta_hut_d, ta_vakama: lm_ta_vakama, ta_wall: lm_ta_wall, ta_wall_stair: lm_ta_wall_stair, ta_tower: lm_ta_tower, ta_gate: lm_ta_gate, ta_shore: lm_ta_shore, ta_lamp: lm_ta_lamp, ta_brazier: lm_ta_brazier, ta_west: lm_ta_west, ta_east: lm_ta_east, ta_middle: lm_ta_middle, ta_castle: lm_ta_castle, ta_castle_top: lm_ta_castle_top, ta_life_court_e: lm_ta_life_court_e, ta_life_court_w: lm_ta_life_court_w, ta_life_end0_e: lm_ta_life_end0_e, ta_life_end0_w: lm_ta_life_end0_w, ta_life_end1_e: lm_ta_life_end1_e, ta_life_end1_w: lm_ta_life_end1_w, ta_life_end2_e: lm_ta_life_end2_e, ta_life_end2_w: lm_ta_life_end2_w, ta_life_gate_e: lm_ta_life_gate_e, ta_life_gate_w: lm_ta_life_gate_w, ta_life_hall: lm_ta_life_hall, ta_life_keep: lm_ta_life_keep, ta_life_market_en: lm_ta_life_market_en, ta_life_market_es: lm_ta_life_market_es, ta_life_market_wn: lm_ta_life_market_wn, ta_life_market_ws: lm_ta_life_market_ws, ta_life_mid1_e: lm_ta_life_mid1_e, ta_life_mid1_w: lm_ta_life_mid1_w, ta_life_roof_e: lm_ta_life_roof_e, ta_life_roof_w: lm_ta_life_roof_w, ta_life_shrine: lm_ta_life_shrine, ta_life_square: lm_ta_life_square, ta_life_yard_en: lm_ta_life_yard_en, ta_life_yard_es: lm_ta_life_yard_es, ta_life_yard_wn: lm_ta_life_yard_wn, ta_life_yard_ws: lm_ta_life_yard_ws, ta_statue: lm_ta_statue, ta_road: lm_ta_road, ta_guard: lm_ta_guard, ta_bridge: lm_ta_bridge, le_city_plaza: lm_le_city_plaza, le_city_upper: lm_le_city_upper, le_city_low1: lm_le_city_low1, le_city_mid: lm_le_city_mid, le_city_n1: lm_le_city_n1, le_city_n2: lm_le_city_n2, le_city_n3: lm_le_city_n3, le_city_w1: lm_le_city_w1, le_city_w2: lm_le_city_w2, le_city_w3: lm_le_city_w3, le_city_low2: lm_le_city_low2, le_city_low3: lm_le_city_low3, le_city_s1: lm_le_city_s1, le_city_s2: lm_le_city_s2, le_city_s3: lm_le_city_s3, le_city_range: lm_le_city_range, le_city_g1: lm_le_city_g1, le_city_g2: lm_le_city_g2, le_city_g3: lm_le_city_g3, le_city_stair: lm_le_city_stair, le_city_glow: lm_le_city_glow, le_hut: lm_le_hut, le_hut_b: lm_le_hut_b, le_hut3: lm_le_hut3, le_hut_hang: lm_le_hut_hang, le_matau: lm_le_matau, le_lift_cage: lm_le_lift_cage, le_lift_rope: lm_le_lift_rope, le_vines: lm_le_vines, ga_city_square: lm_ga_city_square, ga_city_shore: lm_ga_city_shore, ga_city_field: lm_ga_city_field, ga_city_nokama: lm_ga_city_nokama, ga_city_w1: lm_ga_city_w1, ga_city_w2: lm_ga_city_w2, ga_city_w3: lm_ga_city_w3, ga_city_w4: lm_ga_city_w4, ga_city_w5: lm_ga_city_w5, ga_city_n1: lm_ga_city_n1, ga_city_n2: lm_ga_city_n2, ga_city_n3: lm_ga_city_n3, ga_city_n4: lm_ga_city_n4, ga_city_n5: lm_ga_city_n5, ga_city_watch: lm_ga_city_watch, ga_city_e1: lm_ga_city_e1, ga_city_e2: lm_ga_city_e2, ga_city_e3: lm_ga_city_e3, ga_city_glow: lm_ga_city_glow, ga_hut: lm_ga_hut, ga_hut_b: lm_ga_hut_b, ga_hut3: lm_ga_hut3, ga_hut_w: lm_ga_hut_w, ga_watch: lm_ga_watch, ga_nokama: lm_ga_nokama, ga_wheel: lm_ga_wheel, ga_canoe: lm_ga_canoe, ga_gate: lm_ga_gate, ga_lily: lm_ga_lily, ga_wlily: lm_ga_wlily, ga_wlilyc: lm_ga_wlilyc, ga_stone: lm_ga_stone, po_ground_0: lm_po_ground_0, po_ground_1: lm_po_ground_1, po_ground_2: lm_po_ground_2, po_ground_3: lm_po_ground_3, po_ground_4: lm_po_ground_4, po_ground_5: lm_po_ground_5, po_ground_6: lm_po_ground_6, po_ground_7: lm_po_ground_7, po_ground_8: lm_po_ground_8, po_ground_9: lm_po_ground_9, po_ground_10: lm_po_ground_10, po_ground_11: lm_po_ground_11, po_ground_12: lm_po_ground_12, po_ground_13: lm_po_ground_13, po_ground_14: lm_po_ground_14, po_ground_15: lm_po_ground_15, po_cliffs_0: lm_po_cliffs_0, po_cliffs_1: lm_po_cliffs_1, po_cliffs_2: lm_po_cliffs_2, po_cliffs_3: lm_po_cliffs_3, po_cliffs_4: lm_po_cliffs_4, po_cliffs_5: lm_po_cliffs_5, po_cliffs_6: lm_po_cliffs_6, po_cliffs_7: lm_po_cliffs_7, po_cliffs_8: lm_po_cliffs_8, po_cliffs_9: lm_po_cliffs_9, po_cliffs_10: lm_po_cliffs_10, po_cliffs_11: lm_po_cliffs_11, po_cliffs_12: lm_po_cliffs_12, po_cliffs_13: lm_po_cliffs_13, po_cliffs_14: lm_po_cliffs_14, po_road_0: lm_po_road_0, po_road_1: lm_po_road_1, po_road_2: lm_po_road_2, po_road_3: lm_po_road_3, po_road_4: lm_po_road_4, po_quarry_0: lm_po_quarry_0, po_quarry_1: lm_po_quarry_1, po_quarry_2: lm_po_quarry_2, po_quarry_3: lm_po_quarry_3, po_quarry_4: lm_po_quarry_4, po_quarry_5: lm_po_quarry_5, po_quarry_6: lm_po_quarry_6, po_quarry_7: lm_po_quarry_7, po_gorge_0: lm_po_gorge_0, po_gorge_1: lm_po_gorge_1, po_gorge_2: lm_po_gorge_2, po_gorge_3: lm_po_gorge_3, po_gorge_4: lm_po_gorge_4, po_gorge_5: lm_po_gorge_5, po_gate: lm_po_gate, po_gate_head: lm_po_gate_head, po_hut_one: lm_po_hut_one, po_hut_one2: lm_po_hut_one2, po_hut_pair: lm_po_hut_pair, po_hut_pair2: lm_po_hut_pair2, po_hut_three2: lm_po_hut_three2, po_hut_four: lm_po_hut_four, po_hut_four2: lm_po_hut_four2, po_hut_five: lm_po_hut_five, po_hut_row: lm_po_hut_row, po_hut_row2: lm_po_hut_row2, po_hut_pile: lm_po_hut_pile, po_hut_pile2: lm_po_hut_pile2, po_hut_tall: lm_po_hut_tall, po_hut_low: lm_po_hut_low, po_hut_small: lm_po_hut_small, po_hut_onewa: lm_po_hut_onewa, po_komau: lm_po_komau, po_huki_door: lm_po_huki_door, po_stair_0: lm_po_stair_0, po_stair_1: lm_po_stair_1, po_stair_2: lm_po_stair_2, po_stair_3: lm_po_stair_3, po_stair_4: lm_po_stair_4, po_stair_5: lm_po_stair_5, po_stair_6: lm_po_stair_6, po_field: lm_po_field, po_goal: lm_po_goal, po_hollow: lm_po_hollow, po_mstall_a: lm_po_mstall_a, po_mstall_b: lm_po_mstall_b, po_mstall_c: lm_po_mstall_c, po_mstall_d: lm_po_mstall_d, po_mstall_e: lm_po_mstall_e, po_mstall_f: lm_po_mstall_f, po_mstall_g: lm_po_mstall_g, po_mstall_h: lm_po_mstall_h, po_goods_cloth: lm_po_goods_cloth, po_goods_fruit: lm_po_goods_fruit, po_goods_kohlii: lm_po_goods_kohlii, po_goods_masks: lm_po_goods_masks, po_goods_pots: lm_po_goods_pots, po_goods_rope: lm_po_goods_rope, po_goods_spice: lm_po_goods_spice, po_goods_stones: lm_po_goods_stones, po_goods_tools: lm_po_goods_tools, po_mast2: lm_po_mast2, po_sail_a: lm_po_sail_a, po_sail_b: lm_po_sail_b, po_sail_c: lm_po_sail_c, po_well2: lm_po_well2, po_pen2: lm_po_pen2, po_lamp: lm_po_lamp, po_headblock_a: lm_po_headblock_a, po_headblock_b: lm_po_headblock_b, po_headblock_c: lm_po_headblock_c, po_matanui_big: lm_po_matanui_big, po_matanui_half: lm_po_matanui_half, po_matanui_road_a: lm_po_matanui_road_a, po_matanui_road_b: lm_po_matanui_road_b, po_letter_wall: lm_po_letter_wall, po_word_po: lm_po_word_po, po_road_head_a: lm_po_road_head_a, po_road_head_b: lm_po_road_head_b, po_road_head_c: lm_po_road_head_c, po_rubble_0: lm_po_rubble_0, po_rubble_1: lm_po_rubble_1, po_rubble_2: lm_po_rubble_2, po_toa_akaku: lm_po_toa_akaku, po_toa_hau: lm_po_toa_hau, po_toa_kakama: lm_po_toa_kakama, po_toa_kaukau: lm_po_toa_kaukau, po_toa_miru: lm_po_toa_miru, po_toa_pakari: lm_po_toa_pakari, po_stand: lm_po_stand, po_derrick: lm_po_derrick, po_staging: lm_po_staging, po_tripod: lm_po_tripod, po_sledge: lm_po_sledge, po_ladder: lm_po_ladder, po_barrow: lm_po_barrow, po_tools_yard: lm_po_tools_yard, po_stack_a: lm_po_stack_a, po_stack_b: lm_po_stack_b, po_spoil_0: lm_po_spoil_0, po_spoil_1: lm_po_spoil_1, toa_head: lmToaHead, great_telescope: lmTelescope, kini_temple: lmKiniTemple, naho_falls: lmNahoFalls, onu_mouth_po: lmOnuMouth_po, onu_mouth_ko: lmOnuMouth_ko, onu_mouth_pn: lmOnuMouth_pn, onu_mouth_ta: lmOnuMouth_ta, onu_mouth_le: lmOnuMouth_le, suva_ta: lm_suva_ta, suva_ga: lm_suva_ga, suva_po: lm_suva_po, suva_le: lm_suva_le, suva_ko: lm_suva_ko, ko_west_wall: lm_ko_west_wall, ko_east_wall: lm_ko_east_wall, ko_hall: lm_ko_hall, ko_heap_0: lm_ko_heap_0, ko_heap_1: lm_ko_heap_1, ko_heap_2: lm_ko_heap_2, ko_hut_a: lm_ko_hut_a, ko_hut_c: lm_ko_hut_c, ko_hut_d: lm_ko_hut_d, ko_nuju: lm_ko_nuju, ko_gate: lm_ko_gate, ko_low: lm_ko_low, ko_high: lm_ko_high, ko_sanctum: lm_ko_sanctum, ko_glacier_0: lm_ko_glacier_0, ko_glacier_1: lm_ko_glacier_1, ko_glacier_2: lm_ko_glacier_2, ko_glacier_3: lm_ko_glacier_3, ko_glacier_4: lm_ko_glacier_4, ko_glacier_5: lm_ko_glacier_5, ko_glacier_6: lm_ko_glacier_6, ko_glacier_7: lm_ko_glacier_7, ko_glacier_8: lm_ko_glacier_8, ko_glacier_9: lm_ko_glacier_9, ko_block: lm_ko_block, ko_chasm_0: lm_ko_chasm_0, ko_chasm_1: lm_ko_chasm_1, ko_chasm_2: lm_ko_chasm_2, ko_chasm_3: lm_ko_chasm_3, ko_tunnel: lm_ko_tunnel, ko_bridge: lm_ko_bridge, ko_thin: lm_ko_thin, ko_niche_door: lm_ko_niche_door, ko_niche_window: lm_ko_niche_window, ko_lamp: lm_ko_lamp, ko_flag: lm_ko_flag, ko_scope: lm_ko_scope, ko_roof_scope: lm_ko_roof_scope, ko_shards: lm_ko_shards }).filter(([, bytes]) => bytes.length).map(([id, bytes]) => [id, unpackMesh(unzlibSync(bytes))])) },
  traversal: Object.fromEntries(Object.entries({ toaku: travToaku, tahu: travTahu, dreadnought: travDreadnought }).filter(([, bytes]) => bytes.length).map(([id, bytes]) => [id, unzlibSync(bytes)])),
}; };
