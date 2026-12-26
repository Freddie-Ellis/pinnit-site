"""Build the interactive 3D wing's data for the RL gust control page.

Reads the undeflected wing's wall pressure and the velocity on two cross-flow planes for the angle-of-attack sweep (batch3_000, α = 0–25°, zero sideslip) from
RLGustControl's `src/data/cfd_view`, remeshes the surface once into about 110k even triangles, and stores, per vertex, its position, normal and its Cp
at every angle (quantised to one byte), packed so that the file compresses well. Written as a small JS file (`assets/data/rlgc-wing.js`) so the page also works
opened straight from disk, where fetch() of local files is blocked.

All the cases share one surface mesh (same points), so each angle's Cp is sampled at the same remeshed vertices. The
planes also keep their points across the sweep, so they are stored once with |U| per angle.

Also carries the confirmed 48-tap layout (the taps as built on the tunnel model) and its scores, from RLGustControl's
`src/ml/taps/selections/<run>_confirmed/` (taps.csv, summary.json, actuator_observability.csv), for the tap map and the
taps on the 3D wing.
"""
import base64
import csv
import json
from pathlib import Path

import numpy as np
import pyacvd
import pyvista as pv
from scipy.spatial import cKDTree

# ---- settings ----
SITE = Path(__file__).resolve().parents[1]
CFD_VIEW = SITE.parents[1] / "RLGustControl" / "src" / "data" / "cfd_view"
ALPHAS_DEG = list(range(0, 26))             # batch3_000 sweep, zero sideslip
CASE = "batch3_000_a{a:+05.1f}_b+00.0"      # folder name pattern, e.g. batch3_000_a+15.0_b+00.0
U_INF = 20.0                                # m/s (case.json); p is kinematic, so Cp = p / (0.5 U^2)
TARGET_VERTICES = 55_000                    # even-sized remesh (pyacvd), under the 16-bit index limit; a plain
                                            # decimation leaves big triangles on the flat skin, and the colour facets
PLANFORM_TRIANGLES = 4_000                  # a coarse copy for the 2D tap map, which fills its triangles as a canvas path
CP_NEIGHBOURS = 8                          # Cp at each kept vertex: inverse-distance mean of this many original points
CP_MIN, CP_MAX = -3.0, 1.0                  # quantisation range: Cp outside it is clipped
SLICES = ["x_344mm", "x_551mm"]            # through the wing and just behind its trailing edge
SLICE_BOX = (-0.42, 0.42, -0.14, 0.2)       # y and z window kept from each plane (m)
U_MAX = 30.0                                # |U| quantisation range [0, U_MAX]
TAPS_RUN = SITE.parents[1] / "RLGustControl" / "src" / "ml" / "taps" / "selections" / "20261209-135729_C_L+C_m+C_l_confirmed"
OUT = SITE / "assets" / "data" / "rlgc-wing.js"


def b64(a: np.ndarray) -> str:
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def b64_words(a: np.ndarray) -> str:
    """16-bit values as all the low bytes, then all the high bytes, which compresses better than keeping pairs."""
    a = np.asarray(a).astype(np.uint16).ravel()
    return b64(np.concatenate([a & 255, a >> 8]).astype(np.uint8))


# The pack_* functions are undone in assets/wing-viewer.js (positions, triangles, scalars).
def pack_positions(points: np.ndarray) -> dict:
    """Every x, then y, then z, as 16-bit fractions of the largest extent (about 0.01 mm steps on the wing)."""
    lo, span = points.min(axis=0), float(np.ptp(points, axis=0).max())
    return {"lo": [float(v) for v in lo], "span": span, "q": b64_words(np.round((points - lo) / span * 65535).T)}


def pack_triangles(tris: np.ndarray) -> str:
    """The same triangles and winding, each starting at its lowest vertex and sorted by it. First corners are stored as
    steps from the triangle before, the other two as steps from the first."""
    tris = np.asarray(tris, dtype=np.int64)
    first = tris.argmin(axis=1)
    tris = np.stack([tris[np.arange(len(tris)), (first + k) % 3] for k in range(3)], axis=1)
    tris = tris[np.lexsort(tris.T[::-1])]
    return b64_words(np.concatenate([np.diff(tris[:, 0], prepend=0), tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]]))


def pack_scalars(per_angle: np.ndarray) -> str:
    """One byte per vertex per angle (rows are angles), as the change from the angle before, modulo 256."""
    a = np.asarray(per_angle).astype(np.int64)
    return b64(np.concatenate([a[:1], np.diff(a, axis=0)]).astype(np.uint8))


def load_cp_points(alpha: int) -> pv.PolyData:
    """The wall surface of one case, with Cp on its points."""
    mesh = pv.read(CFD_VIEW / CASE.format(a=float(alpha)) / "walls.vtp")
    mesh.cell_data["Cp"] = mesh.cell_data["p"] / (0.5 * U_INF ** 2)
    return mesh.cell_data_to_point_data()


def load_slice(alpha: int, name: str) -> pv.PolyData:
    """One cross-flow plane of one case, with |U| on its points."""
    mesh = pv.read(CFD_VIEW / CASE.format(a=float(alpha)) / f"{name}.vtp")
    mesh.cell_data["Umag"] = np.linalg.norm(mesh.cell_data["U"], axis=1)
    return mesh.cell_data_to_point_data()


def build_slice(name: str, centre: np.ndarray) -> dict:
    """Crop a plane to the window around the wing and sample |U| at its points for every angle."""
    first = load_slice(ALPHAS_DEG[0], name)
    first.point_data["pid"] = np.arange(first.n_points)   # carried through the crop, to sample every angle's |U|
    c = first.cell_centers().points
    y0, y1, z0, z1 = SLICE_BOX
    keep = np.flatnonzero((c[:, 1] > y0) & (c[:, 1] < y1) & (c[:, 2] > z0) & (c[:, 2] < z1))
    crop = first.extract_cells(keep).extract_surface().triangulate()
    ids = crop.point_data["pid"]
    umags = []
    for alpha in ALPHAS_DEG:
        u = load_slice(alpha, name).point_data["Umag"][ids]
        umags.append(np.round(np.clip(u / U_MAX, 0, 1) * 255).astype(np.uint8))
    tris = crop.faces.reshape(-1, 4)[:, 1:].astype(np.uint16)  # < 65,536 vertices, so 16-bit indices suffice
    print(f"{name}: {crop.n_points} vertices, {len(tris)} triangles")
    return {"name": name, "nVerts": int(crop.n_points), "nTris": int(len(tris)),
            "positions": pack_positions(crop.points - centre), "indices": pack_triangles(tris),
            "umag": pack_scalars(np.stack(umags))}


def build_taps(centre: np.ndarray) -> dict:
    """The confirmed tap layout in the same centred axes as the wing, in the order the layout was scored."""
    rows = sorted(csv.DictReader(open(TAPS_RUN / "taps.csv", encoding="utf-8")), key=lambda r: int(r["selection_order"]))
    taps = [{"n": int(r["order"]),                    # the number written on the model
             "group": r["group"], "lower": r["surface"] == "1",
             "p": [round(float(r[k]) - c, 5) for k, c in zip("xyz", centre)],
             # fraction of each load's variance left unexplained once this tap is in (fit on every run)
             "u": [round(float(r[f"unexplained_{k}"]), 5) for k in ("C_L", "C_m", "C_l")]} for r in rows]
    summary = json.loads((TAPS_RUN / "summary.json").read_text(encoding="utf-8"))
    cv = summary["cross_validated_rms_error_over_std"]["confirmed"]
    observability = [{"actuator": r["actuator"], "r2": round(float(r["seen_alone_r2"]), 3)}
                     for r in csv.DictReader(open(TAPS_RUN / "actuator_observability.csv", encoding="utf-8"))]
    return {"list": taps, "runs": summary["n_runs"], "folds": summary["folds"],
            "cvAll": {k: round(v[[n for n in v if n.endswith("_48_taps")][0]], 3) for k, v in cv.items()},
            "observability": observability}


def run_build() -> None:
    base = load_cp_points(ALPHAS_DEG[0]).triangulate().clean()
    clus = pyacvd.Clustering(base.copy())    # a copy: subdividing changes the mesh it was given
    clus.subdivide(2)                        # finer input gives the clustering even cells
    clus.cluster(TARGET_VERTICES)
    small = clus.create_mesh().compute_normals(split_vertices=False, auto_orient_normals=True)
    tree = cKDTree(base.points)
    dist, nearest = tree.query(small.points, k=CP_NEIGHBOURS)   # each kept vertex's closest original points
    weight = 1 / np.maximum(dist, 1e-6)
    weight /= weight.sum(axis=1, keepdims=True)

    cps = []
    for alpha in ALPHAS_DEG:
        full = load_cp_points(alpha).triangulate().clean()
        assert full.n_points == base.n_points, "cases must share one surface mesh"
        cp = np.clip((full.point_data["Cp"][nearest] * weight).sum(axis=1), CP_MIN, CP_MAX)
        cps.append(np.round((cp - CP_MIN) / (CP_MAX - CP_MIN) * 255).astype(np.uint8))
        print(f"alpha {alpha:2d}: Cp {cp.min():.2f} to {cp.max():.2f}")

    tris = small.faces.reshape(-1, 4)[:, 1:].astype(np.uint16)  # < 65,536 vertices, so 16-bit indices suffice
    centre = (np.array(small.bounds[::2]) + np.array(small.bounds[1::2])) / 2
    pos = (small.points - centre).astype(np.float32)
    nrm = np.clip(np.round(small.point_data["Normals"] * 127), -127, 127).astype(np.int8)
    coarse = base.decimate(1 - PLANFORM_TRIANGLES / base.n_cells)
    planform = {"positions": b64((coarse.points[:, :2] - centre[:2]).astype(np.float32)),
                "indices": b64(coarse.faces.reshape(-1, 4)[:, 1:].astype(np.uint16))}
    data = {
        "alphas": ALPHAS_DEG, "cpRange": [CP_MIN, CP_MAX], "nVerts": int(len(pos)), "nTris": int(len(tris)),
        "positions": pack_positions(pos), "normals": b64(nrm), "indices": pack_triangles(tris), "cp": pack_scalars(np.stack(cps)),
        "taps": build_taps(centre), "planform": planform,
        "uMax": U_MAX, "uInf": U_INF, "slices": [build_slice(n, centre) for n in SLICES],
        "source": "RLGustControl src/data/cfd_view, batch3_000, alpha 0-25 deg, beta 0; RANS simpleFoam k-omega SST",
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("/* Generated by tools/build_rlgc_wing.py; do not edit. */\nwindow.RLGC_WING = "
                   + json.dumps(data) + ";\n", encoding="utf-8")
    print(f"wrote {OUT}: {len(pos)} vertices, {len(tris)} triangles, {OUT.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    run_build()
