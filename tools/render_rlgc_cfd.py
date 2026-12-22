"""Render the RL gust control hero's still (shown until the 3D view loads): the UAV's wall Cp, and the vortex cores on a
cross-flow slice, on the dark hero's background and without ParaView's own text.

Reads one case from RLGustControl's `src/data/cfd_view` (a sibling of PINNit under C:\\dev) and writes JPEGs to
`assets/media/`. Needs pyvista (and an OpenGL context: on a headless Linux box, run under xvfb-run).
"""
from pathlib import Path

import numpy as np
import pyvista as pv
from PIL import Image

# ---- settings ----
SITE = Path(__file__).resolve().parents[1]
CASE = SITE.parents[1] / "RLGustControl" / "src" / "data" / "cfd_view" / "batch3_000_a+15.0_b+00.0"
OUT = SITE / "assets" / "media"
NAMES = {"hero": "rlgc-wing-a15.jpg"}
JPEG_QUALITY = 86
U_INF = 20.0                    # m/s: freestream magnitude from case.json (19.97, 0, 1.05)
Q_KIN = 0.5 * U_INF ** 2        # p is kinematic (p/rho), so Cp = p / (0.5 U^2)
BG = "#08090b"                  # the dark hero behind it
SIZE = (2800, 1575)

pv.OFF_SCREEN = True


def run_render() -> None:
    walls = pv.read(CASE / "walls.vtp")
    walls.cell_data["Cp"] = walls.cell_data["p"] / Q_KIN
    walls = walls.cell_data_to_point_data()
    sl = pv.read(CASE / "x_551mm.vtp")
    sl.cell_data["Umag"] = np.linalg.norm(sl.cell_data["U"], axis=1)
    sl = sl.cell_data_to_point_data()
    # keep the part of the slice near the wing
    sl = sl.clip_box((0, 1, -0.42, 0.42, -0.12, 0.18), invert=False)
    # only the slow-moving structures (the vortex cores and the wake) show; the free stream is see-through
    deficit = np.clip((U_INF - sl.point_data["Umag"]) / 14.0, 0.0, 1.0)
    sl.point_data["alpha"] = deficit ** 1.2

    for name, cam in {
        "hero": dict(position=(-0.35, -0.95, 0.38), focal_point=(0.3, 0.02, 0.0), view_up=(0, 0, 1)),
    }.items():
        pl = pv.Plotter(off_screen=True, window_size=SIZE)
        pl.set_background(BG)
        pl.add_mesh(walls, scalars="Cp", cmap="coolwarm_r", clim=(-3, 1), smooth_shading=True,
                    show_scalar_bar=False, specular=0.3, specular_power=20)
        if name == "hero":
            pl.add_mesh(sl, scalars="Umag", cmap=["#e6f4ff", "#5ab0ff", "#1d4f8a"], clim=(2, 20), opacity="alpha", show_scalar_bar=False)
        pl.camera.position = cam["position"]; pl.camera.focal_point = cam["focal_point"]; pl.camera.up = cam["view_up"]
        pl.camera.view_angle = 24
        pl.enable_anti_aliasing("ssaa")
        image = pl.screenshot(return_img=True)
        pl.close()
        Image.fromarray(image).convert("RGB").save(OUT / NAMES[name], quality=JPEG_QUALITY)
        print("wrote", OUT / NAMES[name])


if __name__ == "__main__":
    run_render()
