"""Velocity fields behind the homepage foilprint card: the final model's |U|/U for eight NACA 4-digit shapes at
alpha 6 deg, Re 4M, on a regular grid around each foil, written to assets/data/foilprint-card-fields.js
(uint8, |U|/U = value / 160). The grid points are built from the NACA outline, as foilprint_wall_predict does
for the wall, so the shapes need no CFD mesh. Set FOILPRINT_REPO to the foilprint repo."""
import base64, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np, torch
from matplotlib.path import Path as MPath
from scipy.spatial import cKDTree
import foilprint_wall_predict as W
from foilprint import train_flow as tf, flow_data as fd, geometry, naming

SHAPES = [(0, 12), (2, 12), (4, 15), (6, 9), (2, 18), (4, 9), (0, 18), (6, 12)]   # (camber %, thickness %), as the card
AOA, RE, POS = 6.0, 4e6, 4.0
NX, NY = 280, 140                        # grid points; x from X0 to X1 chords, y symmetric, same spacing both ways
X0, X1 = -0.55, 1.85
Y1 = (X1 - X0) * NY / NX / 2
OUT = Path(__file__).resolve().parents[1] / "assets/data/foilprint-card-fields.js"

def field_case(name):
    c = naming.parse_case_name(name)
    outline = geometry.naca_surface(c.naca, 2000)
    gx = np.linspace(X0, X1, NX); gy = np.linspace(-Y1, Y1, NY)
    P = np.column_stack([a.ravel() for a in np.meshgrid(gx, gy)])
    inside = MPath(outline).contains_points(P)
    pts = P[~inside]
    sdf = cKDTree(outline).query(pts)[0]
    nrm = np.zeros_like(pts)
    prior, yplus, bl = fd.prior_fields(name, pts, sdf, nrm, W.cfg.prior_panels)
    case = fd.CaseArrays(name=name, position=pts.astype(np.float32), sdf=sdf.astype(np.float32), normals=nrm.astype(np.float32),
                         surface=np.zeros(len(pts), bool), prior=prior.astype(np.float32), yplus_est=yplus.astype(np.float32),
                         bl_frac=bl.astype(np.float32), target=None)
    if W.cfg.nearest_wall_features:
        case.wall_fields = fd.case_wall_fields(name, pts, W.cfg.prior_panels)
    return case, inside

def main():
    u = RE * naming.NU / naming.CHORD
    names = [W.name_for(u, AOA, (float(cm), POS if cm else 0.0, float(th))) for cm, th in SHAPES]
    z = tf.encode_with(W.enc_model, W.enc_state, names, None, torch.device("cpu"))
    cond = tf.conditions(names, z)
    fields = []
    for name, cr, (cm, th) in zip(names, cond, SHAPES):
        case, inside = field_case(name)
        out = tf.predict_case(W.model, case, cr, W.norm, W.cfg.wall_scale, W.cfg.prior, torch.device("cpu"), columns=W.cols)
        speed = np.zeros(NX * NY, np.float32); speed[~inside] = np.hypot(out[:, 0], out[:, 1])
        speed = speed.reshape(NY, NX)[::-1]                      # top row first, as a canvas image
        fields.append(base64.b64encode(np.clip(np.round(speed * 160), 0, 255).astype(np.uint8).tobytes()).decode())
        print(name, float(speed.max()), flush=True)
    data = dict(nx=NX, ny=NY, x0=X0, x1=X1, y1=round(Y1, 5), scale=160, fields=fields)
    OUT.write_text("window.FOILPRINT_CARD_FIELDS = " + json.dumps(data, separators=(",", ":")) + ";\n")
    print(OUT, OUT.stat().st_size)

if __name__ == "__main__":
    main()
