"""Generate font resources and choose VRAM imports before the first editor pass."""
from pathlib import Path
from fontTools.ttLib import TTFont
import shutil
out = Path('game/generated')
for face,weight in [('Oxanium',800),('Rajdhani',700)]:
    font=TTFont(f'../assets/fonts/{face.lower()}-latin-{weight}-normal.woff2')
    font.flavor=None
    font.save(out/(face+'.ttf'))
    shutil.copyfile(f'../assets/fonts/OFL-{face}.txt',out/f'OFL-{face}.txt')
for image in out.iterdir():
    if image.suffix not in {'.png','.jpg','.webp'}: continue
    ids=image.name=='ids.png'
    opts='compress/mode=0\nmipmaps/generate=false' if ids else 'compress/mode=2\ncompress/normal_map=2\nmipmaps/generate=true'
    Path(str(image)+'.import').write_text('[remap]\nimporter="texture"\ntype="CompressedTexture2D"\n[params]\n'+opts+'\n')
