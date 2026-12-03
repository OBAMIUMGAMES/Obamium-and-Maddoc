# MATA NUI WORLD BIBLE

Persistent reference for the open-world mode of BIONICLE ITALIA: BRAWLERS: a scaled-down, seamless, explorable
recreation of the island of Mata Nui (story years 2001-2003, baseline 2001).

- Written 2026-12-02. Update it in place; record every change in section 10.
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

<!-- BASELINE-MARK -->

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

All of 3.2 to 3.6 is [DESIGN]: decisions of the technical lead, with measurements of the export.

- 1.6 m per unit of the 1000 px comparative map. World x is east, z is south, y is up. Map point (500, 500) is the
  world origin.
- As built, land spans x -640 to 660 (1300 m east-west) and z -1122 to 1206 (2328 m north-south). Land area is
  1.457 km2: a mainland of 1.426 km2 (1278 by 2148 m) and 27 islets. The layout's nominal figures are about 1301 m
  by 2330 m and about 1.46 km2.
- This is a gameplay scale, not canon. Against 489.09 by 243.86 km the reduction is about 1:210 in length and
  about 1:188 in width. Against the 48.9 by 24.4 km reading it is about 1:21 and 1:19.
- The owner's PDF proposed "an approximately 2 km bounding extent as a proposed gameplay scale, not a canonical
  measurement". The build is close to that.
- Proportion check: the built outline is 1.79 times longer than wide (1.68 for the mainland alone). The official
  figures give 357:178, that is 2.01, and research 01 measured about 1.9 on Faber's painting. The built island is
  about 11% short for its width. The cause is not established: the reconstructed ends (4.2) or the proportions of
  the later painting. Open question (9.4).

### 3.3 Why that size: the characters

| Character | Height | Body radius | Run speed |
|---|---|---|---|
| TOAKU | 3.6 m | 0.9 m | 6.2 m/s |
| SUPER TAHU | 3.0 m | 0.75 m | 7.4 m/s |
| DREADNOUGHT | 5.2 m | 1.35 m | 5.6 m/s |
| TONUA (Matoran-sized enemy) | 1.75 m | 0.45 m | 7.5 m/s |

- `tools/matanui/world.py` records the reason: the scale "comes from the playable characters, not from canon: with
  the fighters running 5.6-7.5 m/s it puts neighbouring villages 1-2 minutes apart and the whole island about 6
  minutes end to end".
- The characters are not reduced with the island. A 2.19 m Toa reduced 1:210 would stand about 1 cm tall; the
  fighters are 3.0 to 5.2 m. Landforms are miniatures beside them: Mount Ihu (315 m) is about 88 TOAKU heights,
  the Mangai's rim (about 230 m) about 64.
- TONUA at 1.75 m is 0.58 of SUPER TAHU's height. That sits inside the range of the two reported Matoran answers
  in 3.1 (0.33 to 0.63 of a Toa).

### 3.4 Travel times

Straight-line distance between site centres in `island.json`, and the time at TOAKU's 6.2 m/s. Real routes wind:
these are lower bounds.

| From / to | Ga-Koro | Po-Koro | Le-Koro | Ko-Koro | Onu-Koro | Kini-Nui |
|---|---|---|---|---|---|---|
| Ta-Koro | 467 m, 75 s | 950 m, 153 s | 770 m, 124 s | 922 m, 149 s | 936 m, 151 s | 662 m, 107 s |
| Ga-Koro | | 492 m, 79 s | 997 m, 161 s | 799 m, 129 s | 584 m, 94 s | 728 m, 117 s |
| Po-Koro | | | 1292 m, 208 s | 823 m, 133 s | 368 m, 59 s | 958 m, 154 s |
| Le-Koro | | | | 658 m, 106 s | 1040 m, 168 s | 345 m, 56 s |
| Ko-Koro | | | | | 476 m, 77 s | 359 m, 58 s |
| Onu-Koro | | | | | | 695 m, 112 s |

- For the other characters multiply the time by 1.11 (DREADNOUGHT, 5.6 m/s), 0.84 (SUPER TAHU, 7.4 m/s) or 0.83
  (TONUA, 7.5 m/s).
- The island end to end (2328 m) takes 375 s (6 min 15 s) at 6.2 m/s, 416 s at 5.6 m/s and 310 s at 7.5 m/s.
- Along the authored routes the two cases checked are about 20% longer than the straight line: Ta-Koro to Ga-Koro
  about 560 m (90 s), Po-Koro to the Onu-Koro site through Tiro Canyon about 440 m (71 s).
- Shortest pairs: Le-Koro to Kini-Nui (56 s), Ko-Koro to Kini-Nui (58 s), Po-Koro to Onu-Koro (59 s). Longest:
  Po-Koro to Le-Koro (3 min 28 s).

### 3.5 Structure clearances

- Structures are built at the characters' scale, not the island's. Wherever a fighter must pass, a walkway or
  gate is at least 4 m clear in width and 6 m clear in height. The largest fighter is 2.7 m across and 5.2 m tall.
- No interiors are required. Huts are exterior shells.
- Working sizes used by the modelling briefs of section 5, proposed here and open to review:
  - a Matoran-scale door, dressing only, is about 1.2 m by 2.2 m for a 1.75 m figure;
  - a hut is 5 to 7 m across and 4 to 5 m high, so that it reads as the home of a TONUA-sized figure and a fighter
    stands taller than its doorway;
  - a place where a fight is expected keeps at least 25 m of unobstructed floor. Confirm against the sizes of the
    existing arenas before fixing it.

### 3.6 What the scale does to canon proportions

- Relief is exaggerated on purpose. The highest sample (322 m) is about 14% of the built length. On Faber's side
  profile the volcano is about 12% of the drawn length (inference of research 01). The built relief has the
  proportions of that drawn profile, not of a real island of 489 km.
- No stated size survives the reduction. A 305 m Lava Falls would be as tall as the built Mount Ihu; reduced 1:210
  it would be 1.5 m. Every height and width in section 5 is a gameplay figure.
- Positions quoted as fractions of the island's width carry over. Kilometre figures do not.

## 4. Island geography as implemented

### 4.1 Frames, grid and files

- Map units (u east, v south) are pixels of the comparative map at 1000 px width. The local crop is that map's
  centre at half resolution: crop pixel (px, py) is map (2 px, 2 py). The canvas runs from v -260 to v 1260 to
  hold the reconstructed north and south.
- World metres: x = (u - 500) * 1.6, z = (v - 500) * 1.6, y up, sea level y = 0.
- Grid: 833 by 1281 height samples 2 m apart (x -832 to 832, z -1280 to 1280), in 128 m chunks (13 by 20). Heights
  are stored in 0.01 m steps from -40 m.
- Pipeline in `tools/matanui/`: `00_coast.py` (coast mask), `01_terrain.py` (heights, water, lava, pads, routes),
  `02_surface.py` (16 ground materials, tint, baked sun shadow), `03_export.py` (`island.json`, `height.bin`,
  `mat.bin`, `fluid.bin`, `fluidh.bin`, `regions.bin`, `surface.png`). `layout.py` holds every authored position.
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
| Kini-Nui's stream | A stream on the valley floor that becomes a waterfall near the temple [DIGEST bs01:Kini-Nui] | 6 m wide from 47 m, west along the foot of the snow massif to an inlet on the west coast, on the line of a river painted on the map [SEEN comparative-topographic-map-crop]. That the painted river is Kini-Nui's stream is [DESIGN]. No waterfall is authored |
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
| ihu_pass | The North March: the saddle between Mount Ihu and the Mangai, to the head of the Hura-Mafa | 387 m, 62 s | The North March separates the two mountains [DIGEST bs01:Ko-Wahi]. The Ta-Koro Guard outpost there "could only be reached by cable car" [DIGEST bs01:North_March] | A walkable pass goes against "only by cable car": [DESIGN] |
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
- Names with nothing else found: Three Brothers Bridge, the Wastes, Lava Lagoon, Temple of Courage, Temple of
  Purity, Temple of Faith, Temple of Peace, Temple of Prosperity, Old Fusa Path, Kraata Cave.

### 4.10 Problems seen in the last export

Measured on the export of 2026-12-02; all [DESIGN]. Listed so they are not mistaken for intent.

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
| The beach | "At Ta-Wahi's edge was an unnamed beach with volcanic sand and steep black cliffs; carved into the cliff was a statue of a face representing Mata Nui (which concealed a portal into the Bohrok Nest)." [DIGEST bs01:Ta-Wahi]. "Ta-Wahi Beach" is not an official name [DIGEST bs01:Ta-Wahi_Beach]. In the game: "a large, opened Toa Canister", "large footprints in the sand leading away" toward "a field of volcanic rock", ending where "a fresh flow of lava meets the sea, steam blowing across the rocks"; "A bird circles an unusual rocky outcropping" [DIGEST bs01:MNOG-W/1] | Whether the carved face shows in the 2001 game: research 04 cites the walkthrough for "a large stone face carved into the side of the cliff", research 02 says it is not stated. Canister size and shape [UNKNOWN] |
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

- Village rock: radius 48 m, deck at y 11, 7 m above the lava. Wall ring near radius 44 m, about 8 m high, so it
  tops the tallest fighter. One gate on the north side facing the bridge, clear opening 5 m by 7 m (minimum 4 by
  6). Huts 5 to 7 m across set against the inner face of the wall; a free-standing domed hut as in the screen.
  A clear court of at least 25 m in the middle. Reserve a 6 m footprint at the centre for the Ta-Suva and a closed
  tunnel doorway in the wall.
- Bridge: from the rock's north-west edge to the rim, a span of about 48 m. Platforms at least 6 m wide. One
  continuous collision deck under the visible platforms; gaps are visual only. Raised state is the default.
- Shore fort: a small gatehouse at the bridge head on the rim with a winch room, exterior only.
- The routes pala_ta and le_east end in the lava ring. Either stop them at the shore or add crossings labelled as
  gameplay inventions (9.4).
- Mangai: crater radius 30 m with lava at about 189 m; rim near 230 m; radial gullies down the cone; no snow.
- Tren Krom Break: a 12 m lava channel in a rift with basalt banks; give every crossing a rock span at least 6 m
  wide.
- Charred Forest: move the anchor off the lava ring to the ground between the bridge head and the beach. Trunks
  8 to 15 m tall, 0.5 to 1 m thick, leaning; at least 5 m between trunks along the route.
- Beach: black sand, an opened canister as a prop (size unresolved), a cliff with a carved stair at least 4 m
  wide up to the telescope. Telescope base about 4 m wide and 3 m high, the arm reaching about 6 m. Amaja Circle
  beside it, about 6 m across.
- Ta-Kini: reserve a 20 m footprint at the anchor. Block out only; no final model until a reference is found.
- Lava Falls: a 2003 item. If kept, label it so; any fall height is ours.
- Cable car: reserve a lower station near the shore fort and an upper station at the North March.

**Open questions.**

1. Is the Lake of Fire an open lake near the coast (the map) or inside the volcano (8.2)? The build has it open,
   481 m from the Mangai.
2. How many crossings does Ta-Koro have?
3. Game masonry or film masonry?
4. What the Tren Krom Break is, and whether the lake drains to the sea (8.2).
5. Lava Falls on a 2001 baseline: keep, move or cut?
6. Where the Charred Forest lies and how large it is.
7. The carved face on the beach cliff: present in 2001 or only from 2002?
8. Ta-Kini's look and exact site.

<!-- APPEND-MARK -->
