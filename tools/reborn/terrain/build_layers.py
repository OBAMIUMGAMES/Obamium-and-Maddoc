"""Pack the Poly Haven (CC0) ground and rock scans into two atlases the Godot importer turns into Texture2DArrays.

Layer order is the contract with reborn_terrain.gdshader:
  0 dark_rock_02   Ta rock        4 burned_ground_01   Ta ground
  1 seaside_rock   Ga/Le/Onu rock 5 forest_leaves_02   Ga/Le ground
  2 rock_06        Po rock        6 red_sand           Po ground
  3 rocks_ground_05 Ko rock/scree 7 snow_02            Ko ground
Writes terrain_albedo.jpg, terrain_normal.jpg (4x2 atlases of 1024 tiles) and layers.json with each layer's mean colour,
which the shader divides out so a scan adds relief and variation without shifting the hand-set biome colour.
"""
import json, os, sys
import numpy as np
from PIL import Image

SRC = os.path.join(os.path.dirname(__file__), "..", "assets_src", "polyhaven")
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "..", "native-godot", "game", "reborn", "textures")
LAYERS = [
    ("dark_rock_02", "dark_rock_02_diff_1k.jpg", "dark_rock_02_nor_gl_1k.jpg"),
    ("seaside_rock", "seaside_rock_diff_1k.jpg", "seaside_rock_nor_gl_1k.jpg"),
    ("rock_06", "rock_06_diff_1k.jpg", "rock_06_nor_gl_1k.jpg"),
    ("rocks_ground_05", "rocks_ground_05_diff_1k.jpg", "rocks_ground_05_nor_gl_1k.jpg"),
    ("burned_ground_01", "burned_ground_01_diff_1k.jpg", "burned_ground_01_nor_gl_1k.jpg"),
    ("forest_leaves_02", "forest_leaves_02_diffuse_1k.jpg", "forest_leaves_02_nor_gl_1k.jpg"),
    ("red_sand", "red_sand_diff_1k.jpg", "red_sand_nor_gl_1k.jpg"),
    ("snow_02", "snow_02_diff_1k.jpg", "snow_02_nor_gl_1k.jpg"),
]
T = 1024
alb = Image.new("RGB", (T * 4, T * 2))
nor = Image.new("RGB", (T * 4, T * 2))
means = []
for i, (name, d, n) in enumerate(LAYERS):
    a = Image.open(os.path.join(SRC, name, d)).convert("RGB").resize((T, T), Image.LANCZOS)
    b = Image.open(os.path.join(SRC, name, n)).convert("RGB").resize((T, T), Image.LANCZOS)
    alb.paste(a, ((i % 4) * T, (i // 4) * T))
    nor.paste(b, ((i % 4) * T, (i // 4) * T))
    lin = (np.asarray(a, dtype=np.float32) / 255.0) ** 2.2
    means.append([round(float(x), 4) for x in lin.reshape(-1, 3).mean(0)])
os.makedirs(OUT, exist_ok=True)
alb.save(os.path.join(OUT, "terrain_albedo.jpg"), quality=90)
nor.save(os.path.join(OUT, "terrain_normal.jpg"), quality=92)
json.dump({"layers": [l[0] for l in LAYERS], "mean_linear": means, "tile_px": T}, open(os.path.join(OUT, "layers.json"), "w"), indent=1)
print("ok", means)
