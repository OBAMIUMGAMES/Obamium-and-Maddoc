# Mata Nui semi-stylized overhaul — progress log

Plan: `MATA_NUI_REBUILD_PLAN.md`. Newest first.

## 2026-12-18 — STZ-1: style guide and MegaKit flora pipeline

**Done**
- The stylized look (PoC `6a7728a`, `style.js`) is applied on the 0.30.0 base and is the default (`variant: 3`). The
  pause menu's STYLE button cycles OFF / TERRAIN / +FLORA / +LIGHT for comparison.
- `tools/envassets/stylized_flora.py` builds the flora kit from the Quaternius Stylized Nature MegaKit (CC0). It keeps
  the game's kit contract (node names `name__lodN`, the `card` and `scanbark` materials), so no game code changed for
  the new trees.
  - 33 models: 29 from MegaKit, plus 2 procedural palms and 2 logs with MegaKit bark.
  - Conifer levels keep whole branch units, spread over height bands and directions. Broadleaf levels keep the outer
    clusters first. Rain-tree crowns start at 9 m or higher.
  - Fitted impostors: centred on each tree's true footprint and sized to its width per view. The far-level drift fell
    from 7.45 m (fir, 0.30.0) to about 1 m.
  - The painted bark atlas has 5 cells. Palms use the warm NormalTree bark, not the dark Pine bark, so their far
    picture is not darker than their own cards.
- The island was re-scattered with the new kit's crown colours. Leafless dead trees carry no crown colour. All climbs
  and vaults were re-surveyed: 56 climbs and 31 vaults pass for all three fighters.
- Tests: **1052 / 1052 pass**.
  - Test 940 now measures noon brightness on the painted albedo, not the tint.
  - Test 948 skips leafless trees, and its bar is 0.7 × the cards (painted bark is darker than scanned bark).
- Web build passes: `matanui-gpu.js` is 15.18 MB (17.00 MB before). Assets are 0.63 MB lighter than 0.30.0.
- Docs: `ART_DIRECTION.md`, `ASSET_REGISTRY.json`, `PERFORMANCE_BUDGET.md`, `BIOME_SPECIFICATIONS.md`,
  `WORLD_SCALE_AND_TRAVERSAL.md`, this log. The PoC's design doc and research notes were brought over from `6a7728a`.

**Fixed along the way**
- Stale part files from earlier builds were drawn into the impostors. The models stage now clears them first.
- `06_scatter` crashed on leafless trees (`crownRGB: null`). The report stage now omits the key.
- A git-ignored intermediate (`tools/matanui/out/terrain.npz`, from a later 0.32.x run) would have carried that branch's
  terrain into this one: 265 height samples, up to 1.0 m. The pipeline was re-run from `00_coast`. `height.bin`,
  `mat.bin`, `fluidh.bin` and `props.bin` are now byte-identical to 0.30.0. Only the canopy and crown-colour outputs
  differ (`island.json`, `regions.bin`, `cover.bin`, `surface.png`, `chart.webp`).

**Not done / next (STZ-2)**
- No in-game before/after captures of the new kit yet.
- Rocks are still the 0.30.0 scans.
- Ground cover is still the Poly Haven grass.
- No APK has been built from this branch yet. There is no device measurement, and no FPS claim is made.
