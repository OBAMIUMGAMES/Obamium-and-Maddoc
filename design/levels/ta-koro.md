# Ta-Koro (rebuild, 2026-12)

Status: 0.32.1 polish pass built and checked on branch `threejs/reborn` (architecture, banners, lake foundation, lavafalls,
traversal freedom: `design/mata-nui/TA_KORO_POLISH_0.32.1.md`). Waiting for the owner's art review and a physical-device test.
Working drafts: `production/levels/ta-koro/layout.md` is the full spec (frame, districts, stairs, walls, bridge,
buildings, lavafalls, combat, piece list, acceptance checks), and `production/levels/ta-koro/asset-registry.md`
lists every shipped file with its source and licence. This document compiles them and records what was built,
what was measured and what is still open.

| Field | Value |
|---|---|
| Area | Ta-Koro, the fortified fire village of Ta-Wahi, on its rock in the Lake of Fire |
| Replaces | The 0.30.0 village (`TA_KORO_COMPLETE.glb` import, spiked roofs) |
| Units / frame | Metres, +Y up. Local frame: u along a = (0.97, 0.25), v along b = (-0.25, 0.97), centre (858.4, 103.6); plateau y 14, lava y 5 |
| Scale | Toaku 3.6 m, Dreadnought 5 m (5.2 m with head clearance), Super Tahu, Matoran 1.75 m. Movement was not changed to fit the architecture |
| Built by | `tools/matanui/kits/kit_koro_ta.py` (Blender-scripted modular kit, 3 LODs), `plan_koro_ta.py` (placement), `tex_koro_ta.py` (texture strip), then the island pipeline (`09_structures` .. `03_export`) |
| Critical path | Bridgehead -> bridge -> gate -> gate court -> main stair -> fire plaza -> processional stair -> sanctum forecourt -> podium stair -> forge-mouth alcove; 238 m walked to y 23 |
| Play time | Critical path 4-6 min walking; full exploration (rampart circuit, arena, pockets) 20-25 min |

## 1. Overview

A basalt fortress on its own lava rock, reached by one arched bridge. An oval curtain wall (172 x 142 m centre-line,
6 m thick, walkable at y 22) carries 8 round watchtowers and 2 gate bastions round a gatehouse. Inside, three
stepped wards climb along a single axis: the lower ward (gate court, gate street, west quarter, east yard, rear
pockets) at y 14, the fire ward with the plaza and its hearth at y 17, and the sanctum ward at y 20.5. At the top
stands Turaga Vakama's forge-temple, with the donjon and its fire crown behind it between two natural crags. Five
lavafalls leave the rock through wall culverts and chutes, none on the bridge side.

## 2. Player fantasy and emotional arc

*Keep out, come in and be warm, look up.*

| Stage | Space | Feeling |
|---|---|---|
| Threshold | Bridgehead, bridge | Exposure and awe: lava below, the walls growing, the donjon on the skyline |
| Trial | Gate, gate court | Pressure: watched from the bastions, funnelled through the gate |
| Welcome | Gate street, fire plaza | Relief and warmth: braziers, lit windows, the central hearth |
| Play / pride | Arena, forge, ramparts | Curiosity: optional, views over the lake and the falls |
| Ascent | Processional stair, forecourt | Reverence: banners, the donjon filling the view |
| Climax | Sanctum portal | Arrival under the tallest structure on the island |

No new story facts were added. The narrative beats are environmental only (layout.md 7.8).

## 3. Visual direction (as built)

- **Shape language.** Heavy, battered, stepped, round drums and semicircular arches. **No spikes, spires or pointed
  arches anywhere**: the merlon rhythm supplies the teeth. The basalt column tiers and the column clusters round the
  rock were built, showed as dark points or teeth against the terrain's bank, and were left out (layout.md 3.5).
- **Hierarchy.** Donjon (the only vertical over 25 m), gate bastions, watchtowers, sanctum gatehouse, arena bowl,
  low dwellings (8 m or less).
- **Colour.** Stone is cool, dark and neutral, and warm light comes only from its sources: lava, braziers, windows
  and the forge mouth. Banners are plain crimson #8b1a1a, dark red #5a0f0f and burnt orange #c4501a, with no
  insignia. Metals are matte.
- **Bloom.** Restrained: only lava cores, flames and window cards exceed the threshold.
- **Landmarks.** The donjon and fire crown, the twin rear crags, the gate bastions, the plaza hearth, the arena bowl,
  and five lavafalls.

## 4. Layout summary

The full tables are in layout.md sections 2-6. In summary:

| Element | As built |
|---|---|
| Curtain | Ellipse 86 x 71 m centre-line, 6 m thick, walk y 22, merlons, arrow slits, torch niches; rampart circuit ~540 m, walkable by Dreadnought |
| Towers | 8 watchtowers (two variants), 2 gate bastions with lookouts, all reached from the walk through their galleries |
| Gate | Gatehouse with an 8 x 7.5 m passage and open leaves |
| Bridge | 5 round arches on 4 piers, deck 10 m clear at y 14, with low parapets on both sides (solid at their drawn height, a jump with a run-up clears them; no invisible rail), ~71 m plus abutments (81 m deck), shore bridgehead fort and winch house |
| Wards | Lower y 14, fire y 17, sanctum y 20.5, podium y 23, joined by the main, processional and podium stairs (grade 0.45 or less, class D) |
| Ramparts | RS-1/RS-2 (front), RS-3/RS-4 (rear), all class D; RS-W and RS-E class T (Toaku, Super Tahu) |
| Buildings | 18 closed dwellings (roundhouses, kiln houses, octagon houses, twin-bay halls, storehouses) plus the winch house; open forge; sanctum gatehouse; donjon |
| Plaza | Hearth on a plinth inside a ring of braziers; 34 braziers across the village |
| Arena | Bowl cut into the fire ward, 28 x 20 m floor, ramp and south cut (class D) |
| Lavafalls | LF1-LF4 fed by fire wells through wall culverts; LF5 from the donjon's base. Each has a chute bed, a sheet, a pool and embers |
| Foundations | The rock's bank is the island terrain; every piece stands on a deck or on terrain (pieces measured -0.00 .. +13.70 m above the ground under their middles, the upper ones on terraces) |

## 5. Encounters and spaces

The fight spaces are unchanged from layout.md 7.3. Compositions are placeholders: no new enemies or mechanics were
added (the brief forbids changing mechanics).

| ID | Space | Deck | Class | Role | Difficulty |
|---|---|---|---|---|---|
| E1 | Bridge | 14 | D | Gauntlet from the shore end | 2 |
| E2 | Gate court and street | 14 | D | Funnel under the bastions | 3 |
| E3 | Fire plaza | 17 | D | Kiting round the hearth | 3 |
| E4 | East yard | 14 | D | Optional skirmish | 2 |
| E5 | Arena | 14 | D | Optional challenge | 4 |
| E6 | Rampart circuit | 22 | D | Patrols, 1-2 at a time | 2 |
| E7 | Sanctum forecourt | 20.5 | D | Climax, open 30 m disc | 5 |

Spawn and respawn points: layout.md 7.5. Where Dreadnought cannot go, by design: RS-W, RS-E, the SW switchback,
dwelling interiors and the roofs (layout.md 7.6).

## 6. Hazards

- **Lava.** The Lake of Fire (y 5, `layout.LAKE_OF_FIRE`, exported as a lava fluid) burns, slows and recovers a body
  through the existing traversal lava hazard (`traverser.js lavaStep`: per-character resistance, escape and
  recovery; unchanged). The falls' pools lie in it. The fall sheets themselves are scenery on the bank. Bodies
  can reach the lake: nothing invisible holds a body at the bridge, walk or terrace edges any more (0.32.1). A body that jumps
  from a bank, a rampart or the bridge into the lake burns, slows and is recovered by the same hazard. The parapets, cheeks,
  breastworks and merlons are solid at their drawn height only (`feet=(f0,f1)` obstacles), so a jump with a run-up crosses a
  low one and the world's edge is still closed by the lake, the bank and the terrain.
- **On-plateau lava** (fire wells, troughs, the alcove basin) sits inside obstacle prisms, so it can't be stood in.
  Those surfaces are solids, not damage zones (open item 9.3).
- **Flames** (hearth, braziers) have colliders.

## 7. Materials and licences

| Layer | Source | Licence |
|---|---|---|
| Masonry | Poly Haven `volcanic_rock_tiles` | CC0 1.0 |
| Slab | Poly Haven `rock_tile_floor` | CC0 1.0 |
| Cliff / chute bed | Poly Haven `dark_rock_02` | CC0 1.0 |
| Paving | Poly Haven `volcanic_herringbone_01` | CC0 1.0 |
| Lava | ambientCG `Lava004` | CC0 1.0 |
| Ground fallbacks | Poly Haven `dark_rock`, `burned_ground_01`, `mud_cracked_dry_03` (already shipped since 0.26-0.29) | CC0 1.0 |

The five scans are packed into one 512 px strip (`koro_ta_tex.webp`), shipped GPU-compressed as `koroTa.ktx2`
(ASTC 6x6, 10 mips, 0.76 MB in GPU memory; 6.67 MB if decoded to RGBA8). Hashes and pages are in the registry. No
Mixamo, Sketchfab or account-gated asset is used. The Blender sources and the downloaded scans are not shipped.

## 8. Budgets: measured

All measured on the built game (headless Chromium + SwiftShader, 1280 x 720), not on a phone. **No frame rate is
claimed for Android: that needs the physical-device test.**

### 8.1 The village alone (kit geometry x placements, from `island.json` and the kit GLBs)

| Metric | Budget | Measured |
|---|---|---|
| LOD0 triangles | ~45,000 | **19,045** |
| LOD1 / LOD2 triangles | n/a | 11,369 / 6,957 |
| Materials (draw groups) | ~24 draws | **7** (stone, earth, paint, fibre, glow, halo, lava) |
| GPU texture memory (new) | ~6 MB | **0.76 MB** (`koroTa.ktx2`); the ground fallbacks are shared with the island |
| Distinct models / pieces | n/a | 40 / 113 |
| Shipped bytes (new files) | n/a | koro_ta.glb 2.54 MB, koro_ta_rock.glb 0.18 MB, koroTa.ktx2 0.79 MB, strip 0.24 MB |

The far LOD is 37% of LOD0, not the planned 15%. It is small in absolute terms (6,957 triangles), and the far
views draw the village's coarse levels in grouped cells.

### 8.2 Whole frames at the 26 evidence cameras (final build)

| Metric | Budget | Measured range | Notes |
|---|---|---|---|
| Draw calls | 200 | 73 - 223 | Over at `the-west-ward-streets` (223), a dense street with both fighters in view |
| Triangles | ~300,000 | 120,854 - 444,794 | Over in close shots that face the island's mountains and terrain (bridge from the lake 414k, masonry close 412k, west ward 445k) |
| Shadow triangles | 80,000 | 2,974 - 70,044 | Within budget everywhere |
| All structure sites drawn | n/a | 20,634 - 42,429 | All villages in view, not Ta-Koro alone |

Before/after on the 10 cameras both builds share (`stats-before-after.txt` in the evidence folder), from 0.30.0
to the rebuild:

| Metric | Change across the shared cameras |
|---|---|
| Structure triangles in view | -2,540 .. -8,353 (aerial 50,782 -> 42,429; from 1600 m 23,174 -> 20,634) |
| Whole-frame triangles | -11,160 .. +9,862 (aerial 328,660 -> 317,500; the gate 354,032 -> 363,894) |
| Shadow triangles | down at 9 of 10; up at the gate (58,221 -> 70,044, within the 80k budget) |
| Draw calls | **+3 .. +9** (aerial 146 -> 153); the new kit has 7 materials, but which pieces add the calls is not isolated |

The over-budget frames come mostly from terrain, water and vegetation outside the village. The village replacement
lowered the structure triangles in view and did not add the excess (section 10). It does add a few draw calls.

## 9. Acceptance checks: results

| Check | Result | How |
|---|---|---|
| Critical path walkable by every body | **Pass** | `walkcheck --site=ta_koro --strict`: villager, bohrok, Super Tahu, Toaku and Dreadnought all arrive and climb `ta_koro_critical_path` (238 m to y 23) |
| Rampart circuit, front and full | **Pass** | Same check: `ta_koro_rampart_front` (82 m) and `ta_koro_rampart_circuit` (537-540 m) to y 22 for all 5 bodies |
| Stairs climbed | **Pass** | 12 of 12 stair heads reached by all 5 bodies |
| No invisible barrier on intentional drops | **Pass** | 0 railed decks at Ta-Koro (it was 71); the other villages keep their rails (ga 34, le 16, ko 3, kini 3, onu 3). `tests/unit/traversal/ta-koro-freedom.test.mjs`: 11 tests (jump off T1, T2 and the podium; parapets hold a walker, clear with a run-up; drop from the rampart walk; stairs reach their heads; two bastion ladders; bank-to-lava jump burns and recovers; 24-direction robustness) |
| Walkcheck out directions | **Pass** | 0 of 72 directions leave except by the way out (the walls and the lake close the rest); dry |
| Lake foundation and lavafalls | **Pass (visual)** | no bright ring, no continuous skirt; five falls leave culverts and spouts and run to the lake (`production/qa/evidence/ta-koro-0.32.1/`) |
| Every other site still walkable | **Pass** | All-sites walkcheck exit 0 |
| Climbs and vaults across the island | **Pass** | `traversecheck`: 56 climbs (56 pass), 31 vaults, all pass |
| Unit tests | **Pass** | 1060 / 1060 |
| Python kit and pipeline tests | **Pass** | checksheet, envcompare, kits/check, kits/kitlib |
| No spikes | **Pass (visual)** | All 26 renders reviewed; the column tiers and clusters that read as spikes were removed |
| No floating pieces | **Pass** | 04_check: pieces stand on decks or ground |
| Closed doors | **Pass (by construction)** | Every dwelling is a solid: 173 obstacles, each fitted by `solids.py` to what is drawn (466 pieces). No door has an opening collider. Not separately probed door by door |
| Banners plain, 3 colours | **Pass** | Kit materials: vertex colour from the three hexes only |
| Look screenshots | **Done** | `production/qa/evidence/ta-koro-reborn/` |

## 10. Deviations from the plan and open items

1. **Mirror (`U_SIGN`).** The arena is at +u, following the owner's text ("EAST amphitheatre"). The owner's top
   render suggests the other side. Flipping it is a one-constant change in `plan_koro_ta.py`.
2. **18 dwellings**, not ~30. The streets read as lived-in in the renders. More would cost triangles and space for
   Dreadnought's lanes.
3. **Sanctum banners** are 3 x 8 m (spec 3 x 10) so they clear the windows.
4. **Forge hood** clearance is 7.1 m above its platform. The hood's underside is a drawn closed face (checked by `kits/check.py`); it is still the darkest surface of the kit, see the 0.32.1 report's open items.
5. **LF4 east lane** is 5.2 m wide at the well (class D minimum 4.0 m on flats).
6. **The rock's cliff** is the terrain's bank, not a kit mesh (0.32.1: the continuous crust and cliff skirt are gone and
   the bank is dressed with irregular basalt groups). The lavafalls leave culverts and spouts and run down the bank as
   short sheets (3-5 m) rather than the planned 8.4 m drops. A taller fall needs a steeper bank in `01_terrain.py`, which
   would change the terrain near Ta-Koro only.
7. **No on-plateau lava damage.** Wells and troughs are solids. Only the Lake of Fire burns (the brief asks that
   lava have collision and deal damage: the lake does; the fall sheets on the bank are not a damage surface).
8. **Arena aisles** (AA, class T) were not built. The arena is reached by the ramp and the south cut.
9. **Terrain change near Ta-Koro.** `01_terrain.py` cuts a gap in the bank for the bridge's shore end, and
   `layout.py` gives the Lake of Fire's cutting to that bridge. No other region's terrain changes.
10. **Whole-frame triangles** exceed ~300k at several close cameras, and one camera exceeds 200 draws. The excess
    is island-wide (terrain, sea, vegetation), not the village.
11. **The night bridgehead** has no lit windows.
12. **The `basalt_cluster` model** was removed in 0.32.1 (with `crust`, `cliff` and `fall_pool`); the foundation uses
    `basalt_group` placed from the terrain's own bank heights (`koro_ta_banks.json`).
13. **Pre-existing, not from this work:** the dotted white seam on the far sea (`from-1600-m`, present in 0.30.0);
    black scatter spikes on Ta-Wahi's terrain outside the fortress (island scatter).
14. **The new scans** are recorded in the asset registry but not yet in `tools/envassets/manifest.json`.

## 11. Cross-level dependencies

- **Ta-Wahi shore.** The bridgehead fort stands on the shore at y 14 (ground 13.81 m at the abutment). The bridge
  cutting in the terrain is the only change outside the rock.
- **Other villages.** None changed. The all-sites walkcheck and the traversal survey pass unchanged except the
  Ta-Wahi row (one steep-ground sample fewer: 4398 vs 4399).
- **Fast travel** to Ta-Koro arrives at the bridgehead (unchanged travel table: Ta beach to Ta-Koro 261 m).

## 12. Team and review

Run as `/team-level` with `--review lean` at `team.size: small` (level-designer, systems-designer, art-director and
qa-tester active). The narrative-director, world-builder and accessibility-specialist were not spawned; their
sections (1.1 lore, 7.8 beats) were covered by the level-designer with no new story facts. **The accessibility
review was not run (NOT ASSESSED).** The layout relies on shape and light cues (the axis, the donjon beacon, the
hearth and portal glow) rather than colour alone, but no specialist has checked it.

## 13. Next steps

- Owner art review of the renders in `production/qa/evidence/ta-koro-reborn/`.
- Physical-device test of the Android build (frame time, thermals) before any performance claim.
- TK-G: the four-way A/B (old/new village x old/new Toaku) and the test APK.
