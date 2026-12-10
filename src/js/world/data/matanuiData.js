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
import ground from 'optional:../../../../assets/world/matanui/ground.webp';
import props from 'optional:../../../../assets/world/matanui/props.bin';
import chart from 'optional:../../../../assets/world/matanui/chart.webp';
import kitRocks from 'optional:../../../../assets/world/kits/rocks.glb';
import kitTa from 'optional:../../../../assets/world/kits/ta.glb';
import kitKo from 'optional:../../../../assets/world/kits/ko.glb';
import kitLe from 'optional:../../../../assets/world/kits/le.glb';
import kitGa from 'optional:../../../../assets/world/kits/ga.glb';
import kitKoroTa from 'optional:../../../../assets/world/kits/koro_ta.glb';
import kitKoroGa from 'optional:../../../../assets/world/kits/koro_ga.glb';
import kitKoroPo from 'optional:../../../../assets/world/kits/koro_po.glb';
import kitKoroKo from 'optional:../../../../assets/world/kits/koro_ko.glb';
import kitKoroLe from 'optional:../../../../assets/world/kits/koro_le.glb';
import kitKiniNui from 'optional:../../../../assets/world/kits/kini_nui.glb';
import kitKoroOnu from 'optional:../../../../assets/world/kits/koro_onu.glb';
// the environment overhaul's flora (tools/envassets/flora_kit.py): its models, the foliage atlas, the bark sheet
import kitFlora from 'optional:../../../../assets/world/kits/flora.glb';
import floraAtlas from 'optional:../../../../assets/world/kits/foliage.webp';
import barkColour from 'optional:../../../../assets/world/kits/barkdetail-c.jpg';
import barkRelief from 'optional:../../../../assets/world/kits/barkdetail-n.jpg';
import barkCells from '../../../../assets/world/kits/barkdetail.json';
// the overhaul's scanned rocks (tools/envassets/scan_rocks.py): cliffs, boulders, shelves, moss rocks, stumps; their sheets
import kitScanRocks from 'optional:../../../../assets/world/kits/scan_rocks.glb';
import rockColour from 'optional:../../../../assets/world/kits/rockdetail-c.jpg';
import rockRelief from 'optional:../../../../assets/world/kits/rockdetail-n.jpg';
import rockCells from '../../../../assets/world/kits/rockdetail.json';
// the geology overhaul's ground cover (tools/envassets/cover_kit.py; tools/matanui/06_scatter.py): the grass cards' and
// ferns' atlas, the ferns' meshes, their listing, and where they grow (the cover masks)
import kitCover from 'optional:../../../../assets/world/kits/cover.glb';
import coverAtlas from 'optional:../../../../assets/world/kits/cover.webp';
import coverListing from '../../../../assets/world/kits/cover.json';
import coverMasks from 'optional:../../../../assets/world/matanui/cover.bin';
// the fighters' traversal clips (tools/traversal/bake.mjs): played only on the island
import travToaku from 'optional:../../../../assets/models/traversal/toaku.glb';
import travTahu from 'optional:../../../../assets/models/traversal/tahu.glb';
import travDreadnought from 'optional:../../../../assets/models/traversal/dreadnought.glb';

const registry = window.__worldData || (window.__worldData = {});
/**
 * @returns {{meta:object, files:object, surfacePng:Uint8Array, groundSheet:Uint8Array|null, props:Uint8Array|null,
 *   chart:Uint8Array|null, kits:Object<string, Uint8Array>}} `props`: what stands on the island (props.bin); `chart`:
 *   the map screen's chart (chart.webp); `kits`: the models it is made of, by kit name (a kit not built yet is absent);
 *   `traversal`: each fighter's traversal clips (assets/models/traversal/<id>.glb) by fighter id; `traverse`: the
 *   survey of the island's natural climbs and obstacles (traverse.json); `flora`: the flora
 *   kit's pictures (the foliage atlas, the bark sheet's colour and relief, its layout), null when one is missing; `rock`: the
 *   scanned rocks' sheets (colour, relief, layout), null when one is missing; `cover`: the ground cover (its kit's bytes,
 *   its atlas, its listing, the cover masks' bytes), null when a part is missing
 */
registry.matanui = () => ({
  meta,
  traverse,
  files: { height: unzlibSync(height), mat: unzlibSync(mat), fluid: unzlibSync(fluid), fluidh: unzlibSync(fluidh), regions: unzlibSync(regions), sky: unzlibSync(sky) },
  surfacePng: surface,
  groundSheet: ground.length ? ground : null,
  props: props.length ? props : null,
  chart: chart.length ? chart : null,
  kits: Object.fromEntries(Object.entries({ rocks: kitRocks, ta: kitTa, ko: kitKo, le: kitLe, ga: kitGa, koro_ta: kitKoroTa, koro_ga: kitKoroGa, koro_po: kitKoroPo, koro_ko: kitKoroKo, koro_le: kitKoroLe, kini_nui: kitKiniNui, koro_onu: kitKoroOnu, flora: kitFlora, scan_rocks: kitScanRocks }).filter(([, bytes]) => bytes.length).map(([name, bytes]) => [name, unzlibSync(bytes)])),
  flora: floraAtlas.length && barkColour.length && barkRelief.length ? { atlas: floraAtlas, barkC: barkColour, barkN: barkRelief, bark: barkCells } : null,
  rock: kitScanRocks.length && rockColour.length && rockRelief.length ? { colour: rockColour, relief: rockRelief, sheet: rockCells } : null,
  cover: kitCover.length && coverAtlas.length && coverMasks.length && meta.cover ? { kit: unzlibSync(kitCover), atlas: coverAtlas, listing: coverListing, masks: unzlibSync(coverMasks) } : null,
  traversal: Object.fromEntries(Object.entries({ toaku: travToaku, tahu: travTahu, dreadnought: travDreadnought }).filter(([, bytes]) => bytes.length).map(([id, bytes]) => [id, unzlibSync(bytes)])),
});
