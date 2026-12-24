# only onu_land.py's last piece: the city's water
import re
s=open('onu_land.py').read(); L_=s.split('\n'); i=[k for k,l in enumerate(L_) if l.startswith('# the water: one sheet')][0]
import numpy as np, time, onu_plan as L
from po_form import Out, smooth
t0=time.time(); exec('\n'.join(L_[i:]))
