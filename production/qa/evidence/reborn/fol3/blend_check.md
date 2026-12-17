Desktop software-GL/CPU emulation, ring elevation 15 deg, scissor 0.42. Pixel-mask IoU at 256 px.

| kind | az | 4x1 vs LOD0 | 8x3 vs LOD0 | 4x1 vs 8x3 | note |
|---|---|---|---|---|---|
| rf_ceiba | 0 | 0.983 | 0.751 | 0.753 | exact cell |
| rf_ceiba | 45 | 0.702 | 0.758 | 0.681 | two-cell blend |
| rf_ceiba | 90 | 0.985 | 0.726 | 0.726 | exact cell |
| rf_banyan | 0 | 0.969 | 0.820 | 0.826 | exact cell |
| rf_banyan | 45 | 0.704 | 0.820 | 0.746 | two-cell blend |
| rf_banyan | 90 | 0.972 | 0.836 | 0.841 | exact cell |
| rf_gelmi | 0 | 0.916 | 0.541 | 0.549 | exact cell |
| rf_gelmi | 45 | 0.322 | 0.529 | 0.356 | two-cell blend |
| rf_gelmi | 90 | 0.906 | 0.525 | 0.533 | exact cell |
| rf_kobalt | 0 | 0.980 | 0.753 | 0.754 | exact cell |
| rf_kobalt | 45 | 0.751 | 0.750 | 0.746 | two-cell blend |
| rf_kobalt | 90 | 0.983 | 0.747 | 0.749 | exact cell |

Azimuth-blend check at 45 deg (4x1 = 50/50 of cells 0 and 1):

| kind | cell 0 vs LOD0 | cell 1 vs LOD0 | blend vs LOD0 | ghost fraction (one cell only / either) |
|---|---|---|---|---|
| rf_ceiba | 0.685 | 0.624 | 0.702 | 0.417 |
| rf_banyan | 0.676 | 0.648 | 0.704 | 0.362 |
| rf_gelmi | 0.305 | 0.308 | 0.322 | 0.741 |
| rf_kobalt | 0.742 | 0.726 | 0.751 | 0.265 |
