# Measurement scripts of the terrain overhaul

The scripts behind the numbers in `design/mata-nui/MATA_NUI_TERRAIN_OVERHAUL.md`. Each one prints observations and
judges nothing. Run them from the repository root. "0.27.0's data" means the baseline's `assets/world/matanui`, taken
from git into a folder of its own:

```
mkdir -p /tmp/island-274 && for f in island.json height.bin mat.bin props.bin regions.bin fluid.bin fluidh.bin sky.bin traverse.json; do
  git show d12ca32:assets/world/matanui/$f > /tmp/island-274/$f; done
```

- `measure.mjs <island dir> <old|new>`: every footed prop's seat against the drawn ground along its whole outline,
  sampled every 0.25 m. `old` uses 0.27.0's rule: the outline's corners on the bilinear ground. `new` uses this
  build's rule: the outline's crossings of the drawn lattice. It also counts:
  - ice crystals on warm ground;
  - desert stone on Mount Ihu and outside Po-Wahi;
  - the ground materials on Mount Ihu.

  Section 1 and section 2 of the report quote its output. Examples:
  `node production/qa/evidence/env-overhaul/terrain/scripts/measure.mjs /tmp/island-274 old` and
  `... measure.mjs assets/world/matanui new`.
- `reach.mjs`: for each category, the distances at which each prop changes representation, worked out for every
  instance as the game does (`propsData.js fadeEdges`). Section 5 quotes it.
- `matmap.py <old mat.bin> x0 x1 z0 z1 out.png [scale]`: the ground materials over a window, hillshaded, with
  0.27.0 on the left and this build on the right. It reads the new data from `tools/matanui/out`, so run the
  pipeline first. It drew `../ihu-materials-274-vs-280.png`.
- `relief.py <old dir> <new dir> x0 x1 z0 z1 out.png [scale]`: Mount Ihu's relief before and after, and where the
  ground rose or fell. It drew `../ihu-relief-274-vs-280.png`.
