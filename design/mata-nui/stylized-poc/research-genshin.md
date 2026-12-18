# Genshin Impact environment techniques: confirmed vs assumed

Research date: 2026-12-18. Read-only research; no repository was modified.

Primary target: miHoYo GDC 2021 talk *"'Genshin Impact': Crafting an Anime Style Open World"* by Haoyu "Hugh" Cai (miHoYo CEO / Genshin producer), Advanced Graphics Summit / Visual Arts, 22 July 2021, about 27 min.
- GDC Vault: https://gdcvault.com/play/1027539/-Genshin-Impact-Crafting-an (members-only. The page holds only the abstract.)
- YouTube: https://www.youtube.com/watch?v=-JFyAdI_rO8 (blocked from this environment by a captcha wall. No transcript was obtained.)

Because neither the video nor the slides could be accessed, the talk's content below comes from **first-hand press write-ups by journalists who attended**. Each one is cross-checked against at least one other where possible.

## Source-quality legend

| Tag | Meaning |
|---|---|
| **[OFFICIAL]** | miHoYo/HoYoverse-authored material: a talk transcript, a press release, or an official documentary or website. |
| **[TALK-REPORT]** | A journalist's write-up or translation of a miHoYo talk. This is the talk's content filtered through a reporter, so it is reliable on facts but not verbatim. |
| **[ASSUMPTION]** | Third-party reverse engineering, observation or speculation. It is NOT confirmed by miHoYo. |
| *(my inference)* | My own interpretation that joins confirmed facts. Treat it as a hypothesis. |

### Sources for the GDC 2021 talk (cross-referenced)
- **4Gamer** (Japanese, original attendee report): https://www.4gamer.net/games/486/G048621/20210724002/ [TALK-REPORT]
- **GameLook** (full Chinese translation of the 4Gamer report): http://www.gamelook.com.cn/2021/07/448744/ [TALK-REPORT] (Mirror: https://www.sohu.com/a/479605767_99900566)
- **Famitsu** (Japanese, independent attendee report, more technical): https://www.famitsu.com/news/202107/23228135.html [TALK-REPORT]
- **游戏葡萄 / Youxiputao** (Chinese, independent translation by 李彻, the most technical of the four, via Xueqiu): https://xueqiu.com/1058212218/192571076 [TALK-REPORT]

Two independent chains exist: 4Gamer → GameLook, and Famitsu / Youxiputao. Where the chains agree, confidence is high.

### Other miHoYo-authored material used
- **Unity China Tech Week (Unite) 2020**, Zhenzhong Yi (miHoYo technical director), *"From mobile to console: Genshin Impact console rendering"*. The full Chinese transcript is at http://www.gamelook.com.cn/2020/11/404063/ [OFFICIAL talk transcript]. English notes: https://nugglet.github.io/posts/2022/12/console_graphics_rendering_pipeline_genshin_impact
- **HoYoverse v4.4 press release** (Global Far Fog / Gradient Tint Rock), reprinted at https://gamespress.com/Genshin-Impact-Version-44-Introduces-Chenyu-Vale-And-Celebrates-Teyvat and https://www.gematsu.com/2024/01/genshin-impact-version-4-4-update-vibrant-harriers-aloft-in-spring-breeze-launches-january-31 [OFFICIAL]
- **Official "从驻足到远行" scenic-area documentaries** (Zhangjiajie, Huanglong, Guilin) and the Dragonspine making-of documentary. These were reported at https://www.gameres.com/876102.html and http://www.gamelook.com.cn/2021/01/413058/ [OFFICIAL, via press], and summarised with citations at https://en.wikipedia.org/wiki/Liyue_(Genshin_Impact)
- GDC 2021 AI talk (Famitsu): https://www.famitsu.com/news/202107/22228078.html [TALK-REPORT]. It is used only for mobile budget numbers.

---

## 1. Stylized terrain shading and texture blending

### CONFIRMED
- **Terrain blends at most 8 layers per terrain piece.** The Youxiputao translation says each terrain piece blends at most eight layers, which caps how complex the art can get. Famitsu: "eight layers can be blended for display." [TALK-REPORT, two independent chains]
- **Custom colour tuning in the terrain material gives variation without adding layers.** The team wrote custom shading for the terrain material that changes colour without adding layers, working around the 8-layer cap. Famitsu describes it as adding "custom color tuning to create color variants without adding layers." [TALK-REPORT, two chains]
- The team "制作了一些特制地形以实现风格化的效果" (made some special/custom terrain to achieve the stylised effect). [TALK-REPORT, Youxiputao]
- **The scene pipeline is deferred and PBR-based stylized.** The scene uses deferred rendering because of day/night, weather and environmental complexity. Characters use a separate forward pipeline for their NPR needs. [TALK-REPORT, Youxiputao and 4Gamer] Zhenzhong Yi, Unite 2020: "游戏的基调是一致的，都是基于PBR的风格化渲染" ("the base tone is consistent across platforms: PBR-based stylized rendering"). PBR was chosen so that the 24-hour real-time lighting and dynamic weather "不会在不同的光照条件下出现脱离预期的渲染效果" (don't produce unexpected results under different lighting). Artists then modify individual materials for style. [OFFICIAL]
- **Not stated anywhere:** height-based blending, tiling sizes, the format of the weight maps, or whether textures are hand-painted.

### ASSUMED
- **[ASSUMPTION]** A Zhihu article (*《原神》水面场景渲染分析*, https://zhuanlan.zhihu.com/p/686118391) captured frames on a **Pixel 4** (Android) with RenderDoc. Per the search-engine snippet (the full article was inaccessible), it reports that terrain uses **5 textures: 1 heightmap, 1 vertex-normal map, 1 detail-colour map and 2 splat maps** for layer weights.
  - *(my inference)* Two RGBA splat maps give exactly 8 weight channels, which matches the confirmed "max 8 layers". A heightmap plus normal texture also suggests a GPU-displaced heightfield terrain, not authored meshes. The "detail colour" map is a plausible carrier for the confirmed "custom colour without extra layers".
- **[ASSUMPTION]** One unofficial analysis (GameRes/Zhihu, "Lucifer", 2020) guesses that terrain uses Unity terrain rewritten with distance LOD, binary-triangle-tree meshes and material/texture LOD. It also suggests surface-type IDs could be packed in a splat alpha channel and baked to vertex colour for footsteps and FX. This is explicitly speculation by the author: https://www.gameres.com/874408.html

## 2. Terrain and vegetation colour synchronization

### CONFIRMED (the strongest, most repeated point in the talk)
- **Grass colour follows the ground (terrain) colour by default, and artists can override it.**
  - 4Gamer/GameLook: "草原的颜色也反应出地面的颜色，美术们能够自行调整这些参数" (the grassland colour reflects the ground colour, and artists can adjust these parameters themselves).
  - Youxiputao: by default, grass colour follows the terrain colour, but artists can adjust it manually.
  - [TALK-REPORT, both chains]
- **Each grass group or cluster uses a single colour.** Youxiputao: "为了保持画面的整体色彩，每一组草丛仅使用了一种颜色，而颜色是可以改变的" (to keep the overall colour of the image, each group of grass uses only one colour, and that colour can be changed). Famitsu: "each grass model has only one color in its data", which "reduces the load on mobile" while artists can still adjust it. [TALK-REPORT, two chains]
- **Varied grass models per nation.** Many grass models are used, and plant types and densities differ per nation so players don't feel "哪里都一样" (everywhere looks the same). [TALK-REPORT, both chains]
- Dragonspine making-of: snow colour gradients were driven "借助云彩的颜色实现雪地颜色的渐变效果" (by using the colour of the clouds to drive the gradient of the snowfield colour). This shows that sky/cloud palette also feeds ground colour. [OFFICIAL documentary, via GameLook]

### ASSUMED
- *(my inference)* "One colour per grass group, following terrain colour" is consistent with each grass instance sampling the terrain colour map at its root position, either per instance or per vertex. The result is an unshaded-texture, flat-tinted blade that blends seamlessly into the ground at distance. Neither the talk nor the reports state the sampling mechanism.

## 3. Distance-dependent material detail

### CONFIRMED
- **Rocks: three textures are combined, showing different detail at different distances.**
  - 4Gamer: "游戏制作了三种岩石纹理，它会随着距离而改变" (three rock textures, which change with distance).
  - Youxiputao: three textures combined so different detail levels show at different distances.
  - Famitsu: near, mid and far.
  - [TALK-REPORT, both chains]
- **Gradient Tint Rock (v4.4, 2024).** Mountains are tinted cyan, green or tan "depending on the height, visibility distance, textural characteristics of the rocks, and the structure of each mountain". Summits and shaded slopes read darker and greener, while lower, barren paths fade to lighter tan. It ships on PlayStation and PC, "as well as a simplified version on mobile". [OFFICIAL press release]
- Grass is grouped by LOD, with a simplified version for mobile. [TALK-REPORT, Youxiputao only]
- **Not stated:** terrain material LOD, macro or variation textures, or the distances used for the near/mid/far switch.

### ASSUMED
- **[ASSUMPTION]** A third-party guess holds that lightmaps come in three precision tiers: high precision near, low precision mid, and baked vertex colour far. It also holds that shrub shadows disappear at mid range (GameRes/"Lucifer"). This **conflicts** with the talk's statement that there is no baked lighting (see §6), so treat it as unreliable.

## 4. Vegetation distribution and mobile optimization

### CONFIRMED
- Grass varies in **density, size and orientation** to avoid repetition. Densities are randomised and models are grouped into sets. [TALK-REPORT, Youxiputao and Famitsu]
- Grass is grouped by **LOD**, with a **simplified mobile version**. [TALK-REPORT, Youxiputao]
- A **single colour per grass model/group reduces mobile load.** [TALK-REPORT, Famitsu]
- **Trees:**
  - A special shader is used for an anime-like, high-contrast light/shadow look.
  - **Leaf shadows and specular are reduced.**
  - **The main light intensity has a minimum clamp on trees** "以防止在黎明、黄昏等主光源强度低的时候，树木看起来过黑" (so trees don't look too dark at dawn and dusk when the main light is weak).
  - When many stylised trees are placed together they look too strong, so edges and outlines are processed to look more natural.
  - [TALK-REPORT, both chains]
- Dragonspine: "游戏中地形的过渡、树叶和枝干的密度等，均是团队对资源、游戏性细心考量后的结果" (terrain transitions and the density of leaves and branches were chosen with resource budget and gameplay in mind). The team "针对不同的平台进行了不同标准的资源优化，减少了重复素材造成的负载" (optimised resources to different standards per platform and reduced the load from duplicated assets). [OFFICIAL documentary, via GameLook]
- **Not confirmed:** instancing API, impostors, culling method, wind animation technique, or density numbers.

### ASSUMED
- **[ASSUMPTION]** Dense grass on mobile "只可能使用ES3.2才可以使用的GPU实例化渲染" (can only be GPU-instanced). The author speculates it uses DrawMeshInstancedIndirect (GameRes/"Lucifer").
- **[ASSUMPTION]** Grass does not write shadow-caster depth. Character shadows on grass are a projected shadow texture, and grass darkens in shadow via light probes (same author).
- **[ASSUMPTION]** Fire burn on grass is a shader toggle that lerps to a withered texture with a top-down discard (same author).
- **[ASSUMPTION]** Leaf texture channels: R holds the weight between two base colours, B holds the alpha-cutoff, and A holds the branch mask. This comes from a Zhihu tree reconstruction (*风格化渲染<树>：分析还原*, https://zhuanlan.zhihu.com/p/552741254), seen as a search snippet only.

## 5. Geological formations, rocks and cliffs

### CONFIRMED
- Mountains and cliffs are major landscape elements, and **every cliff/hill is climbable**. [TALK-REPORT]
- **Stylised rock textures come from the Substance Painter "Blur Slope" filter.** Youxiputao: "为了制作风格化的岩石，制作团队使用了Substance Painter中的Blur Slope滤镜来处理岩石纹理的各个图层" (to make stylised rocks, the team used Substance Painter's Blur Slope filter to process each layer of the rock textures). Famitsu's garbled "low filter" likely refers to the same thing. This produces the smeared, painterly, directionally streaked look. [TALK-REPORT]
- 3 rock textures by distance (§3), and Gradient Tint Rock tints by height, distance and structure (§3). [TALK-REPORT, OFFICIAL]
- **Real-world references (official documentaries):**
  - **Zhangjiajie** sandstone pillars → **Jueyun Karst** stone forest.
  - **Tianmen Cave** → Mt. Tianheng entrance.
  - **Huanglong** calcite terraces (Five-Colour Pond) → **Luhua Pool**. Huanglong was also used as the reference for Liyue's "ecosystem" (climate, vegetation, fauna).
  - **Guilin/Yangshuo** karst → **Dihua Marsh**.
  - **Matterhorn** → **Dragonspine**.
  - Scene art lead 海地 (Haidi): "开放世界游戏的真实感，源于它遵循自洽的法则、具有完整的生态闭环…" (an open world's sense of reality comes from following self-consistent rules and having a complete ecological loop).
  - Liyue took about a year from white-box to final scenes.
  - [OFFICIAL, via GameRes, GameLook and Wikipedia citations]
- Cai on stylisation: the world is NOT a copy of reality. Copying the real world wholesale would break visual unity, so the team extracts and reconstructs instead ("与现实不同的处理", processing that differs from reality). [TALK-REPORT]
- Dragonspine: the team studied "雪地的地表分层结构和植物的分布规律" (the surface layering of snowfields and the distribution rules of plants), and ran "数个月的效果预演…反复调节了数十个版本" (months of look-dev and dozens of iterations). [OFFICIAL documentary, via GameLook]

### ASSUMED
- **Not confirmed:** whether rocks are modular kits, the polycounts, or whether cliffs are terrain or meshes.

## 6. Atmospheric lighting

### CONFIRMED
- **24-hour time-of-day cycle and dynamic weather. No fixed light source.**
  - Youxiputao: "《原神》中没有采用任何烘焙光，所有的光照均是动态的" (Genshin uses no baked lighting; all lighting is dynamic).
  - 4Gamer: all lighting is dynamic, and even local lights affect other objects and the environment directly or indirectly.
  - [TALK-REPORT]
  - Caveat: the Unite 2020 talk shows that *some* precomputed data exists on console. It mentions baked static-scene shadows for local lights, and 24-hour shadow spherical-harmonic (SH) data baked at intervals to darken relit probes. So "no baked lighting" means no static lightmaps, not zero precomputation. [OFFICIAL]
- Tree shadows fall on characters, and characters respond to ambient light. Character shadow colour is derived from scene information, and characters use a separate pipeline. [TALK-REPORT]
- **Unite 2020 console talk (Zhenzhong Yi).** These are console features, but the art-direction lessons transfer. [OFFICIAL]
  - **Directional shadows:** 800 m shadow range with **8 cascades** (5 updated per frame, the rear 4 round-robin). Poisson-disc soft shadows are computed **only in penumbra**, using a 1/4×1/4-resolution mask, which cut GPU cost by about 30%.
  - **Ambient occlusion:** HBAO plus AO Volumes (static, precomputed) plus Capsule AO (characters), all at half resolution with a bilateral blur and upsample.
  - **Local lights:** clustered deferred lighting, up to 1024 lights in view (64×64-pixel tiles × 16 depth slices).
  - **Volumetric fog:** frustum voxels, ray-marched, can be lit by local lights, temporal filter, about 1 ms on PS4 Pro. Fog parameters can vary per region.
  - **God rays use a separate pass.** Fog-derived god rays needed fog so dense that the picture became "不通透，太脏" (not clear, too dirty), which the artists rejected.
  - **IBL:** reflection probes store a **mini-GBuffer relit at runtime** to follow time of day, are BC6H-compressed, and feed SH ambient. Interior and exterior probes are separated by an artist-placed interior mesh.
  - **Colour grading:** done in DaVinci into a LUT. They **rejected ACES RRT/ODT** because "和我们的游戏风格不太搭" (it doesn't fit our style).
  - **Art-direction vocabulary:** artists repeatedly flagged results that were "脏、黑、死、焦、噪" (dirty, black, dead, burnt, noisy). Features were tuned until art and engineering were both satisfied before mass rollout.
- **Global Far Fog (v4.4).** Mist and clouds change density and direction along mountains using altitude and terrain, so thick cloud gathers in narrow valleys and thin mist sits on mountain capes and open areas. It is used for a "shan shui" (Chinese landscape painting) look. It ships on PC/PS, with a simplified version on mobile. [OFFICIAL]
- Dragonspine: the team "将环境光源饱和度下调以匹配雪山…根据洞窟内外进光量的不同对环境进行差异化设定" (lowered ambient-light saturation to suit the snow mountain, and set environments differently by how much light enters inside or outside caves). [OFFICIAL documentary, via GameLook]

### ASSUMED
- **[ASSUMPTION]** Fog is distance plus height fog with particle-fog perturbation, under an overall atmospheric-scattering model (GameRes/"Lucifer").
- **[ASSUMPTION]** **Cloud shadows on the ground are a world-space (XZ) noise texture scrolled over all non-FX materials** and are unrelated to the actual sky clouds. Sources: GameRes/"Lucifer" and the Stylized Station thread at https://threadreaderapp.com/thread/1659208008491208704.html. Two independent observers agree, but miHoYo has not confirmed it.

## 7. Stylized water and clouds

### Clouds: CONFIRMED (a featured slide topic)
- Clouds continuously change shape and colour with weather and time of day. [TALK-REPORT, all four reports]
- **Pipeline** (Youxiputao is the most detailed, and Famitsu agrees):
  1. Artists **draw cloud silhouette keyframes**, meaning the growth/animation keyframes of each cloud's outline.
  2. An **interpolation tool converts the keyframes into a gradient map**.
  3. Two lighting textures are used: a **base light map** and an **edge/rim highlight map**. Their colours are **preset by artists across the 24-hour cycle**.
  4. A **noise-perturbed version of the gradient map** drives the dynamic changes.
  - *(my inference)* This is the classic "time-threshold gradient" trick. Each texel stores *when* in the animation that pixel becomes cloud, so thresholding the gradient against a time value morphs between the drawn silhouettes, much like an SDF morph. Noise breaks the edges. It is cheap: one texture fetch plus a compare per pixel, no ray-marching. That makes it very suitable for WebGL2 or mobile.
- **[ASSUMPTION]** The cloud sea uses particle billboards (a Honkai 3rd carry-over), combined with sky-sphere clouds (GameRes/"Lucifer").

### Water: mostly NOT covered by miHoYo
- The GDC 2021 talk did not discuss water: none of the four reports mention it.
- **[OFFICIAL-adjacent]** Luhua Pool's water uses a different material from the rest of the game's water. Source: Wikipedia, citing an Apple App Store editorial story; secondary.
- **[ASSUMPTION]**
  - Water uses the depth buffer for soft shoreline and particle edges, and GrabPass or a render target for under-water distortion and caustic-like dappling.
  - Character ripples are simple circular particles.
  - Ice on water is a ground-hugging mesh decal.
  - Source: GameRes/"Lucifer".
- **[ASSUMPTION]** The Pixel 4 water-scene capture exists (https://zhuanlan.zhihu.com/p/686118391), but its water details could not be read.

## 8. Environment asset production workflow

### CONFIRMED
- **Characters come first, and the environment must harmonise with them.** 4Gamer: "既に存在するキャラクターと調和する美しい背景でなくてはならない" (backgrounds must be beautiful AND harmonise with characters that already exist). Cai: "比起角色塑造，场景要难得多" (scenes are much harder than characters). [TALK-REPORT]
- **Concept art is mass-produced per region** to keep the look unified, then reproduced in-engine. One slide pair showed Inazuma concept art next to its implementation. [TALK-REPORT]
- **Asset sharing is a deliberate constraint:** "可保存的图像资源有限（有些目标必须在所有地方使用同一副画）" (storable art assets are limited; some things must use the same asset everywhere). [TALK-REPORT]
- **The NPR pipeline is built first, then hand-tuned** into a "formulaic" world-building method. Artists hand-adjust many things instead of relying on automation; this was explicitly stated for character face shadows and implied for scenes. [TALK-REPORT]
- **Tools named:**
  - **Substance Painter (Blur Slope filter)** for rocks.
  - An **in-house keyframe-to-gradient-map tool** for clouds.
  - **DaVinci Resolve** for HDR grading into LUTs (Unite 2020).
  - The engine is Unity, heavily customised: "Unity是一个灵活度很高的引擎…我们能够更方便地定制化开发《原神》的渲染管线" (Unity is a very flexible engine, which makes it easier to customise Genshin's rendering pipeline).
  - [TALK-REPORT, OFFICIAL]
- Field trips to real sites (Zhangjiajie, Huanglong, Guilin) for reference, and "从白盒到最终美术" (white-box to final art) for Liyue took about 1 year. [OFFICIAL, via press and Wikipedia]

### NOT FOUND / ASSUMED
- **No miHoYo source found mentions Houdini, World Machine, Gaea or any procedural terrain generator.** Any claim that Genshin uses them is unsupported by the material reviewed.

## Mobile-specific numbers (confirmed only)
| Item | Value | Source |
|---|---|---|
| Max terrain layers | 8 per terrain piece | GDC 2021 [TALK-REPORT] |
| Rock textures by distance | 3 (near/mid/far) | GDC 2021 [TALK-REPORT] |
| Colours per grass model/group | 1 (stated as a mobile load reduction) | GDC 2021 [TALK-REPORT] |
| Mobile target framerate (AI talk) | 60 FPS, ≤30 NPCs simulated per frame in about 2–3 ms, optimised to about 0.5 ms CPU | GDC 2021 AI talk, Famitsu [TALK-REPORT] |
| Open-world NavMesh | about 6 GB baked (tile 128, voxel 0.125 m) against a mobile install budget of about 10 GB | GDC 2021 AI talk, Famitsu [TALK-REPORT] |
| GFF / Gradient Tint Rock | full on PC/PS, "simplified version on mobile" | v4.4 press release [OFFICIAL] |

- **No confirmed draw-call, triangle, or texture-size budgets** were found in any miHoYo material.
- The Unite 2020 numbers (8 cascades at 800 m, about 1 ms volumetric fog, about 1.5 ms SSR, 1024 lights) are **PS4/PS4 Pro console** numbers. They should not be treated as mobile budgets.

## Contradictions and caveats
1. **"No baked lighting" (GDC 2021) vs baked shadow SH and baked local-light shadow textures (Unite 2020 console).** The first means no static lightmaps on the world. Precomputed helper data still exists, at least on console.
2. Famitsu's text has garbled terms ("TOD (Time Over Deeath)", "low filter", "click the leaves", "dynamic lightmaps"). Where it conflicts with Youxiputao or 4Gamer, prefer those.
3. Third-party lightmap-tier theories (GameRes 2020) predate the GDC talk and conflict with it.

---

## Implications for Mata Nui (Three.js / WebGL2): actionable, derived from confirmed items
*(My recommendations, not miHoYo claims.)*
1. **Terrain:** cap blending at **≤8 layers via two RGBA splat textures**. Add a **per-region colour/tint map** for variation "without adding layers". This matches the Pixel 4 capture layout (height + normal + colour + 2 splats) [ASSUMPTION-backed].
2. **Grass:** **one flat colour per instance, sampled from the terrain colour map** at the instance root (in the vertex shader or baked into the instance attribute), with a per-biome artist override. This gives the cheapest possible blade shading and seamless ground blending.
3. **Rocks and cliffs:** use **3 distance tiers of detail** (near detail, mid, far), and author textures with a **Blur Slope-style directional smear** (Substance Painter or an equivalent offline filter). Add a **height- and distance-based gradient tint** (Gradient Tint Rock) on mountains for atmospheric depth.
4. **Trees:** **clamp the minimum main-light contribution** on foliage, **reduce leaf self-shadow and specular**, and soften silhouettes where trees mass together.
5. **Clouds:** use **artist-drawn silhouette keyframes → interpolated gradient (time-threshold) map + noise**, lit by **base and rim maps tinted by a time-of-day palette**. This needs one or two texture fetches and no ray-marching.
6. **Fog and atmosphere:** use **altitude- and terrain-aware far fog** (GFF-like) that is thick in valleys and thin on ridges. Avoid dense fog that reads as "dirty", and drive ambient saturation per biome.
7. **Cloud shadows:** a **scrolling world-space noise darkening term** in terrain and props [ASSUMPTION, but cheap].
8. **Art-direction gate:** environment must harmonise with the characters. Review every look-dev pass against "dirty / black / dead / burnt / noisy".

## Sources that could NOT be accessed
- GDC Vault recording and slides: https://gdcvault.com/play/1027539/-Genshin-Impact-Crafting-an (members-only. The abstract only.)
- YouTube video and transcript: https://www.youtube.com/watch?v=-JFyAdI_rO8 (captcha wall)
- Zhihu articles (HTTP 403): https://zhuanlan.zhihu.com/p/686118391 (Pixel 4 terrain/water capture, snippet only), https://zhuanlan.zhihu.com/p/552741254 (tree reconstruction, snippet only), https://zhuanlan.zhihu.com/p/356435019 (Unite 2020 notes). The Unite 2020 content was obtained from GameLook instead.
- Siliconera GDC 2021 coverage (403): https://www.siliconera.com/genshin-impact-gdc-2021-character-designs/
- GameSpot GDC 2021 coverage (403): https://www.gamespot.com/articles/genshin-impacts-remaining-continents-will-be-added-over-next-four-years/1100-6494337/
- Class Central listing (403)
- Bahamut forum translation (403): https://forum.gamer.com.tw/C.php?bsn=36730&snA=17780
- CSDN mirror (521): https://blog.csdn.net/wubaohu1314/article/details/120580209
- Jianshu (403); kknews (403)
- Unity China article page (body not rendered): https://developer.unity.cn/projects/5fbb4407edbc2a0c41d52e5e
- SlideShare Unity Dojo 2021 deck by Zhenzhong Yi (did not load): https://es.slideshare.net/UnityTechnologiesJapan/210617-unity-dojo20211mihoyozhenzhongyi
- Official HoYoverse Developer Insight Liyue issue and miHoYo documentary pages via web.archive.org (the fetch tool cannot use archive.org, and curl returned nothing)
- Game8 v4.4 page (403). The "simplified on mobile" claim was verified via the Gematsu reprint of the press release instead.
- Sportskeeda v4.4 article (403)
