"""The grid of wall Cp predictions behind the foilprint page's explorer: run with N_SIDE=300, then encode
/tmp/fpl/grid.npz into assets/data/foilprint-explorer.js (int16, scale 500). About 5 minutes on a CPU."""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
import foilprint_wall_predict as W
from foilprint import naming
AOA = np.arange(-4, 15, 1.0); THICK = [6, 9, 12, 15, 18]; CAMBER = [0, 2, 4, 6]; POS = 4.0; RE = [2e6, 4e6, 6e6]
NX = 100; xs = 0.5 * (1 - np.cos(np.linspace(0, np.pi, NX)))   # cosine spacing, LE to TE
def sides(pos, val):
    le = int(np.argmin(pos[:, 0]))
    up = (pos[:le + 1][::-1], val[:le + 1][::-1]); lo = (pos[le:], val[le:])   # point order TE -> upper -> LE -> lower
    return [np.interp(xs, p[:, 0], v) for p, v in (up, lo)]
pred = np.zeros((len(RE), len(CAMBER), len(THICK), len(AOA), 2, NX), np.float32); pan = np.zeros_like(pred)
outline = np.zeros((len(CAMBER), len(THICK), 2, NX), np.float32)
t0 = time.time()
for ir, re in enumerate(RE):
    u = re * naming.NU / naming.CHORD
    for ic, cm in enumerate(CAMBER):
        for it, th in enumerate(THICK):
            naca = (float(cm), POS if cm else 0.0, float(th))
            names = [W.name_for(u, float(a), naca) for a in AOA]
            for ia, (p, cp, cp0) in enumerate(W.predict(names)):
                pred[ir, ic, it, ia] = sides(p, cp); pan[ir, ic, it, ia] = sides(p, cp0)
                if ir == 0 and ia == 0:
                    outline[ic, it] = sides(p, p[:, 1])
    print(re, round(time.time() - t0), flush=True)
np.savez_compressed("/tmp/fpl/grid.npz", pred=pred, pan=pan, outline=outline, xs=xs, aoa=AOA, thick=THICK, camber=CAMBER, re=RE, pos=POS)
print("done")
