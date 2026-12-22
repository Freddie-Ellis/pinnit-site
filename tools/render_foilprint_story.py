"""Renders the foilprint scroll story from predict_foilprint_cases.py's output: for each validation aerofoil,
the speed |U|/U_inf of the wall-law panel prior, the model's correction to it, the prediction, the CFD and the
prediction's error, as stills on pure black (the page shows them with mix-blend-mode: lighten).

Speed is drawn against the free stream: faster in the accent, slower in blue, the free stream itself black, so
the suction peak, the stagnation point, the boundary layer and the wake stand out.
    python tools/render_foilprint_story.py <dir of case .npz>
Writes assets/media/fp-story-<k>-<layer>.jpg and assets/data/foilprint-story.js (case labels and errors).
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import Delaunay

SITE = Path(__file__).resolve().parents[1]
OUT = SITE / "assets" / "media"
DATA_OUT = SITE / "assets" / "data" / "foilprint-story.js"
VIEW = (-0.35, 1.45, -0.45, 0.45)           # x0, x1, y0, y1 in chords
SIZE = (2000, 1000)                         # fields are sampled at every pixel
MASK_SS = 3                                 # the aerofoil is cut at 3x and downsampled, for a smooth edge
FAST = np.array([255, 106, 61], float)      # faster than the free stream (the accent, as on the dark heroes)
SLOW = np.array([90, 176, 255], float)      # slower
ERR = np.array([255, 196, 92], float)       # correction and error: one warm hue
FOIL = (214, 217, 222)
DU_FULL = 0.9                               # |U|/U_inf - 1 at full colour
CORR_FULL = 0.5                             # |correction| at full colour
ERR_SCALE = 5                               # the error is drawn 5x brighter than the correction
CASES = [  # name -> label; fold-0 validation aerofoils
    "airFoil2D_SST_49.078_12.209_4.305_5.277_13.671",
    "airFoil2D_SST_81.781_2.334_3.114_3.469_10.511",
    "airFoil2D_SST_31.803_7.291_3.243_6.962_0.0_10.641",
    "airFoil2D_SST_48.774_-3.265_0.413_7.125_0.0_10.73",
]
NU = 1.56e-5                                # m^2/s, AirfRANS air; chord 1 m


def label(name: str) -> dict:
    """AirfRANS names: airFoil2D_SST_<U>_<AoA>_<NACA params>; 3 params = 4-digit family, 4 = 5-digit. The last
    parameter is the thickness in % chord. The parameters are continuous, so no NACA code is given."""
    parts = name.split("_")[2:]
    u, aoa, naca = float(parts[0]), float(parts[1]), [float(p) for p in parts[2:]]
    return {"aoa": round(aoa, 1), "re": round(u / NU / 1e6, 1), "series": "4-digit" if len(naca) == 3 else "5-digit",
            "thick": round(naca[-1], 1)}


def to_rgb(a: np.ndarray, colour: np.ndarray) -> np.ndarray:
    return (colour * np.clip(a, 0, 1)[..., None])


def main(src: Path) -> None:
    grid_at = lambda n: np.meshgrid(np.linspace(VIEW[0], VIEW[1], SIZE[0] * n), np.linspace(VIEW[3], VIEW[2], SIZE[1] * n))
    GX, GY = grid_at(1)                                    # top row first
    MX, MY = grid_at(MASK_SS)
    meta = []
    for k, name in enumerate(CASES):
        d = np.load(src / f"{name}.npz")
        pos, surf = d["pos"], d["surface"]
        keep = ((pos[:, 0] > VIEW[0] - 0.2) & (pos[:, 0] < VIEW[1] + 0.2) & (np.abs(pos[:, 1]) < VIEW[3] + 0.2))
        tri = Delaunay(pos[keep])
        speed = lambda f: np.hypot(f[:, 0], f[:, 1])
        fields = {"prior": speed(d["prior"]), "pred": speed(d["pred"]), "cfd": speed(d["truth"]),
                  "corr": np.hypot(*(d["pred"][:, :2] - d["prior"][:, :2]).T),
                  "err": np.hypot(*(d["pred"][:, :2] - d["truth"][:, :2]).T), "wall": surf.astype(np.float32)}
        grid = {}
        for key, f in fields.items():
            if key != "wall":
                grid[key] = LinearNDInterpolator(tri, f[keep])(GX, GY)
        # inside the aerofoil every triangle joins wall points only, so the wall indicator is 1 there
        inside = np.nan_to_num(LinearNDInterpolator(tri, fields["wall"][keep])(MX, MY), nan=0) > 0.999
        mask = np.asarray(Image.fromarray((inside * 255).astype(np.uint8)).resize(SIZE, Image.LANCZOS)) / 255.0
        up = lambda a: np.nan_to_num(a).astype(np.float32)
        for key in ("prior", "pred", "cfd", "corr", "err", "foil"):
            if key in ("prior", "pred", "cfd"):
                du = up(grid[key]) - 1
                a = np.abs(du) / DU_FULL
                rgb = np.where((du > 0)[..., None], to_rgb(a, FAST), to_rgb(a, SLOW))
            elif key == "corr":
                rgb = to_rgb(up(grid["corr"]) / CORR_FULL, ERR)
            elif key == "err":
                rgb = to_rgb(np.abs(up(grid["err"])) * ERR_SCALE / CORR_FULL, ERR)
            else:
                rgb = np.zeros((SIZE[1], SIZE[0], 3))
            rgb = rgb * (1 - mask[..., None]) + np.array(FOIL, float) * mask[..., None]
            Image.fromarray(rgb.clip(0, 255).astype(np.uint8)).save(OUT / f"fp-story-{k}-{key}.jpg", quality=88)
        rel = lambda p: float(np.linalg.norm(p[:, :2] - d["truth"][:, :2]) / np.linalg.norm(d["truth"][:, :2]))
        meta.append({**label(name), "priorErr": round(rel(d["prior"]), 4), "predErr": round(rel(d["pred"]), 4)})
        print(k, meta[-1])
    DATA_OUT.write_text("/* Generated by tools/render_foilprint_story.py; do not edit. */\nwindow.FP_STORY = "
                        + json.dumps({"cases": meta, "size": SIZE}) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
