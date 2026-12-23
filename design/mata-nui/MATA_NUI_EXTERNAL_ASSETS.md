# MATA NUI - external assets: what has to be modelled by hand, and how

**Status:** seventh issue, 2026-12-04: every region: Ta-Wahi, Ga-Wahi, Po-Wahi, Ko-Wahi, Le-Wahi, the centre (Kini-Nui) and Onu-Wahi (with Onu-Koro and the Great Mine).
**Reads with:** `MATA_NUI_WORLD_BIBLE.md` (section 9.3 lists every unresolved asset and what reference is missing),
`MATA_NUI_DEVELOPMENT_REPORT.md` (what is built), `tools/matanui/kits/README.md` (the kit file contract).

## 1. Why this document exists

The island's villages are built from procedural architecture kits (`tools/matanui/kits/kit_koro_*.py`): masonry,
walls, huts, bridge platforms, things whose manner a source shows and whose form rules can carry. Some things the
build needs are not of that kind: a shrine holding six masks, a sculpted face, a telescope with a jointed arm, a
temple. For those a procedural stand-in would be a guess presented as an asset. The owner's brief forbids it
("Do not silently substitute inaccurate primitive models"), so each is listed here with the specification an
artist needs, and **its place in the world is kept empty** until the asset exists.

Two different things can block an asset:

- **Reference**: no picture of the thing in its 2001 form is in the project (bible 2.1: the reference hosts could
  not be reached). Modelling it first would fix a guess in geometry. These entries say which picture is needed.
- **Hands**: the look is known well enough, but the form is sculptural (a mask, a statue) and needs a modeller.

Nothing below claims to be canon beyond the quoted lines; every size is a gameplay size (bible 3.5).

## 2. The delivery contract

An asset is delivered as one glTF binary and is placed like a kit piece (`tools/matanui/09_structures.py`).

| Subject | Requirement |
|---|---|
| File | `assets/world/kits/<name>.glb`, glTF 2.0 binary, no extensions, no animation, no cameras or lights |
| Units and axes | Metres; +Y up; the origin on the ground at the footprint's middle; the front (door, face) toward -Z |
| Foot | Geometry continues 0.8 to 1.6 m below the origin (the ground under a site is level to a hand or two, never exactly) |
| Levels of detail | Three nodes named `<model>__lod0`, `__lod1`, `__lod2`: the whole thing; its masses and lights; its silhouette. Budgets are given per asset; a level is remade with fewer parts, not decimated to noise |
| Materials | By NAME, as the game's shaders are picked by it: `stone` (COLOR_0 rgb = the stone's colour, a = 1 for coursed masonry, 0 for a single stone), `fibre` (what grew: leaf, seaweed, mat, cane, wood; COLOR_0 = its colour), `earth` (what was moulded or packed: a sand dome, snow, ice; COLOR_0 = its colour), `paint` (COLOR_0 = the colour), `glow` (light of its own: windows, flames, eyes), `halo` (light thrown on what is behind it: additive, black = none). COLOR_0 is sRGB, unsigned bytes |
| Textures | None by default: the kits add only geometry to the download. A sculpted asset that cannot read without one may carry ONE base-colour texture of at most 1024 px under a material named `textured`; the game has no shader for that name yet (it is a day's work, listed in the report's remaining work) |
| Normals | Flat faces for masonry (every face its own vertices); smooth for round and sculpted surfaces |
| Lights | A window, a flame or an eye is a `glow` face. No baked lighting except occlusion painted into COLOR_0 (darker toward the ground and in hollows) |
| Collision | Not in the file. The layout gives the game boxes and circles to walk round (`obstacles`) and decks to walk on; the asset's entry below says what its solid footprint is |
| Scale check | The fighters are 3.6 m (Toaku), 5.2 m (Dreadnought) and 3.0 m (Super Tahu); a villager is 1.75 m. A door a villager uses is 1.5 by 2.4 m; anything a fighter passes is at least 6 by 7.5 m (bible 3.5) |
| Palette | The region's (bible 5.x "Palette" tables, colours measured on the local reference images) |

How it enters the game: add the file to `src/js/world/data/matanuiData.js`, add its model name to a site in
`09_structures.py` with its obstacle, run `09_structures.py` and `03_export.py`.

## 3. Ta-Wahi

World coordinates are the built island's (metres: x east, z south; `assets/world/matanui/island.json`).

### TA-00 Ta-Koro rebuilt at landmark quality (the owner's direction, 2026-12-21)

"2001, pale domes, no pillar bridge: make it as if it is made of volcanic rock and look natural; make the walls
walkable; a realistic layout for the huts and streets"; the towers are guard posts ("don't put spikes on the tower
since matorans will have to be posted there"); the merlons "a little more well done", made once and reused ("I don't
want each village to add too much to the game size"); no hut's door toward a wall.

| Piece | Built (baked landmark, `copies`) | Placed by `09_structures.py ta_koro` |
|---|---|---|
| Houses | `village_po.py --village=ta`: pale pumice domes with dark bands, round ports; `ta_hut_a/b/c` | ~35 along the lanes and round the court, every door on a way |
| Turaga Vakama's house | `ta_vakama`: the largest domes, the Huna in stone over a lit door (thing:5357876, CC BY-NC) | across the court from the gate, its door toward it |
| Wall | `ta_fort.py wall / wall_stair / wall_door`: 14.6 m sections of rough lava masonry, the walk at 8 m, a dressed coping; four with a stair up the inner face; one with the closed tunnel door (TA-02) | ring of 35 sections round the rock |
| Merlon | `ta_fort.py merlon`: one dressed basalt block (chest high to a Matoran) with a moulded cap and a turned, tapered spike: 512 px, 900 triangles, ~300 copies | along every walk, round each tower's outer half, on the gates |
| Tower | `ta_fort.py tower`: a drum of lava masonry, its top a paved guard post at the walk (no spire) | every third joint |
| Gate | `ta_fort.py gate`: 8 m by 9 m passage (the Dreadnought passes), two lit arches over it; at 0.72 the shore fort | where the bridge arrives; the shore end |
| Bridge | `ta_fort.py bridge`: a natural ridge of cooled lava, 80 m, flow bands, two ragged arches, its top a road, no rail | gate to shore over the Lake of Fire |
| Props | `ta_torches`, `ta_brazier` (a bowl of coals: the fire to be a VFX, task #31), `ta_cart` | street; court; lanes; the shore fort's two guard-fires |
| Removed (owner, 2026-12-21) | the winch room beside the shore gate ("the single wall next to the gate before the bridge looks weird") and the stockades of stakes ("remove it as well as the spiked fences") | — |

### TA-01 Ta-Suva, the shrine in Ta-Koro's court

| | |
|---|---|
| Blocked by | **Reference.** No source in hand shows the 2001 shrine |
| What the sources give | "In the center of the village also lay the Ta-Suva, where Tahu stored Kanohi and his Nuva Symbol" [DIGEST fw:Ta-Suva]. From memory a village Suva is a low stone dome displaying Kanohi [RECALLED, research 04]. The Nuva Symbol is 2002 and is not part of the 2001 baseline |
| Reference needed | Any picture of the Ta-Suva as the 2001 online game or the 2001 animations show it |
| Place kept for it | The middle of the court: (858.4, 103.6), ground 14.0 m. The court is clear to 26 m from that point; nothing stands within 20 m of it |
| Size | Footprint at most 6 m across (bible 5.1), height at most 4.5 m: a fighter sees over it, a villager looks up at it |
| Form, once referenced | A low dome on a round stepped base; six shallow niches round it for Tahu's six Kanohi (Hau, Kakama, Pakari, Akaku, Miru, Kaukau), each mask about 0.9 m high. Stone as the village's masonry, the dome pale as the huts' shells unless the reference says otherwise |
| Budget | 2,500 / 900 / 200 triangles; the six masks are 60% of the first level |
| Solid | A circle of 3.2 m |

### TA-02 The closed tunnel doorway in Ta-Koro's wall

| | |
|---|---|
| Blocked by | **Reference** |
| What the sources give | "A closed tunnel entrance inside the village; later the tunnel to Onu-Koro and Le-Koro" [DIGEST bs01:MNOG-W/3; bs01:MNOG-W/7] |
| Reference needed | The 2001 game's screen of that entrance |
| Place kept for it | One wall section opposite the gate. The section is a kit piece (`koro_ta/wall_a`, 12.4 m long, 3.2 m thick at the foot, 10 m to its upper ledge): the asset replaces that piece and must keep its two end profiles so that the pylons at the joints still cover them |
| Size | A wall section with a doorway a villager uses (1.8 by 2.6 m), shut by a stone leaf |
| Budget | 400 / 250 / 120 triangles |
| Solid | The section's own box (the layout has it) |

### TA-03 The bridge's winch

| | |
|---|---|
| Blocked by | **Reference** |
| What the sources give | "use the winch room if the bridge is down"; "I pull on the lever and the bridge stones start rising up out of the lava" [DIGEST bs01:MNOG-W/3] |
| Built instead | Nothing: a masonry winch room stood at the bridge head until the owner had it removed (2026-12-21); the bridge stays raised |
| Reference needed | A picture of the winch room or its lever. Without one nothing is added: the bridge stays raised (bible 5.1) |

### TA-04 Ta-Kini, the Temple of Fire

| | |
|---|---|
| Blocked by | **Reference.** "Shape, size, site: no 2001 depiction found"; shown only in a 2003 console game (bible 5.1) |
| What the sources give | "The Temple of Fire in Ta-Wahi, built by the Ta-Matoran in honour of Toa Mata Tahu." [DIGEST bs01:Ta-Kini] |
| Place kept for it | The map's point between the volcano and the village: (414.4, 304.9), ground 113.7 m. 20 m of ground reserved |
| Budget | 4,000 / 1,500 / 300 triangles once a reference exists |

### TA-05 The Great Telescope

| | |
|---|---|
| Blocked by | **Hands and reference**: one image 92 px wide |
| What the sources and the image give | "the stone is smooth and conical"; "Around the telescope's base are several pictures" of constellations, each with a red star [DIGEST bs01:Great_Telescope; bs01:MNOG-W/1]. A pale truncated-pyramid stone base with small marks carries a dark jointed arm with a green faceted lens [SEEN great-telescope]. Palette: base #b2a691, #898277; arm #3c3935 |
| Place kept for it | Its bluff over the beach: (1026.0, 24.0), ground 16.5 m, on a level pad of 36 by 36 m |
| Size | Base about 4 m wide and 3 m high; the arm reaching about 6 m from it (bible 5.1) |
| Form | Base: four-sided, tapering, its faces carrying seven or so shallow panels (their pictures are not legible in the reference: leave them as plain recessed panels with one red dot each). Arm: three segments on two joints, ending in a faceted green lens (`glow`, dim) |
| Budget | 1,800 / 700 / 160 triangles |
| Solid | A circle of 2.6 m |
| Reference that would lift it | The 2001 game's telescope screen at full size |

### TA-06 The Amaja Circle beside the telescope

| | |
|---|---|
| Blocked by | **Reference** for the stones' look |
| What the sources give | An Amaja Circle is a sand pit with stones [DIGEST fw:Amaja_Circle]; it lies by the telescope at the cliff's summit [DIGEST bs01:Ta-Wahi_Beach] |
| Place kept for it | On the telescope's pad, on the side away from the stair |
| Size | About 6 m across: a low stone kerb round a sand pit, a few story stones in it |
| Budget | 500 / 200 / 60 triangles |

### TA-07 The Toa canister on the beach

| | |
|---|---|
| Blocked by | **Reference** for size and shape ("a large, opened Toa Canister", bible 5.1) |
| Place kept for it | Ta-Wahi's beach, by the landmark (953, -139), above the surf |
| Size | It carried a Toa: long enough to hold a fighter lying down, about 4.5 m, about 1.8 m across; opened, its lid beside it |
| Budget | 1,200 / 450 / 100 triangles |
| Solid | A box of 4.6 by 2.0 m |

### TA-08 Not placed at all: no position or no 2001 evidence

| Asset | Why it is not placed |
|---|---|
| Cable car, its lower station at the North March | "Design of the car, cable and stations [UNKNOWN]"; ground is reserved near the shore fort and at the North March only |
| The carved face on the beach cliff | Whether it shows in the 2001 game is disputed between two research files (bible 5.1) |
| Lava farms beneath the Mangai | "any farm structure [UNKNOWN]" |
| Vakama's hut | Exterior unknown: "only 'a fire-lit room'". The largest domed hut stands across the court from the gate; it is not labelled |

## 4. Ga-Wahi

### GA-01 The mask carved at Naho Falls, 2001 form

| | |
|---|---|
| Blocked by | **Reference and hands.** The only picture in hand shows the 2003 Nuva form, the wrong year |
| What the sources give | "At the mouth of the falls, a giant Kanohi Kaukau statue was constructed in Toa Mata Gali's honor" [DIGEST bs01:Naho_Falls]; in the 2001 game "three waterfalls cascade down from a cliff carved into a mysterious mask shape" [DIGEST bs01:MNOG-W/2]; from memory, a giant stone face with the main fall from its mouth [RECALLED, research 02] |
| Reference needed | A picture of the 2001 game's falls. The Kaukau's own shape (Gali's mask, 2001) is needed as orthographic views |
| Place kept for it | The cliff the Hura-Mafa drops over into the bay: (296.0, -586.1). The cliff stands 32 m; the fall is drawn as white water (evidence 231) on bare rock |
| Size | The mask 20 to 22 m tall, carved into the cliff's face, three streams, the main one from its mouth; behind the fall a cave mouth of at least 6 by 7.5 m is kept in mind for the way toward Kini-Nui (bible 5.2) |
| Budget | 5,000 / 1,800 / 350 triangles; material `stone` (single stone: a = 0) in the cliff's ochre (#cca040 to #dbc181) |
| Solid | Part of the cliff: none of its own |

### GA-02 The gate's mechanism

| | |
|---|---|
| Blocked by | **Reference** |
| What the sources give | A stone gate on the beach with a weight mechanism: "stones into a shell basket, an inner circle turns, it opens when two blue markers line up"; "a portcullis" bars the entrance; the counterweights are Mata Nui stones [DIGEST bs01:MNOG-W/2; bs01:Mata_Nui_Stone] |
| Built instead | A plain frame of the cliffs' ochre stone (`koro_ga/gate`): two posts and a lintel, 6.5 m wide and 8 m high in the clear, a grille of canes drawn up. At (470.0, -553.1), 7 m up the sand from the walkway's end |
| What is missing | The shell basket, the turning circle with its two blue markers, the Mata Nui stones. The gate stands open |
| Budget when referenced | 900 / 350 / 80 triangles for the mechanism, set against the gate's west post |

### GA-03 Ga-Suva

| | |
|---|---|
| Blocked by | **Reference**: "Shrine to Toa Gali"; shape and site unknown (bible 5.2) |
| Place kept for it | None fixed. The great pad's heart (473.6, -669.0) carries only a woven mat and would take it; so would a pad of its own on the deep side |
| Size | As TA-01: at most 6 m across and 4.5 m high, six Kanohi about 0.9 m high |

### GA-04 Boats and the pump

| | |
|---|---|
| Blocked by | **Reference**: "the Ga-Matoran's boat"; "a strange pump-like machine"; "Some huts relied on pumps to stay afloat" (bible 5.2). No picture of either |
| Place kept for them | A boat moors at an outer pad on the east side, about (553.6, -666.5); the pump stands by a hut |
| Size | Boat: for two villagers, about 5 m by 1.6 m. Pump: about 1.5 m high |
| Budget | 700 / 250 / 60 triangles each |

### GA-05 Not placed

| Asset | Why |
|---|---|
| Ga-Kini | "The Temple of Water"; the map marks it "(underwater)" north of the bay's mouth at (678.0, -999.0); no depiction. A footprint only |
| Gali's canister | As TA-07; its place is the islet in the bay's mouth (606.8, -808.1) |
| The ring of sharpened bamboo poles | Set "during the Dark Time" by the Guard: a state of the story, not of the place |
| Kolhii pad, shipyard, the huts named in the 2003 game | Not on the 2001 baseline |

## 5. Po-Wahi

(Po-Koro as it stands since 0.55.0: PO_KORO_CITY.md. What follows is its first form.)

Po-Koro is built (report 3.9) and rebuilt at landmark quality (task #14): baked sandstone domes and Turaga Onewa's
house with a stone Komau (tools/landmarks/village_po.py), a ring of baked spires, mesas and boulders and the head
gate (po_rocks.py), the carvers' yard of half-cut Matoran heads from the owner's model (po_carvings.py), market
stalls (po_market.py) and pebble strips (po_rocks.py `pebbles`). The plan (tools/matanui/09_structures.py po_koro,
the owner's direction): a main street of trodden earth (no paving: the owner) edged with irregular pebbles from the gate to the open middle and Onewa's
door; a market square off the street's north side, six stalls (sized for a 1.74 m Matoran: counter 1 m, the seller seen behind it) under striped cloths round it and the carvings along
its back; the Koli field to the south side; little yards of houses each joined by a pebble-edged lane of trodden
earth to the street, the middle or another lane (the ground painted from out/paint.json by 02_surface.py).

### PO-01 The gate: a great Matoran head whose mouth is the way in

| | |
|---|---|
| Blocked by | **Hands** (a sculpture), and a better **reference**: one thumbnail is in hand |
| What the sources give | The entrance is "carved into the mouth of a large Matoran head" [DIGEST bs01:Path_of_Prophecies]; the village is "surrounded by huge rocks and there was only one entrance in" [DIGEST fw:Po-Koro]. The thumbnail (reference/03-po-wahi, `po-koro-gate`): a large carved stone head with a glowing doorway at its mouth, grey-blue stone, jagged tan rock with navy shadows beside it, a stack of carved blocks at the left, dusk light |
| Reference needed | A larger picture of the 2001 gate: the head's brow and eyes, how the mouth frames the doorway, whether the head stands free or is cut from the ring's rock |
| Built | tools/landmarks/po_rocks.py `gate`: a 42 m cliff of the ring, 62 m wide, the owner's Matoran head carved 26 m tall on its outer face, the way in a keyhole through its mouth (a slot 4.4-4.8 m wide and 7.6 m high under a round 5.6 m across: Dreadnought's 5.2 m passes). It stands at (-15.8, -1337.2), ground 40.3 m |
| Place kept for it | The gap. Three circles of 14 m along the road outside it, at (-15.8, -1337.2), (2.1, -1335.7) and (20.0, -1334.2), are kept free of rocks and plants by the scatter step |
| Size | A head 13 to 15 m tall and 16 m wide (it closes the gap), its mouth a clear opening of at least 6 by 7.5 m (a fighter of 5.2 m passes: bible 3.5) |
| Budget | 6,000 / 2,200 / 400 triangles. Material `stone`, a single stone (a = 0), grey-blue (#72736e) warming to the ring's tan (#bc9465 to #eacd98); the doorway's light `glow` if the reference confirms it by day |
| Solid | Two boxes, one each side of the mouth, 5 by 6 m, as high as the head; the passage between them 6 m wide |

### PO-02 The Path of Prophecies: the carved heads, the arching stone, the Rahi stone

| | |
|---|---|
| Blocked by | **Reference and hands**: no picture; the count is disputed |
| What the sources give | The road to the village's entrance, carved by Hafu: "Three statues of Matoran heads on either side of the road."; "an intricately-carved arching stone and an enormous Rahi Stone" [DIGEST bs01:Path_of_Prophecies]. Against that: "flanked on either side by six large statues of maskless Matoran heads" [DIGEST bs01:Po-Koro] (bible 8.4) |
| Place kept for it | The last 110 m of the road before the gap: from about (95, -1329) west to the gap at (-13.6, -1337.0); the game announces the place at (47.4, -1332.0; ground 32.2 m). The road is graded there and climbs 8 m to the village |
| Size | Heads 4 to 5 m tall, three a side until the count is settled, 5 m off the road's middle, about 16 m apart; the arching stone spans the road with 6 by 7.5 m clear under it |
| Budget | A head 1,200 / 400 / 90 triangles (two or three different heads, turned and scaled, not one repeated six times); the arch 800 / 300 / 60; all `stone`, single stone |
| Solid | A circle of 2 m per head; two circles of 1.5 m for the arch's feet |

### PO-03 The Quarry's six great Kanohi on Matoran heads

| | |
|---|---|
| Blocked by | **Hands**, and **reference** for four of the six |
| What the sources give | The Quarry "featured six large statues of the Toa Mata's Kanohi mounted on Matoran heads", which "served as doorways to the various sections of the quarry, unlocked by means of small keys emblazoned with the symbols of the elements" [DIGEST bs01:Po-Wahi_Quarry]; in the game "Enormous mask carvings. Below each mask is a small hole." [DIGEST bs01:MNOG-W/4]. The thumbnail (`quarry`): a canyon amphitheatre with red-brown jagged cliffs, a pale sand floor and two giant carved heads in tan stone, small figures for scale. Which masks: from memory Hau, Kaukau, Miru, Kakama, Pakari, Akaku [RECALLED, research 02] |
| Reference needed | The six masks' 2001 shapes as orthographic views, and one picture showing how a mask sits on its head |
| Place kept for it | The Quarry: a walled yard 190 m across and 22 m deep with one mouth, at (426.2, -1275.8; floor 21.8 m). Bare today: its faces are not benched either |
| Size | 12 to 15 m tall each, standing against the yard's wall, evenly round it; a key hole a villager can reach under each |
| Budget | 3,000 / 1,000 / 200 triangles each; `stone`, single stone, the statues' tan (#bb9a6a) against the cliffs' red-brown (#885a43) |
| Solid | A circle of 4 m each |

### PO-04 Po-Suva

| | |
|---|---|
| Blocked by | **Reference**: "A shrine made for and which honored Pohatu, located in the village of Po-Koro"; shape unknown (bible 5.3) |
| Place kept for it | Po-Koro's open middle, (-133.2, -1346.8; 41.3 m): the domes stand back from it in their yards |
| Size | As TA-01: at most 6 m across and 4.5 m high, six Kanohi about 0.9 m high |

### PO-05 In the village: the field's goals, the bazaar, the pale frame

| Asset | What is known | Built instead |
|---|---|---|
| The Koli field's goals | A "Koli field" "toward the back of the village"; size and goals unknown; from memory a sand pitch inside the village [RECALLED] | The pitch: 46 by 30 m of open sand behind the middle, a kerb of low stones round it, a stepped terrace of 36 m along each long side (the screen shows spectators on stepped tan terraces). No goals |
| The bazaar | "a bazaar with a ball merchant" [DIGEST bs01:MNOG-W/4]; no picture | Nothing: no stall is modelled |
| The pale carved frame | A pale blue-white carved frame structure at the far right of the village screen | Nothing: what it is, is not known (bible 9.3 no. 13) |

### PO-06 Leva Bay: the souvenir stand and the ferry

The dock itself, "a spit of stone extending out into the water", is plain masonry and will be laid by a kit when
Po-Wahi's landmarks are dressed, at (556.5, -1571.8). What needs a reference: the "souvenir stand, selling
statues and other items to travelers" and the "boat that ferried Matoran between Po-Wahi and Ga-Koro" [DIGEST
bs01:Leva_Bay]. Budget 700 / 250 / 60 triangles each.

### PO-07 Not placed

| Asset | Why |
|---|---|
| Po-Kini | It exists [DIGEST bs01:Po-Kini]; site and look unknown |
| Mata Nui stones along the paths | "large Mata Nui stones carved by Hafu"; an image URL is known (bible 7.4) and could not be opened |
| The stone carver's stand at the fork | "A stone carver at a fork" [DIGEST bs01:MNOG-W/4]: the Motara crossing at (204.2, -1406.0); no picture |
| Onewa's hut, the Po-Koro Ruins | 2003: not on the baseline |

## 6. Ko-Wahi

Ko-Koro is built (report 3.10): the enclosure of ice sheets, the Sanctum on its terrace, the huts, the back way.

### KO-01 The gate

| | |
|---|---|
| Blocked by | **Reference** |
| What the sources give | "a single gate facing a massive crevasse, which was guarded at all times by the Sanctum Guard" [DIGEST bs01:Ko-Koro]. In the 2001 game: "a hidden door in a drift, an icy tunnel, then a gate with a lock of mask blocks" [DIGEST bs01:MNOG-W/7]. Its look: [UNKNOWN] (bible 5.5) |
| Reference needed | Any picture of the 2001 gate: its frame, its leaf, the lock of mask blocks |
| Built instead | Nothing stands in for it. The enclosure has a gap of 13 m between its two tallest sheets (30 m), looking south-south-east down the gully the way from Le-Wahi climbs; spikes of ice stand to either side outside. Its middle is at (-817.9, 65.7), ground 138 m |
| Place kept for it | The gap. Three circles of 14 m down the gully from it are kept free of rocks and plants |
| Size | A frame up to 13 m wide and 12 m high; open, it leaves at least 6 by 7.5 m clear |
| Budget | 2,500 / 900 / 200 triangles; `earth` for its ice, `paint` for the mask blocks |
| Solid | Two boxes, one each side of the opening |

### KO-02 The block of ice over the village

| | |
|---|---|
| Blocked by | **A decision** (bible 9.4 no. 5), then hands |
| What the sources give | The village is "hidden beneath a giant block of ice that separated two glaciers" [DIGEST bs01:Ko-Koro]. The 2001 game's screen shows the enclosure open at the top, dark blue sky through the gap (bible K-5) |
| Built instead | Open to the sky: 77 sheets of ice 11 to 37 m tall stand round the ground in two rows and lean in over it |
| If a roof is wanted | One mesh spanning the 180 by 150 m ground at 40 m or more, or over the Sanctum's half only (the bible's brief). It changes the light on the plaza and what the camera may do: decide first |
| Budget | 3,000 / 1,000 / 250 triangles; `earth` |

### KO-03 The Sanctum's inside: the Wall of Prophecy

Not an asset to make now: "A massive wall of ice where prophecies were recorded" [DIGEST bs01:Sanctum]; "The Wall
took up the entire building" [DIGEST fw:Wall_of_Prophecy]. It is an interior and the brief asks for none. The
Sanctum's outside is built from the one thumbnail in hand (a hall with a bevelled top, a door, a row of windows,
six towers); its door does not open.

### KO-04 Ko-Suva

| | |
|---|---|
| Blocked by | **Reference**: its look is unknown (bible 5.5) |
| Place kept for it | The plaza's middle, (-843.6, 0.0; 138.8 m), clear to 26 m |
| Size | As TA-01: at most 6 m across and 4.5 m high, six Kanohi about 0.9 m high |

### KO-05 Rooms cut into the ice

"huts made of ice on the ground, or in rooms carved into the glaciers" [DIGEST bs01:Ko-Koro]. The huts on the
ground are built. A doorway cut into a sheet of the enclosure is not: nothing shows how such a room's front
looks, and a door set into a sheet by rule would be a guess. Wanted: one picture; then it is a kit piece (a sheet
with a recessed arched door), not an asset.

### KO-06 Not placed

| Asset | Why |
|---|---|
| Ko-Kini | The map marks it high on the massif east of the village, at (-213.1, -177.6; 542 m); look unknown |
| Kopaka's canister | As TA-07; its place is Ko-Wahi Beach, (-896.9, -396.6) |
| The cable car, its two stations, the outpost hut | "could only be reached by cable car" [DIGEST bs01:North_March]; route only, no picture. The North March is at (-23.7, 219.0) |
| Gate of Ice, Three Brothers Bridge | Position and look unknown (bible 5.5) |
| The kolhii field at the Sanctum, the rope-ladder plateau, the thin ice bridge | 2003: not on the baseline |

Two things the texts name are terrain and kit work, not hand-made assets, and are listed in the report's
remaining work instead: the crevasse the gate faces (a trench across the approach with a span of ice over it),
and the flag poles that mark the way through the Drifts.

## 7. Le-Wahi

Le-Koro is built (report 3.11): the trees that carry it, its decks 24 m over the marsh, walkways, beehive huts
standing and hanging, and a ramp up that is this project's own.

### LE-01 The lift

| | |
|---|---|
| Blocked by | **Reference**, and an engine feature (a deck that moves) |
| What the sources give | An elevator "carved out of large pods and attached to long vines" [DIGEST bs01:MNOG-W/6]. The one thumbnail (reference/04-le-wahi, `le-koro-elevator`) looks up a massive fluted trunk into a dark canopy; the lift itself cannot be made out |
| Reference needed | A picture of the 2001 game's lift: the pod, how it hangs, where it lands above and below |
| Built instead | NOT a lift. So that a fighter can walk up at all, a ramp winds round the great tree west of the plaza: 17 pieces, 1.4 turns, 6 m wide, rising 24.2 m at one in three, with a landing and a walkway to the plaza. No source gives a ramp: it is this project's and is said so wherever it is described |
| Place kept for it | The plaza's rim on its south side, toward the way to the south coast: about (-213.1, 1061) at 28.7 m, the ground 24 m under it. The rail is closed there today |
| Size | A platform of at least 6 m for a fighter (bible 5.4), travelling 24 m |
| Budget | 1,500 / 500 / 120 triangles; `fibre` |
| Also needed | The ground rules carry no moving deck yet: a deck whose top changes with time, and a body standing on it carried with it |

### LE-02 Le-Suva

| | |
|---|---|
| Blocked by | **Reference**: look and site unknown (bible 5.4) |
| Place kept for it | The plaza's middle, (-213.1, 1041.9) at 28.7 m: nothing stands on the plaza but the chimes at its rim |
| Size | As TA-01: at most 6 m across and 4.5 m high, six Kanohi about 0.9 m high |

### LE-03 The horns and the flute

The 2001 screen shows "large curled horns" lying on the deck beside the players; a fan play-through speaks of a
round village square with a flute. Sculptural, small: 400 / 150 / 40 triangles each, `fibre`. The frame hung
with chimes from the same screen is plain and is built by the kit (`koro_le/chimes_a`).

### LE-04 Not placed

| Asset | Why |
|---|---|
| Le-Kini | The map marks it north of the village, at (-266.4, 725.2); one digest says it was "housed in Le-Koro" (bible 8.5). Look unknown |
| The Nui-Rama hive | "Built in Le-Wahi"; position and exterior unknown; from memory a yellow-brown honeycomb chamber [RECALLED] |
| Perches for the birds | Bible 9.3 no. 17: "any perch": no picture |
| Lewa's canister | As TA-07; Kanae Bay |
| The mouth of the tunnel from Onu-Koro | "Where the tunnel surfaces [UNKNOWN]" |
| The kolhii field, the disc range, the cut-tree village centre, the arch in a tree | 2003: not on the baseline |

## 8. The centre: Kini-Nui

Kini-Nui is built (report 3.12) as the one picture of the 2001 temple shows it: the platform with its sloping
sides and crowned floor, the front stair, the four leaning pillars, and a plain bridge over the stream. It
stands on the stream's north bank and looks south; the bank and the direction are this project's.

### KN-01 The Suva-Kaita

| | |
|---|---|
| Blocked by | **Reference**: its shape is unknown (bible 5.7), and a decision: mask slots or six carvings (bible 8.8) |
| What the sources give | The shrine at the temple's centre and the main entrance to Mangaia [DIGEST bs01:Suva-Kaita]. The Toa's masks sit "in slots" on one page and on "six life-size carvings of the maskless Toa Mata" on another, the carvings attested in a novel only [DIGEST bs01:Kini-Nui] |
| Reference needed | Any picture of the 2001 game's Suva-Kaita |
| Place kept for it | The platform's middle, (-325.6, 364.9), the floor there at 68.4 m (the top of its crown): 28 by 28 m of open floor on which nothing stands |
| Size | A low round dais about 8 m across (bible 5.7's brief); carvings, if decided, 3.0 to 3.6 m tall: life size for this game's Toa |
| Budget | 2,500 / 900 / 200 triangles; `stone`, `paint` |
| Also needed | It must leave the floor a fight can use: the brief keeps the platform open. For the ground rules a disc deck a body steps onto (at most 0.6 m a step) or a circle it walks round |

### KN-02 The Amaja-Nui and the giant head

| | |
|---|---|
| Blocked by | **A decision** (bible 9.4 no. 8: do they belong to the 2001 site, or to 2003 only?) and **reference** |
| What the sources give | Across the ravine from the temple, "A raised, larger version of the Amaja Circles" with "a pit of sand in the middle, and some stairs leading to it"; its stones (Mata Nui "a smooth white rock", Makuta "a rough black rock", six more). Beside it "a giant statue of the head of the Great Spirit Mata Nui"; in the 2003 film a fight "broke apart a portion of the giant stone bust of a maskless Matoran head that overshadowed the Amaja-Nui" |
| Reference needed | A picture of either, and of the year they belong to |
| Place kept for them | The south bank, beyond the bridge's south end at (-325.6, 418.9; 62.4 m): the level grass on the temple's line from about z = 425 to z = 480, clear of trees |
| Size | A raised circle about 12 m across with a sand pit and steps; the head about 15 m tall (bible 5.7's brief) |
| Budget | The circle 1,200 / 400 / 100; the head 3,000 / 1,000 / 250 triangles; `stone`, `earth` for the sand |

### KN-03 The temple's true form

Not an asset to add: one that would replace the kit's, if the owner decides for the text against the picture.
The text has "a broad, flattened dome with spires rising from its sides"; the thumbnail, 185 pixels wide, reads
as a flat-topped platform with pillars at its corners, and at that size cannot rule a low dome out. Built: the
picture's reading, its floor swelling half a metre toward its middle (bible D-41). Reference needed: a larger
picture of the 2001 game's temple. If it shows a dome, the platform and the pillars are remodelled; the stair,
the bridge, the site and the ground rules' deck (a box with a `crown`) stay.

### KN-04 Mangaia

Not a surface asset: an underground area "beneath Kini-Nui and Onu-Wahi" whose main entrance lies below the
Suva-Kaita. No layout exists (bible 5.7). Reserved: a stair or shaft of at least 5 by 7 m under the platform's
middle. It needs what Onu-Koro needs first: ground under the terrain, darkness and lamps, a camera under a roof.

### KN-05 Not placed

| Asset | Why |
|---|---|
| The bridge's own look | Built plain (`kini_nui/bridge_a`): the texts give a bridge and nothing shows it |
| The waterfall near the temple | It is the stream's own surface where it drops 15 m beyond the ground's west edge: no mesh of its own, no spray (report 9) |
| The "high gate carved with a face" of the 2001 approach | Research takes it to be the Gate of Ice (bible 5.5); where it stands is unknown |
| The collapsed bridge and the rockslide of the 2001 approach | "Where each stage lies [UNKNOWN]" |
| The crossroads, the film's cone-shaped temple | 2003: not on the baseline |

## 9. Onu-Wahi

Onu-Koro is built (report 3.13) under the ground: the cavern, its dwellings, columns, lightstones and stream, the
way in from Tiro Canyon and the Great Mine. Heights are metres over the sea; the cave's floor is at 4.47 m.

### ON-01 Onu-Suva

| | |
|---|---|
| Blocked by | **Reference**: look unknown (bible 5.6) |
| What the sources give | "a large hut with a shrine in front of it" in the 2001 game; a plaza with the Onu-Suva |
| Place kept for it | Before the Turaga's hut, south of the stream: (-634.0, -731.6), a circle of 5.5 m kept clear at the south way's end |
| Size | As TA-01: at most 6 m across and 4.5 m high, six Kanohi about 0.9 m high |

### ON-02 The Great Hall, the Great Takara pit, the race track

| | |
|---|---|
| Blocked by | **Reference**: the texts name them; nothing shows them |
| Place kept | None is built over: the cavern's west half between the west way and the south wall is open floor with columns, about 60 by 50 m round (-700, -770) |
| Size | A hall front a fighter passes: at least 6 by 7.5 m of door; a pit about 12 m across |
| Budget | 3,000 / 1,000 / 250 triangles each; material `cave` (the game shows it by lamp light: colours as seen, no lighting of its own) |

### ON-03 The lift, as a thing that moves

Built: its platform, hung under a timber gantry at the top ring's level, and a gangway to it (kit `mine_a`): one
can walk onto it; it does not go down. It needs what Le-Koro's lift needs (LE-01): a deck whose top changes with
time and carries who stands on it. Its true look is one thumbnail 185 pixels wide: a round platform with figures.

### ON-04 The Great Sundial and the way down to Mangaia

"In the Great Mine a disk lies planted into the ground", 18 sections, a way down beneath it. Size and light
unknown. Place kept: the shaft's foot, which is darkness 30 m under the ring. With KN-04.

### ON-05 The other mouths and the long tunnels

| Mouth | What the sources give | Place | State |
|---|---|---|---|
| Onua's landing, the cove | "made his way to Onu-Koro across the reef" | The cove at about (-731, -1062) | Not dug |
| The pass to Ko-Koro | 2003: "a small tunnel entrance dug out of an icy mountainside" | On `onu_ko`, south of the cavern | Not dug |
| To Le-Koro and Ta-Koro | The Le-Koro Highway; the tunnel signed "TA-ONU-LE-KORO" | In the cavern's wall at bearings 148 and 250 degrees | Two bays shut with stone and timber (`barricade_a`): a decision (bible 9.4 no. 6) |

A dug tunnel is layout work, not an asset: `09_structures.py` lays lengths of `tunnel_a` along a line and the
ground rules take the floor as a deck under the ground. A mouth needs a porch of its region's stone.

### ON-06 The Cavern of Light

A side cave "behind a lava flow that a pump clears"; the thumbnail shows dark columns, yellow-green points and a
cyan band. Position unknown. Not built.

### ON-07 Not placed

| Asset | Why |
|---|---|
| Ussal crabs, at the mouth and in the stable | Creatures: not an environment asset. The stable is built (`stable_a`), empty |
| The 2003 film's garden (kiosks, paired lanterns, terraced plots) | 2003 concept art: not on the baseline (bible 5.6, do not) |
| Onu-Kini | The map marks it underground, east of the village, where three regions meet. Look unknown |
| The mine's true machinery | Built plain and said so: gantry, winches, carts, ladders, tool racks are this project's (bible D-42) |

## 10. What is NOT in this list




Everything a kit builds: walls, gates, pylons, huts, pillars, braziers, bridge platforms, decks, stairs, plain
houses, floating leaves and their walkways, mats, clumps of flax and bamboo, domes of sand, rings of rock, terraces,
sheets and spikes of ice, ice huts, a vaulted passage, trees that carry a village, woven decks, rope walkways and rails,
beehive huts, vines, a frame of chimes, a temple's platform and stair, leaning pillars, a plain bridge, a cavern, its
columns and stalactites, earth huts, lightstones on posts, tunnels, a mine's terraces and gear, Lightvine. Their manner comes from the reference images and their dimensions from the gameplay scale; each kit's
header says which is which.
