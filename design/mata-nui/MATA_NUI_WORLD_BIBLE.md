# MATA NUI WORLD BIBLE

Persistent reference for the open-world mode of BIONICLE ITALIA: BRAWLERS: a scaled-down, seamless, explorable
recreation of the island of Mata Nui (story years 2001-2003, baseline 2001).

- Written 2026-12-02 and 2026-12-03. Update it in place; record every change in section 10.
- Holds: findings, source URLs, visual references, design decisions, uncertainties, unresolved assets.
- Does not hold: story retelling. Only what places look like and where they are.
- Describes these files: `tools/matanui/layout.py` (authored layout), `assets/world/matanui/island.json` and the
  `.bin` files beside it (export of 2026-12-02), `design/mata-nui/reference/` (31 images and `manifest.json`),
  `design/mata-nui/research/01` to `04` (source research).
- Read it by section: search for `^#` to list headings, then read that range. Sections 5.1 to 5.7 each stand
  alone for one region.

## 1. Purpose, baseline and how to read this document

### 1.1 Purpose

One place that says, for every part of the island, what a source shows, what a source says, what we decided,
and what nobody knows. Terrain, village kits, the in-game map and later research all read from it.

Rules set by the project owner that bind every reader:

- "Do not invent canonical details when reliable information is available. If a source is inaccessible,
  explicitly report it."
- "Never claim that a location is canonically accurate without sufficient supporting evidence."
- "Preserve a list of unresolved assets." It is section 9.3.
- Interpretations are kept apart from confirmed appearances. The evidence tags of 1.3 do that.
- Not a generic fantasy island: every region keeps its own identity. Each region section has a do / do not list.
- Visual target: "detailed stylized realism inspired by BIONICLE: Mask of Light and BIONICLE: Masks of Power".
  The second title is a supplementary style reference only and is never evidence about the island (section 7).

### 1.2 Baseline: the intact island of 2001

- Baseline: the island as shown in 2001 media (the Mata Nui Online Game era), before the Bohrok swarms of 2002.
- Later material (2002 Bohrok story, the 2003 film Mask of Light, Mata Nui Online Game II, BIONICLE: The Game)
  may inform how a thing is rendered. It must not change what exists on the island without a row in section 10.
- The owner's PDF puts it this way: "Use the intact 2001-era island with compatible 2003 visual references; do
  not combine contradictory village states."
- Things that are later than the baseline, and how this bible treats them:

| Item | Year | Evidence for the year | Treatment |
|---|---|---|---|
| Naho Falls sculpture in the Nuva form | 2003 | Rebuilt "in the image of a Kanohi Kaukau Nuva" [DIGEST bs01:Kaukau_Nuva]; image naho-falls-nuva-sculpture | Use the earlier Kaukau form (5.2) |
| Wall of History in Ta-Koro | 2003 | "Built in Ta-Koro shortly after the Bohrok-Kal's unsuccessful attempt" [DIGEST bs01:Wall_of_History_(Location)] | Not built |
| Kolhii stadium in Ta-Koro | 2003 | "After the Bohrok-Kal, the Ta-Matoran built a large kolhii stadium" [DIGEST bs01:Ta-Koro_Kolhii_Stadium] | Not built. The owner's PDF asks for a Kolhii field there: conflict noted in 5.1 |
| Lava Falls | 2003 | Research 02: "Attested only for 2003. No 2001 source names it" | Kept at the map's position and labelled (D-13) |
| Kolhii fields in Ga-Koro, Le-Koro and Ko-Koro | 2003 | 5.2, 5.4, 5.5 | Not built. Po-Koro's "Koli field" is 2001 |
| Ga-Koro rebuilt further out, its gate moved | 2003 | "reconstructed and moved from the shore" [DIGEST bs01:Ga-Koro] | 2001 state: the gate stands on the beach |
| Le-Koro's cleared village centre | After the Bohrok War | "three large trees were cut down" [DIGEST bs01:Le-Koro] | Not built |
| MNOG II places: named huts, East Garden, shipyard, temples named for virtues, the central crossroads, the pathway from Onu-Koro to Ga-Koro, the "Ruins" | 2003 | Walkthrough chapters cited in 5.2 to 5.7 | Reference only |
| Film designs: Ta-Koro's khaki masonry, Kini-Nui as a truncated cone, the Onu-Koro garden, the tunnel mouth in Ko-Wahi | 2003 | Images 6, 28 and 31 of 2.2; 5.5; 5.7 | May inform rendering. They do not change the layout |
| Bohrok damage: the Kaukau statue destroyed, Ta-Koro's gate damaged, a tunnel dug from Tiro Canyon to the sea | 2002 | 5.2, 5.3; research 02 | Not shown |
| Kini interiors of BIONICLE: The Game | 2003 | The game is "semi-canon" [DIGEST fw:Kini] | Not used |
| The bird name Gukko | 2003 | Research 03 | Use the 2001 names Kahu and Kewa |

### 1.3 Evidence levels

Every statement about the island or its sources carries one of five tags.

| Tag | Meaning | What it is worth |
|---|---|---|
| **[SEEN file]** | Visible in one of the 31 local reference images. `file` is the image's base name (table in 2.2). | It proves what that copy shows at its resolution, nothing more. On the comparative map (a fan synthesis) a label position shows where the map's compilers put the label. |
| **[DIGEST url]** | Stated in a web-search result summary recorded in a research file. `url` is the page the search result attributed the statement to. Nobody on this project opened the page. | Text in quotation marks is the wording the summary displayed; it may be a paraphrase. Wiki pages summarise primary media; they are not primary media. |
| **[RECALLED]** | From a researcher's memory, not confirmed by any search. Used only where a research file already marks it so. | A lead to check. Never the basis of a final asset. |
| **[DESIGN]** | Our interpretation or a gameplay decision. Includes every dimension in metres, every exact position that no source map marks, and every inference a research file marks as its own. | The owner can change it at any time; log the change in section 10. |
| **[UNKNOWN]** | No source found with the access we had. | Listed again in section 9. A budget gap is not proof that no source exists. |

Qualifiers written inside or right after a tag: `fan` (fan work, never a source of canon), `2002` or `2003` (later
than the baseline), `page uncertain` (the summary did not say which page the line came from), `single digest`.

How the research files' own tags were carried over, without upgrading any of them: their readings of the local
images ([P]/[L]) were checked again against the images for this bible and appear as [SEEN]; [W] and snippet-level
[P] appear as [DIGEST]; [F] as [DIGEST, fan]; [R] and "[recalled, unverified]" as [RECALLED]; [I] and "[inference]"
as [DESIGN] with the words "inference of research NN".

URL shorthand, identical to the one research 04 uses: `bs01:X` = https://biosector01.com/wiki/X ;
`fw:X` = https://bionicle.fandom.com/wiki/X ; `bs01:MNOG-W/n` = https://biosector01.com/wiki/Mata_Nui_Online_Game_Walkthrough/Chapter_n ;
`bs01:MNOG2-W/n` = https://biosector01.com/wiki/Mata_Nui_Online_Game_II_Walkthrough/Chapter_n . Every other URL is
written in full, exactly as the research files and the manifest give it.

Statements about this project's own files (the layout, the export, what was measured on them) describe our own
work: they are [DESIGN] by nature, and tables of them carry the tag once in the caption.

The word "canon" is used here only inside quotations and as the name of one `ev` level in `layout.py`. That file
tags each position with `ev`; this bible reads the levels as follows:

| `ev` in layout.py | Its own definition | Read here as |
|---|---|---|
| `map` | read off the comparative map (the label's marker or the painted feature) | [SEEN comparative-topographic-map-crop]: a fan synthesis; evidence of the compilers' reading, not proof of position |
| `early` | read off Faber's early island design | [SEEN faber-early-island-with-side-profile]: preliminary concept art |
| `canon` | stated by a written source, placed by its description | existence and description [DIGEST]; the exact spot [DESIGN]. The level's name overstates it (section 10, D-15) |
| `design` | a gameplay or layout decision of this project | [DESIGN] |

### 1.4 Reading conventions

- "map (u, v)" is a position in map units; "world (x, z)" is in metres; y is up (4.1).
- "The build", "as built" and "the export" mean the state of `layout.py` and `island.json` on 2026-12-02. The
  terrain is still being tuned: measure again before relying on a number.
- Colours are approximate sRGB hex values found by clustering the pixels of the local copies. They describe
  those copies, not the originals.
- Place names in capitals are the names used in `island.json`.

## 2. Sources

### 2.1 What was accessible and what was not

Accessible, all local:

- the owner's PDF `design/mata-nui/reference/mata-nui-visual-reference-bible.pdf` (17 pages, read in full). It is
  a brief and build specification, not a source;
- the 31 images extracted from that PDF, with `design/mata-nui/reference/manifest.json`;
- the four research files (2.3);
- the build's own layout, pipeline scripts and export.

Not accessible:

- The pages and files behind every reference URL. The hosts biosector01.com, biomediaproject.com,
  maskofdestiny.com, thegreatarchives.com, wiki.thegreatarchives.com, static.wikia.nocookie.net,
  bionicle.fandom.com, matanuiroleplay.weebly.com, bzpower.com and web.archive.org were blocked by the build
  environment's network policy. An access request for them was declined by the owner.
- So all 31 reference images are the copies embedded in the owner's PDF (`original_fetched: false` for every
  manifest entry). The originals behind `original_url` were never opened. 23 of the 31 are thumbnails 185 px wide
  or smaller.
- The PDF says of itself that "the images below are loaded from their original remote URLs. They are not stored
  in this HTML file". The HTML file was not attached to the project; only the PDF was.
- The research rests on web-search result digests. No researcher opened a page or viewed an image online.
- The shared web-search budget ran out before every follow-up could be run. Each research file lists what did
  not run; the lists are merged in 9.2.
- This bible was written from the local files above only. No web search and no page fetch was made while writing
  it: the search budget was used up and the reference hosts are outside the network allowlist.
- Never seen by anyone on this project: the film Mask of Light beyond two 185 px stills; Mata Nui Online Game II
  beyond one 185 px still; any comic page; any guide-book or encyclopedia page; the full comparative map with its
  legend; either online game in play.

### 2.2 The reference set (31 images)

Paths are under `design/mata-nui/reference/`. The tag name of an image is its base name without `.png`. Type
codes stand for the manifest's `source_type`: SYN = "fan synthesis of the official maps"; FAB = "official concept
art (Christian Faber, "Faber Files")"; MNOG = "official imagery (Mata Nui Online Game), fan-hosted"; MNOG-S =
"official imagery (Mata Nui Online Game), fan screenshot"; OFF = "official imagery, fan-hosted"; FILM = "official
imagery (film), fan-hosted"; MNOG2 = "official imagery (MNOG II), fan-hosted"; MOL-C = "official concept art (Mask
of Light)". No original URL was fetched.

| # | File | Shows (our one-line reading) | Type | Era | px | Original URL |
|---|---|---|---|---|---|---|
| 1 | 00-island/comparative-topographic-map-crop.png | Painted island map, north up, centre crop only; labels with source numbers [1]-[5]; legend outside the crop | SYN | n/a (compares 2001-2003 maps) | 500x500 | https://thegreatarchives.com/blog/images/2023/05/29/map-of-mata-nui.d2fecfbf.png |
| 2 | 00-island/faber-early-island-with-side-profile.png | Early island painting, north to the right, with a side profile and the "size system" caption | FAB | 2001 concept | 596x502 | https://biomediaproject.com/bmp/files/gfx/1.0/Concept%20Art/2001/Mata%20Nui%20Island/Mata%20Nui%20Early%20Version%20with%20Side%20-%20Faber%20Files.png |
| 3 | 01-ta-wahi/ta-koro-architecture-mnog.png | Gatehouse of tiered dark masonry, glowing doorway, amber windows, torches, one pale domed hut | MNOG | 2001 | 1100x618 | https://matanuiroleplay.weebly.com/uploads/8/5/4/7/85470194/ta-koro-city-2_orig.png |
| 4 | 01-ta-wahi/charred-forest.png | Black leafless trunks over red glowing ground, grey haze | OFF | 2001 | 185x102 | https://static.wikia.nocookie.net/bionicle/images/e/eb/Fire_region_1.png |
| 5 | 01-ta-wahi/ta-koro-entrance-mangai.png | Small gate wall under a huge dark flat-topped cone, orange sky | OFF | 2001 | 185x123 | https://static.wikia.nocookie.net/bionicle/images/b/be/Mangai.png |
| 6 | 01-ta-wahi/ta-koro-courtyard-mask-of-light.png | Khaki block masonry with recessed squares, crenellated tower | FILM | 2003 | 185x78 | https://static.wikia.nocookie.net/bionicle/images/3/3b/MoL_Ta-Koro.png |
| 7 | 01-ta-wahi/great-telescope.png | Dark jointed instrument with a green lens on a pale truncated-pyramid base | OFF | 2001 | 92x120 | https://static.wikia.nocookie.net/bionicle/images/d/d1/Great_Telescope.png |
| 8 | 02-ga-wahi/ga-koro-plaza-mnog.png | Leaf-shaped huts on a green pad, woven mat floor, teal water | MNOG | 2001 | 1100x618 | https://matanuiroleplay.weebly.com/uploads/8/5/4/7/85470194/ga-koro-plaza_1_orig.png |
| 9 | 02-ga-wahi/ga-koro-on-naho-bay.png | Pads and dome huts on turquoise water below ochre cliffs and a waterfall | OFF | 2001-2003 | 185x81 | https://static.wikia.nocookie.net/bionicle/images/1/1b/Lake_Naho.png |
| 10 | 02-ga-wahi/naho-falls-nuva-sculpture.png | Grey angular mask (Nuva form) set in ochre cliffs, falls beneath it. Later than the baseline | OFF | 2003 | 185x136 | https://static.wikia.nocookie.net/bionicle/images/a/aa/Naho_nuva_falls.png |
| 11 | 02-ga-wahi/east-garden.png | Underwater scene: tall green blades, rounded stones | MNOG2 | 2003 | 185x88 | https://static.wikia.nocookie.net/bionicle/images/b/b2/East_Garden.png |
| 12 | 03-po-wahi/motara-desert.png | Sharp-crested pale dunes, blue sky | OFF | 2001 | 185x76 | https://static.wikia.nocookie.net/bionicle/images/e/e1/Stone_village.png |
| 13 | 03-po-wahi/po-koro-gate.png | Carved stone head with a glowing doorway at its mouth, dusk light | OFF | 2001 | 185x104 | https://static.wikia.nocookie.net/bionicle/images/3/37/Mouth_of_po-koro.png |
| 14 | 03-po-wahi/po-koro-settlement-mnog.png | Sand-coloured dome huts, terraces with spectators, jagged pinnacles | MNOG | 2001 | 1100x618 | https://matanuiroleplay.weebly.com/uploads/8/5/4/7/85470194/cheering-fans-2_orig.png |
| 15 | 03-po-wahi/quarry.png | Red-brown canyon, sand floor, two giant carved heads | OFF | 2001 | 185x104 | https://static.wikia.nocookie.net/bionicle/images/2/28/Quarry.png |
| 16 | 04-le-wahi/forest-of-le-wahi.png | Green glade with light shafts, dark trunks, hanging vines | OFF | 2001 | 185x102 | https://static.wikia.nocookie.net/bionicle/images/4/4c/Air_village.png |
| 17 | 04-le-wahi/treetops-of-le-wahi.png | Rolling canopy under pale sky, frond silhouettes | OFF | 2001 | 185x74 | https://static.wikia.nocookie.net/bionicle/images/f/fd/Air_village_3.png |
| 18 | 04-le-wahi/lake-kanae.png | Buttress-rooted giant tree over a turquoise pool, pale water flowers | OFF | 2001 | 185x103 | https://static.wikia.nocookie.net/bionicle/images/f/fb/Air_village_5_lake_kanae.png |
| 19 | 04-le-wahi/le-koro-elevator.png | View up a fluted brown trunk into dark canopy | OFF | 2001 | 185x109 | https://static.wikia.nocookie.net/bionicle/images/e/e9/Air_village_4.jpg |
| 20 | 04-le-wahi/le-koro-celebration-mnog.png | Russet woven beehive huts, straw-yellow woven deck, vines, large leaves | MNOG | 2001 | 1100x618 | https://matanuiroleplay.weebly.com/uploads/8/5/4/7/85470194/le-koro-celebration_1_orig.png |
| 21 | 05-ko-wahi/mount-ihu.png | Steep asymmetric snow peak with slate-blue rock facets | OFF | 2001 | 185x90 | https://static.wikia.nocookie.net/bionicle/images/d/df/Ice_village_2.png |
| 22 | 05-ko-wahi/ko-koro-before-bohrok.png | Ice-walled enclosure, block huts, stair to the Sanctum (small copy of the view in 23) | OFF | 2001 | 185x102 | https://static.wikia.nocookie.net/bionicle/images/8/8e/Ice_village_1.png |
| 23 | 05-ko-wahi/ko-koro-conifers-mnog.png | Ice huts, stair, Sanctum towers, snow-laden conifers (a game-window screenshot) | MNOG-S | 2001 | 1200x676 | https://www.bzpower.com/uploads/monthly_2021_11/423359768_Beznzvu.png.a56fd859bd6078b702f303e663d4c322.png |
| 24 | 05-ko-wahi/sanctum-exterior.png | Blocky ice hall with slit windows, arched door, round-topped towers | OFF | 2001 | 185x102 | https://static.wikia.nocookie.net/bionicle/images/c/c9/Ko_-_Sanctum.png |
| 25 | 06-onu-wahi/onu-koro.png | Near-black cavern, glowing yellow lamps on posts, low dome huts | OFF | 2001 | 185x102 | https://static.wikia.nocookie.net/bionicle/images/b/bc/Earth_village_5.png |
| 26 | 06-onu-wahi/cavern-of-light.png | Dark cavern, yellow-green glowing points, cyan band on the floor | OFF | 2001-2003 | 185x107 | https://static.wikia.nocookie.net/bionicle/images/e/ef/Cavernoflight.png |
| 27 | 06-onu-wahi/great-mine.png | Circular shaft with ring terraces and a central lift platform | OFF | 2001 | 185x104 | https://static.wikia.nocookie.net/bionicle/images/0/01/Mamru_mine.png |
| 28 | 06-onu-wahi/onu-koro-garden-film-concept.png | Ink and cyan-marker sheet: cavern garden terraces, causeway, lanterns, spire | MOL-C | 2003 | 1280x858 | https://files.maskofdestiny.com/gfx/1.0/Movie%20%26%20Animation%20Images/Movies/2003%20Mask%20of%20Light/Concept%20Art/World/Onu-Koro/MoL_Concept_Art_Onu-Koro_Garden.jpg |
| 29 | 07-kini-nui/kini-nui-distant-view.png | Flat green valley from a rocky rim, small tan temple, pale mountains | OFF | 2001 | 185x104 | https://static.wikia.nocookie.net/bionicle/images/b/b8/Kini-Nui.png |
| 30 | 07-kini-nui/kini-nui-main-temple.png | Flat-topped stone platform with front steps and four leaning tapered pillars | OFF | 2001 | 185x117 | https://static.wikia.nocookie.net/bionicle/images/6/62/Greattemple.png |
| 31 | 07-kini-nui/suva-kaita-approach.png | Dark high-angle view of a round stone dais with figures | FILM | 2003 | 185x139 | https://static.wikia.nocookie.net/bionicle/images/1/14/Kini_Nui.jpg |

Notes on the set:

- Two maps, five large game screens (3, 8, 14, 20, 23), one large concept sheet (28) and 23 thumbnails. The
  thumbnails cannot settle counts, carvings, mask identities or joints.
- The manifest does not name the medium of the 17 thumbnails typed OFF and dated 2001. Their flat vector look
  matches the five large Mata Nui Online Game screens, and research 01 treats them as screens of that game; that
  attribution is our reading [DESIGN]. Image 22 shows the same view as image 23, so it is the game [SEEN
  ko-koro-before-bohrok, ko-koro-conifers-mnog].
- The owner's PDF: "Reference imagery remains the property of its respective rights holders" and "Do not
  redistribute original reference art or game assets as game content without permission." The images are
  references. No pixel of them goes into the game.

### 2.3 The research files

All four were compiled on 2026-12-02 from web-search result summaries only.

| File (under design/mata-nui/research/) | Covers | Searches | Its own tags |
|---|---|---|---|
| 01-geography-routes.md | Size, orientation, the maps, gazetteer, routes, elevation, water | 45 returned results; 3 refused, 1 tool error | [P] [W] [F] [L] [R] [I] |
| 02-ta-ga-po.md | Ta-Wahi, Ga-Wahi, Po-Wahi | 50, then the budget ran out | [P] [W] [F] [R] [?page] |
| 03-le-ko-onu-kini.md | Le-Wahi, Ko-Wahi, Onu-Wahi, Kini-Nui, Mangaia | 50 ran, 2 refused | [P] [P-walkthrough] [W] [F] [recalled, unverified] [inference] |
| 04-flora-style-scale.md | Flora, design credits, recurring structures, scale, atmosphere | 53, then the budget ran out | P, W, F, [recalled, unverified] |

Cautions the research files state themselves: "Nothing visual is verified. Shapes and colours come from text
only" (02); "Several gaps in this file are budget gaps, not proof that no source exists" (03); the walkthrough
chapter numbers on BS01 do not match the chapter order inside the game (01, 02, 03, 04).

### 2.4 The owner's priority order of sources, and what was reached of each

| Priority | Source class | What this project actually has |
|---|---|---|
| 1 | Official LEGO art 2001-2003 | Only indirectly: the painting under the comparative map, and fan-hosted thumbnails whose medium the manifest does not state. The Great Archives says its map uses "a high-quality image from the 2003 style guide" [DIGEST https://thegreatarchives.com/blog/]; that this is the painting in our crop is an inference of research 01 [DESIGN]. |
| 2 | Mata Nui Online Game (2001) | Five large screens (Ta-Koro, Ga-Koro, Po-Koro, Le-Koro, Ko-Koro) and thumbnails. Walkthrough text through digests of the BS01 reproduction. The game was not played. |
| 3 | Mata Nui Online Game II (2003) | One thumbnail (east-garden). Walkthrough text through digests. |
| 4 | Mask of Light (2003) | Two thumbnails (ta-koro-courtyard-mask-of-light, suva-kaita-approach), one concept sheet (onu-koro-garden-film-concept), credits and a few digests. No film design was seen or described for Ga-Koro, Po-Koro, Le-Koro or Ko-Koro. |
| 5 | Concept art | Faber's early island and the Onu-Koro garden sheet. Galleries are known by URL only (2.5). |
| 6 | Comics | Nothing seen. Mentioned inside digests only. |
| 7 | The Official Guide | A link in the owner's PDF, not opened: https://files.maskofdestiny.com/story/books/guides/The%20Official%20Guide%20to%20Bionicle.pdf |
| 8 | Encyclopedias | One line of the BIONICLE Encyclopedia (2007) through a digest of a scan; The Great Archives encyclopedia through digests. |
| 9 | Faber concept art | The same single image as in 5; a few blog statements through digests. |
| 10 | BioMedia Project / Mask of Destiny | Hosts blocked. Two of the embedded images come from them (2 and 28). |
| 11 | BIONICLEsector01 | The bulk of the text evidence, through search digests only. |

Weight of the two online games, as the sources put it: they are a special case, "mostly official" although "never
actually approved by the story team", and Christian Faber's visual work generally overrides other versions of
visual details [DIGEST https://thegreatarchives.com/blog/2021/04/25/the-bionicle-tiers-of-canonicity]. BS01 says
MNOG II "was not approved by the BIONICLE story team", "much like its predecessor" [DIGEST
bs01:Mata_Nui_Online_Game_II:_The_Final_Chronicle], and "The Ga-Koro Map cannot be considered canonical" [DIGEST
bs01:Items_in_the_Mata_Nui_Online_Game_II]. BIONICLE: The Game (2003) is "semi-canon" [DIGEST fw:Kini]. Faber on
his own blog art: "what you see here is not canon or anything" [DIGEST
http://faberfiles.blogspot.com/2015/04/turaga-files-unboxing-legend-exhibit-022.html].

### 2.5 Links supplied in the owner's PDF (none opened)

- https://wiki.thegreatarchives.com/index.php/Map_of_Mata_Nui (the comparative map's page: its legend should be there)
- https://biomediaproject.com/bmp/pictures/concept/y2001/ (2001 concept art)
- https://files.maskofdestiny.com/story/books/guides/The%20Official%20Guide%20to%20Bionicle.pdf
- https://bionicle.fandom.com/wiki/Gallery:Mata_Nui_(Location) with the anchors #Ta-Wahi, #Ga-Wahi, #Po-Wahi, #Le-Wahi, #Ko-Wahi, #Onu-Wahi, #Kini-Nui
- https://www.maskofdestiny.com/biomediaproject/movies/mask-of-light/concept-art
- https://biomediaproject.com/bmp/play/web-games/mnog/ and https://biomediaproject.com/bmp/play/web-games/mnogii/ (playable archives)
- https://bionicle.fandom.com/wiki/Gallery:Mata_Nui_Online_Game and https://bionicle.fandom.com/wiki/Gallery:Mata_Nui_Online_Game_II

### 2.6 Limits that follow from all this

1. A [DIGEST] quotation may be a paraphrase. Check the page before treating wording as exact.
2. The look of anything outside the 31 images is unverified.
3. The comparative map crop shows map v 0 to 1000 of an island that the build runs from about v -200 to v 1254:
   its middle 69%. The legend explaining [1]-[5] and the labels of Po-Koro, Leva Bay and the Kumu Islets are
   outside it.
4. Every position read off the crop carries an error of about 10 map units (16 m), more for text labels that
   mark an area.
5. A gap in the text evidence may be a search-budget gap.

## 3. Units and scale

### 3.1 Canon units and figures

| Item | Figure | Evidence |
|---|---|---|
| bio | "approximately equal to 4.5 feet or 1.37 meters" | [DIGEST bs01:Lexicon; fw:Bio] |
| kio | 1,000 bio, that is 1.37 km | [DIGEST bs01:Lexicon; fw:Kio] |
| kio, on Faber's sheet | "100 BIO = 1 KIO" | [SEEN faber-early-island-with-side-profile]; the caption is small, read on an 8x enlargement |
| mio | 1,000 kio ("1000 KIO = 1 MIO" on the sheet) | [DIGEST bs01:Lexicon]; [SEEN faber-early-island-with-side-profile] |
| Toa height | "THE HIGHT OF A TOA IS APP. 1,6 BIO" | [SEEN faber-early-island-with-side-profile] |
| Toa height | "all Toa are roughly 7.2 feet in height"; 1.6 bio is 7.2 ft or 2.19 m | [DIGEST https://greg.thegreatarchives.com/2008-2010/page317]; [DIGEST bs01:Toa_(Generation_1)] |
| Matoran height | No official figure found | [DIGEST bs01:Matoran] |
| Matoran height, reported answers | "a third the height of Toa, half at most" (2004) against 4.5 ft, about 1 bio (2008) | [DIGEST https://board.ttvchannel.com/t/what-are-the-real-world-toa-and-matoran-sizes/51050, fan]; [DIGEST https://www.bzpower.com/topic/17193-how-tall-are-various-bionicle-supposed-to-be/, fan] |
| Island size | "MATA NUI: LENGTH = 357 KIO / WIDTH = 178 KIO" | [SEEN faber-early-island-with-side-profile] |
| Island size | The same figures on the 2001 official website | [DIGEST https://thegreatarchives.com/encyclopedia/mata-nui-island; https://thegreatarchives.com/sources/official-bionicle-website-2001] |
| Island size | "MATA NUI (2) is 357 kio in length" (BIONICLE Encyclopedia, 2007, scan) | [DIGEST https://www.scribd.com/document/788158400/Bionicle-Encyclopedia-Farshtey-Greg-2007-New-York-N-Y-Scholastic-9780439916400-d535cc75234345fa4b3ca7365cd831ef-Anna-s-Archive] |
| Island size in km | 489.09 by 243.86 km (357 by 178 kio at 1.37 km) | [DIGEST fw:Mata_Nui_(Location)] |
| Island size, rival figures | 486 km by 285 km; "The May/June 2001 LEGO Magazine gives the length as 257 kio" | [DIGEST bs01:Mata_Nui_(Location); fw:Mata_Nui_(Location), page uncertain]. Research 04 ties 486 by 285 to Makuta's Guide to the Universe, "using different conversion ratios"; research 01 could not identify the book |
| Height of Mount Ihu, of the Mangai | Not found. Fandom's infobox gives Mount Ihu's size as "Unknown" | [UNKNOWN]; [DIGEST fw:Mount_Ihu] |
| Lava Falls | "the spectacular thousand-foot Lava Falls" (305 m), from the 2003 novelisation | [DIGEST https://wallofhistory.com/read/ridingthewave/, 2003] |
| Kini-Nui carvings | "six life-size carvings" of the Toa, so Toa height | [DIGEST bs01:Kini-Nui] |
| Size of any hut, wall, bridge, Suva, Kini, field, tree, lake, river, canister | Not found | [UNKNOWN] |
| Travel time or walking distance between villages | Not found | [UNKNOWN] |

The kio is the unresolved point. With 1,000 bio per kio the island is about 489 by 244 km; with the "100" printed
on Faber's sheet it is about 48.9 by 24.4 km (arithmetic of research 01) [DESIGN]. See 8.1.

### 3.2 Gameplay scale

All of 3.2 to 3.6 is [DESIGN]. The scale was set twice: on 2026-12-02 from the characters' speeds (1.6 m per map
unit, an island of 1278 by 2148 m), and on 2026-12-03 on the owner's targets, after captures showed the island,
and Ta-Koro's rock above all, too small beside TOAKU (D-27 to D-29). What follows is the second, as built and
measured; the measured tables are in `MATA_NUI_DEVELOPMENT_REPORT.md`, section 2.

- 2.96 m per unit of the 1000 px comparative map (1.85 times the first build). World x is east, z is south, y is
  up. Map point (500, 500) is the world origin. Heights grow by 1.35 on their own.
- The game's unit is the metre: the fighters are authored in metres. The owner's targets, "gameplay design
  targets, not canonical measurements", are applied one to one in those metres.
- As built: a mainland of 3978 m north to south by 2364 m west to east, 4.88 km2; with its 26 islets 4308 by
  2406 m and 4.99 km2. Mount Ihu 642 m. The Mangai's rim 380 m, its crater floor 316 m.
- This is a gameplay scale, not canon. Against 489.09 by 243.86 km the reduction is about 1:123 in length and
  about 1:103 in width. Against the 48.9 by 24.4 km reading it is about 1:12 and 1:10.
- The owner's PDF had proposed "an approximately 2 km bounding extent as a proposed gameplay scale, not a canonical
  measurement"; the owner's later targets (about 4000 m by 2200 to 2400 m) replace it.
- Proportion check: the mainland is 1.68 times longer than wide (1.79 with the islets). The official figures give
  357:178, that is 2.01, and research 01 measured about 1.9 on Faber's painting. The built island is short for its
  width; the owner's width target (2200 to 2400 m for 4000 m of length, 1.67 to 1.82) accepts it. The cause is not
  established: the reconstructed ends (4.2) or the proportions of the later painting. Open question (9.4).
- An alternative reading, not applied: if "real-world metres" were meant against a canon Toa of 2.19 m (3.1) and
  not against TOAKU's 3.6 m, every target would be 1.64 times larger in engine units. It is the owner's to decide.

### 3.3 The characters against the island

| Character | Height | Body radius | Run speed | The mainland is |
|---|---|---|---|---|
| TOAKU | 3.6 m | 0.9 m | 6.2 m/s | 1105 of him long, 657 wide |
| SUPER TAHU | 3.0 m | 0.75 m | 7.4 m/s | 1326 long, 788 wide |
| DREADNOUGHT | 5.2 m | 1.35 m | 5.6 m/s | 765 long, 455 wide |
| TONUA (Matoran-sized) | 1.75 m | 0.45 m | 7.5 m/s | 2273 long, 1351 wide |

- The characters are not scaled with the island: sizes, animations, reaches and speeds are untouched.
- Landforms beside them: Mount Ihu (642 m) is about 178 TOAKU heights, the Mangai's rim (380 m) about 106.
  A 2.19 m Toa reduced 1:123 would stand under 2 cm tall; the fighters are 3.0 to 5.2 m, so the land is still a
  miniature of the canon island, but no longer of a village.
- TONUA at 1.75 m is 0.58 of SUPER TAHU's height. That sits inside the range of the two reported Matoran answers
  in 3.1 (0.33 to 0.63 of a Toa). A villager is half of TOAKU.

### 3.4 Travel times

Measured, not estimated: the shortest walk under the game's movement rules, found over the built height grid by
`tools/matanui/07_travel.py` (every pair in `out/travel.json`). Metres on foot and minutes at TOAKU's 6.2 m/s;
Ta-Koro and Ga-Koro include the straight stretch their bridge and causeway will carry.

| From / to | Ga-Koro | Po-Koro | Le-Koro | Ko-Koro | Onu-Koro | Kini-Nui |
|---|---|---|---|---|---|---|
| Ta-Koro | 945 m, 2.5 min | 2047 m, 5.5 | 2025 m, 5.4 | 2024 m, 5.4 | 1955 m, 5.3 | 1546 m, 4.2 |
| Ga-Koro | | 1378 m, 3.7 | 2002 m, 5.4 | 1759 m, 4.7 | 1290 m, 3.5 | 1426 m, 3.8 |
| Po-Koro | | | 2643 m, 7.1 | 1643 m, 4.4 | 698 m, 1.9 | 2057 m, 5.5 |
| Le-Koro | | | | 1302 m, 3.5 | 2195 m, 5.9 | 671 m, 1.8 |
| Ko-Koro | | | | | 947 m, 2.5 | 691 m, 1.9 |
| Onu-Koro | | | | | | 1556 m, 4.2 |

- For the other characters multiply the time by 1.11 (DREADNOUGHT, 5.6 m/s) or 0.84 (SUPER TAHU, 7.4 m/s).
- North cape to south cape: 4505 m on foot (4085 m straight), 12.1 min for TOAKU, 13.4 for DREADNOUGHT, 10.1 for
  SUPER TAHU. West coast to east coast: 2578 m, 6.9 min. A tour of the six villages and the temple from the
  beach: 6200 m, 16.7 min.
- Shortest pairs: Le-Koro to Kini-Nui (1.8 min), Ko-Koro to Kini-Nui and Po-Koro to Onu-Koro (1.9 min). Longest:
  Po-Koro to Le-Koro (7.1 min).

### 3.5 Structure clearances and settlement sizes

- Structures are built at the characters' scale, not the island's. Wherever a fighter must pass, a gate, bridge,
  walkway or deck is at least 6 m clear in width and 7.5 m clear in height, and 10 m wide where a fight is
  expected. The largest fighter is 2.7 m across and 5.2 m tall; two fighters pass at 6 m (D-29, replacing the 4 m
  by 6 m of D-03).
- No interiors are required. Huts are exterior shells.
- Working sizes, the owner's of 2026-12-03:
  - a dwelling is 5 to 8 m across; at those widths a domed hut stands 3.3 to 5.3 m tall with a doorway of about
    1.5 by 2.4 m for a 1.75 m figure, and a fighter does not fit through it;
  - Le-Wahi's giant trees stand 25 to 50 m, ordinary tropical trees 8 to 20 m;
  - a place where a fight is expected keeps a clear floor about 60 m across (the game's arena-wide effects reach
    42 m from the fighter).
- Settlement grounds (the owner's targets, laid in the terrain as level ovals): Ta-Koro's rock 180 by 150 m usable
  in a Lake of Fire of 320 by 280 m; Ga-Koro 200 by 180 m; Po-Koro 250 by 200 m; Le-Koro 220 by 220 m with its
  platforms; Onu-Koro's main cavern 250 by 200 m; Ko-Koro 180 by 150 m; Kini-Nui 120 by 120 m. None of these is a
  canonical measurement: no source gives the size of any village (3.1).

### 3.6 What the scale does to canon proportions

- Relief is exaggerated on purpose. The highest sample (642 m) is about 16% of the mainland's length. On Faber's
  side profile the volcano is about 12% of the drawn length (inference of research 01).
- Mount Ihu is the highest point, as every text has it (4.6): 642 m against the Mangai's 380 m. Faber's early side
  profile, which draws the volcano taller, is not followed.
- No stated size survives the reduction. A 305 m Lava Falls would be nearly as tall as the Mangai; reduced 1:123
  it would be 2.5 m. Every height and width in section 5 is a gameplay figure.
- Positions quoted as fractions of the island's width carry over. Kilometre figures do not.

## 4. Island geography as implemented

### 4.1 Frames, grid and files

- Map units (u east, v south) are pixels of the comparative map at 1000 px width. The local crop is that map's
  centre at half resolution: crop pixel (px, py) is map (2 px, 2 py). The canvas runs from v -260 to v 1260 to
  hold the reconstructed north and south.
- World metres: x = (u - 500) * 2.96, z = (v - 500) * 2.96, y up, sea level y = 0 (`world.py`; the first build
  used 1.6).
- Grid: 1025 by 1569 height samples 3 m apart (x -1536 to 1536, z -2352 to 2352), drawn as a quadtree of tiles of
  32 by 32 cells. Heights are stored in 0.02 m steps from -40 m.
- Pipeline in `tools/matanui/`: `00_coast.py` (coast mask), `01_terrain.py` (heights, water, lava, pads, routes),
  `02_surface.py` (16 ground materials, tint, baked sun shadow), `06_scatter.py` (rocks, trees, plants, the
  canopy), `04_check.py` (the walk test), `03_export.py` (`island.json`, `height.bin`, `mat.bin`, `fluid.bin`,
  `fluidh.bin`, `regions.bin`, `surface.png`, with `props.bin`), `07_travel.py` (measured size and walking times),
  `08_chart.py` (the map screen's chart, painted from the island as built), `05_textures.py` (the ground texture
  sheet), `kits/` (the models). `layout.py` holds every authored position,
  in map units; sizes that belong to a body (a route's floor, a village's ground) are in metres.
- **Figures in 4.2 to 4.11 that were measured on the first export** (distances, world coordinates, heights other
  than a site's own level) describe an island 1.85 times smaller across and about 1.35 times lower. The positions
  in map units, the relationships and the reasoning stand. Current measurements: the development report,
  sections 2.2, 2.3 and 3.4.
- Sun: fixed at azimuth 245 degrees (west-south-west) and elevation 42 degrees; large shadows are baked. The
  vector towards the sun in `island.json` is [-0.67352, 0.66913, 0.31407] (west, up, south). The script gives the
  reason: "Ta-Koro sees the Mangai against the light". No source states a time of day or a sun position
  [UNKNOWN]. The local images show mixed light: an orange sky behind the Mangai [SEEN ta-koro-entrance-mangai],
  dusk at the Po-Koro gate [SEEN po-koro-gate], clear day elsewhere.
- Multi-level places are physical, with no portals and no loading screens: an underground layer for Onu-Wahi
  under the north-west with cave-mouth entrances, a canopy layer for Le-Koro, Ga-Koro on the water.

### 4.2 Outline: where the coast comes from

- Centre, map v 0 to 1000: traced from the comparative map crop. Its painted base is official art according to
  The Great Archives (2.4); its labels are fan-added [SEEN comparative-topographic-map-crop].
- North of v 0 and south of v 1000: not in the crop. Reconstructed from Christian Faber's early island painting,
  rotated north-up and fitted to the crop through six landmark pairs (the Mangai crater, Naho Bay, the islet off
  the Ta-Koro cape, Lake Kanae, Lake Pala, the western cape of Ko-Wahi) with residuals of 3 to 23 map units, that
  is 5 to 37 m [DESIGN, on SEEN faber-early-island-with-side-profile].
- Low confidence: the hooked spit at the north-east tip and the pointed southern tail with its islets come only
  from the early painting [SEEN faber-early-island-with-side-profile]. The owner's PDF says of that image: "Study
  silhouette and elevation; preliminary art is not a final surveyed map." Text supports only the words "the
  island's northern headland" [DIGEST bs01:Po-Wahi] and islets "off the southern headland" [DIGEST
  bs01:Kumu_Islets].
- One hand correction (`SEA_PATCHES` in `00_coast.py`) opens the inner basin of Naho Bay [DESIGN].
- What both paintings agree on: a broad green south with a bay and islets on its coast; a deep bay cut into the
  north-east coast with islets in its mouth; a fringe of rocky peninsulas and islets along the north-west coast; a
  tan desert filling the north; a volcano mid-way between the west and east coasts, about 40% of the length up
  from the south end, with a snow massif attached to its north-west side [SEEN
  comparative-topographic-map-crop; faber-early-island-with-side-profile].
- Where they differ: the early painting has one red lava channel from the crater to the east coast and a volcano
  taller than the snow range [SEEN faber-early-island-with-side-profile]. The later painting has a grey-brown
  volcanic field running east-north-east from the crater to a bulge of the east coast. A thin dark crack line with
  a few orange flecks runs along it; no continuous lava river is clearly painted at the crop's resolution [SEEN
  comparative-topographic-map-crop].

### 4.3 The six Wahi

As built: each region is a rough polygon in `layout.py`, turned into soft, noisy weights so that borders are 100
to 200 m wide transitions; `regions.bin` holds the six weights per 16 m cell [DESIGN]. A fan map-maker remarks
that canon gives no definitive region borders [DIGEST https://warzone.com/Map/42351-Mata-Nui, fan].

| Wahi | What the sources say about where it is | As built: share of land, area, mean / highest ground | Note |
|---|---|---|---|
| Po-Wahi | "The northernmost and second largest region of Mata Nui by area"; desert and northern headland to the east, canyons and rocks to the west along the Onu-Wahi border [DIGEST bs01:Po-Wahi] | 17.3%, 0.251 km2, 31 m / 90 m | Third largest in the build, behind Ko-Wahi. Disagrees with "second largest" |
| Onu-Wahi | North-west corner, "sharing the island's northern third with larger neighbor Po-Wahi"; mostly underground with a small surface area [DIGEST bs01:Papa_Nihu_Reef; bs01:Mata_Nui_(Location)] | 7.9%, 0.115 km2, 32 m / 54 m | Surface only; the underground layer is separate |
| Ga-Wahi | North-east side around Naho Bay, bordered by Po-Wahi and Ta-Wahi [DIGEST bs01:Ga-Wahi]; the smallest region "because the majority of it was underwater" [DIGEST fw:Ga-Wahi] | 7.8%, 0.114 km2, 30 m / 64 m | Smallest by land, level with Onu-Wahi |
| Ko-Wahi | "Ko-Wahi occupied the western region of Mata Nui"; the Mount Ihu massif runs from the Onu-Wahi foothills south to the Mangai, with the North March between them [DIGEST bs01:Ko-Wahi]; Mount Ihu is "in the center of Mata Nui" [DIGEST https://thegreatarchives.com/encyclopedia/mount-ihu] | 20.7%, 0.301 km2, 129 m / 317 m | Second largest in the build |
| Ta-Wahi | "With Ga-Wahi in the north and Le-Wahi in the south, Ta-Wahi was located near the south-eastern side of Mata Nui"; it follows the Tren Krom Break east from the Mangai to the sea [DIGEST bs01:Ta-Wahi] | 14.6%, 0.212 km2, 60 m / 227 m | Includes the Mangai |
| Le-Wahi | The southern third and the largest region [DIGEST bs01:Le-Wahi]; "on the west of Mata Nui" on the 2001 official website [DIGEST https://thegreatarchives.com/sources/official-bionicle-website-2001] | 31.7%, 0.461 km2, 30 m / 149 m | Largest: agrees |

Adjacency as painted [SEEN comparative-topographic-map-crop]: Po-Wahi touches Onu-Wahi (west), Ko-Wahi (south)
and Ga-Wahi (south-east); Ko-Wahi touches Onu-Wahi (north), Ga-Wahi (east, across the Hura-Mafa River), Ta-Wahi
(south-east, at the Mangai) and Le-Wahi (south); Ta-Wahi lies between Ga-Wahi (north) and Le-Wahi (south and
south-west).

### 4.4 The source maps and where they disagree

The comparative map labels each village once per source map, with a number from [1] to [5]. The legend is outside
our crop, so which map each number stands for is [UNKNOWN]. The owner's PDF: "Alternative Koro labels indicate
discrepancies between original maps, not additional villages." In the crop, [4] is always a long east-west dashed
box and [5] a dashed circle, while [1], [2] and [3] are leader lines that end at a point [SEEN
comparative-topographic-map-crop]; that [4] and [5] mark areas, not points, is our inference [DESIGN].

Positions in map units, read on enlargements of the crop (error about 10 units) [SEEN
comparative-topographic-map-crop]:

| Place | Variants on the map | Spread | What `layout.py` uses |
|---|---|---|---|
| Ta-Koro | Dashed circle centred about (804, 532), radius about 25, on the grey east-coast bulge; two leader ends near (825, 534) and (842, 555) at the coast; a dashed box (824-932, 524-542) that reaches an islet offshore. The four tags are cut off by the crop edge | about 50 units (80 m) | (790, 535): inside the circle, in its west half |
| Ga-Koro | Circle centred about (670, 282); box (592-732, 271-289); leader ends from about (649, 281) to (699, 281). All on the south shore of Naho Bay at its seaward end | about 50 units | (660, 274): inside the circle and the box |
| Po-Koro | The labels are outside the crop. An unlabelled circle centred about (460, 9), radius about 26, cut by the crop's top edge; an unlabelled box (352-564, 48-105); one leader end near (470, 72). They fit the circle-and-box pattern, so they are probably Po-Koro variants [DESIGN] | not known | (455, 45): between the circle and the box |
| Onu-Koro | "(underground)" leader ends [1] at (332, 256) and [2][3] at (312, 249); [5] circle centred about (303, 202); [4] box (170-340, 187-202) across the reef peninsulas | about 55 units | (300, 215): inside the [5] circle, 36 and 52 units from the two "(underground)" points |
| Ko-Koro | Leader ends [1] (257, 444), [2] (210, 461), [3] (205, 477); [5] circle centred about (225, 531); [4] box (120-260, 535-552). All near the west coast | about 90 units north to south | (215, 500): between [3] and the [5] circle |
| Le-Koro | Leader ends [1] and [2][3] and the [5] circle, centred about (427, 864), at the western tip of Lake Kanae; [4] box (300-432, 817-835) to the north-west | about 70 units | (428, 852): inside the circle |
| Kini-Nui | [2] leader end at (390, 640), west of the Mangai; [4] box (540-675, 530-548), north-east of the Mangai where Ta-Wahi meets Ko-Wahi; [5] circle centred about (470, 375), inside the snow massif north of Mount Ihu | about 280 units (440 m): the largest disagreement on the map | (390, 640): variant [2], the one the text supports: "in a valley to the west of the Mangai Volcano" [DIGEST bs01:Kini-Nui] |

Also on the crop: a dashed box (167-475, 575-625) whose label is cut to "...a (underground)[4]". Research 01 reads
it as Mangaia [DESIGN, inference of research 01]. It lies under the southern edge of Ko-Wahi, from the west coast
to just west of the Mangai, and contains the built site of Kini-Nui.

### 4.5 Gazetteer

Every landmark of `layout.py`, with its world position and ground height from the export of 2026-12-02 [DESIGN].
`ev` is the layout's own level (1.3). "Evidence for the position" is this bible's tag. Where the tag is [SEEN]
without a file name, the file is comparative-topographic-map-crop.

| Name | Wahi | x | z | y | `ev` | Evidence for the position | Basis and notes |
|---|---|---|---|---|---|---|---|
| TA-KORO | ta | 464.0 | 56.0 | 11.0 | map | [SEEN] | Inside the dashed-circle variant (4.4). "in the middle of the Lake of Fire, in the shadow of the Mangai Volcano" [DIGEST bs01:Ta-Koro]. Built 481 m from the Mangai's centre |
| LAKE OF FIRE | ta | 489.6 | 105.6 | 2.2 | canon | [DIGEST bs01:Lake_of_Fire]; shape [DESIGN] | Not labelled on the crop. Built as a ring of lava from 48 m to 96 m around the village rock, level y 4.0. The anchor is a point on the ring |
| MANGAI VOLCANO | ta | 8.0 | 208.0 | 187.0 | map | [SEEN] | Painted crater at about map (507, 630). "An active volcano at the center of the island" [DIGEST bs01:Mangai_Volcano]. y is the crater floor |
| TREN KROM BREAK | ta | 192.0 | 240.0 | 70.2 | map | [SEEN] | Label [2] lies along a thin dark crack line, flecked with orange, painted from the crater east-north-east towards the coastal bulge. The texts disagree on what the Break is (8.2) |
| MANGAI LAVA FALLS | ta | 320.0 | 275.2 | 19.6 | map | [SEEN] | Inside the dashed box [4] (537-700, 635-687) on the Mangai's south-east flank. Text: "Falls downstream of Ta-Koro, reaching 1000 feet in height" [DIGEST bs01:Ta-Wahi]; attested for 2003 only (5.1) |
| LAKE PALA | le | 249.6 | 316.8 | 12.4 | map | [SEEN] | Leader end [2] on the painted lake. "north of Kanae Bay and south of the Tren Krom Break" [DIGEST bs01:Lake_Pala] |
| TA-KINI | ta | 224.0 | 164.8 | 68.7 | map | [SEEN] | Leader end [2] at (642, 603), between the volcano and the village, just north of the painted crack line. Look [UNKNOWN] |
| CHARRED FOREST | ta | 489.6 | -16.0 | 1.5 | canon | [DIGEST bs01:Charred_Jungle; bs01:MNOG-W/3]; spot [DESIGN] | Beside the path from the beach to the village, reached "by a much smaller bridge off to the right". Not on the crop. The anchor lies inside the lava ring (4.10) |
| TA-WAHI BEACH | ta | 518.4 | -60.8 | -2.7 | map | [SEEN] | Leader end of "Tahu's landing site[2]" on the east coast. "A beach near Ta-Koro" [DIGEST bs01:Ta-Wahi_Beach]. Anchor 9 m offshore |
| GREAT TELESCOPE | ta | 540.8 | -41.6 | -4.0 | canon | [DIGEST bs01:Great_Telescope]; spot [DESIGN] | On the cliff or outcrop above the beach, up a carved stairway. Anchor 17 m offshore |
| GA-KORO | ga | 256.0 | -361.6 | -8.4 | map | [SEEN] | Inside the circle and box variants on the south shore of Naho Bay (4.4). y is the seabed: the village floats |
| NAHO BAY | ga | 208.0 | -435.2 | -6.5 | map | [SEEN] | Label [2]. The bay opens east. "by far the largest body of water within the island" [DIGEST bs01:Naho_Bay] |
| NAHO FALLS | ga | 160.0 | -316.8 | 0.8 | canon | [DIGEST bs01:Naho_Falls; bs01:Ga-Wahi]; spot from the painted river mouth [SEEN] | Where the Hura-Mafa River meets the bay's southern shore. Not labelled on the crop |
| HURA-MAFA RIVER | ga | 163.2 | -192.0 | 36.4 | map | [SEEN] | Label [2] along the painted river at the east foot of the snow massif. "Ran northward from Mount Ihu to Naho Bay" [DIGEST bs01:Hura-Mafa_River] |
| GA-WAHI BEACH | ga | 332.8 | -323.2 | 1.5 | map | [DESIGN] | No label on the crop names a beach; the name comes from the owner's PDF. Beaches are described only in general (5.2). The `ev` value `map` is not supported |
| GA-KINI | ga | 339.2 | -508.8 | 19.7 | map | [SEEN] | Leader end of "Ga-Kini (underwater)[2]", in the water north of the bay mouth. In the export the point is a headland 19.7 m high (4.10). No text says it is underwater (8.3) |
| PO-KORO | po | -72.0 | -728.0 | 41.3 | map | markers [SEEN]; identity [DESIGN] | Between two unlabelled markers that are probably Po-Koro variants (4.4). "the northernmost village", in "the heart of a large desert", inside the Motara Desert [DIGEST bs01:Po-Koro; bs01:Motara_Desert]. Low confidence (8.4) |
| MOTARA DESERT | po | 184.0 | -752.0 | 17.2 | map | [SEEN] | Label [2] centred about (604, 56) in north-east Po-Wahi; the anchor is 26 units north of it. The desert "covered the vast eastern portion of Po-Wahi" [DIGEST bs01:Motara_Desert] |
| TIRO CANYON | po | -76.8 | -544.0 | 8.9 | map | label [SEEN]; course [DESIGN] | Label [2] centred about (441, 162). The crop shows painted valleys there but no single canyon line; the built course is ours |
| PO-WAHI QUARRY | po | 96.0 | -883.2 | -10.3 | design | [DESIGN] | "A large, canyon-enclosed area" inside the Motara Desert, on a branch path [DIGEST bs01:Po-Wahi_Quarry; bs01:Motara_Desert]. Position [UNKNOWN]. In the export the whole site is below sea level (4.10) |
| PO-WAHI DOCK | po | 400.0 | -611.2 | -5.3 | canon | [DIGEST bs01:Motara_Desert]; spot [DESIGN] | "a dock was also on its eastern coast for transit between Ga-Koro and Po-Koro". Another page puts the dock in Leva Bay on the northern coast (8.4). Anchor 26 m offshore |
| PATH OF PROPHECIES | po | 25.6 | -720.0 | 44.6 | design | [DESIGN] | "The road to Po-Koro's main entrance" [DIGEST bs01:Po-Koro]. Where it starts was not found |
| LEVA BAY | po | 224.0 | -1004.8 | -17.2 | design | [DESIGN] | "A bay located off the northern coast of Po-Wahi" [DIGEST bs01:Leva_Bay]. Not on the crop; placed in the reconstructed north |
| LE-KORO | le | -115.2 | 563.2 | 7.7 | map | [SEEN] | Inside the dashed circle at the western tip of Lake Kanae (4.4) |
| LAKE KANAE | le | -28.8 | 544.0 | 1.5 | map | [SEEN] | Leader end [2] on the painted lake. "in Le-Wahi, south of Mangai Volcano" [DIGEST bs01:Lake_Kanae]. y is the bed; the water is at 2.0 |
| FAU SWAMP | le | -268.8 | 384.0 | 3.6 | map | [SEEN] | Centre of label [2], a label and not a point, in north-west Le-Wahi, where brownish channels are painted |
| KANAE BAY | le | 153.6 | 742.4 | -7.3 | map | [SEEN] | Label [2] on the south coast. "A large bay in southern Le-Wahi" [DIGEST bs01:Kanae_Bay] |
| KUMU ISLETS | le | 64.0 | 1139.2 | 15.0 | early | [SEEN faber-early-island-with-side-profile]; identity [DESIGN] | Outside the crop. "Small islands just south of Kanae Bay" [DIGEST bs01:Kumu_Islets]. Placed on islets drawn off the southern tail of the early painting |
| LE-KINI | le | -144.0 | 392.0 | 36.5 | map | [SEEN] | Leader end [2] at (415, 745), north of Le-Koro. One digest says the Le-Kini was "housed in Le-Koro" (8.5) |
| KO-KORO | ko | -456.0 | 0.0 | 78.7 | map | [SEEN] | Between the leader end of [3] and the [5] circle, near the west coast (4.4). Pad target 104 m; the centre is at 78.7 m (4.10) |
| MOUNT IHU | ko | -144.0 | -48.0 | 315.3 | map | [SEEN] | Label [2] centred about (391, 482): a text label on a snow massif, not a marked summit. The summit's exact place is [DESIGN] |
| NORTH MARCH | ko | -12.8 | 118.4 | 93.3 | canon | [DIGEST bs01:Ko-Wahi]; spot [DESIGN] | The gap that separates the Mount Ihu massif from the Mangai. Not labelled on the crop |
| THE DRIFTS | ko | -320.0 | -76.8 | 169.3 | canon | [DIGEST bs01:The_Drifts]; spot [DESIGN] | Snowfields on Mount Ihu between the cable-car hut and Ko-Koro. Not labelled on the crop |
| KO-WAHI BEACH | ko | -502.4 | -240.0 | -4.2 | map | [SEEN] | "Kopaka's landing site[2]": leader end about (215, 367) on the west coast. The anchor (186, 350) is about 33 units (53 m) from it and 19 m offshore |
| KO-KINI | ko | -144.0 | -120.0 | 272.5 | map | [SEEN] | Leader end [2] about (428, 440); the anchor (410, 425) is about 23 units from it. Look [UNKNOWN] |
| ONU-KORO | onu | -320.0 | -456.0 | 35.5 | map | [SEEN] | Inside the [5] circle; the two points labelled "(underground)" are 36 and 52 units to the south-east (4.4). Layer: under. y is the surface above; no cavern depth is authored |
| PAPA NIHU REEF | onu | -560.0 | -560.0 | -3.1 | map | [SEEN] | Label [2] along the outer islets of the north-west coast |
| ONU-WAHI COAST | onu | -323.2 | -585.6 | 31.0 | map | [SEEN] | Leader end of "Onua's landing site[2]" at (299, 134). In the export the point is 31 m up and 60 m from the sea (4.10) |
| KINI-NUI | le | -176.0 | 224.0 | 45.3 | map | [SEEN] | Leader end of variant [2]; the text agrees (4.4). No source found assigns Kini-Nui to a Wahi; `region: le` is a data convenience [DESIGN] |

### 4.6 Heights

What the sources give:

- Every text found makes Mount Ihu the highest point: "The highest point on Mata Nui" [DIGEST
  https://thegreatarchives.com/encyclopedia/mount-ihu]; "Ko-Koro is cradled in the slopes of Mount Ihu, highest of
  Mata Nui's peaks" (MNOG II dialogue) [DIGEST bs01:MNOG2-W/4, 2003]; "the largest mountain of the island" [DIGEST
  bs01:Ko-Wahi].
- Only Faber's early side profile draws the volcano taller. Research 01 measured the snow range at about 79% of
  the volcano's height there [SEEN faber-early-island-with-side-profile].
- No absolute height was found for any mountain, cliff or fall except the 2003 "thousand-foot" Lava Falls (3.1)
  [UNKNOWN].
- Relief by thirds around the Mangai: the south very flat; the north-west rugged and mountainous with jagged
  coasts and, in the far north, canyons; the north-east intermediate [DIGEST bs01:Mata_Nui_(Location)].
- Shapes: the Mangai is a single ribbed cone on both paintings [SEEN comparative-topographic-map-crop;
  faber-early-island-with-side-profile] and a huge dark flat-topped cone behind the Ta-Koro gate [SEEN
  ta-koro-entrance-mangai]. Mount Ihu is a broad field of snow ridges on the later painting [SEEN
  comparative-topographic-map-crop] and a sharp asymmetric peak in the thumbnail [SEEN mount-ihu].

As built, export of 2026-12-02 [DESIGN]. The terrain is still being tuned.

| Place | Height |
|---|---|
| Highest sample | 322.5 m at world (-146, -56) |
| MOUNT IHU landmark point | 315.3 m (the layout's summit target is 345 m) |
| Mangai | crater floor about 187 m, crater lava about 189 m, rim up to about 230 m (mean about 221 m); the layout's cone target is 255 m |
| Ko-Koro pad | centre 78.7 m; 64 to 112 m inside its 62 m radius, mean 97 m; target 104 m |
| Kini-Nui pad | 45.3 m (30 to 62 m inside its 78 m radius) |
| Po-Koro pad | 41.3 m |
| Le-Koro ground | 7.7 m (1 to 12 m inside its 70 m radius) |
| Ta-Koro rock | 11.0 m, standing in lava at 4.0 m |
| North March | the pass route tops out at about 102 m |
| Land above 150 m (the snowline, which wanders by about 26 m) | 0.117 km2, 8% of the land; above 250 m: 0.017 km2 |
| Land height at the 50th, 75th, 90th, 99th percentile | 35.5, 63, 134, 257 m |
| Land steeper than 38 degrees | 24.6% |

The build follows the texts, with Mount Ihu above the Mangai, against the early profile (section 10, D-09).

### 4.7 Water and lava

| Feature | What the sources give | As built [DESIGN] |
|---|---|---|
| Naho Bay | Cuts deep into the eastern shore, "though not a true lake"; islets in its mouth [DIGEST bs01:Naho_Bay]; [SEEN comparative-topographic-map-crop] | A sea inlet. The Ga-Koro site is 87% water, with the seabed down to -10.6 m |
| Hura-Mafa River | North from Mount Ihu to Naho Bay, entering by Naho Falls [DIGEST bs01:Hura-Mafa_River] | 13 m wide, head at 46 m, lip at 21 m above the bay; the cliff around the falls is raised (ground reaches 33 m within 60 m) |
| Kini-Nui's stream | A stream runs between the temple's two areas and becomes a waterfall not far from the temple [DIGEST bs01:Kini-Nui] | 6 m wide from 47 m, west along the foot of the snow massif to an inlet on the west coast, on the line of a river painted on the map [SEEN comparative-topographic-map-crop]. That the painted river is Kini-Nui's stream is [DESIGN]. No waterfall is authored |
| River into the north-west corner of Naho Bay | Painted, unnamed, coming from Po-Wahi's canyon country [SEEN comparative-topographic-map-crop] | Not built |
| Le-Wahi channels | Painted channels link the Lake Kanae area to Kanae Bay [SEEN comparative-topographic-map-crop] | An outlet 10 m wide south-west through the delta; a 7 m stream from the swamp into the lake |
| Lake Kanae | The island's largest lake; "a narrow arm reached northwest into Fau Swamp" [DIGEST bs01:Lake_Kanae] | About 6,000 m2 at y 2.0, 3.5 m deep. No north-west arm |
| Lake Pala | Second-largest lake; isolated, no waterway to the sea [DIGEST bs01:Lake_Pala] | About 3,300 m2 at y 15.0, 3 m deep, no outlet |
| Fau Swamp | Covers most of Le-Wahi's ground level [DIGEST bs01:Le-Wahi] | One flat of 125 m radius at 2.4 m with pools. Far smaller than the sources' swamp (5.4) |
| Tren Krom Break | A lava river; course disputed (8.2) | A 12 m lava channel from the crater's east notch to the Lake of Fire, within about 20 map units of the painted crack line, then an 11 m outflow from the lake to the sea |
| Lake of Fire | The lava lake that holds Ta-Koro [DIGEST bs01:Lake_of_Fire] | A ring 48 m wide, about 20,400 m2 of lava at y 4.0 |
| Lava Falls | 2003 only (5.1) | A 9 m channel that drops from about 70 m to about 20 m over about 150 m: a slope, not a vertical fall |
| Mangai crater | A glowing crater [SEEN faber-early-island-with-side-profile; comparative-topographic-map-crop] | Lava at about 189 m inside a crater of 30 m radius |
| Snow and ice | Two massive glaciers; Ko-Koro under a block of ice between them [DIGEST bs01:Ko-Wahi; bs01:Ko-Koro] | Snow above about 150 m except on the Mangai's hot cone; snow covers 10.8% of the land and ice 6.0%. No glacier or crevasse geometry is authored |
| Beaches | 5.1 to 5.6 | By region: pale sand; black ash sand in Ta-Wahi; gravel shingle on the reef coast; ice in Ko-Wahi |

Totals in the export: fresh water about 23,100 m2, lava about 28,700 m2.

### 4.8 Natural routes

The layout calls them "valleys, passes and shore passages the terrain keeps walkable (never roads)". Lengths are
polyline lengths from `island.json`; times are at 6.2 m/s. The source column says what the sources give for a
link between the same places. Where it says "none found", the route is entirely [DESIGN].

| Route | Runs, as built | Length, time | What the sources say connects these places | Flag |
|---|---|---|---|---|
| ta_beach | Ta-Koro's bridge head, the Charred Forest, the beach | 123 m, 20 s | 2001: on foot from the beach towards rocky hills and a lava flow; "a much smaller bridge off to the right" leads into the Charred Forest; the lava at the gate is crossed by the bridge of stone platforms [DIGEST bs01:MNOG-W/1; bs01:MNOG-W/3] | 58 m of the line lie on lava: the bridge span |
| ta_ga | The east coast north to Ga-Wahi's beach | 310 m, 50 s | 2001: by Ga-Matoran boat from the beach "to the shores of Naho Bay near Ga-Koro" [DIGEST bs01:MNOG-W/1; bs01:MNOG-W/2]. No land route found | The shore walk is [DESIGN]. 112 m of the line are under the sea |
| ga_west | Along the bay's south cliffs, past Naho Falls, to the bay's head | 355 m, 57 s | A cave behind Naho Falls starts the 2001 way to Kini-Nui [DIGEST bs01:Kini-Nui]. No shore path described | [DESIGN]. 38 m in the sea, 14 m in the river |
| ga_po | Round the bay's head and up into the desert | 624 m, 101 s | Research 01: "Not found for MNOG: any overland route between Ga-Koro and Po-Koro". The 2001 link is the boat to the Po-Wahi dock [DIGEST bs01:Motara_Desert]. In Quest for the Toa Po-Wahi "technically neighbored Ga-Wahi" yet the trip was "much longer and harder than anticipated" [DIGEST https://biosector01.com/wiki/Quest_for_the_Toa_Walkthrough/Chapter_3] | [DESIGN] |
| po_tiro | Po-Koro down into Tiro Canyon | 153 m, 25 s | None found | [DESIGN] |
| tiro_onu | The canyon's west end to the Onu-Wahi coast | 187 m, 30 s | 2001: "The sands give way to the rocks of the mountain", then a tunnel mouth with two Ussal crabs and a long dark tunnel to Onu-Koro [DIGEST bs01:MNOG-W/5] | The surface route is [DESIGN]. The tunnel mouth is not placed |
| onu_ko | The west-coast pass up to Ko-Koro | 515 m, 83 s | The Onu-Koro tunnels have a Ko-Wahi entrance [DIGEST bs01:Onu-Koro]. No surface path found | [DESIGN] |
| ko_le | Down the southern snowfields to Kini-Nui's valley | 353 m, 57 s | No 2001 overland route between Le-Koro and Ko-Koro was found (research 01). 2003: a path from the central crossroads climbs to Ko-Koro, "carved into the uneven rocky terrain", with a rope ladder [DIGEST bs01:MNOG2-W/4, 2003] | 78 m of the line run in the stream |
| kini_le | The jungle floor south to Le-Koro | 288 m, 46 s | 2003: a path from the crossroads enters Le-Koro "through a natural arch in a tree" [DIGEST bs01:MNOG2-W/5, 2003] | [DESIGN] |
| kini_ta | Round the Mangai's southern foot to Lake Pala | 440 m, 71 s | None found | [DESIGN] |
| pala_ta | Lake Pala north-east to the Lake of Fire | 295 m, 48 s | 2003: a suspension bridge "at the cliff's edge" on the Le-Koro path leads into Ta-Wahi [DIGEST bs01:MNOG2-W/7, 2003] | Ends 56 m into the lava ring from the south-west: a second crossing that no source describes |
| ihu_pass | The North March: the saddle between Mount Ihu and the Mangai, to the head of the Hura-Mafa | 387 m, 62 s | The North March separates the two mountains [DIGEST bs01:Ko-Wahi]. The Ta-Koro Guard outpost there "could only be reached by cable car" [DIGEST bs01:North_March] | A walkable pass goes against "could only be reached by cable car": [DESIGN] |
| hura_ga | Down the river valley to Ga-Wahi | 258 m, 42 s | 2001 way to Kini-Nui: the cave behind Naho Falls, a tunnel, the Gate of Ice, then down "into a protected green valley" [DIGEST bs01:Kini-Nui; bs01:Gate_of_Ice] | An open valley replaces the tunnel: [DESIGN]. 44 m in the river |
| le_south | Le-Koro to the southern cape | 377 m, 61 s | None found | [DESIGN] |
| le_east | The south-east lowlands, up the coast to Ta-Wahi | 778 m, 126 s | 2001: a tunnel joins Ta-Koro, Onu-Koro and Le-Koro, signed "TA-ONU-LE-KORO" [DIGEST bs01:MNOG-W/7; bs01:Onu-Wahi] | The surface route is [DESIGN]. Ends at the lava ring from the south |
| po_north | The desert north past the Quarry's mouth to Leva Bay and the spit | 422 m, 68 s | A branch path leads to the Quarry; Pohatu walked from the beaches of Leva Bay to Po-Koro [DIGEST bs01:Po-Koro; bs01:Pohatu_(Generation_1)] | 364 m of the line are under the sea in the export |
| po_dock | The far end of the Path of Prophecies, east to the dock | 377 m, 61 s | 2001: from the Po-Wahi beach "The path to the left" leads to a fork where a stone carver says "take the right road"; the last stretch is the Path of Prophecies [DIGEST bs01:Po-Koro] | 24 m in the sea at the dock end |

What this table shows:

- In the 2001 sources almost no village is reached from another on foot over open ground. The links are a boat
  along the east coast (Ta-Wahi Beach, Ga-Koro, the Po-Wahi dock), tunnels centred on Onu-Koro (to Po-Wahi, to
  Le-Koro, to Ta-Koro, with mouths in Ko-Wahi and on the reef), a cable car from Ta-Koro to the North March, then
  the Drifts on foot to Ko-Koro, and birds from Le-Koro [DIGEST bs01:MNOG-W/1; bs01:MNOG-W/5; bs01:MNOG-W/7;
  bs01:Onu-Koro]. The build's fully walkable surface network is a gameplay decision (section 10, D-11).
- The nearest precedent in the sources is 2003: Mata Nui Online Game II is built around "the crossroads at the
  center of the island", from which a path leads to every region [DIGEST
  bs01:Mata_Nui_Online_Game_II:_The_Final_Chronicle, 2003]. Research 01 judges that hub a game structure
  [DESIGN, inference of research 01]. The layout has no crossroads landmark; four of its routes meet at Kini-Nui.
- Links the sources describe and the layout does not yet place: the cable car and its two stations; the tunnel
  mouths; the boat landings; the cave behind Naho Falls and the Gate of Ice (4.9).

### 4.9 On the maps or in the texts, not in the layout

- Onu-Kini: "Onu-Kini (underground)[2]", leader end about (470, 290), where Onu-Wahi, Po-Wahi and Ko-Wahi meet
  [SEEN comparative-topographic-map-crop].
- Gali's landing site [2]: a small islet in the mouth of Naho Bay at about (705, 227) [SEEN
  comparative-topographic-map-crop].
- Mangaia: the band labelled "...a (underground)[4]" (4.4).
- Kini-Nui variants [4] and [5] (4.4).
- Po-Kini: "Po-Wahi ... also housed the Po-Kini" [DIGEST fw:Kini]; position [UNKNOWN].
- Nui-Rama hive: "Built in Le-Wahi" [DIGEST bs01:Battle_of_Le-Wahi]; position [UNKNOWN].
- Gate of Ice: on the tunnel from behind Naho Falls to the Kini-Nui valley, in Ko-Wahi [DIGEST
  bs01:Gate_of_Ice]; position [UNKNOWN].
- Cable car: lower station near Ta-Koro, top station at the Guard outpost of the North March [DIGEST
  bs01:MNOG-W/7; bs01:North_March]; the line between them is [UNKNOWN].
- Tunnel mouths: at Ta-Koro, in Po-Wahi, in Ko-Wahi, in Le-Wahi and on the Papa Nihu Reef [DIGEST
  bs01:Onu-Koro; bs01:Onu-Wahi]; none has a mapped position [UNKNOWN].
- Great Mine, Great Sundial, Cavern of Light: underground; positions relative to Onu-Koro [UNKNOWN].
- Amaja-Nui, Suva-Kaita and the giant head statue inside the Kini-Nui site (5.7).
- The shore fort of the Lake of Fire, the Amaja Circle on the telescope cliff, the lava fields "to the north,
  beneath the Mangai" [DIGEST bs01:MNOG-W/3] (5.1).
- The central crossroads of 2003 (4.8).
- Three Brothers Bridge: a bridge over a crevice between glaciers in Ko-Wahi (8.6); position [UNKNOWN].
- Names with nothing else found: Lava Lagoon, Temple of Courage, Temple of
  Purity, Temple of Faith, Temple of Peace, Temple of Prosperity, Old Fusa Path, Kraata Cave.

### 4.10 Problems seen in the last export

Measured on the export of 2026-12-02; all [DESIGN]. Listed so they are not mistaken for intent. The terrain is
being revised for them: see 4.11.

1. PO-WAHI QUARRY: the whole 58 m radius is below sea level (mean -9.4 m); the nearest land is 56 m away; the
   Quarry's mouth is below sea level too; 364 of po_north's 422 m are under the sea. The reconstructed north coast
   runs south of where the layout expects land.
2. Anchors that fall in the sea: GREAT TELESCOPE (17 m from land, with ground up to 21.8 m within 40 m), TA-WAHI
   BEACH (9 m), KO-WAHI BEACH (19 m, beside a 34.5 m cliff), PO-WAHI DOCK (26 m).
3. CHARRED FOREST: the anchor is 76 m from the lake's centre, inside the 96 m ring; 68% of a 40 m circle around it
   is lava.
4. GA-KINI: land at 19.7 m, against the map's "(underwater)".
5. ONU-WAHI COAST (Onua's landing site): 31 m up and 60 m inland, a cliff top and not a landing shore.
6. Ko-Koro pad: 64 to 112 m inside its radius, centre at 78.7 m against a target of 104 m; route grading cuts it.
7. Le-Koro pad: dry ground at 1 to 12 m, 12% water, at the lake's western tip. The centre of the swamp flat is
   234 m to the north-west and its edge about 110 m away. The village stands beside the lake and the swamp, not
   over them (5.4).
8. Po-Koro: 73 m from the reconstructed north coast and west of the dune zone (5.3).
9. Three routes reach the lava ring of Ta-Koro (from the north, the south-west and the south). The sources
   describe one bridge (5.1).
10. Route lines in water: ta_ga 112 m in the sea, ga_west 38 m, ko_le 78 m in the stream, hura_ga 44 m in the
    river.
11. Sampled along the straight polylines of `island.json`, several routes show 10 m steps much steeper than the
    32% grading target. This may come from sampling between control points and not along the graded curve.
    Check in the engine.
12. "MANGAI LAVA FALLS" is a sloping channel (4.7).
13. ONU-KORO has no cavern floor or depth authored; the surface above it is at 19.5 to 45.5 m.

### 4.11 Revision in progress (2026-12-03)

The terrain was being revised while this bible was finished. Sections 4.5, 4.7, 4.8 and 4.10 record the export
of 2026-12-02 and were not measured again (D-25). Decisions of 2026-12-03, all [DESIGN]:

| Decision | What changes | Answers item of 4.10 |
|---|---|---|
| D-21 | Relief fades to the shoreline everywhere; real beaches at Ta-Wahi Beach, south-east of Ga-Koro, on Leva Bay's inner shore, at Ko-Wahi Beach and in Onua's landing cove; shore landmarks snapped onto land | 2, 5 |
| D-17 | Ta-Koro keeps one bridge, on the lake's north-north-east side; the lake's radius becomes about 86 m | 9 |
| D-18 | Southern routes cross the lava river west of the lake on one natural crust bridge and join the north shore | 9 |
| D-19 | The Charred Forest moves to the plain west and north-west of the lake | 3 |
| D-13 | The Lava Falls become a real drop into a pool | 12 |
| D-22 | The Quarry moves inland to about world (230, -690); a four-way junction at about world (110, -760); one dock on Leva Bay's inner shore; po_north and po_dock replaced; the dune zone widened west | 1, 8, and the dock of item 2 |
| D-23 | Ko-Koro's pad returns to 104 m; routes become broad natural grades | 6, 11 |
| D-24 | Ga-Kini's anchor moves into the water | 4 |

Still open after these: item 7 (Le-Koro stands beside the water, not over it), item 10 (route lines in water)
and item 13 (no depth for Onu-Koro's cavern). After the next export, measure again and replace the tables of 4.5
to 4.8, the travel times of 3.4 and the figures of 3.2 and 4.6.

## 5. The regions

Sections 5.1 to 5.7 each stand alone. Positions and built heights are in 4.5. Palettes are colours of the local
image copies. Every "Modelling brief" is [DESIGN] from its first line to its last: sizes in metres at gameplay
scale, proposed for review. Quotations from the owner's PDF are marked "PDF brief": the PDF is a brief, not a
source.

### 5.1 Ta-Wahi

Tags use `bs01:X` = https://biosector01.com/wiki/X , `fw:X` = https://bionicle.fandom.com/wiki/X and
`bs01:MNOG-W/n` = https://biosector01.com/wiki/Mata_Nui_Online_Game_Walkthrough/Chapter_n (1.3).

**Identity.** The fire region, "in the eastern part of the island", between Ga-Wahi to the north and Le-Wahi to
the south [DIGEST bs01:Ta-Wahi]. Its line is the Mangai volcano, a lava river running east, a lava lake holding a
walled village on a rock, a burnt forest and a beach of "volcanic sand and steep black cliffs" [DIGEST
bs01:Ta-Wahi]. PDF brief: "Volcanic fortress country. Contrast a dark basalt landscape with incandescent lava,
ash and the silhouette of a burned jungle."

**Places.**

| Place | What the sources and images give | Not known |
|---|---|---|
| Mangai Volcano | "An active volcano at the center of the island" [DIGEST bs01:Mangai_Volcano]. A huge dark cone with a flat top fills the sky behind the village gate [SEEN ta-koro-entrance-mangai]. A single ribbed cone with a red-flecked crater on both maps [SEEN comparative-topographic-map-crop; faber-early-island-with-side-profile]. "Burning lava streams flow down the mountain in the area around the village" [DIGEST, page uncertain, research 02 section 1.0]. Farmers "drained lava from volcanic areas such as the Mangai Volcano and used it for heating of homes, or hardened it and crafted tools" [DIGEST bs01:Lava_Farmer]; "most of the people in Ta-Koro farm the lava fields to the north, beneath the Mangai" [DIGEST bs01:MNOG-W/3] | Height, crater shape and size, summit look, any farm structure [UNKNOWN] |
| Lake of Fire | The lava lake Ta-Koro rests on. "The entrance to the Lake was guarded by a small fortress commanded by the Ta-Koro Guard." [DIGEST bs01:Lake_of_Fire] | Size, shape, open sky or cavern [UNKNOWN]. One page puts the lake "inside Mangai Volcano" (8.2) |
| The bridge | "was made of several stone platforms that could be raised and lowered into the lava" [DIGEST bs01:Lake_of_Fire], worked "from the Ta-Koro fortress at the lake's edge" [DIGEST bs01:Ta-Wahi]. In the 2001 game a guard says to "use the winch room if the bridge is down", and: "I pull on the lever and the bridge stones start rising up out of the lava." [DIGEST bs01:MNOG-W/3]. Fandom calls it "a retractable stone-pillar bridge" [DIGEST, Fandom page uncertain] | Length, number and shape of the platforms [UNKNOWN] |
| Ta-Koro, walls and gate | "The village's exterior was designed like a fortress so that its people could better defend themselves", with "high, fortified walls" [DIGEST bs01:Ta-Koro]; "a fortified city at the base of the volcano"; the gate lifts once the bridge is up [DIGEST bs01:MNOG-W/3]. The one large screen shows a tiered gatehouse of dark grey masonry, a rectangular doorway glowing orange-red, pointed crags above it, many small round-topped windows glowing amber, flame-shaped torches on brackets, a brazier bowl on a post, and dark flagstones with pools of amber light [SEEN ta-koro-architecture-mnog]. The thumbnail shows a low gate wall with an arched glowing doorway between two taller masses [SEEN ta-koro-entrance-mangai] | Wall height, plan. Research 02: "No source mentions towers"; whether the taller masses in the thumbnail are towers or rock cannot be told at 185 px |
| Ta-Koro, huts | "the living structures for the Ta-Matoran were built from cooled lava" [DIGEST bs01:Ta-Koro]; "the majority of which were built into the walls"; Vakama "influenced the design of the individual huts" [DIGEST bs01:Ta-Koro; bs01:Matoran_Homes, page uncertain]. One hut is visible: a pale grey dome with round portholes and horizontal bands on a low base, beside three pillars with flame-shaped tops [SEEN ta-koro-architecture-mnog]. From memory, the game's village is a small walled compound of low rounded huts with glowing openings [RECALLED, research 02] | Hut count and layout [UNKNOWN] |
| Vakama's hut | Only "a fire-lit room" [DIGEST bs01:MNOG-W/3]. A concept image titled "Vakama's hut" is listed in https://biosector01.com/wiki/Gallery:Concept_Art (not viewed) | Exterior [UNKNOWN] |
| Ta-Suva | "In the center of the village also lay the Ta-Suva, where Tahu stored Kanohi and his Nuva Symbol" [DIGEST fw:Ta-Suva] | Shape for 2001 [UNKNOWN]. From memory a village Suva is a low stone dome displaying Kanohi [RECALLED, research 04] |
| Tunnel mouth | A closed tunnel entrance inside the village; later the tunnel to Onu-Koro and Le-Koro [DIGEST bs01:MNOG-W/3; bs01:MNOG-W/7] | Look, far end [UNKNOWN] |
| Tren Krom Break | "A lava river on the border between Ta-Wahi and Ko-Wahi, famous for its Ignalu Lava Surfing competitions"; "The Cable Car spanned the Break" [DIGEST bs01:Tren_Krom_Break]. Against that: the region's heart "followed the Tren Krom Break eastward to the sea from the Mangai Volcano" [DIGEST bs01:Ta-Wahi], and "a large lava flow ran from the volcano's eastern side to the sea, separating the south and northeast" [DIGEST bs01:Mata_Nui_(Location)]. One red channel from the crater to the east coast [SEEN faber-early-island-with-side-profile]; a thin dark crack line with orange flecks [SEEN comparative-topographic-map-crop] | Width, depth, banks [UNKNOWN]. Which of the two it is: 8.2 |
| Cable car | One end "at the North March in Ta-Wahi and the other near Mount Ihu in Ko-Wahi" [DIGEST bs01:Tren_Krom_Break]; "a transportation device used by the Guard and Sanctum Guard" [DIGEST bs01:Items_in_the_Mata_Nui_Online_Game]; a guard blocks it until the player carries the Guard's insignia [DIGEST bs01:MNOG-W/7] | Design of the car, cable and stations [UNKNOWN] |
| Charred Forest | "A forest of burnt trees"; fires in a battle "burned all the green trees" [DIGEST bs01:Charred_Jungle]. It was "once a lush jungle" and the fire left "the trees twisted and black" [DIGEST fw:Charred_Forest]. In the game it is reached by "a much smaller bridge off to the right" of the beach path, and "someone has marked some of the trees along the path with an 'X'" [DIGEST bs01:MNOG-W/3]. Its trunks "did not burn in molten magma" and are cut into lavaboards [DIGEST fw:Lavaboard]. Slender black leafless trunks, leaning, over deep red glowing ground with black fallen logs and grey haze [SEEN charred-forest] | Extent, tree height. A southern placement appears only in a fan role-play wiki [DIGEST https://bzprpg.fandom.com/wiki/The_Charred_Forest, fan] |
| The beach | "At Ta-Wahi's edge was an unnamed beach with volcanic sand and steep black cliffs; carved into the cliff was a statue of a face representing Mata Nui (which concealed a portal into the Bohrok Nest)." [DIGEST bs01:Ta-Wahi_Beach; fw:Ta-Wahi_Beach, page uncertain]. "Ta-Wahi Beach" is not an official name [DIGEST bs01:Ta-Wahi_Beach]. In the game: "a large, opened Toa Canister", "large footprints in the sand leading away" toward "a field of volcanic rock", ending where "a fresh flow of lava meets the sea, steam blowing across the rocks"; "A bird circles an unusual rocky outcropping" [DIGEST bs01:MNOG-W/1] | Whether the carved face shows in the 2001 game: research 04 cites the walkthrough for "a large stone face carved into the side of the cliff", research 02 says it is not stated. Canister size and shape [UNKNOWN] |
| Great Telescope and Amaja Circle | "A staircase carved into a side cliff gave access to the Amaja Circle and the mysterious Great Telescope at the cliff's summit." [DIGEST bs01:Ta-Wahi_Beach]; the telescope is "located on top of the stairway on the beach, on a side opposite to the stones." [DIGEST bs01:Great_Telescope]; "Near the top, the stone is smooth and conical." [DIGEST bs01:MNOG-W/1]; "Around the telescope's base are several pictures" of constellations, each with a red star [DIGEST bs01:Great_Telescope]. A pale truncated-pyramid stone base with small marks carries a dark jointed arm with a green faceted lens; pale sky, sandy ground and a strip of sea behind [SEEN great-telescope]. An Amaja Circle is a sand pit with stones [DIGEST fw:Amaja_Circle] | Size, material, mount, number of base panels (the image is 92 px wide) [UNKNOWN] |
| Ta-Kini | "The Temple of Fire in Ta-Wahi, built by the Ta-Matoran in honour of Toa Mata Tahu." [DIGEST bs01:Ta-Kini]. The Lake of Fire "served as the site of Ta-Koro and Ta-Kini" [DIGEST bs01:Ta-Wahi]; the map puts it between the volcano and the village (4.5). Shown only in the 2003 console game | Shape, size, site: no 2001 depiction found [UNKNOWN] |
| Lava Falls (2003) | "Falls downstream of Ta-Koro, reaching 1000 feet in height; Tahu Nuva saved Takua here" [DIGEST bs01:Ta-Wahi, 2003]; "the spectacular thousand-foot Lava Falls", surfed "down the sheer vertical face" [DIGEST https://wallofhistory.com/read/ridingthewave/, 2003]. Research 02: "Attested only for 2003. No 2001 source names it" | Position: "downstream of Ta-Koro" against the map's box on the Mangai's flank (8.2) |
| Wall of History, Kolhii stadium (2003) | "Built in Ta-Koro shortly after the Bohrok-Kal's unsuccessful attempt" [DIGEST bs01:Wall_of_History_(Location), 2003]; "After the Bohrok-Kal, the Ta-Matoran built a large kolhii stadium" [DIGEST bs01:Ta-Koro_Kolhii_Stadium, 2003] | Not on the 2001 baseline |
| North pass | "an icy pass where Ta-Wahi meets Ko-Wahi" [DIGEST https://wallofhistory.com/read/kokoro/] | See the North March in 5.5 |

**The film against the game.** The 2003 film still shows khaki block masonry with a checker of recessed squares,
a crenellated tower and flat pale ground [SEEN ta-koro-courtyard-mask-of-light]: lighter and sandier than the
game's dark grey. From memory, the film's Ta-Koro is a tall dark-rock fortress on an island, entered across a long
row of stone columns that rise from the lava, with a Kolhii arena inside [RECALLED, research 02]. No search result
compares the two designs.

**Palette** (colours of the local copies).

| Element | Colours | Image |
|---|---|---|
| Masonry and rock, game | #343434, #544e4d, #6d6462, near-black #030201 | ta-koro-architecture-mnog |
| Window and torch light | amber #e7b534; orange #9e6418; doorway #b55931 | ta-koro-architecture-mnog |
| Hut shell | pale grey #c0bcb7 | ta-koro-architecture-mnog |
| Volcano and sky | rock #46413e, #7f7b77; sky #f09b40; shadow #774421 | ta-koro-entrance-mangai |
| Burnt forest | trunks #2b2726; ground glow #832304, #5c210e; haze #6a5e5f, #afa6a6 | charred-forest |
| Film masonry (2003) | #98916d, #b1ae87, #7d7557, shadow #464031 | ta-koro-courtyard-mask-of-light |
| Telescope | base #b2a691, #898277; arm #3c3935 | great-telescope |
| Map colour of the region | grey-brown #958e6f, #787358 | comparative-topographic-map-crop |

**Ground and rock.** Sources: volcanic sand, black cliffs, "a field of volcanic rock", lava flows [DIGEST
bs01:Ta-Wahi; bs01:MNOG-W/1]. Build materials: basalt (60, 56, 58), ash (104, 92, 86), lava crust (44, 32, 30);
beaches of black ash sand [DESIGN]. Green lowland is painted north and south-east of the grey field [SEEN
comparative-topographic-map-crop], so the region's edges grade into grass and jungle floor [DESIGN].

**Do.**

- Keep three values only: near-black rock, mid-grey ash, incandescent lava. Light comes from below and from
  torches; torches are the village's main light [DIGEST fw:Ta-Koro].
- Build the gatehouse in tiers of dark masonry with small round-topped amber windows [SEEN
  ta-koro-architecture-mnog].
- Make the bridge read as separate stone platforms standing in lava.
- Fill the Charred Forest with leafless black trunks, fallen logs and glowing ground only.
- Show steam where lava meets the sea.

**Do not.**

- No living jungle trees in the Charred Forest (PDF brief: "do not distribute living jungle trees through it").
- No "shiny futuristic steel or uniform cubes" (PDF brief).
- No Wall of History, Kolhii stadium or Nuva symbol on the 2001 baseline. The PDF brief asks for "a Kolhii field"
  in Ta-Koro; that conflicts with the baseline (section 10, D-07).
- Do not mix the film's khaki blocks with the game's dark grey in one village without a logged decision.
- No ordinary arched stone bridge at the gate.
- Do not let lava and walkable ground share a colour: the PDF brief asks to "Keep navigable safe surfaces distinct
  from lava."

**Modelling brief** [DESIGN].

- **As built (2026-12-03, D-32 to D-35; the development report's 3.7 has the table).** Village rock: 198 by
  168 m, its ground 180 by 150 m level at y 14, 9 m above the lava, paved in dark flags. Wall ring 2.2 m inside
  the ground's edge: 35 sections of 12.4 m, 10 m to the upper ledge, a tower of 17 or 20.5 m at every joint. One
  gate on the north-north-east side facing the bridge, clear opening 6.5 by 8 m. Dwellings in 21 of the wall's
  sections; 22 free-standing domed huts of 5 to 8 m; a court clear to 26 m from the middle. The middle is kept
  empty for the Ta-Suva (6 m footprint), and a wall section opposite the gate for the closed tunnel doorway: both
  wait for a reference (`MATA_NUI_EXTERNAL_ASSETS.md`).
- Bridge: one only, on the lake's north-north-east side, facing the approach from the beach, so that the Mangai
  stands behind the fortress for someone arriving (D-17). As built: 75 m of walkway, 66 m of it over lava, on six
  piers of 11 by 10.8 m with 0.5 m seams. One continuous collision deck 9 m wide under the visible platforms;
  the seams are visual only. Raised state is the default.
- Shore fort: a lesser gate at the bridge head on the rim and a closed house beside it (the winch room),
  exterior only.
- Routes from the south do not cross the lava ring. They cross the lava river west of the lake on one natural
  crust bridge, a roofed lava-tube stretch, then follow the lake's north shore to the bridge head. No source
  describes that crossing: it is a gameplay invention (D-18).
- Mangai: crater radius 30 m with lava at about 189 m; rim near 230 m; radial gullies down the cone; no snow.
- Tren Krom Break: a 12 m lava channel in a rift with basalt banks; give every crossing a rock span at least 6 m
  wide.
- Charred Forest: on the plain west and north-west of the lake, "off to the right" of the approach from the
  beach, reached along the lake's north shore (D-19). Trunks
  8 to 15 m tall, 0.5 to 1 m thick, leaning; at least 5 m between trunks along the route.
- Beach: black sand, an opened canister as a prop (size unresolved), a cliff with a carved stair at least 4 m
  wide up to the telescope. Telescope base about 4 m wide and 3 m high, the arm reaching about 6 m. Amaja Circle
  beside it, about 6 m across.
- Ta-Kini: reserve a 20 m footprint at the anchor. Block out only; no final model until a reference is found.
- Lava Falls: kept at the map's [4] position on the Mangai's south-east flank, as a real drop into a pool (D-13).
  It is a 2003 item: label it so. The fall height is ours; a thousand feet cannot be honoured at this scale (3.6).
- Cable car: reserve a lower station near the shore fort and an upper station at the North March.

**Open questions.**

1. Is the Lake of Fire an open lake near the coast (the map) or inside the volcano (8.2)? The build has it open,
   481 m from the Mangai.
2. Decided on 2026-12-03: one bridge (D-17). Still open: the number and shape of its platforms.
3. Game masonry or film masonry?
4. What the Tren Krom Break is, and whether the lake drains to the sea (8.2).
5. Lava Falls: kept as a labelled 2003 item at the map's position (D-13). The text's "downstream of Ta-Koro" is
   not followed. Owner to confirm.
6. The Charred Forest's place is our choice (D-19). Its real extent is unknown.
7. The carved face on the beach cliff: present in 2001 or only from 2002?
8. Ta-Kini's look and exact site.

### 5.2 Ga-Wahi

Tags use `bs01:X` = https://biosector01.com/wiki/X , `fw:X` = https://bionicle.fandom.com/wiki/X ,
`bs01:MNOG-W/n` = https://biosector01.com/wiki/Mata_Nui_Online_Game_Walkthrough/Chapter_n and `bs01:MNOG2-W/n` =
https://biosector01.com/wiki/Mata_Nui_Online_Game_II_Walkthrough/Chapter_n (1.3).

**Identity.** The water region on the north-east side: "Its central feature was Naho Bay, extending far inland
from the open ocean" [DIGEST bs01:Ga-Wahi]. Fandom calls it the smallest region "because the majority of it was
underwater" [DIGEST fw:Ga-Wahi]. Its village floats on giant plant pads in the bay, under cliffs and a waterfall
carved as a mask. PDF brief: "A coastal tropical region with a village built from giant floating vegetation."

**Places.**

| Place | What the sources and images give | Not known |
|---|---|---|
| Coast and interior | "The coastline was lined with long, sandy beaches surrounded by steep white cliffs, while the interior was split between plains of plentiful vegetation and thick jungle. The entire region had very high humidity." [DIGEST, page uncertain, research 02 section 2.0]. "grasslands and white-sand beaches on its western half"; the northern side "lined with high sandstone cliffs, from which Naho Falls constantly flowed" [DIGEST fw:Ga-Wahi]. Ochre cliffs with green tops above a sandy beach [SEEN ga-koro-on-naho-bay]; pale green-tan lowland on the map [SEEN comparative-topographic-map-crop] | Cliff heights. White cliffs (text) against ochre cliffs (images): 8.3 |
| Naho Bay | "Though not a true lake, it was by far the largest body of water within the island."; it held Ga-Koro, Ga-Kini and Ga-Suva "as well as several underwater caves" [DIGEST bs01:Naho_Bay]; "whirlpools and strong currents" [DIGEST bs01:Ga-Koro]. Turquoise to teal water [SEEN ga-koro-on-naho-bay; ga-koro-plaza-mnog] | Depth; where the caves are [UNKNOWN] |
| Hura-Mafa River | "flowed northward from the slopes of Mount Ihu and emptied out onto its southern shore"; "habitable to Takea sharks for part of its length" [DIGEST bs01:Naho_Bay; bs01:Naho_Falls, page uncertain] | Width, banks [UNKNOWN] |
| Naho Falls and its mask | "At the mouth of the falls, a giant Kanohi Kaukau statue was constructed in Toa Mata Gali's honor" [DIGEST bs01:Naho_Falls]. In the 2001 game "three waterfalls cascade down from a cliff carved into a mysterious mask shape" [DIGEST bs01:MNOG-W/2]. Fandom: the waterfall "was shaped like a Kaukau" [DIGEST https://bionicle.fandom.com/wiki/Ga-Koro_Waterfall]; "the rock face of the falls was sculpted into the likeness of Toa Mata Gali" [DIGEST fw:Ga-Wahi]. "Under the waterfall lay a path to the Kini-Nui" [DIGEST https://bionicle.fandom.com/wiki/Ga-Koro_Waterfall]. "Four musical horns are located in the 'mouth' of the statue where the main fall is" [DIGEST, single digest, unconfirmed]. From memory, the game's backdrop is a giant stone face with the main fall from its mouth [RECALLED, research 02]. 2002: a Pahrak "destroyed the Kanohi Kaukau statue on Naho Falls, and used it as a bridge to Ga-Koro" [DIGEST bs01:Attack_on_Ga-Koro, 2002]. 2003: rebuilt "in the image of a Kanohi Kaukau Nuva" [DIGEST bs01:Kaukau_Nuva, 2003]. The only local image is that 2003 form: a grey-white angular mask set in ochre-gold cliff with streams falling beneath it [SEEN naho-falls-nuva-sculpture]. A waterfall drops from ochre cliffs at the left of the bay view [SEEN ga-koro-on-naho-bay] | The exact form of the 2001 sculpture: no local image shows it. Height of the falls [UNKNOWN] |
| Ga-Koro, pads and walkways | "The village was mainly built on top of huge floating pads growing from the seabed. The huts themselves were made from thick Seaweed, and the various pads were connected by walkways made from a similar material, with one connecting to a gate on the beach" [DIGEST bs01:Ga-Koro]; "the large green floating pads" [DIGEST bs01:MNOG-W/2]. Bright green pad surface with leaf-vein streaks and a walkway of leaf strips [SEEN ga-koro-plaza-mnog]. Green pads with dome huts floating just off a sandy beach [SEEN ga-koro-on-naho-bay] | Number, size and layout of the pads [UNKNOWN] |
| Ga-Koro, huts | "floating green dome buildings"; "a flooded dome building" [DIGEST bs01:MNOG-W/2]. Huts "mostly from seaweed, with a few round windows" [DIGEST fw:Matoran_Homes]; the village was "built from bamboo and durable plants that resembled lily pads and seaweed", also "large durable plants and pieces salvaged from the airships" [DIGEST fw:Ga-Koro]. "Some huts relied on pumps to stay afloat. If the pump stopped working, then the hut sank." [DIGEST, page uncertain, research 02 section 2.4]; "a strange pump-like machine" [DIGEST bs01:MNOG-W/2]. A large hut shaped like a curled giant leaf, a thick green shell with a glossy rim, open at the front onto a pale woven mat of concentric bands; a smaller ribbed dome hut with a dark triangular opening; a pale frame loom [SEEN ga-koro-plaza-mnog] | Hut count [UNKNOWN] |
| Gate | 2001: a stone gate on the beach with a weight mechanism (stones into a shell basket, an inner circle turns, it opens when two blue markers line up); "a portcullis" bars the entrance; the counterweights are Mata Nui stones [DIGEST bs01:MNOG-W/2; bs01:Mata_Nui_Stone]. 2003: "reconstructed and moved from the shore" [DIGEST bs01:Ga-Koro, 2003] | Its look: not resolvable in the thumbnail [UNKNOWN] |
| Gardens, boats, defences | "Harakeke plants and Bamboo" grow from the pads; "floating Harakeke gardens" [DIGEST bs01:Ga-Koro]. "the Ga-Matoran's boat" [DIGEST bs01:MNOG-W/1]. The Guard ringed the village "with sharpened bamboo poles during the Dark Time" [DIGEST bs01:Ga-Koro_Guard] | Boat design [UNKNOWN] |
| Ga-Suva | "Shrine to Toa Gali" [DIGEST fw:Ga-Suva] | Shape, site [UNKNOWN] |
| Ga-Kini | "The Temple of Water in Ga-Wahi, built by the Ga-Matoran and dedicated to Toa Mata Gali" [DIGEST https://www.biosector01.com/wiki/Ga-Kini]. The map labels it "Ga-Kini (underwater)[2]", in the water north of the bay mouth [SEEN comparative-topographic-map-crop]. Research 02: "No result says Ga-Kini is underwater" | Look [UNKNOWN]. Underwater or not: 8.3 |
| Gali's landing | Gali "arrived in the waters of Ga-Wahi" [DIGEST bs01:Gali_(Generation_1)]. The map marks "Gali's landing site[2]" on an islet in the bay mouth [SEEN comparative-topographic-map-crop] | |
| MNOG II places (2003) | Hahli's, Amaya's and Nireta's huts; the East Garden, where "small seashells can often be found"; "West of Nireta's hut is the shipyard." [DIGEST bs01:MNOG2-W/1, 2003]. An underwater scene of tall green blades, rounded stones and dark bulbous shapes with light dots [SEEN east-garden]. "Old Fusa Path" surfaced in gallery captions only; "Amaya's jetty" returned no result | Not on the baseline |

**Palette** (colours of the local copies).

| Element | Colours | Image |
|---|---|---|
| Pad surface | #058c05, #029402 | ga-koro-plaza-mnog |
| Hut shell | dark #022201; mid #177015; light #57a54f | ga-koro-plaza-mnog |
| Woven mat | #cbcc68, shadow #b09b37 | ga-koro-plaza-mnog |
| Water | #198273, #0a6a8b; in the bay view #0eabc1 | ga-koro-plaza-mnog; ga-koro-on-naho-bay |
| Sky | #abc5cb to #ddece9 | ga-koro-plaza-mnog |
| Cliffs and beach | #dbc181; cliff tops #178321 | ga-koro-on-naho-bay |
| Cliff at the falls (2003 image) | #cca040, #f8cb67; water #66a5b2, #1a7499 | naho-falls-nuva-sculpture |
| Underwater (2003 image) | #007279, #019294, #034938, #78d5b8 | east-garden |

**Ground and rock.** Sources: sandy beaches, cliffs called white on one page and sandstone on another, plains
and jungle inland (table above). Build materials: beach sand (214, 198, 156), tan cliff (192, 164, 114), grass
(104, 148, 72), jungle floor (62, 94, 46) [DESIGN]. The cliffs follow the images, pale ochre, until a 2001 image
shows otherwise (D-26).

**Do.**

- Make the pads read as living leaves: veins, a raised rim, stems going down to the seabed.
- Shape huts as curled leaves and ribbed domes with round windows; lay woven mats on the pads.
- Keep the mask-shaped falls the dominant landmark of the bay.
- Plant bamboo and Harakeke on the pads and along the beach (section 6).

**Do not.**

- "no generic wooden stilt village" (PDF brief).
- No Nuva-form mask on the falls: the PDF brief says "do not confuse Mata and Nuva versions". Image
  naho-falls-nuva-sculpture is the wrong year.
- No Kolhii pad, shipyard or MNOG II huts on the baseline.
- No palm trees as a default: none is attested for Ga-Wahi.
- Do not moor the village far out in the bay: that is the 2003 state ("placed further into the water" [DIGEST
  bs01:Ga-Koro, 2003]).

**Modelling brief** [DESIGN].

- **As built (2026-12-03, D-36; the development report's 3.8 has the table).** Twelve pads inside the 200 by
  180 m ground on the bay's inner basin, 186 by 163 m across them: one of 22 m radius, six of 15 m, two of 12 m,
  three of 9.5 m; their tops 0.6 m above the sea with a railed collision surface; the bay under them dredged to
  2.6 m. 22 walkways 6 m wide. Eleven huts: nine leaf shells of 8.4 and 6.8 m, two ribbed domes of 5.2 m. The
  gate stands on the beach south of the village at the head of a 50 m shore walkway: a plain stone frame, clear
  opening 6.5 by 8 m, a grille drawn up; its mechanism waits for a reference (`MATA_NUI_EXTERNAL_ASSETS.md`
  GA-02). The sizes in the lines below are the first scale's (D-27 to D-29 replaced them).
- Village: inside the 70 m site radius on the bay's inner basin, close to the beach south-east of it. One main
  pad at least 30 m across as the combat floor, five to seven pads of 12 to 20 m, decks 0.6 to 1.0 m above the
  water with a collision surface (PDF brief: "Use a collision surface above the water"). Walkways 4 to 5 m wide.
- Huts: leaf shells 6 to 8 m across and about 5 m high, opening towards the pad's centre; ribbed domes of 5 m.
- Gate: on the beach at the head of the one shore walkway. A stone frame with a clear opening of 5 by 7 m, a
  portcullis drawn up, Mata Nui stones as counterweights. Its style is unresolved (9.3).
- Naho Falls: the river lip is 21 m above the bay and the cliff 24 m or more. Carve the earlier Kaukau form about
  14 to 16 m tall into the cliff, with three streams and the main fall at the mouth. Keep a cave mouth of at
  least 4 by 6 m behind the fall for the way towards Kini-Nui.
- Beach: a real beach on the shore south-east of Ga-Koro (D-21).
- Ga-Kini: underwater, north of the bay mouth, per the map label (D-24). Reserve a footprint only.
- Gali's landing: a small islet in the bay mouth.

**Open questions.**

1. The exact form of the 2001 mask sculpture. Needs a 2001 image.
2. Kaukau statue or a likeness of Gali; southern shore or northern cliffs (8.3).
3. Cliff colour: white, sandstone or the images' ochre (8.3).
4. The gate's look, and how the 2001 gate sits on the beach.
5. Pad count and plan; boat design.
6. Is Ga-Kini underwater, and what does it look like?

### 5.3 Po-Wahi

Tags use `bs01:X` = https://biosector01.com/wiki/X , `fw:X` = https://bionicle.fandom.com/wiki/X and
`bs01:MNOG-W/n` = https://biosector01.com/wiki/Mata_Nui_Online_Game_Walkthrough/Chapter_n (1.3).

**Identity.** The stone region: "The northernmost and second largest region of Mata Nui by area." [DIGEST
bs01:Po-Wahi]. Its terrain is "largely formed by the Motara Desert, with steep sandstone cliffs, mesas and
canyons where there was no sand" [DIGEST fw:Po-Wahi]. Its people carve: statues line the roads and the village
gate is a carved head. PDF brief: "A dry northern desert shaped by rock, sand, erosion and a culture of
monumental stone carving."

**Places.**

| Place | What the sources and images give | Not known |
|---|---|---|
| Motara Desert | It "covered the vast eastern portion of Po-Wahi"; "Included in its expanse was the village of Po-Koro ... the Po-Wahi Quarry, and many great mountains and canyons." [DIGEST bs01:Motara_Desert]. "Dominated by strange cliff formations" [DIGEST, page uncertain, research 02 section 3.1]. Sharp-crested pale dunes under a blue sky, no rock and no plants [SEEN motara-desert]. Tan desert across the north on both maps [SEEN comparative-topographic-map-crop; faber-early-island-with-side-profile] | Dune size. No plant is named for the region [UNKNOWN] |
| Tiro Canyon | "A large canyon in Po-Wahi" [DIGEST bs01:Tiro_Canyon]. It enters the story in 2002, when "Onua dug a tunnel from the canyon to the sea" [DIGEST bs01:Timeline/The_Bohrok_Swarms, 2002] | Position, size and 2001 look [UNKNOWN] |
| Leva Bay and the dock | "A bay located off the northern coast of Po-Wahi", "used as a port for a boat that ferried Matoran between Po-Wahi and Ga-Koro"; "The dock consisted of a spit of stone extending out into the water"; "The Matoran also ran a souvenir stand, selling statues and other items to travelers." [DIGEST bs01:Leva_Bay]. In the game: "A dry, sandy Po-Wahi dock where a solitary merchant is the only one there to greet the player" [DIGEST bs01:MNOG-W/4]. Against that: "a dock was also on its eastern coast for transit between Ga-Koro and Po-Koro" [DIGEST bs01:Motara_Desert] (8.4) | Which coast. Boat and stand design [UNKNOWN] |
| Roads and the fork | From the dock "a stone path" leads to "A stone carver at a fork" [DIGEST bs01:MNOG-W/4]; "a third path led to Po-Koro's coastline, Leva Bay, while the fourth led into the Quarry" [DIGEST, page uncertain, research 02 section 3.0]. The road to Onu-Koro: "The sands give way to the rocks of the mountain", then a "long, dark tunnel" [DIGEST bs01:MNOG-W/5]. "large Mata Nui stones carved by Hafu" stand along the paths [DIGEST bs01:Mata_Nui_Stone] | Where each path runs [UNKNOWN] |
| Path of Prophecies | The road to the village's entrance, carved by Hafu: "Three statues of Matoran heads on either side of the road."; "an intricately-carved arching stone and an enormous Rahi Stone" [DIGEST bs01:Path_of_Prophecies]. Against that: "flanked on either side by six large statues of maskless Matoran heads" [DIGEST bs01:Po-Koro] (8.4) | Statue count, length [UNKNOWN] |
| Po-Koro, gate | The entrance is "carved into the mouth of a large Matoran head" [DIGEST bs01:Path_of_Prophecies]. The village is "surrounded by huge rocks and there was only one entrance in" [DIGEST fw:Po-Koro]. A large carved stone head with a glowing doorway at its mouth, grey-blue stone, jagged tan rock with navy shadows, a stack of carved blocks at the left, dusk light [SEEN po-koro-gate] | Size of the head [UNKNOWN] |
| Po-Koro, huts | "The Po-Matoran carved their houses out of stone" [DIGEST bs01:Po-Koro]; "domed huts hewn from stone and sand" [DIGEST fw:Po-Koro]; "Organic-looking shelters built from rock and sand, which blend into the desert" [DIGEST, page uncertain, research 02 section 3.5]. Smooth low sand-coloured domes with round dark window holes and an arched doorway, small domes with two or three holes, stacked domes at the right, and a pale blue-white carved frame structure at the far right [SEEN po-koro-settlement-mnog] | Hut count, plan. What the pale frame structure is [UNKNOWN] |
| Po-Koro, field and bazaar | 2001: a "Koli field" and a bazaar with a ball merchant [DIGEST bs01:MNOG-W/4]; the field is "toward the back of the village" [DIGEST bs01:Po-Koro]. Spectators on stepped tan terraces with pennants, under tall jagged pinnacles in cream and peach with navy shadow facets and orange-brown caps [SEEN po-koro-settlement-mnog]. From memory the field is a sand pitch inside the village [RECALLED, research 02] | Field size and goals [UNKNOWN] |
| Po-Suva | "A shrine made for and which honored Pohatu, located in the village of Po-Koro" [DIGEST https://bionicle.fandom.com/da/wiki/Suva] | Shape [UNKNOWN] |
| Quarry | "A large, canyon-enclosed area", "inside a canyon formation in the Motara Desert"; it "featured six large statues of the Toa Mata's Kanohi mounted on Matoran heads", which "served as doorways to the various sections of the quarry, unlocked by means of small keys emblazoned with the symbols of the elements" [DIGEST bs01:Po-Wahi_Quarry]. In the game: "Enormous mask carvings. Below each mask is a small hole." [DIGEST bs01:MNOG-W/4]. A canyon amphitheatre with red-brown jagged cliffs, a pale sand floor and two giant carved heads in tan stone; small figures give the scale [SEEN quarry] | Which masks: the thumbnail cannot identify them; from memory Hau, Kaukau, Miru, Kakama, Pakari, Akaku [RECALLED, research 02]. Position [UNKNOWN] |
| Po-Kini | Exists [DIGEST bs01:Po-Kini] | Site and look [UNKNOWN] |
| Later (2003) | Onewa's hut is "the largest of the stone huts" [DIGEST https://biosector01.com/wiki/Mata_Nui_Online_Game_II_Walkthrough/Chapter_6, 2003]; the "Po-Koro Ruins", with "a statue half covered in sand", lie "in the dunes of Po-Wahi" [DIGEST bs01:Po-Koro_Ruins, 2003] | Not on the baseline |

**Palette** (colours of the local copies).

| Element | Colours | Image |
|---|---|---|
| Dune sand | #fefbc7, #fde49b, #eec266; shadow #bf9d59, #957b47 | motara-desert |
| Village sand | #f6c56e, #ffcc67, #d2a03c; shadow #915e1d | po-koro-settlement-mnog |
| Hut domes | #fcd781, #d7a44d; far domes #faefb8 | po-koro-settlement-mnog |
| Pinnacles | light #e5bb8a, #ebe3be; shadow navy #012951, #09213a; caps #c77748 | po-koro-settlement-mnog |
| Gate at dusk | #bc9465, #ceaf87, #eacd98; shadow #0a2540; stone #72736e | po-koro-gate |
| Quarry | cliffs #885a43; floor #efc87e; statues #bb9a6a | quarry |
| Sky | #a7d3fe (desert); #bfd5d7 (village) | motara-desert; po-koro-settlement-mnog |
| Map colour of the region | #c29d5c, #a98449 | comparative-topographic-map-crop |

**Ground and rock.** Sources: sand, sandstone cliffs, mesas, canyons. Build materials: dune sand (224, 188,
122), sandstone (190, 138, 88), dry earth (142, 114, 86), tan cliff (192, 164, 114) [DESIGN]. Shadows in the game
screens are blue to navy, not brown [SEEN po-koro-settlement-mnog; po-koro-gate].

**Do.**

- Use pale sand, ochre and red-brown rock, and carved stone. Give pinnacles hard facets with blue shadow.
- Build huts as smooth domes that look grown from the sand.
- Line the road with carved heads; make the gate a head whose mouth is the doorway.
- Keep one entrance through a ring of rock.

**Do not.**

- No cactus fields or oases: "Avoid introducing cactus forests or lush oases without evidence" (PDF brief).
- No Egyptian architecture: no pyramids, obelisks or columned temples (owner's rule).
- No box houses of brick or adobe.
- No plants as set dressing unless logged: none is named for Po-Wahi. The PDF brief allows "Sparse dry grass or
  shrubs" only as "optional design extrapolation".
- Do not call the 2001 field a Kolhii stadium: the 2001 game has a "Koli field".

**Modelling brief** [DESIGN].

- **As built (2026-12-03, D-37; the development report's 3.9 has the table).** The 250 by 200 m ground level
  at y 41. A closed ring of 84 pinnacles (13 to 24 m, each stood at its own size) and 82 low rocks on an oval
  7 m inside its edge, with one gap of 13 m on the east side toward the Path of Prophecies. 42 dome huts of 5,
  7 and 9 m in twelve yards round an open middle. The Koli field, 46 by 30 m, behind the middle between two
  stepped terraces of 36 m. The carved head is not built: the gap is its place (`MATA_NUI_EXTERNAL_ASSETS.md`
  PO-01); no bazaar, no goals, no Po-Suva (PO-04, PO-05). The sizes in the lines below are the first scale's.
- Village: pad of 75 m radius at about y 41, at the western edge of the widened dune zone (D-22). A ring of
  pinnacles 12 to 25 m high with one way in. Dome huts 5 to 7 m, some stacked. A sand pitch of about 30 by 20 m
  towards the back with stepped terraces on two sides; it doubles as the combat floor. A bazaar corner. A 6 m
  footprint for the Po-Suva.
- Gate: a carved head about 12 m tall; the mouth is a clear opening of 5 by 7 m.
- Path of Prophecies: the last 80 to 100 m of road before the gate, 6 m wide, with three heads of 4 to 5 m on each
  side until the count is settled (8.4).
- Junction: a four-way meeting of paths at about world (110, -760): to Po-Koro, to Leva Bay, to the Quarry and
  towards Onu-Wahi (D-22). Dress it with a stone carver's stand and Mata Nui stones.
- Quarry: inland in the Motara at about world (230, -690), a pit of 58 m radius with its floor 16 m below the rim
  and its mouth towards the junction (D-22). Six statues of 12 to 15 m around the walls, each a Kanohi on a head.
- Leva Bay: a beach on the inner shore and one dock, a spit of stone about 30 m long and 5 m wide, with a small
  souvenir stand (D-22). No second dock on the east coast.
- Tiro Canyon: 34 m deep, floor 16 m wide, stratified sandstone walls, the route on the floor.
- Desert: dunes with sharp crests 3 to 8 m high; rock outcrops and capped mesas between them.

**Open questions.**

1. Where Po-Koro stands: its labels are outside the map crop (8.4).
2. Leva Bay on the northern or the eastern coast. The build uses one dock on the northern bay (D-22).
3. Three heads per side or six.
4. Which six masks stand in the Quarry, and how its sections are laid out.
5. Tiro Canyon's position and 2001 look.
6. Po-Kini; the pale frame structure in the village screen.
7. Region size: the texts make Po-Wahi the second largest; the build makes it third (4.3).

### 5.4 Le-Wahi

Tags use `bs01:X` = https://biosector01.com/wiki/X , `fw:X` = https://bionicle.fandom.com/wiki/X ,
`bs01:MNOG-W/n` = https://biosector01.com/wiki/Mata_Nui_Online_Game_Walkthrough/Chapter_n and `bs01:MNOG2-W/n` =
https://biosector01.com/wiki/Mata_Nui_Online_Game_II_Walkthrough/Chapter_n (1.3).

**Identity.** The air region: the southern third of the island and its largest region [DIGEST bs01:Le-Wahi], "a
marshy, overgrown region located on the southern end of Mata Nui, known for its thick jungle" [DIGEST
https://thegreatarchives.com/encyclopedia/le-wahi]. Tall rainforest stands over swamp; the village hangs in the
treetops by the island's largest lake. PDF brief: "Dense southern tropical rainforest with towering trees,
wetlands and a treetop settlement."

**Places.**

| Place | What the sources and images give | Not known |
|---|---|---|
| Jungle | "almost entirely lush forest and jungle, with trees that reached incredible heights" [DIGEST bs01:Le-Wahi]. A saturated green glade with light shafts, dark trunks, curved roots and curtains of hanging vines [SEEN forest-of-le-wahi]. From above: a rolling canopy with rounded emergent crowns, dark frond silhouettes and a grey-white rock outcrop [SEEN treetops-of-le-wahi]. The team that made the 2001 game wanted Le-Koro to be "a bright, airy contrast to the dark caverns of Onu-Koro" [DIGEST https://templargames.tumblr.com/post/45924317969/mnolg-program-6-le-koro] | Tree heights; species (section 6) [UNKNOWN] |
| Fau Swamp | "Almost the entire ground level of Le-Wahi was taken up by the Fau Swamp, particularly in the west"; "the dark swamp that lies beneath their treetops" [DIGEST bs01:Le-Wahi; bs01:Le-Koro]. It holds "carnivorous plants" [DIGEST bs01:Fau_Swamp]. The map label sits in north-west Le-Wahi over brownish channels [SEEN comparative-topographic-map-crop] | Water depth, look of the swamp floor [UNKNOWN] |
| Lake Kanae | The island's largest lake, south of the Mangai; "A narrow arm of Lake Kanae protruded northwest into the heart of the Fau Swamp" [DIGEST bs01:Lake_Kanae]. A giant buttress-rooted tree base straddles a turquoise pool with white-pink water flowers [SEEN lake-kanae] | Depth, shore [UNKNOWN] |
| Le-Koro, setting | "The Le-Wahi treetops that Le-Koro was located on grew in Lake Kanae" [DIGEST bs01:Lake_Kanae]; the village is "suspended high above the Fau Swamp" [DIGEST bs01:Le-Koro]. 2001 official website: "The village is disguised to look like hanging jungle weeds to protect it from the evil beasts of Makuta." [DIGEST https://thegreatarchives.com/sources/official-bionicle-website-2001]. The map puts it at the lake's western tip (4.4) | Height above the ground; how many trees carry it [UNKNOWN] |
| Le-Koro, huts and decks | Houses "all in the trees and made of wood and vines"; "dangling huts which resembled beehives" [DIGEST fw:Le-Koro; bs01:Matoran_Homes]. A fan account of the game: "a bunch of huts on suspended platforms", huts that "hang in mid-air beneath the platform" [DIGEST https://www.maskofdestiny.com/?p=8370, fan]. In the game the village is first found empty: "All of the huts appear to have been closed up and abandoned" [DIGEST bs01:MNOG-W/6]. The large screen shows tall beehive huts wrapped in russet-brown fibre with round dark openings and small woven basket ledges, a straw-yellow woven deck, dark looping vines, big lobed leaves, a frame of hanging chimes and large curled horns [SEEN le-koro-celebration-mnog] | In that screen the huts seem to rise from the deck; their tops are hidden by leaves, so hanging cannot be confirmed from the image. Hut count, deck plan [UNKNOWN] |
| Le-Koro, lift | An elevator "carved out of large pods and attached to long vines" [DIGEST bs01:MNOG-W/6]. The thumbnail looks up a massive, vertically fluted brown trunk into a dark canopy; the lift itself cannot be made out [SEEN le-koro-elevator] | Lift design [UNKNOWN] |
| Le-Koro, plaza | "the Le-Koro central plaza", in a search paraphrase of the game makers' notes [DIGEST https://templargames.tumblr.com/post/45924317969/mnolg-program-6-le-koro]; a round village square with a flute, in a fan play-through [DIGEST https://www.lp.zone/t/takua-the-chroniclers-day-off-lets-play-the-mata-nui-online-game/3960, fan] | Size [UNKNOWN] |
| Le-Kini, Le-Suva | The map marks "Le-Kini[2]" north of the village (4.5) [SEEN comparative-topographic-map-crop]. One digest says the Le-Kini was "housed in Le-Koro" (8.5). The BS01 page exists but its content was not retrieved [DIGEST bs01:Le-Kini] | Look and site of both [UNKNOWN] |
| Nui-Rama hive | "Built in Le-Wahi" [DIGEST bs01:Battle_of_Le-Wahi]; reached by bird from Le-Koro in the game [DIGEST bs01:MNOG-W/6]. From memory, a yellow-brown honeycomb chamber [RECALLED, research 03] | Position, exterior [UNKNOWN] |
| Lake Pala | "north of Kanae Bay and south of the Tren Krom Break"; isolated, with no waterway to the sea; the second-largest lake [DIGEST bs01:Lake_Pala] | Look [UNKNOWN] |
| Kanae Bay | "A large bay in southern Le-Wahi", "where Toa Mata Lewa's Toa canister washed ashore" [DIGEST bs01:Kanae_Bay] | Shore type [UNKNOWN] |
| Kumu Islets | "Small islands just south of Kanae Bay" [DIGEST bs01:Kumu_Islets]; "at the southern tip of Mata Nui" [DIGEST fw:Kumu_Islets]. Outside the map crop; islets are drawn off the southern tail of the early painting [SEEN faber-early-island-with-side-profile] | Number, size, cover [UNKNOWN] |
| Tunnel and paths | The Le-Koro Highway tunnel comes from Onu-Koro; in the game it is unfinished at first [DIGEST bs01:Le-Koro_Highway; bs01:MNOG-W/5]. 2003: the path from the island's centre enters Le-Koro "through a natural arch in a tree" [DIGEST bs01:MNOG2-W/5, 2003] | Where the tunnel surfaces [UNKNOWN] |
| Later (2003) | After the Bohrok War "three large trees were cut down" for a village centre, a kolhii field and a disc range [DIGEST bs01:Le-Koro]; "Le-Koro Ruins" stand "on the highest tree in Le-Wahi" [DIGEST bs01:Le-Koro_Ruins, 2003] | Not on the baseline |

**Palette** (colours of the local copies).

| Element | Colours | Image |
|---|---|---|
| Forest floor light | #448d11, #72b91d, #afb754; depth #063a03, #0a0e03 | forest-of-le-wahi |
| Canopy from above | #284404, #619007, #87a74c; sky #6087ad, #d3dce1 | treetops-of-le-wahi |
| Roots and water | roots #61662e, #2d3a17; water #4ebcaf, #298e76 | lake-kanae |
| Great trunk | #706137, #a19657; leaves #9acb10, #5f9c0c | le-koro-elevator |
| Huts | russet #b3701d, #a26718; shadow #301f04 | le-koro-celebration-mnog |
| Woven deck | #fbe46e, #f9e67a; shadow #ab840d | le-koro-celebration-mnog |
| Leaves | #89d134, #199506, #5c720c; dark #061201 | le-koro-celebration-mnog |
| Map colour of the region | #667b36, #7b8e44 | comparative-topographic-map-crop |

**Ground and rock.** Sources: swamp over most of the ground, jungle, lakes, a few rock outcrops. Build materials:
jungle floor (62, 94, 46), mud (78, 72, 46), grass (104, 148, 72), brown rock (118, 96, 76) [DESIGN]. The build's
swamp is one flat of 125 m radius; the sources' swamp covers most of the region (4.7).

**Do.**

- Give trees irregular fluted trunks, buttress roots and layered crowns of large leaves; hang vines in curtains.
- Keep the ground wet: pools, mud, roots, low visibility under the canopy.
- Build the village from woven fibre, vines and wood; huts are tall beehives; decks are woven mats.
- Let light fall in shafts through gaps; the canopy level is bright and airy, the floor dark.

**Do not.**

- No cylinder trunks with ball canopies (owner's rule).
- "Do not make the entire biome a flat lawn." (PDF brief).
- No kolhii field, disc range or cut-tree village centre: those are after the Bohrok War.
- No sawn-plank tree-house village with shingle roofs. Nothing in the images is carpentered.
- Do not name real species as if they were canon: "Botanical species equivalents are design aids, not canon
  identities." (PDF brief).

**Modelling brief** [DESIGN].

- **As built (2026-12-03, D-40; the development report's 3.11 has the table).** A woven plaza 19 m in radius
  24 m over the marsh (top at y 28.7) among six trees, five lesser decks of 10 and 8 m radius each by a tree of
  its own, eight walkways 6 m wide; twelve trees of 56 to 70 m with trunks of 5.2 to 9 m, their forks at seven
  tenths of their height. Seven beehive huts stand on the lesser decks and five hang under the rims. The way up
  is a ramp of 1.4 turns round the great tree west of the plaza, 6 m wide, one in three: ours, not the lift
  (`MATA_NUI_EXTERNAL_ASSETS.md` LE-01). The ground under the village is the marsh with its pools, untouched.
  The jungle grows to 68 m from the village's middle. The sizes in the lines below are the first scale's.
- Layers: the village is a canopy layer above the site; the ground under it stays walkable. No portal joins
  them: a lift and ramps do.
- Trees: one great tree with a trunk 8 to 10 m thick at the site's centre and four to six carriers of 5 to 7 m,
  45 to 60 m tall, with buttress roots spreading 10 m.
- Decks: main deck about 24 m above the ground with a clear plaza of at least 25 m; secondary decks of 10 to
  15 m; walkways 4 to 5 m wide with side collision. Huts are beehives 5 to 6 m across and 7 to 8 m tall, hung
  beside and below the decks and standing on them; both readings of the evidence stay visible.
- Ways up: a pod lift on vines with a platform of at least 6 m, and a root ramp of 4 m width winding round the
  great trunk, so a fighter can walk up.
- Ground under the village: make it wet. Extend the lake's north-west arm and swamp pools under the site, since
  the sources put the village over water (9.4). The build has dry ground there now (4.10).
- Fau Swamp: water 0.3 to 0.8 m deep over mud, root islands, routes on firmer ridges.
- Jungle along routes: at least 6 m between trunks; emergent trees 40 to 60 m, a middle storey of 20 to 30 m.
- Le-Kini and the hive: reserve sites; block out only.
- Kumu Islets: low wooded islets off the southern tip; low confidence in their place (4.2).

**Open questions.**

1. Does Le-Koro stand over the lake, over the swamp, or over both?
2. Do the huts hang, or stand on the decks? How high is the village?
3. The lift's design.
4. Le-Kini: a separate site north of the village (map) or inside it?
5. The hive's place and exterior.
6. How much of Le-Wahi's floor is swamp in the build.
7. The 2001 website's "on the west of Mata Nui" against the southern third (8.1, I-7).

### 5.5 Ko-Wahi

Tags use `bs01:X` = https://biosector01.com/wiki/X , `fw:X` = https://bionicle.fandom.com/wiki/X ,
`bs01:MNOG-W/n` = https://biosector01.com/wiki/Mata_Nui_Online_Game_Walkthrough/Chapter_n and `bs01:MNOG2-W/n` =
https://biosector01.com/wiki/Mata_Nui_Online_Game_II_Walkthrough/Chapter_n (1.3).

**Identity.** The ice region: "Ko-Wahi occupied the western region of Mata Nui", with "numerous snowy peaks" and
two massive glaciers [DIGEST bs01:Ko-Wahi]. It holds Mount Ihu, the island's highest mountain, and a village
hidden under ice between the glaciers. PDF brief: "Snow-covered mountains, icy passes and a settlement carved
into the frozen landscape."

**Places.**

| Place | What the sources and images give | Not known |
|---|---|---|
| Mount Ihu | "the largest mountain of the island"; its massif runs from the Onu-Wahi foothills to the Mangai [DIGEST bs01:Ko-Wahi]. "a high snow-and-ice-capped mountain near the center of Mata Nui" [DIGEST fw:Mount_Ihu]. A steep asymmetric pointed peak, white snow broken by angular slate-blue and navy rock facets, under a deep blue sky with streaked cloud [SEEN mount-ihu]. A broad field of snow ridges on the map [SEEN comparative-topographic-map-crop] | Height: "Unknown" in Fandom's infobox. Summit position (4.5) |
| Glaciers and crevasses | "two massive glaciers, separated by a block of ice which Ko-Koro hid under" [DIGEST bs01:Ko-Wahi]; the village is "surrounded by huge crevasses" [DIGEST bs01:Ko-Koro] | Where the glaciers run [UNKNOWN] |
| The Drifts | "massive, nearly featureless snowfields that experienced almost constant storm" [DIGEST bs01:Ko-Wahi]. In the game, footprints lead "up the mountain ... through the drifts" and signal flags mark the way from the hut to the village [DIGEST bs01:MNOG-W/7] | Extent [UNKNOWN]. "The most hazardous section of the Drifts was known as the Wastes." [DIGEST bs01:Ko-Wahi] |
| Weather | The region "often experienced fierce storms that made it impossible to travel, either by foot, Gukko, or Cable Car" [DIGEST bs01:Ko-Wahi] | |
| North March and cable car | The gap between the Mount Ihu massif and the Mangai [DIGEST bs01:Ko-Wahi]. A Ta-Koro Guard outpost there "could only be reached by cable car" [DIGEST bs01:North_March]; in the game the top station is an abandoned hut holding a Heatstone [DIGEST bs01:MNOG-W/7; bs01:Items_in_the_Mata_Nui_Online_Game]. BS01's Tren Krom Break page puts the North March "in Ta-Wahi" [DIGEST bs01:Tren_Krom_Break] | Hut and car design [UNKNOWN]. Region: 8.6 |
| Ko-Koro, setting | "hidden beneath a giant block of ice that separated two glaciers" [DIGEST bs01:Ko-Koro]; "safe from dangerous avalanches and icy storms" [DIGEST bs01:Ko-Koro]; "Ko-Koro is cradled in the slopes of Mount Ihu, highest of Mata Nui's peaks" [DIGEST bs01:MNOG2-W/4, 2003]. The game screen shows an enclosure of tall curved ice slabs, white with teal-grey shading, with pointed shards; a gap at the top centre shows dark blue cloudy sky [SEEN ko-koro-conifers-mnog; ko-koro-before-bohrok] | Whether the village is fully roofed: the text says beneath a block of ice, the screen shows sky |
| Ko-Koro, huts | "huts made of ice on the ground, or in rooms carved into the glaciers" [DIGEST bs01:Ko-Koro]. Block-shaped ice huts with rounded corners, snow caps and recessed arched doorways around an open snow plaza with pale teal ice patches [SEEN ko-koro-conifers-mnog] | Hut count [UNKNOWN] |
| Ko-Koro, entrances | "a single gate facing a massive crevasse, which was guarded at all times by the Sanctum Guard. The only other known entrance was a tunnel that led from the Sanctum to the Drifts." [DIGEST bs01:Ko-Koro]. 2001 game: a hidden door in a drift, an icy tunnel, then a gate with a lock of mask blocks [DIGEST bs01:MNOG-W/7]. 2003: a path that "climbs into the mountain itself, carved into the uneven rocky terrain", a rope ladder to "an icy plateau guarded by two Ko-Matoran", a thin ice bridge [DIGEST bs01:MNOG2-W/4, 2003] | Look of the gate [UNKNOWN] |
| Sanctum | "A massive wall of ice where prophecies were recorded" [DIGEST bs01:Sanctum]; "The Wall took up the entire building" [DIGEST fw:Wall_of_Prophecy]. A broad stair, about a dozen steps in two flights, climbs to a terrace; on it a blocky ice hall with a small arched door and a row of slit windows, under a cluster of tall round-topped ice towers [SEEN ko-koro-conifers-mnog; sanctum-exterior] | Interior not needed |
| Trees | About eight snow-laden, fir-like conifers with short brown trunks stand in the village screen [SEEN ko-koro-conifers-mnog]. No text names them | Species [UNKNOWN] |
| Ko-Wahi Beach | "The site of Kopaka's awakening when the canister bearing him washed ashore" [DIGEST fw:Ko-Wahi_Beach]; the map marks "Kopaka's landing site[2]" on the west coast [SEEN comparative-topographic-map-crop] | Look [UNKNOWN] |
| Ko-Kini, Ko-Suva | The map marks "Ko-Kini[2]" high on the massif, east of the village [SEEN comparative-topographic-map-crop] | Look of both [UNKNOWN] |
| Gate of Ice | On the 2001 way from Naho Falls to Kini-Nui's valley, in Ko-Wahi [DIGEST bs01:Gate_of_Ice]. A stray search fragment: "a giant carving of a Great Spirit's head, known as the Gate of Ice, reached across a snow field" [DIGEST, page uncertain, research 04] | Position, look [UNKNOWN] |
| Tunnel mouth | The Onu-Koro tunnels open in Ko-Wahi; in the film it is "a small tunnel entrance dug out of an icy mountainside" [DIGEST bs01:Onu-Koro_Highway, 2003] | Position [UNKNOWN] |
| Later (2003) | A kolhii field at the Sanctum [DIGEST bs01:Ko-Wahi, 2003]; "Ko-Koro Ruins" in the 2003 game [DIGEST bs01:Ko-Koro_Ruins, 2003] | Not on the baseline |
| Three Brothers Bridge | "The Three Brothers Bridge was an icy formation", named for "its position spanning a deep crevice between three massive glaciers" [DIGEST bs01:Ko-Wahi] | Place and look [UNKNOWN]. Research 03 could not tell which medium it comes from |

**Palette** (colours of the local copies).

| Element | Colours | Image |
|---|---|---|
| Snow | #fefefe, #e0edf2 | ko-koro-conifers-mnog |
| Ice, light to deep | #c3dbe4, #9ac2d1, #6fa6bb, #51889a, #306670 | ko-koro-conifers-mnog |
| Sanctum | #fafdfe, #c7dee5, #679eb4, #487d91 | sanctum-exterior |
| Mountain rock | #32415f, #2b5299; snow shade #d0e1ec | mount-ihu |
| Sky | #6997c9 (peak); #6892c2, #316184 (village) | mount-ihu; ko-koro-conifers-mnog |
| Map colour of the region | #d4dadf down to #6a7075 in shadow | comparative-topographic-map-crop |

**Ground and rock.** Sources: snowfields, glaciers, crevasses, rock under the snow. Build materials: snow (238,
244, 250), ice (172, 208, 230), alpine rock (112, 114, 124) [DESIGN]. In the images the shading of snow and ice
is teal to slate blue, never grey [SEEN ko-koro-conifers-mnog; mount-ihu].

**Do.**

- Break the white: rock facets through the snow, blue-teal shadow, bare ice against snow, crevasses, flags,
  conifers in shelter. Ko-Wahi is not featureless white (owner's rule).
- Build with ice blocks with rounded corners and snow caps; doorways are recessed arches.
- PDF brief: "Use ice blue shadows and restrained reflections rather than solid glossy glass."
- Thin the conifers with height; leave exposed ridges bare. The PDF brief calls that "a naturalistic design
  interpretation".

**Do not.**

- No igloo camp and no glass castle.
- No kolhii field, rope-ladder plateau or Bohrok damage on the baseline.
- No invented temple shapes: the PDF brief asks to "Confirm geometry against MNOG II instead of inventing detailed
  temple shapes."
- No dense forest on the high slopes.

**Modelling brief** [DESIGN].

- **As built (2026-12-03, D-39; the development report's 3.10 has the table).** The 180 by 150 m ground at
  y 139. An enclosure of 54 sheets of ice in two rows, 11 to 37 m tall, open to the sky (K-5 stays open). Two
  ways through it: the gate, a gap of 13 m toward the gully the way from Le-Wahi climbs (bearing 159), its look
  unknown and nothing standing in for it; and the back way, a vaulted passage 6.5 by 7.5 m beside the Sanctum
  where the way from the north arrives (bearing 354), for the texts' tunnel from the Sanctum to the Drifts.
  The Sanctum at the back (bearing 320): a terrace 30 by 20 m and 3 m high, a stair 10 m wide in two flights,
  a hall 20 by 10 m and 9.6 m high, six towers of 10 to 20 m. 18 ice huts round a plaza clear to 26 m from
  the middle; ten conifers. No crevasse is cut before the gate and no room is cut into the ice
  (`MATA_NUI_EXTERNAL_ASSETS.md` KO-01 to KO-06). The sizes in the lines below are the first scale's.
- Village: pad of 62 m radius at y 104 (D-23) between the two ridge walls that the layout draws north and south
  of it; these stand for the glacier walls. Ring the pad with curved ice slabs 15 to 25 m high. Roof: span the
  back half, over the Sanctum, with an ice block and leave the plaza open to the sky; this keeps the camera
  clear and matches the screen (9.4).
- Plaza: clear snow floor of at least 30 m. Huts: ice blocks 5 to 6 m with snow caps; a few doorways cut into
  the glacier wall.
- Gate: one, with a clear opening of 5 by 7 m, facing a crevasse 8 to 12 m wide crossed by a span at least 6 m
  wide.
- Sanctum: a stair at least 8 m wide up a 3 m terrace; a hall about 20 m wide and 10 m high with slit windows;
  towers 15 to 20 m. Exterior only.
- Mount Ihu: an asymmetric pointed summit with slate-blue facets; the layout aims at 345 m.
- The Drifts: open snowfields with flag poles of about 3 m every 40 to 60 m along the route.
- North March: a saddle near 100 m with the outpost hut as the cable car's upper station; block out only.
- Beach: a real beach at Kopaka's landing on the west coast, shingle rimmed with ice (D-21), with a canister
  prop.
- Ko-Kini, Gate of Ice, the tunnel mouth: reserve sites; block out only.
- Routes are broad natural grades, not trenches (D-23).

**Open questions.**

1. Is Ko-Koro roofed by the ice block or open to the sky?
2. Which of the five map positions is right (4.4)?
3. The 2001 way in: a hidden door and tunnel, or the gate on the crevasse?
4. Where the Gate of Ice stands, and whether the way from Ga-Wahi to Kini-Nui is a tunnel.
5. The cable car's line and both stations.
6. Ko-Kini's look.
7. "Western region" against Mount Ihu "in the center" (8.6).

### 5.6 Onu-Wahi

Tags use `bs01:X` = https://biosector01.com/wiki/X , `fw:X` = https://bionicle.fandom.com/wiki/X ,
`bs01:MNOG-W/n` = https://biosector01.com/wiki/Mata_Nui_Online_Game_Walkthrough/Chapter_n and `bs01:MNOG2-W/n` =
https://biosector01.com/wiki/Mata_Nui_Online_Game_II_Walkthrough/Chapter_n (1.3).

**Identity.** The earth region lies under the island's north-west corner: "Onu-Wahi sat at the northwest corner
of Mata Nui, sharing the island's northern third with larger neighbor Po-Wahi." [DIGEST bs01:Papa_Nihu_Reef]. The
village is "entirely underground, with mines extending under most of the island" [DIGEST bs01:Onu-Koro]. Above
ground there is only a rocky coast behind a reef. PDF brief: "A subterranean region with excavated tunnels, a
cavern village, mining infrastructure and luminous resources."

**Places.**

| Place | What the sources and images give | Not known |
|---|---|---|
| Surface and reef | The "coastline was dominated by the reef's archipelago, with narrow inlets and channels" [DIGEST bs01:Papa_Nihu_Reef]. Rocky peninsulas and a fringe of islets along the north-west coast on both maps [SEEN comparative-topographic-map-crop; faber-early-island-with-side-profile]. Onua landed on the reef and "made his way to Onu-Koro across the reef" [DIGEST https://bionicle.fandom.com/wiki/Onua_(2001)]; the map marks "Onua's landing site[2]" on the north coast [SEEN comparative-topographic-map-crop] | Surface cover: one digest calls it barren [DIGEST bs01:Onu-Koro]. Do not use the "Region of Earth" page: it describes another island |
| Entrances | Tunnels opened "at Ta-Koro, Po-Wahi, Ko-Wahi, Le-Wahi and the nearby Papa Nihu Reef" [DIGEST bs01:Onu-Koro]. 2001, from Po-Wahi: "The sands give way to the rocks of the mountain", two Ussal crabs at a tunnel mouth, then a "long, dark tunnel" [DIGEST bs01:MNOG-W/5]. 2003, film: in Ko-Wahi "a small tunnel entrance dug out of an icy mountainside" [DIGEST bs01:Onu-Koro_Highway, 2003]. 2003, MNOG II: "A post and lintel doorway which leads underground" on the pathway to Ga-Koro [DIGEST bs01:MNOG2-W/3, 2003] | Position and look of every mouth [UNKNOWN] |
| Onu-Koro, cavern | 2001 official website: the village "consists of huge caves dug deep underground, safely hidden from the surface" [DIGEST https://thegreatarchives.com/sources/official-bionicle-website-2001]. It lay "chiefly ... in a massive cavern" [DIGEST bs01:Onu-Koro], with "dozens of stone columns stretching up to the high ceiling", cobblestone paths, stone benches and a small stream [DIGEST bs01:Onu-Koro]. 2001 game: "many huts here in the darkness, lit only by the occasional torch or candle" [DIGEST bs01:MNOG-W/5]; stalactites "decorated with Lightstones" [DIGEST fw:Cavern_of_Light]. A near-black cavern with glowing yellow orbs on posts, small point lights and a thin turquoise line across the middle ground [SEEN onu-koro] | Cavern size and depth [UNKNOWN]. What the turquoise line is: a stream is our reading [DESIGN] |
| Onu-Koro, huts | Houses "carved from earth" (research 03, C15); some are built into the cavern wall [DIGEST https://biosector01.com/wiki/Gallery:Matoran_Homes]. Low dark dome huts with glowing round openings [SEEN onu-koro]. In the game: an Ussal stable hut and "a large hut with a shrine in front of it" [DIGEST bs01:MNOG-W/5] | Hut count, plan [UNKNOWN] |
| Onu-Koro, public places | A plaza with the Onu-Suva, a Great Hall, a Great Takara pit and a bazaar [DIGEST bs01:Onu-Koro]; the Ussal crab race [DIGEST bs01:Great_Ussal_Race] | Their look and the race track [UNKNOWN] |
| Great Mine | A single lift goes down the shaft [DIGEST bs01:MNOG-W/5; bs01:Great_Mine]. A deep circular shaft with concentric ring terraces in brown and ochre and a central lift platform carrying figures [SEEN great-mine]. 2003: flooded in MNOG II [DIGEST bs01:Secret_Cave, 2003] | Position relative to the village; depth [UNKNOWN] |
| Great Sundial | In the Great Mine "a disk lies planted into the ground" [DIGEST bs01:Nixie; bs01:MNOG-W/5, page uncertain]. It has 18 sections, and a way down to Mangaia lies beneath it [DIGEST bs01:Great_Sundial; bs01:Sundial_Entrance] | Size, light source [UNKNOWN] |
| Cavern of Light | The lightstone cave, entered from the tunnels towards Ta-Koro and Le-Koro, behind a lava flow that a pump clears [DIGEST bs01:Cavern_of_Light]. A dark cavern with tall dark columns, many yellow-green glowing points on walls and ceiling and a bright cyan band along the floor [SEEN cavern-of-light] | Position; what the cyan band is [UNKNOWN] |
| Tunnels | The Le-Koro Highway and the tunnel signed "TA-ONU-LE-KORO"; the Onu-Koro Highway built "to service transportation between the villages" [DIGEST bs01:Le-Koro_Highway; bs01:MNOG-W/7; bs01:Onu-Koro_Highway]. Research 01: "No tunnel was found that opens inside Ga-Koro or Ko-Koro" | Tunnel courses and cross-sections [UNKNOWN] |
| Onu-Kini, Onu-Suva | The map marks "Onu-Kini (underground)[2]" east of the village, where three regions meet (4.9) [SEEN comparative-topographic-map-crop] | Look of both [UNKNOWN] |
| Lightstones | "glowing crystals that grew in caves and were mined by Matoran, specifically Onu-Matoran"; "typically yellow, although they were known to exist in other colors, such as blue and red" [DIGEST fw:Lightstone]. "Each house had a lightstone for illumination" [DIGEST bs01:Onu-Koro]; lightstones on pikes stand outside Whenua's hut [DIGEST bs01:MNOG-W/5] | Sizes [UNKNOWN] |
| Lightvine | "found growing on the ground of the tunnels of Onu-Wahi"; it "resembled tubular plants with serrated leaves and small flowers, and glowed a bright blue" [DIGEST bs01:Lightvine, single wiki]. Fandom's glossary says "vines that grew in Karda Nui", a later place [DIGEST fw:Lightvine] | Whether it grew on Mata Nui at all: 8.9 |
| Garden (2003 film concept) | An ink and cyan-marker sheet, lettered "ONU-KORO / GARDEN / ENVIRONMENT / DETAIL": a cavern with huge scalloped walls and arched alcoves, a tall drip-textured spire with slots, a raised paved causeway, terraced plots edged with rounded bulb forms, posts carrying paired dome-capped lanterns, small domed kiosks [SEEN onu-koro-garden-film-concept] | No colour. The only image of plants grown underground, and it is 2003 concept art |

**Palette** (colours of the local copies).

| Element | Colours | Image |
|---|---|---|
| Cavern rock | #020101, #140c04, #2c200e, #4b3c20 | onu-koro |
| Lamp glow | #e2d77c, #f9f7ca; dim #b19950 | onu-koro |
| Mine terraces | #2d1906, #4a2d0c, #896f3a, #bd9c51, #e9c97d | great-mine |
| Cavern of Light | rock #040d03, #2b3017; points #8d8241; band #268891, #3ab7d5 | cavern-of-light |

**Ground and rock.** Sources: earth, rock, clay, cobbles underground; reef rock on the coast. Build materials on
the surface: brown rock (118, 96, 76), dry earth (142, 114, 86), gravel shingle (124, 118, 106) [DESIGN]. No
underground material set exists yet.

**Do.**

- Put the village below ground and reach it through cave mouths that a fighter walks into (owner's rule).
- Light by pools of warm yellow from lightstones on posts and in doorways; leave most rock near black.
- Carry the roof on many stone columns; cut huts as low domes, some into the wall.
- Show mining: ring terraces, a lift, carts and tools.

**Do not.**

- No village on the surface.
- "Avoid giant mushroom forests or arbitrary neon crystal coverage." (PDF brief).
- Lightstones "are mineral light sources, not plants" (PDF brief): do not grow them like flowers.
- No portal or loading screen at a cave mouth (D-06).
- Do not use the film's garden as a 2001 feature without a logged decision.

**Modelling brief** [DESIGN].

- Cavern: under the 60 m site radius. Floor near y -8, ceiling about 20 m above it. The ground above stands at
  about 20 to 45 m, which leaves at least 7 m of roof. Columns 3 to 5 m thick, at least 10 m apart. A clear plaza
  of at least 25 m.
- Entrances: tunnel mouths at least 5 m wide and 7 m high, floors no steeper than 20%, so a descent of 30 to 40 m
  needs 150 to 200 m of tunnel. Three near mouths: in Po-Wahi where sand meets rock at the west end of Tiro
  Canyon (the 2001 one); at Onua's landing cove on the coast; on the pass towards Ko-Koro.
- Long tunnels to Le-Koro and Ta-Koro would be about 1 km each. Build them or leave their mouths barricaded:
  undecided (9.4).
- Huts: domes 5 to 6 m with round glowing openings; lamp posts 3 to 4 m; a stream across the floor; a stable; a
  large hut with a shrine in front, taken as the Turaga's hut and the Onu-Suva.
- Great Mine: a shaft about 30 m across with ring terraces and a central lift. Cavern of Light: a side cave.
  Reserve both; block out only.
- Surface: bare rocky peninsulas with shingle; reef islets offshore; a real beach in Onua's landing cove (D-21).
- Streaming: the PDF brief asks to "Stream caves separately without rendering the surface above them."
- **As built (2026-12-04, D-42, D-43; the development report's 3.13 has the table).** A cavern of 250 by 200 m,
  its floor at 4.5 m and its roof 15 to 25 m over it, under 12 m and more of rock, its middle 57 m south-west of
  the layout's point (the nearest place the rock is thick enough). One way in is dug: a post and lintel doorway
  in the headwall at the west end of Tiro Canyon, where the 2001 game has its tunnel mouth from Po-Wahi, and 166
  m of level tunnel with one turn; no portal, no loading. In the cavern: 69 dwellings (domes carved from earth
  with round glowing doorways: round the plaza, along its ways, 27 of them built into the wall), the Turaga's hut
  with two lightstones on pikes before it, a stable, three market stalls, 27 columns from floor to roof, 63
  stalactites with lightstones, 30 lightstones on posts, a stream, cobbled ways and a plaza of 26 m. East of it,
  by a tunnel with cart rails, the Great Mine: a round chamber, a ring to walk, three terraces down to the
  shaft, the lift's platform under a gantry. Lightvine grows in the tunnels and by the stream (D-43). Not built:
  the mouths at the cove and on the pass, the long tunnels (two barricaded mouths stand for them), Onu-Suva, the
  Great Hall, the Takara pit, the Great Sundial, the Cavern of Light: `MATA_NUI_EXTERNAL_ASSETS.md` ON-01 to ON-07.

**Open questions.**

1. Cavern depth, size and plan.
2. Where each tunnel surfaces.
3. The village's place: the map's "(underground)" points lie 58 to 83 m south-east of the layout's site (4.4).
4. Where the Great Mine and the Cavern of Light lie.
5. Did Lightvine grow on Mata Nui?
6. May the 2003 garden concept dress the 2001 cavern?
7. Are the long tunnels built?

### 5.7 Kini-Nui and the centre

Tags use `bs01:X` = https://biosector01.com/wiki/X , `fw:X` = https://bionicle.fandom.com/wiki/X ,
`bs01:MNOG-W/n` = https://biosector01.com/wiki/Mata_Nui_Online_Game_Walkthrough/Chapter_n and `bs01:MNOG2-W/n` =
https://biosector01.com/wiki/Mata_Nui_Online_Game_II_Walkthrough/Chapter_n (1.3).

**Identity.** Kini-Nui is "the massive temple in the center of the island" [DIGEST bs01:Kini-Nui], "in a valley
to the west of the Mangai Volcano" [DIGEST bs01:Kini-Nui]. It belongs to no Wahi in any source found; from memory
it is neutral ground [RECALLED, research 03]. Under it lies Mangaia. PDF brief: "The inland sacred temple and
its underground connections. Maintain a distinct monumental, ritualistic identity."

**Places.**

| Place | What the sources and images give | Not known |
|---|---|---|
| The valley | The 2001 way leads down "into a protected green valley" [DIGEST bs01:Kini-Nui]. From a brown rocky rim, a broad flat green valley with a small tan temple and pale grey-lilac mountains all round [SEEN kini-nui-distant-view]. A stream runs between the temple's two areas and becomes a waterfall not far from the temple [DIGEST bs01:Kini-Nui] | Valley size [UNKNOWN] |
| Temple, 2001 | BS01: "Kini-Nui has appeared differently in every medium depicting it". In the 2001 game "the base is a broad, flattened dome with spires rising from its sides" [DIGEST bs01:Kini-Nui]. The upper area is "a tall temple with four spires, at the center of which was the Suva-Kaita" [DIGEST bs01:Kini-Nui]. The thumbnail shows a broad flat-topped platform with sloping sides and wide shallow front steps, in khaki to olive-tan stone, with four tall tapering pillars at its corners that lean outward, the front pair taller; mountains behind, grass in front [SEEN kini-nui-main-temple] | Text and image differ: the text says a flattened dome with spires from its sides; the thumbnail reads as a flat-topped platform with pillars at the corners. At 185 px a low dome cannot be ruled out. Sizes [UNKNOWN] |
| Temple, 2003 | In the film it is "much smaller; the base is a tall, steep cone with the top cut off; and the spires emerge from the flat top" [DIGEST bs01:Kini-Nui, 2003]. A dark high-angle view of a round stone dais with a pale central block and figures round it [SEEN suva-kaita-approach] | Not on the baseline |
| Suva-Kaita | The shrine at the temple's centre and the main entrance to Mangaia [DIGEST bs01:Suva-Kaita]. The Toa's masks sit "in slots" on one page and on six carvings on another [DIGEST bs01:Suva-Kaita; fw:Suva_Kaita]: "six life-size carvings of the maskless Toa Mata" [DIGEST bs01:Kini-Nui], attested in a novel only | Shape [UNKNOWN]. Slots or carvings: 8.8 |
| Amaja-Nui | The lower area, across a ravine from the temple: "A raised, larger version of the Amaja Circles" [DIGEST bs01:Kini-Nui], with "a pit of sand in the middle, and some stairs leading to it" [DIGEST fw:Amaja-Nui]. Its stones: Mata Nui "a smooth white rock", Makuta "a rough black rock", and six more [DIGEST fw:Amaja-Nui; fw:Amaja_Circle, page uncertain]. A bridge joins the upper and lower areas [DIGEST bs01:Kini-Nui] | Whether the 2001 game shows it [UNKNOWN] |
| Giant head | Beside the Amaja-Nui stands "a giant statue of the head of the Great Spirit Mata Nui" [DIGEST bs01:Kini-Nui]. In the film a fight "broke apart a portion of the giant stone bust of a maskless Matoran head that overshadowed the Amaja-Nui" [DIGEST fw:Avohkii, 2003] | Size; present in 2001 or only in 2003 [UNKNOWN] |
| Approach, 2001 | By canoe through the tunnel behind Naho Falls, then forest, a collapsed bridge, a rockslide and a "high gate carved with a face", then the valley [DIGEST bs01:MNOG-W/8]. Research 01 takes this gate to be the Gate of Ice (5.5) | Where each stage lies [UNKNOWN] |
| Mangaia | "Beneath Kini-Nui and Onu-Wahi" [DIGEST bs01:Mangaia]: "many twisting passages and several huge chambers", with a main entrance below the Suva-Kaita and a second below the Great Sundial [DIGEST bs01:Mangaia]. 2003, film: "a large chamber with three pools of Energized Protodermis, which form the Three Virtues symbol, and a large, Hau-shaped gate" [DIGEST bs01:BIONICLE:_Mask_of_Light, 2003]. The map draws a long underground band west of the Mangai (4.4) [SEEN comparative-topographic-map-crop] | Layout, depth, look [UNKNOWN] |
| Crossroads (2003) | MNOG II starts from "the crossroads at the center of the island", with a path to each region [DIGEST https://biosector01.com/wiki/Mata_Nui_Online_Game_II:_The_Final_Chronicle, 2003] | Not on the baseline. Its place [UNKNOWN] |
| Map positions | Three variants up to 440 m apart at gameplay scale; the build uses [2] (4.4) | 8.8 |

**Palette** (colours of the local copies).

| Element | Colours | Image |
|---|---|---|
| Temple stone | #a59974, #7b7251; shadow #524b37 | kini-nui-main-temple |
| Grass | #628525, #234508 | kini-nui-main-temple |
| Valley | floor #334d2d; rim rock #927d66, #5d574c; far mountains #8592ae | kini-nui-distant-view |
| Sky | #aac3ca | kini-nui-main-temple |
| Film dais (2003) | #707752, #d3d9b6; dark #1a2009 | suva-kaita-approach |

**Ground and rock.** A grass valley floor with a stream, rock rims, jungle to the south and snow slopes to the
north [SEEN kini-nui-distant-view; comparative-topographic-map-crop]. Build materials: grass (104, 148, 72),
jungle floor (62, 94, 46), brown rock (118, 96, 76) [DESIGN]. Temple stone is khaki to olive-tan, not grey.

**Do.**

- Keep the silhouette of the thumbnail: a broad low platform and four tall tapering pillars that lean outward.
- Keep the platform open and clean. PDF brief: "Keep the ritual platform open; do not turn it into an overgrown
  abandoned ruin."
- Keep long sightlines to the temple across the valley floor.
- Label every Mangaia corridor as interpretation, as the PDF brief requires.

**Do not.**

- No columned classical temple, no stepped pyramid.
- Do not mix the 2001 valley temple with the 2003 cone on a plateau.
- Do not present the boss arena as canon: "A Biokoto boss arena is a game-specific addition, not a canonical
  event." (PDF brief).
- No ruin dressing: no fallen pillars, no vines over the steps.

**Modelling brief** [DESIGN].

- Site: a flat valley floor of 78 m radius at about y 45, with the stream along one side and a viewpoint on the
  rim.
- Platform: about 40 m across at the base and 5 to 6 m high, sides sloping, front steps 12 m wide. The top is a
  terrace at least 28 m across with a slight crown of about 0.5 m, so that the "flattened dome" of the text and
  the flat top of the thumbnail both hold. It is the open floor for the boss fight.
- Pillars: four tapering monoliths at the corners, leaning outward, 18 to 24 m tall, the front pair taller.
- Suva-Kaita: a low round dais about 8 m across at the centre with six mask slots. No Toa carvings unless decided;
  if used they are 3.0 to 3.6 m tall, life size for our Toa.
- Amaja-Nui: a raised circle about 12 m across with a sand pit and steps, across the stream, joined by a bridge at
  least 6 m wide; the giant head about 15 m tall beside it. Both wait for a decision on their year (9.4).
- Mangaia: a separate underground area reached by a stair or shaft of at least 5 by 7 m under the Suva-Kaita.
  Reserve it; no layout exists.
- Hub: four routes meet here. The site does the work of the 2003 crossroads without being it.
- Planting: broad leaves and roots at the valley's edge only.
- **As built (2026-12-03, D-41; the development report's 3.12 has the table).** The temple stands on the north
  bank of the stream that crosses its 120 by 120 m ground and looks south across it: seen from its front it has
  Mount Ihu's snow slopes behind it and grass before it, as the thumbnail has it, and the jungle lies to the
  south. Which bank, which way it looks and every size are ours. A platform 40 m square at its foot and 28 m on
  top, 5.6 m high (its rim at 67.9 m), its four sides sloping, its floor swelling half a metre to its middle; a
  front stair 14 m wide (the brief said 12) of fourteen steps between two cheek walls; four pillars beyond its
  corners, each two tapering slabs side by side with a dark cleft between them, leaning outward, 24 m tall in
  front and 18 m behind; a plain masonry bridge of 21.5 m over the stream on the temple's line. The valley
  floor is kept clear of trees to 110 m from the stream's crossing. Left empty: the platform's middle
  (Suva-Kaita), the south bank (Amaja-Nui and the giant head); nothing leads down (Mangaia):
  `MATA_NUI_EXTERNAL_ASSETS.md` KN-01 to KN-05.

**Open questions.**

1. Flattened dome or flat-topped platform? Spires from the sides or pillars at the corners?
2. Which map position (4.4)?
3. Are the Amaja-Nui and the giant head part of the 2001 site?
4. Mask slots or six carvings?
5. Mangaia: plan, depth, entrance.
6. Does the Gate of Ice close the valley?
7. Which Wahi, if any? The export files it under Le-Wahi for convenience.

## 6. Flora and natural features

Tags use `bs01:X` = https://biosector01.com/wiki/X and `fw:X` = https://bionicle.fandom.com/wiki/X (1.3). The
rule of this section: a name in a source is not a look. Where the last column says so, the plant's shape in the
game is ours, and the asset must be labelled as an interpretation.

### 6.1 Named plants and what is documented

| Name | Where | Documented look or use | What must be our interpretation |
|---|---|---|---|
| Madu (tree, fruit) | Le-Wahi in BS01's list; "trees in jungles of the Matoran Universe, and previously all over the island of Mata Nui" [DIGEST bs01:Madu] | Fruit "small coconut-like"; its juice is "somewhat volatile" and "known to sometimes explode" [DIGEST bs01:Madu]. The unripe fruit, Madu Cabolo, is used as an explosive [DIGEST bs01:Items_in_the_Quest_for_the_Toa] | The whole tree: no source describes it [UNKNOWN]. A palm form would be our guess from "coconut-like" [DESIGN] |
| Bula (berry) | "grew on Mata Nui" [DIGEST bs01:Bula] | "green berries", "small and tasty", "famous for their ability to restore energy" [DIGEST bs01:Bula] | The bush [UNKNOWN] |
| Vuata Maca (tree) | "one in every village" [DIGEST bs01:Vuata_Maca] | The tree is "rare and mysterious"; in the 2001 game its fruit is "depicted with the black and gray color scheme used in The Legend of Mata Nui" [DIGEST bs01:Vuata_Maca]. In Quest for the Toa, crystals "provide energy to the Vuata Maca tree and maintain its life" [DIGEST bs01:Vuata_Maca_Crystal] | Trunk, crown, size [UNKNOWN]. One per village is a strong hook for a landmark tree, but its look is ours [DESIGN] |
| Harakeke | "found all over Mata Nui, but especially around Ga-Wahi" [DIGEST bs01:Flora]; in MNOG II "growing around town, mostly, and along the beach" [DIGEST bs01:Items_in_the_Mata_Nui_Online_Game_II, 2003] | "bush-like flowering plant" [DIGEST bs01:Flora] | Leaf and flower. Harakeke is the Maori name of New Zealand flax, Phormium tenax [DIGEST https://teara.govt.nz/en/node/229450], but research 04 found that "no result says the fictional plant is drawn after Phormium". Strap leaves in a fan are a design aid [DESIGN] |
| Bamboo | "common plant found on Mata Nui"; it "proliferated in and around Ga-Koro" [DIGEST bs01:Flora] | "woody plant"; cut into poles, which the Ga-Koro Guard sharpened and set round the village [DIGEST bs01:Ga-Koro_Guard] | Height and colour [DESIGN] |
| Giant floating pads | Naho Bay | "large green floating pads" that "grew in Naho Bay" [DIGEST bs01:Flora]; bright green, veined [SEEN ga-koro-plaza-mnog] | Underside, stem, rim detail [DESIGN] |
| Seaweed | "grows in the sea surrounding Mata Nui and Mahri Nui" [DIGEST bs01:Flora] | "Strong, elastic", "thick"; woven into Ga-Koro's huts and walkways [DIGEST bs01:Flora; bs01:Ga-Koro] | Colour and frond shape [DESIGN] |
| Underwater plants of Ga-Koro (2003) | East Garden | Tall kelp-like green blades, rounded stones, dark bulbous shapes with light dots [SEEN east-garden] | 2003 image; species unnamed |
| Daikau (carnivorous) | "sporadically around Mata Nui, but primarily in Ga-Wahi" [DIGEST bs01:Flora] against "primarily in Le-Wahi" [DIGEST bs01:Template:MPFlora] | It "mainly fed on insects and small birds, though it would also attack Matoran if one came too close" [DIGEST bs01:Flora] | Its whole look [UNKNOWN]. Region disputed (8.9) |
| Volo tree | "A type of tree found in Le-Wahi" [DIGEST bs01:Flora] | Not described | Everything [UNKNOWN] |
| Le-Wahi vine | "grew in Le-Wahi" [DIGEST bs01:Flora] | "attracted to living things" [DIGEST bs01:Flora]; dark looping vines and vine curtains [SEEN le-koro-celebration-mnog; forest-of-le-wahi] | Leaf form [DESIGN] |
| Swamp Tree | Named in BS01's list only [DIGEST bs01:Flora] | Not described. A buttress-rooted giant stands in Lake Kanae [SEEN lake-kanae] | That the tree in the image is the "Swamp Tree" is not established |
| Le-Wahi jungle trees | Le-Wahi | "trees that reached incredible heights" [DIGEST bs01:Le-Wahi]; fluted trunks, curved roots, rounded emergent crowns, frond silhouettes [SEEN le-koro-elevator; forest-of-le-wahi; treetops-of-le-wahi] | Species mix [DESIGN] |
| Water flowers | Lake Kanae | White-pink flowers on the water [SEEN lake-kanae] | Unnamed |
| Carnivorous swamp plants | Fau Swamp | "carnivorous plants" [DIGEST bs01:Fau_Swamp] | Look [UNKNOWN] |
| Charred trees | Charred Forest | "the trees twisted and black" [DIGEST fw:Charred_Forest]; slender leaning leafless trunks [SEEN charred-forest] | Bark detail [DESIGN] |
| Conifers | Ko-Koro | Snow-laden fir-like trees with short brown trunks [SEEN ko-koro-conifers-mnog]. No text names them | Species; where else they grow [DESIGN] |
| Lightvine | Onu-Wahi tunnels, on one wiki only | "resembled tubular plants with serrated leaves and small flowers, and glowed a bright blue" [DIGEST bs01:Lightvine, single wiki]; contradicted by "vines that grew in Karda Nui" [DIGEST fw:Lightvine] | Whether to use it at all (8.9) |
| Underground garden crops (2003) | Onu-Koro, film concept | Dotted crops in terraced plots [SEEN onu-koro-garden-film-concept] | 2003 concept art; plants unnamed |
| Ocean Grass, Thornplants | Named only; perhaps not Mata Nui at all [DIGEST bs01:Flora] | Not described | Do not use without a source |
| Po-Wahi and Ta-Wahi plants | None | No plant is named for either region; Ta-Wahi has only the burnt trunks | Any shrub or grass there is ours [DESIGN] |

Not found at all: "Cliffvine", "Kalama", "Volo Lutu fruit" (research 04). Lightstones are minerals, not plants
(5.6).

### 6.2 Vegetation kit by region

All of this table is [DESIGN], built on the evidence in 6.1 and section 5.

| Region | Kit | Keep out |
|---|---|---|
| Ta-Wahi | Charred trunks and logs. Nothing alive on the lava field. Grass only at the region's green edges | Living trees in the Charred Forest |
| Ga-Wahi | Giant pads, seaweed, bamboo stands, Harakeke clumps on pads and beach, grass plains, jungle patches inland. A Vuata Maca by the village | Palms as a default; mangrove stilts |
| Po-Wahi | Bare sand and rock. At most sparse dry tufts in rock shade, logged as extrapolation | Cactus, oases, palms |
| Le-Wahi | Giant buttressed trees, a middle storey, large-leaf understorey, vine curtains, swamp plants, water flowers, Madu and Volo as named but interpreted trees | Ball canopies on poles; lawns |
| Ko-Wahi | Snow-laden conifers in sheltered ground near the village, thinning with height; bare ridges | Forest on the high slopes |
| Onu-Wahi | Surface: bare rock. Underground: none by default; Lightvine and garden plots only by a logged decision | Mushroom forests |
| Kini-Nui | Grass floor; broad-leaf jungle at the southern edge; nothing on the temple | Overgrowth on the platform |

## 7. Visual style

### 7.1 The target and what is known about it

- The owner's target is "detailed stylized realism inspired by BIONICLE: Mask of Light and BIONICLE: Masks of
  Power". The second is a supplementary style reference only. No image or description of it is in the reference
  set or the research files, and nothing in this bible rests on it.
- Of the film this project has seen two 185 px stills and one concept sheet (2.2). So "Mask of Light style" is
  defined below mostly by [DESIGN], anchored on the few things seen.
- The film: directors Terry Shakespeare and David Molina, made by Creative Capers Entertainment; the credits list
  "Environmental Design: Dan Fausett, Eric Hilleary, Duane Loose, Dave Max, Ronald Roesch, Roy Smith" [DIGEST
  https://www.imdb.com/title/tt0369281/fullcredits/]. The directors "noted that there were several already
  existing interpretations of the BIONICLE look and chose the commercial style" [DIGEST
  https://en.wikipedia.org/wiki/Bionicle:_Mask_of_Light]. The film "drew heavy inspiration from" the 2001 online
  game [DIGEST fw:Mata_Nui_Online_Game].
- The 2001 game, the source of most of our images: made by Templar Studios as "a Myst-style adventure" in Flash;
  "much of our art was created first in 3D Studio Max, and then rendered to vector for import into Flash" [DIGEST
  https://medium.com/subpixelfilms-com/the-making-of-the-mata-nui-online-game-98d41dfa8089;
  https://www.maskofdestiny.com/news/the-wizards-of-mata-nui, page uncertain]. Its screens are flat
  vector pictures. They give shapes, layouts and colours. They do not give materials, surface detail or
  lighting behaviour: those are ours.
- The setting's roots: Christian Faber "helped to develop the idea of a tropical island setting, which later
  became the island of Mata Nui" [DIGEST bs01:Christian_Faber]; a writer on the original team speaks of "the
  Polynesian feel" [DIGEST https://alastairswinnerton.com/2015/09/07/bionicle-my-actual-part-in-its-origins/].
  Research 04 found no statement that a village's architecture copies a specific Polynesian or Maori building
  type, and adds that "Polynesian-style huts" is interpretation. So no village is to be modelled on a named real
  building tradition.

### 7.2 What stylised realism means here

All [DESIGN] unless tagged.

| Element | Rule | Anchor |
|---|---|---|
| Terrain | Real landform logic (gullies, talus, strata, river cuts) under exaggerated silhouettes. Materials blend by slope, height and wetness; no single-colour ground. The PDF brief: "Avoid generic fantasy villages, flat color-only terrain and primitive final assets." | Ribbed cone, snow ridges [SEEN comparative-topographic-map-crop] |
| Rock | Large clear planes with a hard split between light and shadow, then real surface detail up close. Shadow colour is part of the region's identity: navy in Po-Wahi, slate blue in Ko-Wahi, near black in Ta-Wahi | [SEEN po-koro-settlement-mnog; mount-ihu; ta-koro-architecture-mnog] |
| Vegetation | Big readable masses and large leaves; clumps, not scatter; trunks with character. Kits per region (6.2) | [SEEN le-koro-celebration-mnog; forest-of-le-wahi] |
| Water | Clear teal to turquoise in Ga-Wahi and Lake Kanae, dark and still in the swamp. Soft reflections, visible bed in the shallows | [SEEN ga-koro-plaza-mnog; lake-kanae] |
| Lava | Emissive orange to yellow under plates of dark crust; it lights rock and smoke from below; steam at the sea | [SEEN charred-forest; ta-koro-architecture-mnog] |
| Ice and snow | Snow matt and bright; ice translucent teal with "restrained reflections" (PDF brief) | [SEEN ko-koro-conifers-mnog] |
| Built things | Each village is made of what its region gives: cooled lava and dark masonry, leaves and seaweed, sand and stone, fibre and vines, ice, earth. BS01 says homes were made from whatever the Matoran had to hand [DIGEST bs01:Matoran_Homes] | Section 5 |
| Light | One fixed sun (4.1), warm key, cool fill. Local emitters carry the mood: lava, torches and amber windows, lightstones | [SEEN ta-koro-architecture-mnog; onu-koro] |
| Sky and air | One sky for a seamless island, tinted per region by fog and haze (7.3) | See 7.3 |

### 7.3 Palette and atmosphere by region

Sources give almost nothing on weather and sky. Research 04: "Not found: sky colours, time of day, fog, ash fall,
snowfall, wind, or any per-region ambient sound list". The third column is therefore [DESIGN].

| Region | Key colours seen (full tables in section 5) | What a source says about the air | Proposed atmosphere |
|---|---|---|---|
| Ta-Wahi | #343434 rock, #e7b534 amber, #832304 ember, #f09b40 sky | "a fresh flow of lava meets the sea, steam blowing across the rocks" [DIGEST bs01:MNOG-W/1] | Warm haze, drifting ash and smoke, heat shimmer over lava, orange horizon towards the Mangai |
| Ga-Wahi | #058c05 pads, #198273 water, #dbc181 cliff, #abc5cb sky | "The entire region had very high humidity." [DIGEST, page uncertain, research 02 section 2.0] | Bright soft light, pale blue-grey haze, mist at the falls |
| Po-Wahi | #fde49b sand, #c77748 caps, #012951 shadow, #a7d3fe sky | A route "previously blocked by a sandstorm" [DIGEST bs01:MNOG-W/5] | Hard clear light, deep blue shadow, blown sand at dune crests, dust haze low down |
| Le-Wahi | #448d11 leaf light, #063a03 depth, #b3701d huts, #fbe46e deck | "the dark swamp that lies beneath their treetops" [DIGEST bs01:Le-Koro] | Dim green floor with light shafts and ground mist; bright and airy at canopy level |
| Ko-Wahi | #fefefe snow, #6fa6bb ice, #32415f rock, #6997c9 sky | Fierce storms "made it impossible to travel" [DIGEST bs01:Ko-Wahi]; the Drifts lie under "almost constant storm" [DIGEST bs01:Ko-Wahi] | Cold clear air at the village, blowing snow on the Drifts, low visibility in storms |
| Onu-Wahi | #020101 rock, #e2d77c glow, #bd9c51 mine | "scant torchlight" [DIGEST bs01:MNOG-W/5] | Darkness with warm pools of light; dust in lamp beams; no sky |
| Kini-Nui | #a59974 stone, #628525 grass, #8592ae far mountains | None found | Clear and calm; distant mountains pale and blue |

Build ground tints against the colours seen, for tuning [DESIGN]:

| Build material | Build colour | Nearest colour seen | Note |
|---|---|---|---|
| sand_dune | (224, 188, 122) #e0bc7a | #fde49b, #eec266 [SEEN motara-desert] | The images are paler and yellower in light |
| jungle_floor | (62, 94, 46) #3e5e2e | #1a630a to #448d11 [SEEN forest-of-le-wahi] | The images are more saturated |
| basalt | (60, 56, 58) #3c383a | #343434 [SEEN ta-koro-architecture-mnog] | Close |
| ice | (172, 208, 230) #acd0e6 | #9ac2d1, #6fa6bb [SEEN ko-koro-conifers-mnog] | The images are more teal |
| cliff_tan | (192, 164, 114) #c0a472 | #dbc181 [SEEN ga-koro-on-naho-bay] | The image is lighter |
| grass | (104, 148, 72) #689448 | #628525 [SEEN kini-nui-main-temple] | The image is yellower |

### 7.4 Architecture kits and recurring structures

The village kits, in one line each; detail and evidence are in section 5.

| Village | Forms | Materials | Light | Gate or way in |
|---|---|---|---|---|
| Ta-Koro | Tiered gatehouse, wall ring, domed huts against the wall | Dark masonry, cooled lava | Torches, amber windows, lava glow | Raisable platform bridge and a lifting gate |
| Ga-Koro | Curled-leaf shells and ribbed domes on floating pads | Leaf, seaweed, bamboo, woven mats | Daylight | Shore walkway and a weighted stone gate on the beach |
| Po-Koro | Smooth domes, some stacked; terraces; carved heads | Stone and sand | Daylight; glowing doorways at dusk | Through the mouth of a carved head |
| Le-Koro | Tall beehive huts, woven decks, vine walkways | Fibre, vines, wood, leaves | Shafts through the canopy | Lift and ramps; no gate described |
| Ko-Koro | Ice-block huts, slab enclosure, hall with round-topped towers | Ice and snow | Cold daylight through the gap | One gate on a crevasse |
| Onu-Koro | Low domes, columns, mine terraces | Earth, rock, clay | Lightstones, torches | Cave mouths and tunnels; no gate described |

Recurring structures. None has a stated size (3.1).

| Structure | What is documented | Status for modelling |
|---|---|---|
| Village Suva | A shrine in each village; the Ta-Suva stood "In the center of the village" [DIGEST fw:Ta-Suva]. No source found gives its 2001 shape. From memory, a low stone dome displaying Kanohi [RECALLED, research 04] | Unresolved (9.3) |
| Regional Kini | One temple per Wahi; "little is known about them" [DIGEST fw:Kini]. Interiors appear only in the 2003 console game, which is "semi-canon" [DIGEST fw:Kini] | Unresolved (9.3) |
| MNOG II temples (2003) | Temple of Courage "near Ta-Koro's bridge" and others named for virtues [DIGEST fw:Temple_of_Courage, 2003] | Not on the baseline |
| Amaja Circle | A sand pit with stones used for story-telling; one on the telescope cliff, a larger one at Kini-Nui [DIGEST fw:Amaja_Circle; bs01:Kini-Nui] | Buildable from text; stones' shapes ours |
| Mata Nui stone | A carved head with "three lines on the cheek of the statue resembling a Kanohi Hau, slits for the eyes and nose, and a tiny circle for a mouth" [DIGEST bs01:Mata_Nui_Stone]; used as Ga-Koro's gate weights and along Po-Wahi's paths | Buildable from text; verify against https://bionicle.fandom.com/wiki/File:MNOG_Mata_Nui_stone.PNG |
| Koli or Kolhii field | 2001: a "Koli field" in Po-Koro only. 2003: fields in the other villages. No shape or size found | Po-Koro only on the baseline |
| Lightstone lamp | Yellow crystals on posts and in houses (5.6) | Buildable; sizes ours |
| Toa canister | Lies opened on the beaches where the Toa landed, with "overly large, deep footprints" leading away at Ta-Wahi [DIGEST bs01:MNOG-W/1]. No size or shape found | Unresolved (9.3) |
| Cable car | Route only (5.1, 5.5) | Unresolved (9.3) |
| Ussal stable | Named in Onu-Koro [DIGEST bs01:MNOG-W/5] | Unresolved (9.3) |

## 8. Contradictions register

Merged from the four research files and from our own reading of the images. Each row gives both sides with
their sources, then what the build follows. "Undecided" means nobody has chosen. Tags use `bs01:X` =
https://biosector01.com/wiki/X , `fw:X` = https://bionicle.fandom.com/wiki/X , `bs01:MNOG-W/n` and
`bs01:MNOG2-W/n` for the walkthrough chapters (1.3). "Map" means comparative-topographic-map-crop.

### 8.1 Island, scale, orientation

| ID | Topic | Side A | Side B | The build follows |
|---|---|---|---|---|
| I-1 | Island size | 357 by 178 kio [SEEN faber-early-island-with-side-profile]; the same on the 2001 website [DIGEST https://thegreatarchives.com/encyclopedia/mata-nui-island]; 489 by 244 km [DIGEST bs01:Mata_Nui_(Location)] | 486 km by 285 km; "The May/June 2001 LEGO Magazine gives the length as 257 kio" [DIGEST bs01:Mata_Nui_(Location); fw:Mata_Nui_(Location), page uncertain] | Neither: a gameplay scale (D-01) |
| I-2 | The kio | 1,000 bio [DIGEST bs01:Lexicon; fw:Kio] | "100 BIO = 1 KIO" [SEEN faber-early-island-with-side-profile] | Undecided. It changes only the stated reduction ratio (3.2) |
| I-3 | Matoran height | "a third the height of Toa, half at most" [DIGEST https://board.ttvchannel.com/t/what-are-the-real-world-toa-and-matoran-sizes/51050, fan] | 4.5 ft [DIGEST https://www.bzpower.com/topic/17193-how-tall-are-various-bionicle-supposed-to-be/, fan] | Our own figure: TONUA at 1.75 m (3.3) |
| I-4 | Highest mountain | Mount Ihu in every text (4.6). Research 03 notes that "highest" and "largest" are different claims. Research 01 dates the "highest" line to MNOG II (2003); research 03 calls it 2001 game dialogue | The volcano is drawn taller on the early side profile [SEEN faber-early-island-with-side-profile] | Mount Ihu (D-09) |
| I-5 | Where the Mangai is | "An active volcano at the center of the island" [DIGEST bs01:Mangai_Volcano] | Inside Ta-Wahi on the island's eastern or south-eastern side [DIGEST bs01:Ta-Wahi] | The paintings: mid-way from west to east, about 40% up from the south end |
| I-6 | Where Ta-Wahi is | "in the eastern part of the island" [DIGEST bs01:Ta-Wahi, as research 02 reports it] | "near the south-eastern side of Mata Nui" [DIGEST bs01:Ta-Wahi, as research 01 reports it; research 02 marks that line page uncertain] | The map: the east coast south of Naho Bay |
| I-7 | Where Le-Wahi is | "Turaga Matau's village, Le-Koro, lies hidden in Lewa's jungle region on the west of Mata Nui" [DIGEST https://thegreatarchives.com/sources/official-bionicle-website-2001] | The southern third [DIGEST bs01:Le-Wahi]; "on the southern end of Mata Nui" [DIGEST https://thegreatarchives.com/encyclopedia/le-wahi] | The south (map) |
| I-8 | Where Ko-Wahi is | "Ko-Wahi occupied the western region of Mata Nui" [DIGEST bs01:Ko-Wahi] | Mount Ihu "in the center of Mata Nui" [DIGEST https://thegreatarchives.com/encyclopedia/mount-ihu] | The map: a massif from the west coast to the centre |
| I-9 | Links between villages | 2001: boat, tunnels, cable car (4.8) | 2003: footpaths from a central crossroads (4.8) | A walkable network of our own (D-11) |
| I-10 | Region sizes | Po-Wahi is "second largest" [DIGEST bs01:Po-Wahi] | In the build Ko-Wahi is second and Po-Wahi third (4.3) | Undecided |
| I-11 | Village positions | Up to five map variants per village (4.4) | | One variant each (D-14) |

### 8.2 Ta-Wahi

| ID | Topic | Side A | Side B | The build follows |
|---|---|---|---|---|
| T-1 | Ta-Koro's setting | "in the shadow of the Mangai Volcano" [DIGEST bs01:Ta-Koro]; "a fortified city at the base of the volcano" [DIGEST bs01:MNOG-W/3]; the cone looms behind the gate [SEEN ta-koro-entrance-mangai]; on an island in a lava lake "inside Mangai Volcano" [DIGEST, Fandom page uncertain] | Every map variant puts the village on the east coast, about 300 map units from the crater [SEEN Map] | The map. The one bridge faces the beach, so the Mangai stands behind the fortress for someone arriving (D-17) |
| T-2 | Tren Krom Break | "A lava river on the border between Ta-Wahi and Ko-Wahi", spanned by the cable car [DIGEST bs01:Tren_Krom_Break] | The region's spine "eastward to the sea from the Mangai Volcano" [DIGEST bs01:Ta-Wahi]; the map's label and the early painting's channel run that way [SEEN Map; faber-early-island-with-side-profile] | The spine (D-12). Research 02: "Not resolved" |
| T-3 | Lava Falls | "Falls downstream of Ta-Koro" [DIGEST bs01:Ta-Wahi, 2003] | The map's box [4] on the Mangai's south-east flank, upstream of the village [SEEN Map] | The map (D-13) |
| T-4 | Charred Forest | BS01 titles its page "Charred Jungle" and dates the fire to a battle of the Great War [DIGEST bs01:Charred_Jungle] | The walkthrough says "charred forest" [DIGEST bs01:MNOG-W/3]; another account dates the fire differently (research 04, A.1) | The name Charred Forest. Its place is ours (D-19) |
| T-5 | Great Telescope | At the cliff's summit with the Amaja Circle [DIGEST bs01:Ta-Wahi_Beach] | "on a side opposite to the stones" [DIGEST bs01:Great_Telescope]. Its origin and fate also differ between pages (research 02, C6; research 04, no. 8) | On the outcrop above Ta-Wahi Beach |
| T-6 | The carved face on the beach cliff | In the 2001 game, per research 04: "a large stone face carved into the side of the cliff" [DIGEST bs01:MNOG-W/1] | Research 02: not stated for 2001; it matters as a portal only in 2002 [DIGEST bs01:Bohrok_Nest_Portal] | Undecided |
| T-7 | Towers | Research 02: "No source mentions towers" | Two taller masses flank the gate [SEEN ta-koro-entrance-mangai] | Built with the image: tall tapering masses at the gate, and at every joint of the wall (ours). Owner to confirm (D-33) |
| T-8 | Masonry | Dark grey in the 2001 game [SEEN ta-koro-architecture-mnog] | Khaki blocks in the 2003 film [SEEN ta-koro-courtyard-mask-of-light] | The game's: the baseline is 2001 (D-33) |
| T-9 | Temple of Courage | From MNOG II, "near Ta-Koro's bridge" [DIGEST fw:Temple_of_Courage, as research 04 reports it] | From the 2001 Game Boy Advance game [RECALLED, research 01] | Not placed |
| T-10 | Fates in 2003 | The wikis disagree on how the Wall of History and the Ta-Suva ended (research 02, C4 and C5) | | No effect on 2001 |

### 8.3 Ga-Wahi

| ID | Topic | Side A | Side B | The build follows |
|---|---|---|---|---|
| G-1 | The falls' sculpture | "a giant Kanohi Kaukau statue" [DIGEST bs01:Naho_Falls] | "sculpted into the likeness of Toa Mata Gali" [DIGEST fw:Ga-Wahi] | A Kaukau |
| G-2 | Which shore | "Ga-Koro, Naho Falls and the Hura-Mafa River were all located on the bay's southern shore." [DIGEST bs01:Naho_Bay] | The northern side "lined with high sandstone cliffs, from which Naho Falls constantly flowed" [DIGEST fw:Ga-Wahi] | The southern shore, at the painted river mouth |
| G-3 | Cliff colour | "steep white cliffs" [DIGEST, page uncertain] | "high sandstone cliffs" [DIGEST fw:Ga-Wahi]; ochre in both images [SEEN ga-koro-on-naho-bay; naho-falls-nuva-sculpture] | Ochre (D-26) |
| G-4 | The gate | "a gate on the beach" [DIGEST bs01:Ga-Koro] | A gate in the bay in other summaries (research 02, C9); moved from the shore in 2003 | The beach |
| G-5 | Village materials | Pads "growing from the seabed", huts of seaweed [DIGEST bs01:Ga-Koro] | "built from bamboo and durable plants that resembled lily pads and seaweed" [DIGEST fw:Ga-Koro] | The screen: leaf shells on leaf pads |
| G-6 | Ga-Kini | "(underwater)" on the map [SEEN Map] | Research 02: "No result says Ga-Kini is underwater". The underwater temple in the results is a different, 2003 place [DIGEST https://bionicle.fandom.com/wiki/Temple_of_Purity] | Underwater (D-24) |
| G-7 | Way to Kini-Nui | Behind the waterfall at Ga-Koro, in two digests | "Behind the waterfall near the village of Le-Koro", in one digest; research 03 thinks it an error (C14) | Ga-Koro's falls |

### 8.4 Po-Wahi

| ID | Topic | Side A | Side B | The build follows |
|---|---|---|---|---|
| P-1 | Po-Koro's place | Inside the Motara Desert, the east of Po-Wahi [DIGEST bs01:Motara_Desert] | Unlabelled markers in central-west Po-Wahi [SEEN Map] | The markers, with the dune zone widened west (D-22) |
| P-2 | The dock | In Leva Bay, "A bay located off the northern coast of Po-Wahi" [DIGEST bs01:Leva_Bay] | "a dock was also on its eastern coast" [DIGEST bs01:Motara_Desert] | Leva Bay (D-22) |
| P-3 | Statues on the Path of Prophecies | "Three statues of Matoran heads on either side of the road." [DIGEST bs01:Path_of_Prophecies] | "flanked on either side by six large statues of maskless Matoran heads" [DIGEST bs01:Po-Koro] | Three a side, provisional |
| P-4 | Quarry sculptures | "six large statues of the Toa Mata's Kanohi mounted on Matoran heads" [DIGEST bs01:Po-Wahi_Quarry] | "statues of the Kanohi masks, such as Akaku, Hau and Miru" [DIGEST bs01:Po-Wahi]; a mask "beneath a giant bust" [DIGEST https://en.brickimedia.org/wiki/Pohatu] | Six |
| P-5 | Hut material | "The Po-Matoran carved their houses out of stone" [DIGEST bs01:Po-Koro] | "domed huts hewn from stone and sand" [DIGEST fw:Po-Koro] | Smooth domes as seen |
| P-6 | Tiro Canyon trap (2002) | Who set it differs between pages (research 02, C13) | | No effect on 2001 |

### 8.5 Le-Wahi

| ID | Topic | Side A | Side B | The build follows |
|---|---|---|---|---|
| L-1 | Lake Pala | "Second-largest lake", north of Kanae Bay [DIGEST bs01:Lake_Pala] | "A small lake in the northeast of the Wahi" (research 03, C2); one line puts Kanae Bay "west of Lake Pala" (research 01, no. 13) | The map |
| L-2 | Le-Koro's huts | Hanging beehives; a village "disguised to look like hanging jungle weeds" | Built "from tree bark" [DIGEST bs01:Matoran_Homes]; huts on platforms [DIGEST https://www.maskofdestiny.com/?p=8370, fan]; huts that seem to rise from the deck [SEEN le-koro-celebration-mnog] | Both forms (5.4) |
| L-3 | Under Le-Koro | Its trees "grew in Lake Kanae" [DIGEST bs01:Lake_Kanae] | "suspended high above the Fau Swamp" [DIGEST bs01:Le-Koro] | Research 03: "Compatible if the lake's arm and the swamp meet there; no source says so." The build has dry ground (5.4) |
| L-4 | Le-Kini | "housed in Le-Koro" (research 01, no. 11) | A separate map point north of the village [SEEN Map] | The map point |
| L-5 | Lewa's landing | Kanae Bay [DIGEST bs01:Kanae_Bay] | Elsewhere in a comic that is not canon (research 01, no. 17) | Kanae Bay |

### 8.6 Ko-Wahi

| ID | Topic | Side A | Side B | The build follows |
|---|---|---|---|---|
| K-1 | Way into Ko-Koro | "a single gate facing a massive crevasse" [DIGEST bs01:Ko-Koro] | 2001 game: a hidden door, an ice tunnel, a lock [DIGEST bs01:MNOG-W/7]. 2003 game: a rope ladder to a guarded plateau [DIGEST bs01:MNOG2-W/4] | The gate on the crevasse |
| K-2 | North March | "in Ta-Wahi" [DIGEST bs01:Tren_Krom_Break] | Listed under Ko-Wahi [DIGEST bs01:Ko-Wahi] | A border saddle; filed under Ko-Wahi |
| K-3 | Reaching the North March | "could only be reached by cable car" [DIGEST bs01:North_March] | | A walkable pass (D-11) |
| K-4 | Glaciers | Two, with the village between them [DIGEST bs01:Ko-Wahi] | The Three Brothers Bridge spans "a deep crevice between three massive glaciers" [DIGEST bs01:Ko-Wahi] | Two walls at the village; the bridge is not placed |
| K-5 | Roof | "hidden beneath a giant block of ice" [DIGEST bs01:Ko-Koro] | Sky shows above the plaza [SEEN ko-koro-conifers-mnog] | Undecided; a half roof is proposed (5.5) |

### 8.7 Onu-Wahi

| ID | Topic | Side A | Side B | The build follows |
|---|---|---|---|---|
| O-1 | Onu-Koro's place | The map's "(underground)" points [1] and [2][3] [SEEN Map] | The [5] circle and [4] box on the reef coast, which research 01 reads as surface icons [SEEN Map] | The [5] circle. Undecided |
| O-2 | House material | "carved from earth" | "Rock or clay"; "built into the cavern wall" (both as research 03 gives them, C15) | Domes as seen |
| O-3 | Lighting | A lightstone in each house [DIGEST bs01:Onu-Koro] | 2001 game: "lit only by the occasional torch or candle" [DIGEST bs01:MNOG-W/5]. Research 03 explains it by the story (C16) | Both |
| O-4 | Way down to Mangaia | "The dial then gave way to a spiral staircase" | "A one-way elevator from Onu-Wahi into Mangaia"; both from one page [DIGEST bs01:Sundial_Entrance] | Not built |
| O-5 | Mine shaft | "Shaft B" | "Mine Shaft 8" (research 03, C10) | No effect |

### 8.8 Kini-Nui and Mangaia

| ID | Topic | Side A | Side B | The build follows |
|---|---|---|---|---|
| N-1 | Position | Variant [2], west of the Mangai, and the text [DIGEST bs01:Kini-Nui] | Variant [4], north-east of the Mangai; variant [5], north of Mount Ihu [SEEN Map] | [2] (D-10) |
| N-2 | Form by year | 2001: a flattened dome, spires from its sides, large, in a valley | 2003: a steep truncated cone, spires from the flat top, much smaller, on a plateau [DIGEST bs01:Kini-Nui] | 2001 |
| N-3 | 2001 form, text against image | "the base is a broad, flattened dome with spires rising from its sides" [DIGEST bs01:Kini-Nui] | A flat-topped platform with pillars at its corners [SEEN kini-nui-main-temple] | A platform with a slight crown. Undecided |
| N-4 | Suva-Kaita | Masks "in slots" [DIGEST bs01:Suva-Kaita] | Masks on six carvings of the Toa [DIGEST bs01:Kini-Nui] | Slots, provisional |
| N-5 | Kini and "temples" | The regional Kini [DIGEST fw:Kini] | MNOG II's temples named for virtues [DIGEST fw:Temple_of_Courage, 2003]. No result says whether they are the same buildings (research 04, no. 5) | Kini anchors only |
| N-6 | Mangaia on the map | The band labelled "...a (underground)[4]" [SEEN Map] | That it is Mangaia is research 01's inference | Not built |

### 8.9 Flora and objects

| ID | Topic | Side A | Side B | The build follows |
|---|---|---|---|---|
| F-1 | Daikau's region | "primarily in Ga-Wahi" [DIGEST bs01:Flora] | "primarily in Le-Wahi" [DIGEST bs01:Template:MPFlora] | Not placed |
| F-2 | Lightvine | In Onu-Wahi's tunnels [DIGEST bs01:Lightvine] | "vines that grew in Karda Nui" [DIGEST fw:Lightvine]; research 03 found nothing on Mata Nui | Not used by default |
| F-3 | Vuata Maca crystals | A Quest for the Toa item [DIGEST bs01:Vuata_Maca_Crystal] | The "Crystals" of MNOG II are six other objects [DIGEST bs01:Crystals] | Not used |
| F-4 | Bird names | Kahu and Kewa in 2001 | Gukko in 2003 (research 03) | 2001 names, if any are shown |

### 8.10 Where text and our images disagree

Collected for convenience; each is a row above or a note in section 5.

- Ta-Koro: no towers in the text, tower-like masses in the thumbnail (T-7).
- Ta-Koro: dark grey masonry in the game, khaki in the film still (T-8).
- Tren Krom Break: a "lava river" in the text; on the map crop only a thin crack line with orange flecks (4.2).
- Ga-Wahi: "white cliffs" in one text, ochre cliffs in both images (G-3).
- Le-Koro: "hanging" huts in the texts; in the screen they seem to stand on the deck (L-2).
- Ko-Koro: "beneath a giant block of ice" in the text; open sky in the screen (K-5).
- Kini-Nui: a "flattened dome" in the text; a flat-topped platform in the thumbnail (N-3).
- Ko-Wahi: conifers in the screen; no text names a tree there (6.1).

## 9. Not found, not run, unresolved

### 9.1 Not found

Merged from the "not found" lists of the four research files. Every item is [UNKNOWN]: no source was found with
the access we had. Several are budget gaps.

- **Maps.** Who painted the final island map and when; any text that compares the maps; the meaning of the
  numbers [1] to [5]; maps printed in guide books, the Encyclopedia or the film; the book behind 486 by 285 km;
  what the 2001 website said about villages other than Le-Koro.
- **Sizes.** Any height of a mountain, cliff or fall except the 2003 Lava Falls; any size of a hut, wall, bridge,
  Suva, Kini, field, tree, lake, river or canister; an official Matoran height; any travel time or distance.
- **Positions.** Leva Bay's coast; Po-Kini; Po-Koro on a map we can see; the Nui-Rama hive; the Cavern of Light;
  the Great Mine relative to Onu-Koro; the Ta-Suva inside Ta-Koro; the Three Brothers Bridge; the Gate of Ice;
  the Kumu Islets on a map; the ends of the Onu-Koro Highway; the cable car's line; every tunnel mouth.
- **Looks.** All six Kini and all six village Suva for 2001; the Suva-Kaita; the hive inside and out; a bird
  perch or stable in Le-Koro; the Ussal race track, the bazaar and mine machinery in Onu-Koro; any underground
  plant; step, statue and carving counts at Kini-Nui; the cable car; a Toa canister; the trees and bushes behind
  the names Madu, Bula, Vuata Maca, Daikau and Volo.
- **The film.** Any comparison of the 2001 villages with their 2003 film designs; film designs for Ga-Koro and
  Po-Koro (from memory the film shows neither [RECALLED, research 04]); Mask of Light concept art beyond the one
  sheet we hold; the film's route across the island.
- **State of the island.** Bohrok damage of 2002 by region; fixed air routes; which Wahi Kini-Nui belongs to.
- **Atmosphere.** Research 04: "Not found: sky colours, time of day, fog, ash fall, snowfall, wind, or any
  per-region ambient sound list".
- **Readings to look at again** (research 01): the "100 BIO = 1 KIO" line; every position read from the crop;
  "Mangaia" as the completion of the cut label; the two unlabelled markers in Po-Wahi.
- **Stray search fragments** that no page confirmed (research 04): a Suva with a "head on top" seen "only on the
  toy canister lids"; the Gate of Ice as "a giant carving of a Great Spirit's head"; that Kini-Nui "was cancelled
  from The Legend of Mata Nui"; Takua reaching Onu-Koro "from Vakama's hut through a large tunnel network".

### 9.2 Follow-up searches that did not run

The search budget ran out. These are the research files' own lists, in their order.

Research 01:

1. The Great Archives' page for the 2001 official website: village descriptions.
2. The exact figures "486 kilometers" and "285 kilometers" for Mata Nui, to find the book.
3. The Great Archives encyclopedia entries for the Mangai Volcano, Ta-Koro, the Lake of Fire, the Tren Krom
   Break and the Lava Falls.
4. BS01 pages: Ko-Kini, Po-Kini, Onu-Koro Highway, Leva Bay, Three Brothers Bridge, Nui-Rama Hive.
5. The film's route (https://biosector01.com/wiki/Saga_Guides/The_Mask_of_Light) and the 2002 Bohrok attacks per
   village.
6. The full-size comparative map and https://wiki.thegreatarchives.com/index.php/Map_of_Mata_Nui, for the legend
   and the Po-Koro, Leva Bay and Kumu Islets labels.

Research 02: the story chapters for Ga-Koro and Po-Koro on wallofhistory.com; Quest for the Toa; BS01's Ta-Wahi
wildlife pages.

Research 03:

1. Templar Studios notes for the 2001 game's Onu-Koro, Ko-Koro and Kini-Nui chapters (templargames.tumblr.com).
2. BS01 pages: Le-Kini, Ko-Kini, Onu-Kini, Suva, Kumu Islets, Papa Nihu Reef, Place of Shadow, Gate of Ice, Marn
   Tunnels.
3. BS01 "Mata Nui Explorer (2003)" texts per location.
4. Mask of Light scene breakdowns, concept art and director's commentary for Ko-Koro, Onu-Koro, Kini-Nui and
   Mangaia.
5. The 2002 Bohrok online animations' views of Le-Koro, Onu-Koro and Ko-Koro.
6. BIONICLE Encyclopedia and Tale of the Toa passages for Kini-Nui, Mangaia, Onu-Koro and Ko-Wahi.
7. Official statements on Matoran and Toa height and on the island's size.
8. The cancelled 2001 PC game The Legend of Mata Nui: its Le-Wahi, Ko-Wahi, Onu-Wahi, Kini-Nui and Mangaia
   levels.

Research 04: the walkthrough chapters of the 2001 game for Ta-Koro, Po-Koro and Le-Koro; every follow-up on
plant looks, the 2001 Suva, the Kini, the cable car, canister size and atmosphere.

Research 03 adds: "Most open questions are visual." The fastest fixes are to look at these, none of which was
opened:

- https://wiki.thegreatarchives.com/index.php/Map_of_Mata_Nui (the full comparative map and its legend)
- https://biosector01.com/wiki/Gallery:Mata_Nui_Online_Game and
  https://bionicle.fandom.com/wiki/Gallery:Mata_Nui_Online_Game (2001 game screens)
- https://biosector01.com/wiki/Gallery:Mata_Nui_(Location) , https://biosector01.com/wiki/Gallery:Concept_Art
  and https://biosector01.com/wiki/Gallery:Matoran_Homes
- https://templargames.tumblr.com/post/6254371419/storyboards-from-mnolg-2001 and
  https://templargames.tumblr.com/post/6494704713/mnolg-storyboards-ta-koro
- https://www.maskofdestiny.com/biomediaproject/movies/mask-of-light/concept-art (film concept art)
- https://biomediaproject.com/bmp/play/web-games/mnog/ and https://archive.org/details/MataNuiOnlineGame (the
  2001 game itself)

### 9.3 Unresolved assets

Every structure or object the build needs for which the reference is missing or too weak for a final model. Do
not finish any of these as a final asset; block out and label. "Have" lists what this project holds.

| # | Asset | Have | Missing |
|---|---|---|---|
| 1 | Naho Falls sculpture, 2001 form | Text; one image of the 2003 Nuva form | Any image of the 2001 sculpture: the mask's shape, how the streams fall, the cliff around it |
| 2 | Ta-Koro bridge and shore fort | Text only. Built from it (D-35): six piers, a lesser gate, a closed house | Number, shape and spacing of the platforms; the fort's exterior; the winch |
| 3 | Ta-Koro plan | One screen of the gate court; one distant thumbnail. Built on a plan of our own (D-32) | Wall height and plan, towers or none, hut types and count, Vakama's hut exterior |
| 4 | Village Suva, all six | A recalled dome shape | The 2001 shape, size and place in each village |
| 5 | Regional Kini, all six | Map points for four; names | Everything about their look. Only a 2003 console game shows them |
| 6 | Great Telescope and its Amaja Circle | One image 92 px wide; text | Joints and mount, base panels and carvings, scale, the circle's stones |
| 7 | Cable car, both stations, the outpost hut | Route only | Everything |
| 8 | Toa canister | Text: opened, on the beach | Size and shape |
| 9 | Mangai summit and crater | Two map paintings; one distant thumbnail | Crater interior, rim, vents |
| 10 | Ga-Koro gate, pump, boats | Text. The village is built on a plan of our own (D-36), its gate as a plain stone frame | The gate's look and mechanism; the pump; boats. The pads' true plan and number |
| 11 | Ga-Kini | A map point | Everything, including whether it is underwater |
| 12 | Po-Koro gate head and road statues | One thumbnail of the gate. Not built: the ring's one gap is kept for the head (D-37) | Detail of the head; the statues' look and count; the Mata Nui stones (an image URL is known, 7.4) |
| 13 | Po-Koro: the pale frame structure | Visible in the screen | What it is |
| 14 | Quarry statues | One thumbnail showing two | Which six masks, their doorways and key holes, the Quarry's sections |
| 15 | Leva Bay dock, souvenir stand, ferry | Text | Their look |
| 16 | Tiro Canyon | A map label | Any image; its true course |
| 17 | Le-Koro lift, deck plan, bird perches | One screen, one thumbnail of the trunk. The village is built on a plan of our own, with a ramp of our own in the lift's stead (D-40) | The lift's design; how huts hang; the plan; any perch |
| 18 | Nui-Rama hive | A recalled interior | Exterior and place |
| 19 | Fau Swamp at ground level | Text | Any image; the carnivorous plants |
| 20 | Ko-Koro gate, crevasse crossing, ice roof | Text; one screen of the plaza. The village is built on a plan of our own (D-39): open to the sky, the gate a gap, no crevasse yet | The gate; the block of ice from outside; rooms cut in the glacier |
| 21 | Gate of Ice | A stray text fragment | Everything |
| 22 | Onu-Koro cavern | One dark thumbnail; text. Built on a plan of our own (D-42) | Plan; the Great Hall, the Takara pit, the bazaar, the stable, the race track |
| 23 | Tunnel mouths, all | Two short descriptions, one of them 2003 | Position and look of each |
| 24 | Great Mine, Great Sundial, Cavern of Light | Two thumbnails; text. The mine is built from its thumbnail, its gear ours (D-42); the sundial and the Cavern of Light are not | Machinery, the lift, the sundial, the pump; where they lie |
| 25 | Kini-Nui temple | Two thumbnails; text that disagrees with them. Built as the thumbnail shows it, its floor crowned half a metre for the text's dome (D-41) | The true form, step count, pillar shape, the Suva-Kaita |
| 26 | Amaja-Nui, giant head, bridge, waterfall | Text. The bridge is built as plain masonry (D-41); the fall is the stream's own surface | Their look, and whether they belong to 2001 |
| 27 | Mangaia | Text | Everything |
| 28 | Named plants | Names (6.1) | The look of the Madu, Bula, Vuata Maca, Daikau and Volo plants and of Harakeke |
| 29 | Island outline, north and south ends | An early concept painting | The final map's north coast, Leva Bay, the north-east spit, the southern tail, the Kumu Islets |
| 30 | Mask of Light environments | Two thumbnails, one concept sheet | The film's look for every region: the style target itself |
| 31 | Underground material set | Thumbnail palettes | Rock, earth and cobble references for caves and tunnels |
| 32 | Sky and weather | Sky colours in a few screens | Any per-region reference |

### 9.4 Decisions waiting for the owner or the technical lead

1. The built island is about 11% short for its width against the official 2:1 (3.2). Stretch it or accept it?
2. Ta-Koro is built with the game's dark masonry and with towers (D-33). Confirm, or say film and none.
3. Lava Falls, a 2003 item, stays on a 2001 island (D-13). Confirm.
4. Le-Koro: make the ground under the village wet, as the sources say (5.4)? Built over the marsh as it lies, pools and all (D-40). Is the ramp acceptable until the lift can be modelled?
5. Ko-Koro: full roof, half roof or open (K-5)? Built open, as the 2001 screen shows it (D-39).
6. Onu-Koro: build the long tunnels to Le-Koro and Ta-Koro, or barricade their mouths (5.6)? Barricaded for now (D-42).
7. Onu-Koro's site: the [5] circle or the "(underground)" points (O-1)? Built 57 m south-west of the layout's point, where the rock allows (D-42).
8. Kini-Nui: platform or dome (N-3)? Built as the thumbnail's platform, its floor crowned half a metre, on the
   stream's north bank looking south (D-41). Are the Amaja-Nui and the giant head part of the 2001 site? The
   south bank is kept empty for them.
9. Underground plants: Lightvine and the film's garden, or none (F-2)? Lightvine: yes, by the owner's word (D-43). The garden: not built.
10. Po-Koro's position once the full map can be seen (P-1).
11. The working sizes of 3.5: door, hut, 25 m clear floor (D-20).
12. Rename the `ev` level `canon` in `layout.py` (D-15).
13. Region sizes: should Po-Wahi be larger than Ko-Wahi, as the text has it (I-10)?
14. Ga-Koro and Po-Koro are built on plans of our own (D-36, D-37): twelve pads; a closed ring with one gap and
    no carved head yet. Confirm, or give a plan.

## 10. Design decision log

Newest entries at the bottom. "TL" is the technical lead; "WB" marks a decision taken while writing this bible,
flagged for review. Every row is [DESIGN].

| ID | Date | Decision | Reason | By |
|---|---|---|---|---|
| D-01 | 2026-12-02 | World scale 1.6 m per unit of the 1000 px comparative map; x east, z south, y up; map (500, 500) is the origin. Island about 1301 m by 2330 m, about 1.46 km2 | A gameplay scale, not canon: about 1:210 against 489 by 244 km (3.2) | TL |
| D-02 | 2026-12-02 | The island's size is set by the characters | Fighters are 3.0 to 5.2 m tall and run 5.6 to 7.5 m/s; neighbouring villages come out 1 to 2 minutes apart and the island about 6 minutes end to end (3.3, 3.4) | TL |
| D-03 | 2026-12-02 | Structures are built at the characters' scale: at least 4 m clear width and 6 m clear height wherever a fighter passes; no interiors | The largest fighter is 2.7 m across and 5.2 m tall | TL |
| D-04 | 2026-12-02 | Outline: the centre from the comparative map crop, the north and south ends from Faber's early painting fitted through six landmark pairs | The PDF embeds only the centre crop. The north-east spit and the southern tail are low confidence (4.2) | TL |
| D-05 | 2026-12-02 | One fixed sun: azimuth 245 degrees, elevation 42 degrees; large shadows baked | Economy on mobile hardware; Ta-Koro sees the Mangai against the light | TL |
| D-06 | 2026-12-02 | Multi-level places are physical: an underground layer for Onu-Wahi with cave mouths, a canopy layer for Le-Koro, Ga-Koro on the water. No portals, no loading screens | The island is seamless | TL |
| D-07 | 2026-12-02 | Baseline: the intact island of 2001. Later items are flagged (1.2) and need a row here to enter the build | The owner's rule | Owner |
| D-08 | 2026-12-02 | Heights as exported: Mount Ihu about 315 m, Mangai crater floor about 187 m, Kini-Nui 45 m, Po-Koro 41 m, Le-Koro 8 m, Ta-Koro's rock 11 m | No source gives a height (4.6); relief is exaggerated on purpose (3.6) | TL |
| D-09 | 2026-12-02 | Mount Ihu stands higher than the Mangai | Every text says so; only the early side profile draws the opposite (I-4) | TL |
| D-10 | 2026-12-02 | Kini-Nui at map variant [2], west of the Mangai | The one variant the text supports (N-1) | TL |
| D-11 | 2026-12-02 | A fully walkable surface network of natural routes joins all sites | The game is a brawler on foot. The 2001 sources link villages by boat, tunnel and cable car (4.8) | TL |
| D-12 | 2026-12-02 | The Tren Krom Break is built as the lava river from the Mangai's crater east to the Lake of Fire and on to the sea | The Ta-Wahi text, the map label and the early painting agree; the border-river reading is not followed (T-2) | TL |
| D-13 | 2026-12-02, revised 2026-12-03 | The Lava Falls stand at the map's box [4] on the Mangai's south-east flank, as a real drop into a pool | The map position is the only one we can see. It is a 2003 item on a 2001 island and must be labelled so (T-3) | TL |
| D-14 | 2026-12-02 | Each village sits at or between map variants: Ta-Koro, Ga-Koro and Le-Koro inside their dashed circles, Onu-Koro inside its [5] circle, Ko-Koro between [3] and [5], Po-Koro between two unlabelled markers | The legend that would rank the variants is outside the crop (4.4) | TL |
| D-15 | 2026-12-02 | The `ev` level `canon` of `layout.py` is read in this bible as "stated by a text digest". Proposal: rename it `text` | The sources behind it are search digests of wiki pages; the owner forbids claiming canonical accuracy without evidence | WB |
| D-16 | 2026-12-02 | Five evidence tags and a URL shorthand are used throughout (1.3); research tags are carried over without upgrade | The owner's rules on evidence | WB |
| D-17 | 2026-12-03 | Ta-Koro has one bridge, on the lake's north-north-east side facing the beach approach; the Lake of Fire's radius becomes about 86 m | The sources describe one bridge. Someone arriving from the beach sees the Mangai behind the fortress, as in the game's view | TL |
| D-18 | 2026-12-03 | Routes from the south no longer end at the lava ring. One natural crust bridge, a roofed lava-tube stretch, carries the walk over the lava river west of the lake | Keeps the single bridge and still joins the south to the village. A gameplay invention: no source describes it | TL |
| D-19 | 2026-12-03 | The Charred Forest lies on the plain west and north-west of the lake, reached along the lake's north shore | The game reaches it "off to the right" of the approach; the old anchor lay in the lava | TL |
| D-20 | 2026-12-02 | Working sizes: Matoran door 1.2 by 2.2 m, hut 5 to 7 m across, at least 25 m of clear floor where a fight is expected (3.5) | No size exists in any source; these keep villages readable beside 3 to 5 m fighters. To be confirmed against the existing arenas | WB |
| D-21 | 2026-12-03 | Coast: every region's relief fades to the shoreline. Real beaches at Ta-Wahi Beach, on Ga-Wahi's shore south-east of Ga-Koro, on Leva Bay's inner shore, at Ko-Wahi Beach and in Onua's landing cove. Shore landmarks are snapped onto land | Fixes the offshore anchors and cliff-top landings of 4.10 | TL |
| D-22 | 2026-12-03 | Po-Wahi: the reconstructed north coast stands. The Quarry moves inland to about world (230, -690) with its mouth towards a four-way junction at about world (110, -760). One dock, on Leva Bay's inner shore, replaces the east-coast dock. The routes po_north and po_dock give way to junction to Leva Bay and junction to Quarry. The dune zone is widened west so Po-Koro stands at the desert's edge | The Quarry lay under the sea (4.10); the texts put it inside the desert on a branch path, describe the dock as a spit of stone in Leva Bay, and place Po-Koro in the desert (P-1, P-2) | TL |
| D-23 | 2026-12-03 | Ko-Koro's pad returns to 104 m. Routes no longer cut pads and become broad natural grades, not trenches | Route grading had cut the pad to 79 m at its centre (4.10) | TL |
| D-24 | 2026-12-03 | Ga-Kini is underwater; its anchor moves into the water | The comparative map labels it "(underwater)". No text confirms it (G-6) | TL |
| D-25 | 2026-12-03 | Sections 4.5, 4.7, 4.8 and 4.10 describe the export of 2026-12-02 and are kept as a record until the next export is measured (4.11) | The terrain was under revision while this bible was finished | WB |
| D-26 | 2026-12-03 | Ga-Wahi's cliffs are pale ochre | Both local images show ochre; "white" and "sandstone" are text only (G-3) | WB |
| D-27 | 2026-12-03 | World scale reset on the owner's targets: 2.96 m per map unit (1.85 times D-01), applied one to one in the game's metres. Mainland 3978 by 2364 m, 4.88 km2. Supersedes D-01's figures and D-02's travel times | Captures showed the island, and Ta-Koro's rock above all, too small beside TOAKU; the owner set about 4000 m by 2200 to 2400 m. The characters are untouched (3.2, 3.3) | Owner |
| D-28 | 2026-12-03 | Heights are scaled on their own, by 1.35: Mount Ihu 642 m, the Mangai's rim 380 m; routes re-cut at the same grades. Supersedes D-08's heights | The owner's targets (Ihu 600 to 700 m, Mangai 350 to 450 m) and "believable slopes and accessible traversal": every landmark is still reached on foot | Owner |
| D-29 | 2026-12-03 | Settlement grounds are sized on their own, in metres (3.5), and laid level in the terrain; dwellings 5 to 8 m; clearances wherever a fighter passes raised to 6 m by 7.5 m, 10 m wide where a fight is expected. Supersedes D-03's 4 m by 6 m and D-20's sizes | The owner's targets; DREADNOUGHT is 2.7 m across, two fighters pass at 6 m | Owner, TL |
| D-30 | 2026-12-03 | What stands on the island is drawn by its apparent size, in four levels; beyond 400 m a forest is one sheet over its trees; tree crowns are several masses, not one dome. Giants 25 to 50 m, ordinary trees 8 to 20 m | The frame budget on a phone at the new scale; 6.2's "ball canopies on poles" is a keep-out, and the first crowns were that | TL |
| D-31 | 2026-12-03 | The in-game map is a chart painted by the pipeline from the island as built (coast, relief, ground colours, canopy, water, lava, routes); names and marks are drawn over it by the game. It follows the printed maps' manner only (painted relief, a colour to a region, north up) and copies none of them. Its underground layer shows only what the layout reserves below until the caverns exist | The owner's brief: "based on the actual implemented world geography rather than an unrelated static illustration"; no reference map could be reproduced without claiming an accuracy the build does not have (4.4) | TL |
| D-32 | 2026-12-03 | Villages are built from procedural architecture kits (one per village, no shared generic building) laid out by rules on the site's own ground; what a kit cannot honestly carry is left out and specified for hand modelling (`MATA_NUI_EXTERNAL_ASSETS.md`). Ta-Koro's plan (a wall ring at the rock's edge, one gate, dwellings in 21 of 35 wall sections, 22 huts round a court clear to 26 m, a street from the gate) is ours | The owner's brief: detailed exteriors, modular kits with variations per region, no primitives presented as assets. No source gives a plan of any village | TL |
| D-33 | 2026-12-03 | Ta-Koro follows the 2001 game's screen: dark grey masonry in tiers with ledges and crags, tall narrow amber windows, flames with their light on the stone, pale domed huts. Tall tapering masses stand at the gate (the thumbnail shows two) and, ours, at every joint of the wall. The film's khaki blocks are not used | The baseline is 2001 (D-07); mixing the two needs a logged decision (5.1 "Do not"). Settles T-8; T-7 is built with the image and flagged for the owner | AD |
| D-34 | 2026-12-03 | Ground laid by hands is a ground material of its own (`paving`), put by `layout.PAVED` inside a village's building ground, which the terrain step makes level to the stone there; its tone is set per place (Ta-Koro: dark). Light from torches and braziers is drawn as additive pools on walls and ground | The screen shows "dark flagstones with pools of amber light". A paved mesh over uneven ground would cut through it or float; as terrain it also shows in the far view and on the chart | TA |
| D-35 | 2026-12-03 | Ta-Koro's bridge is six stone piers end to end with half-metre seams, their flat tops the deck; bodies walk one continuous railed deck 9 m wide. At its head a lesser gate and a closed house (the winch room); no winch is modelled | The texts give "several stone platforms that could be raised and lowered into the lava" and a "winch room", nothing of their look. A fighter must be seen to stand on stone: gaps wide enough to read as gaps would have him walk on air | TL |
| D-36 | 2026-12-03 | Ga-Koro is twelve floating leaves (one of 22 m radius to fight on, six of 15 m, five smaller), their tops 0.6 m above the sea on water dredged to 2.6 m, joined by leaf walkways 6 m wide that are railed for the ground rules; eleven huts in the screen's two forms; the gate a plain stone frame on the beach south of the village. Its greens are less saturated than the screen's | The texts give pads, walkways "made from a similar material" and "a gate on the beach", no number and no plan. Walkways are sized for a fighter of 5.2 m (3.5). The screen's near-pure green (#058c05) read as paint beside this island's plants | TL |
| D-37 | 2026-12-03 | Po-Koro is closed by a ring of pinnacles and low rocks standing shoulder to shoulder, with one gap toward the Path of Prophecies. The gate "carved into the mouth of a large Matoran head" is not approximated: the gap is left for a modelled head. Domes stand in yards round an open middle; the Koli field lies behind it between two stepped terraces | "surrounded by huge rocks and there was only one entrance in". A head is a sculpture: one made of rules would be a guess presented as an asset, which the owner's brief forbids | TL |
| D-38 | 2026-12-03 | A village is drawn at the level of detail that still shows of it: everything within 220 m of its edge, its masses to 560 m, its silhouette to 2.5 km, nothing beyond. Whether bodies can walk a village, and leave it only by its way in, is checked on the shipped data with the game's own ground rules, without a browser, for every body size (`walkcheck.mjs`); every kit file is measured (`kits/check.py`) | Three villages drawn from everywhere cost up to 19 000 triangles a frame out of sight. Po-Koro's first ring left 1.75 m between two rocks and no picture showed it | TL |
| D-39 | 2026-12-03 | Ko-Koro is an enclosure of tall ice sheets in two rows, open to the sky as the 2001 screen shows it. It has two ways in, as the texts have it: the gate toward the gully the Le-Wahi way climbs, left as a gap because its look is unknown, and a vaulted passage beside the Sanctum where the northern way arrives, standing for the "tunnel that led from the Sanctum to the Drifts". The Sanctum is turned 19 degrees off the gate's line so that the back way passes beside its terrace. Terraces and stair flights are walked on as turned box decks | Two routes reach the village from opposite sides and the texts give two entrances: a single gate would have sent one of them 250 m round the ring. The roof is the owner's to decide (9.4 no. 5). No crevasse is cut yet: terrain work (report, section 0) | TL |
| D-40 | 2026-12-03 | Le-Koro is a plaza and five lesser decks at one height, 24 m over the marsh, among twelve trees of 56 to 70 m; huts both stand on the decks and hang under them. The way up is a ramp winding round the great tree: an invention of this project, built so that a fighter can walk up, and named as such wherever it is described. Decks have a thickness one walks under; what stands on a deck is solid from its own foot | The texts give platforms, beehive huts that dangle, and a lift "carved out of large pods and attached to long vines" whose look is unknown; the screen shows huts that seem to stand. A village nobody can reach is not a place in a game: the ramp is the smallest honest answer until the lift exists (it also needs a deck that moves) | TL |
| D-41 | 2026-12-03 | Kini-Nui is built as the thumbnail shows it: a flat-topped platform with sloping sides, a wide front stair, four cleft pillars leaning outward beyond its corners, the front pair taller. Its floor swells half a metre toward its middle. It stands on the north bank of its stream and looks south across it; a plain masonry bridge crosses the stream on its line. The Suva-Kaita, the Amaja-Nui, the giant head and Mangaia are not built | A picture of the platform is in hand and the text's "broad, flattened dome" is shown nowhere; half a metre of crown over 28 m contradicts neither (5.7's brief). From the south the temple has Mount Ihu behind it, as both pictures have it ("mountains behind, grass in front"; "snow slopes to the north"): first laid out on the south bank looking north, it had only sky behind it. The texts give the bridge ("A bridge joins the upper and lower areas") and no body crosses the stream's cut without one; nothing shows it, so it is plain. Owner to confirm platform or dome (9.4 no. 8) | TL |
| D-42 | 2026-12-04 | Onu-Koro is a true cavern under the terrain, walked into without a portal: a doorway in the headwall at the west end of Tiro Canyon, a level tunnel with one turn, the cavern, and the Great Mine beyond it. A cave is a set of floors under the ground: the rock is wherever the floor is not; deep inside nothing of the surface is drawn; the rock is lit by nothing but its lamps. The village is dense (69 dwellings) and lit by lightstones on posts, in doorways and in stalactites. The mine follows its thumbnail (ring terraces, a platform at the middle); its gantry, winches, carts, ladders and racks are ours. The other mouths and the long tunnels are not dug: two barricades stand for them | The sources give the cavern, its columns, huts, lightstones, stream and paths, a single lift down a shaft, and a tunnel mouth where "the sands give way to the rocks" on the Po-Wahi side; the canyon's floor lies at the height a level tunnel needs. No source gives a plan, a size or any equipment. The owner asked on 2026-12-04 for the mine, mining gear and a settlement that reads as lived in | TL |
| D-43 | 2026-12-04 | Lightvine grows in Onu-Wahi's tunnels and by the cavern's stream: clumps of blue glowing tubular stems with serrated leaves and small flowers, sparingly (24 clumps) | One wiki puts it "on the ground of the tunnels of Onu-Wahi"; another puts it in a later place (8.9). The owner asked for it on 2026-12-04, "where appropriate": the tunnels are what the source names; the stream is ours | Owner |
