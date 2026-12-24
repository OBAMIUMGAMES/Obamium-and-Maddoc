/**
 * ONU-KORO AND ITS TUNNELS as one script (dist/world/onu.js, built by tools/build-web.mjs as its own bundle): the
 * underworld's data (tools/onu/city/world_data.py), its geometry (tools/onu/city/world_out.py) and the fighters' traversal clips (the
 * island's, again: the underworld can be entered first, from a journey kept there). Its pictures are in one of two more
 * scripts (onuGpuData.js where the GPU samples ASTC, onuTexData.js elsewhere). The build deflates the .bin files.
 */
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { ready as meshReady, unpackGeo } from './meshpack.js';
import meta from '../../../../assets/world/onu/onu.json';
import height from '../../../../assets/world/onu/height.bin';
import mat from '../../../../assets/world/onu/mat.bin';
import fluid from '../../../../assets/world/onu/fluid.bin';
import fluidh from '../../../../assets/world/onu/fluidh.bin';
import regions from '../../../../assets/world/onu/regions.bin';
import floor from '../../../../assets/world/onu/floor.bin';
import layers from '../../../../assets/world/onu/layers.bin';
import roof from '../../../../assets/world/onu/roof.bin';
import ussal from '../../../../assets/world/onu/ussal.glb';
import geo from '../../../../assets/world/onu/geo.bin';
// the view out of each tunnel's mouth (tools/onu/mouthviews.cjs: the island drawn from outside each surface mouth)
import viewPo from 'optional:../../../../assets/world/onu/views/po.jpg';
import viewTa from 'optional:../../../../assets/world/onu/views/ta.jpg';
import viewLe from 'optional:../../../../assets/world/onu/views/le.jpg';
import viewKo from 'optional:../../../../assets/world/onu/views/ko.jpg';
import viewPn from 'optional:../../../../assets/world/onu/views/papa_nihu.jpg';
import travToaku from 'optional:../../../../assets/models/traversal/toaku.glb';
import travTahu from 'optional:../../../../assets/models/traversal/tahu.glb';
import travDreadnought from 'optional:../../../../assets/models/traversal/dreadnought.glb';

const registry = window.__worldData || (window.__worldData = {});
/**
 * @returns {{meta:object, files:object, traversal:Object<string, Uint8Array>}} `files`: the grids decodeWorld reads and
 *   the underworld's own (floor, layers, roof, geo; `views`: each mouth's view out, JPEG bytes by the island mouth it leads to); `traversal`: each
 *   fighter's traversal clips by fighter id
 */
// (async: the geometry is packed by the build, tools/meshpack.mjs packGeo, and the decoder starts first)
registry.onu = () => meshReady.then(() => ({
  meta,
  files: {
    ussal, height: unzlibSync(height), mat: unzlibSync(mat), fluid: unzlibSync(fluid), fluidh: unzlibSync(fluidh), regions: unzlibSync(regions), floor: unzlibSync(floor), layers: unzlibSync(layers), roof: unzlibSync(roof), geo: unpackGeo(unzlibSync(geo), meta.underground.geo),
    views: Object.fromEntries(Object.entries({ po: viewPo, ta: viewTa, le: viewLe, ko: viewKo, papa_nihu: viewPn }).filter(([, b]) => b.length)) },
  traversal: Object.fromEntries(Object.entries({ toaku: travToaku, tahu: travTahu, dreadnought: travDreadnought }).filter(([, bytes]) => bytes.length).map(([id, bytes]) => [id, unzlibSync(bytes)])),
}));
