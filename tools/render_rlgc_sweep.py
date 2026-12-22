"""Render the RL gust control looping videos: the undeflected UAV swept through α = 0–25° (batch3_000, zero sideslip).

Two clips, each played forwards then backwards so it loops without a jump:
  rlgc-sweep.mp4      three-quarter view, wall Cp plus |U| on the planes x = 344 mm and x = 551 mm; the camera drifts
  rlgc-sweep-top.mp4  upper surface from above, wall Cp only

Between the solved angles (1° apart) the fields are blended linearly, as in the 3D viewer. Reads RLGustControl's
`src/data/cfd_view` (a sibling of PINNit under C:\\dev); writes MP4 (H.264) and a poster JPEG to `assets/media/`.
Needs pyvista, ffmpeg on the PATH, and an OpenGL context (headless Linux: run under xvfb-run).
"""
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import pyvista as pv
from PIL import Image

# ---- settings ----
SITE = Path(__file__).resolve().parents[1]
CFD_VIEW = SITE.parents[1] / "RLGustControl" / "src" / "data" / "cfd_view"
CASE = "batch3_000_a{a:+05.1f}_b+00.0"
ALPHAS_DEG = list(range(0, 26))
OUT = SITE / "assets" / "media"
U_INF = 20.0                    # m/s; p is kinematic, so Cp = p / (0.5 U^2)
BG = "#f3f2ee"                  # the site's page colour
FPS = 24
STEPS_PER_DEG = 6               # frames per degree of α, so one way is 25 * 6 = 150 frames
CRF = 27                        # H.264 quality (lower is better and bigger)
SLICES = ["x_344mm", "x_551mm"]
FIELD_CMAP = ["#0d2b57", "#1f6fd1", "#8cc4ff"]   # |U| 2 to 20 m/s: the slowest flow darkest
SLICE_BOX = (0, 1, -0.42, 0.42, -0.14, 0.2)
CLIPS = {
    "rlgc-sweep": dict(size=(1920, 1080), slices=True, focal=(0.3, 0.0, 0.0), dist=1.2, elev=0.36,
                       yaw=(-2.05, -2.5), view_angle=26),
    "rlgc-sweep-top": dict(size=(1440, 900), slices=False, focal=(0.24, 0.0, 0.0), dist=1.05, elev=1.5707,
                           yaw=(np.pi, np.pi), view_angle=30),
}

pv.OFF_SCREEN = True


def case_dir(alpha: int) -> Path:
    return CFD_VIEW / CASE.format(a=float(alpha))


def load_sweep():
    """Wall mesh with Cp at every angle, and each plane (cropped) with |U| at every angle. All on shared points."""
    walls = pv.read(case_dir(0) / "walls.vtp")
    cps = []
    for a in ALPHAS_DEG:
        m = pv.read(case_dir(a) / "walls.vtp")
        m.cell_data["Cp"] = m.cell_data["p"] / (0.5 * U_INF ** 2)
        cps.append(m.cell_data_to_point_data().point_data["Cp"])
    planes = []
    for name in SLICES:
        first = pv.read(case_dir(0) / f"{name}.vtp")
        first.point_data["pid"] = np.arange(first.n_points)
        crop = first.clip_box(SLICE_BOX, invert=False)
        ids = crop.point_data["pid"]
        umags = []
        for a in ALPHAS_DEG:
            m = pv.read(case_dir(a) / f"{name}.vtp")
            m.cell_data["Umag"] = np.linalg.norm(m.cell_data["U"], axis=1)
            umags.append(m.cell_data_to_point_data().point_data["Umag"][ids])
        planes.append((crop, np.stack(umags)))
    return walls, np.stack(cps), planes


def at_alpha(stack: np.ndarray, alpha: float) -> np.ndarray:
    i = min(int(alpha), len(ALPHAS_DEG) - 2)
    f = alpha - i
    return stack[i] * (1 - f) + stack[i + 1] * f


def render_clip(name: str, spec: dict, walls, cps, planes, workdir: Path) -> None:
    pl = pv.Plotter(off_screen=True, window_size=spec["size"])
    pl.set_background(BG)
    pl.camera.view_angle = spec["view_angle"]
    pl.enable_anti_aliasing("ssaa")
    actors = []
    alphas = np.linspace(ALPHAS_DEG[0], ALPHAS_DEG[-1], (ALPHAS_DEG[-1] - ALPHAS_DEG[0]) * STEPS_PER_DEG + 1)
    for k, alpha in enumerate(alphas):
        t = k / (len(alphas) - 1)
        # every frame's meshes are added afresh: updating scalars in place doesn't reliably reach the mapper
        for actor in actors:
            pl.remove_actor(actor)
        wing = walls.copy()
        wing.point_data["Cp"] = at_alpha(cps, alpha)
        actors = [pl.add_mesh(wing, scalars="Cp", cmap="coolwarm_r", clim=(-3, 1), smooth_shading=True,
                              show_scalar_bar=False, specular=0.3, specular_power=20)]
        if spec["slices"]:
            for crop, umags in planes:
                u = at_alpha(umags, alpha)
                crop.point_data["Umag"] = u
                crop.point_data["alpha"] = np.clip((U_INF - u) / 14.0, 0.0, 1.0) ** 1.2
                actors.append(pl.add_mesh(crop.copy(), scalars="Umag", cmap=FIELD_CMAP,
                                                clim=(2, 20), opacity="alpha", show_scalar_bar=False,
                                                lighting=False))
        yaw = spec["yaw"][0] + (spec["yaw"][1] - spec["yaw"][0]) * (0.5 - 0.5 * np.cos(np.pi * t))
        fx, fy, fz = spec["focal"]
        d, el = spec["dist"], spec["elev"]
        pl.camera.focal_point = spec["focal"]
        pl.camera.position = (fx + d * np.cos(el) * np.cos(yaw), fy + d * np.cos(el) * np.sin(yaw), fz + d * np.sin(el))
        pl.camera.up = (0, 0, 1) if el < 1.5 else (1, 0, 0)
        frame = pl.screenshot(return_img=True)
        Image.fromarray(frame).convert("RGB").save(workdir / f"f{k:04d}.jpg", quality=92)
    pl.close()
    # forwards then backwards (without repeating the end frames) for a seamless loop
    n = len(alphas)
    order = list(range(n)) + list(range(n - 2, 0, -1))
    for j, k in enumerate(order):
        (workdir / f"loop{j:04d}.jpg").symlink_to(workdir / f"f{k:04d}.jpg")
    mp4 = OUT / f"{name}.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", str(workdir / "loop%04d.jpg"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", str(CRF), "-preset", "slow",
                    "-movflags", "+faststart", "-an", str(mp4)], check=True)
    poster = int(15 * STEPS_PER_DEG)   # the α = 15° frame
    Image.open(workdir / f"f{poster:04d}.jpg").save(OUT / f"{name}.jpg", quality=86)
    print(f"wrote {mp4} ({mp4.stat().st_size / 1e6:.1f} MB) and its poster")


def run_render() -> None:
    walls, cps, planes = load_sweep()
    for name, spec in CLIPS.items():
        with tempfile.TemporaryDirectory() as tmp:
            render_clip(name, spec, walls, cps, planes, Path(tmp))


if __name__ == "__main__":
    run_render()
