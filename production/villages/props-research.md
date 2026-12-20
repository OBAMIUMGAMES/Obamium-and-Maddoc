# Village props: lore-faithful prop list and downloadable-model search

Compiled 2026-12-20 for the village rework (branch `overhaul/mata-nui-stylized`). Builds on, and does not repeat:
`design/mata-nui/research/02-ta-ga-po.md`, `03-le-ko-onu-kini.md`, `04-flora-style-scale.md`,
`design/mata-nui/MATA_NUI_EXTERNAL_ASSETS.md` (the per-asset briefs and places already kept), `ONU_KORO_UNDERWORLD.md`,
and the reference images listed in `design/mata-nui/reference/manifest.json`.
`design/mata-nui/research/05-village-references.md` is cited by `ONU_KORO_UNDERWORLD.md` but **is not in the repository**.

## Summary

- **What is new here.** The six official *Mata Nui Online Game* (2001) walkthrough chapters on Wall of History were
  opened in full this session (Ta-, Ga-, Po-, Le-, Ko-, Onu-Koro). They name far more props than the earlier
  digests: Ta-Koro's guard-fires, stockades of wooden spikes and the winch-room 3-D map; Ga-Koro's gate counterweight
  rock, hanging shell, circular-letter inscription and two-ring dial with blue stones; Po-Koro's four-goal Koli field
  and Comet balls; Le-Koro's flute with a large blue key; Ko-Koro's red signal flags, Heatstone and the pot over the
  fire in the Sanctum; Onu-Koro's map with symbols, lightstone marker at the fork, Ussal saddles, pump with lit
  buttons and pipes with valves. Those are the canon core of the tables below.
- **Downloads.** No usable BIONICLE-specific prop model exists on the open sites that could be reached: no Suva, no
  Koro building, no lightstone, no Ussal crab, no Kolhii stick, no lava board, no Le-Koro lift. The only BIONICLE
  prop found under an open licence is one fan-made low-poly **Kanohi Pakari** (Sketchfab, CC-BY-4.0, "based on the
  old flash game"). Generic props (mine cart, rails, starfish, a fishing net, a small boat, a cooking pot) do exist
  under CC0 or CC-BY-4.0, the two licences this project already ships (`ASSET_REGISTRY.json`).
- **Style rule that decides USE vs BUILD.** The delivery contract (`MATA_NUI_EXTERNAL_ASSETS.md` 2) is flat or vertex
  colour, no textures, named materials; `ART_DIRECTION` pillar 4 already rejected photographic assets. Most free
  generic models are PBR-textured or scanned. A candidate is marked USE only when its shape is right, its licence is
  CC0/CC-BY and its triangle count can be cut to budget; it is then re-materialised to the contract. Scans and
  100k-triangle models are listed but not recommended.
- **Items in the brief that did not check out.** No 2001-2003 source found for: a Ga-Koro gong, a telescope of
  Nuju's on Mata Nui (Nuju's telescopes are Metru Nui, 2004; the island's Great Telescope is on the Ta-Wahi beach),
  Vakama's mask forge on Mata Nui (his forge is Ta-Metru, 2004), Ta-Koro guard spears (no weapon is described for the
  2001 guards), Gukko perches or stables (none described, as research 03 already found), a Le-Koro drum as an object
  (the 2003 film has the drums only as sound), Po-Koro pottery, carts or Huai's workshop. They are listed at the end
  of each village under "Not canon-confirmed" and are not recommended.
- **Counts.** USE 7, BUILD 55, ASK OWNER 23 (per village below). Rows marked "BUILD only if 2003", "Already
  built" or "counted in/under ..." are not counted. Five ASK OWNER rows are the same request (one 2001 Suva design for
  six villages), and the Kanohi rows are one set of masks.

| Village | USE | BUILD | ASK OWNER |
|---|---|---|---|
| Ta-Koro | 0 | 9 | 4 |
| Ga-Koro | 3 | 8 | 3 |
| Po-Koro | 0 | 9 | 5 |
| Le-Koro | 0 | 7 | 4 |
| Ko-Koro | 0 | 8 | 3 |
| Onu-Koro | 3 | 13 | 2 |
| Shared | 1 | 1 | 2 |

## Method, evidence tags, and what could not be reached

| Tag | Meaning |
|---|---|
| `[P-WoH]` | Official MNOG walkthrough (Mark Durham), opened in full this session on Wall of History: `/read/takoro/`, `/read/gakoro/`, `/read/pokoro/`, `/read/lekoro/`, `/read/kokoro/`, `/read/onukoro/` (all under https://wallofhistory.com). Quotes are as the fetch tool returned them |
| `[SEEN]` | Looked at in this session in the repository's reference images (`design/mata-nui/reference/...`) |
| `[prior]` | From the earlier research files named above, with their own tags |
| `[W-digest]` | A web-search digest of a fan wiki (BS01, BIONICLE Wiki, Brickipedia); the page itself was not opened |
| `[R]` | Recalled, not verified this session. Never build from it without a reference |

Sizes are against a 1.8 m Matoran and a 3.6 m Toa (the brief's scale); `MATA_NUI_EXTERNAL_ASSETS.md` uses 1.75 m and
doors of 1.5 x 2.4 m, which this file does not change.

**Could not be reached (BLOCKED for this pass):**
- https://biosector01.com (every page: HTTP 403 to the fetch tool) and https://bionicle.fandom.com (HTTP 402). BS01
  and Fandom content is therefore only through search digests. A follow-up `curl` to test reachability was refused by
  the session's auto-mode check and was not retried by any other route.
- Printables, Thingiverse, MakerWorld, OpenGameArt and Poly Pizza model pages: HTTP 403 to the fetch tool. Their
  licences below are as a search digest reported them and are marked "(digest, page not opened)".
- Sketchfab's search and tag listing pages render no results without JavaScript, so Sketchfab candidates were found
  by web search and each model page was then opened on its own (those pages did load and show licence, download
  button and triangle count). No login, no API, no token was used. Nothing was downloaded.
- BlendSwap was not searched (no result surfaced for any prop query; budget spent on Sketchfab, itch.io, Quaternius,
  Kenney).

**Licence flags used in the tables:** `CC0` and `CC-BY-4.0` are compatible with this repo (credit line required for
CC-BY). `NC` = non-commercial, `ND` = no derivatives: not compatible. `RF-store` = paid royalty-free store licence:
not free. `none stated` = no licence on the page: not usable. `NoAI` = the page forbids use as generative-AI training
data; it does not forbid use in a game, but note it. **Every BIONICLE fan model is a fan work of a LEGO design**: its
own licence covers only the modeller's work, not LEGO's rights in the design; that is the same position the whole fan
game is in, and it is flagged per row.

---

## 1. Ta-Koro

Canon look (2001): a fortress of dark tiered masonry with amber slit windows and torches, under the Mangai, behind a
lava moat; a pale domed hut with round windows inside the gate `[SEEN ta-koro-architecture-mnog]`.

| Prop | Canon look | Source | Model candidates | Licence | Recommendation |
|---|---|---|---|---|---|
| Torch pillars at the gate | Tall pale stone posts in clusters of two or three, each capped by a white flame-shaped crown; about 3 to 4 Matoran tall (5.5 to 7 m) | `[SEEN ta-koro-architecture-mnog]` (left of the gate) | None found as a shape; generic torches are medieval iron cressets | - | **BUILD** from the MNOG frame: tapered stone shaft, flared cap, `glow` flame |
| Guard-fires (brazier on a post) | A wide shallow bowl on a short stone post with a live flame, at wall height; bowl about 1.2 m across | "keep the guard-fires burning" `[P-WoH takoro]`; brazier at right of the gate `[SEEN]` | Sketchfab "Medieval brazier / Fire basket" (XYZ 3Dassets) https://www.sketchfab.com/3d-models/medieval-brazier-fire-basket-441883d5d3434197bcb5c524bd751639 ; Sharetextures brazier (digest says CC0, page not opened) https://www.sharetextures.com/models/equipments/brazier-2 | XYZ: RF-store, paid, 9.6k tris: **not usable**. Sharetextures: CC0 (digest), photoreal PBR | **BUILD**: the MNOG bowl-on-post is simpler than any candidate; a PBR iron basket is the wrong look |
| Stockade of wooden spikes | Ring or fence of tall sharpened stakes; in Jala's tale "tall spikes of wood surround the stranger" | "we must patrol our stockades and our trenches" and the spike trap `[P-WoH takoro]` | None searched beyond generic palisades (trivial geometry) | - | **BUILD**: charred-forest trunks (black, like the Charred Forest) sharpened, lashed in a row |
| Winch-room lever | A floor lever in the closed house at the bridge head; pulling it raises the bridge stones out of the lava | "I pull on the lever and the bridge stones start rising up out of the lava" `[P-WoH takoro]`; the room is built, its machine is not (EXTERNAL_ASSETS TA-03) | none found | - | **ASK OWNER** for a frame of the winch room (TA-03 already asks); the lever alone can be built once the room's look is known |
| 3-D map table (winch room) | "someone looking over a three-dimensional map": a relief model of the island on a table | `[P-WoH takoro]` | none found | - | **BUILD**: a table carrying a small relief of this game's own island mesh (decimated), which is exactly the canon object |
| Lava surfboard | A board cut from Charred-Forest wood that does not burn; Vakama gives one to Takua; ridden on the Tren Krom Break | "Here is the lava surfboard you asked me to hang on to" `[P-WoH takoro]`; wood `[prior 02 1.3, W]` | none found (searched "lava board", "lava surfboard" with bionicle) | - | **BUILD** as a plain dark-wood board, about 1.6 m long. The exact 2001 board shape is not in any reference in hand; if the owner wants the in-game icon's shape, that is an ASK |
| Lava-board rack | Not described; only implied by boards being kept and handed out | `[P-WoH takoro]` implies storage only | - | - | **BUILD** only as a plain wall rack, low priority, mark as interpretation |
| Hand cart of stones | A low blue-grey barrow or cart heaped with grey rocks, beside two working Ta-Matoran; about 1.2 m long | `[SEEN ta-koro-architecture-mnog]` (centre foreground) | Sketchfab "Stylized Wooden Wheelbarrow Kit" (IanaM): no licence, sold on Fab; OpenGameArt "medieval wheelbarrow" (digest: CC-BY-4.0/3.0, page not opened) https://opengameart.org/content/medieval-wheelbarrow | IanaM: **not usable**. OGA: CC-BY (digest) | **BUILD**: the MNOG cart is a blue-grey tub on two dark wheels, not a wooden wheelbarrow |
| Pale domed hut with round windows | Half-sphere hut, white-grey, banded, small round windows and a low door; about 2.5 Matoran tall | `[SEEN]` | - | - | **BUILD** (kit piece; the village kits already make domes) |
| Closed tunnel door in the wall | Sealed entrance; "the tunnel is closed" | `[P-WoH takoro]`; EXTERNAL_ASSETS TA-02 | - | - | **ASK OWNER** for the 2001 frame (TA-02 already asks) |
| Ta-Suva | Shrine in the village centre where Tahu's Kanohi are kept; a Matoran polishes it ("I've got to keep the Shrine spotless") | `[P-WoH takoro]`; `[prior 02 1.3]`; shape not in any source in hand | none found (Sketchfab, Thingiverse, Printables searches for "bionicle suva") | - | **ASK OWNER** (see "Ask the owner for") |
| Toa canister on the beach | A large cylindrical vessel, opened, with oversized footprints leading away | "the cylindrical vessel" `[P-WoH takoro]`; EXTERNAL_ASSETS TA-07 | none found | - | **ASK OWNER** for the canister's 2001 look (TA-07) |
| Great Telescope (beach) | Pale tapering stone base with picture panels, a dark jointed arm, green faceted lens | `[P-WoH gakoro]` ("I use the telescope on the cliff ... Around the base of the telescope are pictures"); built as landmark `great_telescope` | - | - | Already built (landmark). No new work |
| Kolhii stadium, Wall of History, Avohkii totem | 2003 only (after the Bohrok-Kal) | `[prior 02 1.3]`; totem: `[W-digest]` "Takua's kolhii ball hit Ta-Koro's totem" | - | - | BUILD only if the owner sets the village in 2003. Not on the 2001 baseline |
| Guard ensign / insignia | Jala's guard insignia needed to ride the cable car | `[prior 02 1.4]` | - | - | **BUILD** as a small carried item if a quest uses it (an inventory icon, not a world prop) |

Not canon-confirmed (not recommended): Ta-Koro guard spears (no 2001 or 2003 text found naming the guards'
weapon; the film is the only place to check, `[R]` staffs), Vakama's mask forge (Metru Nui 2004, `[W-digest]` "Vakama's
known forges are in Metru Nui"), Kanohi Hau emblems on walls (no source), a "lava pump" in Ta-Koro (the lava pump in
canon is the Cavern of Light's, on the Onu-Koro tunnel network).

## 2. Ga-Koro

Canon look (2001): green seaweed domes and leaf-curled shelters on huge floating pads, a woven straw-coloured floor
mat, blue water and cliffs `[SEEN ga-koro-plaza-mnog]`.

| Prop | Canon look | Source | Model candidates | Licence | Recommendation |
|---|---|---|---|---|---|
| Gate counterweight rock | "A large rock hangs from one side of the gate", on a rope; boulder about 1 m | `[P-WoH gakoro]` | - | - | **BUILD** (a boulder on a rope over a pulley post); gate frame itself stays per EXTERNAL_ASSETS GA-02 |
| Hanging shell basket | "On the other side hangs a large shell", into which the stones on the sand are loaded; shell about 1 m | `[P-WoH gakoro]`; `[prior 02 2.4]` | Sketchfab "Conch Shell" scan (digest: CC-BY, about 171k tris) https://sketchfab.com/3d-models/conch-shell-0dee865d284049068252ec480241f7d5 | CC-BY (digest), scan, far over budget | **BUILD** a large bivalve/clam half as a basket; a conch is not a basket shape |
| Circular-letter inscription | "At the top of the gate is a strange text of circular letters": the Matoran script | `[P-WoH gakoro]` | - | - | **BUILD** as a relief band of Matoran ring glyphs, as already done on the Po-Wahi tunnel lintel (`ONU_KORO_UNDERWORLD.md`) |
| Two-ring dial with blue stones | "Beneath the letters is a circle within a circle. Each circle has a small blue stone"; it turns until the stones align | `[P-WoH gakoro]` | - | - | **BUILD**: two concentric stone rings, a blue `glow`-free gem in each; about 2 m across |
| Rocks to load the shell | "rocks of various sizes strewn about the sand" | `[P-WoH gakoro]` | CC0 rocks already in the project (MegaKit; Erroratten CC-BY) | CC0 / CC-BY | **USE** the project's existing rock sets (no new download) |
| Hut pump with gear | "a strange pump-like machine sits idle"; a missing gear disguised as a starfish goes back in, then a button is pressed | `[P-WoH gakoro]`; EXTERNAL_ASSETS GA-04 | none found | - | **ASK OWNER** for a frame of the pump (GA-04 asks the same) |
| Starfish (and the gear "starfish") | Ordinary starfish on the rocks; one is a metal gear | "What once was just another starfish upon the rocks instead gleams with a metallic reflection" `[P-WoH gakoro]` | Sketchfab "Low Poly Starfish" (gabrielmendesm) https://sketchfab.com/3d-models/low-poly-starfish-4a763a1c211044089b1315f9f025b027 | **CC-BY-4.0**, free download, 768 tris (opened) | **USE** for shore dressing, recoloured to vertex colour; credit the author |
| Air pipe | "A large pipe sticks up out of the water" from the sunken hut | `[P-WoH gakoro]` | - | - | **BUILD** (a bamboo or seaweed tube with a flared top) |
| Boat and dock | "I find the boat, now moored at the dock, and sail back to Ta-Wahi"; it sails, so it has a sail | `[P-WoH gakoro]`; EXTERNAL_ASSETS GA-04 (about 5 x 1.6 m) | Sketchfab "Low Poly Boat" (YeeDev) https://sketchfab.com/3d-models/low-poly-boat-78061603535c4119b1a552b35bb6373b ; itch.io "Low Poly Canoe" (Inco) https://incoxd.itch.io/low-poly-canoe ; Sketchfab "Canoe" (deadlygeek) https://sketchfab.com/3d-models/canoe-c6f64377aa6f4b41a054d15137a2f0ab | YeeDev: **CC-BY-4.0**, 646 tris. Inco: none stated, **not usable**. deadlygeek: CC-BY, 73.1k tris, experimental shape | **ASK OWNER** for the 2001 boat's look; the YeeDev hull is a valid base for the dock's small boats once the look is fixed |
| Fishing net and buckets | Not named in the 2001 text; Ga-Matoran harvest seaweed and shells (2003) | `[prior 02 2.5]` (East Garden, cowrie shells) | Sketchfab "Fishing Supplies Set" (FrodoUndead): net, buckets, tackle box, pole https://sketchfab.com/3d-models/fishing-supplies-set-8742c7af23584443a42c24e52d25b60c | **CC-BY-4.0**, free download, 4.2k tris (opened) | **USE** the net and buckets only (drop the tackle box and pole), recoloured; mark as interpretation, strongly implied by a fishing village |
| Seaweed dome huts, leaf shelters, woven floor mat | Green bulbous domes with dark round openings; a curled leaf shelter over a straw-coloured stepped floor | `[SEEN ga-koro-plaza-mnog]` | - | - | **BUILD** (kit pieces) |
| Cane frame with wheel | A tall pale cane frame holding a red-and-white wheel, worked by two Ga-Matoran; and a second cane rack at the left edge | `[SEEN ga-koro-plaza-mnog]`; purpose not named in any text found | - | - | **BUILD** from the frame (shape is legible), purpose left unnamed |
| Harakeke (flax) and bamboo gardens | Flax and bamboo growing from the pads | `[prior 02 2.4]` | Project's MegaKit plants (CC0) | CC0 | **BUILD** from existing CC0 plant meshes (no new download) |
| Ga-Suva | Shrine to Gali in the village | `[prior 02 2.8]` | none found | - | **ASK OWNER** |
| Nokama's bell, Marka's shipyard (rope, sailcloth), Nireta's charts, Kolhii pad | 2003 (MNOG II) | `[prior 02 2.4-2.5]` | - | - | BUILD only if the village is set in 2003 |

Not canon-confirmed: a Ga-Koro **gong** (no source; the 2003 bell is the nearest canon object), "Nokama's hut" as a
distinct 2001 building (named only in 2003), shell ornaments on huts.

Note: the owner's Drive folder B lists **"Ga-Koro.zip (village phase)", not downloaded** (`ASSET_REGISTRY.json`,
entry `owner-folder-b-onu`). Check it before asking the owner for any Ga-Koro model.

## 3. Po-Koro

Canon look (2001): tan sand domes with round dark doorways and small round windows, under jagged ochre and navy
cliffs; Matoran with pennants on poles; a pale blue-white carved frame at the far right `[SEEN po-koro-settlement-mnog]`.

| Prop | Canon look | Source | Model candidates | Licence | Recommendation |
|---|---|---|---|---|---|
| Six enormous stone faces over the gate | "overlooked by six magnificent, enormous stone faces" | `[P-WoH pokoro]`; count disputed (three a side vs six a side), EXTERNAL_ASSETS PO-02 | none found | - | **ASK OWNER** (sculptural, and the count needs a frame) |
| Gate: a great Matoran head whose mouth is the way in | "A marvelous stone gate stands before me" | `[P-WoH pokoro]`; `[prior 02 3.5]`; EXTERNAL_ASSETS PO-01 | none found | - | **ASK OWNER** (PO-01) |
| Market stalls (bazaar) | "into the middle of a thriving marketplace"; a ball merchant; barter for Husi birds | `[P-WoH pokoro]` | Quaternius **Fantasy Props MegaKit** names "market stalls" (CC0, free Standard portion; whether stalls are in the free portion not stated) https://quaternius.com/packs/fantasypropsmegakit.html | CC0 | **BUILD**: a medieval timber stall is the wrong culture; a stone counter under a hide or cloth awning, matching the domes |
| Koli balls and the Comet | Stone balls kicked into goals; the Comet is Ahkmou's popular model; a pile of Comets in the quarry cave | `[P-WoH pokoro]`; ball "lightweight stone" `[W-digest]` (citation-needed on the wiki); 2001 Pohatu set had a two-part koli ball `[W-digest]` | none found | - | **BUILD** a stone sphere about 0.35 m (one-fifth of a Matoran); the Comet as the same ball with a darker band. Exact Comet look: no reference in hand |
| Koli field goals | "four goals, set up on each side of a square" | `[P-WoH pokoro]` (new: the earlier research had no goal count) | - | - | **BUILD** four low stone goal frames on the square's sides (the pitch is already built, PO-05) |
| Spectator stands | "a lone spectator in the stands"; stepped tan terraces | `[P-WoH pokoro]`; `[SEEN]` | - | - | Built (PO-05 terraces). No new work |
| Pennants on poles | Tall poles with long cloth pennants (tan, blue) carried or planted | `[SEEN po-koro-settlement-mnog]` | - | - | **BUILD** (pole plus a cloth strip; wind sway in the shader if any) |
| Beds | Onewa is "fashioning beds" for the sick | `[P-WoH pokoro]`; huts hold "a bed and sometimes a kolhii trophy" `[prior 02 3.5]` | - | - | **BUILD** a carved stone slab bed, for any hut interior |
| Hut marked with an X | Huki's hut, door marked "X" | `[P-WoH pokoro]` | - | - | **BUILD** as a decal-like carved mark on one dome |
| Carving Tool | "Take this Carving Tool, which is the proud symbol" (of Po-Koro) | `[P-WoH pokoro]`; look not described | none found | - | **ASK OWNER** for the item's icon or frame; a generic chisel would be an approximation |
| Hafu's carvings and Mata Nui stones | "Another Hafu original"; Mata Nui stones are smooth whitish-tan stones with a Hau-like face: three cheek lines, eye and nose slits, a tiny round mouth | `[P-WoH pokoro]`; stone description `[W-digest BS01 Mata_Nui_Stone]` | none found | - | **BUILD** the Mata Nui stone from the described face (it is a simple carving); larger Hafu statues: see the six faces (ASK) |
| Pale blue-white carved frame | A pale latticed frame structure at the far right of the village screen; purpose unknown | `[SEEN]`; EXTERNAL_ASSETS PO-05 | - | - | **ASK OWNER** what it is (bible 9.3 no. 13 already lists it) |
| Leva Bay merchant and wares | "a solitary merchant and his wares" at the dock | `[P-WoH pokoro]`; EXTERNAL_ASSETS PO-06 | - | - | **BUILD** a small stand of carved statuettes (the wiki calls it a souvenir stand `[prior]`) |
| Quarry keyholes and the Nui-Jaga's green columns | "Below each mask is a small hole"; the nest is "green columns" in a cave | `[P-WoH pokoro]` | - | - | **BUILD** keyhole plates under each quarry mask; green crystalline columns for the cave |
| Po-Suva | Pohatu's shrine in the village | `[prior 02 3.8]` | none found | - | **ASK OWNER** |
| Book of Chronicles | Handed to Takua (by a Ga-Matoran in the text); look not described | `[P-WoH pokoro]` | - | - | Inventory item, not a world prop. No work |

Not canon-confirmed: Po-Koro **pottery** and **carts** (no source found), **Huai's workshop** (no 2001-2003 source
found; Huai is not in the walkthrough), "Po-Wahi stone heads" beyond the gate faces and the quarry masks.

## 4. Le-Koro

Canon look (2001): brown woven beehive-shaped huts with dark round openings and small saucer ledges, a straw-yellow
deck, hanging vines, broad leaves; Le-Matoran playing horns and a flute beside a frame hung with chimes
`[SEEN le-koro-celebration-mnog]`.

| Prop | Canon look | Source | Model candidates | Licence | Recommendation |
|---|---|---|---|---|---|
| Pod-and-vine elevator | "some sort of elevator, carved out of large pods and attached to long vines"; buttons shaped like three wavy lines | `[P-WoH lekoro]`; EXTERNAL_ASSETS LE-01 | none found | - | **ASK OWNER** for the 2001 frame of the lift (LE-01) |
| Flute (with large blue key) | An abandoned flute outside a hut; "I press a large, blue key"; "the other keys of the flute light up in sequence"; the Flutesong fits into it | `[P-WoH lekoro]` | Sketchfab pan pipe (digest: CC BY-NC-ND, NoAI) https://sketchfab.com/3d-models/1648-13573-pan-pipe-95c58fdfeeb74ef99995a1c12cdef12d | NC-ND: **not usable** | **BUILD**: a wooden flute with one large blue key and smaller keys (`glow` when lit) |
| Curled horns | Two large yellow-brown horns with flared bells, lying on the deck; one played | `[SEEN]`; EXTERNAL_ASSETS LE-03 | none found under CC (searched horn, pan flute, wind instruments) | - | **BUILD** (LE-03 budget) |
| Chime frame | A bent cane arch hung with several long yellow tubes, on a base rail | `[SEEN]`; built already as `koro_le/chimes_a` | - | - | Already built. No new work |
| Beehive huts with saucer ledges | Woven brown domes, dark round doors, a small dish-shaped ledge beside each door; windows that "pop open" | `[SEEN]`; `[P-WoH lekoro]` ("Windows pop open and inhabitants peek out") | - | - | **BUILD** (kit); add hinged window shutters to match the text |
| Bamboo disks and disk launcher | Thrown disks are the Matoran's weapon; made in Le-Koro by Kumo; launchers strapped to birds (2003) | "I launch my discs" `[P-WoH lekoro]`; Kumo `[W-digest]` | none found | - | **BUILD** a flat bamboo disk, about 0.3 m; a rack of them by a hut |
| Disk-thrower's stand / range | 2003 only (Disc Range, Tamaru) | `[prior 03 1.8]` | - | - | BUILD only if 2003 |
| Rope and vine bridges | MNOG II: "a suspension bridge has been placed at the cliff's edge" (2003); 2001: walkways between platforms (look from the frame: lashed branches) | `[prior 03 1.8]` | Sketchfab "Rope Bridge" (OverWorld12) https://sketchfab.com/3d-models/rope-bridge-d8c29a13eb49496a95ccb738bc1824a4 ; "Rope Bridge (Variant 3)" (Cobernicus) | OverWorld12: **CC-BY-4.0**, 36.5k tris, dark planks; Cobernicus: none stated, **not usable** | **BUILD**: the kit already lays walkways; a plank-and-rope span is cheap to model to budget, and the 36.5k-triangle candidate would need rebuilding anyway |
| Hanging vines and rope ladders | Long dark vines hang everywhere; a vine to climb down to the Kolhii tree (2003) | `[SEEN]`; `[prior 03 1.8]` | itch.io "Low Poly Ladders Pack" (digest: free for commercial use; rigid ladders, not rope) | licence not confirmed | **BUILD** (vine curves; a rope ladder is two ropes and rungs) |
| Le-Suva ("the shrine of Le-Koro") | "Lewa approaches the shrine of Le-Koro" | `[P-WoH lekoro]` | none found | - | **ASK OWNER** |
| Nui-Rama hive | "It is the Rama hive"; climbable walls | `[P-WoH lekoro]` | none found | - | **ASK OWNER** for a frame (LE-04 lists it unplaced) |
| Kahu/Gukko birds | Rahi mounts, summoned by flute; 2003 Gukko hummingbird-like | `[P-WoH lekoro]`; `[prior 03 0.3]` | none found | - | Creature, not a prop; listed so it is not forgotten. **ASK OWNER** if wanted |
| Backpack, map with three wavy lines (Le sign) | The Le-Koro sign is three wavy lines, used on the map and the lift buttons | `[P-WoH lekoro]` | - | - | **BUILD** the sign as a carved/painted glyph on posts at the lift and the tunnel |

Not canon-confirmed: **Gukko perches or stables** (no source, as research 03 found), a **Le-Koro drum** as an object
(the 2003 film has "the Le-Koro drums" as sound only `[prior 03 1.8]`; no frame), Kongu's own instrument.

## 5. Ko-Koro

Canon look (2001): pale blue-white ice cavern, low blocky ice huts with arched doors, snow-laden conifers, wide
steps up to the Sanctum, a white towered building at the back `[SEEN ko-koro-conifers-mnog]`, `[SEEN sanctum-exterior]`.

| Prop | Canon look | Source | Model candidates | Licence | Recommendation |
|---|---|---|---|---|---|
| Mask-block gate lock | "carved blocks of ice scattered about me on the floor. Each block displays an image of a mask"; a grid with symbols at the bottom of each column; Great masks top row, Noble masks middle row | `[P-WoH kokoro]`; `[prior 03 2.6]` | none found | - | **ASK OWNER**: needs the 12 mask images (6 Great, 6 Noble) as reliefs; the block itself is a plain ice cube about 0.6 m |
| Red signal flags | "Matoro often leaves behind signal flags so that he does not get lost"; "following Matoro's trail of red signal flags" | `[P-WoH kokoro]` | - | - | **BUILD** (a thin pole with a small red flag), placed along the Drifts route |
| Heatstone | "Within the hut is a Heatstone" (in the cable-car outpost hut) | `[P-WoH kokoro]`; look not described | none found | - | **BUILD** as a fist-sized warm-glowing stone; colour not given, mark as interpretation |
| Cable-car outpost hut | "At the top of the cablecar run, I discover a small hut" | `[P-WoH kokoro]` | - | - | **BUILD** (an ice hut variant) |
| Cable car | "I climb onto the cablecar and it whisks me up the mountain" | `[P-WoH kokoro]`; EXTERNAL_ASSETS KO-06 (design unknown) | none found | - | **ASK OWNER** for the car's look |
| Pot over the fire (Sanctum) | "There is a large pot over a fire in the center" | `[P-WoH kokoro]` (new: not in the earlier research) | Sketchfab "Medieval Cauldron" (ARTEL_3D_STUDIO) https://sketchfab.com/3d-models/medieval-cauldron-98c047abd82c4012a2022f7e36bd3117 | **CC-BY-4.0**, 17.5k tris (opened) | **BUILD**: a cauldron shape is right but 17.5k tris for a pot is far over budget and it is PBR; a lathe-turned pot on three stones is minutes of work |
| Large mask overlooking the room | "A large mask overlooks the well-lit room" (inside the Sanctum) | `[P-WoH kokoro]`; which mask is not said (Nuju's Noble Matatu is mentioned on the same page) | none found | - | **ASK OWNER** (a specific Kanohi, sculptural) |
| Prophecy walls and tablets | "Written upon these walls and tablets are the great Prophecies"; Ko-Matoran study the writing | `[P-WoH kokoro]`; Wall of Prophecy `[prior 03 2.7]` | - | - | **BUILD** ice slabs and stone tablets carrying Matoran ring-glyph relief (same glyph kit as the Ga-Koro gate) |
| Ice-block huts | Blocky ice huts with arched doors | `[SEEN]` | - | - | Built (kit). No new work |
| Snow-laden conifers | Dark green conifers heavy with snow | `[SEEN]` | Project MegaKit pines (CC0) | CC0 | **BUILD** from existing CC0 pines with a snow cap (no new download) |
| Pickaxe (Ko-Matoran tool) | A Ko-Matoran "raises his pickaxe to protect himself" | `[P-WoH kokoro]` | OpenGameArt "low poly pick axe" (inog) and "Pickaxes Low Poly Pack" (Proxy Games) (digest: CC0, 118-220 tris, pages not opened) https://opengameart.org/content/low-poly-pick-axe | CC0 (digest) | **BUILD**: a Matoran pick is a hand tool; the digest-only CC0 picks may be used once a person opens the page and confirms the licence |
| Wire trap | "he is not responsible for tripping Matoro's wire" | `[P-WoH kokoro]` | - | - | **BUILD** (two stakes and a taut line), low priority |
| Ice balance poles, Kolhii field, thin ice bridge | 2003 only | `[prior 03 2.6]` | - | - | BUILD only if 2003 |
| Ko-Suva | Kopaka's shrine | `[prior 03 2.4]` | none found | - | counted under Shared |

Not canon-confirmed: **Nuju's telescope platform** on Mata Nui (the telescopes are Ko-Metru, 2004 `[W-digest]`; no
2001-2003 source has one in Ko-Koro), **ice statues** (no source), **scrolls** (the text says tablets and walls).

Note: Ko-Suva is folded into the Shared section to avoid counting the Suva six times in six tables; Ta-, Ga-, Po-,
Le-Suva are counted in their villages because each has a village-specific line of text.

## 6. Onu-Koro

Canon look: dark cavern of domed huts with round glowing windows, lightstone globes on thin posts, a teal stream
`[SEEN onu-koro]`; the 2003 film concept: a tiered cave garden with walled beds, a stone path and stalagmite pillars
crowned with mushroom-like caps `[SEEN onu-koro-garden-film-concept]`. Canon core already fixed in
`ONU_KORO_UNDERWORLD.md`.

| Prop | Canon look | Source | Model candidates | Licence | Recommendation |
|---|---|---|---|---|---|
| Lightstone lamp posts | Glowing yellow-to-bluish-white crystals; on thin posts with a globe, on pikes, on stalactites; one in every house | `[SEEN onu-koro]`; `[prior 04 C]` (colour, uses) | none found ("lightstone" returns nothing) | - | **BUILD** (already in the canon core): a faceted crystal in a cage or globe on a thin post; `glow` |
| Lightstone marker at the tunnel fork | "It is a Lightstone marking the fork in the tunnel" | `[P-WoH onukoro]` | - | - | **BUILD** (a lightstone set in a stone cairn at the fork) |
| Map with symbols outside the tunnel | "Outside the tunnel is a map with symbols upon it" | `[P-WoH onukoro]`; sign at the fork with fire, three waves, lightstone `[prior ONU_KORO_UNDERWORLD]` | - | - | **BUILD** a carved map slab with the village pictograms |
| Torches marking the lightstone mine | "Two flickering torches mark the entrance to the Lightstones mine"; Ta-Koronan torches light the quarries | `[P-WoH onukoro]` | - | - | **BUILD** (same torch as Ta-Koro's pillars, smaller, wall-mounted) |
| Candles on Mata Nui stones | Village "lit only by the occasional torch or candle"; Mata Nui stones "frequently used in Onu-Koro to hold candles" | `[P-WoH onukoro]`; `[W-digest Mata_Nui_Stone]` | - | - | **BUILD** (the Mata Nui stone from Po-Koro, with a candle on top) |
| Mine carts on rails | Carts loaded with lightstones on tracks from the Great Mine | `ONU_KORO_UNDERWORLD.md` (BIONICLE Chronicles 2003) | itch.io "3D Static Minecart" (Kio Kurashi) https://kiokurashi.itch.io/3d-static-minecart ; Sketchfab "Miner's Cart" (fieldworks) https://sketchfab.com/3d-models/miners-cart-67b07666fd65475cb47a99c56221b15d ; OpenGameArt "Mine Object collection" (digest: CC0, carts and tracks, glTF) https://opengameart.org/content/mine-object-collection ; OGA "free mine assets pack" (digest: CC0: rail, minecart, lamp, stalactite) https://opengameart.org/content/free-mine-assets-pack | Kio Kurashi: **CC0 1.0**, free (opened; formats inside the zip not listed). fieldworks: CC-BY-4.0 but 224.8k tris. OGA packs: CC0 (digest, pages not opened) | **USE** Kio Kurashi's CC0 cart (restyle, fill with lightstones); fieldworks' is too heavy |
| Mine rails | Straight and curved track | as above | Sketchfab "Rails from Poly by Google" (IronEqual) https://sketchfab.com/3d-models/rails-from-poly-by-google-cb5bc07305b34d628f4e789a22237c04 | **CC-BY-4.0**, 2.3k tris (opened) | **USE** as the rail profile reference or mesh; a procedural rail is equally cheap, so either is fine |
| Great Mine elevator and its lever | "The elevator has but one control. I grab the lever and pull it down"; down Shaft B; lift cages on cables over ring terraces | `[P-WoH onukoro]`; `[SEEN great-mine]` | none found | - | **BUILD** (cage, cable, single lever) |
| Lava pump, pipes and valves (Cavern of Light) | "There is a pump here, but it clearly is not working. Only a few of the buttons are lit up"; "lava flowing everywhere out of the pipes"; "the valves on the leaking pipes begin to close" | `[P-WoH onukoro]` | none found | - | **ASK OWNER** for the pump's frame; the pipes and valves can be built |
| Ussal stable and saddles | "The first hut I encounter seems to house more Ussal Crabs"; "Fetch those saddles!" | `[P-WoH onukoro]`; timber stall `[prior ONU_KORO_UNDERWORLD]` | none found for "Ussal" | - | **BUILD** the stall and a saddle (a padded seat with a strap) |
| Ussal crab (the animal) | Rideable crab | `[P-WoH onukoro]` | generic crabs only (OGA "crab low poly animated", digest CC0) | - | **ASK OWNER** (a specific Rahi design) |
| Broken tools and drilling equipment | "All about it are broken and shattered tools"; "We lost a bunch of drilling equipment when that flow burst" | `[P-WoH onukoro]` | Sketchfab "Lowpoly Tools - Free Download" (Loic Norgeot) https://sketchfab.com/3d-models/lowpoly-tools-free-download-e60923b56a3849bf8f74fa51f6c849f8 | CC-BY-4.0, but scans of modern rusty tools (wrench, screwdriver): **wrong culture** | **BUILD** picks and drill heads; reuse the Ko-Koro pick |
| Sundial and gnomon | A disk on the unbreakable layer, 18 sections, a 4 o'clock marking; the gnomon fits its centre | `[P-WoH onukoro]`; `[prior 03 3.4]` | - | - | **BUILD** (geometry is fully described) |
| Large key (Cavern of Light) | A Matoran "who is holding a large key" | `[P-WoH onukoro]` | - | - | **BUILD** as a carried item, low priority |
| Cobblestone paths, stone benches, columns, stream | Paths of cobbles in the earthen floor, stone benches, columns to the roof, a small stream | `[prior 03 3.3]` | - | - | **BUILD** (kit) |
| Great Takara pit | A pit in the plaza by the Great Hall, used for the Great Takara (a contest) | `[prior 03 3.3]`; `[W-digest]` | - | - | **BUILD** a round sunken pit with steps, shape interpreted |
| Garden beds with mushroom-capped pillars | Walled planting beds and stalagmite pillars with rounded caps | `[SEEN onu-koro-garden-film-concept]` | - | - | **BUILD** (film concept art is a valid 2003 reference) |
| Onu-Suva | In the centre of the plaza beside the Great Hall; "a large hut with a shrine in front of it" | `[P-WoH onukoro]`; `[prior 03 3.8]` | none found | - | counted under Shared |
| Kanohi Pakari crest | Onu-Koro's crest is the Pakari's outline | `ONU_KORO_UNDERWORLD.md` | Sketchfab "Bionicle low ploy Pakari mask" (bearded) https://sketchfab.com/3d-models/bionicle-low-ploy-pakari-mask-49107f8e71c04b6597592b8a342c7272 | **CC-BY-4.0**, free download, 5.4k tris; the author says it is based on "the old flash game". **Fan work of a LEGO design** | **USE** for the crest relief and the Onu-Suva slot (decimate to the slot budget); keep a credit line; the same LEGO-design caveat as the rest of the game |

Not canon-confirmed: a dedicated **Ussal race track** (the Great Ussal Race is "a small labyrinth of tunnels" with
buried crystals `[prior 04 C]`, not a built track).

## 7. Shared across the villages

| Prop | Canon look | Source | Model candidates | Licence | Recommendation |
|---|---|---|---|---|---|
| Village Suva (Ko- and Onu-Suva here; Ta-, Ga-, Po-, Le- in their tables) | A shrine where the Toa's Kanohi are brought; the 2001 text names "the Shrine" and "the Suva" but gives no shape. No source found for a dome with six slots in 2001 (the slot detail is the 2004 Toa Suva) | `[P-WoH takoro, lekoro]`; `[W-digest Suva]`; `[prior 04 C]` | none found (Sketchfab, Thingiverse, Printables, web) | - | **ASK OWNER** x2 here (Ko, Onu) |
| The six 2001 Kanohi (Hau, Kaukau, Miru, Pakari, Akaku, Kakama) for the Suva slots | The Toa Mata's masks, about 0.9 m tall at Suva scale (EXTERNAL_ASSETS TA-01) | set designs (2001) | Pakari: bearded, CC-BY-4.0 (above). Others: MakerWorld full-size Hau, Akaku, Kakama-Nuva (digest: "Standard Digital File License", pages 403); Printables "Mira Bionicle Mask (Toa Lewa)" (licence not seen, page 403); Thingiverse thing 4929521 "Kanohi Bionicle Mask (Toa Tahu)" (page 403); 3D Warehouse "Kanohi Hau" by Da Lego Dude (seen only via a ModelNet mirror) | MakerWorld Standard Digital File License (digest): a print licence, not a redistribution licence: **not usable** for a public repo. The rest: licence unknown | **ASK OWNER** for the five remaining masks (the owner already supplied `Ruru_HP.obj`); the Pakari is the USE in Onu-Koro |
| Mata Nui stone | Smooth whitish-tan stone with a Hau-like face: three cheek lines, eye and nose slits, a tiny round mouth; decorative, used to hold candles in Onu-Koro | `[W-digest BS01 Mata_Nui_Stone]` | none found | - | BUILD, counted in Po-Koro |
| Matoran ring-glyph script | "a strange text of circular letters" | `[P-WoH gakoro]` | - | - | BUILD one glyph kit for all signs, lintels, tablets (counted per village where used) |
| Kolhii stick (2003) | Two grips, a hammer head at one end, a scoop at the other | `[W-digest Brickipedia Kolhii_stick]`; LEGO part 44811 | none found; LDraw has no BIONICLE mask or Kolhii stick parts (Brick Architect lists Hau 19052, Kakama 32568 as "not found on LDraw") | - | **BUILD** only if 2003; the shape is fully described |
| Kolhii ball (2003) | "a smoother, smaller stone ball bound in steel" | `[W-digest]` | - | - | BUILD only if 2003 |
| Lightstone (hand-held) | As Onu-Koro; Takua carries one | `[P-WoH gakoro, onukoro]` | - | - | counted in Onu-Koro |
| Generic stores (barrels, crates, sacks, rope coils) | Not named in any 2001 text; strongly implied by the markets, the shipyard and the mine | interpretation | Quaternius **Survival Pack** (CC0, 53 models, untextured flat colour, free) https://quaternius.com/packs/survival.html ; Quaternius **Fantasy Props MegaKit** (CC0; free Standard portion; 211 models in full) https://quaternius.com/packs/fantasypropsmegakit.html ; Kenney **Survival Kit** (CC0, 80 models) https://kenney.nl/assets/survival-kit ; Kenney **Pirate Kit** (CC0, 70 models) https://kenney.nl/assets/pirate-kit | CC0 (pages opened; contents of each pack not listed on the pages) | **USE** (one Quaternius pack is already the project's vegetation source): pick only items with no medieval-European tell (no iron hoops, no planks with nails), recolour to each village's palette |
| Toa canisters (one per Toa) | Large cylindrical vessels on beaches | `[P-WoH takoro]`; `[prior 04 C]` | - | - | counted in Ta-Koro (one design, six colours) |
| Amaja circle | Sand pit in a stone kerb with story stones | `[prior 04 C]` | - | - | Not a village prop on the 2001 baseline; no work |

## Ask the owner for

Only the ASK OWNER items. Each is a specific canon design that no reachable source shows well enough to model
without guessing, and for which no open-licence download exists.

1. **The six village Suva (Ta, Ga, Po, Le, Ko, Onu).** The 2001 walkthrough names "the Shrine" in Ta-Koro and "the
   shrine of Le-Koro" and "a large hut with a shrine in front of it" in Onu-Koro, but no text or reference image in
   hand shows the shape; the dome-with-six-slots form is attested only for the 2004 Toa Suva. A reference image or a
   model of any one 2001 Suva would let the other five follow. (Places are already kept: EXTERNAL_ASSETS TA-01,
   GA-03, PO-04, KO-04, LE-02; Onu-Suva at the plaza centre.)
2. **Five 2001 Kanohi: Hau, Kaukau, Miru, Akaku, Kakama** (the Pakari has a CC-BY fan model). Needed for the Suva
   slots, the Ko-Koro gate blocks and any crest. The fan files found are on print sites under print-only licences or
   with no licence seen. The owner already supplied the Noble Ruru; the same route would cover these.
3. **The six Noble Kanohi images (Huna, Rau, Mahiki, Matatu, Ruru, Komau)** for the Ko-Koro gate's mask blocks
   (middle row), as flat reliefs. Ruru is in hand.
4. **The large mask in the Ko-Koro Sanctum.** The text says only "a large mask"; which mask and its form need a frame.
5. **Ta-Koro winch room and lever, Ta-Koro closed tunnel door, the Toa canister** (EXTERNAL_ASSETS TA-02, TA-03,
   TA-07): no 2001 frame in hand.
6. **Ga-Koro hut pump and the Ga-Koro boat** (GA-04): "a strange pump-like machine" and a sailing boat, no picture.
   Check the owner's undownloaded **Ga-Koro.zip** (Drive folder B) first.
7. **Po-Koro gate head and the six stone faces over it** (PO-01, PO-02): sculptural, and the face count is disputed
   (three a side or six a side).
8. **Po-Koro Carving Tool**, "the proud symbol" of the village: the item is named but not described.
9. **The pale blue-white carved frame in Po-Koro** (PO-05): visible in the MNOG screen, purpose unknown.
10. **Le-Koro pod-and-vine lift** (LE-01): the one thumbnail does not show it.
11. **Nui-Rama hive exterior** (LE-04).
12. **Kahu/Gukko bird**, if birds are wanted in Le-Koro: a creature design.
13. **Ko-Wahi cable car** (KO-06): route only, no design.
14. **Cavern of Light lava pump** (the one with lit buttons): no picture.
15. **Ussal crab**: a creature design; generic crabs are not it.

## Sources opened or cited this session

- Official MNOG walkthrough on Wall of History (opened): https://wallofhistory.com/read/takoro/ ,
  https://wallofhistory.com/read/gakoro/ , https://wallofhistory.com/read/pokoro/ , https://wallofhistory.com/read/lekoro/ ,
  https://wallofhistory.com/read/kokoro/ , https://wallofhistory.com/read/onukoro/
- Fan-wiki pages known only through search digests: https://biosector01.com/wiki/Suva , https://biosector01.com/wiki/Mata_Nui_Stone ,
  https://biosector01.com/wiki/Koli_Ball , https://en.brickimedia.org/wiki/Kolhii_stick , https://biosector01.com/wiki/Bamboo_Disk ,
  https://biosector01.com/wiki/Great_Ussal_Race , https://biosector01.com/wiki/Wall_of_Stars , https://biosector01.com/wiki/Vakama
- Model pages opened: every Sketchfab, itch.io, Quaternius and Kenney URL in the tables. Brick Architect LDraw status:
  https://brickarchitect.com/parts/19052 , https://brickarchitect.com/parts/32568 (digest).
- Rejected candidates (opened): Sketchfab "Ancient Pottery Pack" (Glossy Studio: "All rights reserved", AI-made, Fab
  purchase only); "Stylized Wooden Wheelbarrow Kit" (IanaM: no licence, Fab purchase); "Rope Bridge (Variant 3)"
  (Cobernicus: no licence named); "Medieval brazier / Fire basket" (XYZ 3Dassets: paid, royalty-free store);
  itch.io "Low Poly Canoe" (Inco: no licence stated); itch.io Oblerion "matoran-model" (characters; licence not on the
  page, a digest says CC BY-NC: not usable).
