# Ta-Koro polish pass, 0.32.1 (versionCode 44)

Branch `threejs/reborn`, from the 0.32.0 release (`4c67d05`). Brief: "TA-KORO REBORN — ARCHITECTURE, TRAVERSAL & ENVIRONMENT POLISH".
A targeted pass on the owner's Galaxy S24 findings (frame rate approved; geometry, banners, foundation and traversal not).
The layout, scale and visual identity are kept. `godot/mata-nui-reborn` was not touched.

**No phone was measured.** Every frame figure below comes from headless Chromium with SwiftShader and says nothing about
Android frame rate. Draw calls and triangle counts are exact; milliseconds are not reported.

## 1. Geometry and architecture

Audited with `tools/matanui/kits/audit_view.py` (renders each piece from ground, above, below and behind at all three
LODs) and `kits/check.py` (closed shells, normals, holes). No material was made double-sided to hide a fault.

| Where | Fault | Fix |
|---|---|---|
| Two front towers (bastions) | A square hole in the top, no way up | Roof hatch closed over a lookout; vertical `tower_ladder` inside each, an opening to the roof, roof decks and `site.ladders` for the climb |
| Gatehouse and sanctum gate | Arch springing ran through the cornice; arch interiors open | Arch spring lowered (crown under the cornice), complete connected soffit and jambs with depth, 4 m recessed alcove with back wall and floor |
| Bridgehead | Open ends | End caps |
| Donjon | Bare cornice | Cornice rings |
| Rampart stairs | Cheeks stood across the wall walk | Landing cheeks kept on the inner side only; flight cheeks end where they reach the walk strip (kit and collision share `landing_cheeks` / `cheek_end`) |
| Stair heads | A crack where a flight met the floor: bodies stopped there | `groundDeck` lays each flight 4 cm over the floor beside it (`STAIR_LAP`) |
| Parapets | Missing or paper-thin | `parapet_spans` / `ward_parapets`, with thickness |
| Pipeline | `level` was shadowed by the ward-parapet loop in `09_structures.py` | loop variable renamed (`lv`) |

Stairs: all 12 flights are climbed to their heads by all five bodies, and the rampart stairs join the wall walk.

## 2. Banners

`banner()`, `sanctum_gate()` and `donjon()` now read a wall-clearance profile (`bank_profile.py`, `koro_ta_banks.json`)
computed against the actual battered walls, windows and cornices. Each banner hangs from a metal rod, has pleats and a
light wind sway (a per-vertex wind weight), and keeps clear of doors, windows and passages.
Plain red and burnt orange; no symbols.

## 3. Lake of Fire and foundation

`crust`, `cliff`, `basalt_cluster` and `fall_pool` are removed, and so is their placement in `plan_koro_ta.py`: the
bright ring and the continuous lava skirt are gone. The lake meets the island's own bank. New irregular basalt groups
(`basalt_group`, `column`) stand on the bank, placed from the terrain's heights (`bank_height`): no fixed height, no
floating, no regular column rows. The lake's dimensions, the fortress and the bridge are unchanged.

**Sketchfab was not used.** It needs the owner's token, which I may not retrieve or ask for. The village's existing CC0
scans already match the keywords: Poly Haven `volcanic_rock_tiles`, `dark_rock_02`, `volcanic_herringbone_01`,
`rock_tile_floor`, ambientCG `Lava004`, and `basalt_moon_a/b` (Poly Haven `moon_rock_03/06`). The basalt is procedural
geometry textured by the existing `@cliff:basalt` layer. Say the word and the owner can name a Sketchfab model to swap in.

## 4. Lavafalls

LF1-LF4 on the curtain and LF5 behind the donjon each leave a real culvert or spout (a dark arch with a low glow strip at
the mouth), run down the bank on a channelled sheet and end in the lake at `LAVA_Y`. Disconnected rectangles are gone. The
sheets use the lake's own lava material (its photographed-lava modulation is clamped to 0.55-1.7 so it no longer tiles
in blocks), with a kerb, heat glow and sparse embers that snap to a 0.1 m grid (they rendered as needles before).
Lava damage is the existing hazard; nothing new.

## 5. Traversal freedom

Root cause: `09_structures.py` marked 71 Ta-Koro decks `rail: True`, and `ground.js` `whyBarred` returns `'rail'` when a
railed deck lies under the previous position and the step down exceeds `stepDown` (0.9). `deckUnder` counts an airborne
body above a deck as on it, so a jump or drop was cancelled sideways: the invisible wall.

- Ta-Koro: 0 railed decks. Other villages untouched: Ga-Koro 34, Le-Koro 16, Ko-Koro 3, Kini-Nui 3, Onu 3 (a test pins this). `ground.js` is unchanged.
- Parapets, cheeks, breastworks, merlons and kerbs are `wall()` obstacles with exact `feet=(f0,f1)`, so they hold a walker at their drawn height and a jump with a run-up crosses a low one. `solids.py` leaves exact obstacles alone.
- The world is still closed: the lake, the bank and the terrain contain a body; a jump into lava burns and recovers.
- No speed, jump height, combat value, hitbox or animation timing changed.

### New tests (`tests/unit/traversal/ta-koro-freedom.test.mjs`, 11, all pass)

1. Ta-Koro has 0 railed decks; the other villages keep their counts; `stepDown` is 0.9.
2. Jump off the first terrace (T1, y 17).
3. Jump off the second terrace (T2, y 20.5).
4. Jump off the podium (y 23).
5. T1 parapets hold a walker; a jump with a run-up clears them.
6. Drop from the rampart walk into the village.
7. Every stair reaches its head.
8. The two bastion ladders.
9. Jump from the lake bank into lava: burns or is recovered.
10. Fall over lava from +17 m.
11. 24 directions off each edge: no fall through, no escape.

### Regression runs on the final tree

- Unit suite: **1060 / 1060** (1049 before; +11).
- `walkcheck --site=ta_koro --strict`: all five bodies arrive (villager, bohrok, Super Tahu, Toaku, Dreadnought); critical path 238 m to y 23; front rampart 82-83 m; circuit 537-540 m (Dreadnought, radius 1.35, included); 12 / 12 stairs; 0 of 72 directions leave except by the way out; dry.
- `walkcheck --strict` on every site: exit 0.
- `traversecheck`: 56 climbs (56 pass), 31 vaults, all pass.
- `kits/check.py`: exit 0.
- `collisionaudit`: Ta-Koro 93 places where a body is stopped by nothing drawn (96 in 0.32.0). They are terrace sides where the deck outline meets the plinth at feet 14.0 m; not new, not fixed (open item 1). Elsewhere: ga 1, le 4, kini 3, onu_gate 2, po 0, ko 0, onu_koro 0: unchanged.

The acceptance rows that counted a restriction as success are replaced in `design/levels/ta-koro.md` section 9 (the "nobody leaves the rock" row), and `walkcheck.mjs`'s fall note is updated: a railed deck lets nobody step off, which no longer holds at Ta-Koro.

## 6. Artistic polish

Added cornice rings on the donjon, parapets with thickness along the wards, recessed portals with depth, and the stair
cheeks. Braziers and the hearth keep their animated flames (see the gate and plaza shots). Masonry texture and the
material set are unchanged: this was not a material pass, and more variation is open work.

## 7. Performance (SwiftShader, relative only)

Draw calls are unchanged at all 26 evidence cameras. Triangles rise by 0.6 K to 8.4 K (up to +2.6%). Full table:
`production/qa/evidence/ta-koro-0.32.1/stats-0.32.0-vs-0.32.1.txt`.

| camera | calls 0.32.0 -> 0.32.1 | triangles | shadow triangles |
|---|---|---|---|
| the-gate | 166 -> 166 | 363,894 -> 372,245 | 70,044 -> 77,433 |
| the-sanctum-of-vakama | 198 -> 198 | 331,281 -> 339,632 | 70,044 -> 77,433 |
| the-bridge-from-the-lake | 196 -> 196 | 414,043 -> 422,394 | 28,275 -> 32,336 |
| the-foundations-on-the-lake | 191 -> 191 | 393,128 -> 401,479 | 20,407 -> 24,468 |
| a-lavafall | 180 -> 180 | 371,583 -> 379,934 | 18,253 -> 25,642 |
| the-west-ward-streets | 223 -> 223 | 444,794 -> 453,145 | 70,044 -> 77,433 |
| the-ramparts | 77 -> 77 | 120,854 -> 129,205 | 25,369 -> 32,758 |

Preserved: 3 LODs, material batching, the compressed atlas. No resolution, draw distance, texture or global setting was
reduced. Budget check: every camera is within 80,000 shadow triangles (worst 77,433, the gate). Over 300,000 whole-frame
triangles at 14 of 26 cameras and over 200 draws at the-west-ward-streets (223): both were already over in 0.32.0, and
the excess is island terrain, sea and vegetation rather than the village (the village alone is about 24.7 K triangles
drawn at LOD0). The added shadow triangles were not attributed to single pieces; the gate camera is the one nearest its budget.

## 8. APK

`builds/toaku-desert-brawl.apk`: **54,508,383 bytes** (0.32.0: 54,414,175; +94,208). `com.obamium.toaku`,
versionName 0.32.1, versionCode 44, signed with the owner's key (SHA-256 `cbb7057b…`). The keystore was not committed.

## 9. Evidence

`production/qa/evidence/ta-koro-0.32.1/`: the 26 camera shots and 12 before/after sheets (gate, sanctum banners,
bridgehead, island foundation, three lavafall views, ramparts, a watchtower, plaza, west ward and forge) against the 0.32.0
shots in `production/qa/evidence/ta-koro-reborn/`.

## 10. Outstanding issues

1. 93 collision-audit "side" stops remain at terrace feet (pre-existing, 96 before). The audit finds no drawn surface in the body's height band at the deck's side. Needs a look at the terrace plinth walls against the deck outlines.
2. The lavafall sheet still reads a little tiled and bright close up; a thin white line shows near one tower at the gate and curtain.
3. The forge hood's underside is drawn and closed, but is still the darkest surface in the kit.
4. Whole-frame triangles and draw calls exceed the 300 K / 200 targets at several cameras; the cause is island-wide (terrain, sea, vegetation). A separate island pass is needed, not a village one.
5. SwiftShader is not Android. The owner's phone test is the only valid frame-rate evidence.
6. Sketchfab was not used (token); see section 3.
