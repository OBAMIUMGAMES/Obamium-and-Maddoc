/**
 * MATA NUI's pictures as they were made (dist/world/matanui-tex.js, built by tools/build-web.mjs): the ground
 * materials' sheet, the foliage and ground-cover atlases, the bark's and the scanned rocks' sheets, WebP and JPEG. The
 * game adds this script only where the GPU cannot sample the compressed pack (src/js/world/gpuTextures.js), and decodes
 * the pictures to RGBA8 (src/js/world/loader.js).
 */
import ground from 'optional:../../../../assets/world/matanui/ground.webp';
import foliage from 'optional:../../../../assets/world/kits/foliage.webp';
import barkC from 'optional:../../../../assets/world/kits/barkdetail-c.jpg';
import barkN from 'optional:../../../../assets/world/kits/barkdetail-n.jpg';
import rockC from 'optional:../../../../assets/world/kits/rockdetail-c.jpg';
import rockN from 'optional:../../../../assets/world/kits/rockdetail-n.jpg';
import cover from 'optional:../../../../assets/world/kits/cover.webp';
// the imported villages' surfaces (tools/villages/textures.mjs): colour and relief layers, stacked top to bottom
import taKoroC from 'optional:../../../../assets/world/villages/ta_koro/colour.webp';
import taKoroN from 'optional:../../../../assets/world/villages/ta_koro/normal.webp';

const registry = window.__worldData || (window.__worldData = {});
const some = (b) => (b.length ? b : null);
/**
 * @returns {{ground:Uint8Array|null, foliage:Uint8Array|null, barkC:Uint8Array|null, barkN:Uint8Array|null,
 *   rockC:Uint8Array|null, rockN:Uint8Array|null, cover:Uint8Array|null, villages:Object<string, {colour:Uint8Array|null,
 *   normal:Uint8Array|null}>}} each picture's bytes, null when not made yet
 */
registry['matanui-tex'] = () => ({ ground: some(ground), foliage: some(foliage), barkC: some(barkC), barkN: some(barkN), rockC: some(rockC), rockN: some(rockN), cover: some(cover),
  villages: { ta_koro: { colour: some(taKoroC), normal: some(taKoroN) } } });
