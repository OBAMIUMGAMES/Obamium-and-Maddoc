| kind | layout | atlas px | RGBA8 now (alb+nrm) | ETC2+mips (alb+nrm) | tile coverage mean (min-max) | bbox/cell mean | union tight sphere_d (now) | quad px at 500 / 1000 / 2000 m | texture fetches |
|---|---|---|---|---|---|---|---|---|---|
| rf_ceiba | 8x3 | 2048x768 | 12.00 MB | 3.00 MB | 22 % (18-26) | 51 % | 114.2 m (118.8) saves 8 % | 27961 / 6990 / 1748 | 8 (4 alb + 4 nrm) |
| rf_ceiba | 4x1 | 1024x256 | 2.00 MB | 0.50 MB | 20 % (20-21) | 56 % | 109.5 m (118.8) saves 15 % | 27961 / 6990 / 1748 | 4 (2 alb + 2 nrm) |
| rf_banyan | 8x3 | 2048x768 | 12.00 MB | 3.00 MB | 24 % (21-26) | 45 % | 26.8 m (28.1) saves 9 % | 1563 / 391 / 98 | 8 (4 alb + 4 nrm) |
| rf_banyan | 4x1 | 1024x256 | 2.00 MB | 0.50 MB | 26 % (25-26) | 46 % | 24.1 m (28.1) saves 26 % | 1563 / 391 / 98 | 4 (2 alb + 2 nrm) |
| rf_gelmi | 8x3 | 2048x768 | 12.00 MB | 3.00 MB | 11 % (10-13) | 45 % | 24.0 m (25.2) saves 9 % | 1260 / 315 / 79 | 8 (4 alb + 4 nrm) |
| rf_gelmi | 4x1 | 1024x256 | 2.00 MB | 0.50 MB | 10 % (10-11) | 51 % | 23.8 m (25.2) saves 11 % | 1260 / 315 / 79 | 4 (2 alb + 2 nrm) |
| rf_kobalt | 8x3 | 2048x768 | 12.00 MB | 3.00 MB | 20 % (14-27) | 53 % | 37.1 m (40.2) saves 15 % | 3205 / 801 / 200 | 8 (4 alb + 4 nrm) |
| rf_kobalt | 4x1 | 1024x256 | 2.00 MB | 0.50 MB | 16 % (16-17) | 55 % | 33.0 m (40.2) saves 33 % | 3205 / 801 / 200 | 4 (2 alb + 2 nrm) |

Four kinds (gelmi serves two scatter kinds with one texture): 8x3 RGBA8 48.0 MB (shipped import) -> ETC2+mips 12.0 MB; 4x1 RGBA8 8.0 MB -> ETC2+mips 2.0 MB.
