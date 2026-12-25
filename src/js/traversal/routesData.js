/**
 * THE TRAVERSAL ROUTES REGISTERED (docs/TRAVERSAL_SYSTEM.md, "Routes"). Nothing on the island is built for climbing or
 * vaulting: its steep rock is climbed and its rocks, logs and stumps vaulted as they are (surface.js, probes.js), and a
 * survey of them - assets/world/matanui/traverse.json, written by tools/matanui/traversecheck.mjs - serves the
 * developer's tools only (network.js). What is registered here: the climb up Le-Koro's great tree, the ladders
 * Onu-Koro's mine already has, the teleport spots of the places the location checks visit, and - off in normal play -
 * the old trial courses, kept as a developer's regression area (TRAVERSAL_TEST_ROUTES, CONFIG.traversal.network.testCourses).
 *
 * A BLOCK (a course's wall, step, or a box to vault) is a solid of `w` x `d` x `h` m whose front face looks along
 * `yaw` (the game's yaw: (sin yaw, cos yaw)), centred at (x, z):
 *   climb: its front face is climbable (Climbing Up / Down Wall), from its foot to its top;
 *   ledge: its front top edge can be hung from (Jump To Hang, shimmy, Braced Hang To Crouch, Braced Hang Drop);
 *   look:  how sites.js draws it ('site': not at all - the site's own piece is what is seen).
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
      // LE-KORO: the way up the great tree (tools/matanui/09_structures.py le_koro, its note's `climb_block`): a pillar of
      // strangler roots up its side (lm/le_climb, drawn by the site: `look: 'site'`), its face climbed to the spiral
      // stair's first landing 9 m up; the stair (a walk of the site's) takes him on to every storey
      id: 'le_koro', region: 'le', name: "Le-Koro's climb up the great tree",
      blocks: [
        { id: 'le_climb', x: -230.53, z: 1044.42, yaw: 1.117, w: 3.3, d: 3.9, h: 9.0, base: 4.89, climb: true, ledge: true, look: 'site' },
      ],
    },
  ],
  // (no site draws a ladder of its own since Onu-Koro's mine went under the ground, a map of its own: tools/onu)
  ladderPieces: [],
  // where the location tests (and the debug panel's teleports) put a fighter: [x, z, facing (rad)], or a registered
  // feature to stand before (`face`/`ladder`: its id; `back` m in front of it, facing it); `air`: dropped from `y`
  spots: {
    ga_pad: { x: 388, z: -637, facing: 80 * deg, note: 'Ga-Koro: a lily pad 9 m from its rim over deep water (dive, swim, climb back)' },
    ga_swim: { x: 442.0, z: -646.0, facing: 0, note: 'Ga-Koro: in the deep water between two pads' },
    ta_bridge: { x: 961.3, z: 69.3, facing: 108 * deg, y: 14, note: 'Ta-Koro: the bridge over the lava moat' },
    ta_lava: { x: 716, z: 233.5, facing: -90 * deg, note: 'Ta-Wahi: the bank of a lava river, a clear line in (walk in: burns, slows, never traps)' },
    ta_moat: { x: 944, z: 160, facing: 0, y: 12, air: true, note: 'Ta-Koro: over its lava moat, 2.5 m deep (falls in: deep lava, put back on safe ground)' },
    ko_slope: { x: -722, z: 88, facing: -15 * deg, note: 'Ko-Wahi: the top of a slope too steep to stand on (slide)' },
    le_climb: { face: 'le_climb:face', back: 3, note: "Le-Koro: the roots up the great tree to the stair's landing" },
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
      // PO-WAHI, 150 m from the quarry: a wall to climb and hang from, a lower step to jump up to and three boxes to vault
      id: 'po_wahi', region: 'po', name: 'Po-Wahi climbing trial (test area)',
      blocks: [
        { id: 'po_wall', x: 566, z: -1240.5, yaw: 0, w: 12, d: 5, h: 9, climb: true, ledge: true, look: 'test' },
        { id: 'po_step', x: 577, z: -1240.5, yaw: 0, w: 6, d: 5, h: 4.5, climb: false, ledge: true, look: 'test' },
      ],
      vaults: [
        { id: 'po_box', x: 563, z: -1227, yaw: 0, w: 3, d: 1.2, h: 1.4, look: 'test' },
        { id: 'po_low', x: 570, z: -1227, yaw: 0, w: 3, d: 2.4, h: 0.8, look: 'test' },
        { id: 'po_big', x: 577, z: -1227, yaw: 0, w: 3, d: 1.4, h: 3.2, look: 'test' },
      ],
    },
    {
      // KO-WAHI, on the open shore north-west of Ko-Koro: an ice wall to climb
      id: 'ko_wahi', region: 'ko', name: 'Ko-Wahi ice wall (test area)',
      blocks: [
        { id: 'ko_wall', x: -961, z: -234, yaw: 0, w: 12, d: 5, h: 8, climb: true, ledge: true, look: 'test' },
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
    po_vault: { x: 563, z: -1217, facing: 180 * deg, note: 'test area, Po-Wahi: three boxes to vault (low: jump over; tall: refused)' },
    ko_wall: { face: 'ko_wall:face', back: 6, note: 'test area, Ko-Wahi: the ice wall (climb it; walk off its 8 m top: a hard landing)' },
    le_wall: { face: 'le_wall:face', back: 6, note: 'test area, Le-Wahi: the wall and step' },
  },
};
