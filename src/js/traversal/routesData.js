/**
 * THE TRAVERSAL ROUTES REGISTERED (docs/TRAVERSAL_SYSTEM.md, "Routes"). Nothing on the island is built for climbing or
 * vaulting: its steep rock is climbed and its rocks, logs and stumps vaulted as they are (surface.js, probes.js), and a
 * survey of them - assets/world/matanui/traverse.json, written by tools/matanui/traversecheck.mjs - serves the
 * developer's tools only (network.js). What is registered here: the vine ladder up to a Le-Koro platform, the ladders
 * Onu-Koro's mine already has, the teleport spots of the places the location checks visit, and - off in normal play -
 * the old trial courses, kept as a developer's regression area (TRAVERSAL_TEST_ROUTES, CONFIG.traversal.network.testCourses).
 *
 * A BLOCK (a course's wall, step, or a box to vault) is a solid of `w` x `d` x `h` m whose front face looks along
 * `yaw` (the game's yaw: (sin yaw, cos yaw)), centred at (x, z):
 *   climb: its front face is climbable (Climbing Up / Down Wall), from its foot to its top;
 *   ledge: its front top edge can be hung from (Jump To Hang, shimmy, Braced Hang To Crouch, Braced Hang Drop);
 *   look:  how sites.js draws it.
 * A route's VAULTS are blocks too (solid, with a walkable top); the VAULT button reads their size like any obstacle's.
 * A route's LADDERS hang from a rim: `rim` [x, z] (the edge the hands reach last), `top` (its height), `facing`
 * (the way a climber on it faces). `ladderPieces`: the ladders a site already draws (its model's foot and top, in the
 * piece's frame), registered where the ground rules have a floor at both ends.
 *
 * `spots`: the places the location tests teleport to (tests/integration/traversal/), and the debug panel's list; the
 * survey adds one at each natural climb's foot and before each natural obstacle (network.js networkSpots).
 */
const deg = Math.PI / 180;

export const TRAVERSAL_ROUTES = {
  routes: [
    {
      // LE-KORO: a vine ladder from the forest floor to le_deck_1 (its rim at 10 degrees from its centre, where no rail stands)
      id: 'le_koro', region: 'le', name: "Le-Koro's vine ladder",
      ladders: [
        { id: 'le_vines', rim: [-232.71, 1015.46], top: 28.69, facing: 190 * deg, hang: 0.18, exitIn: 1.6, width: 1.1, look: 'vine' },
      ],
    },
  ],
  // Onu-Koro's mine: the ladders between its terraces (tools/matanui/kits/kit_koro_onu.py ladder(): the poles run from
  // (+-0.36, -0.2, -0.9) to (+-0.36, 3.9, 0.25) of the piece, leaning toward its +z)
  ladderPieces: [
    { site: 'onu_koro', model: 'koro_onu/ladder_a', route: 'onu_koro', foot: [0, -0.2, -0.9], top: [0, 3.9, 0.25], below: 0.7, width: 0.8 },
  ],
  // where the location tests (and the debug panel's teleports) put a fighter: [x, z, facing (rad)], or a registered
  // feature to stand before (`face`/`ladder`: its id; `back` m in front of it, facing it); `air`: dropped from `y`
  spots: {
    ga_pad: { x: 421.8, z: -648.7, facing: -80 * deg, note: 'Ga-Koro: a lily pad 9 m from its rim over deep water (dive, swim, climb back)' },
    ga_swim: { x: 409.0, z: -652.0, facing: -100 * deg, note: 'Ga-Koro: in the deep water between two pads' },
    ta_bridge: { x: 863.3, z: -3.6, facing: -14.4 * deg, y: 26, note: 'Ta-Koro: the middle of the bridge over the Lake of Fire (deck at 24 m), facing the gate' },
    ta_lava: { x: 716, z: 233.5, facing: -90 * deg, note: 'Ta-Wahi: the bank of a lava river, a clear line in (walk in: burns, slows, never traps)' },
    ta_moat: { x: 893.7, z: -25.7, facing: 0, y: 12, air: true, note: 'Ta-Koro: over the Lake of Fire beside the bridgehead, 2.5 m deep, its headland 4 m off (falls in: deep lava, put back on safe ground)' },
    ko_slope: { x: -722, z: 88, facing: -15 * deg, note: 'Ko-Wahi: the top of a slope too steep to stand on (slide)' },
    le_vines: { ladder: 'le_vines', back: 1.6, note: 'Le-Wahi: the vine ladder up to a Le-Koro platform' },
    onu_ladder: { ladder: 'onu_koro:ladder0', back: 1.4, note: 'Onu-Koro: a ladder of the mine' },
  },
};

/**
 * THE OLD TRIAL COURSES - a developer-only regression area (spec section 15): plain walls, steps and boxes that test the
 * mechanics on exact geometry (a box too tall to vault, one low enough to jump). Registered and drawn only when
 * CONFIG.traversal.network.testCourses is on (the location checks turn it on); never in normal play.
 */
export const TRAVERSAL_TEST_ROUTES = {
  routes: [
    {
      // PO-WAHI, 41 m from the quarry: a wall to climb and hang from, a lower step to jump up to and three boxes to vault
      id: 'po_wahi', region: 'po', name: 'Po-Wahi climbing trial (test area)',
      blocks: [
        { id: 'po_wall', x: 420, z: -1237.5, yaw: 0, w: 12, d: 5, h: 9, climb: true, ledge: true, look: 'test' },
        { id: 'po_step', x: 431, z: -1237.5, yaw: 0, w: 6, d: 5, h: 4.5, climb: false, ledge: true, look: 'test' },
      ],
      vaults: [
        { id: 'po_box', x: 417, z: -1224, yaw: 0, w: 3, d: 1.2, h: 1.4, look: 'test' },
        { id: 'po_low', x: 424, z: -1224, yaw: 0, w: 3, d: 2.4, h: 0.8, look: 'test' },
        { id: 'po_big', x: 431, z: -1224, yaw: 0, w: 3, d: 1.4, h: 3.2, look: 'test' },
      ],
    },
    {
      // KO-WAHI, 39 m from Ko-Koro: an ice wall to climb
      id: 'ko_wahi', region: 'ko', name: 'Ko-Wahi ice wall (test area)',
      blocks: [
        { id: 'ko_wall', x: -806, z: 7.5, yaw: 0, w: 12, d: 5, h: 8, climb: true, ledge: true, look: 'test' },
      ],
    },
    {
      // LE-WAHI, 44 m from Le-Koro: a wall and a step under the trees
      id: 'le_wahi', region: 'le', name: 'Le-Wahi climbing trial (test area)',
      blocks: [
        { id: 'le_wall', x: -251.1, z: 1027.9, yaw: 180 * deg, w: 10, d: 5, h: 7.5, climb: true, ledge: true, look: 'test' },
        { id: 'le_step', x: -259.6, z: 1027.9, yaw: 180 * deg, w: 5, d: 5, h: 4.5, climb: false, ledge: true, look: 'test' },
      ],
    },
  ],
  spots: {
    po_wall: { face: 'po_wall:face', back: 6, note: 'test area, Po-Wahi: the climbing wall (CLIMB), its ledge, the step' },
    po_vault: { x: 417, z: -1214, facing: 180 * deg, note: 'test area, Po-Wahi: three boxes to vault (low: jump over; tall: refused)' },
    ko_wall: { face: 'ko_wall:face', back: 6, note: 'test area, Ko-Wahi: the ice wall (climb it; walk off its 8 m top: a hard landing)' },
    le_wall: { face: 'le_wall:face', back: 6, note: 'test area, Le-Wahi: the wall and step' },
  },
};
