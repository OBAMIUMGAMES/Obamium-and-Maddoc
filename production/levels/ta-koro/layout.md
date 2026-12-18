# Ta-Koro: Layout Specification (rebuild)

Status: Draft v1, level-designer. Owner: level-design. Consumers: environment artist (modular kit and placement code), gameplay-programmer (colliders), audio.
Scope: the walled village on the island rock, the bridge, and the bridgehead on the shore. The lake, the shore terrain and the global lighting are out of scope.

| Field | Value |
|---|---|
| Level | Ta-Koro, the fortified fire village (Ta-Wahi) |
| Theme | A volcanic basalt citadel built on its own lava rock. It is a working village inside a fortress, and its fire is both a threat and a source of pride. |
| Est. play time | Critical path: 4-6 min walking, 10-15 min with encounters. Full exploration (ramparts circuit, amphitheatre, pockets): 20-25 min. |
| Units / axes | Metres, +Y up, world +Z = south |
| Budget | LOD0 <= 45,000 tris, <= 24 draws, <= 6 MB textures. This plan: 42,350 tris, 11 materials (11 draws), about 4.4 MB with GPU-compressed textures (see section 8). |

---

## 0. Frame, conventions and key heights

### 0.1 Local frame
- `a = (0.97, 0.25)` (long axis, u). `b = (-0.25, 0.97)` (across, v). Site centre `C = (858.4, 103.6)`.
- World from local: `x = 858.4 + 0.97*u - 0.25*v`, `z = 103.6 + 0.25*u + 0.97*v`.
- The bridge direction `g = (0.25, -0.97)` is exactly `-b` (g.a = 0 and g.b = -1.003), so **the bridge leaves along -v on the short axis**.
- **Gate point**, where g leaves the usable ellipse (semi-axes 90 x 75): **(u, v) = (0, -75)**, world (877.15, 30.85).
- "Front" means -v (gate side, world NNE). "Rear" means +v (sanctum side, world SSW). "East" means +u (world ESE). "West" means -u (world WNW).
- **Mirror switch `U_SIGN`, default +1.** The owner's top render puts the amphitheatre on the right of an entering player, which is world west under this frame. The owner's text says "EAST amphitheatre". This doc follows the text and puts the amphitheatre at +u. If the owner meant the render, set `U_SIGN = -1` and negate every u in this document. Nothing else changes. See CONCERNS.

### 0.2 Height datums (world y)
| Datum | y | Above plateau |
|---|---|---|
| Lava surface | 5.0 | -9.0 |
| L0 Lower ward deck (plateau) | 14.0 | 0 |
| T1 Middle ward (Fire ward) deck | 17.0 | +3.0 |
| T2 Upper ward (Sanctum ward) deck | 20.5 | +6.5 |
| Rampart walk (curtain and towers) | 22.0 | +8.0 |
| Sanctum podium / porch | 23.0 | +9.0 |
| Watchtower merlon tops | 33.0 | +19.0 |
| Gate bastion merlon tops | 35.0 | +21.0 |
| Sanctum gatehouse roof parapet | 36.0 | +22.0 |
| Donjon crown merlons / fire crown flame tip | 57.5 / ~60 | +43.5 / +46 |
| Rear crags (natural) | 58 and 50 | n/a |

### 0.3 Global walkability rules (apply everywhere)
- **Clearance class D (Dreadnought):** clear width >= 4.0 m on flats, >= 4.5 m on ramps and walls; clear height >= 7.0 m under any lintel, arch or slab. This satisfies both the 6 m doorway rule and 5.2 m + 1.6 m head clearance. **Clearance class T (Toaku / Super Tahu):** width >= 2.4 m, height >= 5.5 m.
- Every stair collider is a ramp (`box` with `rise`) with grade <= 0.50. All class-D stairs have grade <= 0.45.
- **No snag gaps.** Any gap between two solids, or between a solid and a terrace edge, is either >= 4.0 m (class D lane) or closed to 0. Where a terrace meets the curtain at an acute angle, the wedge is filled solid to the terrace height until the gap reaches 4 m ("wedge infill" rule).
- Every terrace edge that is not a stair mouth gets a visible 1.2 m parapet plus an invisible `rail`. The rampart walk gets a `rail` on both edges. The bridge deck gets a `rail` on both edges. Falls are only possible where the design says so (none on the critical path).
- Lava (y 5) is only reachable by falling off the outside cliffs, which the rails prevent. Every on-plateau lava surface (wells, channels, alcove basin) sits inside an obstacle prism. **Walkable stone is never orange. Lava is never walkable.**

---

## 1. Purpose, emotional arc, visual direction

### 1.1 Lore purpose (covering for narrative-director; no new story facts)
Ta-Koro is the Ta-Matoran's answer to a hostile world. They built a fortress on a rock in a lake of fire, reachable by one bridge. Inside the walls it is warm, crowded and proud: Kolhii in the amphitheatre, smiths at the open forge, the Guard on the walls. The whole village climbs toward the forge-temple of Turaga Vakama, the Mask Maker, at its highest, rearmost point. The architecture says three things in order: *keep out*, *come in and be warm*, and *look up*.

### 1.2 Emotional arc
| Stage | Space | Intended feeling |
|---|---|---|
| Threshold | Bridgehead and bridge | Exposure and awe: lava below, heat shimmer, the donjon on the skyline, the walls growing |
| Trial | Gate and gate court | Pressure: you are watched from bastions, and the gate funnels you |
| Welcome | Gate street and fire plaza | Relief and warmth: villagers, braziers, lit windows, a central fire |
| Play / pride | Amphitheatre, forge, ramparts | Curiosity and ownership: optional, rewarding, views over the lake |
| Ascent | Processional stair and forecourt | Reverence building to confrontation: banners, drums, the donjon filling the view |
| Climax | Sanctum portal | Arrival: a glowing forge mouth framed by the tallest structure on the island |

### 1.3 Visual direction targets (covering for art-director)
Anchors:
- **MNOG frame.** Charcoal masonry massed in horizontal bands. Warm yellow round-topped windows. One glowing doorway on the central axis. Braziers in front. A white domed roundhouse at the side.
- **Mask of Light courtyard.** Blocky ashlar walls, deep crenellations, square towers over an open paved court.
- **Owner model.** Oval curtain with round towers, an arched bridge, terraced interior, and a donjon between two crags.

- **Shape language.** Heavy, grounded and stepped. Walls are battered (faces lean back 6-8 deg). Towers are round drums with a slight base flare. Arches are semicircular. Massing uses horizontal string-courses and stepped setbacks, and roofs are domes or flat. **There are no spikes, points, spires or pointed arches anywhere.** The rhythm of merlons and crenels supplies the "teeth". Not every block is a uniform cube: every building has either a batter, a step-back or a curved plan.
- **Hierarchy of masses.** 1) The donjon (the only vertical over 25 m). 2) The two gate bastions. 3) Eight watchtowers. 4) The sanctum gatehouse. 5) The amphitheatre bowl. 6) Dwellings, which stay low (<= 8 m) so the skyline reads cleanly.
- **Colour temperature.** Stone is cool-neutral dark: masonry #3b3431, wall shadow #2a2523, basalt #222124 with faint blue-grey highlights, paving #4a413b. All warm light comes from *sources* (lava from below, braziers, windows, the forge mouth), never from the stone's albedo. Lava ramps from core #ffd36a through #ff7a1a to edge #c4361a, with crust #2b1510. Windows are #ffb347 emissive. Banners use only crimson #8b1a1a, dark red #5a0f0f and burnt orange #c4501a. No shiny metal: iron is matte #2e2a28, bronze is dull #5c3d24, roughness >= 0.7.
- **Bloom.** Restrained. Only lava cores, flame cards and window cards exceed the bloom threshold. Stone never blooms.
- **Landmarks** (each visible from at least two districts): the donjon and fire crown; the twin rear crags; the gate bastions; the plaza hearth (seen from the ramparts); the amphitheatre bowl; five lavafalls (two visible from the bridge).

---

## 2. District plan (local u, v)

### 2.1 Overview diagram (not to scale; +v up = rear; gate at bottom)

```
                         crag W (-40,98)            crag E (40,98)
                  T7 o------[ DONJON (0,67) ]------o T8          <- rear curtain; walk tunnels through donjon base
                 /     RS-3  [sanctum gatehouse]  RS-4  \
           T5 o   NW pocket   podium y23 / stair   NE pocket  o T6
             /  K3  LF2      |  FORECOURT (T2)  |  LF1 FORGE   \
            | R3  RS-W   K2  |   y 20.5, 56x31  |  K1           |
            |                 \___ processional stair ___/  .------.  |
      T3 o  | R4  O2   H3 [ST4]   court   (AMPHITHEATRE)  o T4
   LF3 ~~   | SW-stair  O1     ( FIRE PLAZA )  ramp (52,6)   ~~ LF4
            | ST3         T1 y17  (0,-10) r17  arena y14       |
             \  R1    ST2 \___ MAIN STAIR ___/ ST1  east yard  /
          T1 o   R2   K4   H1  | GATE  |  H2   K5    RS-E   o T2
                  RS-1 ======= | STREET| ======= RS-2
                          B-W o[ GATEHOUSE ]o B-E
                                    ||   bridge (-v)
```

### 2.2 Districts and terraces

All decks are level polygon floors. The terrain under L0 is already at y 14. Lay a paving overlay polygon at y 14.02 so the 3 m heightfield never shows through.

**L0 Lower ward (Gate ward, West quarter, east yard, rear pockets)** at y 14.0 (+0)
- Outline: the curtain inner-face ellipse (semi-axes 83 x 68, centre 0,0) minus T1, T2 and the sanctum block.
- Sub-areas:
  - Gate court: u -14..14, v -65..-54.
  - Gate street: u -7..7, v -54..-36.
  - SW / West quarter: u -78..-40, v -55..32.
  - East yard: u 40..76, v -42..-14. Open fight space, about 30 x 25.
  - East lane: between T1 and the curtain at u 74..83, v -12..24. Width >= 4.9 m.
  - NE pocket: u 42..64, v 28..58.
  - NW pocket: u -64..-42, v 28..58.

**T1 Middle ward (Fire ward)** at y 17.0 (+3.0)
- Polygon (CCW): (-40,-28) (40,-28) (54,-18) (70,-12) (78,4) (74,20) (58,28) (40,28) (30,19) (-30,19) (-40,28) (-48,28) (-58,10) (-54,-14).
- Retaining wall 3.0 m everywhere it meets L0. Batter 1:8. 1.2 m parapet on top, except at stair mouths.
- The amphitheatre bowl is cut out of T1. Its outer oval is centred (52,6) with semi-axes 23 x 19 (section 5.7).
- Contents: fire plaza, O1, O2, H3, ST4, the amphitheatre promenade, and the processional court (u -7..7, v 7..10).

**T2 Upper ward (Sanctum ward)** at y 20.5 (+6.5)
- Polygon (CCW): (-30,19) (30,19) (40,28) (42,48) (36,61.3), then along the curtain inner face through (24,65.1) (0,68) (-24,65.1) to (-36,61.3), then (-42,48) (-40,28).
- Retaining wall 3.5 m where T2 meets T1: the front edge v 19 and the short diagonals to (+-40,28). Retaining wall 6.5 m where it meets L0: the side edges v 28..61 facing the NE/NW pockets. Wedge infill at both rear corners where the T2 edge meets the curtain.
- Contents: the **sanctum forecourt**, a clear area of u -31.5..31.5 x v 19..50. A 30 m disc centred (0,35) fits with margin. Kiln houses K1 and K2 stand flush against the side parapets. Also the podium stair, the sanctum gatehouse and the donjon.

**Sanctum podium** at y 23.0 (+9.0)
- Box u -16..16, v 55.5..60, with the porch in front of the gatehouse face at v 60.
- Retaining wall 2.5 m above T2.

### 2.3 Stairs and ramps (all colliders are `box` + `rise`)

| ID | Connects | Start (u,v) @ y | End (u,v) @ y | Width | Rise | Run | Grade | Class |
|---|---|---|---|---|---|---|---|---|
| MS Main stair | L0 street -> T1 plaza | (0,-36) @14 | (0,-28) @17 | 16 | 3.0 | 8.0 | 0.375 | D (critical) |
| PS Processional stair | T1 court -> T2 forecourt | (0,10) @17 | (0,19) @20.5 | 14 | 3.5 | 9.0 | 0.39 | D (critical) |
| PD Podium stair | T2 -> podium | (0,50) @20.5 | (0,55.5) @23 | 12 | 2.5 | 5.5 | 0.45 | D (critical) |
| AR Arena ramp | T1 -> arena floor | (29,6) @17 | (38,6) @14 | 5.0 | -3.0 | 9.0 | 0.33 | D |
| AS Arena south cut | arena floor <-> L0 east yard | (52,-4) @14 | (52,-19.4) @14 | 7.0 | 0 | flat | 0 | D (open-air cut, no lintel) |
| SW Switchback (2 flights + landing) | L0 West -> T1 | box u -67..-56, v -10..-2; flight 1 (-66,-9)->(-66,-5.5) rising +v, landing 3.5 x 3.5, flight 2 (-62,-4)->(-57,-4) rising +u, top at T1 edge (-55.3,-4) | | 3.5 | 1.5 + 1.5 | 3.5 each | 0.43 | T only |
| RS-1 Rampart W-front | L0 -> walk | (-43.9,-55.1) @14 | (-28,-63) @22, landing along the stair's line onto the walk at (-23.1,-65.5), 9 m short of bastion B-W | 5.0 | 8.0 | 17.8 | 0.45 | D |
| RS-2 Rampart E-front | L0 -> walk | (43.9,-55.1) @14 | (28,-63) @22, landing (23.1,-65.5) | 5.0 | 8.0 | 17.8 | 0.45 | D |
| RS-3 Rampart NW-rear | T2 -> walk | (-24.5,62.5) @20.5 | (-21,63.2) @22 along the inner face (centreline 2.5 m inside it), landing onto the walk; 5 m clear of the sanctum gatehouse | 5.0 | 1.5 | 3.6 | 0.42 | D |
| RS-4 Rampart NE-rear | T2 -> walk | (24.5,62.5) @20.5 | (21,63.2) @22 | 5.0 | 1.5 | 3.6 | 0.42 | D |
| RS-W West narrow | L0 West -> walk | (-77.4,-3.7) @14 | (-80.5,12) @22, landing on the walk at (-81.2,15.3), between T3 and T5 | 3.5 | 8.0 | 16.0 | 0.50 | T only |
| RS-E East narrow | L0 east yard -> walk | (61,-45) @14 | (72.7,-30) @22 | 3.5 | 8.0 | 19.1 | 0.42 | T only |
| AA Amphitheatre aisles (x4) | arena floor -> promenade | radial at 45/135/225/315 deg of the bowl | | 2.4 | 3.0 | 6.0 | 0.50 | T only |

Notes:
- Stairs that run along the wall (RS-1, RS-2, RS-W, RS-E) hug the curtain inner face. Their outer long side is closed by the wall (0 gap), and their open side gets a 1.2 m parapet plus a `rail`.
- RS-1 and RS-2 land on the walk 9 m short of the bastions, and the walk carries on into each bastion's gallery by its opening on the wall's line. (Build note: they first landed inside the bastions' drums, against the gallery walls, and the walk check held every body there. A tower's gallery is open only along the wall's line, and RS-W's first landing had the same fault at T5.)
- The visual treads are 0.30-0.375 m risers drawn on the ramp mesh (one textured slab with stepped silhouette cheeks). They are not separate colliders.

---

## 3. Curtain wall, towers, gate

### 3.1 Curtain
- **Centre-line:** ellipse semi-axes **86 (u) x 71 (v)**, i.e. 172 x 142 m. Parametric point at angle th: `(86 cos th, 71 sin th)`. The gate is at th = -90 deg. Perimeter is about 494 m.
- **Section:** 6.0 m thick on top. Faces at +-3 m from the centre-line, so the inner face is ellipse 83 x 68 and the outer face is 89 x 74. The outer face sits inside the usable plateau edge (90 x 75) everywhere. The basalt cliff ring wraps the outer 1 m strip and the cliff (section 3.5).
- **Battered plinth** on the outer face: from y 14 to y 17 it flares 0.8 m outward. String-course at y 17. Inner face is plain with a string-course at y 21.
- **Height to walk:** 8.0 m (walk deck y 22.0). Seen from the lake the walls are 17 m above the lava.
- **Walk:** 5.0 m clear (outer parapet 1.0 m thick + walk 5.0 m = 6.0 m). Inner edge has a 0.4 m kerb and a `rail`. Collider: path span width 5.0 with `rail`. **Dreadnought can walk the entire circuit.** He enters via RS-1, RS-2, RS-3 or RS-4. Tower galleries and the donjon tunnel are 5 m wide and 7.5 m clear.
- **Parapet and merlons:** the breastwork is 1.4 m above the walk. Merlons rise from there to **3.0 m above the walk** (y 25.0). Merlon 2.0 m wide x 1.0 m deep; crenel 1.5 m. **Rhythm is 3.5 m**, so there are 3 merlons per 10.5 m segment. Merlon tops are flat with a 0.15 m chamfer. Not pointed.
- **Arrow slits:** one in every second merlon, i.e. **every 7.0 m**. Each is a 0.35 x 1.4 m inset (0.2 m deep, 4 tris, dark trim UV). Also a lower row in the outer wall face at y 18.5, every 10.5 m, 0.35 x 1.8 m.
- **Torch niches:** on the inner face at y 16.5, every ~25 m (20 niches). Each is a 0.9 x 1.6 m round-topped recess with a flame card.
- **Segments:** the module `curtain_wall_seg` is 10.5 m nominal and stretches 9.5-11.5 m to fit the chords between towers. **36 segments.**
- The rear curtain between T7 and T8 runs into the donjon. The walk passes **through** the donjon base in a 5 m wide x 7.5 m high tunnel at v 68.5..73.5 (section 5.10).

### 3.2 Watchtowers (8, model `watchtower`)
| ID | th | Centre (u,v) | Notes |
|---|---|---|---|
| T1 | -128 | (-52.9,-55.9) | front-west; seen from the bridge |
| T2 | -52 | (52.9,-55.9) | front-east; seen from the bridge |
| T3 | -168 | (-84.1,-14.8) | west; LF3 pours 10 m south of it |
| T4 | -12 | (84.1,-14.8) | east |
| T5 | 152 | (-75.9,33.3) | west-rear |
| T6 | 28 | (75.9,33.3) | east-rear, behind the amphitheatre |
| T7 | 112 | (-32.2,65.8) | rear, flanks the donjon (with crag W behind) |
| T8 | 68 | (32.2,65.8) | rear, flanks the donjon (with crag E behind) |

- **Diameter 10 m** at the walk, flaring to 11.2 m at the plateau (batter). 14-sided drum. Projects about 2 m beyond each face of the curtain.
- **Storeys:**
  - Solid drum from y 14 to 22.
  - **Gallery storey** from y 22 to 29.5: open disc deck at y 22, r 4.2. Two arched openings 5.0 w x 7.5 h on the wall line carry the walk through. Four lit windows (1.0 x 2.2, round-topped) at y 25.5 face lake, town and the two flanks.
  - Roof slab y 29.5-30.3. Top parapet 1.4 m. 8 merlons to **y 33.0**.
- **Not walkable:** roofs. There is no stair; the roof collider is a cylinder obstacle band y 29.5-33.
- **Slits:** 4 per tower in the solid drum at y 18.
- **Banners:** one per tower on the town-facing side (section 5.13).

### 3.3 Gate bastions (2, model `gate_bastion`)
- **Centres (+-12.5, -72), diameter 14 m.** 16-sided. They project 7 m beyond the curtain outer face toward the bridge. Inner surfaces are 11 m apart at v -72, forming a funnel onto the bridge apron.
- Solid from y 14 to 22.
- Gallery deck at y 22, r 6.2 (class D). Two walk openings 8.1 m wide, centred 14.4 degrees inward of the wall's line, plus a 5 m wide **lookout opening** facing the bridge. The bastions stand 1.75 m out of the curtain's line, so the curtain walk reaches each one 25 degrees inward. Each side opening takes one bastion's curtain walk (its 4.6 m width plus 0.6 m each side) and the other bastion's gate walk (5 m). One model serves both bastions, so the two openings mirror each other (`kit_koro_ta.bastion_openings`). Build note: 5 m openings on the wall's line left 1.6 m where they met the walk, and the walk check stopped Toaku and Dreadnought there.
- Roof y 31. Parapet and 10 merlons to **y 35.0**.
- Lit windows: 3 per bastion (2 toward the bridge, 1 toward town) at y 26.
- Banners: one great banner each on the bridge face (section 5.13).

### 3.4 Gatehouse (1, model `gatehouse`)
- Block u -5..5, v -77..-65. It projects 3 m forward of the curtain between the bastions, and its masonry merges into them.
- **Passage:** 8.0 m clear wide (u -4..4) x **7.5 m clear high**. Segmental arch springing at y 19.5, crown at y 21.5, lintel slab 0.5 m. The walk continues over it at y 22.
- Passage floor is level at y 14.0 and 12 m deep (v -77..-65).
- Gate leaves are dark bronze-timber, shown **open** and folded flat into 0.6 m wall recesses. A raised portcullis sits in a slot, as a visual only.
- Outer parapet over the gate is raised to 2.5 m above the walk to carry the gate banner. Two torch niches flank the arch on each face.

### 3.5 Foundations (no floating geometry)
- `basalt_cliff_ring` is one procedural mesh. It runs from the rock outline at lava (ellipse 99 x 84, y 4.0, i.e. 1 m below the lava surface) up to the plateau edge (90 x 75, y 14.0). Faces are made of vertical hexagonal-column facets, 4-7 m wide, with flat-topped column heads. The top lip tucks 0.5 m under the curtain plinth, so there is never a visible seam or a gap.
- `basalt_column_cluster` (12) are buttress clusters under: T1-T8 (8), B-W, B-E (2), the donjon (1) and the bridge rock abutment (1). Each is a column bundle from y 4 up to the base of the piece above, tucked 0.3 m into it.
- **Build note (2026-12-18).** The rock's bank is the island's terrain (`01_terrain.py`), not a cliff mesh. The ring's column tiers and the 12 column clusters were built and left out: with their tops fixed in the plan they sank under the bank (which is only 0.2-1 m under the plateau 5-8 m out from the wall) and showed only their points, as dark spikes; raised to stand proud of the bank, their diamond sides cut into the slope as a ring of teeth. `cliff` now holds only the dark rock bed of each chute (LF1-LF5). The rear crags stand.
- `lava_crust_skirt` is a 3-6 m wide ring of dark cooled crust at y 5.02. It follows the cliff foot and each bridge pier footing, so the cliff visibly sits *in* the lava.
- **Rear crags (2, `basalt_crag`)** stand at (-40,98) and (40,98), in the lava 20 m behind the curtain. Footprints are about 14 x 10 m, tapering to about 8 x 6 m. Heights are y 58 (W) and y 50 (E). They are flat- or bevel-topped column bundles, not points. Each has its own crust skirt.

---

## 4. Bridge

| Item | Spec |
|---|---|
| Alignment | Along -v on u = 0, from the gate apron (v -79) to the shore abutment (v -150). Length about 71 m. World: gate apron (877.9, 26.9), shore end (895.9, -41.9). |
| Deck | **Level at y 14.0.** 10.0 m clear between parapets, 11.2 m overall. Collider: path span width 10.0 with `rail` on both edges. |
| Parapet | 1.2 m high, 0.6 m thick, with a flat coping. A pilaster above each pier carries a brazier (4 braziers). |
| Rock abutment | v -79..-86. Solid masonry from y 4 to deck, built against the cliff over a basalt column cluster. |
| Arches | **5 round arches, 10.0 m clear span each**, semicircular (r 5.0). Springing at y 6.0, intrados crown y 11.0, 3.0 m of spandrel and deck slab above the crown. Arch rings are 0.9 m voussoir bands in a darker trim tone. Arch k (k = 0..4) spans v = -86 - 13.5k to -96 - 13.5k. |
| Piers | **4 piers, 3.5 m (along v) x 12.0 m (across)**, with semicircular cutwater ends (r 1.75) on both lake faces. Footing plinth y 4.0-6.0, 0.5 m wider all round, with a crust skirt. Pier centres at v = -97.75, -111.25, -124.75, -138.25. |
| Shore abutment | v -150..-156. Joins the bridgehead fort's gate floor at y 14.0. **If the real shore grade at v -150 is not 14.0 +- 0.3**, add a final ramp of grade <= 0.10, or move the abutment and drop or add one arch (13.5 m bay). See CONCERNS. |
| Gate join | The deck runs straight into the apron between the bastion fronts (v -79..-77, widening 10 -> 11 m), then into the 8 m passage. The parapets die into the bastion plinths with 0 gap. |
| Bridgehead fort (shore) | Gate arch 8 m w x 7.5 m h, flanked by two squat round towers (dia 8 m, merlons to y +11 above the deck). 6 m deep. Its floor is level with the deck. Banner over the arch. Two braziers. |
| Winch house (shore) | 10 x 8 m, 6 m high, flat roof with parapet. **Closed door** 2.4 x 3.4 m. Not enterable. Stands to the west of the fort, off the deck line, 4+ m clear of the route. |
| Sight | From the shore end, the donjon top third shows above the gatehouse merlons (section 7.2). |

---

## 5. Buildings, sanctum, plaza, amphitheatre, forge, banners

Rules for all buildings:
- Dwellings are **closed**. The door is a 0.25 m recessed bronze-timber panel inside a stone frame. Collider: the building's full footprint prism, so doors can't be entered.
- Every building sits on a 0.3 m plinth, flush with its deck, so there is no float.
- Windows are emissive cards inset 0.15 m into round-topped frames.
- Scale reference: Matoran-scale doors and windows (built by 1.75 m villagers), Toa-scale masses. Toaku (3.6 m) stands about head-height with a dwelling's eaves.

### 5.1 Building types
| Type (model) | Footprint | Height | Door (closed) | Windows (lit) | Form |
|---|---|---|---|---|---|
| Roundhouse `roundhouse` | dia 9 m | Wall 4.5 m. Dome to 7.5 m, flattened, with a 1.2 m dia flat smoke-cap | 2.2 x 3.2 m, 1 | 3 (1.0 x 1.6) | 12-sided drum, two banding courses, low dome (MNOG white-dome motif, rendered in pale ash-grey stucco #8a817a) |
| Kiln house `kiln_house` | 10 x 8 m | 3 stepped tiers: 4.0 / 6.0 / 7.5 m | 2.2 x 3.2 m, 1 | 4 | Stepped battered blocks plus a squat 2 m flat-topped kiln stack with a faint glow card |
| Octagon court house `octagon_house` | 14 m across flats | 5.0 m, parapet to 5.8 m | 2.4 x 3.4 m, 2 (opposite faces) | 6 outward | Octagonal ring with an open inner court (5 m wide) visible from the ramparts. Not entered; court collider is solid at roof height. |
| Twin-bay hall `twin_bay_hall` | 16 x 9 m | 7.0 m (two barrel-vault bays, 3.5 m eaves) | 2.6 x 3.8 m, 2 (one per bay) | 4 (2 per bay, gable ends) | Two parallel vaults with a central buttress; gable ends face the street |
| Storehouse `storehouse` | 8 x 6 m | 4.0 m, parapet 4.6 m | 2.4 x 3.0 m, 1 | 1 | Flat roof, battered walls, usually built flush against a retaining wall |

### 5.2 Placement (centre (u,v), deck, facing = door direction)
| ID | Type | Centre | Deck | Door faces | Notes |
|---|---|---|---|---|---|
| R1 | roundhouse | (-60,-36) | L0 | +u (to SW lane) | |
| R2 | roundhouse | (-48,-46) | L0 | +u | 6.5 m from RS-1 bottom |
| R3 | roundhouse | (-64,24) | L0 | +u | West quarter |
| R4 | roundhouse | (-71,8) | L0 | +u | West quarter |
| K1 | kiln_house | (36.5,38), long axis v | T2 | -u (forecourt) | Flush to T2 east parapet |
| K2 | kiln_house | (-36.5,38), long axis v | T2 | +u | Flush to T2 west parapet |
| K3 | kiln_house | (-50,38) | L0 NW pocket | -v | |
| K4 | kiln_house | (-34,-44) | L0 SW | +u | |
| K5 | kiln_house | (34,-44) | L0 SE | -u | |
| O1 | octagon_house | (-34,-12) | T1 | +u (plaza) | 10 m from the plaza edge |
| O2 | octagon_house | (-40,8) | T1 | +u | |
| H1 | twin_bay_hall | (-15.5,-45), long axis v | L0 street | +u (street) | Street frontage u -11 |
| H2 | twin_bay_hall | (15.5,-45), long axis v | L0 street | -u | Street frontage u 11 |
| H3 | twin_bay_hall | (-20,14.5), long axis u | T1 | -v (plaza) | Flush to T2 front retaining wall |
| ST1 | storehouse | (28,-31) | L0 | -v | Flush to T1 front retaining wall |
| ST2 | storehouse | (-28,-31) | L0 | -v | Flush to T1 front retaining wall |
| ST3 | storehouse | (-60,-18) | L0 | +u | |
| ST4 | storehouse | (17,16) | T1 | -v | Flush to T2 front retaining wall |

Totals: roundhouse 4, kiln_house 5, octagon_house 2, twin_bay_hall 3, storehouse 4. That is 18 dwellings and stores, plus the forge, sanctum gatehouse and donjon. Placement code tolerance is +-1 m, and it must re-check the snag-gap rule (section 0.3) after any nudge.

### 5.3 Gate court and gate street
- **Gate court:** u -14..14, v -65..-54 (28 x 11, at y 14). 4 braziers at (+-10,-62) and (+-10,-56). Respawn point at (0,-59).
- **Gate street:** u -7..7, v -54..-36 (14 x 18). Flanked by H1 and H2, whose fronts stand 4 m back from the street edge. 2 braziers at (+-6,-38) at the foot of MS. Torch niches on H1 and H2 (2 each).
- **Axis rule:** u = 0 stays clear of any prop taller than 1.0 m from the gate to the podium. The only exception is the plaza hearth (section 5.4).

### 5.4 Fire plaza (T1, y 17)
- **Centre (0,-10). Diameter 34 m (r 17).** Paving in three concentric rings with a darker ring at r 15.
- **Central hearth `plaza_hearth`:** round 2-step plinth, dia 8 m, 1.0 m high. Fire bowl dia 6 m. Flame cards reach about y 22.5. Collider: obstacle circle r 4.2, band y 17-20.
- **Brazier ring:** **12 braziers at r 14**, every 30 deg, with a 6.2 m clear gap between them (class D). Bowl dia 1.6 m on a 1.8 m pedestal (top y 19.2). Collider: circle r 0.8.
- **Banners:** 4 pole banners at r 16.5 on the diagonals (45/135/225/315 deg).
- MS lands on the plaza's south edge (v -28 ~ -27). The processional court leaves from the north edge (v 7).
- Fight space: an annulus r 4.2..17, about 850 m^2.

### 5.5 Processional court and stair
- Court: u -7..7, v 7..10 at y 17. Two brazier pylons at (+-8.5, 9): 2 x 2 x 3.5 m squat pylons topped with bowls, each with a banner.
- Stair PS: 14 m wide, v 10 -> 19, rises 3.5 m (section 2.3). Cheek walls are 1.2 m parapets. The stair mouth top is framed by two 4 m pylons at (+-8, 19.5).

### 5.6 Sanctum forecourt (T2, y 20.5)
- **Clear fight area:** u -31.5..31.5, v 19..50 (63 x 31). Guaranteed 30 m disc at (0,35).
- **Braziers:** 6, at (+-14, 26), (+-24, 38), (+-12, 48). All at |u| >= 10, so the axis stays clear.
- **Edges:** K1 and K2 flush on the sides. Parapets on the 6.5 m drops to the NE/NW pockets.
- **Banners:** 2 on K1/K2 facades.
- **Dreadnought arena:** the whole area is class D. No pillars inside the 30 m disc.

### 5.7 Amphitheatre / Kolhii field (cut into T1 east)
- **Centre (52,6).**
- **Arena floor:** oval 28 x 20 (semi 14 x 10) at **y 14.0**, sunk 3 m below T1. Kolhii markings are flat inlays (no geometry): a centre ring, plus two goal circles dia 3 m at (38+3, 6) and (66-3, 6).
- **Seating:** 3 tiers, each 1.0 m rise x 2.0 m deep, on concentric ovals semi (16,12), (18,14), (20,16). Risers are 1.0 m > the 0.6 m step-up, so tiers can't be climbed; they are box colliders.
- **Top promenade:** y 17, from oval (20,16) to the outer oval (23,19), flush with the T1 deck. Parapet 1.2 m on the outer rim where it faces the L0 east lane and east yard.
- **Entrances:**
  - **AR west ramp** from the plaza side (5 m, grade 0.33).
  - **AS south cut** to the east yard: 7 m wide, flat at y 14, open-air with 3 m cut walls.
  - **4 aisles**, class T.
- Props: 4 braziers on the promenade at the cardinal points; 4 banners on poles.

### 5.8 Open forge (L0 NE pocket)
- **Centre (50.5,40), 10 (u) x 12 (v).** 0.4 m stone platform, which can be stepped up onto.
- Forge block 4 x 3 x 1.2 m with a lava trough fed from the LF1 fire well. Trough collider: obstacle box.
- Hood: a flat stone canopy on 4 square columns 1.2 m thick, hood underside at **y 21.5 (7.1 m clear above the platform)**, with a flat-capped stack.
- 2 anvils (obstacle boxes 1.2 x 0.6 x 1.0 m) and a quench trough.
- Sides are open, so the forge is walk-through (class D under the hood).
- 2 torch niches on the columns.

### 5.9 Sanctum gatehouse (Vakama's forge-temple front; model `sanctum_gatehouse`)
- **Block u -16..16, v 60..66.** Stands on the podium (y 23). Roof parapet at **y 36**, with 8 merlons on the front.
- Massing in three horizontal bands, after MNOG:
  - Base band y 23-28: battered, carries the portal.
  - Middle band y 28-32: a row of **7 lit round-topped windows** 1.0 x 2.4 m.
  - Top band y 32-36: a projecting cornice and merlons.
- **Portal / forge mouth:** **8.0 m w x 10.0 m h**, round arch, recessed **4.0 m deep** (v 60..64). It is a walkable alcove at y 23 (class D). This is not an interior.
- The back wall holds Vakama's forge: a lava basin 3 x 1.5 m inside an obstacle box with a 1.0 m stone lip. Above it is a bright emissive glow panel. Two flame cards on brackets.
- **This is the end-of-path visual: the only orange opening on the central axis.**
- 2 great torch niches flank the portal. 2 dark-red banners 3 x 10 m hang on the facade.

### 5.10 Donjon (rear keep; model `donjon`)
- **Footprint u -10..10, v 63..74**, stepped. It rises from the curtain line on its own basalt column cluster and projects 0.5 m beyond the curtain outer face.

| Tier | y | Plan | Detail |
|---|---|---|---|
| Base | 14-36 | 20 x 11 | Holds the **walk tunnel** at y 22-29.5, 5.0 w x 7.5 h, along the curtain line at v 68.5..73.5 (both ends round-arched). From y 23 it is fused to the back of the sanctum gatehouse. |
| Tier 2 | 36-46 | 16 x 9, setback 2 m | 2 rows of 3 lit windows on the front. String-courses. |
| Tier 3 | 46-55 | 12 x 7, setback 2 m | 2 lit windows per face. |
| Crown | 55-57.5 | 12 x 7 | Parapet and 12 merlons. A **fire crown**: a central bowl dia 4 m on a 1.5 m drum with flame cards to about y 60. This is the skyline beacon. |

- Every edge has a 5 deg batter. Corners are chamfered 0.8 m (not a uniform cube).
- **Not enterable** apart from the walk tunnel.
- 4 great banners 3 x 14 m on tier 2-3 front and rear faces.
- **LF5** spouts from the base on the lake side (section 6).

### 5.11 Torch niches (40, model `torch_niche`)
- Curtain inner face: 20.
- Gatehouse: 4 (2 per face).
- Towers: 8, one each at the walk gallery.
- Sanctum portal: 2 (great).
- Donjon: 2.
- H1/H2: 4.
- Forge: 2 (these count against the 40, replacing 2 on the curtain near NE).
- Each is a recess with one flame card. No dynamic lights per niche (see section 9).

### 5.12 Braziers (34, model `brazier`)
| Location | Count |
|---|---|
| Plaza ring | 12 |
| Forecourt | 6 |
| Gate court | 4 |
| Street | 2 |
| Processional pylons | 2 |
| Bridge parapet | 4 |
| Amphitheatre | 4 |

The plaza hearth and the donjon fire crown are separate models.

### 5.13 Banners (28, model `banner`)
Plain cloth, no insignia. Each banner gets one of the three colours as a vertex colour; there is no per-colour material. They hang from a stone bracket or a flat-capped pole. Gentle vertex-shader sway, 0.4 Hz.

| Where | Count | Size (w x h) | Colour |
|---|---|---|---|
| Gate bastions, bridge face | 2 | 2.5 x 9 | crimson #8b1a1a |
| Over gate arch (outer) and bridgehead fort arch | 2 | 4 x 6 | burnt orange #c4501a |
| Watchtowers, town face | 8 | 2 x 6 | alternate dark red #5a0f0f / burnt orange (T1, T3, T5, T7 dark red; T2, T4, T6, T8 orange) |
| Plaza poles | 4 | 1.4 x 4 | burnt orange |
| Processional pylons | 2 | 1.6 x 5 | crimson |
| K1, K2 facades | 2 | 2 x 4 | dark red |
| Amphitheatre poles | 4 | 1.4 x 4 | alternate crimson / dark red |
| Sanctum facade | 2 | 3 x 10 | dark red |
| Donjon | 2 | 3 x 14 | crimson. Front face only; the rear pair moves to the reserve. |

Total: 2 + 2 + 8 + 4 + 2 + 2 + 4 + 2 + 2 = **28**.

---

## 6. Lavafalls (5; none on the bridge side, th -60..-120)

Source story: fissures under the rock feed **fire wells**. Each well is a semicircular basin (r 3.0, 1.0 m stone rim) built against the curtain inner face. The lava runs through a **culvert** in the wall base and out along a short **channel** to a corbelled **spout lip**. From there it falls down a groove in the basalt cliff into a **pool** at the foot. LF5 is fed from Vakama's forge inside the donjon, so it has no visible well.

| ID | th | Well centre (on inner face) | Lip (plateau edge) | Pool centre (lava) | Visible from |
|---|---|---|---|---|---|
| LF1 | 40 | (63.6, 43.7), NE pocket, feeds the forge trough | (68.9, 48.2) | (79.7, 57.2) | NE ramparts, T6/T8, the lake east |
| LF2 | 140 | (-63.6, 43.7), NW pocket | (-68.9, 48.2) | (-79.7, 57.2) | NW ramparts, T5/T7, the lake west |
| LF3 | -160 | (-78.0, -23.3), West quarter, 10 m S of T3 | (-84.6, -25.7) | (-97.7, -30.4) | **The bridge** (west flank), the west quarter |
| LF4 | -2 | (82.9, -2.4), mouth of the east lane | (89.9, -2.6) | (103.9, -3.1) | **The bridge** (east flank), T4, the east yard |
| LF5 | 90 | none (internal) | donjon base (0, 74.5) | (0, 89) | The rear lake, the crags. Frames the donjon from behind. |

Common spec (model names in section 8):
- **Well** (`fire_well`):
  - Half-disc r 3.0. Lava surface y 13.6. Rim top y 15.0. Collider: obstacle half-circle prism, band y 14-16.
  - Crust islands float at the rim edge (texture).
  - It never touches a walk lane: each well is checked >= 4 m clear of lanes and stairs (LF4 leaves a 5.2 m east lane).
- **Culvert:** round-arched opening 2.5 w x 2.5 h through the 6 m wall base. Lava floor y 13.4. The wall and walk above are unchanged.
- **Channel and lip:** 2.5 m wide stone trough from the outer face to the plateau edge, then a 1.5 m corbelled spout lip supported by the wall plinth (no float). The lava surface uses animated UV flow, 0.6 m/s.
- **Fall** (`lavafall_sheet`):
  - Ribbon drop from y 13.4 to y 5.0 (8.4 m), following a chute groove cut into the cliff ring mesh.
  - Width 2.5 m at the top, widening to 5 m at the foot. Slight outward bow (0.5 m).
  - Scrolling flow texture: core #ffd36a down the centre, edges #c4361a, dark crust streaks.
  - Emissive intensity 1.5 at the core and 0.6 at the edges, so it blooms only at the centre line.
- **Pool** (`lava_pool`):
  - Disc dia 10 m at y 5.05 with a bright core. The crust rim ring blends into `lava_crust_skirt`.
  - One ember emitter at the impact point: about 60 point sprites, rising 6 m, lifetime 2.5 s.
  - Optional heat shimmer (screen-space, cheap) within 15 m.
- **Gameplay:** purely scenic. No on-plateau lava is walkable. Falls are not climbable (the cliff is not walkable and has no colliders other than the rock).

---

## 7. Combat, traversal, pacing

### 7.1 Critical path (all class D)
1. Bridgehead fort (shore, y 14).
2. Bridge, 71 m x 10 m.
3. Gate apron and gatehouse passage (8 x 7.5 m clear).
4. Gate court.
5. Gate street.
6. **MS** (16 m, 0.375).
7. Fire plaza.
8. Processional court.
9. **PS** (14 m, 0.39).
10. Sanctum forecourt.
11. **PD** (12 m, 0.45).
12. Porch and forge-mouth alcove.

Path length is about 71 + 12 + 11 + 18 + 8 + 34 + 3 + 9 + 31 + 5.5 + 9, roughly **210 m**. It is straight along u = 0: one axis from bridge to sanctum. Direction is never in doubt. The donjon is the beacon, the gate frames it, and the hearth and portal glow pull you forward.

### 7.2 Sight lines (eye at deck + 3.5 m)
| From | To | Result |
|---|---|---|
| Shore end of bridge (v -150) | Donjon | Visible above y ~39 (the top ~18 m plus the fire crown) over the gatehouse. Crags flank it. LF3 and LF4 are visible on the rock's flanks. |
| Mid-bridge (v -115) | Donjon | Only the fire crown is visible. **Conceal phase.** |
| Last 30 m of bridge | Donjon | Hidden behind the bastions. The bastions and banners dominate. |
| Inside the gate passage (v -77..-65) | Donjon and sanctum | **Framed reveal.** The 8 x 7.5 m passage frames the donjon and the plaza hearth glow on axis. |
| Plaza (north half) | Sanctum portal | Visible full height. The T2 front edge at the stair mouth (y 20.5) sits below the eye-to-portal-base line (y 21.6 at v 19). Keep PS cheeks <= 1.2 m and no axis props. |
| Ramparts (anywhere) | Plaza hearth, amphitheatre, donjon | Always visible. These are the orientation landmarks for the optional loop. |

Rule for placement code: nothing taller than 1.0 m inside the corridor |u| < 7 from v -65 to v 55. The only exception is the hearth at (0,-10).

### 7.3 Fight spaces
| ID | Space | Size (clear) | Deck | Class | Role / encounter slot (compositions are placeholders for game-designer) | Difficulty (1-5) |
|---|---|---|---|---|---|---|
| E1 | Bridge | 10 x 71 m, linear | 14 | D | Gauntlet. Waves enter from the shore end only, never mid-span. | 2 |
| E2 | Gate court + street | 28 x 11 + 14 x 18 m | 14 | D | Funnel fight. Bastion overwatch decks above. | 3 |
| E3 | Fire plaza | annulus r 4.2-17 (~850 m^2) | 17 | D | Circular kiting round the hearth. The brazier ring acts as soft cover. | 3 |
| E4 | East yard | ~30 x 25 m | 14 | D | Optional skirmish / training yard. | 2 |
| E5 | Amphitheatre arena | 28 x 20 m oval, 2 class-D exits | 14 | D | Optional challenge (Kolhii / arena). Spectator crowd on the promenade. | 4 |
| E6 | Rampart circuit | 5 m lane, ~494 m loop, 10 tower galleries (r 4.2-6.2) | 22 | D | Optional patrol fights, 1-2 enemies at a time. | 2 |
| E7 | Sanctum forecourt | 63 x 31 m, 30 m disc guaranteed | 20.5 | D | **Climax arena.** No pillars inside the disc. 6 braziers on its perimeter. | 5 |

### 7.4 Optional paths and secrets
- **Rampart circuit:**
  - Enter at RS-1/RS-2 (front) or RS-3/RS-4 (rear, from the forecourt). That gives the loop gate -> walk -> donjon tunnel -> rear stairs -> forecourt, a "flank route" to the climax.
  - Rewards: views of all 5 lavafalls, the bastion lookout over the bridge, and the donjon tunnel.
  - RS-W and RS-E are class-T shortcuts.
- **Towers:** every gallery is a reward alcove (one pickup socket each, centred on the deck). The bastion lookouts are the best bridge vantage.
- **Amphitheatre:** E5 plus the aisles to the promenade.
- **Pockets:**
  - NE pocket: the forge (LF1 well and lava trough). Reach it by the east lane (4.9 m).
  - NW pocket: K3 and the LF2 well. Reach it by the west quarter.
  - Both pockets are dead-ends, so they are good for collectible sockets: (55,52) and (-55,52).
- **West quarter:** switchback stair (class T) as a shortcut to the plaza. Villager hub.

### 7.5 Spawn points (flat, >= 3 m from any edge, stair or obstacle)
| Kind | Points (u,v) @ y |
|---|---|
| Player arrival | Bridgehead fort court (0,-160) @14 (adjust to the shore) |
| Respawn / checkpoints | Gate court (0,-59) @14. Plaza north (0,4) @17. Forecourt (0,23) @20.5. |
| Villagers (Matoran) | Street (+-4,-45). Plaza (+-10,-24). West quarter (-55,-25), (-62,12). Forge (50.5,33). Amphitheatre promenade (52,23). Gate court (+-8,-58). |
| Enemy sockets (off-path) | Bridge shore end (0,-148). East yard (60,-30). NE pocket (55,50). NW pocket (-55,50). Forecourt rear corners (+-25,46). Walk at T3 and T4. |

### 7.6 Where Dreadnought cannot go (by design)
- RS-W, RS-E, the SW switchback and the amphitheatre aisles: all 2.4-3.5 m wide (class T).
- Dwelling interiors: all closed.
- Tower and bastion roofs: nobody.
- Inside the forge block and troughs, and any well or basin: obstacles.
- The cliff and the lava: railed.

Every other walkable surface in this doc is class D, including the whole rampart circuit, the donjon tunnel and the forge-mouth alcove.

### 7.7 Pacing chart (critical path with encounters, ~12 min)
```
int 5 |                                                        ####E7####
    4 |                                                       #
    3 |                  ##E2##           ##E3##             #
    2 |       ##E1####  #      #         #      #   ......  #           #
    1 |  ....#        ##        ##.....##        ##.      ..             ## (rest: portal)
      +----------------------------------------------------------------------
        shore  bridge   gate   street   MS  plaza  court PS  forecourt   sanctum
        0:00   1:00     3:00   5:00     6:00 6:30  8:30  9:00 9:30      12:00
```
Rests are the street (villagers, warmth), the processional court, and the portal alcove after E7. Optional E4, E5 and E6 branch off at the street, the plaza and the walls, and return to the same rest points.

### 7.8 Narrative beats (environmental, no text; pending narrative-director)
1. **Shore:** a closed winch house and a guarded fort. The village is cut off on purpose.
2. **Bridge:** the donjon fire crown on the skyline. Two lavafalls frame the rock.
3. **Gate:** the open gate leaves and the raised portcullis say "you are permitted".
4. **Street and plaza:** villagers, lit windows, and the hearth as communal fire.
5. **Amphitheatre and forge (optional):** play and work, the pride of Ta-Koro.
6. **Processional stair:** banners thicken, and the colour shifts from orange (village) to crimson and dark red (sanctum).
7. **Forge mouth:** Vakama's forge glowing on axis. This is the end of the line of sight that began on the shore.

### 7.9 Music and audio cues
| Trigger (volume) | Cue |
|---|---|
| Bridgehead -> bridge start (v < -140) | Lava bed rumble (low, stereo wide). Distant hammering from the forge. Wind on the bridge. |
| Gate apron (v > -82) | Horn call from the bastions (once per visit). Drop in wind. Reverb of the passage (12 m tunnel). |
| Gate court / street | Village ambience: voices, footsteps on stone. Music layer A (warm percussion, low tempo). |
| Plaza (r < 17) | Hearth roar, spatial at (0,-10). Brazier crackles (12 point sources, culled to the nearest 4). |
| Amphitheatre (inside the outer oval) | Crowd bed. Swells on Kolhii events. |
| Ramparts (y > 21) | Wind up, village down -6 dB. Lavafall roars at each LF (spatial, 40 m falloff). |
| PS base (v > 10 on T1) | Music layer B: processional drums. |
| Forecourt (T2) | Combat stinger and full combat track on E7. Post-fight: forge hammering, solo, from the portal. |
| Donjon tunnel | Muffled interior, hum of fire behind the walls. |

---

## 8. Piece list and budgets

### 8.1 Models (30 distinct) at LOD0
| # | Model | Role | Count | Tris each | Total |
|---|---|---|---|---|---|
| 1 | `basalt_cliff_ring` | Columnar cliff, lava (y 4) to plateau edge, with chute grooves for LF1-5 | 1 | 4,200 | 4,200 |
| 2 | `basalt_column_cluster` | Buttress bundles under T1-T8, B-W/E, donjon, bridge rock abutment | 12 | 110 | 1,320 |
| 3 | `basalt_crag` | Two rear natural crags (y 58 / 50), flat or bevel tops | 2 | 450 | 900 |
| 4 | `lava_crust_skirt` | Cooled crust ring at the cliff foot, piers and crags | 1 | 360 | 360 |
| 5 | `curtain_wall_seg` | 10.5 m module: body, plinth, walk, parapet, 3 merlons, slits, kerb | 36 | 110 | 3,960 |
| 6 | `watchtower` | Dia 10 drum: gallery storey, 4 windows, 8 merlons, roof | 8 | 620 | 4,960 |
| 7 | `gate_bastion` | Dia 14 drum: gallery and lookout, 3 windows, 10 merlons | 2 | 760 | 1,520 |
| 8 | `gatehouse` | 8 x 7.5 passage, open leaves, portcullis, raised parapet | 1 | 700 | 700 |
| 9 | `bridge_bay` | One 10 m round arch, spandrels, deck, parapets, pilaster | 5 | 240 | 1,200 |
| 10 | `bridge_support` | Variant A: pier 3.5 x 12, round cutwaters, footing (x4). Variant B: abutment (x2). | 6 | 90 / 180 | 720 |
| 11 | `retaining_wall_seg` | 10 m battered terrace wall plus 1.2 m parapet. Vertical scale 2.5 / 3.0 / 3.5 / 6.5 m. | 42 | 36 | 1,512 |
| 12 | `terrace_decks` | L0 paving overlay, T1, T2, podium, plaza rings, arena floor (one merged set) | 1 | 700 | 700 |
| 13 | `stair_flight` | Ramp slab with stepped cheeks. Variants: monument (MS, PS, x2 @ 260) and standard (PD, AR, RS-1..4, RS-W, RS-E, 2 switchback flights; x10 @ 110). | 12 | 260 / 110 | 1,620 |
| 14 | `roundhouse` | Dia 9 drum and dome, closed door, 3 windows | 4 | 280 | 1,120 |
| 15 | `kiln_house` | 10 x 8 stepped, kiln stack, 4 windows | 5 | 240 | 1,200 |
| 16 | `octagon_house` | 14 m octagon with an inner court, 6 windows | 2 | 320 | 640 |
| 17 | `twin_bay_hall` | 16 x 9 twin vaults, 4 windows | 3 | 340 | 1,020 |
| 18 | `storehouse` | 8 x 6 flat roof (x4 @ 120). The winch house is a scaled variant, 10 x 8 x 6 (x1 @ 260). | 5 | 120 / 260 | 740 |
| 19 | `open_forge` | Platform, hearth block, trough, hood on 4 columns, anvils | 1 | 700 | 700 |
| 20 | `sanctum_gatehouse` | 32 x 6 x 13 front, forge-mouth alcove, 7 windows, podium | 1 | 1,500 | 1,500 |
| 21 | `donjon` | 3-tier stepped keep, walk tunnel, windows, crown and fire crown | 1 | 2,400 | 2,400 |
| 22 | `amphitheatre` | Bowl: 3 tiers, promenade, parapet, 4 aisles, south cut walls | 1 | 2,200 | 2,200 |
| 23 | `plaza_hearth` | 8 m plinth and 6 m fire bowl | 1 | 260 | 260 |
| 24 | `brazier` | Bowl on pedestal. Variant: squat pylon (processional). | 34 | 64 | 2,176 |
| 25 | `torch_niche` | Round-topped recess and flame card | 40 | 12 | 480 |
| 26 | `banner` | Cloth strip, bracket or pole, vertex colour | 28 | 14 | 392 |
| 27 | `fire_well` | Half-disc well, culvert, channel, spout lip. LF5 is spout only. | 5 | 160 | 800 |
| 28 | `lavafall_sheet` | 8.4 m ribbon fall in the cliff chute | 5 | 180 | 900 |
| 29 | `lava_pool` | 10 m disc, core and crust rim | 5 | 90 | 450 |
| 30 | `bridgehead_fort` | Shore gate arch and 2 squat towers | 1 | 1,100 | 1,100 |
| - | ember emitters | 5 x 60 camera-facing quads (0 if the engine uses GL points) | 5 | 120 | 600 |
| | | | | **TOTAL LOD0** | **42,350** |
| | | | | Reserve | 2,650 (<= 45,000) |

If the bridgehead fort and winch house are already budgeted by the shore site, remove them (-1,360 tris).

### 8.2 LOD targets
- **Mid (~40%, about 17k).**
  - Merlons collapse to a crenel-cut parapet strip on wall and tower modules.
  - Drums go from 14/16 sides to 10.
  - Window cards and niches merge into an emissive band texture.
  - Braziers drop to bowl plus flame.
  - Dwellings lose their plinth and door frames.
  - The cliff ring drops to 2,000.
- **Far (~15%, about 6.4k).**
  - Wall and towers become one silhouette ring.
  - Dwellings are removed and replaced by a low "roofscape" block per district.
  - Donjon, crags, bastions, bridge (arches kept as silhouettes) and lavafalls are kept. Flames are kept as 1 card each for the donjon crown and hearth only.

### 8.3 Materials = draw calls (the site merges per material)
| # | Material | Used by |
|---|---|---|
| 1 | `mat_basalt` | Cliff ring, columns, crags |
| 2 | `mat_masonry` (atlas: ashlar, trim, slit, niche, voussoir regions) | Walls, towers, bastions, gatehouse, bridge, retaining walls, buildings, sanctum, donjon, amphitheatre, forge, wells |
| 3 | `mat_paving` | Decks, stair treads, walk, plaza, arena |
| 4 | `mat_roof_stucco` | Domes, roof slabs, pale stucco |
| 5 | `mat_ironwood` (matte, roughness >= 0.7) | Doors, gate leaves, portcullis, braziers, anvils, poles |
| 6 | `mat_window_glow` (unlit emissive #ffb347) | Windows, sanctum glow panel |
| 7 | `mat_flame` (additive flipbook) | Braziers, niches, hearth, fire crown, forge |
| 8 | `mat_banner` (vertex colour, double-sided, sway) | Banners |
| 9 | `mat_lava_flow` (animated UV, emissive) | Falls, channels, troughs, forge-mouth basin |
| 10 | `mat_lava_pool` | Pools, wells, crust skirt |
| 11 | `mat_embers` | Ember sprites |

**11 draws at LOD0** (budget 24). The remaining headroom is reserved for shadow casters and one optional heat-haze pass.

### 8.4 Texture memory (GPU-compressed: KTX2 / BC or ASTC)
| Texture | Format | MB |
|---|---|---|
| Masonry atlas 1024^2 | BC1 + BC5 normal/rough, with mips | 2.0 |
| Basalt 1024^2 | BC1 + 512^2 BC5 | 1.0 |
| Paving 512^2 | BC1 + BC5 | 0.52 |
| Lava flow 512^2 + noise 256^2 | | 0.22 |
| Lava pool 512^2 | | 0.17 |
| Flame flipbook 512^2 | BC3 | 0.35 |
| Roof, ironwood (256^2 each), banner (128^2), embers (64^2) | | 0.1 |
| **Total** | | **about 4.4 MB** (budget 6) |

Uncompressed RGBA8 would be about 4x larger and **fail** the budget (see CONCERNS).

---

## 9. Acceptance checks (the build must pass all of them)

### 9.1 Walkability
Automated capsule sweeps: Toaku r 0.9 / h 3.6; Dreadnought r 1.35 / h 5.2; Super Tahu r 0.75; Matoran h 1.75.
1. Dreadnought completes the **critical path** from the bridgehead to the forge-mouth alcove without stalling, with step-ups <= 0.6 and step-downs <= 0.9 at every collider seam. Seams between decks and ramps are within +-0.05 m.
2. Dreadnought completes the **full rampart circuit** in both directions: in via RS-1, out via RS-4, through all 10 tower galleries and the donjon tunnel.
3. Dreadnought reaches E4, E5 (via AS and AR), both pockets (via the lanes), the forge (under the hood) and every bastion lookout.
4. Toaku and Super Tahu reach everything Dreadnought does, plus RS-W, RS-E, the switchback and the aisles. Dreadnought is **blocked** (by width) at RS-W, RS-E, the switchback and the aisles. That is expected, not a failure.
5. Every stair or ramp collider has a grade <= 0.50. Class-D ones have a grade <= 0.45 and width >= 4.5 m (table 2.3).
6. Every lintel, arch or slab over a class-D route has >= 7.0 m clear: the gatehouse (7.5), tower galleries (7.5), donjon tunnel (7.5), forge hood (7.1 above its 0.4 m platform), forge mouth (10).
7. No snag gaps between 0.5 m and 4.0 m anywhere on L0, T1 or T2. Run an automated grid probe at 0.5 m spacing.
8. Rails: no body can leave the rampart walk, bridge deck, terrace edges or stair sides except at stair mouths. Pushing a body into each edge at full speed holds it.

### 9.2 Closed doors and solids
9. No dwelling door is enterable. A capsule pushed into each door stops at the facade, with footprint prism colliders on every building.
10. Tower and bastion roofs, the donjon above the tunnel, and the sanctum gatehouse above the alcove are not reachable.

### 9.3 Lava and safety
11. No walkable collider surface uses `mat_lava_flow` or `mat_lava_pool`. Every on-plateau lava surface is inside an obstacle prism.
12. The plaza hearth, braziers, wells, forge trough and alcove basin all have colliders. A body can't stand in a flame or a lava surface.

### 9.4 Geometry integrity
13. **No floating geometry.** Every piece's lowest vertex is within 0.05 m of, or embedded in, the piece or terrain below it. Corbels and spout lips are embedded >= 0.5 m into their walls. The cliff ring lip is tucked under the curtain plinth. Bridge piers and crags start at y 4.0, below the lava.
14. **No spikes.** No vertex has an apex angle < 60 deg on any silhouette above the walk (merlons, roofs, crags, donjon crown). Visual review against the Mask of Light / MNOG references.
15. Banners are only #8b1a1a, #5a0f0f and #c4501a, with no insignia textures. Metals have roughness >= 0.7.

### 9.5 Layout fidelity
16. The gate passage centre is at (0,-71) +- 0.5, and the bridge axis runs along u = 0 to the bridgehead, within 0.5 m.
17. The axis corridor |u| < 7 from v -65 to 55 has no prop over 1.0 m except the hearth. The donjon is visible from the shore end of the bridge and through the gate passage (screenshot evidence).
18. The forecourt contains an unobstructed 30 m disc at y 20.5. The plaza is 34 m in diameter with 12 braziers. The arena floor is 28 x 20 m.

### 9.6 Budgets (measured on the merged site at LOD0)
19. Tris <= 45,000 (plan 42,350). Draw calls <= 24 (plan 11). GPU texture memory <= 6 MB (plan ~4.4). Mid LOD <= 18,000 and far LOD <= 6,750 tris.
20. Distinct models <= 30. Instance counts match section 8.1.

### 9.7 Look
21. Retained screenshots in `production/qa/evidence/`:
   - (a) bridge approach from the shore;
   - (b) the gate passage framing the donjon;
   - (c) the plaza looking at the sanctum;
   - (d) the forecourt with Dreadnought and Toaku for scale;
   - (e) rampart view over two lavafalls;
   - (f) overhead ortho for comparison with the owner render.
