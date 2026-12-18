# Research: external tools and asset libraries for the Mata Nui semi-stylized overhaul

Date: 2026-12-18. Read-only research. Nothing was bought, signed up for or downloaded except three public MIT GitHub repos, which were shallow-cloned into the scratchpad to read their source.

Context checked in this repo: the game pins `three@0.170.0` (root `package.json`). That matters for the GitHub items below.

Legend: **[V]** verified from a primary source (product page, licence file, source code). **[S]** taken from a search-engine snippet of a page I could not open directly. **[I]** my inference. **[U]** unverified.

---

## 1. YASTG - Yet Another Stylized Terrain Generator (Blender, Superhive)

### Access problems
- `superhivemarket.com` returns HTTP 403 to automated fetch for the product, `/docs` and `/faq` pages. An attempt to fetch it with a browser user-agent through curl was blocked by this session's permission policy and was not retried. web.archive.org cannot be reached from this session.
- There is no GitHub repo, extensions.blender.org listing, Gumroad page, BlenderArtists thread or YouTube description for the terrain product. The name "YASTG" is also used by the same author's older **Tree** generator, so most search results point at the tree product.
- Everything below about the terrain product comes from search-engine snippets of its three Superhive pages, plus the author's sibling products for comparison.

### What could be established
| Field | Finding | Confidence |
|---|---|---|
| Product exists | Superhive pages `/products/yastg-yet-another-stylized-terrain-generator`, `/docs`, `/faq` are indexed with the title "Yastg - Yet Another Stylized Terrain Generator" | [V] (URLs indexed) |
| Seller | SchirmerLabs (same author as YASTG Tree Generator and YASPG Planet Generator) | [S] |
| Price | $9.99 (from the FAQ page snippet) | [S] |
| What it is | "Procedural terrains for Blender in four looks: comic, low poly, stylized realistic and voxel." Terrain types and presets: hills, mountains, islands, canyons, dunes, volcanoes, diorama tiles, floating islands, alien worlds | [S] |
| Implementation | "Every terrain is a Geometry Nodes modifier." A one-click setup adjusts render engine, colour management and lighting | [S] |
| Blender versions | 4.5 LTS and newer; tested on 4.5, 5.0, 5.1, 5.2, 5.3 | [S] |
| Shading | Comic cel shading needs EEVEE. In Cycles the same terrain renders with PBR shading | [S] |
| Heightmap **import** (format, bit depth, size) | Nothing found. No snippet mentions importing an external heightmap | [U] |
| Exports (16-bit heightmap, RGBA splatmap, GLB/FBX chunks, LOD, collision, vertex colours, baked textures) | Nothing found for the terrain product | [U] |
| Python / headless scripting | Nothing found for the terrain product | [U] |
| Licence | Not found for the terrain product | [U] |

### Sibling products by the same author (likely the same conventions, but not proof)
- **YASTG Tree Generator** ($6.99 [S]): "Includes the add-on and full documentation. Code licensed under GPL-3.0-or-later." Described as pure Python plus Geometry Nodes. Blender 4.5 LTS to 5.3. An "Export Game Ready" button writes GLB or FBX with procedural LODs, a triangle budget, a convex trunk collision mesh named per engine (`UCX_`, `_Collider`, `_Collision`) and a leaf atlas. Vertex colours are included, so the comic and low-poly looks need no textures. [S]
- **YASPG Planet Generator**: GPL-3.0-or-later, Blender 4.5 to 5.3. It bakes surface colours into vertex colours ("no textures needed, the engine does the lighting") and exports GLB/FBX. [S]
- [I] By analogy the terrain product is probably GPL-3.0-or-later Python plus GN, and may have a similar export button. It is equally possible that it only renders inside Blender. **This must be read from its /docs page by a human before anyone buys it.**

### Can it be driven by `blender -b --python`?
- [I] Any Geometry Nodes modifier can be driven headlessly: set inputs via `obj.modifiers["GeometryNodes"]["Socket_N"] = value`, then evaluate with `depsgraph`, apply the modifier, and export with `bpy.ops.export_scene.gltf(...)`. That works whether or not the add-on documents an API, because GN inputs are ordinary ID properties.
- Undocumented risks:
  - (a) whether its own operators (one-click setup, export) assume a 3D View context. Operators that call `context.area` fail in `-b` mode.
  - (b) EEVEE cel shading is an EEVEE material trick, `Shader to RGB`. It does not survive glTF export and cannot be baked, because only Cycles bakes. So the "comic" look would have to be re-implemented as a Three.js shader anyway.
  - (c) vertex-colour or texture bake output would need Cycles in background mode. That works headless, but it is slow on CPU.

### Fit for Mata Nui
- **Main issue:** the brief says to preserve coastlines, mountains, biome boundaries and landmark positions, and not to replace the heightfield with one Blender mesh. YASTG is a *generator*: it makes its own procedural landforms. Unless it can take our existing heightmap as its base (no evidence either way), it cannot remake Mata Nui "based on its actual shape". At best its GN material/colouring network could be applied to a mesh we import, which is [U].
- **What it could still give us:** a source of art-direction reference, and possibly baked vertex-colour or texture palettes per look.
- **Pipeline fit if it does accept a heightmap:** import our heightfield as a Blender grid, run YASTG's look, bake albedo and masks to textures in Cycles, and export *textures only* (colour/mask atlas per terrain chunk) back into the existing streaming heightfield. Its geometry would not be used, which honours the "no giant mesh" constraint.
- Licence for shipping: if it is GPL like its siblings, the GPL covers the add-on code only. Output you generate (meshes, textures) is not GPL. The add-on itself must not be committed to the public repo unless we comply with GPL (shipping source is fine since it is GPL, but the paid zip is the seller's product; the norm on Superhive is not to redistribute it). [I]

**Verdict: not usable as-is. Usable after purchase only if its docs confirm heightmap import plus texture/mask bake or export.** At $9.99 the cost is low, but the fit is unproven. Equivalent results (stylized slope/height colour ramps, baked masks) can be built with vanilla Blender GN plus Cycles bake, or directly in a Three.js shader.

### Note: the link the user sent first, "Stylized Landscape Generator for Blender - Terrain, Biomes, Roads & Rivers"
This is a different product (`/products/stylized-landscape-generator-for-blender-terrain-biomes-roads-rivers`, seller "ZEG", same 403 problem). Snippets say [S]:
- Blender 4.2+ (tested 4.2, 4.5, 5.2 LTS), EEVEE and Cycles.
- 12 start terrains, 12 paintable biomes, 7 sculpt brushes, 6 landform stamps.
- Roads level the ground and join at junctions. Rivers carve beds and become waterfalls with plunge pools. Bridges are auto-built.
- One-click or Live Sync export **to Unity** (2021.3, 2022.3, Unity 6), re-sending only changed parts.
- The licence shown covers "one individual's personal and freelance projects".
- Price, glTF export, heightmap import and Python API are [U].

Same fit issue: it generates its own landscape and targets Unity. Sculpting Mata Nui from scratch with it would not preserve the existing heightfield exactly. Treat it as **not usable without purchase plus docs review**. It is probably weaker than YASTG for us because its export path is Unity-centric.

---

## 2. "Stylized Nature & Environment MEGA PACK" by So Stylized (Unity Asset Store, package 326646)

| Field | Finding | Confidence |
|---|---|---|
| Publisher / price | So Stylized, **$69** (price history $2.95 to $69; recently $34.50 on sale) | [V] store page; history [S] gameassetdeals |
| Version / Unity | 1.0 (updated 6 Nov 2025); Unity 2022.3.58f1+; tested 6.3 LTS | [V] |
| Pipeline | **URP only** (Built-in and HDRP not compatible) | [V] |
| Licence | **Standard Unity Asset Store EULA**; store shows **"License type: Extension Asset"**, i.e. licensed **per seat**; Single Entity / Multi Entity tiers | [V] |
| Size | 1021.7 MB, 1,901 files | [V]/[S] |
| Content | 650+ assets, 646 meshes, 677 prefabs, 213 textures (up to 4K, sky up to 8K), 212 materials, **15 shaders**; trees (oak, birch, fir, pine, palm, desert...), rocks (classic, spire, desert, hexic, cubic), grasses, flowers, ferns, bushes, lily pads, waterfalls, sandfalls, sky sphere, background mountains; forest and desert demo maps | [S] (aggregator copy of the store description) |
| Poly counts | "~5,000 on trees, 26k max"; custom LODs (up to 4 on some trees) | [S] |
| UVs | "Yes on trees; **no on rocks (world aligned)**", so rocks depend on a world-space or triplanar Shader Graph shader | [S] |
| Model format inside the .unitypackage | Not stated; almost certainly FBX meshes plus PNG/TGA textures in Unity `.prefab`/`.mat` wrappers | [I] |
| A free demo | Linked from the listing (a playable build, not assets) | [S] |

### Licence analysis for a public-repo commercial mobile game
- **Use outside Unity (Three.js):** allowed in principle. Unity Learn's official copyright page: "You are permitted to use most of these assets in your projects (even projects built in a different engine!)". The exception is Restricted Assets, which are labelled on the product page; this one is not. [V] You still have to download it through the Unity Editor/Package Manager, so a Unity install and account are required. [S]
- **Shipping inside an APK:** allowed "as incorporated and embedded in that Licensed Product" (EULA 2.2.1(b)), together with "substantial, original content" (2.2.1(a)). Users must not be able to "sell, transfer, distribute, lease, or lend the Assets" (2.2.1.1(b)). [V] [I] A web/APK build ships GLB/KTX2 files that can be extracted trivially. That is common practice and generally accepted as "incorporated", but it is a grey area.
- **Committing raw asset files to a PUBLIC GitHub repo: NOT allowed.** Unity Learn: "you are not allowed to resell or redistribute these assets separately from your project". The consistent Unity moderator position is that you can ship it in a build but must not put the source files in a public repository. The EULA only permits reproduction and distribution "as expressly permitted" (2.2.1.1(d)). [V]/[S] The assets would have to live in a private store (git-ignored folder, private LFS bucket, or CI secret download) and be injected at build time.
- **"Extension Asset" seat licensing** means every developer or agent machine that uses or modifies the asset needs a seat (EULA 2.3.2). [V] For a 3D content pack this classification is unusual and possibly a publisher mistake, but it is what the page states.
- **AI clause:** EULA 3.8(v) restricts "gathering, aggregation, extraction... of the Assets for dissemination" for AI/ML training. Having Claude agents process the files in a pipeline is not training, but note it. [V]

### Technical fit for Three.js / WebGL2
- The look depends on **15 URP Shader Graph shaders**: wind, LOD materials, world-aligned rock texturing, stylized water with faked caustics, and the sky. None of these export; only meshes and textures transfer. Every shader would have to be re-authored in GLSL, especially world-aligned rocks, which have no UVs.
- Converting it means: Unity Editor, then FBX Exporter (or reading the raw FBX), then Blender/gltf-transform, then GLB + KTX2. That is per-asset manual work for ~650 assets.
- Texture budgets (up to 4K) must be cut to 512 to 1024 and recompressed (KTX2/ETC2/ASTC) for the S24 and Tab S9 FE.
- Trees at ~5k tris (26k max) are mobile-viable with LODs and impostors.

**Verdict: usable only after purchase ($69, per seat), with private storage (never in the public repo) and full shader re-authoring. Of the four items, it has the highest licensing and integration friction.**

---

## 3. Quaternius Stylized Nature MegaKit

| Field | Finding | Confidence |
|---|---|---|
| Licence | **CC0 1.0** for all tiers: "Free to use in personal, educational and commercial projects" | [V] quaternius.com, itch.io, Godot Asset Store |
| Tiers / price | **Standard: free** (itch shows "81 completely free assets"; Godot store says "a portion of the models"; one dev reports ~68 models, no palm trees). **Pro: $9.99+** (all ~110 to 116 models, FBX/OBJ/glTF, no engine projects). **Source: $14.99+** (118 models, Unity URP/Unreal 4.27/Godot 4.3 projects with custom grass wind shader and leaf wind/stylized shader, .blend sources). Patreon credits can also redeem Source kits | [V] itch.io page |
| Archives | `Stylized Nature MegaKit[Standard].zip` 99 MB; `[Pro].zip` 172 MB; `[Source].zip` 684 MB | [V] itch.io |
| Download host | itch.io (`quaternius.itch.io/stylized-nature-megakit`, name-your-own-price). quaternius.com's Download button is a JS `#inline` popup with no static href. Godot Asset Store mirrors **Standard 1.0** as a free 104.09 MB download (updated 9 Jun 2026). OpenGameArt has a page (403 to fetch) | [V] |
| Direct scriptable URL? | **No stable public direct-archive URL.** itch.io free downloads go through the purchase page ("No thanks, just take me to the downloads"), which issues short-lived signed URLs. A script would have to replicate that flow, or the file has to be fetched once by a human. The Godot Asset Store download may be a direct link, [U] | [V]/[I] |
| Formats | FBX, OBJ, glTF (+ .blend in Source) | [V] |
| Content | 40 trees, 35 plants and flowers, 27 rocks, plus grass and bushes (116 models); leaves swappable among 7 varieties | [V] |
| Texture approach | "All models are textured" with RGBA textures. Only leaves and flowers use alpha (cutout); bark has colour plus normal. Some crowns ship as BLEND and some bark as MASK, so materials need normalising. A wind weight is painted into `COLOR_0` | [V] product page; details [S] from third-party pipelines |
| Poly counts | Not published. One third-party pipeline measured a `twistedtree` family file at 48,491 tris (several variants in one file) and a petal at 159 tris, then capped trees at 15k tris with LOD1 at 40% | [S] |
| Texture sizes | Not published. Third-party pipelines down-sample to 1024 (bark/colour/normal) and 512 (leaves) | [S] |

### Licence for a public repo / APK
CC0 means raw files **may be committed to a public GitHub repo and redistributed in an APK** with no attribution required (a credit is polite). This applies to all tiers, because the paid tiers are also CC0, so even Pro/Source files could legally be committed. [V]

### Technical fit
- glTF is native to Three.js. The work is: normalise leaf materials to alphaTest plus double-sided, generate mipmaps with alpha-coverage preservation (distant leaf loss and shimmer was reported), compress to KTX2, build instanced LODs and impostors, and write our own wind shader (the Source tier's shaders are Unity/Unreal/Godot only).
- The style is "stylized semi-realistic", with rounded crowns and textured bark. That fits "rounded, detailed vegetation silhouettes" and avoids flat low-poly.
- Alpha-cutout leaves are the main mobile cost (overdraw). Third-party reports flag them as the expensive part.
- Gaps for Mata Nui: no tropical or volcanic-specific set in Standard (palms missing from Standard per a third-party note); no lava, no desert cacti confirmed; no BIONICLE-specific flora.

**Verdict: usable now (Standard, free, CC0). Pro at $9.99 is a cheap, legal upgrade that adds the full model set, including palms. This is the best licensing fit of all items.**

---

## 4. GitHub technical references (all three: MIT, cloned and read)

### 4a. ZyFou/ProceduralTerrains ("Terrain Studio" 2.0.0; npm library `procedural-terrains` 2.1.0)
- **Licence:** MIT, (c) 2026 ZyFou (root `LICENSE` and `packages/procedural-terrains/package.json` `"license": "MIT"`). The **Blender extension is GPL-3.0-or-later** (`blender_manifest.toml`). PBR textures are 22 CC0 Poly Haven scans (`public/textures/terrain/pbr/ATTRIBUTION.md`). [V]
- **Stack:** studio = React 18 + Vite + Tailwind + Electron; **engine `src/engine/` is framework-agnostic**; the npm runtime has **no React dependency**, `three ~0.185.1` peer, plus `fflate`. Requires WebGL2. [V]
- **Techniques:**
  - GPU-evaluated layered noise compiled to GLSL ("Noise Stack")
  - chunked board with per-chunk LOD and skirts
  - infinite streaming with clipmaps
  - per-fragment finite-difference normals
  - world-anchored triplanar PBR with distance-based detail-to-macro scale transition (relevant to distance-dependent material detail)
  - biome/splat painting
  - several water modes (Legacy / Realistic / Volumetric / Cinematic / Stylized-Diorama): depth absorption, shoreline foam, caustics
  - volumetric raymarched clouds with reduced-resolution passes
  - GPU tier detection and auto quality
  - staggered shader compilation
  - [V]
- **Heightmap import:** the studio imports PNG/JPEG/WebP height maps (`ImportMapsContent.jsx`) and real-world Terrarium tiles. [V] Browser image decoding of a PNG is normally 8 bits per channel, so a 16-bit heightmap would probably be quantised. [I]
- **Exports:** GLB/GLTF/OBJ meshes (with skirts), baked colour/normal/height/biome-splat/collision maps, a 16-bit raw heightmap (`uint16-normalized`), water depth/shore/foam masks, and presets for Unity, Unreal, Godot Terrain3D, Blender and Three.js. [V]
- **Fit:**
  - Its terrain runtime *replaces* the terrain system and generates height procedurally, so it conflicts with "preserve existing streaming/LOD/heightfield".
  - The built-in shaders ignore scene lights and tone mapping.
  - The peer is three 0.185 versus our 0.170.
  - Its float/half-float render targets (`EXT_color_buffer_float`, `OES_texture_float_linear`) need capability checks on Mali (Tab S9 FE).
  - **Reusable:** shader ideas and code (triplanar plus distance detail fade, splat blending, stylized water, shoreline foam) read as MIT references, and the studio as an *offline tool* to bake splat/colour masks from an imported Mata Nui heightmap.
  - Do not adopt the runtime wholesale.
  - Its own perf doc targets desktop ANGLE shader-compile stalls, not mobile.

### 4b. cortiz2894/stylized-components
- **Licence:** MIT, (c) 2026 Christian Ortiz. The README adds that a credit plus a link "is required by the license". The MIT notice must be kept in any copied source. [V]
- **Stack:** Next.js 16 + **React Three Fiber 9 + drei + @react-three/postprocessing**, three ^0.182, Leva, GSAP. [V]
- **Techniques:**
  - **GrassField**: instanced blades and cross-billboard flowers, area-weighted scatter over a ground mesh; a shared `groundDirt()` world-XZ mask used by ground, blades and flowers so the grass thins into dirt (this is the "terrain and vegetation colour synchronisation" idea); rock trampling via world-space spheres; back-light translucency; **one shadow sample per blade**; `customDepthMaterial` for wind-correct flower shadows; season presets.
  - **WaterFloor**: Voronoi F1-minus-smoothF1 cel water, ripple rings, seabed parallax layer, screen-space depth intersection line, ping-pong PDE wave sim, sparkle particles.
  - **Post filters**: anisotropic Kuwahara (painterly), watercolor, outline, god rays.
  - [V]
- **Plain three.js reuse:** the shaders are injected via `onBeforeCompile` into stock Three materials (`MeshLambertMaterial` etc.), so the GLSL in `grassField/shaders/*.ts` and `materials/*.ts` (~1,000 lines) ports to plain three with modest work. The React/R3F wrappers (`useFrame`, Leva, stores) must be rewritten. [V] Shader chunk names may differ slightly between 0.182 and our 0.170. [I]
- **Mobile caution:** the depth pre-pass, PDE sim and Kuwahara pass are full-screen or extra passes and expensive on mobile. Grass and ground-mask ideas are the most valuable part. [I]
- **Asset caveat:** the bundled `public/assets/grass-scene.glb` (39 meshes, ~32k tris, material name `2237f4d6...` typical of a Sketchfab download) and `dragon-balls-model.glb` have **no stated provenance or licence**. Do not reuse those files; use the code only. [V]/[I]

### 4c. boona13/threejs-grass-water-shaders
- **Licence:** MIT, (c) 2026 boona13; "attribution appreciated but not required". [V]
- **Stack:** **plain three.js**, `three ^0.170.0` (**same as our game**), TypeScript, Vite, lil-gui for the demo only. No React. [V]
- **Grass:** `GrassField` is one `InstancedMesh` with a `ShaderMaterial` (GLSL3). [V]
  - Wang-hash lattice wind plus gust octave.
  - Tip-weighted bend damped by camera distance.
  - Player push field.
  - Slope culling from an R32F heightmap (stochastic thinning between 0.28 and 0.65 slope).
  - Grow-in.
  - Three-light shading plus shadow-map receive.
  - ~30k blades over 44x44 m at ~24 tris per tuft.
  - README suggests a second cheaper far-LOD InstancedMesh.
- **Water:** `WaterPlane` uses a `ShaderMaterial` (GLSL1). [V]
  - 4-octave animated normals from a procedural noise LUT (RGBA8).
  - Schlick-Fresnel sky-gradient reflection.
  - Up to 32 ripples and 48 foam-intersection rings, looped per fragment.
  - Painted float mask for pond/river shapes with a noisy soft shoreline.
  - Blinn-Phong spec, shadow receive.
- **Directly reusable:** yes, as drop-in modules. It is the closest match to our stack. [V]
- **Mobile caveats:** [V] code / [I] impact
  - Height and mask textures are `FloatType` with `LinearFilter`, which needs `OES_texture_float_linear`. That extension is commonly absent on Mali GPUs (Tab S9 FE: Mali-G68), so switch to `HalfFloatType` or RGBA8-packed height.
  - `frustumCulled = false` on the single grass and water meshes, so grass must be chunked for culling.
  - The 32 + 48 iteration per-fragment loops in the water should be reduced on mobile.
  - Shadow sampling per blade fragment is costly. Consider the per-blade shadow trick from 4b.

---

## Summary verdicts
| Item | Verdict | Why |
|---|---|---|
| YASTG (terrain) | Not usable now; only after purchase ($9.99 [S]) **if** its docs confirm heightmap import and texture/mask export | It generates its own landforms; heightmap import, exports, scripting and licence are unverifiable (403) |
| So Stylized MEGA PACK | Usable after purchase ($69, per seat) but not in the public repo | Standard Unity EULA forbids redistributing source files; URP Shader Graph look must be rebuilt in GLSL; rocks have no UVs |
| Quaternius Stylized Nature MegaKit | **Usable now** (Standard free); Pro $9.99 recommended | CC0, glTF native, may be committed publicly and shipped in the APK |
| ZyFou/ProceduralTerrains | Usable now as MIT reference and offline bake tool, not as runtime | Replaces terrain system; three 0.185 peer; float RT needs |
| cortiz2894/stylized-components | Usable now as MIT code reference (port from R3F); keep credit | R3F/Next coupling; bundled GLBs of unknown licence; heavy post passes |
| boona13/threejs-grass-water-shaders | **Usable now**, most direct fit | Plain three 0.170, MIT; needs mobile hardening (float-linear textures, culling, loop counts) |

## Facts that could not be verified
1. Everything about YASTG terrain's heightmap import, export formats (16-bit heightmap, splatmap, GLB/FBX chunks, LOD, collision, vertex colours, baked textures), Python/operator API, headless support and licence (Superhive 403; no mirrors). Seller, price ($9.99), Blender versions and GN-modifier design come only from search snippets.
2. Whether YASTG terrain can use an existing heightmap or arbitrary mesh as its base. This is the deciding question for Mata Nui.
3. Price, exports and Python API of the ZEG "Stylized Landscape Generator" (the user's first link).
4. So Stylized pack: actual file formats inside the .unitypackage (FBX assumed), per-asset tri counts beyond "~5k trees, 26k max", texture sizes per asset, exact shader feature list. Content and tech details come from an aggregator copy, not the store page, whose description sections did not render.
5. Why the So Stylized pack is classed as an "Extension Asset" (per seat), and whether that is intentional.
6. Quaternius: exact model count per tier (81 vs ~68 in Standard), official poly counts and source texture resolutions, and whether the Godot Asset Store download is a stable unauthenticated direct URL.
7. Whether browser decoding in ProceduralTerrains keeps 16-bit precision for imported PNG heightmaps (inferred 8-bit).
8. No mobile (S24 / Tab S9 FE) performance data exists for any of these; every performance claim above is a desktop claim by the authors or my inference.
