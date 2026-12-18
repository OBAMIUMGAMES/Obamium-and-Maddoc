# Mata Nui — semi-stylized art direction

Status: **in force** for the overhaul on `overhaul/mata-nui-stylized` (base 0.30.0, commit `2541464`).
Task: STZ-1. Plan: `MATA_NUI_REBUILD_PLAN.md`. Assets: `ASSET_REGISTRY.json`. Look's code: `src/js/world/style.js`
(the proof of concept, `STYLIZED_POC.md`, promoted to the default: `CONFIG.matanui.style.variant = 3`).

## 1. The look in one paragraph

A painted island, not a photographed one. Shapes are readable at a glance from the third-person camera: chunky
silhouettes, broad clustered foliage masses, soft two-tone light and shade, saturated but not neon colour. Surfaces carry
hand-painted texture, not photographic grain. The world stays *semi*-stylized: proportions, scale and geology are
believable (the island is still 4.0 × 2.4 km, with the same coastline, heightfield and landmarks), and only the
rendering and the vegetation and rock shapes are stylized. The reference is the Quaternius Stylized Nature MegaKit
(the asset foundation), lit the way Genshin Impact lights its open world (soft wrap, warm sun, cool shade, no crushed
blacks).

## 2. Pillars

| # | Pillar | Means | Never |
|---|---|---|---|
| 1 | **Read the shape first** | Silhouettes built of a few big masses; leaf cards grouped into clumps, not scattered single leaves. | Noisy, high-frequency photogrammetry detail at mid range. |
| 2 | **One palette per Wahi** | Terrain, grass, crowns and rock caps take their hue from one graded palette per region (`uStyF.sync`). | A green tree on a ground of unrelated green. |
| 3 | **Soft light, kept colour** | Wrapped sun (0.35), a minimum sun on crowns (0.4), cool shade × warm sun, saturation kept after tone mapping (1.2). | Near-black canopies, black rock faces, grey filmic wash-out. |
| 4 | **Painted, not scanned** | Bark, leaves and rock are painted textures. Ground textures read blurred (two tones about their mean). | Mixing a 4K photo scan beside a painted asset. |
| 5 | **The same island** | Coastline, heights, landmark positions, village footprints, routes, climbs and vaults all stay. | Moving a landmark or reshaping terrain for looks. |

## 3. Palette per region (targets for the graded colours)

Values are the far crown colour from above (sRGB, from `tools/envassets/out-flora.json`) and the intended ground hue.
The style shader pulls the crowns 25 % toward the ground hue beneath them.

| Region | Ground | Vegetation | Rock | Light mood |
|---|---|---|---|---|
| Ta-Wahi | ash grey-brown, warm | sparse dark conifers, charred stands | basalt, near-black but lit (min 0.03 lum) | warm, hazed, orange rim from lava |
| Ga-Wahi | pale sand, aqua shallows | palms (green fronds, tan trunk), broadleaf shrubs | pale sandstone, coral | bright, high-key, blue sky bounce |
| Le-Wahi | deep moss green | tall rainforest (TallThick), ferns, plants | mossed, green-capped | green-filtered, dappled |
| Po-Wahi | ochre and red sandstone | dead trees (quiver), dry scrub | layered canyon strata | hot, dusty, low saturation |
| Ko-Wahi | snow, blue-white shade | snow-dusted pines | grey granite, ice | cold, blue shade, white sun |
| Onu-Wahi surface | dark earth, gravel | sparse, low | dark stone | dim, overcast |

## 4. Asset rules

1. **Foundation**: the Stylized Nature MegaKit (CC0). Every tree, bush, fern, plant and grass in the flora kit comes from it
   (`ASSET_REGISTRY.json`), except the two palms and two logs, which are built procedurally and painted with MegaKit bark.
2. **No raw source in the game.** The 718 MB source archive stays outside the repository (`tools/envassets/cache/`,
   git-ignored). Only processed runtime assets are committed: `flora.glb`, `foliage.webp`/`.json`, `barkdetail-*.jpg`,
   and the KTX2 GPU pack.
3. **Every asset has a licence record** in `ASSET_REGISTRY.json` before it is committed. CC-BY assets get their credit in
   the registry and in the game's credits.
4. **Rejected**: the CC-BY coconut palm (a 4096² baked atlas, 9.3 MB; out of budget and photographic in style).
5. **Geometry**: closed walls with thickness, no holes, and no global double-sided materials. Leaf cards are
   alpha-tested quads, one sided per card pair.

## 5. Vegetation shape rules (enforced in `stylized_flora.py`)

- **Levels**: lod0 (full) → lod1 (~40 %) → lod2 (~10 %) → lod3 (a fitted crossed-quad impostor). Triangle budgets are in
  `flora_kit.BUDGETS`: tree 4000/1500/400/6, giant 12000/4000/800/6, bush 500/200/50/6, plant/fern/grass 300/100/30/0.
- **Every level keeps the same silhouette.** Conifer levels keep whole branch units, picked round-robin over 7 height
  bands × 5 directions (no bare pole with floating fragments). Broadleaf levels keep the outer clusters first.
- **Drift**: no level's bounds may move more than about 1 m from lod0 for trees (1.5–2.2 m for giants). The impostors are
  centred on each tree's true footprint and sized to its true width per view.
- **No leaves at head height in the rainforest**: rain-tree crowns start ≥ 9 m up, so Toaku (3.6 m) and Dreadnought (5 m)
  walk under them.
- **Brightness floors** (props tests 940 and 948): a crown's noon brightness on its painted albedo is ≥ 0.015. A far
  impostor is ≥ 0.7 × the brightness of its own cards from the side, so it is never darkened twice.

## 6. Lighting and grade (shared uniforms, `CONFIG.matanui.style`)

| Uniform | Value | Effect |
|---|---|---|
| `paint.blur` / `spread` / `soft` / `keep` | 2 / 0.2 / 0.18 / 0.25 | Ground read blurred, two soft tones, a quarter of the texture's own detail kept. |
| `palette.saturation` / `push` | 1.2 / 1 | Saturation restored after the filmic curve. Dark tones pushed cool, light tones warm. |
| `flora.sync` / `gradient` / `cap` | 0.25 / 0.3 / 0.6 | Crowns take a quarter of the ground hue, a dark-to-light gradient upward, and ground-coloured rock caps. |
| `light.wrap` / `sunMin` / `canopyLift` | 0.35 / 0.4 / 0.25 | Wrapped sun, a minimum sun on leaves, canopy shade lifted. |

The night grade (`nightGrade.js`) applies on top, and the style grade is switched off with it (`style.showGrade(false)`
on dispose).
