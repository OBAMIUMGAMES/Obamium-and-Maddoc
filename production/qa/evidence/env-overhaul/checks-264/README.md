# The checks that drive the game, on 0.26.4

Every log here was written on 0.26.4, the build in the APK (`dist-264`, built at `1231f0c`; `dist` held the same
files, byte for byte, when the checks that read `dist` ran). Headless Chromium with SwiftShader, the game's own debug
interface (`window.__game`), driven frame by frame. They ran on 2026-12-05 (UTC) after the performance runs, two browsers at a
time. The logs are observations: the PASS / FAIL / PROBLEM lines are the result, and each check's numbers follow its
verdict. Nothing here measures a phone.

## The route and location checks (`tests/integration/traversal/locations.spec.cjs`)

- `net264-<fighter>.txt`: `--only=network`: 13 routes climbed to their tops (two in each Wahi, one at Kini-Nui),
  8 vaults, lateral climbing, the debug view, the route list's teleport, and no page error.
- `old264-<fighter>.txt`: the 0.25.0 list (`--only=` its 19 checks, and no page error): both HUDs and their
  switching, touches on hidden buttons, swimming, the dive and the climb out at Ga-Koro, lava, the moat and the bridge
  at Ta-Koro, the walls and the ledge in Po-, Ko- and Le-Wahi, the hard landing, the slope slide, the vine ladder and
  the mine ladder.
- `<fighter>.jpg`: every picture the network checks took (`--shots`), shrunk to 320 px and labelled, by
  `tools/matanui/checksheet.py`. The full-size pictures are not kept. Those of the run on 0.26.0 are in `../routes/`.

They had run before on 0.26.0 (`dist-final`, built from `b98cd87`).

## The older world checks

Last run on 0.23.0 and 0.24.0 (evidence 314, 315, 317 and 322 in `production/qa/evidence/`), before the overhaul:

- `collision-spec.txt`: `node tests/integration/world/collision.spec.mjs`, without a browser, on the island as
  exported (`assets/world/matanui`): the collision audit round every village and landmark, and every body walking in
  by every way.
- `smoke264.txt`: `node tools/matanui/smokecheck.cjs`: a Horde game, a CPU-against-CPU VS duel, a run across the
  island with jumps and a visit to every site, the map on the surface and under the ground, and the PERF overlay on
  and off. `smoke-*.jpg`: its pictures.
- `popin264.txt`: `node tests/integration/world/popin.spec.cjs --dist=dist-264`: running at 7, 14 and 28 m/s through
  Le-Wahi's forest, Ga-Wahi's harakeke and up from Ta-Wahi's beach, nothing appears, vanishes or changes its level of
  detail at once; swinging the camera round, nothing is missing at the edges.
- `combat264.txt`: `node tools/matanui/combatcheck.cjs`: every fighter's moves and cinematic ultimate at the beach,
  Kini-Nui's platform, Onu-Koro's plaza and the tunnel: what the moves did, and whether the camera was ever under the
  ground, in rock, over a cave's roof or in something built.

The smoke check and the combat check found problems (2 and 17). To tell what the overhaul brought from what was there
before it:

- `smoke250.txt`, `combat250.txt`: the same two scripts, as they stood (unchanged since 0.25.0), on 0.25.0, the
  baseline's build (a worktree at `f18c533` with its own `dist`).
- `map264-amended.txt`, `map250-amended.txt`: the smoke check's map section as amended (`--only=map`), on 0.26.4 and
  on 0.25.0: the mark held against where he stood while the map was open.
- `combat264-amended.txt`: the combat check as amended, on 0.26.4: the island's clock held, the enemies put down
  before him as he stood at the start of the run, a frame for the fight to begin.
- `kini-nui-camera.txt`, `kini-nui-camera-*.jpg`: a diagnostic copy of the combat check as it stood, Toaku at
  Kini-Nui only: at each sample the camera of his ultimate was in a solid, which solid (`hits`), how far above the
  stone drawn under it the camera was (`drawnBelow`, a ray cast straight down through what is drawn), and the frame
  the game drew (read from its canvas; up to six). The script that ran: `kini-nui-camera.cjs.txt`.
- `tunnel-enemies.txt`: a diagnostic copy of the amended check with the enemies put down the way he faces at the
  time, as before, Toaku in the tunnel only: where they landed once a dodge had turned him (`note 7` to `note 9`:
  how far above his feet). The script that ran: `tunnel-enemies.cjs.txt`.

The two diagnostic scripts are not in `tools/`: each is the check with a few lines added (by
`kini-nui-camera.cjs.txt`'s and `tunnel-enemies.cjs.txt`'s own differences from `combatcheck.cjs`), filed as text so
that they are not taken for tools.

The report: `design/mata-nui/MATA_NUI_ENVIRONMENT_OVERHAUL.md`, "Regression test results" and "What the older checks
found".
