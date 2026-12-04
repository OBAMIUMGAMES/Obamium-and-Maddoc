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
import height from '../../../../assets/world/matanui/height.bin';
import mat from '../../../../assets/world/matanui/mat.bin';
import fluid from '../../../../assets/world/matanui/fluid.bin';
import fluidh from '../../../../assets/world/matanui/fluidh.bin';
import regions from '../../../../assets/world/matanui/regions.bin';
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
// the fighters' traversal clips (tools/traversal/bake.mjs): played only on the island
import travToaku from 'optional:../../../../assets/models/traversal/toaku.glb';
import travTahu from 'optional:../../../../assets/models/traversal/tahu.glb';
import travDreadnought from 'optional:../../../../assets/models/traversal/dreadnought.glb';

const registry = window.__worldData || (window.__worldData = {});
/**
 * @returns {{meta:object, files:object, surfacePng:Uint8Array, groundSheet:Uint8Array|null, props:Uint8Array|null,
 *   chart:Uint8Array|null, kits:Object<string, Uint8Array>}} `props`: what stands on the island (props.bin); `chart`:
 *   the map screen's chart (chart.webp); `kits`: the models it is made of, by kit name (a kit not built yet is absent);
 *   `traversal`: each fighter's traversal clips (assets/models/traversal/<id>.glb) by fighter id
 */
registry.matanui = () => ({
  meta,
  files: { height: unzlibSync(height), mat: unzlibSync(mat), fluid: unzlibSync(fluid), fluidh: unzlibSync(fluidh), regions: unzlibSync(regions) },
  surfacePng: surface,
  groundSheet: ground.length ? ground : null,
  props: props.length ? props : null,
  chart: chart.length ? chart : null,
  kits: Object.fromEntries(Object.entries({ rocks: kitRocks, ta: kitTa, ko: kitKo, le: kitLe, ga: kitGa, koro_ta: kitKoroTa, koro_ga: kitKoroGa, koro_po: kitKoroPo, koro_ko: kitKoroKo, koro_le: kitKoroLe, kini_nui: kitKiniNui, koro_onu: kitKoroOnu }).filter(([, bytes]) => bytes.length).map(([name, bytes]) => [name, unzlibSync(bytes)])),
  traversal: Object.fromEntries(Object.entries({ toaku: travToaku, tahu: travTahu, dreadnought: travDreadnought }).filter(([, bytes]) => bytes.length).map(([id, bytes]) => [id, unzlibSync(bytes)])),
});
