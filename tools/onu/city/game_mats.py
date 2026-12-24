"""The page's materials as the game's: group, picture size (m), gain, how earthy. The pictures' mean colours stand in for them far off."""
import numpy as np
from PIL import Image
MAT = dict(onu_land=('land', 0, 1.4), onu_land2=('land', 0, 1.4), onu_rock=('land', 0, 1.4), onu_rockp=('land', 0, 1.4), onu_earth=('land', 1, 1.4), onu_earthp=('land', 1, 1.4),
           onu_slab=('slab', 3.4, 1.12), po_slab=('slab', 4, 1.4), po_block=('slab', 4, 1.4), po_head=('slab', 5, 1.4), onu_clay=('clay', 4, 1.4), po_dome=('clay', 4, 1.4), onu_iron=('metal', 1.6, 1.45), po_scope=('metal', 1.1, 1.75),
           po_wood=('wood', 0, 1.4), po_rope=('weave', 0, 1.4), po_weave=('weave', 0, 1.4), onu_gold=('gold', 0, 1.5), onu_gem=('gem', 0, 1.7), onu_glow=('glow', 0, 1.9), onu_stone=('lightstone', 0, 1), onu_water=('water', 0, 1), onu_fall=('fall', 0, 1), onu_lava=('lava', 0, 1))
srgb = lambda h: np.array([((c / 255 + .055) / 1.055) ** 2.4 for c in ((h >> 16) & 255, (h >> 8) & 255, h & 255)])
TINT = dict(po_wood=srgb(0x9da09f), po_rope=srgb(0xb3a28e), po_weave=srgb(0xb0a090))
lin = lambda n: (lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4))(np.asarray(Image.open(f'pg/{n}.jpg').convert('RGB').resize((64, 64), Image.BOX), float) / 255).reshape(-1, 3).mean(0)
MEAN = dict(land=lin('rock'), slab=lin('slab'), clay=lin('clay'), metal=lin('metal'), wood=lin('wood'), weave=lin('weave'), gold=np.ones(3), gem=np.ones(3))
