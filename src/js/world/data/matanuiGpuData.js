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
// the imported villages' surfaces (tools/villages/textures.mjs): colour and relief layers
import taKoroC from 'optional:../../../../assets/world/matanui/gpu/ta_koro_c.ktx2';
import taKoroN from 'optional:../../../../assets/world/matanui/gpu/ta_koro_n.ktx2';

const registry = window.__worldData || (window.__worldData = {});
/**
 * @returns {{list:object, files:Object<string, Uint8Array>}} the listing (gpu.json) and each texture's KTX 2.0 bytes
 *   by name (one not made yet is absent)
 */
registry['matanui-gpu'] = () => ({
  list,
  files: Object.fromEntries(Object.entries({ ground, foliage, cover, barkC, barkN, rockC, rockN, ta_koro_c: taKoroC, ta_koro_n: taKoroN }).filter(([, b]) => b.length).map(([k, b]) => [k, unzlibSync(b)])),
});
