# FLOOR2 - CC0 ground materials and ground-cover asset survey for Le-Wahi

Sourced 2026-12-17 for the Godot mobile tropical-rainforest floor (biome Le-Wahi, Daintree/Borneo style). Materials are CC0 only, from Poly Haven and ambientCG. Nothing was bought; Sketchfab was not used.

- Maps are 1k (1024 x 1024) JPG: albedo, GL-convention normal (`nor_gl` / `NormalGL`), roughness.
- Judged by viewing the 1k albedo of 37 candidates (14 Poly Haven, 23 ambientCG) on contact sheets; the 8 below were kept, the other 29 were deleted again (see "Evaluated and rejected").
- Raw files live under `tools/reborn/assets_src/floor2/<asset_id>/` (git-ignored). ambientCG zips are kept next to their unpacked maps in `<asset_id>/extracted/` (only Color, NormalGL, Roughness unpacked, with python3 -I zipfile; nothing run from inside).
- Re-download and verify: `python3 tools/reborn/assets/fetch_floor2.py` (pins every sha256 below).
- Albedo means below are measured sRGB averages of the 1k diffuse (a measurement, not a colour decision).

## Ranked recommendation: use these 4

| rank | asset | floor role | why |
|---|---|---|---|
| 1 | `Ground023` (ambientCG) | dark decomposing leaf litter - the dominant floor layer | darkest believable broadleaf litter found; no pine needles or autumn orange |
| 2 | `mud_forest` (Poly Haven) | wet dark soil / mud - base and path/clearing layer | darkest humus soil, wet roughness, tiny sprouts |
| 3 | `Moss001` (ambientCG) | moss-covered ground - patches around trunks, logs, seeps | only true deep-green moss mat |
| 4 | `Gravel042` (ambientCG) | riverbank mixed sand-soil-gravel | grey sand + pebbles + soil patches + leaf bits in one tile |

Then, if budget allows a 5th and 6th layer: `roots` (exposed dirt with roots, brighter than the dark layers) and `mossy_rock` (optional rock skin). Exposed roots as geometry are better served by the root models already in the project (`root_cluster_01`, `single_root`) laid over `mud_forest`/`Ground023`, which is why the dirt-with-roots role is not in the top 4. Alternates on disk: `brown_mud_03`, `Ground024`.

Honest limit: every CC0 forest-floor photoscan in both libraries was shot in temperate woodland. None is truly tropical. The picks are the darkest, least autumnal, least pine-needle options; a tropical read will need grading and detail overlay, which is the art-director's call.

## Role coverage

| role | asset | state |
|---|---|---|
| (1) dark decomposing leaf litter | Ground023 | covered |
| (2) wet dark soil / mud | mud_forest (alt brown_mud_03) | covered |
| (3) moss-covered ground | Moss001 (alt Ground024) | covered |
| (4) exposed dirt with roots | roots + existing root models | covered, brighter than the dark layers |
| (5) riverbank sand-soil-gravel | Gravel042 | covered |
| (6) mossy rock | mossy_rock | covered (optional) |

## Downloaded materials (one table per asset)

### Ground023

| field | value |
|---|---|
| id | `Ground023` |
| source | ambientCG |
| page URL | https://ambientcg.com/a/Ground023 |
| licence | CC0. "All assets are released under the Creative Commons CC0 license, making them free to use without attribution - even in commercial circumstances." (ambientCG asset page FAQ, https://ambientcg.com/a/Ground023) |
| author | ambientCG (the API fields queried and the page text parsed do not name an individual creator) |
| resolution | 1024 x 1024 (1K-JPG); covers about 0.00 x 0.00 m (Height field photogrammetry) |
| mean albedo (sRGB) | #675a4b |
| floor role | 1 Dark decomposing leaf litter / forest floor |
| verdict | CHOSEN (rank 1). Dark brown humus with small fragmented brown leaves and fine twigs; no pine needles, no bright autumn orange; near-uniform scale so it tiles without a visible leaf size jump. Leaf hue is slightly oak-like: needs a darker, greener grade (art-director) to read tropical. |
| zip | `Ground023/Ground023_1K-JPG.zip` - 10511615 B - sha256 `ba1b8ccaf4558b6f72e3e6af98189f33a35e9757e721ef20eaec1297f306ddc2` - URL https://ambientcg.com/get?file=Ground023_1K-JPG.zip (302 to acg-download.struffelproductions.com) |
| unpacked | `Ground023/extracted/Ground023_1K-JPG_Color.jpg` - 1820307 B - sha256 `458156780810eefc52a945b55f11d02571042fcd077134b59bb330335f68571a` |
| unpacked | `Ground023/extracted/Ground023_1K-JPG_NormalGL.jpg` - 2521545 B - sha256 `7dcdf120d837ccbd48de1a46619fa2b21d2988adf48ce9712a0028448719dc1c` |
| unpacked | `Ground023/extracted/Ground023_1K-JPG_Roughness.jpg` - 746375 B - sha256 `639ab71c514098ba7cb1ebd017f1c7a20b7fd0e38a7ac2c5ff55e7bf2ae2f3d7` |

### mud_forest

| field | value |
|---|---|
| id | `mud_forest` |
| source | Poly Haven |
| page URL | https://polyhaven.com/a/mud_forest |
| licence | CC0 (Poly Haven site-wide licence). Not quoted from a Poly Haven page: the approved hosts (api.polyhaven.com, dl.polyhaven.org) carry no per-asset licence field, and polyhaven.com is not an approved host so I did not fetch it. The CC0 status rests on the task brief and Poly Haven public policy; confirm once against https://polyhaven.com/license. |
| author | eye-candy.xyz (All) |
| resolution | 1024 x 1024 (1k JPG); source scan max 8192 px; covers about 2.35 x 2.35 m |
| mean albedo (sRGB) | #352413 |
| floor role | 2 Wet dark soil / mud |
| verdict | CHOSEN (rank 2). Darkest, most humus-rich soil of everything viewed; tiny green sprouts and brown leaf flecks give life. Best base layer under litter and moss. Roughness map has a wet sheen. |
| file | `mud_forest/mud_forest_diff_1k.jpg` - 952076 B - sha256 `6b874ef298dd06671624032311e0dd1456251a92e396883852bf5ec75cd099eb` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mud_forest/mud_forest_diff_1k.jpg (md5 matches API: True) |
| file | `mud_forest/mud_forest_nor_gl_1k.jpg` - 1480930 B - sha256 `7ccce706a05d804ecf961c4c6be2ab5f496e717e05b13bd87fa086c9e082c3cf` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mud_forest/mud_forest_nor_gl_1k.jpg (md5 matches API: True) |
| file | `mud_forest/mud_forest_rough_1k.jpg` - 251645 B - sha256 `311356ce27ac527a429184145a5939c015b6f1671886e6f6370591cb03331861` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mud_forest/mud_forest_rough_1k.jpg (md5 matches API: True) |

### Moss001

| field | value |
|---|---|
| id | `Moss001` |
| source | ambientCG |
| page URL | https://ambientcg.com/a/Moss001 |
| licence | CC0. "All assets are released under the Creative Commons CC0 license, making them free to use without attribution - even in commercial circumstances." (ambientCG asset page FAQ, https://ambientcg.com/a/Moss001) |
| author | ambientCG (the API fields queried and the page text parsed do not name an individual creator) |
| resolution | 1024 x 1024 (1K-JPG); covers about 0.45 x 0.45 m (Height field photogrammetry) |
| mean albedo (sRGB) | #83825e |
| floor role | 3 Moss-covered ground |
| verdict | CHOSEN (rank 3). Dense deep-green moss mat with small twigs and leaf bits; the only true moss ground material in either library that is not lime-bright. Temperate species, but forest-floor-appropriate once graded. |
| zip | `Moss001/Moss001_1K-JPG.zip` - 11020175 B - sha256 `9caff8a76c050c551fa45bfba6794fbb9e9182194cc4440a8258badda750ce40` - URL https://ambientcg.com/get?file=Moss001_1K-JPG.zip (302 to acg-download.struffelproductions.com) |
| unpacked | `Moss001/extracted/Moss001_1K-JPG_Color.jpg` - 1982728 B - sha256 `cbea8a60833b60f8bdc3073e48ba9d3963efe35dc5cca9c4d47a5a6874c6f898` |
| unpacked | `Moss001/extracted/Moss001_1K-JPG_NormalGL.jpg` - 2575139 B - sha256 `007cc53876eeca3a522d84e99a9495584fc15ce7e21f8b0e24dd266f2f7e591a` |
| unpacked | `Moss001/extracted/Moss001_1K-JPG_Roughness.jpg` - 796292 B - sha256 `87b6db5661b864bd47578171c171dbe0cbfbfb62a144302f50d432a45dc23e77` |

### Gravel042

| field | value |
|---|---|
| id | `Gravel042` |
| source | ambientCG |
| page URL | https://ambientcg.com/a/Gravel042 |
| licence | CC0. "All assets are released under the Creative Commons CC0 license, making them free to use without attribution - even in commercial circumstances." (ambientCG asset page FAQ, https://ambientcg.com/a/Gravel042) |
| author | ambientCG (the API fields queried and the page text parsed do not name an individual creator) |
| resolution | 1024 x 1024 (1K-JPG); covers about 0.00 x 0.00 m (Height field photogrammetry) |
| mean albedo (sRGB) | #857d65 |
| floor role | 5 Riverbank mixed sand-soil-gravel |
| verdict | CHOSEN (rank 4). Grey sand and small pebbles with brown soil patches and leaf bits scattered through; reads as a shore/bank transition. Runner-ups viewed: river_small_rocks (darker, bigger pebbles), Gravel039 (beige sand with sticks). |
| zip | `Gravel042/Gravel042_1K-JPG.zip` - 10093776 B - sha256 `a3ba0c5c7ddf7b06a45ce0736cd413546920f282a7b6a300d271c2a8d651b6a6` - URL https://ambientcg.com/get?file=Gravel042_1K-JPG.zip (302 to acg-download.struffelproductions.com) |
| unpacked | `Gravel042/extracted/Gravel042_1K-JPG_Color.jpg` - 1856057 B - sha256 `2530ede77c6a893499ac68fe832094da4afbeb26a5ad99f1bd5484f2c40db8ef` |
| unpacked | `Gravel042/extracted/Gravel042_1K-JPG_NormalGL.jpg` - 2101513 B - sha256 `2e55eba4eb81349b49b80672f68c845badea076298405489f9b3fdb41c934b77` |
| unpacked | `Gravel042/extracted/Gravel042_1K-JPG_Roughness.jpg` - 749875 B - sha256 `bce78468219f5896d538276097d8d6aed927dd78a842776078bdcebea7f1177e` |

### roots

| field | value |
|---|---|
| id | `roots` |
| source | Poly Haven |
| page URL | https://polyhaven.com/a/roots |
| licence | CC0 (Poly Haven site-wide licence). Not quoted from a Poly Haven page: the approved hosts (api.polyhaven.com, dl.polyhaven.org) carry no per-asset licence field, and polyhaven.com is not an approved host so I did not fetch it. The CC0 status rests on the task brief and Poly Haven public policy; confirm once against https://polyhaven.com/license. |
| author | Dario Barresi (Processing), Dimitrios Savva (Photography) |
| resolution | 1024 x 1024 (1k JPG); source scan max 8192 px; covers about 1.67 x 1.67 m |
| mean albedo (sRGB) | #735f44 |
| floor role | 4 Exposed dirt with roots |
| verdict | CHOSEN as 5th (rank 5). Compacted tan-orange clay with fine dark root traces. Its albedo is a mid tan-brown (mean #735f44, about twice as bright as mud_forest at #352413), so it will likely need darkening in grading (art-director call); the big roots themselves should come from the root models the project already uses (root_cluster_01, single_root). |
| file | `roots/roots_diff_1k.jpg` - 958071 B - sha256 `0093e1ffafc90d1013cf3f28b40e295171e9d7e0e00da59ba3d9e94fb7569e58` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/roots/roots_diff_1k.jpg (md5 matches API: True) |
| file | `roots/roots_nor_gl_1k.jpg` - 1353394 B - sha256 `8dcbb042fb451d6fbabb6ceb1773ddd93cde1623a3dd890829a12ec18385e74d` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/roots/roots_nor_gl_1k.jpg (md5 matches API: True) |
| file | `roots/roots_rough_1k.jpg` - 333449 B - sha256 `6c7da3213fa656819bd1fcfbc8799bd22b8f96e0c119d4c2a1da442e73e7c3bc` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/roots/roots_rough_1k.jpg (md5 matches API: True) |

### mossy_rock

| field | value |
|---|---|
| id | `mossy_rock` |
| source | Poly Haven |
| page URL | https://polyhaven.com/a/mossy_rock |
| licence | CC0 (Poly Haven site-wide licence). Not quoted from a Poly Haven page: the approved hosts (api.polyhaven.com, dl.polyhaven.org) carry no per-asset licence field, and polyhaven.com is not an approved host so I did not fetch it. The CC0 status rests on the task brief and Poly Haven public policy; confirm once against https://polyhaven.com/license. |
| author | Rob Tuytel (All) |
| resolution | 1024 x 1024 (1k JPG); source scan max 8192 px; covers about 3.00 x 3.00 m |
| mean albedo (sRGB) | #6c6b57 |
| floor role | 6 Mossy rock (optional) |
| verdict | CHOSEN as 6th (rank 6, optional). Grey granite with yellow-green lichen/moss crust and a crack. Lichen hue is yellower than rainforest moss; project already has rock_moss_set_01/02 models, so this is only a tiling rock/boulder skin. |
| file | `mossy_rock/mossy_rock_diff_1k.jpg` - 1124438 B - sha256 `4dbf37f1b0465c9c8914213163923be159716f5b97fb6946437b6c5e143ef540` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_rock/mossy_rock_diff_1k.jpg (md5 matches API: True) |
| file | `mossy_rock/mossy_rock_nor_gl_1k.jpg` - 995727 B - sha256 `232cdd6a9fdfd01bb8bb1f8f604c53dbca79fa0d3d7995edf85c9945757aa8df` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_rock/mossy_rock_nor_gl_1k.jpg (md5 matches API: True) |
| file | `mossy_rock/mossy_rock_rough_1k.jpg` - 780918 B - sha256 `0a18bdeb08444b730170b0477f13940ce6cd4d82d06137df661f96d1e2a6a66e` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/mossy_rock/mossy_rock_rough_1k.jpg (md5 matches API: True) |

### brown_mud_03

| field | value |
|---|---|
| id | `brown_mud_03` |
| source | Poly Haven |
| page URL | https://polyhaven.com/a/brown_mud_03 |
| licence | CC0 (Poly Haven site-wide licence). Not quoted from a Poly Haven page: the approved hosts (api.polyhaven.com, dl.polyhaven.org) carry no per-asset licence field, and polyhaven.com is not an approved host so I did not fetch it. The CC0 status rests on the task brief and Poly Haven public policy; confirm once against https://polyhaven.com/license. |
| author | Rob Tuytel (All) |
| resolution | 1024 x 1024 (1k JPG); source scan max 8192 px; covers about 1.30 x 1.30 m |
| mean albedo (sRGB) | #53493b |
| floor role | 2 Wet dark soil / mud (alternate) |
| verdict | ALTERNATE (downloaded, not in top 4). Grey-brown wet mud with footprint hollows and glossy relief; use if a more obviously churned mud is wanted at the water margin. Greyer and lighter than mud_forest. |
| file | `brown_mud_03/brown_mud_03_diff_1k.jpg` - 526262 B - sha256 `6da4fbd6fc5d21044dcbdbd96e098fb464ed544b42c982e72ce8ccd1d53686c5` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_mud_03/brown_mud_03_diff_1k.jpg (md5 matches API: True) |
| file | `brown_mud_03/brown_mud_03_nor_gl_1k.jpg` - 1229474 B - sha256 `b53758dbc93f1ab3ad2884ca07a217dd90450e6a70d055f34573573668812a2a` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_mud_03/brown_mud_03_nor_gl_1k.jpg (md5 matches API: True) |
| file | `brown_mud_03/brown_mud_03_rough_1k.jpg` - 287221 B - sha256 `e1eff4cb387ab1211b473df6c1e3e280e4d18defdcc8b68ca0791bcd9f3c22da` - URL https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_mud_03/brown_mud_03_rough_1k.jpg (md5 matches API: True) |

### Ground024

| field | value |
|---|---|
| id | `Ground024` |
| source | ambientCG |
| page URL | https://ambientcg.com/a/Ground024 |
| licence | CC0. "All assets are released under the Creative Commons CC0 license, making them free to use without attribution - even in commercial circumstances." (ambientCG asset page FAQ, https://ambientcg.com/a/Ground024) |
| author | ambientCG (the API fields queried and the page text parsed do not name an individual creator) |
| resolution | 1024 x 1024 (1K-JPG); covers about 0.00 x 0.00 m (Height field photogrammetry) |
| mean albedo (sRGB) | #6d685c |
| floor role | 3 Moss-covered ground (alternate) |
| verdict | ALTERNATE (downloaded, not in top 4). Dark damp mud with scattered moss patches and twigs (about 15 percent moss cover). Better colour fit than Moss001 for a mostly-bare dark floor, but not a moss ground. |
| zip | `Ground024/Ground024_1K-JPG.zip` - 10350165 B - sha256 `3ba55fb6fd9628bf215307c482fb53799435d135e5e08bda28bfa25291e97ca0` - URL https://ambientcg.com/get?file=Ground024_1K-JPG.zip (302 to acg-download.struffelproductions.com) |
| unpacked | `Ground024/extracted/Ground024_1K-JPG_Color.jpg` - 1659933 B - sha256 `e1814ec5ed772066736baf0a475af8bbffc8771cfabef399f0c80eb51ae519f9` |
| unpacked | `Ground024/extracted/Ground024_1K-JPG_NormalGL.jpg` - 2632942 B - sha256 `a9fef33810ec7d7336886998f6818e1b7c1a4a065d0e09ce3f5af2386392067c` |
| unpacked | `Ground024/extracted/Ground024_1K-JPG_Roughness.jpg` - 663250 B - sha256 `bc6341a03d90a2e9707446871082482168f271fab92a38c18f193dc9921f8b72` |

## Evaluated and rejected textures (viewed, then deleted from floor2)

| id | source | what it looks like | verdict |
|---|---|---|---|
| `Ground037` | ambientCG | bright yellow-green lawn-like moss/grass | reject: lime, reads as meadow |
| `Ground012` | ambientCG | pale grey bare mud | reject: no litter, too light |
| `Ground015` | ambientCG | dark grey-brown dirt with dry twigs/needles | runner-up for litter; needle-like temperate feel |
| `Ground018` | ambientCG | cold grey ground with tiny leaves | reject: grey cast |
| `Ground051` | ambientCG | brown flat mud with pebbles | reject: mud_forest richer |
| `Ground066` | ambientCG | warm orange-brown fine litter/soil | runner-up for dirt; warm |
| `Ground076` | ambientCG | orange-brown ground with pine needles and grass | reject: pine/autumn look |
| `Ground084` | ambientCG | ochre-yellow dirt with debris | reject: too yellow |
| `Ground106` | ambientCG | brown dirt with dark patches and small leaves | runner-up for exposed dirt |
| `Ground100` | ambientCG | rippled beige riverbed sand | runner-up for waterline sand |
| `Ground083` | ambientCG | yellow-olive wet sand/mud | reject: off colour |
| `Gravel029` | ambientCG | dark pebbles with white specks | reject: reads as speckled gravel, no soil |
| `Gravel039` | ambientCG | beige sand with sticks | runner-up for riverbank |
| `Ground068` | ambientCG | red-brown laterite-like soil with moss patches | runner-up; saturated, patchy; worth a look for red tropical soil |
| `Rock064` | ambientCG | mossy cobble wall | reject: man-made coursed stone |
| `Rock063` | ambientCG | mossy layered cliff with grass | reject: temperate cliff, not a ground skin |
| `Ground094C` | ambientCG | rippled dune-stripe sand | reject: desert/tidal ripples |
| `Ground050` | ambientCG | pale sand with puddles | reject: pale |
| `Moss002` | ambientCG | flat saturated green | reject: cartoon-flat, no detail |
| `brown_mud_leaves_01` | Poly Haven | bright green clover patches on red-brown dirt | reject: grassy temperate |
| `brown_mud_02` | Poly Haven | dark flat mud | reject: duplicate of brown_mud_03 with less relief |
| `brown_mud_rocks_01` | Poly Haven | dark gravelly soil with moss flecks | runner-up for riverbank |
| `dirt_floor` | Poly Haven | pale tan flat dirt | reject: pale, featureless |
| `forest_ground_04` | Poly Haven | grey-brown stony soil | runner-up for soil |
| `forest_ground_05` | Poly Haven | dark chocolate compact soil, very uniform | runner-up for dark soil; too featureless |
| `forrest_ground_01` | Poly Haven | green grass with twigs | reject: grass |
| `rock_pitted_mossy` | Poly Haven | orange-pink cracked rock, no visible moss | reject: name misleading |
| `river_small_rocks` | Poly Haven | dark grey-brown pebbly soil | runner-up for riverbank |
| `gravelly_sand` | Poly Haven | orange-brown fine sand | reject: arid |

## 3D models (CC0) - what exists and what is new

Triangle and vertex counts are read from the 1k glTF JSON (accessor counts) at the URL in the file API; no model was downloaded to disk. Poly Haven glTF bundles are 1k textures plus mesh; "MB" is the whole 1k bundle. Previews could not be viewed (the thumbnail host is outside the approved list), so shape and look verdicts come from the API description and tags only and are marked "unviewed". Licence for all Poly Haven rows: see the Poly Haven licence note above (CC0, unconfirmed on-page). Poly Haven model URL pattern: `https://polyhaven.com/a/<id>`; files via `https://api.polyhaven.com/files/<id>`.

Already used by the project (not new): fern_02, grass_medium_01, grass_medium_02, anthurium_botany_01, calathea_orbifolia_01, pachira_aquatica_01, shrub_03, root_cluster_01, single_root, tree_stump_01, dead_tree_trunk, rock_moss_set_01, rock_moss_set_02, boulder_01, island_tree_02.

| id | author | tris | verts | 1k bundle | role | verdict (unviewed) |
|---|---|---|---|---|---|---|
| [`moss_01`](https://polyhaven.com/a/moss_01) | Rob Tuytel | 204 | 204 | 0.9 MB | moss tuft | USABLE: tiny (204 tris) moss clump; scatter on logs, rocks, root bases. Cheapest useful new item. |
| [`weed_plant_02`](https://polyhaven.com/a/weed_plant_02) | Rob Tuytel, Rico Cilliers | 11,116 | 7,956 | 2.0 MB | broadleaf ground plant / seedling | USABLE after decimation: glossy green leaves with reddish stems; 11k tris is too high for instanced mobile scatter, target under 1.5k. |
| [`shrub_02`](https://polyhaven.com/a/shrub_02) | Rico Cilliers | 27,254 | 18,599 | 2.0 MB | understorey sapling | USABLE after decimation: lanceolate leaves, tagged forest sapling; 27k tris. |
| [`shrub_04`](https://polyhaven.com/a/shrub_04) | Rico Cilliers | 27,327 | 18,285 | 1.9 MB | understorey shrub / leafy branches | USABLE after decimation: glossy green leaves on four branches; 27k tris. |
| [`nettle_plant`](https://polyhaven.com/a/nettle_plant) | Rob Tuytel, Rico Cilliers | 31,304 | 24,023 | 2.5 MB | ground plant | MARGINAL: serrated temperate nettle; 31k tris. |
| [`shrub_01`](https://polyhaven.com/a/shrub_01) | Rico Cilliers | 156,012 | 105,235 | 6.9 MB | shrub | NO: 156k tris, heart-shaped leaves with white flowers (temperate). |
| [`tree_stump_02`](https://polyhaven.com/a/tree_stump_02) | Rob Tuytel | 62,345 | 33,119 | 4.5 MB | mossy stump | USABLE after decimation: decayed mossy stump with exposed roots and litter; 62k tris, target under 6k. |
| [`dead_tree_trunk_02`](https://polyhaven.com/a/dead_tree_trunk_02) | Jenelle van Heerden, Rico Cilliers | 83,128 | 46,112 | 4.9 MB | fallen log | USABLE after decimation: decayed dry log with lichen; 83k tris; described as dry, may need a wetter grade. |
| [`root_cluster_02`](https://polyhaven.com/a/root_cluster_02) | Jenelle van Heerden | 339,641 | 176,438 | 14.0 MB | root cluster | NO for mobile as-is: 340k tris; project already has root_cluster_01. |
| [`stone_01`](https://polyhaven.com/a/stone_01) | Dario Barresi, Rico Cilliers | 53,520 | 27,888 | 3.7 MB | rock | MARGINAL: reddish quartz stone with dirt streaks; 54k tris. |
| [`sand_rocks_small_01`](https://polyhaven.com/a/sand_rocks_small_01) | Rob Tuytel, Rico Cilliers | 739,469 | 386,857 | 23.8 MB | riverbank patch | NO: 739k tris; only as a bake source. |
| [`tree_small_02`](https://polyhaven.com/a/tree_small_02) | Rico Cilliers | 2,062,487 | 1,777,278 | 101.0 MB | tree | NO: 2.06M tris. |
| [`periwinkle_plant`](https://polyhaven.com/a/periwinkle_plant) | Amal Kumar | 34,350 | 31,801 | 2.9 MB | flower plant | NO: pink flowers, garden plant. |
| [`pine_roots`](https://polyhaven.com/a/pine_roots) | Rob Tuytel | 162,693 | 86,788 | 9.7 MB | roots | NO: pine roots and needles. |

Not found anywhere as CC0 on either site: fungi/mushroom models, tropical seedlings, fallen-leaf 3D scatter, palm fronds or lianas as meshes (Poly Haven name/tag/description search for mushroom, fung, toadstool, seedling, palm, liana, vine, bamboo returned none; ambientCG has 34 3D models, all food/stick/stump, and no fungi atlas).

## ambientCG atlases and models (CC0, viewed)

Licence for all rows: CC0 per the ambientCG FAQ quoted above (read on the asset pages of the downloaded materials; the same FAQ is site-wide). Atlases are texture-only alpha cards (Color + Opacity + Normal, 1K-JPG zips of 3 to 5 MB), so triangle count is the card geometry you build. Previewed in memory only; not saved to disk. URL pattern: `https://ambientcg.com/a/<id>`.

| id | kind | what it is | tris | verdict |
|---|---|---|---|---|
| `LeafSet022` | atlas | 6 glossy ovate broadleaf leaves, some with dead edges (about 25 cm) | cards | USABLE, best new item: broadleaf ground plant / seedling / fallen-leaf cards; reads closest to tropical broadleaf. |
| `Foliage005` | atlas | 3 wide olive blades (one dead) | cards | USABLE: sedge / aroid-blade cards for undergrowth. |
| `Foliage006` | atlas | narrow fresh green grass blades | cards | USABLE but project already has grass_medium_01/02. |
| `LeafSet029` | atlas | ivy-lobed leaves with yellowing ones | cards | MARGINAL: creeper cards; temperate ivy shape. |
| `LeafSet001` | atlas | dull green beech/hornbeam leaves | cards | reject: temperate, dull |
| `LeafSet024` | atlas | light green beech leaves | cards | reject: temperate |
| `LeafSet009` | atlas | round hazel-type leaves | cards | reject: temperate |
| `LeafSet010` | atlas | maple leaves | cards | reject: maple |
| `LeafSet025` | atlas | mallow/geranium leaves | cards | reject |
| `Foliage002 / 003 / 004` | atlas | meadow grass seed heads and thin stems | cards | reject: temperate meadow |
| `3DStick001` | model | single stick, OBJ/blend/usdc, LQ 1K-JPG zip 6.7 MB | 500 | USABLE: twig litter prop; cheap. |
| `3DTreeStump001` | model | tree stump, LQ 1K-JPG zip 7.4 MB | 4,999 | MARGINAL (unviewed): not known to be mossy/tropical; tree_stump_02 on Poly Haven is a closer match. |
| `3DMango001` | model | mango fruit, LQ 1K-JPG zip 3.7 MB | 998 | MARGINAL: fallen-fruit prop only; cultivated fruit, off-brief for Daintree floor. |

## Provenance and handling

- All downloads came through the pre-configured proxy from api.polyhaven.com, dl.polyhaven.org, ambientcg.com (zips redirect to acg-download.struffelproductions.com). TLS verification was never disabled.
- Poly Haven file integrity: every downloaded JPG matched the md5 published by the files API, and its sha256 is pinned above.
- ambientCG zips are untrusted: only read via `python3 -I` zipfile, three named members extracted by fixed basename into their own directory, nothing executed.
- ambientCG zip hashes are pinned too; if ambientCG re-packs a zip, `fetch_floor2.py` will report FAIL for the zip rather than silently accepting it.
