"""Homepage RL gust control card: a slow orbit round the UAV at alpha = 15 deg, wall Cp on the skin and the two
leading-edge vortices shown on four cross-flow slices (|U| blue-white-red with white, and see-through, at the free stream). Loops seamlessly.

Reads one case from RLGustControl's src/data/cfd_view (a sibling of PINNit under C:\\dev, or CFD_CASE) and writes
assets/media/rlgc-card-orbit.mp4 and .jpg. Needs pyvista and ffmpeg; on a headless Linux box run under xvfb-run.
"""
import os
import subprocess
from pathlib import Path

import numpy as np
import pyvista as pv
from matplotlib.colors import LinearSegmentedColormap
from PIL import Image

# ---- settings ----
SITE = Path(__file__).resolve().parents[1]
CASE = Path(os.environ.get("CFD_CASE", SITE.parents[1] / "RLGustControl" / "src" / "data" / "cfd_view" / "batch3_000_a+15.0_b+00.0"))
OUT = SITE / "assets" / "media"
SLICES = ("x_344mm", "x_447mm", "x_551mm", "x_759mm")
U_INF = 20.0                    # m/s
Q_KIN = 0.5 * U_INF ** 2        # p is kinematic, so Cp = p / (0.5 U^2)
BG = "#ebe9e3"                  # the card's panel colour
SIZE = (1280, 800)
FRAMES, FPS = 300, 25           # one full orbit in 12 s
ORBIT_R, ORBIT_Z = 1.35, 0.6   # camera distance from the focal point and height, m
CRF = 26
U_LO, U_HI = 6.0, 26.0          # |U| colour range, m/s; white sits at the free stream
UMAP = LinearSegmentedColormap.from_list("bwr_u", [(0.0, "#1d3f9e"), ((U_INF - U_LO) / (U_HI - U_LO), "#ffffff"), (1.0, "#c8261b")])

pv.OFF_SCREEN = True


def main() -> None:
    walls = pv.read(CASE / "walls.vtp")
    walls.cell_data["Cp"] = walls.cell_data["p"] / Q_KIN
    walls = walls.cell_data_to_point_data()
    FOCAL = tuple(walls.center)                            # orbit about the middle of the aircraft
    slices = []
    for name in SLICES:
        sl = pv.read(CASE / f"{name}.vtp")
        sl.cell_data["Umag"] = np.linalg.norm(sl.cell_data["U"], axis=1)
        sl = sl.cell_data_to_point_data().clip_box((0, 2, -0.45, 0.45, -0.1, 0.2), invert=False)
        # see-through at the free stream; opaque where the flow is much slower (vortex cores) or faster (above them)
        dev = np.abs(sl.point_data["Umag"] - U_INF) / np.where(sl.point_data["Umag"] < U_INF, 14.0, 6.0)
        sl.point_data["alpha"] = 0.8 * np.clip(dev, 0.0, 1.0) ** 1.8
        slices.append(sl)

    pl = pv.Plotter(off_screen=True, window_size=SIZE)
    pl.set_background(BG)
    pl.add_mesh(walls, scalars="Cp", cmap="coolwarm_r", clim=(-3, 1), smooth_shading=True,
                show_scalar_bar=False, specular=0.25, specular_power=20)
    for sl in slices:
        pl.add_mesh(sl, scalars="Umag", cmap=UMAP, clim=(U_LO, U_HI), opacity="alpha", show_scalar_bar=False, lighting=False)
    pl.camera.focal_point = FOCAL; pl.camera.up = (0, 0, 1); pl.camera.view_angle = 26
    pl.enable_anti_aliasing("msaa")
    frames = Path("/tmp/rlgc_card_frames"); frames.mkdir(exist_ok=True)
    for f in frames.glob("*.jpg"):
        f.unlink()
    th = -np.pi * 0.75                                     # start rear three-quarter
    pl.camera.position = (FOCAL[0] + ORBIT_R * np.cos(th), FOCAL[1] + ORBIT_R * np.sin(th), FOCAL[2] + ORBIT_Z)
    pl.camera.focal_point = FOCAL; pl.camera.up = (0, 0, 1)
    pl.camera_set = True
    for n in range(FRAMES):
        if n:
            pl.camera.Azimuth(360.0 / FRAMES)                 # once round the focal point
        pl.renderer.ResetCameraClippingRange()
        pl.render()
        img = pl.screenshot(return_img=True)
        Image.fromarray(img).convert("RGB").save(frames / f"{n:04d}.jpg", quality=92)
        if n == 0:
            Image.fromarray(img).convert("RGB").save(OUT / "rlgc-card-orbit.jpg", quality=86)
    pl.close()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", str(frames / "%04d.jpg"), "-an",
                    "-c:v", "libx264", "-crf", str(CRF), "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                    str(OUT / "rlgc-card-orbit.mp4")], check=True)
    print("wrote", OUT / "rlgc-card-orbit.mp4")


if __name__ == "__main__":
    main()
