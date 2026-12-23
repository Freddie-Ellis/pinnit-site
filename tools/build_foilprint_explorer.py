"""The grid of wall Cp predictions behind the foilprint page's explorer: the final model on 1,140 NACA 4-digit cases
(19 angles, 5 thicknesses, 4 cambers, 3 Reynolds numbers), written to assets/data/foilprint-explorer.js (int16,
scale 500). About 5 minutes on a CPU. Set FOILPRINT_REPO to the foilprint repo."""
import base64, json, os, sys, time
from pathlib import Path
os.environ.setdefault("N_SIDE", "300")                         # wall points per side; read by foilprint_wall_predict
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
SCALE = 500.0
OUT = Path(__file__).resolve().parents[1] / "assets/data/foilprint-explorer.js"
b64 = lambda a: base64.b64encode(np.round(a * SCALE).astype("<i2").tobytes()).decode()
data = dict(shape=list(pred.shape), scale=SCALE, aoa=AOA.tolist(), thick=THICK, camber=CAMBER, re=[int(r) for r in RE], camberPos=POS / 10,
            xs=np.round(xs, 5).tolist(), outline=np.round(outline.astype(float), 4).tolist(), pred=b64(pred), panel=b64(pan))
OUT.write_text("""/* foilprint's final model: wall Cp for NACA 4-digit aerofoils, with the 300-panel prior it starts from.
   Indexed [Re][camber][thickness][alpha][upper, lower][x]; int16, divide by scale. Built by tools/build_foilprint_explorer.py. */
window.FOILPRINT_EXPLORER = """ + json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
print(OUT, OUT.stat().st_size)
