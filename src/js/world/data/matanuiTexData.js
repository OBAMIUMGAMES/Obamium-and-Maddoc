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
import koroTa from 'optional:../../../../assets/world/kits/koro_ta_tex.webp';
import koroTaList from '../../../../assets/world/kits/koro_ta_tex.json';

const registry = window.__worldData || (window.__worldData = {});
const some = (b) => (b.length ? b : null);
/**
 * @returns {{ground:Uint8Array|null, foliage:Uint8Array|null, barkC:Uint8Array|null, barkN:Uint8Array|null,
 *   rockC:Uint8Array|null, rockN:Uint8Array|null, cover:Uint8Array|null, koroTa:Uint8Array|null, koroTaList:object}} each
 *   picture's bytes, null when not made yet; koroTa: Ta-Koro's materials, a strip its listing (koro_ta_tex.json) names
 */
registry['matanui-tex'] = () => ({ ground: some(ground), foliage: some(foliage), barkC: some(barkC), barkN: some(barkN), rockC: some(rockC), rockN: some(rockN), cover: some(cover), koroTa: some(koroTa), koroTaList });
