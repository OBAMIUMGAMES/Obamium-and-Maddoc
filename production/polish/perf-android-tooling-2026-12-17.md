# Android performance tooling research (Godot 4.7 API facts + owner measurement runbook)

Date: 2026-12-17. Scope: MATA NUI REBORN, Godot 4.7.2, Forward Mobile on Galaxy Tab S9 FE (Mali-G68) and Galaxy S24 (Xclipse 940).
Method: Godot facts were read from the 4.7 branch of the class-reference XML, the stable docs (.rst sources), and the 4.7 branch C++ sources (raw.githubusercontent.com/godotengine/godot/4.7/...). The 4.7 branch HEAD can be slightly newer than the 4.7.2 tag, so treat line numbers as approximate. Android and Arm tool facts were read from the vendors' own pages where the proxy allowed it. Anything not confirmed from a fetched page is marked **UNVERIFIED**. Source tags like [S3] resolve to URLs in the "Sources" section at the end. No FPS numbers are claimed here.

## 0. Findings the lead can act on first

1. **GPU ms is available on Forward Mobile (Vulkan), but NOT on Compatibility on Android.** The GL path only issues `glQueryCounter(GL_TIMESTAMP)` when `is_gles_over_gl()` (desktop GL). On Android GLES it never runs, so `viewport_get_measured_render_time_gpu` should read 0 there (inference from code; CPU time still works). [S18][S19][S20]
2. **FSR1 and FSR2 do not exist on Forward Mobile or Compatibility.** Only bilinear and nearest work. Forward Mobile's `_render_buffers_can_be_storage()` returns false, and the FSR1 object is only created when storage buffers are usable. FSR2 lives only in the Forward+ code path. So "3D scale + bilinear" is the one resolution lever. [S5][S9][S10][S16][S17][S22]
3. **`get_viewport().get_texture().get_size()` is size x stretch scale for the root viewport.** The source multiplies `vp->size` by `get_stretch_transform().get_scale()` and ceils it. That explains the 4148x2592 telemetry bug. Use `Window.size` / `DisplayServer.window_get_size()` for real pixels, and multiply by `scaling_3d_scale` for the real 3D buffer. [S14][S15]
4. **Primitive counts include shadow passes and the depth prepass.** The official monitor text says the number is "always higher than the actual number of vertices" because of those passes. A 4-split directional shadow draws a large object five times (four splits plus the main pass). [S1][S11]
5. **Depth prepass is on by default only in Forward+ and Compatibility, not Mobile.** Automatic instancing is also Forward+-only ("not Mobile or Compatibility"). On Mobile, overdraw of an expensive opaque fragment shader is not removed by a prepass, and repeated meshes need MultiMesh to be cheap. [S8]
6. **Release builds zero `MEMORY_STATIC` and `MEMORY_STATIC_MAX`.** Show "n/a", not "0.0 MiB". The RENDER_* memory and draw monitors are not marked debug-only in the docs, but I could not verify the texture/buffer/video-memory values on a release Android export. First device run should log them and check for non-zero. [S1][S2]
7. **Best low-effort external truth for the owner:** `adb shell dumpsys SurfaceFlinger --timestats` (Google's own recommended way to get average, P90 and P99 FPS for a game) plus the in-game overlay once it reports real resolution and GPU ms. [B5]
8. **AGI will probably not work on either device.** Neither the Tab S9 FE (Mali-G68) nor the S24 (Xclipse 940) is on AGI's supported list, which tops out at Galaxy S21 / Note 20 era phones. Google now points to Android Performance Analyzer (APA) for system profiling. [B1][B2]
9. **Mali Offline Compiler (malioc) is the best effort-to-value tool for the lead and needs no device.** It is free inside Arm Performance Studio and lists Mali-G68. It tells you which unit (arithmetic, load/store, varying, texture) bounds a shader. The open problem is getting Godot's generated GLSL or SPIR-V out (section B4). [B11][B12]

---

## PART A. Godot 4.7 API facts for instrumentation

### A1. Performance monitors, RenderingServer info, memory

| Monitor / call | Release Android export | Notes |
|---|---|---|
| `Performance.TIME_FPS`, `TIME_PROCESS`, `TIME_PHYSICS_PROCESS` | Not flagged as debug-only in the docs | Updated about once per second for some monitors ("delay of up to 1 second") [S1] |
| `MEMORY_STATIC`, `MEMORY_STATIC_MAX` | **Always 0** ("Not available in release builds") | Class text. Display "n/a". [S1][S3] |
| `OBJECT_COUNT`, `OBJECT_NODE_COUNT`, `OBJECT_RESOURCE_COUNT` | Not flagged | `OBJECT_ORPHAN_NODE_COUNT` is explicitly debug-only [S1] |
| `RENDER_TOTAL_DRAW_CALLS_IN_FRAME`, `RENDER_TOTAL_PRIMITIVES_IN_FRAME`, `RENDER_TOTAL_OBJECTS_IN_FRAME` | Not flagged. The owner's overlay shows non-zero draws/primitives from a device build, which is consistent (I did not confirm that build was a release export: UNVERIFIED) | Objects "doesn't include culled objects". Primitives "due to the depth prepass and shadow passes ... always higher than the actual number of vertices". Only 3D is counted by some of these values. Not available until 2 frames have rendered. [S1][S2] |
| `RENDER_TEXTURE_MEM_USED`, `RENDER_BUFFER_MEM_USED`, `RENDER_VIDEO_MEM_USED` (same as `RenderingServer.get_rendering_info(RENDERING_INFO_*)`) | Not flagged as debug-only. **UNVERIFIED on release Android**: the RD implementation returns cached counters (`texture_mem_cache`, `buffer_mem_cache`, `total_mem_cache`) and I did not trace whether they are maintained in release | VIDEO_MEM is "always greater than" texture + buffer on Forward+/Mobile (misc data), but **equals** texture + buffer on Compatibility [S2][S23]. Plan to log all three on the first device run and flag zeros. |
| `PIPELINE_COMPILATIONS_{CANVAS,MESH,SURFACE,DRAW,SPECIALIZATION}` | Not flagged | DRAW and SURFACE compilations "show up as stutters"; cheap to log per scene to rule out first-visit shader hitches inside the P95 numbers. Pipeline cache on disk is on by default (`rendering/rendering_device/pipeline_cache/enable`). [S2][S5] |
| `RenderingServer.viewport_get_render_info(viewport, type, info)` | Same family as above | Splits statistics by render-pass type, which lets you separate shadow-pass counts from the visible pass. Check the `ViewportRenderInfoType` enum in [S2] for the exact type names. |
| `RenderingServer.get_video_adapter_name()/vendor()/api_version()` | Available | Use these to log the GPU on Android. `OS.get_video_adapter_driver_info()` returns an **empty array on Android** (only Linux/BSD/Windows). [S2][S4] |
| `OS.get_memory_info()` | Documented fields: `physical`, `free`, `available`, `stack` (bytes; each may be -1 if unknown) | System-wide physical memory figures, not the app's own footprint. Which fields Android fills in is UNVERIFIED. For the app's real footprint use `adb shell dumpsys meminfo <package>` (standard adb command, UNVERIFIED here, not fetched). [S4] |

Telemetry limitation to display honestly: for Forward Mobile on a release export, report draw calls, primitives, objects and (once verified) texture/buffer/video memory; do not show static memory.

### A2. GPU frame time (`viewport_set_measure_render_time`)

API contract [S2]:
- `RenderingServer.viewport_set_measure_render_time(viewport_rid, true)` enables it per viewport (RID from `Viewport.get_viewport_rid()`).
- `viewport_get_measured_render_time_cpu(vp)` is render CPU time in ms for the last frame. It only covers rendering work, not `_process`. For a full CPU figure, sum all viewports and add `RenderingServer.get_frame_setup_time_cpu()` (which needs no enabling).
- `viewport_get_measured_render_time_gpu(vp)` is GPU ms for the last frame. "To get a complete readout of GPU time ... sum the render times of all viewports that are drawn every frame." Both return 0.0 unless enabled.
- Doc caveat: when the GPU is lightly loaded (for example under an FPS cap) the GPU drops its power state, so measured GPU time can go up. Benchmark with the cap off and expect this to matter on thermally managed mobile SoCs.

Implementation per renderer (from the 4.7 source):
- **Forward Mobile (Vulkan, RenderingDevice):** the viewport code calls `capture_timestamp("vp_begin…")` and `capture_timestamp("vp_end…")`, which become `vkCmdWriteTimestamp(BOTTOM_OF_PIPE)` with results scaled by `timestampPeriod`. Godot has no explicit capability gate around this in the Vulkan driver (no check of `timestampValidBits`), so support relies on the driver. [S19][S20]
  - Mali-G68 / Xclipse 940 support for timestamp queries: **UNVERIFIED**. If `gpu_ms` reads about 0 or looks random while FPS is low, treat it as unsupported rather than as a fast GPU.
  - On tile-based GPUs the begin/end timestamps bracket the whole viewport's work, which includes the shadow passes and the post/2D passes. Use it as a total, then attribute by A/B toggles. (Inference; I found no Arm/Godot statement about how timestamps map to tiler stages.)
- **Compatibility (GLES3 on Android):** `Utilities::capture_timestamp` only calls `glQueryCounter(..., GL_TIMESTAMP)` inside `if (RasterizerUtilGLES3::is_gles_over_gl())`, and the read-back loop has the same guard. On Android (GLES, not GL) no GPU timestamps are written, so GPU ms will not be measurable. CPU time uses `OS::get_ticks_usec()` and works. [S18]
  - I did not look for an alternative `EXT_disjoint_timer_query` path; none appeared in the file. Therefore for Compatibility use external tools (section B) for GPU time.

### A3. 3D resolution scaling, stretch, HUD sharpness

Mode support [S2][S5][S9][S10]:

| Mode | Forward+ | Forward Mobile | Compatibility |
|---|---|---|---|
| Bilinear (scale < 1 undersample, > 1 supersample) | yes | yes | yes |
| Nearest (new in 4.x, "no additional rendering cost") | yes | yes (post-process path shared) | yes |
| FSR 1.0 (`scaling_3d_mode = FSR`) | yes | **no** (falls back to bilinear per ProjectSettings note) | **no** (source warns and uses bilinear) |
| FSR 2.2 | yes | **no** | **no** |
| MetalFX spatial/temporal | no | no | no (Metal driver only: macOS/iOS) |

Evidence:
- ProjectSettings `rendering/scaling_3d/mode`: "FSR is only effective when using the Forward+ rendering method, not Mobile or Compatibility. If using an incompatible rendering method, FSR will fall back to bilinear scaling." The stable resolution-scaling tutorial repeats "Only available when using the Forward+ renderer" for both FSR1 and FSR2. The renderer comparison table lists FSR2 and TAA as unsupported in Mobile and Compatibility. [S5][S9][S10]
- Source: `RenderForwardMobile::_render_buffers_can_be_storage()` returns `false` ("Doesn't support storage"), and `fsr = memnew(FSR)` only runs `if (can_use_storage)`. A source comment in the Mobile post-process path says "we don't support FSR in our mobile renderer right now". `ensure_fsr2` exists only in `RenderForwardClustered`. The GLES3 buffers code warns "The Compatibility rendering method only supports bilinear and nearest-neighbor scaling. Falling back to bilinear scaling." [S16][S17][S18][S22]
- No Android-specific scaling caveat appears in the pages I read. Anything beyond "FSR is not available" is UNVERIFIED.

Practical mechanics:
- `scaling_3d_scale` is clamped to 0.1..2.0 in `Viewport::set_scaling_3d_scale`. Values above 1.0 are bilinear supersampling only. [S14][S3]
- With scale below 1.0, Forward+/Mobile apply an automatic texture mipmap bias `log2(scale) + texture_mipmap_bias`. This does not apply in Compatibility (mipmap bias is "always treated as 0.0"). [S3][S5]
- On Mobile, scaling disables the "blit subpass" optimisation (source comment "can't do blit subpass because we're scaling"), so the tonemap/post step becomes a separate full-screen pass. At scale 1.0 the post step can be merged into the main render pass on a tiler; at scale below 1.0 it cannot. The extra pass is cheap at low resolutions, but do not expect scale 0.9 to be free. (Reading of source comments; the cost is not measured.) [S17]
- FSR "should be used where possible" per the class text, but this only applies where FSR exists; on Mobile it silently becomes bilinear. [S3]

Stretch and ViewportTexture size [S12][S14][S15]:
- With `canvas_items` stretch, `Window::_update_viewport_size` sets `final_size = screen_size` (the real pixel size) and `final_size_override = viewport_size / content_scale_factor` (the 2D base-size space). The root viewport's real buffer is therefore window pixels (your probe: 2304x1440), and 2D coordinates live in the override space (about 1280x800 for base 1280x720 + `expand` at that aspect).
- `ViewportTexture::get_size()` for a non-SubViewport returns `ceil(vp->size * stretch_transform.scale)`. With `vp->size` = 2304x1440 and stretch scale 1.8, that is 4148x2592. So the number is "real size multiplied by the 2D stretch factor", not a render-buffer size. It is a documented-by-code quirk, not a rendering resolution.
- Correct figures: real 3D buffer = `Vector2(get_window().size) * get_viewport().scaling_3d_scale` (or `DisplayServer.window_get_size()` for the real pixels; equal to the root viewport under `expand` because there are no margins; with letterboxing aspect modes `screen_size` can be smaller than the window). Log `get_viewport().get_visible_rect().size` separately as the 2D layout size.
- For a target megapixel count, `scale = sqrt(target_px / (w * h))`. Example: 0.66 MP at 2304x1440 needs scale 0.446 (the earlier test, computed from 4148x2592, produced about 0.20 MP, as the lead found). 0.5 scale is 0.83 MP.
- **HUD stays sharp** because 3D scaling only changes the 3D render buffer; 2D (canvas) is drawn at the full target size afterwards. Docs: canvas_items "everything is rendered directly at the target resolution. 3D is unaffected", and the multiple-resolutions tutorial says resolution scaling lets you "render 3D at a lower resolution than 2D elements (without needing separate viewports) ... works with any stretch mode and stretch aspect combination". The resolution-scaling tutorial notes there is no 2D scaling except via the `viewport` stretch mode, which blurs the HUD too. So keep `canvas_items` + `scaling_3d_scale`, and never lower the window/stretch to save pixels. The HUD must live on the root viewport (CanvasLayer / Control), not inside a reduced-size SubViewport. [S9][S12][S5]

### A4. Shadows: settings and cost notes

Project settings (4.7 ProjectSettings class text) [S5]:

| Setting | Default | Mobile override default | Cost note from docs |
|---|---|---|---|
| `rendering/lights_and_shadows/directional_shadow/size` | 4096 | `.mobile` 2048 ("due to performance concerns or driver support") | "Higher values will result in sharper shadows, at the cost of performance"; rounded up to power of 2 |
| `.../directional_shadow/soft_shadow_filter_quality` | 2 (Soft Low) | `.mobile` 0 (Hard) | "Higher quality settings use more samples ... and are thus slower" |
| `.../directional_shadow/16_bits` | true | | 16-bit shadow depth "can lead to performance improvements on some devices"; may give acne |
| `.../positional_shadow/atlas_size` | 4096 | `.mobile` 2048 | |

DirectionalLight3D (class text) [S7]: `directional_shadow_mode` default is 4 splits ("This is the slowest directional shadow mode"; Orthogonal is "the fastest"; 2 splits is a compromise). `directional_shadow_max_distance` default 100 m: increasing it lowers detail and performance "since more objects need to be included in the directional shadow rendering". `directional_shadow_blend_splits` has a "moderate performance cost" (default false). Splits default 0.1 / 0.2 / 0.5.

Lights-and-shadows tutorial [S11]:
- "When shadows are enabled for DirectionalLight3D, the default shadow mode is PSSM with 4 splits. ... an object ... large enough to appear in all four splits ... will be rendered five times in total."
- "Always make sure to set a shadow Max Distance according to what the scene needs ... fewer objects will need to be included in shadow rendering."
- "Shadow map size ... kept at its default value of 4096 or decreased to 2048 for low-end GPUs."
- Mobile renderer limit: 8 OmniLights + 8 SpotLights per mesh (the page states this limit for Mobile).
- Optimization page: "Realtime lighting, shadows (especially multiple lights), and global illumination are especially expensive. They may simply be too much for lower power mobile devices"; suggested balance is DirectionalLight3D dynamic, with baked light for the rest. [S8]

What matters for this project: shadow-map rendering cost is independent of the 3D scale (it scales with geometry in the shadow frustum and shadow resolution), while soft-filter taps in the shading pass scale with pixels. That fits the lead's "resolution-independent ~37 ms" term, but it is a hypothesis: the lead should read the actual `project.godot` values and the light's split mode and max distance, then toggle them one at a time for diagnosis only (quality-preserving shipping changes can then follow, such as a tighter max distance matched to what is visible, fewer splits where the look holds, or terrain-specific caster culling).

### A5. MSAA vs scaling on tilers, VRAM compression, mipmaps

- Class text: MSAA is "significantly cheaper" than supersampling but "only smooths the edges of polygons"; 2x moderate, 4x high, 8x very high impact. Default is disabled. [S2][S3][S5]
- Antialiasing tutorial: "When targeting low-end platforms such as mobile or integrated graphics, FXAA is ... but higher MSAA levels are unlikely to run smoothly on mobile GPUs." MSAA 3D in Compatibility has no alpha-to-coverage; MSAA 2D unsupported in Compatibility. MSAA does not work well with alpha-scissor materials (foliage). [S10][S13]
- Tile-based-GPU nuance (MSAA resolved in tile memory is comparatively cheap): this is common Arm guidance but **UNVERIFIED in the pages I fetched**. The Mobile renderer source relies on the render pass's automatic resolve ("if MSAA is used we should get an automatic resolve of the color buffer here"), consistent with that design. [S17]
- Action for the lead: read `rendering/anti_aliasing/quality/msaa_3d` in the exported `project.godot`. If MSAA 2x/4x is on at 2304x1440, test it off first, because tile memory and bandwidth costs multiply with samples.
- `rendering/textures/vram_compression/import_etc2_astc` defaults to false but is described as an override: "The texture importer will always import the format the host platform needs". Whether the Android export preset forces ETC2/ASTC textures on is **UNVERIFIED** here (see the importing-images page in S24). Verify in the exported PCK/build log that 3D textures are VRAM-compressed, since uncompressed RGBA8 costs about 4x to 8x the memory and sampling bandwidth of ASTC/ETC2. Do not just assume. Use `RENDER_TEXTURE_MEM_USED` before/after to see the effect (once confirmed to work in release). [S5]
- Mipmaps: 3D textures need generated mipmaps or minification samples the full-resolution mip, which hurts bandwidth and shimmer. This is standard practice; **UNVERIFIED in this session** (S24). `rendering/textures/default_filters/anisotropic_filtering_level` default 2 (4x) only applies to materials/shader samplers that opt in; anisotropic filtering costs texture-unit time, so check which terrain/foliage samplers use `filter_linear_mipmap_anisotropic`. [S5]

### A6. Godot Android export: display size, refresh rate, surface size

From `platform/android/display_server_android.cpp` (4.7) and class text [S6][S21][S5]:
- `DisplayServer.screen_get_size()` on Android returns `OS_Android::get_display_size()`, which is filled from the Java side (display metrics). `screen_get_usable_rect()` is the same rectangle (no cutout/system-bar subtraction there; safe area is a separate `get_display_safe_area()` / cutouts API). 
- `DisplayServer.screen_get_refresh_rate()` calls the Java `get_screen_refresh_rate(fallback)` and returns a fallback constant if the Java wrapper is missing. The class doc says it returns -1 on failure and is implemented on Android. Expect 60 / 90 / 120 depending on the display mode; which mode the tablet runs in is UNVERIFIED.
- `screen_get_scale()` on Android is `min(scaled_density, width / DEFAULT_WINDOW_WIDTH, height / DEFAULT_WINDOW_HEIGHT)`, so it is not a plain density figure. `screen_get_dpi()` returns one of six generalized densities (ldpi 120 ... xxxhdpi 640). Do not derive render resolution from either.
- `display/window/size/window_width_override` / `window_height_override` are "ignored on iOS, Android, and Web". `viewport_width/height` are only the stretch reference size. `display/window/handheld/orientation` picks orientation; for portrait it does not swap width/height. `display/window/dpi/allow_hidpi` default true (false makes the platform's low-DPI fallback "blurry or pixelated" and "can cause various window management bugs"). `display/window/size/transparent` has no effect on Android. 
- So on Android the surface size is the device display size; the only project-side levers that change the real 3D pixel count are `scaling_3d_scale`/mode and `allow_hidpi`. I found no Android setting analogous to `SurfaceHolder.setFixedSize` in the files I read (UNVERIFIED that none exists).
- **Frame pacing (Swappy) can distort FPS readings:** `display/window/frame_pacing/android/enable_frame_pacing` default true, `swappy_mode` default 2 = `auto_fps_auto_pipeline`. Class text: Swappy "will often downgrade the max FPS until it finds a value that can be maintained. That means, if your game runs between 40fps and 60fps on a 60hz screen, after some time Swappy will downgrade the max FPS so that the game renders at a perfect 30fps." If `Engine.max_fps` is 0 the cap is the screen refresh rate. At 1 to 4 FPS this has little effect, but once the game nears 30 to 60 FPS it will make FPS jump in steps (60/30/20...). Report frame-time (ms) and GPU ms, not just FPS, and consider testing with `swappy_mode = pipeline_forced_on` for diagnosis only.
- Vulkan/GLES drivers on Android: `rendering/rendering_device/driver.android` supports only `vulkan`; `rendering/gl_compatibility/driver.android` supports only `opengl3` (GLES 3.0). `rendering/rendering_device/vsync/swapchain_image_count` default 3 and `frame_queue_size` default 2 are read at startup. [S5]

### A7. `optimizing_3d_performance` points relevant to Mali tilers, transparency, overdraw [S8]

The page does **not** mention Mali, tile-based GPUs, MSAA, 3D resolution scaling, or fragment-vs-vertex cost as such (confirmed by reading it). What it says that applies:
- **Occlusion culling:** occluder nodes (`OccluderInstance3D`); depth prepass "is enabled by default in Godot when using the Forward+ or Compatibility rendering methods" (so not Mobile); "unneeded objects are still reducing performance". Project setting `rendering/occlusion_culling/use_occlusion_culling` (default false) costs CPU, and for "large open scenes" "mesh LOD and visibility ranges" help more than occlusion culling. A dense rainforest with trunks/hills may still benefit; open terrain generally does not. [S8][S5]
- **Transparency:** transparent objects render back-to-front; "use as few transparent objects as possible"; give small transparent sections their own surface with their own material. Alpha-blended or depth-prepass materials are never auto-instanced. [S8]
- **Overdraw/billboards/imposters:** stacked transparent billboards "start eating into fill rate". Worth treating foliage cards the same way. [S8]
- **LOD:** replace complex geometry with simpler versions; automatic mesh LOD on import, visibility ranges, and distance fade work "most effective when used together". [S8]
- **Instancing:** "automatic instancing ... only implemented in the Forward+ renderer, not Mobile or Compatibility". `MultiMesh` "allows the drawing of many thousands of objects at very little performance cost". [S8]
- **Shaders/animation:** skinning and morphing "can be very expensive on some platforms"; reduce animation rate for distant meshes. Vertex-wind in foliage vertex shaders is the analogous cost in this project. [S8]
- **Baking:** bake lighting for mobile; baked meshes cannot receive dynamic shadows from baked lights, so keep the DirectionalLight3D dynamic. [S8]
- **Overdraw visualisation:** `Viewport.debug_draw = DEBUG_DRAW_OVERDRAW` shows additive overdraw; note custom shaders are ignored in that mode (so displaced vertices will not show). Not a Mali-specific tool, but a fast way to see where fragments stack. `DEBUG_DRAW_LIGHTING`/`DEBUG_DRAW_UNSHADED` also help split lighting cost from albedo cost. [S3]

### A8. Suggested instrumentation sketch (untested, typed GDScript)

```gdscript
# Real resolution: do not use get_viewport().get_texture().get_size()
var win: Vector2i = DisplayServer.window_get_size()
var s3d: float = get_viewport().scaling_3d_scale
var render_px: Vector2 = Vector2(win) * s3d
var render_mp: float = render_px.x * render_px.y / 1.0e6

# GPU/CPU render time (Vulkan only; Compatibility GPU = 0 on Android)
var vp_rid: RID = get_tree().root.get_viewport_rid()
RenderingServer.viewport_set_measure_render_time(vp_rid, true)   # once
var gpu_ms: float = RenderingServer.viewport_get_measured_render_time_gpu(vp_rid)
var cpu_ms: float = RenderingServer.viewport_get_measured_render_time_cpu(vp_rid) \
        + RenderingServer.get_frame_setup_time_cpu()

# Draw statistics (3D)
var draws: int = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)
var prims: int = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)
var tex_b: int = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TEXTURE_MEM_USED)
var pso_draw: int = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_PIPELINE_COMPILATIONS_DRAW)
```

Diagnostic sweep for the fragment-vs-fixed-cost question: in a fixed camera pose (and with the thermal state noted), record GPU ms at 3D scale 1.0, 0.75, 0.5, 0.35 (bilinear). The slope of GPU ms versus megapixels is the per-pixel cost; the intercept is shadow/vertex/submission cost that scaling cannot remove. The GPU ms number avoids the vsync/Swappy quantisation that FPS has. Then toggle one thing at a time (shadows off, MSAA off, water off, foliage layer off) to attribute the slope. These are diagnostic toggles, not shipping cuts.

---

## PART B. Owner runbook: measuring on Galaxy Tab S9 FE (Mali-G68) and S24 (Xclipse 940)

### B0. Honest summary of what is realistic

- The owner has a device and a PC, not an engineering lab. Tools that need only `adb` and a USB cable are realistic. Tools that need a debuggable build, vendor GPU counters, or shader-level work are for the lead/developer.
- **Hardware split matters.** Tab S9 FE = Mali (Arm tools apply). S24 with Xclipse 940 = Samsung/AMD GPU, so **no Arm tool applies to it** (Streamline, malioc target Mali). Note that some S24 regions use a Qualcomm Adreno chip; Settings > About phone > Processor tells you which one you have (regional variants: widely known, UNVERIFIED by a fetched page).
- On non-rooted retail Samsung firmware, GPU hardware counters are the least certain part. Arm's own wording says non-rooted capture works for **debuggable** apps and non-debuggable app profiling requires a rooted device; a forum user reported only "a few memory related counters" without root. I found no Arm or Samsung page naming Mali-G68 or Exynos 1380 as verified for Streamline counters. [B15][B16][B17] Treat counters as "may not be available".
- The strongest evidence in hand is the owner's physical-device table. These tools are for explaining it, not replacing it.

### B1. Ranking (effort versus value)

| Rank | Tool | Who | Effort | Value | Works on Tab S9 FE | Works on S24 (Xclipse) |
|---|---|---|---|---|---|---|
| 1 | `adb shell dumpsys SurfaceFlinger --timestats` (avg, P90, P99 FPS) | owner | 15 min | high (independent frame-time truth) | yes (Google-documented, any device) | yes |
| 2 | In-game overlay with corrected resolution + GPU ms (A2/A3/A8) | lead builds, owner runs | build work | very high | yes (Vulkan GPU ms: UNVERIFIED on G68) | yes (UNVERIFIED) |
| 3 | Thermal logging (`dumpsys thermalservice` + ADPF headroom) | owner / lead | 15 min / small code | high (explains slowdowns after minutes) | yes (API 30+) | yes |
| 4 | Mali Offline Compiler (malioc) on shaders | lead, PC only, no device | 1-3 h | very high for fragment diagnosis | yes (targets Mali-G68) | **no** (not Mali) |
| 5 | Android Performance Analyzer (APA) system trace | owner with a guide | 1 h setup | medium-high (frame timeline, CPU/GPU freq, jank); GPU counters depend on the device | probably (validation check decides) | probably (validation check decides) |
| 6 | Perfetto UI (ui.perfetto.dev) trace | owner / lead | 30-60 min | medium | yes (Android 12+ for frame timeline) | yes |
| 7 | Arm Streamline + Performance Advisor | lead/owner together | half a day, may not work | high if counters expose; unknown on this device | **UNVERIFIED**, needs debuggable build | no |
| 8 | AGI | skip | | | **not on supported list** | **not on supported list** |
| 9 | `dumpsys gfxinfo` | skip for the game | | low for games | | |

### B2. Common setup (owner, once) [standard Android steps, UNVERIFIED by fetched page: https://developer.android.com/tools/adb]

1. On the device: Settings > About tablet/phone > Software information, tap "Build number" 7 times. Then Settings > Developer options > turn on "USB debugging".
2. On the PC: download Google "SDK Platform-Tools" (contains `adb`), unzip to a folder, open a terminal there.
3. Plug in the USB cable, accept the "Allow USB debugging?" prompt on the device, run `adb devices` and confirm the device is listed as `device`, not `unauthorized`.
4. Find the app's package name: `adb shell pm list packages | findstr <part of the name>` on Windows (`grep` on Linux/macOS).
5. Measurement hygiene for every run: same build, same scene and camera pose, battery above about 50% and not charging, screen brightness fixed, battery saver off, the same refresh-rate setting, device at room temperature at the start. Run each scene for at least 3 to 5 minutes, because thermal throttling can lower clocks after a few minutes (see B3). Repeat three times and report the median. (General practice; Google's ADPF page confirms devices "can only maintain a high level of performance for a limited amount of time before being thermally throttled" [B9].) Samsung's own game-performance services may also adjust clocks: UNVERIFIED, not researched.

### B3. Frame time with `dumpsys SurfaceFlinger --timestats` (rank 1) [B5]

Google's documented method for average FPS, P90 and P99 of a game:
1. `adb shell dumpsys SurfaceFlinger --timestats -clear -enable`
2. Play the scene for the test duration.
3. `adb shell dumpsys SurfaceFlinger --timestats -dump > timestats.txt`
4. Open the file and find the section whose `layerName` looks like `SurfaceView[<your.package>/...]`. Read `averageFPS`, `totalFrames`, and the `presentToPresent` histogram.
5. Compute P90/P99 as Google shows: accumulate histogram buckets until 90% / 99% of `totalFrames`; FPS = 1000 / that bucket's milliseconds. At 1 to 4 FPS the buckets will be 250 ms to 1000 ms wide, which is a coarse view, but the same file will show the improvement as buckets shift left.
6. `adb shell dumpsys SurfaceFlinger --timestats -disable`.

Caveats: this measures presented frames per layer (what the screen showed), including the effect of Swappy/vsync quantisation. It does not say whether the GPU or CPU is the limit. Google warns that system-wide compositor processes can show Vulkan/EGL tracks that represent system UI rendering, not your game's pipeline, so always filter by your layer name. [B5]

### B4. Mali Offline Compiler (rank 4, lead's job, PC only)

Facts:
- Part of **Arm Performance Studio**; Arm's install guide: "All features of Arm Performance Studio are available free of charge without any additional license." Runs on Windows, Linux (x86_64 only) and macOS. Download from Arm's Performance Studio downloads page (an Arm account may be required; an older Mobile Studio post said so: UNVERIFIED for today). Standalone downloads of malioc stop at version 6.4 (old Mali-400 era); 7.0+ ships only inside the suite. [B11][B13]
- It lists Mali-G68 under Valhall (Mali Offline Compiler user guide v8.6, from a search snippet; I could not open the PDF). The tool shows its own list with `malioc --list`, and `malioc --info --core <GPU>` shows supported APIs. [B12][B13]
- Inputs: OpenGL ES and Vulkan shaders (`--opengles`, `--vulkan`), plus OpenCL C kernels on Linux only. The Arm learning page example is a GLSL ES fragment shader (`malioc --core Mali-G76 shader.frag`; substitute `--core Mali-G68`). Whether it accepts a raw SPIR-V `.spv` input and how it handles specialization constants is **UNVERIFIED** (not stated in the pages I could read; check the user guide's Vulkan section). [B12]
- Output: an approximate cycle table per functional unit: Arithmetic (A), Load/Store (LS), Varying (V), Texture (T), a **Bound** column naming the limiting unit, and total/shortest/longest path cycle counts. The cycles are approximate and are a per-shader static estimate, not a frame time. [B12] Register/uniform counts exist in the full tool output but the learning page I read did not list them: UNVERIFIED.
- macOS may require a manual "allow" for the unsigned binary. [B12]

Steps (lead):
1. Install Arm Performance Studio; add the `mali_offline_compiler` folder to `PATH`; verify with `malioc --version`. [B11]
2. Get a real shader. **Godot-generated shader capture is the unresolved part**: Godot translates its shader language to GLSL and compiles it to SPIR-V internally for the Mobile renderer; I did not find a documented "dump generated GLSL/SPIR-V" switch (UNVERIFIED). Practical routes: (a) capture one frame on a desktop Vulkan run with RenderDoc and export the vertex/fragment SPIR-V of the terrain/foliage/water draw calls (the Arm suite also ships "RenderDoc for Arm GPUs" per the install guide [B11]); (b) hand-port the heaviest fragment functions into a standalone GLSL file as an approximation.
3. Run: `malioc --core Mali-G68 --vulkan terrain.frag` (or `--opengles` for GLES-style GLSL). Read the Bound column and the cycle breakdown. Compare terrain, lava, water and foliage fragment shaders to rank per-pixel cost, and compare cycle counts before and after representation changes.
4. Caveat: static cycle estimates do not include memory stalls, overdraw, MSAA or bandwidth. Use alongside the in-game GPU ms sweep (A8).

### B5. Thermal (rank 3) [B9]

APIs (lead): `PowerManager.getCurrentThermalStatus()` and `OnThermalStatusChangedListener` give NONE/LIGHT/MODERATE (some throttling, little impact) up to SEVERE/CRITICAL/EMERGENCY/SHUTDOWN (significant throttling). `getThermalHeadroom(forecastSeconds)` (Android 11 / API 30+) returns 0.0 (no throttling) to 1.0 (= `THERMAL_STATUS_SEVERE`). Rules from Google: do not call it more than once every 10 s (it returns NaN); a first value of NaN or 0 means the API is unsupported on that device; some devices return `THERMAL_STATUS_NONE` even while throttled, so prefer headroom (above 0.85 about LIGHT, above 0.95 about MODERATE, above 1.0 SEVERE or worse, per Google's heuristic). How to call this from Godot (for example `JavaClassWrapper` or a small Android plugin) is **UNVERIFIED**; I did not research it. The AGI page also lists thermal as a recorded system counter, but AGI is unlikely to run here.

Owner version (no code): before and after a 5 to 10 minute run, `adb shell dumpsys thermalservice` prints the thermal service's status and sensor temperatures (standard AOSP command, **UNVERIFIED** by a fetched page; output varies by device). Note the status and temperatures with the FPS/frame-time trend over the same run. If frame time degrades over minutes while status climbs, thermal throttling is part of the story, not only per-pixel shader cost.

### B6. Android Performance Analyzer, APA (rank 5) [B2][B3][B4][B5]

- Google's AGI quickstart states "Android Performance Analyzer is the new recommended tool for system profiling" and APA is in public beta. [B2]
- Requirements (APA quickstart): Windows 10 64-bit or higher, macOS 12+ on Apple silicon only, or 64-bit Linux; the Android SDK including Platform-Tools installed with `ANDROID_HOME` set; a "supported Android device" on Android 12+; USB cable; adb debugging. The page says "Different devices and GPUs expose different data, which might result in some trace data being unavailable." The device is validated on first connect (do not touch the device for the check). [B4]
- App advice: use a release build; for **Vulkan** games set `android:debuggable="true"` only if you want Vulkan-specific data in the trace. A Godot release export is fine for frame timeline. [B4]
- The APA page does not list devices; whether Tab S9 FE / S24 pass validation is **UNVERIFIED** (the validation check decides). [B4]

Steps:
1. Install APA from the download on https://developer.android.com/android-performance-analyzer (you must accept Google's SDK licence terms) and the Android SDK Platform-Tools; set `ANDROID_HOME`.
2. Connect the device (B2) and open APA > New Project > name and folder.
3. Click **Record Trace**, choose the device and your app, keep the default configuration, click OK; the app launches.
4. Play the test scene for the needed duration (3 to 5 minutes for thermal), click **Stop**; the trace opens.
5. For FPS/P90/P99, open the **SQL** tab and run Google's published query (it reads `actual_frame_timeline_slice` of the `/system/bin/surfaceflinger` process and outputs `average_fps`, `low_10_fps`, `low_1_fps`). The full query is on https://developer.android.com/games/optimize/framerate. [B5]
6. Look at the CPU/GPU frequency tracks, CPU scheduling, and thermal tracks if present; whether GPU counters (utilisation, bandwidth) are present is device-dependent and UNVERIFIED on these two devices.

### B7. Perfetto (rank 6) [B6][B7][B8]

- Perfetto is the engine under APA. The web UI at https://ui.perfetto.dev can record a trace over USB from Chrome (WebUSB) and also open the traces APA produces. I could not retrieve the Perfetto quickstart steps (the fetched page returned only the site navigation), so the recording procedure is **UNVERIFIED**; the docs index lists "Recording Android Traces Locally", Frame Timeline, GPU, CPU Frequency and Battery & Power pages. [B8]
- **Frame Timeline** (SurfaceFlinger module) needs Android 12 or higher. Tables: `expected_frame_timeline_slice` and `actual_frame_timeline_slice` (actual includes GPU work until hand-off to SurfaceFlinger). Jank types include AppDeadlineMissed, BufferStuffing, SurfaceFlingerGpuDeadlineMissed, DisplayHAL. The page says "SurfaceViews are currently **not supported**, but will be, in future" (the page may be older than the current feature set). Godot renders to a SurfaceView, so per-app-layer frame timeline may be empty; Google's own FPS query works at the SurfaceFlinger display-frame level instead. [B6][B5]
- **GPU data** in Perfetto: `gpu.counters`, `gpu.renderstages`, GPU frequency (`power/gpu_frequency` ftrace) and per-process GPU memory (`gpu_mem/gpu_mem_total`). GPU producers register with vendor suffixes (docs example `gpu.renderstages.mali`, `gpu.counters.adreno`); the trace config must use the exact suffixed name. Whether Samsung's Mali (Tab S9 FE) or Xclipse (S24) firmware ships a Perfetto GPU producer is **UNVERIFIED**; plan on frequency and CPU data being available, and GPU counters possibly not. [B7]

### B8. Arm Streamline + Performance Advisor (rank 7, may not work) [B10][B11][B14][B15]

- Free (see B4). The Arm learning path for Godot (updated 19 Aug 2026) covers instrumenting a Godot project with the **Arm Performance Studio Integration extension**, then viewing annotations in Streamline and charts in Performance Advisor: markers, regions, channels for threads, custom counters, custom activity maps. Prerequisites listed: an Arm-based Android device, a Godot project, familiarity with Godot and the Arm tools. It does not mention Mali Offline Compiler and gives no device list. [B10]
- Non-root capture: Arm and Samsung state Streamline supports non-rooted devices with debuggable apps: the Samsung page says the tools "help you evaluate performance on non-rooted Android devices at varying levels of detail"; Arm's guidance (via search summary) says non-debuggable apps need root. Setup in Arm's older material: install the `gator` Android app from the Streamline install, enable it, then connect Streamline. Counter coverage is the risk (B0). [B14][B15][B16]
- Streamline auto-detects the Arm GPU and picks a counter template. Whether Mali-G68 in the Tab S9 FE's Exynos 1380 is covered on retail firmware is **UNVERIFIED**. [B15]
- Needs a **debuggable** APK. How to get one from Godot's export is UNVERIFIED here: the usual Godot route is a debug export; a way to check the result is `adb shell run-as <package> id`, which fails with "not debuggable" if the flag is missing. A debug template build has extra overhead, so use it for ratios and bound-unit evidence (tiler / fragment / bandwidth / texture), not absolute FPS.
- Rough steps: install Arm Performance Studio (B4 step 1); install the Godot extension per the learning path; export a debuggable APK; start Streamline, add the device and app, record 30 to 60 s in a worst-case scene (Le-Wahi); Performance Advisor generates a summary (`Streamline-cli` also exists for scripted capture per the install guide). [B10][B11]

### B9. AGI (rank 8: skip) [B1][B2]

- Supported-device list (Android 11+): Pixel 4/4a/5/6/6a/7, Galaxy S10, S20, Note 10, Note 20, S21 series, a few OPPO/OnePlus phones. **Neither the Tab S9 FE nor the S24 is listed**, and the page says "If the device is not listed, its GPU driver is most likely incompatible with AGI." AGI runs a ~10-second validation on first connect that you can try for free, but expect a fail. Vulkan games also need the validation layers and a debuggable app. Google now recommends APA for system profiling. [B1][B2]

### B10. `adb shell dumpsys gfxinfo <package>` (rank 9: skip for the game)

- `gfxinfo` reports the Android UI renderer's (HWUI) frame statistics; a game drawing straight to its own Vulkan/GLES surface is a different path. I could not retrieve a vendor page that states this explicitly (the page I tried returned unrelated content), so this is UNVERIFIED as an official statement. The one forum post I found said `gfxinfo` only collected a couple of frames, and Google's game frame-rate guide uses `SurfaceFlinger --timestats` and APA instead (B3, B6). Use those.

### B11. What an owner can realistically do with only the device + PC

1. Run B3 (timestats) for each biome and keep the text files. Total about 15 minutes of work per scene, no installation beyond Platform-Tools.
2. Run B5 thermal notes alongside (start/end status and temperatures).
3. Run the lead's build with the corrected overlay (resolution, GPU ms, scale sweep). The sweep is as simple as a button or menu entry: "3D scale 1.0 / 0.75 / 0.5 / 0.35".
4. Optionally try APA (B6) if the owner is comfortable installing the Android SDK platform-tools and APA; if validation fails, stop, since no workaround is documented.
5. Leave Streamline, malioc and RenderDoc captures to the lead.

---

## Blocked / not verified (summary)

- developer.arm.com tool landing pages (Mali Offline Compiler, Streamline) returned only a "Redirecting to ARM Support" stub, so Arm details come from learn.arm.com, search snippets, and the Samsung page.
- The Godot RenderingServer web class page exceeded the fetch limit (696 KB); I used the 4.7 branch XML instead (same text the docs are generated from).
- Not verified: texture/buffer/video-memory monitors on a release Android build; `OS.get_memory_info` Android fields; Mali-G68 / Xclipse Vulkan timestamp support; whether Android export forces ETC2/ASTC; whether mipmap generation is on for this project's textures; malioc SPIR-V input handling; how to dump Godot's generated shader source; whether APA/AGI validation passes on the owner's devices; GPU counters on non-rooted Samsung retail firmware; Perfetto recording steps; `dumpsys thermalservice` output; Godot-to-Java thermal API route; Samsung GPUWatch (appears only as a menu entry on a Samsung page, no description fetched: https://developer.samsung.com/galaxy-gamedev/resources/tool-guides/arm-mobile-studio.html), which may be worth a look for the Xclipse S24 but I cannot say what it does.
- Everything marked "inference" or "hypothesis" above (shadow/fixed-cost link, subpass cost, GL GPU time reading 0) is reasoning from source reading, not a measurement.

## Sources

Godot docs and class references (stable/4.7):
- [S1] https://docs.godotengine.org/en/stable/classes/class_performance.html (fetched) and https://raw.githubusercontent.com/godotengine/godot/4.7/doc/classes/Performance.xml
- [S2] https://raw.githubusercontent.com/godotengine/godot/4.7/doc/classes/RenderingServer.xml (rendered page: https://docs.godotengine.org/en/stable/classes/class_renderingserver.html)
- [S3] https://raw.githubusercontent.com/godotengine/godot/4.7/doc/classes/Viewport.xml
- [S4] https://raw.githubusercontent.com/godotengine/godot/4.7/doc/classes/OS.xml
- [S5] https://raw.githubusercontent.com/godotengine/godot/4.7/doc/classes/ProjectSettings.xml
- [S6] https://raw.githubusercontent.com/godotengine/godot/4.7/doc/classes/DisplayServer.xml
- [S7] https://raw.githubusercontent.com/godotengine/godot/4.7/doc/classes/DirectionalLight3D.xml
- [S8] https://docs.godotengine.org/en/stable/tutorials/performance/optimizing_3d_performance.html (fetched)
- [S9] https://docs.godotengine.org/en/stable/tutorials/3d/resolution_scaling.html (source: https://raw.githubusercontent.com/godotengine/godot-docs/stable/tutorials/3d/resolution_scaling.rst)
- [S10] https://docs.godotengine.org/en/stable/tutorials/rendering/renderers.html (source: .../godot-docs/stable/tutorials/rendering/renderers.rst)
- [S11] https://docs.godotengine.org/en/stable/tutorials/3d/lights_and_shadows.html (source .rst under godot-docs/stable/tutorials/3d/)
- [S12] https://docs.godotengine.org/en/stable/tutorials/rendering/multiple_resolutions.html (source .rst under godot-docs/stable/tutorials/rendering/)
- [S13] https://docs.godotengine.org/en/stable/tutorials/3d/3d_antialiasing.html (source .rst under godot-docs/stable/tutorials/3d/)
- [S24] https://docs.godotengine.org/en/stable/tutorials/assets_pipeline/importing_images.html (NOT fetched; pointer for ETC2/ASTC and mipmap verification)

Godot 4.7 source (https://raw.githubusercontent.com/godotengine/godot/4.7/<path>):
- [S14] scene/main/viewport.cpp (`ViewportTexture::get_size`, `set_scaling_3d_scale` clamp 0.1..2.0)
- [S15] scene/main/window.cpp (`_update_viewport_size`, canvas_items branch)
- [S16] servers/rendering/renderer_rd/renderer_scene_render_rd.cpp (FSR object only if storage; Mobile post-process comment)
- [S17] servers/rendering/renderer_rd/forward_mobile/render_forward_mobile.cpp and .h (`_render_buffers_can_be_storage` false; blit-subpass comment; MSAA resolve comment)
- [S18] drivers/gles3/storage/utilities.cpp (GL timestamps only when GLES-over-GL) and drivers/gles3/storage/render_scene_buffers_gles3.cpp (bilinear/nearest only)
- [S19] servers/rendering/renderer_viewport.cpp (vp_begin / vp_end timestamps, GPU time getter)
- [S20] drivers/vulkan/rendering_device_driver_vulkan.cpp (`vkCmdWriteTimestamp`, `timestampPeriod`)
- [S21] platform/android/display_server_android.cpp (screen size, scale, refresh rate)
- [S22] servers/rendering/renderer_rd/forward_clustered/render_forward_clustered.cpp (FSR2 context)
- [S23] servers/rendering/renderer_rd/storage_rd/utilities.cpp (`get_rendering_info` memory counters)

Android and Arm tooling:
- [B1] https://developer.android.com/agi/supported-devices (fetched)
- [B2] https://developer.android.com/agi/start (fetched)
- [B3] https://developer.android.com/android-performance-analyzer (fetched; landing page)
- [B4] https://developer.android.com/android-performance-analyzer/quickstart (fetched)
- [B5] https://developer.android.com/games/optimize/framerate (fetched)
- [B6] https://perfetto.dev/docs/data-sources/frametimeline (fetched)
- [B7] https://perfetto.dev/docs/data-sources/gpu (fetched)
- [B8] https://perfetto.dev/docs/quickstart/android-tracing (fetched; returned navigation only)
- [B9] https://developer.android.com/games/optimize/adpf/thermal (fetched)
- [B10] https://learn.arm.com/learning-paths/mobile-graphics-and-gaming/godot_packages/ (fetched)
- [B11] https://learn.arm.com/install-guides/ams/ (fetched)
- [B12] https://learn.arm.com/learning-paths/mobile-graphics-and-gaming/ams/malioc/ (fetched)
- [B13] https://developer.arm.com/downloads/-/mali-offline-compiler-legacy-downloads and https://documentation-service.arm.com/static/674866c827eda361ad4dc590 (Mali Offline Compiler user guide v8.6; search-result snippets only, not opened)
- [B14] https://developer.samsung.com/galaxy-gamedev/resources/tool-guides/arm-mobile-studio.html (fetched)
- [B15] https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/streamline-for-developers (search snippet only)
- [B16] https://community.arm.com/support-forums/f/graphics-gaming-and-vr-forum/13614/hardware-counters-on-arm-graphics-analyzer-tool (search snippet only; user report, not Arm policy)
- [B17] https://developer.arm.com/tools-and-software/graphics-and-gaming/arm-mobile-studio/components/streamline-performance-analyzer (search result only; page not opened)
