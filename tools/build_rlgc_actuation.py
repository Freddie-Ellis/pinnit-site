"""Build the RL gust control page's control surface meshing media from the batch 2 CFD (actuator authority) cases.

Every set of deflections in batch 2 has its own snappyHexMesh mesh, solved at several flow conditions. Two outputs:
  assets/media/rlgc-remesh.mp4 (+ .jpg)    3D loop: the surfaces move (CAD bodies turned about their hinges), the wall
                                           mesh of that case appears, then its wall Cp. Symmetric deflections.
  assets/data/rlgc-sections.js             volume mesh and |U| on a spanwise section through each surface, at every solved
                                           deflection, for assets/mesh-sections.js. Starboard deflections (splitters: both).

Reads RLGustControl (a sibling of PINNit under C:\\dev): `src/data/cfd_view/actuator_effects` and `cad/uav`.
Needs pyvista, polars, ffmpeg on the PATH, and an OpenGL context (headless Linux: run under xvfb-run).
Run: python tools/build_rlgc_actuation.py [video] [sections]
"""
import base64
import json
import subprocess
import sys
import tempfile
import tomllib
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context
from pathlib import Path

import numpy as np
import polars as pl
import pyvista as pv
from PIL import Image

# ---- settings ----
SITE = Path(__file__).resolve().parents[1]
REPO = SITE.parents[1] / "RLGustControl"
CASES = REPO / "src" / "data" / "cfd_view" / "actuator_effects"
CAD = REPO / "cad" / "uav"
CONDITION = "a+09.0_b+00.0"
Q = 0.5 * 20.0 ** 2             # p is kinematic and U_inf is 20 m/s, so Cp = p / Q

# video: (mesh, deflections). Only converged solutions, since their Cp is shown
def both(name: str, angle: float) -> dict[str, float]:
    return {f"{name}_r": angle, f"{name}_l": angle}


STOPS = [
    ("batch2_000", {}),
    ("batch2_107", both("upr_splitter_flap", 40) | both("lwr_splitter_flap", 40)),
    ("batch2_113", both("upr_splitter_flap", 60) | both("lwr_splitter_flap", 60)),
    ("batch2_065", both("ibte_flap", 30)),
    ("batch2_071", both("ibte_flap", 50)),
    ("batch2_041", both("obte_flap", 15)),
    ("batch2_053", both("obte_flap", 50)),
    ("batch2_029", both("wingtip", 30)),
    ("batch2_035", both("wingtip", 50)),
    ("batch2_083", both("le_flap", -15)),
    ("batch2_095", both("le_flap", 30)),
]
SIZE = (1680, 1080)
FPS = 24
MOVE, MESH, PRESSURE, HOLD = 14, 14, 12, 14        # frames of each stage at every stop
CAMERA = dict(position=(0.921, 0.487, 0.499), focal=(0.421, 0.032, -0.021), view_angle=26)
WORKERS = 3
BG, GREY, INK = "#f3f2ee", np.array([214, 211, 203.0]), "#121418"
CP_RANGE = (-3.0, 1.0)
LINES = dict(style="wireframe", color=INK, line_width=1, opacity=0.4, lighting=False, reset_camera=False)
POSTER = 1                      # the stop whose last frame is the poster
CRF = 25

# sections: plane, window (x0, x1, z centre) in m, moving bodies, {deflection: mesh}
SECTIONS = {
    "le": ("Leading edge flap", "y_p119mm", (0.110, 0.270, -0.012), ["le_flap_r"],
           {-30: "batch2_191", -15: "batch2_197", 0: "batch2_000", 15: "batch2_203", 30: "batch2_209"}),
    "splitter": ("Splitter flaps", "y_p119mm", (0.280, 0.440, -0.019), ["upr_splitter_flap_r", "lwr_splitter_flap_r"],
                 {0: "batch2_000", 20: "batch2_101", 40: "batch2_107", 60: "batch2_113"}),
    "ibte": ("Inboard flap", "y_p119mm", (0.385, 0.545, -0.024), ["ibte_flap_r"],
             {-50: "batch2_167", -25: "batch2_173", 0: "batch2_000", 25: "batch2_179", 50: "batch2_185"}),
    "obte": ("Outboard flap", "y_p178mm", (0.370, 0.530, -0.023), ["obte_flap_r"],
             {-50: "batch2_143", -25: "batch2_149", 0: "batch2_000", 25: "batch2_155", 50: "batch2_161"}),
    "wingtip": ("Wingtip", "y_p296mm", (0.330, 0.490, -0.021), ["wingtip_r"],
                {-50: "batch2_119", -25: "batch2_125", 0: "batch2_000", 25: "batch2_131", 50: "batch2_137"}),
}
ASPECT = 16 / 9
U_MAX = 40.0                    # m/s, the top of the byte range for |U|
OUTLINE_STEP = 2                # degrees between stored outlines of a moving surface

pv.OFF_SCREEN = True


# ---- geometry (the conventions of RLGustControl's src/cfd/deflect.py) ----
def load_bodies() -> tuple[dict[str, pv.PolyData], dict[str, dict]]:
    with open(CAD / "geometry.toml", "rb") as f:
        geometry = tomllib.load(f)
    entries = geometry["fixed_bodies"] + geometry["control_surfaces"]
    bodies = {b["name"]: pv.read(CAD / b["stl"]) for b in entries}
    return bodies, {b["name"]: b["hinge"] for b in geometry["control_surfaces"]}


def deflected(body: pv.PolyData, hinge: dict | None, angle: float) -> pv.PolyData:
    """The body turned by the right-hand rule about p1 -> p2, in metres."""
    out = body.copy()
    if hinge is not None and angle:
        p1, p2 = np.array(hinge["p1"]), np.array(hinge["p2"])
        out = out.rotate_vector(p2 - p1, angle, point=p1, inplace=False)
    out.points = out.points * 1e-3
    return out


# ---- video ----
def ease(t: float) -> float:
    return t * t * (3 - 2 * t)


def cp_colours(cp: np.ndarray) -> np.ndarray:
    lut = pv.LookupTable("coolwarm_r", n_values=256)
    i = np.clip((cp - CP_RANGE[0]) / (CP_RANGE[1] - CP_RANGE[0]) * 255, 0, 255).astype(int)
    return np.asarray(lut.values)[i, :3].astype(float)


def render_stop(i: int, folder: str) -> None:
    """The frames of one stop: the CAD bodies turn from the previous stop's deflections, the mesh appears, then Cp."""
    bodies, hinges = load_bodies()
    case, angles = STOPS[i]
    previous = STOPS[i - 1][1]
    plotter = pv.Plotter(off_screen=True, window_size=list(SIZE))
    plotter.set_background(BG)
    plotter.enable_anti_aliasing("ssaa")
    plotter.camera.focal_point, plotter.camera.position = CAMERA["focal"], CAMERA["position"]
    plotter.camera.up, plotter.camera.view_angle = (0, 0, 1), CAMERA["view_angle"]
    look = dict(ambient=0.45, diffuse=0.6, show_scalar_bar=False, reset_camera=False)
    n = i * (MOVE + MESH + PRESSURE + HOLD)

    def snap(repeat: int = 1) -> None:
        nonlocal n
        plotter.reset_camera_clipping_range()
        image = Image.fromarray(plotter.screenshot(return_img=True)).convert("RGB")
        for _ in range(repeat):
            image.save(Path(folder) / f"f{n:04d}.jpg", quality=94)
            n += 1

    def add_grey(mesh: pv.PolyData):
        mesh["rgb"] = np.tile(GREY.astype(np.uint8), (mesh.n_points, 1))
        return plotter.add_mesh(mesh, scalars="rgb", rgb=True, **look)

    actors = {name: add_grey(body) for name, body in bodies.items()}
    for k in range(1, MOVE + 1):
        t = ease(k / MOVE)
        for name, actor in actors.items():
            a = previous.get(name, 0.0) * (1 - t) + angles.get(name, 0.0) * t
            turn = pv.Transform()
            if name in hinges:
                p1, p2 = np.array(hinges[name]["p1"]), np.array(hinges[name]["p2"])
                turn = turn.rotate_vector(p2 - p1, a, point=p1)
            actor.user_matrix = turn.scale(1e-3).matrix
        snap()
    plotter.clear_actors()

    walls = pv.read(CASES / f"{case}_{CONDITION}" / "walls.vtp")
    x = walls.cell_centers().points[:, 0]
    skin = walls.cell_data_to_point_data()
    colours = cp_colours(np.asarray(skin["p"]) / Q)
    px = skin.points[:, 0]
    fade = 0.03                 # length over which Cp fades in behind its front (m)
    lo, hi = x.min(), x.max()
    grey = add_grey(skin.copy())
    lines = None
    for k in range(1, MESH + 1):
        plotter.remove_actor(lines) if lines else None
        front = lo + (hi - lo) * k / MESH + 1e-6
        lines = plotter.add_mesh(walls.extract_cells(np.flatnonzero(x <= front)), **LINES)
        snap()
    for k in range(1, PRESSURE + 1):
        front = lo + (hi - lo + 2 * fade) * k / PRESSURE
        blend = np.clip((front - px) / fade, 0, 1)[:, None]
        plotter.remove_actor(grey)
        painted = skin.copy()
        painted["rgb"] = (GREY * (1 - blend) + colours * blend).astype(np.uint8)
        grey = plotter.add_mesh(painted, scalars="rgb", rgb=True, **look)
        snap(1 + HOLD if k == PRESSURE else 1)
    plotter.close()


def render_video() -> None:
    media = SITE / "assets" / "media"
    per_stop = MOVE + MESH + PRESSURE + HOLD
    with tempfile.TemporaryDirectory() as tmp:
        with ProcessPoolExecutor(WORKERS, mp_context=get_context("spawn")) as pool:
            list(pool.map(render_stop, range(len(STOPS)), [tmp] * len(STOPS)))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", f"{tmp}/f%04d.jpg",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", str(CRF), "-preset", "slow",
                        "-movflags", "+faststart", "-an", str(media / "rlgc-remesh.mp4")], check=True)
        Image.open(f"{tmp}/f{(POSTER + 1) * per_stop - 1:04d}.jpg").save(media / "rlgc-remesh.jpg", quality=82)
    print(f"rlgc-remesh.mp4: {(media / 'rlgc-remesh.mp4').stat().st_size / 1e6:.1f} MB")


# ---- sections ----
def b64(a: np.ndarray) -> str:
    return base64.b64encode(a.tobytes()).decode()


class Window:
    """A section's view, with coordinates stored as uint16 across a slightly larger box."""

    def __init__(self, x0: float, x1: float, zc: float) -> None:
        h = (x1 - x0) / ASPECT
        self.box = (x0, x1, zc - h / 2, zc + h / 2)
        m = 0.015               # margin for the cells that straddle the edge (m)
        self.lo = np.array([x0 - m, zc - h / 2 - m])
        self.span = x1 - x0 + 2 * m

    def quantise(self, xz: np.ndarray) -> np.ndarray:
        return np.clip(np.round((xz - self.lo) / self.span * 65535), 0, 65535).astype("<u2")

    def outline(self, xz: np.ndarray) -> np.ndarray:
        """The same scale without clamping, since an outline can run far outside the window."""
        return np.round((xz - self.lo) / self.span * 65535).astype("<i4")


def section_mesh(case: str, plane: str, w: Window) -> dict:
    mesh = pv.read(CASES / f"{case}_{CONDITION}" / f"{plane}.vtp")
    x0, x1, z0, z1 = w.box
    c = mesh.cell_centers().points
    keep = (c[:, 0] > x0 - 0.012) & (c[:, 0] < x1 + 0.012) & (c[:, 2] > z0 - 0.012) & (c[:, 2] < z1 + 0.012)
    offsets = pv.convert_array(mesh.GetPolys().GetOffsetsArray())
    conn = pv.convert_array(mesh.GetPolys().GetConnectivityArray())
    ids = np.flatnonzero(keep)
    polygons = [conn[offsets[i]:offsets[i + 1]] for i in ids]
    used, flat = np.unique(np.concatenate(polygons), return_inverse=True)
    speed = np.linalg.norm(mesh["U"][ids], axis=1)
    assert len(used) < 65536
    return {"n": b64(np.array([len(p) for p in polygons], np.uint8)), "i": b64(flat.astype("<u2")),
            "p": b64(w.quantise(mesh.points[used][:, [0, 2]])),
            "u": b64(np.clip(np.round(speed / U_MAX * 255), 0, 255).astype(np.uint8))}


def outline(body: pv.PolyData, y: float, w: Window) -> list[str]:
    """Closed loops of the body's cut at span y, on the scale of `Window.outline`."""
    cut = body.clean().slice(normal="y", origin=(0, y, 0))
    if cut.n_points == 0:
        return []
    cut = cut.strip(max_length=100000)
    return [b64(w.outline(simplify(cut.points[line][:, [0, 2]]))) for line in split(cut.lines)]


def simplify(xz: np.ndarray, tolerance: float = 3e-5) -> np.ndarray:
    """Drop points closer than `tolerance` (m) to the line between their kept neighbours."""
    keep = [0]
    for i in range(2, len(xz)):
        a, d = xz[keep[-1]], xz[i] - xz[keep[-1]]
        r = xz[keep[-1] + 1:i] - a
        if np.any(np.abs(r[:, 0] * d[1] - r[:, 1] * d[0]) > tolerance * max(np.hypot(*d), 1e-9)):
            keep.append(i - 1)
    return xz[keep + [len(xz) - 1]]


def split(lines: np.ndarray) -> list[np.ndarray]:
    out, i = [], 0
    while i < len(lines):
        out.append(lines[i + 1:i + 1 + lines[i]])
        i += 1 + lines[i]
    return out


def build_sections() -> None:
    bodies, hinges = load_bodies()
    cells = dict(pl.read_parquet(CASES / "setpoints.parquet").select("case", "cells").unique().iter_rows())
    out = []
    for key, (title, plane, (x0, x1, zc), moving, meshes) in SECTIONS.items():
        w = Window(x0, x1, zc)
        y = pv.read(CASES / f"batch2_000_{CONDITION}" / f"{plane}.vtp").points[:, 1].mean()
        angles = list(range(min(meshes), max(meshes) + 1, OUTLINE_STEP))
        fixed = [loop for name, b in bodies.items() if name not in moving
                 for loop in outline(deflected(b, None, 0), y, w)]
        flaps = [[loop for name in moving for loop in outline(deflected(bodies[name], hinges[name], a), y, w)]
                 for a in angles]
        out.append({"key": key, "title": title, "y": round(float(y) * 1000), "box": w.box, "lo": w.lo.tolist(),
                    "span": w.span, "fixed": fixed, "flapFrom": angles[0], "flapStep": OUTLINE_STEP, "flaps": flaps,
                    "stops": [{"deg": d, "cells": cells[c], **section_mesh(c, plane, w)} for d, c in meshes.items()]})
        print(key, y, [len(s["n"]) * 3 // 4 for s in out[-1]["stops"]])
    path = SITE / "assets" / "data" / "rlgc-sections.js"
    path.write_text("window.RLGC_SECTIONS=" + json.dumps({"uMax": U_MAX, "sections": out}, separators=(",", ":")) + ";\n",
                    encoding="utf-8")
    print(f"{path.name}: {path.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    wanted = sys.argv[1:] or ["sections", "video"]
    if "sections" in wanted:
        build_sections()
    if "video" in wanted:
        render_video()
