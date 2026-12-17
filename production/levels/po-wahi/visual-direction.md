# Po-Wahi -- Visual Direction (Sandstone Desert Basin)

Status: DRAFT for owner approval. Author: art-director. Scope: Po-Koro basin, Motara dunes, Tiro/Quarry rock country, coast.
Inputs: Bible `Po-Wahi | Stone`, renders v14/v17 (`po_basin`, `po_gate`, `po_enclosure_out`), `current-terrain-hillshade.png`.
Photo folder `design/mata-nui-reborn/reference/photos/` did not exist at writing time; this doc cites real places by name only
(Wadi Rum, Monument Valley, Canyonlands White Rim, Bryce, Arches). Add photos when they land; they do not change the numbers.

**Scale rule.** 1 unit = 1 m, hero = 3.6 m (about 2x a human). Landforms keep real-world metre sizes, so they read as monumental
against the hero. Only traversal details (ledges, passages, steps, boulder-hopping) are sized for the 3.6 m hero.

---------------------------------------------------------------------------------------------------

## 1. Critique -- what is wrong now

1. **Props, not geology.** The "basin ring" is ~15 free-standing barrel/block mesas on a flat floor. Real mesas are remnants of ONE
   retreating escarpment: they cluster near it, shrink with distance (mesa > butte > pinnacle > nothing), and are never evenly spaced.
2. **No slope-former / cliff-former alternation.** Each block is one vertical wall of one hue with a rounded lip. Real walls are
   stacked hard beds (cliff, ledge) over soft beds (steep slope), so the profile is a staircase, not a drum.
3. **No talus.** Every mesa base meets the floor in a sharp line. Every real cliff is skirted by a concave talus apron
   (30-36 deg at top, flattening to ~10 deg) covering 35-60% of its height. This single omission is most of the "pasted-on" look.
4. **Caprock inverted.** In `po_gate` smooth noise cones carry small rock "hats" on their summits. Caprock forms continuous
   benches that the slope hangs below; a hat on a cone is the opposite of that.
5. **Sand is a blanket.** Cream sand drapes every slope (even >30 deg) with no crest line, no slip face, no windward/leeward asymmetry,
   and no bedrock windows. Real sand collects in lee positions and basins; slopes >20 deg are bare rock or scree.
6. **Strata do not agree.** The same orange tiled texture is wrapped around every mesh, with no shared bed contacts and no
   hue change between beds. Ledges on one mesa sit at a different elevation from the next mesa 40 m away.
7. **Negative-space props are primitives.** The arch is a smooth extruded horseshoe tube standing alone on sand (a ~15 m pipe);
   hoodoos are constant-width poles; `po_enclosure_out` shows textured cubes and a flat slab lying on dunes.
8. **Uniform scatter.** Grey boulders and palms are evenly sprinkled regardless of source rock or drainage; palms are unrelated to water.
9. **Terrain read (hillshade).** The Po-Koro plateau sits in a smooth featureless dome ~450 m across; slopes show stair-step contour
   banding (quantisation); the interior is fine-grain noise with no drainage hierarchy (no trunk wash with tributaries, no fans);
   the NE crater-with-pond is geologically unmotivated. Coast cliff is a clean line with no talus, stacks, or notch.

## 2. Real structure to copy

**Reference mapping.** Canyonlands White Rim = the village plateau (a resistant bench with a cliff above and a drop below).
Monument Valley = mesa to butte to spire maturity gradient and red beds under pale caprock. Wadi Rum = vertical varnished walls rising
from flat sand, two-tone sand (pale + red), alcoves/tafoni. Arches/Devils Garden = parallel joint-bound fins with windows.
Bryce = hoodoo ranks fading from fin walls; banded pink/orange/cream. Slickrock + wash = ground between all of it.

**A. One stratigraphic column, used by EVERYTHING** (terrain shader and every rock mesh sample it by world height, tilt <= 3 deg
toward SSE so contacts are traceable). Heights are relative to the Po-Koro plateau top (P = 0). Re-fit P to the real heightmap
(currently ~30 m a.s.l.) before baking.

| Bed | Rel. height (m) | Thick (m) | Behaviour | Profile | Colour key |
|---|---|---|---|---|---|
| B0 coastal platform | -30..-22 | 8 | hard | vertical, wave notch | beach rock |
| B1 chocolate siltstone | -22..-12 | 10 | soft | 35-45 deg slope | dark brown |
| B2 buff sandstone | -12..0 | 12 | hard | cliff 80-90 deg; TOP = village bench | pale buff |
| B3 maroon mudstone | 0..14 | 14 | soft | 30-40 deg badland slope, gullied | maroon/purple |
| B4 russet sandstone | 14..32 | 18 | hard | cliff w/ 2-3 ledges | russet |
| B5 lilac-grey shale | 32..42 | 10 | soft | 30-35 deg slope, bleached | lilac-grey |
| B6 ochre sandstone | 42..54 | 12 | hard | cliff, alcoves at base | ochre-orange |
| B7 thin maroon | 54..62 | 8 | soft | steep slope / ledge | maroon |
| B8 CAPROCK | 62..80 | 18 | hardest, massive | sheer, rounded lip, cross-bedding, varnish | cream-buff |

Consequences: coast cliff (N, 30 m) exposes B0-B2 with the bench B2-top = plateau. Inland escarpment rises ~80 m above the plateau
in 3 cliff steps. Every mesa/butte is a remnant of B4-B8, so their caprock tops agree in elevation (+-3 m after dip).

**B. Erosion-maturity gradient** (replaces the ring): escarpment (continuous, notched by canyons) -> mesas (30-300 m away) ->
buttes (200-500 m) -> hoodoos/pinnacles (400-700 m) -> pediment with only low outliers and wash. Group in 2-4 clusters
separated by 150-400 m of open pediment. The Po-Koro "rock ring" is the escarpment itself curving around the bench, with the gate carved
at a canyon mouth, not a ring of free props.

**C. Landform anatomy rules**
- Cliff faces: vertical joints every 4-15 m, bedding-plane ledges every bed boundary, overhang undercut under every hard bed
  (5-15 deg), rounded caprock lip with spalled blocks, shell alcoves (tafoni) 6-25 m wide.
- Talus aprons beneath every cliff; boulders sit ON the apron, graded: largest blocks nearest source and at the toe.
- Fins: parallel +-10 deg, share one azimuth (NNE-SSW), windows only where the fin is thin (<= 6 m).
- Wadis: dendritic, sinuous, flat gravel floor, cut banks, braid bars; fed from canyon mouths; end in fans.
- Alluvial fans: cone from each canyon mouth, radial distributaries, fan head incised, finer/paler at toe.
- Dunes: wind from NW (315 deg). Windward slope 8-15 deg, sharp sinuous crest, slip face 32-34 deg facing SE; sand ramps on
  NW faces of cliffs, sand shadow (bare, wind-scoured) in the lee of mesas. One consistent vector for dunes, plumes, plant hummocks.
- Desert varnish: vertical dark streaks below ledges, drip lines, on caprock and B4/B6 faces; none on fresh breaks.
- Quarry (Bible): fresh-cut faces pale (#E2C9A0), planar, with chisel benches; the contrast with varnished natural faces IS the read.

## 3. Palette and lighting

Sand has TWO populations (breaks the single-cream look): pale reworked dune sand, and red-orange sand sheets near cliffs.

| Role | Lit | Mid | Shaded / note |
|---|---|---|---|
| B8 caprock | #DDBE92 | #B88F68 | shade #6F5560 |
| B6 ochre cliff | #C77F45 | #A65F3A | shade #5E4650 |
| B5 lilac-grey shale | #CDBBAD | #A8948C | shade #6A5A66 |
| B4 russet cliff | #B8603A | #93472E | shade #553846 |
| B3/B7 maroon mudstone | #8E4A42 | #6F3A3C | shade #45303A |
| B2 buff sandstone (bench) | #D3AE86 | #B08A66 | shade #6B5260 |
| B1 chocolate silt | #8A4E3A | #6A3E32 | shade #3F2E33 |
| Pale dune sand | #EBD6A8 | #D2B084 | ripple shadow #B38E66 |
| Red sand sheet | #CF8456 | #B06A44 | shade #7A4A46 |
| Scree / talus | #9A6A4C | #7C5A48 | dark fragments #3B2F2C |
| Desert pavement / hardpan | #8A6E58 | #6E5444 | cracks #4A3A32 |
| Wash gravel | #CDBBA0 | #B3A084 | wet #8E7C66 |
| Varnish streak | #2E2926 | blue-black #2A2D33 | |
| Quarried fresh cut | #E2C9A0 | | |
| Scrub / acacia | #8A8450 | #6E7A4A | dead wood #6B5B4B |
| Oasis palm | #6F8444 | #4F6A3A | trunk #8A7A62 |

Rules: shaded faces shift cooler/violet (hue rotation toward 280-300 deg), not just darker. Reflected-light bounce from sand onto
cliff bases is warm (#C9855A, ~15% of key). Sky horizon #D9E2E6, zenith #6F9CC8. Atmospheric perspective: mid-distance rock
shifts to #B88F9A, far to #A9B6CC.

Lighting mood: low raking light, golden-dry. Review-render default sun azimuth 250 deg (WSW), elevation 32 deg; hero shots at
elevation 20-35 deg. Warm key (#FFE2B8), cool fill (#8FB0D8). Soft contact AO at talus toe and under overhangs. Dust haze density low
(~0.0006) with warm tint near horizon. Noon (elev >60 deg) is allowed but must still show bed colour banding; reject if it flattens to orange.

## 4. Numeric targets (metres)

| Feature | Target |
|---|---|
| Coast cliff (N) | 25-35 m; 2-4 sea stacks 8-20 m within 60 m of shore; talus ramps; pocket beach |
| Main escarpment above plateau | 70-90 m, 3 cliff steps; canyon mouths every 120-250 m |
| Caprock thickness | 12-20 m (never < 8 m on anything named mesa) |
| Cliff-forming bed | 10-18 m; slope-forming bed 8-14 m; ledge benches 3-8 m wide |
| Mesa (outlier) | 40-80 m tall; top plan 60-250 m long; aspect 1.2-3:1; NEVER circular |
| Butte | 30-70 m tall; top 15-50 m; height >= width |
| Hoodoo / pinnacle | 8-25 m (rare hero 30); neck 2-5 m; cap 1.5x neck; base 1.5-2.5x neck; 2+ beds visible |
| Fin | 15-45 m tall; 3-8 m thick; 40-150 m long; gaps 5-12 m |
| Arch | span 8-30 m; rise 5-20 m; set in a fin >= 4 m thick; max 2 in region; 1 hero |
| Alcove | 6-25 m wide, 4-12 m deep, 8-25 m high; ~1 per 60-100 m of cliff |
| Slot canyon (optional) | 2-5 m wide, 20-40 m deep, 40-120 m long; max 2 |
| Talus apron | height 35-60% of cliff; length 1.2-2x height; 30-36 deg top to 10 deg toe |
| Wadi | trunk 12-30 m wide, tributaries 4-10 m; banks 1.5-4 m; floor 1-3 deg; min walkable width 8 m |
| Alluvial fan | radius 80-250 m; slope 2-6 deg; head incision 1-3 m |
| Dune | 3-15 m high; crest spacing 40-120 m; windward 8-15 deg; slip 32-34 deg |
| Village bench (Po-Koro) | keep ~30 m a.s.l. but break the smooth dome: lip with slumped blocks, 1-2 shallow washes (1-2 m deep), pavement patches, 2-3 low outliers (3-8 m), N edge = cliff top with 5-10 m setback rubble |
| Slope histogram in rock country | ~25% < 5 deg, ~20% 5-25, ~25% 25-40 (talus/slope beds), ~30% > 60 (cliffs) |
| Ground cover mix (basin) | sand <= 30% (dune field 15-25%), slickrock/bedrock 20-30%, pavement/hardpan 20-25%, wash gravel 8-12%, talus 15-20% |
| Boulders >= 1 m | talus 1 per ~150 m2; wash 1 per ~400 m2; open flat 1 per ~2000 m2, only within 1.5x cliff height of a source |
| Vegetation (stems/ha) | open ground 5-20 (cover 2-5%); wadi 150-300 clumped; seeps/oasis <= 2 groves of 5-20 palms (6-12 m); acacia 4-9 m, 3-12 per wadi ha; shrubs 1-4 m |
| Texel / detail | bed bands readable at 100 m; crack/pit detail at <= 20 m; no tiling repeat visible at 3 m x hero distance |

## 5. Six formation types to build (distinct silhouettes)

1. **Stepped escarpment wall (cuesta).** Long horizontal staircase: cliff-slope-cliff-slope-caprock, notched by canyon mouths, alcoves,
   talus skirt. Silhouette = long ruler line with deep V notches. Terrain-carved, rock mesh skins for overhangs.
2. **Tapered mesa / butte family** (>= 5 unique meshes + terrain-integrated variants). Flat caprock with rounded lip, shoulders where
   slope beds retreat, apron. Silhouette = anvil/trapezoid with ledge steps; elongated, never round. Orientation random +-30 deg off
   the fin azimuth.
3. **Hoodoo/pinnacle ranks.** Tapered stacks, cap-neck-base profile, 3-12 in an irregular file downslope of a fin or butte.
   Silhouette = candles/totems of different heights, leaning <= 3 deg.
4. **Fin wall with window/arch.** Thin slab, parallel set, vertical joints, one or two windows; the negative-space hero.
   Arch lintel flat-bottomed, with spalling, not a tube.
5. **Dune field + slickrock bench.** Asymmetric crested dunes meeting bare bench with polygon cracks, potholes, rippled sand tails
   in lee of rocks. Silhouette = sinuous crest lines, not mounds.
6. **Wadi with fan and seep grove.** Gravel channel with undercut banks, braid bars, acacia/shrub lines on banks, fan at mouth,
   occasional palm cluster at a seep. Silhouette = dark vegetation ribbon winding across pale ground.

Support kits (not counted above): block spalls (angular, sized 0.5-3 m, 4-6 variants), varnish decal set, red-sand patches,
dead wood, rock-shelter overhang pieces, quarry cut-face set.

## 6. REJECT criteria (any one = reject the render)

R1. **Primitive mesa**: any named mesa/butte reading as box/barrel/cylinder, a single hue, or < 3 distinguishable beds with ledges.
R2. **No talus**: > 30% of any cliff base perimeter visible as a hard line against flat floor without apron/rubble.
R3. **Ring/line placement**: >= 4 mesas/hoodoos in an arc, circle, or evenly spaced row (spacing deviation < 25%); or the Po-Koro approach
    still framed by free props rather than escarpment.
R4. **Clones**: the same mesh at the same orientation twice in one view within 200 m, or the same silhouette >= 3 times in one view.
R5. **Cone-with-hat**: caprock sitting on a pointed summit; caprock narrower than the bed under it; any perched block without a bench.
R6. **Strata disagreement**: adjacent mesas whose caprock-base contacts differ > 3 m after dip, or adjacent same-bed colour mismatch,
    or fewer than 4 distinct bed hues in a wall shot.
R7. **Sand blanket**: sand on > 40% of visible ground in basin views, any sand on slopes > 25 deg except a wind ramp, dunes without a
    slip face, a single cream colour with no red/pale split, or sand/rock transition blended with no bedrock windows.
R8. **Smooth bowl**: any smooth surface > 150 m across with slope variance < 1 deg other than the designated bench AND the bench
    lacking washes/pavement/lip; visible contour stair-stepping on slopes; unexplained craters/ponds.
R9. **Tube arch / pole hoodoo / floating slab**: arch with uniform round cross-section or freestanding on sand; hoodoo of constant
    width or without cap/taper; any slab/cube lying on terrain without embedding >= 1/3 of its thickness; visible seams or flat polygon
    bottoms.
R10. **Uniform scatter**: boulders/palms evenly distributed; rocks > 1.5x cliff height from any source; palms away from wadi/seep.
R11. **Light failure**: shaded faces merely darkened (no cool shift); no bounce; flat orange at noon; no atmospheric perspective on
    anything > 300 m.
R12. **Skyline**: basin panorama with < 3 depth layers or a horizon that is one flat-topped height.
R13. **Scale**: texture crack/bed detail visibly tiled, or cliff detail at hero scale (e.g. cracks 3.6 m wide on a 60 m wall) that makes
    80 m cliffs read as 8 m.
R14. **Traversal**: wadi/passage narrower than 8 m on the main route, or Po-Ga / Po-Onu corridors blocked by new geology.

Required review shots (Bible acceptance): overhead village ring, head-gate approach, quarry panorama, ground-level canyon,
dune horizon, dock. Add: one 1 km escarpment profile shot and one ground shot looking along a wadi at 20-deg sun.

## 7. Build order (art-director recommendation)

1. Terrain pass: impose the stratigraphic column on the heightmap (hard beds cliff, soft beds slope), add drainage hierarchy and fans,
   remove quantisation banding. Mesas that merge into terrain are terrain.
2. World-height strata shader shared by terrain + rock meshes (technical-artist implements; art-director signs off the column).
3. Rock kits (mesa shoulders, fins, hoodoos, spalls) then talus/scatter driven by distance-to-source and slope.
4. Dunes (wind vector) and vegetation masks (wadi/seep) last.
