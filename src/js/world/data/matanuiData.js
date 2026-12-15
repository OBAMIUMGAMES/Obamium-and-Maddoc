/**
 * MATA NUI's data as one script (dist/world/matanui.js, built by tools/build-web.mjs as its own bundle): the
 * game does not carry the island in its main script, it adds this one to the page when the open world is first
 * entered (src/js/world/loader.js). A page opened from file:// - the APK's WebView - cannot fetch its own files,
 * but it can always run another script.
 *
 * The build deflates the .bin files and the kits (they are the pipeline's raw output in the repository); here
 * they are inflated again when the game asks for them.
 */
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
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
import chart from 'optional:../../../../assets/world/matanui/chart.webp';
import kitRocks from 'optional:../../../../assets/world/kits/rocks.glb';
import kitTa from 'optional:../../../../assets/world/kits/ta.glb';
import kitKo from 'optional:../../../../assets/world/kits/ko.glb';
import kitLe from 'optional:../../../../assets/world/kits/le.glb';
import kitGa from 'optional:../../../../assets/world/kits/ga.glb';
// (koro_ta.glb, the old Ta-Koro's kit, is no longer bundled: the village imported from its own model replaced it,
//  assets/world/villages/ta_koro; tools/villages/README.md. The kit and its tool stay in the repository.)
import kitKoroGa from 'optional:../../../../assets/world/kits/koro_ga.glb';
import kitKoroPo from 'optional:../../../../assets/world/kits/koro_po.glb';
import kitKoroKo from 'optional:../../../../assets/world/kits/koro_ko.glb';
import kitKoroLe from 'optional:../../../../assets/world/kits/koro_le.glb';
import kitKiniNui from 'optional:../../../../assets/world/kits/kini_nui.glb';
import kitKoroOnu from 'optional:../../../../assets/world/kits/koro_onu.glb';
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
// the villages imported from their own models (tools/villages/import.mjs; src/js/world/village.js): each pack's listing,
// its drawn model and its collision (the build deflates the model and the collision); their pictures are in the texture
// scripts
import taKoroMeta from 'optional:../../../../assets/world/villages/ta_koro/village.json';
import taKoroGlb from 'optional:../../../../assets/world/villages/ta_koro/village.glb';
import taKoroCollision from 'optional:../../../../assets/world/villages/ta_koro/collision.bin';
// the fighters' traversal clips (tools/traversal/bake.mjs): played only on the island
import travToaku from 'optional:../../../../assets/models/traversal/toaku.glb';
import travTahu from 'optional:../../../../assets/models/traversal/tahu.glb';
import travDreadnought from 'optional:../../../../assets/models/traversal/dreadnought.glb';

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
 *   its listing, the cover masks' bytes), null when a part is missing
 */
registry.matanui = () => ({
  meta,
  traverse,
  files: { height: unzlibSync(height), mat: unzlibSync(mat), fluid: unzlibSync(fluid), fluidh: unzlibSync(fluidh), regions: unzlibSync(regions), sky: unzlibSync(sky) },
  surfacePng: surface,
  props: props.length ? props : null,
  chart: chart.length ? chart : null,
  kits: Object.fromEntries(Object.entries({ rocks: kitRocks, ta: kitTa, ko: kitKo, le: kitLe, ga: kitGa, koro_ga: kitKoroGa, koro_po: kitKoroPo, koro_ko: kitKoroKo, koro_le: kitKoroLe, kini_nui: kitKiniNui, koro_onu: kitKoroOnu, flora: kitFlora, scan_rocks: kitScanRocks }).filter(([, bytes]) => bytes.length).map(([name, bytes]) => [name, unzlibSync(bytes)])),
  flora: kitFlora.length ? { bark: barkCells } : null,
  rock: kitScanRocks.length ? { sheet: rockCells } : null,
  cover: kitCover.length && coverMasks.length && meta.cover ? { kit: unzlibSync(kitCover), listing: coverListing, masks: unzlibSync(coverMasks) } : null,
  traversal: Object.fromEntries(Object.entries({ toaku: travToaku, tahu: travTahu, dreadnought: travDreadnought }).filter(([, bytes]) => bytes.length).map(([id, bytes]) => [id, unzlibSync(bytes)])),
  villages: Object.fromEntries(Object.entries({ ta_koro: [taKoroMeta, taKoroGlb, taKoroCollision] }).filter(([, [m, g]]) => m.length && g.length)
    .map(([id, [m, g, c]]) => [id, { meta: JSON.parse(new TextDecoder().decode(m)), glb: unzlibSync(g), collision: c.length ? unzlibSync(c) : null }])),
});
