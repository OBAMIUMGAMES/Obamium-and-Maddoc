# Stylized terrain texturing — how painterly open worlds avoid tiling (research, 2026-12-20)

Purpose: the reference for the Mata Nui ground shader's look pass. Simple, painted, coherent ground, with no visible
tiling, that does not look simplistic, on a Mali-G68-class phone in WebGL 2.

## What is confirmed about Genshin Impact

Most of what follows is general practice. The Genshin-specific claims are limited to these.

- **Unite 2020 slides (miHoYo).** "PBR based stylized rendering": light and shadow kept uniform; fresh, bright, clean
  and anime-like rather than dirty, noisy and dark; mobile is the primary platform. Real-time time of day; ambient
  light as 3-band SH; 800 m render distance.
- **"Gradient Tint Rock" (patch 4.4, PlayStation Blog).** Mountains and rocks get a gradient tint that runs from cyan
  and green to tan, driven by altitude, distance, rock texture and mountain structure. Peaks and leafy areas turn dark
  cyan or green; low barren trails turn tan. Mobile has a simplified version. This is a low-frequency colour field
  over the albedo.
- **Inferred, not confirmed:**
  - grass blades take the ground's colour;
  - cliffs are rock meshes, not terrain;
  - albedo is low-detail and hand-painted;
  - colour is set per region.

  This is standard practice in stylized UE work (80.lv: runtime virtual texturing so "grass colour = terrain colour").

**Breath of the Wild** (GDC 2017, Famitsu report): "clean but rich", with more information density than Wind Waker.
The report gives no terrain-shader specifics.

## Techniques ranked by benefit / cost on mobile

1. **Macro colour/variation map.** World-space, low resolution, multiplied into the albedo. **1 sample.**
   - RGB: the painted biome tint and value drift. A: low-frequency noise.
   - The biggest win.
2. **Height-blended transitions.** Height in the albedo's alpha. **0 extra samples.**
   - Formula: `ma = max(h1+w1, h2+w2) - d; b_i = max(h_i+w_i-ma, 0)`, with d ≈ 0.1–0.2.
   - Perturb the weights with the macro noise first, so the edges look painted.
3. **Only the top two layers per pixel**, from a texture array. The sample cost stays flat however many grounds
   exist (Terrain3D's index-map design).
4. **Virtual offsets (Inigo Quilez, technique 3).** **2 samples per layer.**
   - The variation index comes from the macro noise.
   - Use `textureGrad` with the derivatives of the unmodified UV, so mip selection does not seam.
   - The best anti-tiling for the cost.
5. **Distance fade toward the macro colour.** **0 samples.** Past 40–80 m the detail fades into the macro colour. This
   removes the most visible repetition, the far one.
6. **Slope-gated rock.** Above roughly 35–45°: biplanar (2) or triplanar (3), on steep pixels only. Big cliffs are
   better as rock meshes.
7. **Hex tiling (Mikkelsen) / stochastic texturing.** 3 samples per map. Excellent, but too dear for every layer. Use
   it on the dominant layer only, if technique 4 still repeats.
8. **Texture bombing.** 4 samples. Aliases far away. Worse value than technique 4.
9. **Two-scale detail blend.** 2× samples. Not worth it once 1 and 5 are in.

## Art direction rules

- **Albedo:** large shapes, a narrow value range (about 0.25–0.7), little high-frequency noise. Detail comes from the
  macro map, the height blend and the light, not from the picture.
- **Saturation:** modest per material. Hue lives in the macro and biome tint, so the ground, the grass blades and the
  far hills share one colour source.
- **Altitude / distance gradient** in the Gradient Tint Rock style, pure math with no samples:
  - cool cyan-green high and far;
  - warm tan low.
- **Lighting:**
  - wrap / half-Lambert diffuse with a soft ramp;
  - hemisphere sky/ground ambient with a sky tint in shadow;
  - fog that matches the sky;
  - no per-layer normal maps (at most one shared, weak detail normal).

## Recommended shader recipe (WebGL 2, Mali-G68 class)

| Step | Samples |
|---|---|
| Weights from vertex attributes, or from 2 splat maps | 0, or 2 |
| Macro RGBA | 1 |
| Top-2 layers, technique 4, albedo + height in A | 4 |
| Optional shared detail normal | 1 |
| Biplanar rock, steep pixels only | +2 |

Typical total: 5–8 samples; worst case 10.

Order in the shader:
1. perturb the weights with macro noise;
2. height blend;
3. multiply by the macro tint;
4. fade toward the macro colour with distance;
5. apply the altitude/distance gradient;
6. wrap lighting with hemisphere ambient;
7. fog.

## Sources read

- Genshin Unite 2020 slides: https://www.docswell.com/s/UnityJapan/KWRPQ5-210617-unity-dojo20211mihoyozhenzhongyi
- Gradient Tint Rock / Global Far Fog (PlayStation Blog): https://blog.playstation.com/?p=388276
- https://nugglet.github.io/posts/2022/12/console_graphics_rendering_pipeline_genshin_impact
- https://iquilezles.org/articles/texturerepetition/
- https://www.gamedeveloper.com/programming/advanced-terrain-texture-splatting
- https://terrain3d.readthedocs.io/en/stable/docs/shader_design.html
- https://github.com/mmikk/hextile-demo (JCGT 2022 paper)
- https://unity.com/blog/engine-platform/procedural-stochastic-texturing-in-unity
- https://80.lv/articles/breakdown-making-3d-landscape-look-like-painting
- https://80.lv/articles/how-to-create-grasslands-trees-and-mountains-for-a-nature-environment
- BotW GDC 2017 (Famitsu): https://www.famitsu.com/news/201703/02128158.html
