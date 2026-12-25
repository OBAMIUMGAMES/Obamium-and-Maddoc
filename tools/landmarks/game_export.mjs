#!/usr/bin/env node
/**
 * THE LANDMARKS, FOR THE GAME (production/landmarks/README.md, LM-7): the approved candidates
 * (production/landmarks/candidates/<id>/, made by head_site.py and telescope.py) turned into what the island's data
 * scripts carry:
 *
 *   assets/world/landmarks/<id>.glb     geometry only: one mesh per material and level of detail, named
 *                                       `<material>__lod<k>` (positions, normals, uvs, indices), every node's transform
 *                                       applied. The site's own frame: glTF's (y up; the Blender frame's -y is +z).
 *   assets/world/landmarks/tex/         per material: <m>_c.jpg (colour, its baked occlusion folded in; sRGB) and
 *                                       <m>_n.jpg (tangent-space normal) - the pictures where the GPU has no ASTC
 *   assets/world/landmarks/gpu/         the same as ASTC 8x8 in KTX 2.0 containers, every mip level (gpuTextures.js)
 *   assets/world/landmarks/landmarks.json  where each stands (game x, y, z, yaw), its levels' distances, its
 *                                       materials (texture size, roughness and metalness measured from the ORM map, or
 *                                       a plain colour)
 *
 *     node tools/landmarks/game_export.mjs [--only=<id>[,<id>...]]
 *
 * Needs astcenc (apt-get install astcenc) and sharp. Re-run after a candidate changes; then
 * tools/landmarks/footprints.mjs and the island's pipeline (tools/matanui: 01 .. 03), which fit the island to the landmarks.
 */
import { hoursOf, markHours, doorsOut } from './hours.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir, cpus } from 'node:os';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { mipChain, astcBytes, writeGpuTexture } from '../../src/js/world/gpuTextures.js';

const OUT = 'assets/world/landmarks';
const CAND = 'production/landmarks/candidates';
/**
 * The landmarks. `at`: the game point the site's origin stands on [x, y, z]; `yaw`: its turn about the vertical (the
 * game's x = at.x + bx cos - by sin, z = at.z - bx sin - by cos of the Blender frame's bx, by: three's rotation.y);
 * `files`: each level's GLBs, {k} the level; `size`: the texture size per material (the rest at their own size);
 * `lod`: m from which the second and the third level are drawn; `shadow`: the level that throws the sun's shadow.
 * `copies`: no `at` - it stands wherever the island's structures put a piece `lm/<id>` (landmarks.js).
 */
const MOUTH_ROCK = {
  po: [{ m: 'cave_gate', b: [0, 0], y: 0, s: 1 }, { m: 'wall_tall', b: [-15, 2.6], s: 1, turn: -0.74 }, { m: 'wall_a', b: [-24.5, 12.2], s: 1.2, turn: -0.8 }, { m: 'end_left', b: [-33, 20], s: 1, turn: -0.9 },
    { m: 'wall_steps', b: [17, -4.6], s: 0.8, turn: 0.04 }, { m: 'end_right', b: [27.5, -5], s: 0.8, turn: -0.06 }],
  ko: [{ m: 'cave_gate', b: [0, 0], y: 0, s: 0.92 }],                    // (nothing beside it: on this slope a wing stood half buried, cut off from the rest)
  pn: [{ m: 'cave_gate', b: [0, 0], y: 0, s: 0.98 }, { m: 'end_left', b: [-13.5, -5.0], s: 0.8, turn: 0.22 }, { m: 'end_right', b: [13.5, -5.5], s: 0.92, turn: -0.2 }],
  ta: [{ m: 'cave_gate', b: [0, 0], y: 0, s: 1 }, { m: 'end_left', b: [-14, -5.5], s: 0.9, turn: 0.2 }, { m: 'end_right', b: [14, -5], s: 1, turn: -0.2 }],
  le: [{ m: 'cave_mouth', b: [0, 0], y: 0, s: 1 }, { m: 'end_left', b: [-13.5, -5.5], s: 0.75, turn: 0.25 }, { m: 'end_right', b: [13, -5.0], s: 0.85, turn: -0.22 }, { m: 'talus', b: [8.5, 4.2], s: 0.7, turn: -0.4 }],
};
const KO = JSON.parse(readFileSync(new URL('../matanui/data/ko_koro_plan.json', import.meta.url), 'utf8'));   // (Ko-Koro's levels and stairs)
const KO_STAIRS = KO.stairs.map((v) => ({ foot: v.foot, d: v.d, w: v.w, run: v.run, plane: [v.z0, v.z1] }));
// Po-Koro's plan (tools/landmarks/po/outline.py), the fields its ground and rock are cut into (po/game.py), its materials: `tri` pictures laid over the
// world from three sides, `tri` metres wide, their relief `bump` times theirs; `far`: seen from afar at a larger scale too; `over`: the picture that
// shows through where the tone's fourth number says; `fades`: it says how far the skin is there at all
const PO = JSON.parse(readFileSync(new URL('../matanui/data/po_koro_plan.json', import.meta.url), 'utf8'));
const PO_CUT = existsSync(new URL('../../production/landmarks/candidates/po_fields.json', import.meta.url)) ? JSON.parse(readFileSync(new URL('../../production/landmarks/candidates/po_fields.json', import.meta.url), 'utf8')) : {};
// (`seam`: m between the lines its fields are cut along, game.py SPLIT: landmarksData.joinSeams)
const PO_SEAM = { ground: 62, cliffs: 62, quarry: 70, gorge: 62, road: 66 };
const PO_FIELDS = (name, k) => (PO_CUT[name] || []).map((p) => [p, { ...k, seam: PO_SEAM[name] }]);
const PO_WAY = [{ x: [92, 128], y: [-2.1, 2.1], floor: [0.05, 0.05], head: 6.5 }];
// (`tint`: the approved page's tones, under the island's bluer light)
const PO_WARM = [1.1, 0.96, 0.84], PO_DUNE = [1.0, 0.86, 0.62];      // (the sand: as the desert's that it lies in)
// (the carved stones' own: cracked, chipped rock, tinted the slabs' sand: stone_rough.py --tile; the owner: "they also look too smooth")
const PO_FACE = [1.50, 1.02, 0.52];
const PO_STONE = {
  po_dome: { of: 'po_dome', tri: 4, bump: 1, tint: [1.12, 0.97, 1.0] }, po_rock: { of: 'po_rock', tri: 13, bump: 1.1, far: true }, po_shard: { of: 'po_rock', tri: 6, bump: 1 },
  po_slab: { of: 'po_slab', tri: 4, bump: 0.9, tint: PO_WARM }, po_head: { of: 'po_face', tri: 5, bump: 1.2, tint: PO_FACE }, po_block: { of: 'po_block', tri: 4, bump: 0.9, tint: PO_WARM },
  po_cut: { of: 'po_cut', tri: 8, bump: 0.9, tint: [0.9, 0.74, 0.56] }, po_sand: { of: 'po_sand', tri: 5, bump: 0.5, tint: PO_DUNE },
  po_ground: { of: 'po_sand', over: 'po_gravel', tri: 5, bump: 0.5, tint: PO_DUNE }, po_edge: { of: 'po_sand', over: 'po_gravel', tri: 5, bump: 0.5, tint: PO_DUNE, fades: true },
  po_wood: 'po_wood', po_rope: 'po_rope', po_weave: 'po_weave',
};
// The Toa head's terrace and its bridge (amaja.py): one cracked stone, the circle's sand, its pale stones and its black ones
const AMAJA = {
  amaja_pave: { of: 'po_face', tri: 3.4, bump: 1.1, tint: [0.60, 0.565, 0.47], moss: [0.15, 0.27, 0.05], damp: true }, amaja_sand: { of: 'po_sand', tri: 3, bump: 0.5, tint: [0.85, 1.03, 2.0] },
  amaja_white: { of: 'po_slab', tri: 2, bump: 0.5, tint: [1.0, 1.42, 2.8] }, amaja_black: { of: 'po_face', tri: 1.7, bump: 1.3, tint: [0.085, 0.085, 0.10] },
};
const LE_DECKS = Object.keys(JSON.parse(readFileSync(new URL('../matanui/data/le_koro_plan.json', import.meta.url), 'utf8')).decks);
// (what stands about in Ta-Koro, a quarter a piece: ta/ta_game.py)
const TA_LIFE = JSON.parse(readFileSync(new URL('../matanui/data/ta_koro_things.json', import.meta.url), 'utf8')).pieces.filter((p) => p.startsWith('ta_life_')).map((p) => p.slice(3));
const GA_PADS = Object.keys(JSON.parse(readFileSync(new URL('../matanui/data/ga_koro_plan.json', import.meta.url), 'utf8')).pads);
export const LANDMARKS = [
  {
    id: 'toa_head', name: 'STONE TOA HEAD', dir: 'stone_head', files: ['toa_head_LOD{k}.glb', 'toa_head_rock_LOD{k}.glb'],
    // the terrace's floor at y 69.9: the viaduct's deck (7.5 m under it, y 62.4) runs seven arches over the widened river
    // to Kini-Nui's forecourt (its far end at z 394.1): the one bridge - the pipeline no longer lays the kit's own
    // (tools/matanui/09_structures.py kini_nui, layout.SITES 'bridge')
    at: [-325.6, 69.9, 530.5], yaw: Math.PI,
    // the crag it is carved in and the rock under its terrace: the cliff kit's (kit_rock.py), in the green cliffs' ground;
    // head_site.py's own (`outcrop`) stays out
    size: { toa_head: 2048 }, ground: { head_rock: 'jungle_floor' },
    // (the terrace, its stairs and the bridge: amaja.py's two pieces below, in one stone)
    drop: ['outcrop', 'terrace', 'viaduct'],
    // its stone roughened: planes, cracks and chips over the bake (stone_rough.py)
    pictures: { toa_head: 'toa_head_rough' },
    lod: [160, 460], shadow: 2,
  },
  {
    // the terrace: its paving of uneven slabs, its stairs and walls, and the Amaja Circle: sand, the Great Spirit facing the Makuta (amaja.py)
    id: 'toa_amaja', name: 'STONE TOA HEAD', dir: 'toa_amaja', files: ['toa_amaja_LOD{k}.glb'], at: [-325.6, 69.9, 530.5], yaw: Math.PI, size: {}, shared: AMAJA,
    // one floor to walk on, whatever the joints between the slabs (their tops 0.13 over the bed)
    clear: [{ x: [-17, 17], y: [-39, 0], plane: [0.13, 0.13], tol: 0.15 }, { x: [-12, 12], y: [-44, -38], plane: [-7.37, -7.37], tol: 0.15 }],
    lod: [70, 230], shadow: 1,
  },
  {
    id: 'toa_bridge', name: 'STONE TOA HEAD', dir: 'toa_amaja', files: ['toa_bridge_LOD{k}.glb'], at: [-325.6, 69.9, 440.5], yaw: Math.PI, size: {}, shared: AMAJA,
    clear: [{ x: [-5.1, 5.1], y: [-46.4, 47], plane: [-7.37, -7.37], tol: 0.15 }],
    lod: [70, 230], shadow: 1,
  },
  {
    id: 'great_telescope', name: 'GREAT TELESCOPE', dir: 'great_telescope', files: ['telescope_site_LOD{k}.glb', 'great_telescope_LOD{k}.glb', 'telescope_panels_LOD{k}.glb'],
    // the crater's floor at y 20 on the sea stack. The whole formation stands across the shore, out to sea (the
    // owner: the arch perpendicular to the shoreline, the telescope at its seaward end): the site's +x (stack end) is
    // the shore's outward normal (0.918, -0.395), fitted to the Ta-Wahi beach's waterline over z -175..-55 (shore
    // x = 0.431 z + 995.7); the waterline crosses the site at bx -86, the coast's escarpment at about -97, so the
    // stair's foot (-92) is on the beach. The site is mirrored (telescope.py): the stair is on the south face (by > 0),
    // which walkers coming up the beach from the south meet, and turn right, seaward, up it
    at: [1046.0, 20, -100.6], yaw: 0.406337,
    size: { telescope_base: 1024, telescope_arm: 1024, telescope_panels: 1024 },
    drop: ['red_stud'],                                      // (the drawings carry their own: telescope_panels.py)
    // the headland, the arch and the stack: the cliff kit's basalt (kit_rock.py), painted as Ta-Wahi's other cliffs; the
    // crater's sand the beach's
    ground: { env_rock: 'ash', env_sand: 'sand_beach' },
    lod: [140, 420], shadow: 2,
    // the cliff stair, its foot at (-92, -19.4) and its head at (-42, 0) (telescope.py STAIR_*, mirrored: by +7.9):
    // headroom over it, under the rock that hangs over its inner side (landmarksData.clearClip), and its ground a
    // ramp (rampWay)
    clear: [{ x: [-92.5, -41.0], y: [5.6, 10.2], floor: [-19.4, -0.4], head: 4.4, ramp: 1.6 },
      // the way over the arch: one level floor, whatever the joints between its hexagons (the owner: "flat to walk on")
      { x: [-47.0, -11.4], y: [-3.0, 3.0], plane: [-1.5, -1.5], tol: 0.35 }],
  },
  {
    id: 'kini_temple', name: 'KINI-NUI', dir: 'kini_temple', files: ['kini_temple_LOD{k}.glb'],
    // the great temple (kini_temple.py): its front stair's foot on the forecourt at y 62.3, toward +z (yaw pi): the
    // stone head's viaduct arrives at the paved apron's end (z 394.1, deck y 62.4); the four towers share one texture
    at: [-325.6, 62.3, 364.9], yaw: Math.PI,
    size: { kini_temple: 2048, kini_shrine: 1024, kini_tower: 1024, kini_metal: 512 },
    lod: [160, 460], shadow: 2,
    // the Suva's two podium flights (kini_temple.py FL_*: x 1.55..4.15, 9 risers of 0.25 m, 0.45 m apart, from the
    // court's 6.0 at their foot, y 8.856, to the landing's 8.25 at y 5.256): their ground the plane through the
    // treads' middles (landmarksData.planeWay, feet within half a riser of every tread), so a wide body's ring never
    // reads two risers as a wall; no headroom clip
    clear: [{ x: [1.6, 4.1], y: [5.256, 8.856], plane: [8.125, 6.125], along: 'y' }, { x: [-4.1, -1.6], y: [5.256, 8.856], plane: [8.125, 6.125], along: 'y' }],
  },
  {
    id: 'naho_falls', name: 'NAHO FALLS', dir: 'naho_falls', files: ['naho_falls_LOD{k}.glb'],
    // the Hura-Mafa pouring out of a giant Kaukau carved in the cliff over Naho Bay (naho_falls.py; MNOG 2001): the
    // mask's front toward the bay (-z, yaw pi), its heights absolute (the site's frame on y 0); the mask and the cliff
    // one sandstone, the water from its triangle a `_fall` sheet (no ground), the hollow behind it a `_void`
    at: [296.0, 0.0, -566.0], yaw: Math.PI,
    // the mask itself the carved stones' cracked rock (stone_rough.py --tile), in the cliff's grey, moss where it faces up; its corners'
    // occlusion and worn edges (the ground shader's marks) as tones
    size: {}, ground: { naho_falls_rock: 'grass_ground' }, shared: { naho_falls_mask: { of: 'po_face', tri: 17, bump: 1.2, tint: [1.14, 1.10, 0.78], moss: [0.24, 0.46, 0.05] } }, marks: ['naho_falls_mask'],
    cave: { part: 'naho_falls_rock', half: 17, top: 40, z: [-62, -12], dark: 0.3, run: 9 },
    lod: [200, 600], shadow: 2,
  },
  // the Onu-Koro tunnels' five surface mouths (onu_mouths.py; design/mata-nui/ONU_KORO_UNDERWORLD.md, "The surface
  // mouths"): each its threshold's middle at `at`, the bore toward -y into its hill, its front turned (yaw) out of the
  // hill (to face game (dx, dz): yaw = atan2(-dx, -dz)). Headroom over the bore's floor (clear), so the walker steps in
  // onto the sill and the doorway takes him down (config.js matanui.onuMouths) before the tunnel's dark
  ...[
    // Po-Wahi: the canyon floor's east-facing cliff north of the old porch (y 4.1), out to the east
    ['po', 'PO-WAHI TUNNEL', [-467.5, 4.1, -905.0], -Math.PI / 2, 3.8, 4.8],
    // Ko-Wahi: the icy mountainside west of the Ko-Koro road, out downhill to the west
    ['ko', 'KO-WAHI TUNNEL', [-752.0, 65.3, -490.0], 1.661, 3.4, 4.3],
    // Papa Nihu: the Onu-Wahi sea cliff over the cove, out to the sea (south)
    ['pn', 'PAPA NIHU TUNNEL', [-799.0, 12.1, -990.0], 0.05, 3.8, 4.6],
    // Ta-Wahi: low on Mangai's southern flank, out down the slope to the south (its first place, a ravine nearer the
    // crater, was buried when the volcano was given its ridges: 0.48.0)
    ['ta', 'TA-WAHI TUNNEL', [120.0, 142.0, 700.0], -2.99, 3.8, 4.8],
    // Le-Wahi: a mossy outcrop on the level jungle floor west of Le-Koro, out toward the village (NE), deep in the
    // undergrowth (06_scatter.py, the mouth's thicket)
    ['le', 'LE-WAHI TUNNEL', [-652.0, 4.1, 750.0], -2.154, 4.4, 5.2],
  ].map(([m, name, at, yaw, bw, bh]) => ({
    id: `onu_mouth_${m}`, name, dir: `onu_mouth_${m}`, files: [`onu_mouth_${m}_LOD{k}.glb`],
    at, yaw, size: { [`${m}_stone`]: 1024 }, lod: [110, 330], shadow: 2,
    // the rock it opens in: the cliff kit's (tools/cliffs/cliff_kit.py), stood by the island's pipeline (01b_cliffs.py) and
    // painted by the ground's own shader. Each piece `b` [across, out of the door] m from the threshold, `turn`ed; one
    // with `y` stands that high over the sill, the others on their ground
    rock: MOUTH_ROCK[m],
    clear: [{ x: [-bw / 2 + 0.15, bw / 2 - 0.15], y: [-9.0, 1.4], floor: [0.02, 0.02], head: bh - 0.25 }],
  })),
  // the village Suvas (suva.py, from the owner's shrine, masks and Matoran alphabet; design/mata-nui/
  // MATA_NUI_EXTERNAL_ASSETS.md TA-01, GA-03, PO-04, KO-04, LE-02): each in its village's middle, the place kept for it,
  // the Toa head's chin (the shrine's front, -y) turned toward Kini-Nui, the Toa's great temple at the island's heart
  ...[
    ['ta', 'TA-SUVA', [850.81, 18.05, 106.13]],       // (on the shrine terrace, over the great stair: ta_koro_plan.json `suva`)
    ['ga', 'GA-SUVA', [473.6, 0.6, -669.0]],           // (on the great pad's heart: its deck at 0.6)
    ['po', 'PO-SUVA', PO.suva.at, PO.suva.yaw],         // (its foot's middle in the hollow of the plaza, looking at the gate: po_koro_plan.json)
    ['le', 'LE-SUVA', [-213.1, 28.69, 1041.9]],          // (on the plaza's deck)
    ['ko', 'KO-SUVA', [-845.6, 139.57, -8.0], 0.1865],  // (its foot's middle on the plaza's ice, looking at the gate: ko_koro_plan.json `suva`)
  ].map(([v, name, at, yaw]) => ({
    id: `suva_${v}`, name, dir: `suva_${v}`, files: [`suva_${v}_LOD{k}.glb`],
    at, yaw: yaw ?? Math.atan2(-(-325.6 - at[0]), -(364.9 - at[2])),
    size: { [`suva_${v}_stone`]: 1024, [`suva_${v}_masks`]: 512, [`suva_${v}_gold`]: 1024 }, lod: [60, 200], shadow: 2,
    keepClear: 4.5,   // (on the village's own anchor: fast travel arrives in front of it, not on it: main.js landmarkPlace)
  })),
  // Po-Koro, the carvers' city, and its quarry (tools/landmarks/po/; laid out by data/po_koro_plan.json; 09_structures.py po_koro): carved of
  // one honey sandstone, no block of it laid. Its stone, sand and rock are painted from three sides by the way a face looks, over the
  // whole town as one (`tri`: metres a picture covers; landmarks.js triMaterial): no seam from a house to the ledge it grows out of. What
  // is wood, rope or cloth is laid along its own length. The ground is one skin: sand, and the streets' gravel where it shows through.
  ...[
    ...PO_FIELDS('ground', { lod: [55, 190], shadow: -1 }), ...PO_FIELDS('cliffs', { lod: [90, 330], far: 6000 }), ...PO_FIELDS('road', { lod: [45, 150], far: 700, shadow: -1 }),
    ...PO_FIELDS('quarry', { name: 'PO-WAHI QUARRY', lod: [90, 330], far: 6000 }), ...PO_FIELDS('gorge', { name: 'PO-WAHI QUARRY', lod: [90, 330], far: 6000 }),
    // the one way in: two leaning spires, a boulder wedged between, a Matoran head whose mouth is the gate
    ['gate', { lod: [110, 380], far: 6000, clear: PO_WAY }], ['gate_head', { lod: [90, 320], far: 3000, clear: PO_WAY }],
    ...['one', 'one2', 'pair', 'pair2', 'three2', 'four', 'four2', 'five', 'row', 'row2', 'pile', 'pile2', 'tall', 'low', 'small'].map((k) => [`hut_${k}`, { lod: [45, 170], far: 2400 }]),
    ['hut_onewa', { name: 'TURAGA ONEWA\'S HOUSE', lod: [55, 200], far: 2400 }], ['komau', { name: 'TURAGA ONEWA\'S HOUSE', lod: [30, 90], far: 500, mound: false }], ['huki_door', { lod: [25, 80], far: 300, mound: false }],
    ...PO.stairs.map((v) => [v.piece, { lod: [50, 180], far: 1200, clear: [{ x: [-v.w / 2, v.w / 2], y: [0, v.run], along: 'y', plane: [0, v.z1 - v.z0] }] }]),
    ['field', { lod: [60, 200], far: 1200 }], ['goal', { lod: [40, 130], far: 900 }], ['hollow', { lod: [50, 170], far: 700 }],
    ...[...'abcdefgh'].map((k) => [`mstall_${k}`, { name: 'PO-KORO MARKET', lod: [22, 75], far: 700, shadow: 1 }]),
    ...['cloth', 'fruit', 'kohlii', 'masks', 'pots', 'rope', 'spice', 'stones', 'tools'].map((k) => [`goods_${k}`, { name: 'PO-KORO MARKET', lod: [18, 55], far: 320, shadow: 2 }]),
    ['mast2', { lod: [30, 100], far: 900 }], ...['a', 'b', 'c'].map((k) => [`sail_${k}`, { name: 'PO-KORO MARKET', lod: [40, 130], far: 900, mound: false }]),
    ['well2', { lod: [25, 80], far: 500 }], ['pen2', { lod: [25, 80], far: 500 }], ['lamp', { lod: [30, 100], far: 420 }],
    ...['headblock_a', 'headblock_b', 'headblock_c', 'matanui_big', 'matanui_half'].map((k) => [k, { name: 'CARVERS\' YARD', lod: [25, 85], far: 600 }]),
    ['matanui_road_a', { lod: [40, 130], far: 900 }], ['matanui_road_b', { lod: [40, 130], far: 900 }], ['letter_wall', { lod: [40, 130], far: 700 }], ['word_po', { lod: [40, 130], far: 900, mound: false }],
    ...['a', 'b', 'c'].map((k) => [`road_head_${k}`, { lod: [55, 200], far: 2600 }]), ...[0, 1, 2].map((k) => [`rubble_${k}`, { lod: [35, 120], far: 700 }]),
    ...['akaku', 'hau', 'kakama', 'kaukau', 'miru', 'pakari'].map((k) => [`toa_${k}`, { name: 'PO-WAHI QUARRY', lod: [55, 200], far: 2600, mound: false }]), ['stand', { name: 'PO-WAHI QUARRY', lod: [55, 200], far: 2600 }],
    ...['derrick', 'staging'].map((k) => [k, { name: 'PO-WAHI QUARRY', lod: [35, 120], far: 900 }]),
    ...['tripod', 'sledge', 'ladder', 'barrow', 'tools_yard', 'stack_a', 'stack_b', 'spoil_0', 'spoil_1'].map((k) => [k, { name: 'PO-WAHI QUARRY', lod: [25, 85], far: 600 }]),
  ].map(([p, k]) => ({ id: `po_${p}`, name: 'PO-KORO', dir: `po_${p}`, files: [`po_${p}_LOD{k}.glb`], copies: true, size: {}, shared: PO_STONE, lod: [100, 330], far: 4000, shadow: 1, ...k })),
  // Ta-Koro, the black city (ta_city.py; laid out by data/ta_koro_plan.json; 09_structures.py ta_koro). Every piece is built of
  // the same masonry (`shared`). Its flights are the planes they climb; its passages, arcades and hall keep the ground under
  // their roofs (what is walked on over them are the site's decks). `far`: a piece keeps its own distances.
  ...[
    ['hut_a', { lod: [60, 190], far: 1900 }], ['hut_c', { lod: [60, 190], far: 1900 }], ['hut_d', { lod: [70, 210], far: 1900 }],
    ['vakama', { name: 'TURAGA VAKAMA\'S HOUSE', lod: [80, 240], far: 2400 }],
    ['wall', {}], ['wall_stair', { clear: [{ x: [-6.8, 4.7], y: [1.95, 5.05], plane: [0.0, 8.0] }] }],
    ['tower', { lod: [100, 330] }],
    ['gate', { lod: [130, 420], clear: [{ x: [-5.6, 5.6], y: [-8.4, -5.1], floor: [0.05, 0.05], head: 3.6 }, { x: [-3.95, 3.95], y: [-5.6, 4.4], floor: [0.05, 0.05], head: 6.4 }] }],
    ['shore', { lod: [130, 420], clear: [{ x: [-3.95, 3.95], y: [-3.4, 3.4], floor: [0.06, 0.06], head: 6.1 }] }],
    ['lamp', { lod: [35, 110], far: 420 }], ['brazier', { lod: [35, 110], far: 420 }],
    ['west', { lod: [110, 380], clear: [{ x: [-72, -66], y: [-23.32, -18.04], along: 'y', plane: [0, 4] }, { x: [-61, -55], y: [10.45, 15.73], along: 'y', plane: [4, 8] }] }],
    ['east', { lod: [110, 380], clear: [{ x: [66, 72], y: [-22.32, -17.04], along: 'y', plane: [0, 4] }, { x: [55, 61], y: [10.79, 16.07], along: 'y', plane: [4, 8] }] }],
    ['middle', { lod: [110, 380], clear: [
      { x: [8.75, 25.6], y: [-7.75, -2.06], floor: [0.05, 0.05], head: 2.68 }, { x: [-25.6, -8.75], y: [-7.75, -2.06], floor: [0.05, 0.05], head: 2.68 },
      { x: [-8, 8], y: [-7.28, -2.0], along: 'y', plane: [0, 4] }, { x: [-16.5, -9.5], y: [16.72, 22.0], along: 'y', plane: [4, 8] }, { x: [9.5, 16.5], y: [16.72, 22.0], along: 'y', plane: [4, 8] }] }],
    ['castle', { lod: [130, 420], clear: [
      { x: [-3.05, 3.05], y: [44.9, 48.6], floor: [14, 14], head: 3.3 }, { x: [-9.55, 9.55], y: [48.55, 60.15], floor: [14, 14], head: 7.32 },
      { x: [-7, 7], y: [33.64, 42.0], along: 'y', plane: [8, 14] },
      { x: [-31.3, -27.5], y: [48.0, 59.8], along: 'y', plane: [14, 23] }, { x: [27.5, 31.3], y: [48.0, 59.8], along: 'y', plane: [14, 23] }] }],
    // (its ground lies in castle's hall and over it: the storeys' floors are the site's decks where the hall runs under them)
    ['castle_top', { lod: [130, 420], clear: [{ x: [-18.7, -15.3], y: [49.4, 59.6], along: 'y', plane: [23, 31] }, { x: [-9.6, 9.6], y: [45.0, 60.2], floor: [14, 14], head: 0.1 }] }],
  ].map(([p, k]) => ({
    id: `ta_${p}`, name: 'TA-KORO', dir: `ta_${p}`, files: [`ta_${p}_LOD{k}.glb`], copies: true, size: {},
    shared: { ta_brick: 'ta_brick', ta_slab: 'ta_slab', ta_pave: 'ta_pave', ta_path: 'ta_path' }, lod: [100, 330], far: 4000, shadow: 1, ...k,
  })),
  // what stands about in it, for its trades and its Guard (tools/landmarks/ta/): a quarter of the city a piece, and its floors and solids the
  // site's own (09_structures.py); the way in, one level floor from the shore's gate to the Square; Toa Tahu; the Guard's house on the wall
  ...[...TA_LIFE.map((p) => [p, { lod: [14, 60], shadow: 2, far: p.endsWith('keep') ? 900 : 420 }]), ['statue', { name: 'TOA TAHU', lod: [18, 75], shadow: 1, far: 1200 }],
    ['road', { lod: [40, 140], shadow: -1, far: 1200 }], ['guard', { lod: [60, 200], shadow: 1, far: 1900 }],
  ].map(([p, k]) => ({
    id: `ta_${p}`, name: 'TA-KORO', dir: `ta_${p}`, files: [`ta_${p}_LOD{k}.glb`], copies: true, size: {}, mound: false,
    shared: { ta_brick: 'ta_brick', ta_slab: 'ta_slab', ta_pave: 'ta_pave', po_wood: 'po_wood', po_rope: 'po_rope', po_weave: 'po_weave' },
    stuff: { ta_glow: { factor: [1, 0.4, 0.07], roughness: 0.85, metalness: 0 }, ta_metal: { roughness: 0.5, metalness: 0.2 }, ta_gold: { roughness: 0.38, metalness: 0.8 } }, ...k,
  })),
  // the bridge: what is seen and walked on is the cliff kit's basalt (cliff_kit.py `span`, 01b_cliffs.py `lake`); this is what
  // stands inside it, half a metre under its way, for where the kit's pieces are no longer drawn: one light level
  {
    id: 'ta_bridge', name: 'TA-KORO BRIDGE', dir: 'ta_bridge', files: ['ta_bridge_LOD2.glb'],
    copies: true, size: { ta_bridge_rock: 256 }, lod: [180, 520], shadow: 2, light: 2.2,
  },
  // Ko-Koro, the village under the ice (ko_city.py, ko_ice.py; laid out by data/ko_koro_plan.json; 09_structures.py ko_koro). Carved
  // of snow and ice, nothing laid in courses. The glaciers lean out over the streets: each brings the shape a body stands against
  // (its material `ko_solid`). What hangs over a way (the wedged block, the two bridges) is no ground: the bridges' ways are decks.
  ...[
    ['hut_a', { lod: [45, 150], far: 1900 }], ['hut_c', { lod: [45, 150], far: 1900 }], ['hut_d', { lod: [45, 160], far: 1900 }],
    ['nuju', { name: 'TURAGA NUJU\'S HOUSE', lod: [55, 200], far: 2400 }],
    ['west_wall', { lod: [60, 260] }], ['east_wall', { lod: [60, 260] }],
    ['gate', { lod: [90, 320], clear: [{ x: [4.5, 11.5], y: [-52.2, -40.1], floor: [0.07, 0.07], head: 5.6 }] }],
    // (the stairs' grounds as the planes they climb: in the paving too, whose paths begin at their heads)
    ['low', { lod: [130, 420], clear: KO_STAIRS }],
    ['high', { lod: [130, 420], clear: KO_STAIRS }],
    // (the hall under the Sanctum's roof is a piece of its own, near only from its door: ko_city.py `hall`)
    ['sanctum', { name: 'THE SANCTUM', lod: [70, 280], clear: [{ x: [70.6, 75.7], y: [15.6, 20.4], floor: [KO.Z[3] + 0.09, KO.Z[3] + 0.09], head: 5.8 }, { x: [75.4, 95.2], y: [8.6, 27.4], floor: [KO.Z[3] + 0.09, KO.Z[3] + 0.09], head: 5 }] }],
    ['hall', { name: 'THE SANCTUM', lod: [10, 60], far: 200, shadow: 3 }],
    ...Array.from({ length: 10 }, (_, i) => [`glacier_${i}`, { lod: [70, 420], far: 6000, shadow: 0, open: true }]),
    ['block', { lod: [110, 480], far: 6000, mound: false, shadow: 0, open: true }],
    ...Array.from({ length: 4 }, (_, i) => [`chasm_${i}`, { lod: [60, 400], far: 2600, shadow: 0 }]),
    ['tunnel', { lod: [60, 280], far: 1600 }],
    ['bridge', { lod: [60, 330], far: 2600, mound: false }], ['thin', { lod: [60, 240], far: 1600, mound: false }],
    ['niche_door', { lod: [45, 140], far: 900 }], ['niche_window', { lod: [45, 140], far: 900, mound: false }],
    ['lamp', { lod: [35, 110], far: 420 }], ['flag', { lod: [40, 130], far: 600, mound: false }],
    ['scope', { lod: [50, 150], far: 700 }], ['roof_scope', { lod: [50, 160], far: 1200 }], ['shards', { lod: [45, 140], far: 700 }],
    ...[0, 1, 2].map((i) => [`heap_${i}`, { lod: [30, 90], far: 260, shadow: 2 }]),
  ].map(([p, k]) => ({
    id: `ko_${p}`, name: 'KO-KORO', dir: `ko_${p}`, files: [`ko_${p}_LOD{k}.glb`], copies: true, size: {},
    shared: { ko_carved: 'ko_carved', ko_ice: 'ko_ice', ko_snow: 'ko_snow', ko_path: 'ko_path', ko_floor: 'ko_floor', ko_mask: 'ko_snow', ko_wood: 'ko_bark', ko_stone: 'ta_slab' }, lod: [100, 330], far: 4000, shadow: 1, ...k,
  })),
  // Le-Koro (tools/landmarks/le/; 09_structures.py le_koro puts every piece `lm/le_<piece>`): the treetop village's platforms, each with its timber,
  // rails, bridges and what stands on it (`city_<deck>`, all with the plaza's middle for their origin), the stair with the climb to it, every lamp's
  // light, the houses, the lift. No mound: what is walked on up there is the site's own decks, which a body can pass under.
  ...LE_DECKS.map((p) => [`city_${p}`, { lod: [14, 70], shadow: 1 }]).concat([
    ['city_stair', { lod: [16, 70], shadow: 1 }], ['city_glow', { lod: [40, 160], shadow: -1 }],
    ['hut', { lod: [18, 75], shadow: 1 }], ['hut_b', { lod: [18, 75], shadow: 1 }], ['hut3', { lod: [18, 75], shadow: 1 }], ['hut_hang', { lod: [18, 75], shadow: 1 }], ['matau', { lod: [20, 85], shadow: 1 }],
    ['lift_cage', { lod: [30, 110], shadow: -1, moves: 'cage' }], ['lift_rope', { lod: [30, 110], shadow: -1, moves: 'liftrope' }],
  ]).map(([p, k]) => ({
    id: `le_${p}`, name: p === 'matau' ? 'TURAGA MATAU\'S HOUSE' : 'LE-KORO', dir: `le_${p}`, files: [`le_${p}_LOD{k}.glb`], copies: true, size: {}, shared: { le_trim: 'le_trim' }, far: 5000, mound: false, ...k,
  })),
  // (the vines over the Le-Wahi tunnel's mouth: village_le.py's)
  { id: 'le_vines', name: 'LE-KORO', dir: 'le_vines', files: ['le_vines_LOD{k}.glb'], copies: true, size: {}, lod: [30, 90], far: 150, shadow: -1, mound: false },
  // Ga-Koro (tools/landmarks/ga/; 09_structures.py ga_koro puts every piece `lm/ga_<piece>`): the lily pads, each with its stalk, the ways that
  // start on it and what stands on it (`city_<pad>`, all with the square's middle for their origin), every lamp's light, the houses. No mound: the
  // pads are walked on as the site's decks.
  ...GA_PADS.map((p) => [`city_${p}`, { lod: [14, 75], shadow: 1 }]).concat([
    ['city_glow', { lod: [40, 160], shadow: -1 }], ['hut', { lod: [18, 75], shadow: 1 }], ['hut_b', { lod: [18, 75], shadow: 1 }], ['hut3', { lod: [18, 75], shadow: 1 }], ['hut_w', { lod: [18, 75], shadow: 1 }],
    ['watch', { lod: [18, 80], shadow: 1 }], ['nokama', { lod: [20, 85], shadow: 1 }],
    // (ga_boats.py's: the water wheel, the canoes)
    ['wheel', { lod: [30, 95], far: 260, shadow: 1 }], ['canoe', { lod: [20, 70], far: 200, shadow: 1 }],
  ]).map(([p, k]) => ({
    id: `ga_${p}`, name: p === 'nokama' ? 'TURAGA NOKAMA\'S HOUSE' : p === 'watch' ? 'GA-KORO TELESCOPE' : 'GA-KORO', dir: `ga_${p}`, files: [`ga_${p}_LOD{k}.glb`], copies: true, size: {}, shared: { ga_trim: 'ga_trim', ga_leaf: 'ga_leaf' }, far: 5000, mound: false, ...k,
  })),
  // the sea-stone gate on the beach (ga_gate.py), its stone Po-Koro's own slab
  { id: 'ga_gate', name: 'GA-KORO', dir: 'ga_gate', files: ['ga_gate_LOD{k}.glb'], copies: true, size: {}, shared: { ga_trim: 'ga_trim', po_slab: PO_STONE.po_slab }, lod: [28, 110], far: 5000, shadow: 1, mound: false },
  // (village_ga.py's: the giant lilies and the floating ones, the stones)
  ...[['lily', [60, 180], 420], ['wlily', [18, 50], 160], ['wlilyc', [30, 90], 260], ['stone', [20, 60], 160]].map(([p, lod, far]) => ({
    id: `ga_${p}`, name: 'GA-KORO', dir: `ga_${p}`, files: [`ga_${p}_LOD{k}.glb`],
    copies: true, size: {}, lod, far, shadow: p.startsWith('wlily') ? -1 : 2, mound: false, ...(p.startsWith('wlily') ? { afloat: true } : {}),   // (the lilies ride the swell)
  })),
];
const AO = 0.85;              // how much of the baked occlusion is folded into the colour
const QUALITY = 'medium';     // astcenc's search effort

// ------------------------------------------------------------------------------------------------ GLB in
const COMP = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** A GLB's JSON and binary chunk. */
function readGlb(path) {
  const b = readFileSync(path);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path}: not a GLB`);
  const jl = b.readUInt32LE(12);
  const doc = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const bin = b.subarray(20 + jl + 8, 20 + jl + 8 + b.readUInt32LE(20 + jl));
  return { doc, bin };
}
/** An accessor's numbers (tightly packed or strided), copied out. */
function accessor({ doc, bin }, i) {
  const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], T = COMP[a.componentType], w = WIDTH[a.type];
  const stride = v.byteStride || w * T.BYTES_PER_ELEMENT, base = (v.byteOffset || 0) + (a.byteOffset || 0);
  const out = new T(a.count * w);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const get = { 5121: (o) => dv.getUint8(o), 5123: (o) => dv.getUint16(o, true), 5125: (o) => dv.getUint32(o, true), 5126: (o) => dv.getFloat32(o, true) }[a.componentType];
  for (let k = 0; k < a.count; k++) for (let c = 0; c < w; c++) out[k * w + c] = get(base + k * stride + c * T.BYTES_PER_ELEMENT);
  return out;
}
/** A node's local matrix (column-major 4x4). */
function localMatrix(n) {
  if (n.matrix) return n.matrix.slice();
  const [tx, ty, tz] = n.translation || [0, 0, 0], [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
/**
 * Every primitive of a GLB with its node's world transform applied, by material name: {position, normal, uv, index}[]
 * (uv null where it has none), and the materials' definitions with their images' bytes.
 */
export function primitives(path) {
  const g = readGlb(path), { doc } = g, out = [];
  const walk = (ni, parent) => {
    const n = doc.nodes[ni], m = mul(parent, localMatrix(n));
    if (n.mesh !== undefined) {
      for (const p of doc.meshes[n.mesh].primitives) {
        const P = accessor(g, p.attributes.POSITION), N = accessor(g, p.attributes.NORMAL);
        const U = p.attributes.TEXCOORD_0 !== undefined ? accessor(g, p.attributes.TEXCOORD_0) : null;
        const C = p.attributes.COLOR_0 !== undefined ? accessor(g, p.attributes.COLOR_0) : null;   // (a part painted by the ground's shader: its corners' occlusion, edge, turf)
        const I = p.indices !== undefined ? accessor(g, p.indices) : Uint32Array.from({ length: P.length / 3 }, (_, i) => i);
        const pos = new Float32Array(P.length), nor = new Float32Array(N.length);
        for (let i = 0; i < P.length; i += 3) {
          const x = P[i], y = P[i + 1], z = P[i + 2];
          pos[i] = m[0] * x + m[4] * y + m[8] * z + m[12]; pos[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; pos[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
          const a = N[i], b = N[i + 1], c = N[i + 2];      // (rigid transforms only: no inverse transpose needed)
          let nx = m[0] * a + m[4] * b + m[8] * c, ny = m[1] * a + m[5] * b + m[9] * c, nz = m[2] * a + m[6] * b + m[10] * c;
          const l = Math.hypot(nx, ny, nz) || 1; nor[i] = nx / l; nor[i + 1] = ny / l; nor[i + 2] = nz / l;
        }
        const mat = doc.materials[p.material], idx = Uint32Array.from(I);
        // Triangles whose normals point against their winding light from the inside (dark facets in the game; Cycles
        // hides them by flipping back-facing normals). Reported, not repaired: which of the two is wrong is not known
        // here. Re-exporting the LODs from the saved .blend (lmreexport.py) has cleared every case seen so far.
        let flipped = 0;
        for (let t = 0; t < idx.length; t += 3) {
          const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
          const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
          const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
          const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
          const s = fx * (nor[a] + nor[b] + nor[c]) + fy * (nor[a + 1] + nor[b + 1] + nor[c + 1]) + fz * (nor[a + 2] + nor[b + 2] + nor[c + 2]);
          if (s < 0) flipped++;
        }
        if (flipped > idx.length / 3 * 0.01) console.warn(`  WARNING ${mat.name}: ${flipped}/${idx.length / 3} triangles have normals against their winding`);
        const k8 = C instanceof Uint16Array ? 1 / 257 : C instanceof Float32Array ? 255 : 1, w = C ? C.length / (P.length / 3) : 0;
        const color = C ? Uint8Array.from({ length: (P.length / 3) * 4 }, (_, i) => (i % 4 === 3 && !/^(po_(ground|edge)|amaja_pave)$/.test(mat.name) ? 255 : Math.round(C[Math.floor(i / 4) * w + (i % 4)] * k8))) : null;
        out.push({ material: mat.name, position: pos, normal: nor, uv: U, color, index: idx });
      }
    }
    for (const c of n.children || []) walk(c, m);
  };
  const ident = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const ni of doc.scenes[doc.scene || 0].nodes) walk(ni, ident);
  const images = (doc.images || []).map((im) => {
    const v = doc.bufferViews[im.bufferView];
    return g.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  });
  const tex = (t) => (t ? images[doc.textures[t.index].source] : null);
  const materials = Object.fromEntries(doc.materials.map((m) => {
    const pbr = m.pbrMetallicRoughness || {};
    return [m.name, { colour: tex(pbr.baseColorTexture), orm: tex(pbr.metallicRoughnessTexture), normal: tex(m.normalTexture), ao: tex(m.occlusionTexture),
      factor: pbr.baseColorFactor || [1, 1, 1, 1], roughness: pbr.roughnessFactor ?? 1, metalness: pbr.metallicFactor ?? 1 }];
  }));
  return { parts: out, materials };
}
/** Parts of one material joined into one. */
function join_(parts) {
  const nv = parts.reduce((s, p) => s + p.position.length / 3, 0), ni = parts.reduce((s, p) => s + p.index.length, 0);
  const position = new Float32Array(nv * 3), normal = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), index = new Uint32Array(ni);
  const color = parts.every((p) => p.color) ? new Uint8Array(nv * 4) : null;
  let v = 0, i = 0;
  for (const p of parts) {
    position.set(p.position, v * 3); normal.set(p.normal, v * 3);
    if (p.uv) uv.set(p.uv, v * 2);
    if (color) color.set(p.color, v * 4);
    for (let k = 0; k < p.index.length; k++) index[i + k] = p.index[k] + v;
    v += p.position.length / 3; i += p.index.length;
  }
  return { position, normal, uv, color, index, hasUv: parts.every((p) => p.uv) };
}

// ------------------------------------------------------------------------------------------------ GLB out
/** A geometry-only GLB: one node per entry {name, material, position, normal, uv|null, index}. */
/** Numbers rounded to 1/`q`: digits no one sees, that only cost package size (the same number twice packs as one). */
const rounded = (a, q) => Float32Array.from(a, (v) => Math.round(v * q) / q + 0);
/** 1/2048 m (half a millimetre), 1/512 of a unit normal (an eighth of a degree), 1/4096 of a picture (a quarter of a texel at 1024). */
export const PLACES = { position: 2048, normal: 512, uv: 4096 };
export function writeGlb(entries) {
  entries = entries.map((e) => ({ ...e, position: rounded(e.position, PLACES.position), normal: rounded(e.normal, PLACES.normal), uv: e.uv ? rounded(e.uv, PLACES.uv) : null }));
  const chunks = [], views = [], accessors = [];
  let off = 0;
  const add = (arr, target) => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (bytes.byteLength % 4)) % 4;
    views.push({ buffer: 0, byteOffset: off, byteLength: bytes.byteLength, ...(target ? { target } : {}) });
    chunks.push(bytes, new Uint8Array(pad));
    off += bytes.byteLength + pad;
    return views.length - 1;
  };
  const materials = [...new Set(entries.map((e) => e.material))];
  const meshes = [], nodes = [];
  for (const e of entries) {
    const n = e.position.length / 3;
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < e.position.length; i += 3) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], e.position[i + c]); hi[c] = Math.max(hi[c], e.position[i + c]); }
    const attributes = {};
    accessors.push({ bufferView: add(e.position, 34962), componentType: 5126, count: n, type: 'VEC3', min: lo, max: hi }); attributes.POSITION = accessors.length - 1;
    accessors.push({ bufferView: add(e.normal, 34962), componentType: 5126, count: n, type: 'VEC3' }); attributes.NORMAL = accessors.length - 1;
    if (e.uv) { accessors.push({ bufferView: add(e.uv, 34962), componentType: 5126, count: n, type: 'VEC2' }); attributes.TEXCOORD_0 = accessors.length - 1; }
    if (e.color) { accessors.push({ bufferView: add(e.color, 34962), componentType: 5121, normalized: true, count: n, type: 'VEC4' }); attributes.COLOR_0 = accessors.length - 1; }
    const idx = n < 65536 ? Uint16Array.from(e.index) : e.index;
    accessors.push({ bufferView: add(idx, 34963), componentType: n < 65536 ? 5123 : 5125, count: idx.length, type: 'SCALAR' });
    meshes.push({ name: e.name, primitives: [{ attributes, indices: accessors.length - 1, material: materials.indexOf(e.material) }] });
    nodes.push({ name: e.name, mesh: meshes.length - 1 });
  }
  const doc = { asset: { version: '2.0', generator: 'tools/landmarks/game_export.mjs' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes,
    materials: materials.map((name) => ({ name })), accessors, bufferViews: views, buffers: [{ byteLength: off }] };
  let json = Buffer.from(JSON.stringify(doc), 'utf8');
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)));
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  jh.writeUInt32LE(json.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, jh, json, bh, bin]);
}

// ------------------------------------------------------------------------------------------------ textures
const TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; TO_LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const toSrgb8 = (v) => Math.max(0, Math.min(255, Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255)));

async function rgba(bytes, size) {
  const { data, info } = await sharp(bytes).resize(size, size, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { px: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), w: info.width, h: info.height };
}
/** The full mip chain, RGBA8, each level the box mean of the one above (colour in linear light when `srgb`). */
function levels(px, w, h, srgb) {
  const chain = mipChain(w, h), out = [px];
  let f = Float32Array.from(px, (v, i) => (srgb && (i & 3) !== 3 ? TO_LIN[v] : v / 255));
  for (let l = 1; l < chain.length; l++) {
    const [pw, ph] = chain[l - 1], [nw, nh] = chain[l], g = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) for (let c = 0; c < 4; c++) {
      let s = 0, n = 0;
      for (const yy of ph > 1 ? [2 * y, 2 * y + 1] : [0]) for (const xx of pw > 1 ? [2 * x, 2 * x + 1] : [0]) { s += f[(yy * pw + xx) * 4 + c]; n++; }
      g[(y * nw + x) * 4 + c] = s / n;
    }
    f = g;
    out.push(Uint8Array.from(f, (v, i) => (srgb && (i & 3) !== 3 ? toSrgb8(v) : Math.max(0, Math.min(255, Math.round(v * 255))))));
  }
  return out;
}
let tmp = null, seq = 0;
async function astc(px, w, h, srgb) {
  const png = join(tmp, `${seq}.png`), out = join(tmp, `${seq++}.astc`);
  await sharp(Buffer.from(px.buffer, px.byteOffset, px.byteLength), { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 0 }).toFile(png);
  execFileSync('astcenc', [srgb ? '-cs' : '-cl', png, out, '8x8', `-${QUALITY}`, '-silent', '-j', String(Math.max(1, cpus().length - 1))], { stdio: ['ignore', 'ignore', 'inherit'] });
  const f = readFileSync(out);
  unlinkSync(png); unlinkSync(out);
  const blocks = new Uint8Array(f.subarray(16));
  if (blocks.byteLength !== astcBytes(w, h, 8, 8)) throw new Error(`astcenc: ${blocks.byteLength} bytes for ${w} x ${h}`);
  return blocks;
}
async function gpuFile(px, w, h, srgb) {
  const lv = levels(px, w, h, srgb), chain = mipChain(w, h), blocks = [];
  for (let l = 0; l < lv.length; l++) blocks.push(await astc(lv[l], chain[l][0], chain[l][1], srgb));
  return { bytes: writeGpuTexture(blocks, { width: w, height: h, block: [8, 8], srgb }), gpu: blocks.reduce((s, b) => s + b.byteLength, 0) };
}

/** One material's pictures: colour with occlusion folded in, and the normal map; roughness and metalness
 * measured over the texels the bake filled (the atlas's empty ground is black: counted, it made a sparse atlas shine). */
async function material(id, name, m, size, aoFold = AO, grade = null) {
  const side = size || (await sharp(m.colour).metadata()).width;
  const c = await rgba(m.colour, side), orm = m.orm ? await rgba(m.orm, side) : null, nm = await rgba(m.normal, side);
  const ao = m.ao && m.ao !== m.orm ? await rgba(m.ao, side) : orm;
  let rough = 0, metal = 0, filled = 0, roughAll = 0, metalAll = 0;
  for (let i = 0; i < c.px.length; i += 4) {
    const occ = ao ? 1 - aoFold * (1 - ao.px[i] / 255) : 1;
    for (let k = 0; k < 3; k++) c.px[i + k] = toSrgb8(Math.min(1, TO_LIN[c.px[i + k]] * occ * (grade ? grade[k] : 1)));
    c.px[i + 3] = 255;
    if (orm) {
      roughAll += orm.px[i + 1]; metalAll += orm.px[i + 2];
      if (orm.px[i + 1] > 40) { rough += orm.px[i + 1]; metal += orm.px[i + 2]; filled++; }   // (over the JPEG's smear round a chart)
    }
  }
  if (!filled) { rough = roughAll; metal = metalAll; }                   // (a mirror all over: nothing to leave out)
  const n = filled || c.px.length / 4;
  const file = (k) => `${id}_${name}_${k}`;
  mkdirSync(`${OUT}/tex`, { recursive: true }); mkdirSync(`${OUT}/gpu`, { recursive: true });
  await sharp(Buffer.from(c.px.buffer), { raw: { width: side, height: side, channels: 4 } }).removeAlpha().jpeg({ quality: 88, mozjpeg: true }).toFile(`${OUT}/tex/${file('c')}.jpg`);
  await sharp(Buffer.from(nm.px.buffer), { raw: { width: side, height: side, channels: 4 } }).removeAlpha().jpeg({ quality: 92, mozjpeg: true }).toFile(`${OUT}/tex/${file('n')}.jpg`);
  const gc = await gpuFile(c.px, side, side, true), gn = await gpuFile(nm.px, side, side, false);
  writeFileSync(`${OUT}/gpu/${file('c')}.ktx2`, gc.bytes);
  writeFileSync(`${OUT}/gpu/${file('n')}.ktx2`, gn.bytes);
  return { colour: file('c'), normal: file('n'), size: side, roughness: orm ? +(m.roughness * rough / n / 255).toFixed(3) : m.roughness,
    metalness: orm ? +(m.metalness * metal / n / 255).toFixed(3) : m.metalness, gpuBytes: gc.gpu + gn.gpu };
}

// Pictures that repeat (their texture coordinates run on past 1) and are shared by many pieces: Ta-Koro's masonry, a tile 4 m
// across (ta_masonry.py). The pieces' vertex colours carry what a baked picture would: their occlusion and each stone's tone,
// stored over TONES so that a stone may be lighter than the picture.
// `LIT`: how much lighter the game shows Ta-Koro's stone than its pictures: read by eye in the game's own evening light, so that a
// black wall still shows its courses.
// Ko-Koro's ice and snow (ko_masonry.py) are painted as light as they are seen.
const TONES = 2.4;
const MASONRY = {
  ta: { dir: 'production/landmarks/candidates/ta_masonry', lit: 3.0 },
  ko: { dir: 'production/landmarks/candidates/ko_masonry', lit: 1.0 },
  po: { dir: 'production/landmarks/candidates/po_masonry', lit: 1.0 },
  le: { dir: 'production/landmarks/candidates/le_masonry', lit: 1.0 },
  ga: { dir: 'production/landmarks/candidates/ga_masonry', lit: 1.0 },
};
const sharedDone = new Map();
/** Where a piece's fires burn (written beside it by ta_city.py): src/js/world/fires.js draws them. */
function firesOf(L) {
  const f = `production/landmarks/candidates/${L.dir}/fires.json`;
  const q = L.dir && existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : [];
  return q.length ? q : null;
}
async function sharedMaterial(key) {
  if (typeof key === 'object') {
    const { of, over, ...how } = key;
    return { ...await sharedMaterial(of), ...how, ...(over ? { over: (await sharedMaterial(over)).shared } : {}) };
  }
  if (!sharedDone.has(key)) {
    const { dir, lit } = MASONRY[key.split('_')[0]];
    const f = (k, e) => readFileSync(`${dir}/${key}_${k}.${e}`);
    const m = await material('mason', key, { colour: f('basecolor', 'jpg'), normal: f('normal', 'png'), orm: existsSync(`${dir}/${key}_orm.png`) ? f('orm', 'png') : null, ao: null, factor: [1, 1, 1], roughness: existsSync(`${dir}/${key}_orm.png`) ? 1 : 0.88, metalness: existsSync(`${dir}/${key}_orm.png`) ? 1 : 0 }, 1024);
    sharedDone.set(key, { ...m, shared: `mason_${key}`, tones: +(TONES * lit).toFixed(3) });
  }
  return { ...sharedDone.get(key) };
}

/** Inside a part's cave the light goes out with the way from its mouths (the corners' occlusion scaled): the upright
 *  faces of the roof's steps stood lit as the cliff outside. `c`: { half, top, z: [mouth, mouth], dark, run } m. */
function caveShade(j, c) {
  for (let i = 0, v = 0; i < j.position.length; i += 3, v += 4) {
    const [x, y, z] = [j.position[i], j.position[i + 1], j.position[i + 2]];
    if (Math.abs(x) > c.half || y > c.top) continue;
    const t = Math.min(1, Math.max(0, Math.min(z - c.z[0], c.z[1] - z) / c.run));
    j.color[v] = Math.round(Math.min(j.color[v], 200) * (1 - (1 - c.dark) * t));
  }
}

// ------------------------------------------------------------------------------------------------ main
async function main() {
  try { execFileSync('astcenc', ['-version'], { stdio: 'ignore' }); } catch (e) { throw new Error('astcenc is not installed (apt-get install astcenc)'); }
  const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
  mkdirSync(OUT, { recursive: true });
  tmp = mkdtempSync(join(tmpdir(), 'lmexport-'));
  const listPath = `${OUT}/landmarks.json`;
  const old = existsSync(listPath) ? JSON.parse(readFileSync(listPath, 'utf8')) : { landmarks: [] };
  const list = { note: 'made by tools/landmarks/game_export.mjs: do not edit; run it again when a candidate changes', landmarks: [] };
  for (const L of LANDMARKS) {
    if (only && !only.split(',').includes(L.id)) { const o = old.landmarks.find((x) => x.id === L.id); if (o) { const { placed, ...kept } = o; list.landmarks.push(kept); } continue; }
    const entries = [], mats = {}, tris = [];
    for (let k = 0; k < 3; k++) {
      const byMat = new Map();
      for (const f of L.files) {
        const { parts, materials } = primitives(join(CAND, L.dir, f.replace('{k}', k)));
        for (const p of parts) { if (L.drop?.includes(p.material)) continue; if (!byMat.has(p.material)) byMat.set(p.material, []); byMat.get(p.material).push(p); }
        for (const [name, m] of Object.entries(materials)) if (!mats[name] && !L.drop?.includes(name)) mats[name] = m;
      }
      for (const [name, parts] of byMat) {
        const j = join_(parts);
        // (`marks`: a part whose corners say occlusion, edge, turf, now painted from three sides: said as tones)
        if (L.marks?.includes(name) && j.color) for (let i = 0; i < j.color.length; i += 4) { const v = Math.round(255 / TONES * (0.22 + 0.78 * (j.color[i] / 255) ** 1.6) * (0.75 + 0.5 * j.color[i + 1] / 255)); j.color[i] = j.color[i + 1] = j.color[i + 2] = v; j.color[i + 3] = 255; }
        if (L.cave?.part === name && j.color) caveShade(j, L.cave);
        entries.push({ name: `${name}__lod${k}`, material: name, position: j.position, normal: j.normal, uv: j.hasUv ? j.uv : null, color: (L.ground && L.ground[name]) || L.shared ? j.color : null, index: j.index });
      }
      const level = entries.filter((e) => e.name.endsWith(`__lod${k}`)), dark = doorsOut(L.id, level);
      if (dark) { entries.push({ ...dark, name: `${dark.material}__lod${k}` }); if (!mats[dark.material]) mats[dark.material] = { factor: [0.012, 0.01, 0.01], roughness: 1, metalness: 0 }; }
      const cut = markHours(L.id, entries.filter((e) => e.name.endsWith(`__lod${k}`)), TONES);   // (its doors and windows: dark by day, lit at night)
      if (cut) console.log(`  ${L.id} level ${k}: ${cut} doors and windows keep the hours`);
      tris.push(entries.filter((e) => e.name.endsWith(`__lod${k}`) && !/_solid$/.test(e.material)).reduce((s, e) => s + e.index.length / 3, 0));   // (`_solid`: what a body stands against, never drawn: landmarksData.js)
    }
    writeFileSync(`${OUT}/${L.id}.glb`, writeGlb(entries));
    const materials = {};
    let gpuBytes = 0;
    for (const [name, m] of Object.entries(mats)) {
      if (/_solid$/.test(name)) continue;
      if (L.ground && L.ground[name]) {
        materials[name] = { ground: L.ground[name] };               // (painted by the island's ground shader: landmarks.js)
      } else if (L.shared && L.shared[name]) {
        materials[name] = await sharedMaterial(L.shared[name]);     // (one picture that repeats, many pieces': SHARED)
      } else if (m.colour && m.normal) {
        if (L.pictures?.[name]) { m.colour = join(CAND, L.dir, `${L.pictures[name]}_c.jpg`); m.normal = join(CAND, L.dir, `${L.pictures[name]}_n.jpg`); }   // (in place of the bake's own)
        materials[name] = await material(L.id, name, m, L.size[name], L.ao ?? AO, L.grade);
        if (L.light) materials[name].light = L.light;               // (shown so many times lighter than its picture)
        gpuBytes += materials[name].gpuBytes;
      } else {
        // (a name ending `_glow`, `_ember`, `_day` or `_void` is drawn unlit: a lava crack, an orb's light, a hot coal, a window's sky, the tunnel's dark; `_fall`: falling
        // water, drawn by landmarks.js fallMaterial over its own UVs: across the sheet in u, down it in v)
        materials[name] = { factor: name === 'po_glow' ? [1, 0.4, 0.07] : m.factor.slice(0, 3).map((v) => +v.toFixed(4)), roughness: /_plain$/.test(name) ? 0.85 : m.roughness, metalness: /_plain$/.test(name) ? 0 : m.metalness,
          ...(L.shared ? { tones: TONES } : {}), ...(/_(glow|void|ember|day)$/.test(name) ? { unlit: true } : {}), ...(/_fall$/.test(name) ? { fall: true } : {}), ...(/_beam$/.test(name) ? { beam: true } : {}) };
      }
      const kept = hoursOf(L.id);
      if (kept && entries.some((e) => e.material === name && e.color && e.color.some((v, i) => i % 4 === 3 && v < 255))) {
        materials[name] = { ...materials[name], hours: kept.village, ...(kept.pane && kept.pane.test(name) ? { pane: true } : {}) };
        if (materials[name].pane) materials[name].factor = [1, 1, 1];
      }
      if (L.stuff && L.stuff[name]) Object.assign(materials[name], L.stuff[name]);
      console.log(`  ${L.id} ${name}`, JSON.stringify(materials[name]));
    }
    list.landmarks.push({ id: L.id, name: L.name, ...(L.copies ? { copies: true } : { at: L.at, yaw: L.yaw }), lod: L.lod, shadow: L.shadow, ...(firesOf(L) ? { fires: firesOf(L) } : {}), ...(L.rock ? { rock: L.rock } : {}), ...(L.clear ? { clear: L.clear } : {}), ...(L.keepClear ? { keepClear: L.keepClear } : {}), ...(L.far ? { far: L.far } : {}), ...(L.mound === false ? { mound: false } : {}), ...(L.afloat ? { afloat: true } : {}), ...(L.open ? { open: true } : {}), ...(L.moves ? { moves: L.moves } : {}), ...(L.sink ? { sink: L.sink } : {}), ...(L.seam ? { seam: L.seam } : {}), tris, materials, gpuBytes });
    console.log(`${L.id}: tris ${tris.join(' / ')}, ${(readFileSync(`${OUT}/${L.id}.glb`).length / 1048576).toFixed(2)} MB of geometry, ${(gpuBytes / 1048576).toFixed(1)} MB of ASTC`);
  }
  // (ice lets light through: landmarks.js `ice`)
  for (const L of list.landmarks) for (const [name, m] of Object.entries(L.materials)) if (/^ko_(ice|icicle)$/.test(name)) m.ice = true;
  writeFileSync(listPath, JSON.stringify(list, null, 1) + '\n');
}

if (process.argv[1] && process.argv[1].endsWith('game_export.mjs')) main().catch((e) => { console.error(e); process.exit(1); });
