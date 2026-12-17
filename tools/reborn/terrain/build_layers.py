"""Pack the CC0 ground and rock scans (Poly Haven, ambientCG) into two atlases the Godot importer turns into Texture2DArrays.

Layer order is the contract with reborn_terrain.gdshader:
  0 dark_rock_02   Ta rock        4 burned_ground_01   Ta ground      8  le_litter  Ground023 (ambientCG)  Le leaf litter
  1 seaside_rock   Ga/Le/Onu rock 5 forest_leaves_02   Ga ground      9  le_mud     mud_forest (Poly Haven) Le wet soil
  2 rock_06        Po rock        6 red_sand           Po ground      10 le_moss    Moss001 (ambientCG)    Le moss
  3 rocks_ground_05 Ko rock/scree 7 snow_02            Ko ground      11 le_bank    Gravel042 (ambientCG)  Le river bank
Writes terrain_albedo.jpg, terrain_normal.jpg (4x3 atlases of 1024 tiles) and layers.json with each layer's mean colour and
mean roughness. Layers 0-7 are used as a tone ratio (the shader divides the mean out so a scan adds relief and variation
without shifting the hand-set biome colour); layers 8-11 are used as colour: they are graded once, here, toward a tropical
palette (the CC0 forest scans are all temperate woodland, see design/mata-nui-reborn/reference/FLOOR2-ASSETS.md).
Raw inputs: tools/reborn/assets_src/{polyhaven,floor2} (git-ignored; REBORN_ASSETS_SRC overrides the root, REBORN_TEXTURES_OUT
the output folder). Roughness maps are reduced to their mean (the shader has no roughness texture fetch: one constant per layer).
"""
import json, os, sys
import numpy as np
from PIL import Image

ROOT = os.environ.get("REBORN_ASSETS_SRC", os.path.join(os.path.dirname(__file__), "..", "assets_src"))
SRC = os.path.join(ROOT, "polyhaven")
F2 = os.path.join(ROOT, "floor2")
OUT = os.environ.get("REBORN_TEXTURES_OUT", os.path.join(os.path.dirname(__file__), "..", "..", "..", "native-godot", "game", "reborn", "textures"))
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
# Rainforest floor layers: (layer name, folder, albedo, normal, roughness, grade). grade = (gain r, g, b in sRGB, saturation, value).
FLOOR = [
    ("le_litter", "Ground023", "extracted/Ground023_1K-JPG_Color.jpg", "extracted/Ground023_1K-JPG_NormalGL.jpg", "extracted/Ground023_1K-JPG_Roughness.jpg", (0.90, 0.78, 0.66, 0.85, 0.95)),
    ("le_mud", "mud_forest", "mud_forest_diff_1k.jpg", "mud_forest_nor_gl_1k.jpg", "mud_forest_rough_1k.jpg", (0.98, 0.95, 0.92, 0.95, 1.12)),
    ("le_moss", "Moss001", "extracted/Moss001_1K-JPG_Color.jpg", "extracted/Moss001_1K-JPG_NormalGL.jpg", "extracted/Moss001_1K-JPG_Roughness.jpg", (0.62, 0.78, 0.50, 0.85, 0.80)),
    ("le_bank", "Gravel042", "extracted/Gravel042_1K-JPG_Color.jpg", "extracted/Gravel042_1K-JPG_NormalGL.jpg", "extracted/Gravel042_1K-JPG_Roughness.jpg", (0.84, 0.78, 0.68, 0.85, 0.66)),
]


def grade(img, g):
    """Colour grade in sRGB: per-channel gain, saturation about the luma, then a value scale."""
    x = np.asarray(img, dtype=np.float32) / 255.0
    x = x * np.array(g[:3], dtype=np.float32)
    luma = (x * np.array([0.299, 0.587, 0.114], dtype=np.float32)).sum(-1, keepdims=True)
    x = luma + (x - luma) * g[3]
    x = np.clip(x * g[4], 0.0, 1.0)
    return Image.fromarray((x * 255.0 + 0.5).astype(np.uint8))


T = 1024
NL = len(LAYERS) + len(FLOOR)
alb = Image.new("RGB", (T * 4, T * 3))
nor = Image.new("RGB", (T * 4, T * 3))
means = []
rough = []
for i, (name, d, n) in enumerate(LAYERS):
    a = Image.open(os.path.join(SRC, name, d)).convert("RGB").resize((T, T), Image.LANCZOS)
    b = Image.open(os.path.join(SRC, name, n)).convert("RGB").resize((T, T), Image.LANCZOS)
    rough.append(0.9)
    alb.paste(a, ((i % 4) * T, (i // 4) * T))
    nor.paste(b, ((i % 4) * T, (i // 4) * T))
    lin = (np.asarray(a, dtype=np.float32) / 255.0) ** 2.2
    means.append([round(float(x), 4) for x in lin.reshape(-1, 3).mean(0)])
for j, (name, folder, d, n, r, g) in enumerate(FLOOR):
    i = len(LAYERS) + j
    a = grade(Image.open(os.path.join(F2, folder, d)).convert("RGB").resize((T, T), Image.LANCZOS), g)
    b = Image.open(os.path.join(F2, folder, n)).convert("RGB").resize((T, T), Image.LANCZOS)
    alb.paste(a, ((i % 4) * T, (i // 4) * T))
    nor.paste(b, ((i % 4) * T, (i // 4) * T))
    lin = (np.asarray(a, dtype=np.float32) / 255.0) ** 2.2
    means.append([round(float(x), 4) for x in lin.reshape(-1, 3).mean(0)])
    rough.append(round(float(np.asarray(Image.open(os.path.join(F2, folder, r)).convert("L"), dtype=np.float32).mean() / 255.0), 3))
os.makedirs(OUT, exist_ok=True)
alb.save(os.path.join(OUT, "terrain_albedo.jpg"), quality=90)
nor.save(os.path.join(OUT, "terrain_normal.jpg"), quality=92)
json.dump({"layers": [l[0] for l in LAYERS] + [f[0] for f in FLOOR], "mean_linear": means, "mean_roughness": rough, "tile_px": T}, open(os.path.join(OUT, "layers.json"), "w"), indent=1)
print("ok", means)
