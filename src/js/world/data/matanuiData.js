/**
 * MATA NUI's data as one script (dist/world/matanui.js, built by tools/build-web.mjs as its own bundle): the
 * game does not carry the island in its main script, it adds this one to the page when the open world is first
 * entered (src/js/world/loader.js). A page opened from file:// - the APK's WebView - cannot fetch its own files,
 * but it can always run another script.
 *
 * The build deflates the .bin files (they are the pipeline's raw output in the repository); here they are
 * inflated again when the game asks for them.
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

const registry = window.__worldData || (window.__worldData = {});
/** @returns {{meta:object, files:object, surfacePng:Uint8Array, groundSheet:Uint8Array|null}} */
registry.matanui = () => ({
  meta,
  files: { height: unzlibSync(height), mat: unzlibSync(mat), fluid: unzlibSync(fluid), fluidh: unzlibSync(fluidh), regions: unzlibSync(regions) },
  surfacePng: surface,
  groundSheet: ground.length ? ground : null,
});
