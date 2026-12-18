# Mata Nui stylized overhaul — performance and size budget

Task: STZ-1. **No frame-rate figure in this file is a device measurement.** The targets below (Tab S9 FE ≥ 30 FPS,
Galaxy S24 60 FPS) are verified only on a physical device. Desktop SwiftShader numbers are used only for A/B comparison on
identical frames.

## 1. Package size

The owner's target: the finished stylized Mata Nui weighs about as much as 0.30.0, or a little more.

| | 0.30.0 | Now (STZ-1) | Change |
|---|---|---|---|
| APK | **50,285,407 B** | not yet rebuilt (STZ-3) | — |
| `assets/` total | 91,296,840 B | 90,669,098 B | **−627,742 B** |
| `flora.glb` | 6,368,144 | 7,963,084 | +1,594,940 |
| `foliage.webp` | 1,372,472 | 336,260 | −1,036,212 |
| `barkdetail-c.jpg` / `-n.jpg` | 283,243 / 436,600 | 67,255 / 136,575 | −516,013 |
| GPU `barkC` / `barkN.ktx2` | 629,520 / 629,520 | 316,864 / 316,864 | −625,312 |
| GPU `foliage.ktx2` | 2,498,192 | 2,498,192 | 0 |
| `dist/world/matanui-gpu.js` | 17.00 MB (last build before STZ-1) | 15.18 MB | −1.82 MB |

There is headroom of about +0.6 MB against 0.30.0 for STZ-2/3 (stylized rocks, MegaKit grass) and for Onu-Wahi, plus the
"a little more" margin. Planned spends:

| Item | Estimate | Note |
|---|---|---|
| Stylized rock kit (MegaKit rocks + decimated Erroratten/lava rocks) replacing `scan_rocks.glb` | net ≤ 0 | `scan_rocks.glb` is about 9 MB of scans; the stylized kit must come in under it |
| MegaKit grass for ground cover | ≤ +0.3 MB | sprites in the existing foliage atlas |
| Onu-Wahi underground world (tunnel kit, cavern, highway) | ≤ +4 MB | loaded only underground |

## 2. Per-model triangle budgets (flora kit, `flora_kit.BUDGETS`)

| Class | lod0 | lod1 | lod2 | lod3 (impostor) |
|---|---|---|---|---|
| tree | 4,000 | 1,500 | 400 | 6 |
| giant | 12,000 | 4,000 | 800 | 6 |
| bush | 500 | 200 | 50 | 6 |
| fern / plant / grass | 300 | 100 | 30 | 0 |
| log | 2,500 | 900 | 250 | 60 |

Kit totals, every model once: **100,019 / 40,054 / 10,232 / 156** triangles by level. `check.py --strict` passes
(exit 0).

## 3. Frame budgets (inherited from 0.30.0–0.32.x, unchanged)

| Metric | Budget | Source |
|---|---|---|
| Whole-frame triangles | ≈ 300,000 | perf-recovery report, TK2 brief |
| Draw calls | ≈ 200 | idem |
| Shadow triangles | ≤ 80,000 | idem |
| Materials | the flora kit stays at two materials (`card`, `scanbark`) | flora kit contract |
| Shaders | the style is a compile-time define on existing materials: no new programs, no new draw calls | `style.js` |

## 4. Rules

- Never lower resolution, render distance or texture quality to hide a regression.
- Every new asset passes the strict kit check and keeps the existing instancing (one draw per model and level per cell group).
- A/B on identical frames against 0.30.0 at the fixed cameras (`envshots.cjs`, `styleab.cjs`) before each commit that changes the scene.
