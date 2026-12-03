# MATA NUI - external assets: what has to be modelled by hand, and how

**Status:** first issue, 2026-12-03, written with Ta-Koro's construction. It grows as each village is built.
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
| Materials | By NAME, as the game's shaders are picked by it: `stone` (COLOR_0 rgb = the stone's colour, a = 1 for coursed masonry, 0 for a single stone), `paint` (COLOR_0 = the colour), `glow` (light of its own: windows, flames, eyes), `halo` (light thrown on what is behind it: additive, black = none). COLOR_0 is sRGB, unsigned bytes |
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
| Built instead | A closed masonry house at the bridge head (`koro_ta/house_a`, at about (911, -46)): the room exists, its machine is not shown |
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

## 4. The other regions (to be specified as each village is built)

One line each now, from bible 9.3; the full table of section 3 is written when the site's kit is.

| Region | Asset | Anchor (x, z; ground) | Blocked by |
|---|---|---|---|
| Ga-Wahi | Naho Falls sculpture, 2001 form (a giant Kanohi Kaukau at the mouth of the falls) | (296.0, -586.1; 1.0) | Reference: only the 2003 form is in hand |
| Ga-Wahi | Ga-Koro's gate, pump and boats; Ga-Suva; Ga-Kini | (473.6, -669.0; on the bay) and (678.0, -999.0) | Reference |
| Po-Wahi | Po-Koro's gate head, the road statues, the pale frame structure; Po-Suva | (-133.2, -1346.8; 41.3) | Reference and hands |
| Po-Wahi | The Quarry's six great Kanohi statues | (426.2, -1275.8; 21.8) | Hands; reference shows two of six |
| Le-Wahi | Le-Koro's lift, perches, Le-Suva; Le-Kini | (-213.1, 1041.9; 4.7) and (-266.4, 725.2) | Reference |
| Ko-Wahi | Ko-Koro's gate, the Sanctum's front, Ko-Suva; Ko-Kini | (-843.6, 0.0; 138.8) and (-213.1, -177.6) | Reference |
| Onu-Wahi | Onu-Koro's Great Hall front, the Great Mine's lift, the Great Sundial, Onu-Suva; Onu-Kini | (-592.0, -843.6; underground) | Reference |
| Centre | Kini-Nui's temple: its true form, the Suva-Kaita, the six Toa statues if any | (-325.6, 414.4; 58.5) | Reference: two thumbnails that disagree with the text |

## 5. What is NOT in this list

Everything a kit builds: walls, gates, pylons, huts, pillars, braziers, bridge platforms, decks, stairs, plain
houses. Their manner comes from the reference images and their dimensions from the gameplay scale; each kit's
header says which is which.
