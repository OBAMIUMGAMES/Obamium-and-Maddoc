# Mata Nui — fast travel through the island's map

The owner's Ta-Koro brief, "ADDITIONAL REQUIREMENT — FAST TRAVEL SYSTEM". Code: `src/js/world/fastTravel.js` (pure
logic), `src/js/world/worldMap.js` (the map's marks, legend and card), `src/js/main.js` `fastTravel()` /
`putOnIsland()` / `travelBlockNow()` (the trip itself). Settings: `CONFIG.matanui.travel` (the rules and the
destinations) and `CONFIG.matanui.map.travel` (how the map shows them).

## 1. Overview

The island's own map is the fast-travel screen; there is no separate menu. Every village is a destination. A
destination is locked until the player has been at it once, and the unlocked ones are kept between sessions. Tapping
an unlocked destination's mark shows a **FAST TRAVEL** button on its card. Pressing it asks **TRAVEL TO …?** with
**CONFIRM** and **CANCEL**. Confirming fades the screen to black and builds the destination behind the black: the
ground, the props, the cover and the villages' levels. The player is then put on a fixed, safe arrival point and the
screen clears. Health, fighter, meters and progress are untouched. Travel is refused in a fight, with enemies near,
right after being hurt, off solid ground, in water or lava, or during a cinematic. In each case the card says which.

## 2. Player fantasy

The island is big (about 4 × 2.4 km) and walking back to a village you already know is a chore. Once you have reached
a village, the map gets you back there in a second. It is a reward for having explored, not a shortcut past
exploring. You cannot use it to escape a fight.

## 3. Detailed rules

| Rule | How |
|---|---|
| **Destinations** | `CONFIG.matanui.travel.places`, one line per destination, in the card's order. Each names a landmark of the island (`island.json` `landmarks`), whose name, region and mark on the map it uses. `travelDestinations()` joins the lines to the landmarks; a line whose landmark the island does not have is dropped. Today: the six villages and Kini-Nui. |
| **Unlocking** | A destination unlocks the first time the island says the player is *at* it. `whereIs` names the nearest landmark within its `reach` (default `landmarkReach`, 160 m). `stepWorld` calls `TravelBook.visit(id)`. A new unlock is announced `newsAfter` s later as "FAST TRAVEL UNLOCKED · <NAME>", after the place's own arrival banner. |
| **On the map** | An unlocked destination gets a gold ring round its mark (`map.travel.colour`). A locked one gets a small padlock beside its mark (`lock`). The legend shows both: FAST TRAVEL and NOT YET VISITED. A locked card reads LOCKED · VISIT TO UNLOCK FAST TRAVEL. The card of the place the player is already at reads YOU ARE HERE. Neither offers a button. |
| **Confirmation** | The first press of FAST TRAVEL turns the card into "TRAVEL TO <NAME>?" with CONFIRM and CANCEL. Only CONFIRM travels. Picking another mark, or closing the map, cancels. |
| **Blocks** (`travelBlock`, in order) | Defeated: NOT WHILE DEFEATED. Ultimate or cinematic running: NOT NOW. A fight's HUD up (`modeSwitch.engaged`) or a scripted encounter active: NOT DURING A FIGHT. A living enemy within `enemyNear` m: ENEMIES NEARBY. Hurt within `calmAfter` s: NOT DURING A FIGHT. In lava: NOT IN LAVA. Swimming or diving: NOT WHILE SWIMMING. Climbing, hanging, falling, vaulting or sliding: STAND ON SOLID GROUND. The card shows the reason in place of the button. `fastTravel()` checks again at the press and refuses with the same words. |
| **Arrival** | Each destination's `arrive` [x, z (, y)] and `facing`. Without one, the landmark's standing place (`stand`), facing the landmark. `putOnIsland` puts the player on the nearest ground a fighter can stand on there; `y` chooses the level where two share the spot (Onu-Koro's cavern floor under the ground). The arrival must be a place the island names as that destination; see section 5. |
| **Preloading** | Behind the black, `map.prepare(x, z, y)` builds everything at once with no per-frame budget: the ground's tiles round the arrival, the props and their colliders, the ground cover, and the villages' near levels. The ground the player stands on is the island's whole heightfield, which is always loaded, so there is nothing to fall through. Then the shaders are compiled (`renderer.compile`, `warmShadowPass`), one frame is stepped and one frame is drawn. The screen clears only after that. |
| **Transition** | The black veil (`#travel-veil`) shows FAST TRAVEL and the destination's name. It fades in over `fade` s and stays at least `hold` s. Nothing in the game moves while it is up (`G.mode = 'loading'`), and the time spent is not game time (`clock.getDelta()` is discarded). It fades out over `fade` s. |
| **What is kept** | The player object is moved, not rebuilt. Health, the fighter, every meter (Galaxy charge, rage, overflow), the weapon and the journey's progress are untouched. Lock-on is released. The traversal state is reset to standing (`afterRecover`). The journey's saved place is written at the arrival (`saveJourney`). |
| **Persistence** | `localStorage` key `toaku.travel.<world>`, holding one line of versioned JSON, e.g. `{"v":1,"open":["ga_koro","ta_koro"]}`. A broken record, a record of another version, or storage that throws reads as nothing unlocked; the game carries on and keeps the unlocks for the session. Ids the build does not know (a later build's destinations) are kept. |

## 4. Formulas

No balance arithmetic. The numbers are thresholds and times, all in `CONFIG.matanui.travel`:

- blocked if `distance(player, nearest living enemy) < enemyNear` (45 m);
- blocked if `seconds since last hurt < calmAfter` (4 s);
- black for `fade + max(hold, build time) + fade` s (0.35 + ≥ 0.3 + 0.35). Build time is `G.travelMs`, measured.

## 5. Edge cases

- **An arrival named as somewhere else.** Ta-Koro's bridgehead (876.7, −51.7) is 116 m from Ta-Wahi beach's mark but
  156 m from the village's. There, the island would say the player is on the beach, and the place banner and the
  journey's place would be wrong. The arrival is the bridge's inner end, 8 m short of the gate (858.5, 14.8): 88.8 m
  from Ta-Koro, more than 160 m from any other landmark. The rule is tested (section 8): every destination's arrival
  must be named as that destination.
- **Two levels on one spot.** Onu-Koro's arrival carries a `y` (8), so the player is put on the cavern's floor, not the
  ground over it.
- **Pressing during the trip.** `G.travelling` refuses a second trip, and the map does not open until the black has
  fully cleared (`openMap` checks it).
- **No ground at the arrival.** If `putOnIsland` returns false, the player stays where they were and the screen clears on
  NO WAY THERE NOW.
- **A destination's landmark removed.** The line is dropped from the list. Its unlock stays in the record, unused.
- **Storage full or blocked (private mode).** The unlocks last for the session only; nothing throws.
- **Leaving inside the news delay.** A visit unlocks its village on the frame the island names it, and the map shows
  it at once. The banner waits `newsAfter` (3 s) behind the place's own. A player who travels away within those 3 s
  sees "FAST TRAVEL UNLOCKED · <village>" after arriving somewhere else. The spec's run shows it: it leaves Ga-Koro
  0.5 s after arriving, and `fast-travel-7-three-seconds-later.jpg` names Ga-Koro at Ta-Koro. Left as it is in
  0.31.0. The fix is to show or drop pending news when a trip starts.

## 6. Dependencies

- `matanui.js` `whereIs`: which landmark the player is at. `journey.js` `nearestLandmark`: the one rule, shared with
  the arrival test.
- `worldMap.js`: the marks, legend and card. `main.js` `openMap` passes `travel: { state, here, blocked, go, any }`.
- `map.prepare`: the same immediate build the game uses when entering the island and after a teleport.
- `traversal/modeSwitch.js` `engaged`, the encounter's `active`, `ultimates.running`, `world.cinematic()`, the
  traversal's `handBack()` for footing, and the swim and lava state: all inputs to the block.

## 7. Tuning knobs

| Knob | Default | Effect |
|---|---|---|
| `matanui.travel.enemyNear` | 45 m | how far a living enemy must be for travel to be allowed |
| `matanui.travel.calmAfter` | 4 s | how long after being hurt travel stays blocked |
| `matanui.travel.fade` / `hold` | 0.35 s / 0.3 s | the fade each way, and the least time fully black |
| `matanui.travel.newsAfter` | 3 s | delay before the unlock banner (after the place's own banner) |
| `matanui.travel.places[]` | 7 lines | the destinations, their arrival points and facings |
| `matanui.map.travel.*` | — | ring and padlock colours, the locked alpha, and the card's words |

## 8. Acceptance criteria and how each is checked

| Criterion | Check |
|---|---|
| Destinations from the configuration, only landmarks the island has, in order | `tests/unit/world/fast-travel.test.mjs` |
| Locked until visited; a visit unlocks once and is news once | same |
| Kept between sessions; broken, older or failing storage is harmless | same |
| A destination added later can be registered and unlocked | same (`book.register`) |
| Each block with its words; free when calm, on foot and out of a fight | same (3 tests) |
| Every configured destination is a landmark, and **its arrival is named as that destination** | `tests/unit/world/fast-travel-places.test.mjs` (seen failing with the old bridgehead arrival) |
| In the built game: locked card; unlock on arrival, with the banner and the record; the offer; the confirm step; the black veil with the name; arrival within 3 m on the deck, facing the gate, place Ta-Koro; health, fighter and meter kept; the first frame shown draws what the same view draws 3 s later (±10 % triangles); no fall for 3 s; blocked by an enemy, with the reason on the card; unlocks kept after a reload | `tests/integration/world/fast-travel.spec.cjs` |

## 9. Adding a destination (future villages, landmarks)

1. The place must be a landmark in `island.json` (`tools/matanui/world.py` `LANDMARKS`). Give it a `reach` if 160 m
   would take in a neighbour.
2. Add one line to `CONFIG.matanui.travel.places`: `{ id: 'po_koro' }` arrives at the landmark's standing place, or
   `{ id, arrive: [x, z (, y)], facing }` for a chosen point. Pick a point on open, walkable ground inside the place's
   reach and away from hazards.
3. Run `node --test tests/unit/world/fast-travel-places.test.mjs`. It fails if the arrival would be named as another
   place.

At runtime, `travelBook.register(destinationOf(line, landmark))` adds one without a config change (a mission, a mod).

The ring, padlock, card and persistence come with it; nothing else changes.
