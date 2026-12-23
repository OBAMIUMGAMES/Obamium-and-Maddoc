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
import kitKoroGa from 'optional:../../../../assets/world/kits/koro_ga.glb';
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
import lm_po_carvings from 'optional:../../../../assets/world/landmarks/po_carvings.glb';
// Po-Koro's houses (village_po.py), standing many times
import lm_po_gate from 'optional:../../../../assets/world/landmarks/po_gate.glb';
import lm_po_pebbles from 'optional:../../../../assets/world/landmarks/po_pebbles.glb';
import lm_ta_hut_a from 'optional:../../../../assets/world/landmarks/ta_hut_a.glb';
import lm_ta_hut_c from 'optional:../../../../assets/world/landmarks/ta_hut_c.glb';
import lm_ta_vakama from 'optional:../../../../assets/world/landmarks/ta_vakama.glb';
import lm_ta_wall from 'optional:../../../../assets/world/landmarks/ta_wall.glb';
import lm_ta_wall_stair from 'optional:../../../../assets/world/landmarks/ta_wall_stair.glb';
import lm_ta_tower from 'optional:../../../../assets/world/landmarks/ta_tower.glb';
import lm_ta_gate from 'optional:../../../../assets/world/landmarks/ta_gate.glb';
import lm_ta_bridge from 'optional:../../../../assets/world/landmarks/ta_bridge.glb';
import lm_ta_brazier from 'optional:../../../../assets/world/landmarks/ta_brazier.glb';
import lm_ta_hut_d from 'optional:../../../../assets/world/landmarks/ta_hut_d.glb';
import lm_ta_shore from 'optional:../../../../assets/world/landmarks/ta_shore.glb';
import lm_ta_lamp from 'optional:../../../../assets/world/landmarks/ta_lamp.glb';
import lm_ta_west from 'optional:../../../../assets/world/landmarks/ta_west.glb';
import lm_ta_east from 'optional:../../../../assets/world/landmarks/ta_east.glb';
import lm_ta_middle from 'optional:../../../../assets/world/landmarks/ta_middle.glb';
import lm_ta_castle from 'optional:../../../../assets/world/landmarks/ta_castle.glb';
import lm_ta_castle_top from 'optional:../../../../assets/world/landmarks/ta_castle_top.glb';
// Le-Koro's pieces (tools/landmarks/village_le.py)
import lm_le_deck from 'optional:../../../../assets/world/landmarks/le_deck.glb';
import lm_le_sector from 'optional:../../../../assets/world/landmarks/le_sector.glb';
import lm_le_sector_b from 'optional:../../../../assets/world/landmarks/le_sector_b.glb';
import lm_le_bridge_s from 'optional:../../../../assets/world/landmarks/le_bridge_s.glb';
import lm_le_bridge_l from 'optional:../../../../assets/world/landmarks/le_bridge_l.glb';
import lm_le_stair from 'optional:../../../../assets/world/landmarks/le_stair.glb';
import lm_le_climb from 'optional:../../../../assets/world/landmarks/le_climb.glb';
import lm_le_lift from 'optional:../../../../assets/world/landmarks/le_lift.glb';
import lm_le_gantry from 'optional:../../../../assets/world/landmarks/le_gantry.glb';
import lm_le_hut from 'optional:../../../../assets/world/landmarks/le_hut.glb';
import lm_le_hut3 from 'optional:../../../../assets/world/landmarks/le_hut3.glb';
import lm_le_hut_hang from 'optional:../../../../assets/world/landmarks/le_hut_hang.glb';
import lm_le_matau from 'optional:../../../../assets/world/landmarks/le_matau.glb';
import lm_le_rail from 'optional:../../../../assets/world/landmarks/le_rail.glb';
import lm_le_stair_rail from 'optional:../../../../assets/world/landmarks/le_stair_rail.glb';
import lm_le_lantern from 'optional:../../../../assets/world/landmarks/le_lantern.glb';
import lm_le_drums from 'optional:../../../../assets/world/landmarks/le_drums.glb';
import lm_le_perch from 'optional:../../../../assets/world/landmarks/le_perch.glb';
import lm_le_vines from 'optional:../../../../assets/world/landmarks/le_vines.glb';
import lm_ga_canoe from 'optional:../../../../assets/world/landmarks/ga_canoe.glb';
import lm_ga_gate from 'optional:../../../../assets/world/landmarks/ga_gate.glb';
import lm_ga_hut_a from 'optional:../../../../assets/world/landmarks/ga_hut_a.glb';
import lm_ga_hut_b from 'optional:../../../../assets/world/landmarks/ga_hut_b.glb';
import lm_ga_hut_c from 'optional:../../../../assets/world/landmarks/ga_hut_c.glb';
import lm_ga_lily from 'optional:../../../../assets/world/landmarks/ga_lily.glb';
import lm_ga_nokama from 'optional:../../../../assets/world/landmarks/ga_nokama.glb';
import lm_ga_pad_a from 'optional:../../../../assets/world/landmarks/ga_pad_a.glb';
import lm_ga_pad_b from 'optional:../../../../assets/world/landmarks/ga_pad_b.glb';
import lm_ga_pad_c from 'optional:../../../../assets/world/landmarks/ga_pad_c.glb';
import lm_ga_pad_d from 'optional:../../../../assets/world/landmarks/ga_pad_d.glb';
import lm_ga_posts from 'optional:../../../../assets/world/landmarks/ga_posts.glb';
import lm_ga_walk from 'optional:../../../../assets/world/landmarks/ga_walk.glb';
import lm_ga_wheel from 'optional:../../../../assets/world/landmarks/ga_wheel.glb';
import lm_ga_hut_t from 'optional:../../../../assets/world/landmarks/ga_hut_t.glb';
import lm_ga_stalk from 'optional:../../../../assets/world/landmarks/ga_stalk.glb';
import lm_ga_stone from 'optional:../../../../assets/world/landmarks/ga_stone.glb';
import lm_ga_wlily from 'optional:../../../../assets/world/landmarks/ga_wlily.glb';
import lm_ga_wlilyc from 'optional:../../../../assets/world/landmarks/ga_wlilyc.glb';
// Po-Koro, the carvers' city (po_city.py, po_cliff.py)
import lm_po_banner from 'optional:../../../../assets/world/landmarks/po_banner.glb';
import lm_po_blocks from 'optional:../../../../assets/world/landmarks/po_blocks.glb';
import lm_po_canopy from 'optional:../../../../assets/world/landmarks/po_canopy.glb';
import lm_po_cliff_0 from 'optional:../../../../assets/world/landmarks/po_cliff_0.glb';
import lm_po_cliff_1 from 'optional:../../../../assets/world/landmarks/po_cliff_1.glb';
import lm_po_cliff_2 from 'optional:../../../../assets/world/landmarks/po_cliff_2.glb';
import lm_po_cliff_3 from 'optional:../../../../assets/world/landmarks/po_cliff_3.glb';
import lm_po_cliff_4 from 'optional:../../../../assets/world/landmarks/po_cliff_4.glb';
import lm_po_cliff_5 from 'optional:../../../../assets/world/landmarks/po_cliff_5.glb';
import lm_po_cliff_6 from 'optional:../../../../assets/world/landmarks/po_cliff_6.glb';
import lm_po_cliff_7 from 'optional:../../../../assets/world/landmarks/po_cliff_7.glb';
import lm_po_cliff_8 from 'optional:../../../../assets/world/landmarks/po_cliff_8.glb';
import lm_po_cliff_9 from 'optional:../../../../assets/world/landmarks/po_cliff_9.glb';
import lm_po_crane from 'optional:../../../../assets/world/landmarks/po_crane.glb';
import lm_po_face_huna from 'optional:../../../../assets/world/landmarks/po_face_huna.glb';
import lm_po_face_komau from 'optional:../../../../assets/world/landmarks/po_face_komau.glb';
import lm_po_face_mahiki from 'optional:../../../../assets/world/landmarks/po_face_mahiki.glb';
import lm_po_face_matatu from 'optional:../../../../assets/world/landmarks/po_face_matatu.glb';
import lm_po_face_rau from 'optional:../../../../assets/world/landmarks/po_face_rau.glb';
import lm_po_face_ruru from 'optional:../../../../assets/world/landmarks/po_face_ruru.glb';
import lm_po_goal from 'optional:../../../../assets/world/landmarks/po_goal.glb';
import lm_po_hall from 'optional:../../../../assets/world/landmarks/po_hall.glb';
import lm_po_high from 'optional:../../../../assets/world/landmarks/po_high.glb';
import lm_po_hut_a from 'optional:../../../../assets/world/landmarks/po_hut_a.glb';
import lm_po_hut_b from 'optional:../../../../assets/world/landmarks/po_hut_b.glb';
import lm_po_hut_c from 'optional:../../../../assets/world/landmarks/po_hut_c.glb';
import lm_po_hut_d from 'optional:../../../../assets/world/landmarks/po_hut_d.glb';
import lm_po_jars from 'optional:../../../../assets/world/landmarks/po_jars.glb';
import lm_po_lamp from 'optional:../../../../assets/world/landmarks/po_lamp.glb';
import lm_po_low from 'optional:../../../../assets/world/landmarks/po_low.glb';
import lm_po_mask_akaku from 'optional:../../../../assets/world/landmarks/po_mask_akaku.glb';
import lm_po_mask_hau from 'optional:../../../../assets/world/landmarks/po_mask_hau.glb';
import lm_po_mask_kakama from 'optional:../../../../assets/world/landmarks/po_mask_kakama.glb';
import lm_po_mask_kaukau from 'optional:../../../../assets/world/landmarks/po_mask_kaukau.glb';
import lm_po_mask_miru from 'optional:../../../../assets/world/landmarks/po_mask_miru.glb';
import lm_po_mask_pakari from 'optional:../../../../assets/world/landmarks/po_mask_pakari.glb';
import lm_po_mast from 'optional:../../../../assets/world/landmarks/po_mast.glb';
import lm_po_niche_door from 'optional:../../../../assets/world/landmarks/po_niche_door.glb';
import lm_po_niche_window from 'optional:../../../../assets/world/landmarks/po_niche_window.glb';
import lm_po_onewa from 'optional:../../../../assets/world/landmarks/po_onewa.glb';
import lm_po_pen from 'optional:../../../../assets/world/landmarks/po_pen.glb';
import lm_po_stall_a from 'optional:../../../../assets/world/landmarks/po_stall_a.glb';
import lm_po_stall_b from 'optional:../../../../assets/world/landmarks/po_stall_b.glb';
import lm_po_stall_c from 'optional:../../../../assets/world/landmarks/po_stall_c.glb';
import lm_po_stall_d from 'optional:../../../../assets/world/landmarks/po_stall_d.glb';
import lm_po_well from 'optional:../../../../assets/world/landmarks/po_well.glb';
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
  kits: Object.fromEntries(Object.entries({ rocks: kitRocks, cliffs: kitCliffs, koro_ga: kitKoroGa, flora: kitFlora, scan_rocks: kitScanRocks }).filter(([, bytes]) => bytes.length).map(([name, bytes]) => [name, unpackMesh(unzlibSync(bytes))])),
  flora: kitFlora.length ? { bark: barkCells } : null,
  rock: kitScanRocks.length ? { sheet: rockCells } : null,
  cover: kitCover.length && coverMasks.length && meta.cover ? { kit: unpackMesh(unzlibSync(kitCover)), listing: coverListing, masks: unzlibSync(coverMasks) } : null,
  landmarks: { list: landmarkList, files: Object.fromEntries(Object.entries({ toa_head: lmToaHead, po_banner: lm_po_banner, po_blocks: lm_po_blocks, po_canopy: lm_po_canopy, po_cliff_0: lm_po_cliff_0, po_cliff_1: lm_po_cliff_1, po_cliff_2: lm_po_cliff_2, po_cliff_3: lm_po_cliff_3, po_cliff_4: lm_po_cliff_4, po_cliff_5: lm_po_cliff_5, po_cliff_6: lm_po_cliff_6, po_cliff_7: lm_po_cliff_7, po_cliff_8: lm_po_cliff_8, po_cliff_9: lm_po_cliff_9, po_crane: lm_po_crane, po_face_huna: lm_po_face_huna, po_face_komau: lm_po_face_komau, po_face_mahiki: lm_po_face_mahiki, po_face_matatu: lm_po_face_matatu, po_face_rau: lm_po_face_rau, po_face_ruru: lm_po_face_ruru, po_goal: lm_po_goal, po_hall: lm_po_hall, po_high: lm_po_high, po_hut_a: lm_po_hut_a, po_hut_b: lm_po_hut_b, po_hut_c: lm_po_hut_c, po_hut_d: lm_po_hut_d, po_jars: lm_po_jars, po_lamp: lm_po_lamp, po_low: lm_po_low, po_mask_akaku: lm_po_mask_akaku, po_mask_hau: lm_po_mask_hau, po_mask_kakama: lm_po_mask_kakama, po_mask_kaukau: lm_po_mask_kaukau, po_mask_miru: lm_po_mask_miru, po_mask_pakari: lm_po_mask_pakari, po_mast: lm_po_mast, po_niche_door: lm_po_niche_door, po_niche_window: lm_po_niche_window, po_onewa: lm_po_onewa, po_pen: lm_po_pen, po_stall_a: lm_po_stall_a, po_stall_b: lm_po_stall_b, po_stall_c: lm_po_stall_c, po_stall_d: lm_po_stall_d, po_well: lm_po_well, great_telescope: lmTelescope, kini_temple: lmKiniTemple, naho_falls: lmNahoFalls, onu_mouth_po: lmOnuMouth_po, onu_mouth_ko: lmOnuMouth_ko, onu_mouth_pn: lmOnuMouth_pn, onu_mouth_ta: lmOnuMouth_ta, onu_mouth_le: lmOnuMouth_le, suva_ta: lm_suva_ta, suva_ga: lm_suva_ga, suva_po: lm_suva_po, suva_le: lm_suva_le, suva_ko: lm_suva_ko, po_carvings: lm_po_carvings, po_gate: lm_po_gate, po_pebbles: lm_po_pebbles, ta_hut_a: lm_ta_hut_a, ta_hut_c: lm_ta_hut_c, ta_vakama: lm_ta_vakama, ta_wall: lm_ta_wall, ta_wall_stair: lm_ta_wall_stair, ta_tower: lm_ta_tower, ta_gate: lm_ta_gate, ta_bridge: lm_ta_bridge, ta_hut_d: lm_ta_hut_d, ta_shore: lm_ta_shore, ta_lamp: lm_ta_lamp, ta_west: lm_ta_west, ta_east: lm_ta_east, ta_middle: lm_ta_middle, ta_castle: lm_ta_castle, ta_castle_top: lm_ta_castle_top, ta_brazier: lm_ta_brazier, le_deck: lm_le_deck, le_sector: lm_le_sector, le_sector_b: lm_le_sector_b, le_bridge_s: lm_le_bridge_s, le_bridge_l: lm_le_bridge_l, le_stair: lm_le_stair, le_climb: lm_le_climb, le_lift: lm_le_lift, le_gantry: lm_le_gantry, le_hut: lm_le_hut, le_hut3: lm_le_hut3, le_hut_hang: lm_le_hut_hang, le_matau: lm_le_matau, le_rail: lm_le_rail, le_stair_rail: lm_le_stair_rail, le_lantern: lm_le_lantern, le_drums: lm_le_drums, le_perch: lm_le_perch, le_vines: lm_le_vines, ga_canoe: lm_ga_canoe, ga_gate: lm_ga_gate, ga_hut_a: lm_ga_hut_a, ga_hut_b: lm_ga_hut_b, ga_hut_c: lm_ga_hut_c, ga_lily: lm_ga_lily, ga_nokama: lm_ga_nokama, ga_pad_a: lm_ga_pad_a, ga_pad_b: lm_ga_pad_b, ga_pad_c: lm_ga_pad_c, ga_pad_d: lm_ga_pad_d, ga_posts: lm_ga_posts, ga_walk: lm_ga_walk, ga_wheel: lm_ga_wheel, ga_hut_t: lm_ga_hut_t, ga_stalk: lm_ga_stalk, ga_stone: lm_ga_stone, ga_wlily: lm_ga_wlily, ga_wlilyc: lm_ga_wlilyc, ko_west_wall: lm_ko_west_wall, ko_east_wall: lm_ko_east_wall, ko_hall: lm_ko_hall, ko_heap_0: lm_ko_heap_0, ko_heap_1: lm_ko_heap_1, ko_heap_2: lm_ko_heap_2, ko_hut_a: lm_ko_hut_a, ko_hut_c: lm_ko_hut_c, ko_hut_d: lm_ko_hut_d, ko_nuju: lm_ko_nuju, ko_gate: lm_ko_gate, ko_low: lm_ko_low, ko_high: lm_ko_high, ko_sanctum: lm_ko_sanctum, ko_glacier_0: lm_ko_glacier_0, ko_glacier_1: lm_ko_glacier_1, ko_glacier_2: lm_ko_glacier_2, ko_glacier_3: lm_ko_glacier_3, ko_glacier_4: lm_ko_glacier_4, ko_glacier_5: lm_ko_glacier_5, ko_glacier_6: lm_ko_glacier_6, ko_glacier_7: lm_ko_glacier_7, ko_glacier_8: lm_ko_glacier_8, ko_glacier_9: lm_ko_glacier_9, ko_block: lm_ko_block, ko_chasm_0: lm_ko_chasm_0, ko_chasm_1: lm_ko_chasm_1, ko_chasm_2: lm_ko_chasm_2, ko_chasm_3: lm_ko_chasm_3, ko_tunnel: lm_ko_tunnel, ko_bridge: lm_ko_bridge, ko_thin: lm_ko_thin, ko_niche_door: lm_ko_niche_door, ko_niche_window: lm_ko_niche_window, ko_lamp: lm_ko_lamp, ko_flag: lm_ko_flag, ko_scope: lm_ko_scope, ko_roof_scope: lm_ko_roof_scope, ko_shards: lm_ko_shards }).filter(([, bytes]) => bytes.length).map(([id, bytes]) => [id, unpackMesh(unzlibSync(bytes))])) },
  traversal: Object.fromEntries(Object.entries({ toaku: travToaku, tahu: travTahu, dreadnought: travDreadnought }).filter(([, bytes]) => bytes.length).map(([id, bytes]) => [id, unzlibSync(bytes)])),
}; };
