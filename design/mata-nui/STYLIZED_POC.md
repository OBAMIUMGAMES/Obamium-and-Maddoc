# MATA NUI: semi-stylized open world, Phase 1 proof of concept (Le-Wahi)

Branch `threejs/stylized-poc`, based on `threejs/reborn` at 0.32.1 (`d31009a`).

- **Status:** proof of concept only. It stops here for the owner's approval before any other biome is converted.
- **Godot:** the Godot project and `godot/mata-nui-reborn` are untouched.
- **Baseline:** the historical baseline is 0.30.0. The current baseline is 0.32.1.

## 1. What was built

The look is a runtime switch, **STYLE**, with four levels. The button sits in the pause menu next to the mode
button. The choice is saved on the device, and `cfg.matanui.style.variant` sets the default. On this experimental branch the
default is level 3, so the test APK opens on the full look; setting it to 0 gives back the release look.

| Level | Name | What it adds |
|---|---|---|
| 0 | OFF | The 0.32.1 shaders, byte for byte. Proven pixel-identical; see section 5. |
| 1 | TERRAIN | **Approach 1: stylized terrain materials.** The ground's textures are read through a blur and laid down as a painter would. Each material keeps its own mean colour, shown in two soft tones that follow the texture's light and dark. Dark tones lean cool and light tones warm, and a little of the texture's own detail is kept. The palette's saturation is graded. Relief is softer. The three anti-tiling texture reads are replaced by one, because the blurred, two-tone read no longer shows tiling. The far macro colour gets the same palette. |
| 2 | +FLORA | **Approach 2: approach 1 plus restyled vegetation and rocks.** Crowns are graded dark and cool underneath, and light and warm on top. Their hue is drawn toward the painted colour of the ground they grow from; one palette for land and plants is the confirmed Genshin technique. Grass and ferns take the ground's colour, one colour per tuft. Rocks are shaded in the same two soft tones, and their sky-facing tops get a cap of ground colour. Bark, far rings and impostors get the same palette. |
| 3 | +LIGHT | **Approach 3: approach 2 plus stylized light and shading.** The sun wraps past the terminator, so there are no hard black sides. A leaf keeps a minimum of the sun inside its crown's shadow (Genshin's minimum on the trees' sun). The canopy's shade on the ground is softened toward dappled light. The sun is warm and the shade cool. A small colour grade after tone mapping keeps saturation and splits the tones. |

**What it is not.** There is no new geometry, no new textures and no new draw calls. The heightfield is untouched, as
are streaming, LODs, instancing, collision and adaptive quality. Every change is in the fragment and vertex shaders
of materials that already exist (`terrainMaterial.js`, `props.js`, `groundCover.js`), plus one grade term in
`nightGrade.js`.

**How it works.** A compile-time define `MN_STYLE` (0 to 3) is set on each material that takes part. Changing the
level recompiles those programs once, when the player presses the button. The tuning numbers are shared uniforms
read from `config.js` under `matanui.style`, so they are data-driven.

**Files.**

- New: `src/js/world/style.js` and `tests/unit/world/style.test.mjs`.
- Changed: `terrainMaterial.js`, `props.js`, `groundCover.js`, `nightGrade.js`, `matanui.js`, `config.js`, `main.js`,
  `index.html`.
- Tools: `tools/matanui/envshots.cjs` gained `--style` and `--styles`; `tools/matanui/styleab.cjs` is new (interleaved
  A/B timing).

## 2. Research: confirmed against assumed

Full write-ups are in `stylized-poc/research-genshin.md` and `stylized-poc/research-tools.md`.

The GDC Vault recording is members-only. The YouTube video sits behind a captcha. The Genshin findings therefore come
from four independent attendee press reports of the GDC 2021 talk, plus miHoYo's own Unite 2020 material and its
v4.4 press release. Nothing below is taken from the talk directly.

| Topic | Confirmed (reported by more than one source) | Assumed or not found |
|---|---|---|
| Terrain shading and blending | At most 8 terrain layers per piece. Colour variety comes from tuning, not extra layers. | How the layers are blended. |
| Terrain and vegetation colour sync | Grass follows the ground's colour by default, with one colour per grass model, stated as a mobile saving. This is the strongest point of the talk. | Whether trees are tied to the ground the same way. |
| Distance-dependent detail | Rocks use three textures by distance (near, mid, far). Substance's "Blur Slope" filter gives the painted look. Gradient Tint Rock (v4.4) tints by height, distance and shape, simplified on mobile. | Terrain texture LOD distances. |
| Vegetation and mobile | Trees have reduced leaf shadows and specular, a minimum on the sun's contribution, and softened edges where they stand in groups. | Draw-call, triangle and texture budgets: none published. |
| Lighting and atmosphere | Global Far Fog with height-dependent density. Standard ACES grading was set aside as not the team's style. No static lightmaps on the world. | Mobile shadow settings. |
| Water and clouds | Clouds are drawn as artist outlines, turned into gradient maps, animated by noise and lit by base and rim maps. | Water: miHoYo published nothing usable. |
| Asset workflow | Substance-based rock texturing. | Houdini or other procedural terrain tools: not confirmed anywhere. |

**What the PoC used, all from the confirmed column:**

- ground-coloured grass and crowns (level 2);
- blur-smeared, two-tone material reads, the "Blur Slope" idea done in the shader (level 1);
- softened tree lighting with a minimum on the sun (level 3);
- an own grade on top of ACES (level 3).

## 3. Tools and asset libraries

Nothing was bought, and no paid product was assumed.

| Item | Availability, licence and format | Verdict |
|---|---|---|
| **YASTG** (SchirmerLabs, Blender 4.5 Geometry Nodes, about $9.99) | The store page returned 403. No evidence was found that it imports a heightmap, and its comic look is EEVEE-only. It generates its own landforms. | **Not usable now.** Blender Python could drive a Geometry Nodes modifier. But without heightmap import it cannot reproduce Mata Nui's coast, mountains and biome borders, and it would replace the heightfield with a mesh, which the brief forbids. Re-evaluate only if its documentation confirms heightmap import plus texture and mask export. |
| **So Stylized Nature MEGA PACK** (Unity, $69, standard Unity EULA, per-seat Extension Asset) | URP Shader Graph materials, FBX assumed. Its rocks have no UVs. | **Usable only after purchase, and only inside the APK.** Its source files may not be committed to this public repository. Its look depends on URP Shader Graph and would have to be rebuilt in GLSL. |
| **Quaternius Stylized Nature MegaKit** | CC0. glTF, FBX and OBJ. The Standard tier is free (about 68 to 81 models); Pro costs $9.99. | **The best asset source.** It may be committed publicly and shipped. It has no stable direct download URL (itch.io signs its links), so the owner must download it once. |
| boona13/threejs-grass-water-shaders | MIT; plain three.js 0.170 | Most direct code fit for grass and water. It needs hardening for mobile: linear-filtered float textures, no frustum culling, an 80-iteration ripple loop. |
| cortiz2894/stylized-components | MIT; the author asks for credit | Reference code only (React Three Fiber). Its GLBs have no licence. |
| ZyFou/ProceduralTerrains | MIT; its Blender extension is GPL | Offline reference only. It would replace the terrain system, and its heightmaps appear to be 8-bit. |

## 4. Visual results

Evidence is in `production/qa/evidence/stylized-poc/`. Every picture was taken with `tools/matanui/envshots.cjs` at
the same stand, camera and hour (14:48). SwiftShader at 1170×540.

**Cameras.** Nine Le-Wahi cameras were captured, with each camera's frame the same in every build:

- the three regional ones: `le-ground`, `le-distant` and `le-dense`;
- the second dense camera, `le-dense-new`;
- the three flora cameras: `le-path`, `le-forest` and `le-see`;
- the two undergrowth and floor cameras: `g-le-undergrowth` and `g-le-floor`.

Each camera was taken on 0.30.0 (historical), on 0.32.1, and at each STYLE level of the PoC build.

**Files.**

- `sheets/<camera>.jpg`: one sheet per camera, in this order:
  1. 0.30.0;
  2. 0.32.1, which is STYLE 0;
  3. STYLE 1;
  4. STYLE 2;
  5. STYLE 3;
  6. the difference between STYLE 3 and STYLE 0, amplified four times.
- `full/`: STYLE 0 and STYLE 3 at full size.
- `data/`: the capture JSON for each build.

**Level 0 is the release look.** At all nine cameras, the mean pixel difference between STYLE 0 and the 0.32.1 build
is [0, 0, 0].

**Measured change.** Mean luminance is on a 0 to 255 scale. The mean change from STYLE 0 to STYLE 3 is the average
absolute difference per pixel.

| Camera | Luminance S0 | S1 | S2 | S3 | Mean change S0 to S3 |
|---|---|---|---|---|---|
| le-ground | 25.3 | 25.2 | 25.1 | 29.9 | 5.5 |
| le-distant | 42.0 | 41.6 | 41.9 | 45.1 | 5.0 |
| le-dense | 107.7 | 107.6 | 107.7 | 110.3 | 6.5 |
| le-dense-new | 23.5 | 23.3 | 23.2 | 27.0 | 4.8 |
| le-path | 33.1 | 32.9 | 32.8 | 37.5 | 6.4 |
| le-forest | 21.1 | 20.9 | 20.8 | 24.1 | 4.8 |
| le-see | 109.9 | 109.9 | 109.9 | 111.5 | 6.3 |
| g-le-undergrowth | 19.7 | 19.5 | 19.5 | 22.8 | 4.5 |
| g-le-floor | 25.1 | 24.9 | 24.8 | 27.9 | 5.6 |

**What each level looks like.**

- **STYLE 1 (terrain).** Close up, the ground's photographic grain gives way to soft, two-tone patches of each
  material's own colour. This is most visible on the paths at `le-path` and `le-ground`. Brightness is unchanged, by
  design. From a distance the effect is small: the far ground already used the macro colour.
- **STYLE 2 (vegetation and rocks).** Crowns gain a gradient, dark and cool underneath and light and warm on top, and
  lean toward the ground's colour. Rocks get ground-coloured caps. In Le-Wahi the shift is small, because the forest
  is already green over brown. It should show more where the ground and the plants disagree, such as ash under palms
  in Ta-Wahi or sand under flax in Ga-Wahi; this was not captured.
- **STYLE 3 (light).** The most visible level. Leaves in shade keep about 45% of the sun, so crowns read as lit
  masses instead of near-black. The canopy's shade on the floor lifts, and shaded faces lean cool. The amplified
  difference maps show the change spread over the ground, trunks and foliage. The character is unchanged.

**Verdict on the look.** STYLE 3, all three approaches together, is the best combination, and it is the default in
the test APK. Every step is cumulative and none made a picture worse.

The PoC moves Le-Wahi toward a painted, softer and brighter forest. It does **not** reach a convincing
semi-stylized look on its own. What still reads as realistic is the content, not the shading:

- scanned bark on the giant trunks;
- photographic leaf cards;
- the broad-leaf understorey, which stays dark (see section 7).

A shader can restyle how these are lit and coloured. It cannot change their shapes. That needs approach 2 as the
brief defines it, with professionally authored stylized vegetation and rocks. This PoC could not do that, because
no such asset is available to it without the owner's action (section 7).

## 5. Performance

All figures are from SwiftShader on a desktop CPU and are relative only. **No Android device was measured.**

| Camera | 0.30.0 tris / calls | 0.32.1 tris / calls | PoC STYLE 3 tris / calls | Texture memory (all builds) |
|---|---|---|---|---|
| le-ground | 904 K / 261 | 923 K / 261 | 923 K / 261 | 86.6 MB, 65 textures (0.30.0: 90 MB) |
| le-forest | 885 K / 258 | 903 K / 258 | 921 K / 262 | same |
| le-distant | 485 K / 224 | 490 K / 224 | 487 K / 224 | same |
| le-dense-new | 1,034 K / 325 | 1,051 K / 328 | 1,050 K / 328 | same |

- **Geometry, draw calls, shadow pass.** These are identical at every STYLE level. The interleaved A/B
  (`tools/matanui/styleab.cjs`, `data/styleab-partial.jsonl`) drew levels 0, 1, 2, 3 in turn at the same camera:
  - le-ground: 922,898 triangles, 261 calls, a shadow pass of 56 calls and 245,879 triangles, at every level;
  - le-forest: 920,676 triangles, 262 calls, 60 shadow calls and 295,173 shadow triangles, at every level.
- **Why the capture JSON differs.** The full captures show STYLE 1 to 3 differing from STYLE 0 by up to 220 K
  triangles at two cameras. That is capture order, not the style. STYLE 0 is taken just after arrival, while props
  and grass are still streaming in; levels 1 to 3 reuse the same stand afterwards.
- **Textures.** No new texture and no new sampler: 86.6 MB and 65 textures, unchanged.
- **Shader cost, analysed from the code.**
  - Flat ground drops from 3 layer reads to 1, because the anti-tiling pair is replaced by one blurred read.
  - The blur scales the texture gradients, so it reads a coarser mip: less bandwidth, no extra fetch.
  - The added work is arithmetic only: palette, two-tone stroke, wrap, sun floor and canopy lift. There are a few
    dozen ALU operations per fragment and no loops.
  - The grade is a few operations in the existing tone-mapping pass.
- **Programs.** Programs at a fixed level are unchanged. Switching levels compiles about 30 more programs once.
- **Frame time.** No usable figure. In the interleaved run, the same frame on SwiftShader swung between about 2 ms and
  1,800 ms from stalls in the test environment, so the run was stopped rather than reported. The A/B tool is in the
  repository; on a phone, the in-game PERF overlay, toggled between STYLE 0 and 3 at one spot, is the real test.

**Expectation, not measured.** With equal geometry, calls and shadow work, fewer texture reads on flat ground and only
added arithmetic, STYLE 3 should cost about the same as 0.32.1 on the GPU. 0.32.1 held a stable 30 FPS in Balanced on
the owner's S24. The owner's device test must confirm this on the S24 and the Tab S9 FE.

## 6. Regression checks

All checks were run on the PoC build with STYLE 3 as the default. The logs are in `production/qa/evidence/stylized-poc/data/`.

| Check | Result |
|---|---|
| Unit tests (`node --test tests/unit/**/*.test.mjs`) | **1,067 of 1,067 pass**, including the 7 new style tests. They cover:

- the level range, with clamping and cycling;
- the stored choice;
- the shipped default;
- material registration and recompiling;
- the grade, at level 3 only;
- the uniforms against the config and the GLSL. |
| `walkcheck --strict` (5 bodies × every village) | **END 0**. Every body arrives and every flight of stairs is climbed. There are no falls, and leaving is only by the ways out. |
| `traversecheck` (climbs and vaults island-wide) | **END 0**. 56 climbs pass, and 31 vaults for every fighter that should take them. |
| `smokecheck` | **END 0**, "no problems". |
| `combatcheck` (3 fighters × 4 sites) | **END 0**, "no problems". The camera never enters geometry, and each fighter ends standing on the ground. |
| `collisionaudit --strict` | END 1 with 103 invisible places. **The same as 0.32.1**: run on a clean `git archive d31009a` export, the output is identical (`collision-rel.log`). The count predates this work and is not caused by it. |

The style touches no collision, movement, combat, streaming or LOD code. These checks guard against an accidental
side effect, and none was found.

## 7. Recommendation, limitations, external assets, effort

### 7.1 The chosen combination

**STYLE 3, all three approaches together**, is the best of the levels built. Each layer adds to the last, and
together they cost no textures, no draw calls and no geometry (section 5). It is kept as the base of any conversion.

STYLE 3 on its own is not enough to call the island semi-stylized. The recommendation is **not** to roll the shader
look out to the other five biomes as the conversion. The next step is approach 2 done properly, in this same Le-Wahi
section: authored stylized vegetation and rocks under the STYLE 3 shading, judged against this PoC.

### 7.2 Limitations of this PoC

- **Approach 2 is restyled, not replaced.** The brief's approach 2 calls for professionally authored vegetation and
  rocks. None could be obtained without the owner's action:
  - Quaternius has no stable download link;
  - So Stylized is paid;
  - YASTG is unsuitable (section 3).

  STYLE 2 therefore recolours the existing kits. A fair comparison of approach 2 needs those assets.
- **The look is island-wide but was tuned in Le-Wahi only.** Every biome receives STYLE 3, because the terrain and
  prop materials are shared. Only Le-Wahi was captured and judged. The tuning numbers are global; per-biome palettes
  would need a small data-driven extension.
- **The broad-leaf understorey stays dark at STYLE 3.** Those plants are lit by the crown above them, and the sun
  minimum is not enough to lift them.
- **Not stylized in this PoC:** water, waterfalls, lava, clouds, the sky and the far fog. The brief asks for all of
  them, and section 7.4 plans them. Le-Wahi's representative section has little water.
- **Changing the level recompiles about 30 programs once.** It shows as a hitch when the player presses STYLE.
  Playing at a fixed level compiles nothing extra. The size of the hitch on a phone was not measured.
- **No Android measurement.** All timings are SwiftShader at 1170×540, a software renderer on a desktop CPU. They are
  relative only, and they say nothing about the S24 or the Tab S9 FE.

### 7.3 External assets needed

| Asset | Why | Cost | Action |
|---|---|---|---|
| **Quaternius Stylized Nature MegaKit** (Standard; Pro optional) | Authored stylized trees, bushes, grass, ferns, rocks and flowers. CC0 glTF, which may be committed publicly and shipped. | Standard free; Pro $9.99 | The owner downloads it once from itch.io (signed links cannot be scripted) and places the zip in the repository's ignored cache. The pipeline then decimates it, builds LODs and impostors, and bakes it to the island's palette. |
| boona13/threejs-grass-water-shaders | Stylized water and grass code, MIT, three.js 0.170 | Free | Harden for mobile: half-float or packed targets, frustum culling, a bounded ripple loop. |
| Nothing else | The terrain, lighting and grade need no external asset. | — | — |

### 7.4 Effort for the remaining five biomes

These are estimates in working days, not measurements. They assume the Le-Wahi asset step (approach 2) is approved
first, and one agent working with the owner's reviews.

| Work | Days |
|---|---|
| Asset pipeline, once: Quaternius to game kit (decimate, LODs, impostors, palette bake, colliders) | 3–5 |
| Le-Wahi approach 2: species mapping, replacement, retest, A/B against this PoC | 3–4 |
| Per-biome palette data (regional tuning in `config.js` and the shader) | 1–2 |
| Ta-Wahi: ash and basalt palette, stylized lava and lavafalls on the existing lava shader | 3–4 |
| Ga-Wahi: stylized water, shore and waterfalls (hardened boona13 ideas), sand and flax | 4–6 |
| Po-Wahi: sandstone and spires palette, rocks | 2–3 |
| Ko-Wahi: snow and ice palette, conifers | 2–3 |
| Onu-Wahi: cave lighting and the stylized grade underground | 2–3 |
| Clouds as gradient maps, the sky, and far fog with height density | 2–3 |
| Island-wide captures, regressions, Android test APKs, report | 3–4 |
| **Total** | **about 25–37 days** |

The owner's measurements on the S24 and Tab S9 FE must gate each biome.

### 7.5 Would buying YASTG or So Stylized materially help?

**No, for either.**

- **YASTG.** There is no evidence that it imports a heightmap, so it cannot reproduce Mata Nui's shape. Its output
  would replace the heightfield with a Blender mesh, which the brief forbids. Its look is EEVEE-only and would not
  carry to WebGL.
- **So Stylized.** About $69 a seat. Its look lives in URP Shader Graph and would have to be rebuilt in GLSL. Its rocks
  have no UVs. Its licence keeps its source files out of this public repository, which complicates every rebuild and
  review.

The one acquisition that would materially help is free: the Quaternius MegaKit (CC0), and the optional $9.99 Pro tier
only if Standard lacks the species needed.
