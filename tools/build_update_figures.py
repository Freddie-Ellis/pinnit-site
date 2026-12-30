"""Draw the pictures for the update posts (assets/media/updates/*.webp), one function per post.

The inputs are small extracts of each project's own data, gathered in one folder (WORK): see the note above each
function for where they come from. The two Neurolume pictures are screenshots of the viewer, cropped here.

    python tools/build_update_figures.py WORK [figure ...]
"""
import csv
import json
import re
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import font_manager
from matplotlib.collections import LineCollection, PolyCollection
from matplotlib.colors import LinearSegmentedColormap
from PIL import Image

# ---- settings ----
SITE = Path(__file__).resolve().parents[1]
WORK = Path(sys.argv[1])
OUT = SITE / "assets/media/updates"
SELECTIONS = WORK / "selections"      # RLGustControl/src/ml/taps/selections
SIZE = (8.0, 4.5)                     # inches; 1600 x 900 px
DPI = 200
BG, FG, FG2, FG3, RULE = "#f3f2ee", "#121418", "#4b5059", "#6f747c", "#d5d2ca"
ORANGE, BLUE, GREY = "#e2501f", "#1f6fd1", "#8b8f96"

font = WORK / "fonts/Inter.ttf"
if font.exists():
    font_manager.fontManager.addfont(font)
plt.rcParams.update({
    "font.family": "Inter", "font.size": 10, "figure.facecolor": BG, "axes.facecolor": BG, "savefig.facecolor": BG,
    "axes.edgecolor": FG3, "axes.linewidth": 0.7, "axes.labelcolor": FG2, "text.color": FG,
    "axes.spines.top": False, "axes.spines.right": False, "xtick.color": FG2, "ytick.color": FG2,
    "mathtext.fontset": "custom", "mathtext.rm": "Inter", "mathtext.it": "Inter:italic", "xtick.labelsize": 9, "ytick.labelsize": 9, "xtick.major.width": 0.6, "ytick.major.width": 0.6,
    "axes.titlesize": 10.5, "axes.titlelocation": "left", "axes.titlepad": 10, "lines.linewidth": 1.8,
})


def save(fig, name):
    fig.savefig(OUT / f"{name}.png", dpi=DPI)
    plt.close(fig)
    to_webp(Image.open(OUT / f"{name}.png").convert("RGB"), name)
    (OUT / f"{name}.png").unlink()


def to_webp(image, name):
    image.save(OUT / f"{name}.webp", quality=88, method=6)


def scale_bar(fig, rect, cmap, ticks, label):
    """A small colour bar: symbol above, numbers below. Pictures carry no sentences."""
    ax = fig.add_axes(rect)
    ax.imshow(np.linspace(0, 1, 256)[None], aspect="auto", cmap=cmap, extent=(0, 1, 0, 1)); ax.set_yticks([])
    ax.set_xticks(np.linspace(0, 1, len(ticks)), ticks, fontsize=8.5); ax.tick_params(length=0, pad=3, labelcolor=FG)
    for spine in ax.spines.values(): spine.set(visible=True, color="white", linewidth=0.8)
    ax.set_title(label, fontsize=9.5, pad=4, loc="center")


def grid(ax, axis="y"):
    ax.grid(axis=axis, color=RULE, lw=0.6)
    ax.set_axisbelow(True)


# ---------------------------------------------------------------- foilprint

# results/pinnit-scarce-v2-data.json: official errors, each list sorted on its own, so no test case can be identified.
def foilprint_scarce_v2():
    err = json.loads((WORK / "pinnit-scarce-v2-data.json").read_text(encoding="utf-8"))["test_errors"]
    fig, axes = plt.subplots(1, 2, figsize=SIZE, sharey=True)
    for ax, (key, title) in zip(axes, [("surface_pressure", "Surface pressure error"), ("wall_shear", "Wall shear error")]):
        for version, colour, name, up in (("scarce-v1", ORANGE, "Version 1", True), ("scarce-v2", BLUE, "Version 2", False)):
            e = np.sort(err[version][key]); m = np.median(e)
            ax.plot(np.arange(1, 201), e, color=colour)
            ax.axhline(m, color=colour, lw=1, ls=(0, (5, 4)))
            ax.text(4 if up else 198, m * (1.1 if up else 0.9), f"{name}, median {m:.2f}%", fontsize=9.5, ha="left" if up else "right", va="bottom" if up else "top")
        ax.set(yscale="log", ylim=(0.1, 40), xlim=(0, 201), title=title, xlabel="Test airfoils, lowest error first")
        ax.set_yticks([0.1, 1, 10], ["0.1%", "1%", "10%"]); ax.set_xticks([1, 50, 100, 150, 200])
        ax.tick_params(labelleft=True); grid(ax)
    fig.subplots_adjust(left=0.075, right=0.975, top=0.9, bottom=0.14, wspace=0.2)
    save(fig, "foilprint-scarce-v2")


# results/pinnit-v2-data.json: wall pressure of one fold 0 validation airfoil, and official errors sorted without names.
def foilprint_v2():
    d = json.loads((WORK / "pinnit-v2-data.json").read_text(encoding="utf-8"))
    w, err = d["wall_pressure"], d["test_errors"]
    s = np.array(w["s"]); near = (s >= 1) & (s <= 8)
    fig, (left, right) = plt.subplots(1, 2, figsize=SIZE)
    for key, colour in (("prior_v1", ORANGE), ("prior_v2", BLUE), ("cfd", FG)):
        left.plot(s[near], np.array(w[key])[near], color=colour, lw=1.6)
    left.set(xlim=(1, 8), ylim=(-0.6, -1.6), title="Wall $C_p$, upper surface", xlabel="Surface length from the leading edge")
    left.set_xticks([2, 4, 6, 8], ["2%", "4%", "6%", "8%"]); left.set_yticks([-0.6, -0.8, -1, -1.2, -1.4, -1.6], ["−0.6", "−0.8", "−1.0", "−1.2", "−1.4", "−1.6"])
    grid(left)
    keys(fig, [(0.08, FG, "CFD"), (0.155, ORANGE, "Prior, version 1"), (0.315, BLUE, "Prior, version 2")])
    for key, colour, name, up in (("full-v1", ORANGE, "Version 1", True), ("full-v2", BLUE, "Version 2", False)):
        e = np.sort(err[key]["surface_pressure"]); m = np.median(e)
        right.plot(np.arange(1, 201), e, color=colour)
        right.axhline(m, color=colour, lw=1, ls=(0, (5, 4)))
        right.text(4 if up else 198, m * (1.1 if up else 0.9), f"{name}, median {m:.2f}%", fontsize=9.5, ha="left" if up else "right", va="bottom" if up else "top")
    right.set(yscale="log", ylim=(0.05, 10), xlim=(0, 201), title="Surface pressure error", xlabel="Test airfoils, lowest error first")
    right.set_yticks([0.1, 1, 10], ["0.1%", "1%", "10%"]); right.set_xticks([1, 50, 100, 150, 200])
    grid(right)
    fig.subplots_adjust(left=0.075, right=0.975, top=0.81, bottom=0.14, wspace=0.2)
    save(fig, "foilprint-v2")


# results/pinnit-aoa-data.json: airfoils per 1 degree bin, and errors sorted without names, so no test case can be identified.
def foilprint_aoa():
    d = json.loads((WORK / "pinnit-aoa-data.json").read_text())
    bins, err = d["angle_histogram"], np.sort(d["errors"]["surface_pressure"])
    start, train, test = (np.array(bins[k]) for k in ("bin_start", "training", "test"))
    fig, (left, right) = plt.subplots(1, 2, figsize=SIZE)
    left.bar(start, train, width=0.88, align="edge", color=BLUE)
    left.bar(start, test, width=0.88, align="edge", bottom=train, color=ORANGE)
    left.set(xlim=(-5.3, 15.2), ylim=(0, 70), title="Airfoils", xlabel="Angle of attack")
    left.set_xticks([-5, 0, 5, 10, 15], ["−5°", "0°", "5°", "10°", "15°"])
    grid(left)
    keys(fig, [(0.07, BLUE, "Training"), (0.19, ORANGE, "Test")])
    right.scatter(np.arange(1, len(err) + 1), err, s=13, color=ORANGE, lw=0, clip_on=False)
    right.axhline(np.median(err), color=FG, lw=1.2, ls=(0, (5, 4)))
    right.text(4, np.median(err) * 1.13, f"Median {np.median(err):.2f}%", fontsize=9.5)
    right.set(yscale="log", ylim=(0.1, 300), xlim=(0, len(err) + 1), title="Surface pressure error", xlabel="Test airfoils, lowest error first")
    right.set_yticks([0.1, 1, 10, 100], ["0.1%", "1%", "10%", "100%"]); right.set_xticks([1, 50, 100, 150, 196])
    grid(right)
    fig.subplots_adjust(left=0.065, right=0.975, top=0.81, bottom=0.14, wspace=0.2)
    save(fig, "foilprint-aoa")


# results/pinnit-test-errors.json: each list is sorted on its own, so no test case can be identified.
def foilprint_scarce():
    err = json.loads((WORK / "pinnit-test-errors.json").read_text())
    fig, axes = plt.subplots(1, 3, figsize=SIZE, sharey=True)
    x = np.arange(1, 201) / 2
    for ax, (key, title) in zip(axes, [("velocity", "Velocity"), ("surface_pressure", "Surface pressure"), ("wall_shear", "Wall shear")]):
        ax.fill_between(x, err["full"][key], err["scarce"][key], color=ORANGE, alpha=0.12, lw=0)
        ax.plot(x, err["full"][key], color=BLUE)
        ax.plot(x, err["scarce"][key], color=ORANGE)
        ax.set(yscale="log", xlim=(0, 100), ylim=(0.1, 40), title=title)
        ax.set_xticks([0, 50, 100], ["0", "50", "100"])
        ax.set_yticks([0.1, 1, 10], ["0.1%", "1%", "10%"])
        grid(ax)
    axes[0].set_ylabel("Error of one airfoil")
    axes[1].set_xlabel("Percentage of the 200 test airfoils, lowest error first")
    axes[0].text(6, 13, "200 training airfoils", color=FG, fontsize=9.5)
    axes[0].text(6, 8.2, "800 training airfoils", color=FG, fontsize=9.5)
    axes[0].plot([1, 4.5], [14, 14], color=ORANGE, lw=3, solid_capstyle="butt")
    axes[0].plot([1, 4.5], [8.8, 8.8], color=BLUE, lw=3, solid_capstyle="butt")
    fig.subplots_adjust(left=0.09, right=0.975, top=0.9, bottom=0.14, wspace=0.16)
    save(fig, "foilprint-scarce")


# foilprint-case/*.npz: CFD and prediction on the mesh of one fold 0 validation airfoil, from tools/predict_foilprint_cases.py
# (a cross-validation model, so the airfoil was not used to train it). It is the scroll story's second airfoil.
SPEED_FULL = 0.6        # change in speed at full colour, as a fraction of the free stream
DIFF_FULL = 0.0025      # difference at full colour, same unit
DIVERGING = LinearSegmentedColormap.from_list("div", ["#0f3f8a", BLUE, BG, ORANGE, "#9c2f0c"])


def foilprint_full():
    from scipy.interpolate import LinearNDInterpolator
    from scipy.spatial import Delaunay
    d = np.load(next((WORK / "foilprint-case").glob("*.npz")))
    pos = d["pos"]
    near = (pos[:, 0] > -0.6) & (pos[:, 0] < 1.7) & (np.abs(pos[:, 1]) < 0.6)
    mesh = Delaunay(pos[near])
    view = (-0.26, 1.36, -0.123, 0.18)
    X, Y = np.meshgrid(np.linspace(*view[:2], 3200), np.linspace(view[3], view[2], 598))
    at = lambda f: LinearNDInterpolator(mesh, f[near])(X, Y)
    speed = lambda f: np.hypot(f[:, 0], f[:, 1])
    cfd, pred = at(speed(d["truth"])), at(speed(d["pred"]))
    foil = at(d["surface"].astype(float)) > 0.999     # inside, every triangle joins wall points only
    fig = plt.figure(figsize=SIZE)
    rows = ((cfd - 1, SPEED_FULL, "CFD"),
            (pred - 1, SPEED_FULL, "foilprint"),
            (pred - cfd, DIFF_FULL, "Difference"))
    for k, (field, full, name) in enumerate(rows):
        ax = fig.add_axes((0, (2 - k) / 3, 1, 1 / 3)); ax.axis("off")
        rgb = DIVERGING(np.clip(field / full, -1, 1) / 2 + 0.5)[..., :3]
        rgb[foil] = (0.16, 0.16, 0.16)
        ax.imshow(rgb, aspect="auto", interpolation="antialiased")
        ax.text(0.022, 0.9, name, transform=ax.transAxes, va="top", fontsize=11)
        if k: fig.add_artist(plt.Line2D([0, 1], [1 - k / 3] * 2, color=BG, lw=3))
    scale_bar(fig, (0.835, 0.925, 0.12, 0.013), DIVERGING, ("0.4", "1", "1.6"), "$|u|/U_\\infty$")
    scale_bar(fig, (0.835, 0.258, 0.12, 0.013), DIVERGING, ("−0.0025", "0", "0.0025"), "$\\Delta|u|/U_\\infty$")
    save(fig, "foilprint-full")


# wall.npz: the wall nodes of the 160 fold 0 validation airfoils from foilprint's v3 cache.
# drag_out.npz: the panel method evaluated just inside the wall, and pressure drag before and after the correction,
# recomputed with runs/flow/full-fold0-walllaw-dragproj (matches its recorded R2 of 0.782 and 0.982).
def foilprint_normals():
    z, d = np.load(WORK / "wall.npz"), np.load(WORK / "drag_out.npz")
    i = NORMALS_CASE
    pos, normal, cfd, outside, inside = z[f"{i}__position"], z[f"{i}__normals"], z[f"{i}__target"][:, 2], z[f"{i}__prior"][:, 2], d[f"{i}_in"]
    fig, axes = plt.subplots(1, 2, figsize=SIZE, sharey=True)
    for ax, prior, title in zip(axes, (inside, outside), ("Before: prior read inside the airfoil", "After: prior read outside the airfoil")):
        for side in (normal[:, 1] >= 0, normal[:, 1] < 0):
            o = np.flatnonzero(side)[np.argsort(pos[side, 0])]
            ax.plot(pos[o, 0], cfd[o], color=FG, lw=1.6)
            ax.plot(pos[o, 0], prior[o], "o", ms=1.9, mec="none", color=ORANGE)
        ax.set(title=title, xlim=(-0.02, 1.02), xlabel="Position along the chord")
        ax.set_xticks([0, 0.5, 1])
        grid(ax)
    lo = min(cfd.min(), outside.min()); axes[0].set_ylim(1.25, max(lo * 1.08, -6))
    axes[0].set_ylabel("Surface pressure coefficient")
    axes[1].plot([0.55, 0.62], [lo * 0.95] * 2, color=FG, lw=2.4); axes[1].text(0.65, lo * 0.95, "CFD", va="center")
    axes[1].plot([0.55, 0.62], [lo * 0.85] * 2, color=ORANGE, lw=2.4, ls=(0, (0.6, 0.6))); axes[1].text(0.65, lo * 0.85, "Prior", va="center")
    fig.subplots_adjust(left=0.09, right=0.975, top=0.9, bottom=0.14, wspace=0.08)
    save(fig, "foilprint-normals")


NORMALS_CASE = 0


def foilprint_drag():
    r = np.load(WORK / "drag_out.npz")["R"] * 1e4   # drag counts
    fig, axes = plt.subplots(1, 2, figsize=SIZE, sharex=True, sharey=True)
    for ax, col, title in zip(axes, (1, 2), ("From the predicted pressure, R² 0.78", "After the correction, R² 0.98")):
        lim = (r[:, :3].min() - 10, r[:, :3].max() + 10)
        ax.plot(lim, lim, color=FG3, lw=0.9)
        ax.scatter(r[:, 0], r[:, col], s=26, color=ORANGE if col == 1 else BLUE, edgecolor=BG, lw=0.6, alpha=0.9)
        ax.set(xlim=lim, ylim=lim, title=title, xlabel="CFD pressure drag (counts)", aspect="equal")
        grid(ax, "both")
    axes[0].set_ylabel("Predicted pressure drag (counts)")
    fig.subplots_adjust(left=0.1, right=0.97, top=0.9, bottom=0.13, wspace=0.1)
    save(fig, "foilprint-drag")


# shape_out.npz: six fold 0 validation outlines and the shape autoencoder's reconstructions (runs/shape_ae/full-20261211-183501).
def foilprint_shape():
    d = np.load(WORK / "shape_out.npz")
    fig, axes = plt.subplots(3, 2, figsize=SIZE)
    for k, (ax, true, pred) in enumerate(zip(axes.T.flat, d["true"], d["pred"])):
        ax.plot(*np.vstack([true, true[:1]]).T, color=FG, lw=1.3)
        ax.plot(*pred[::2].T, "o", ms=2.6, mec="none", color=ORANGE)
        ax.set(xlim=(-0.02, 1.02), ylim=(-0.13, 0.16), aspect="equal"); ax.axis("off")
    fig.lines += [plt.Line2D([0.05, 0.085], [0.945] * 2, color=FG, lw=1.3, transform=fig.transFigure),
                  plt.Line2D([0.26, 0.272, 0.284], [0.945] * 3, color=ORANGE, lw=0, marker="o", ms=3.4, mec="none", transform=fig.transFigure)]
    fig.text(0.095, 0.945, "Validation airfoil", va="center"); fig.text(0.295, 0.945, "Decoded from 16 numbers", va="center")
    fig.subplots_adjust(left=0.03, right=0.97, top=0.9, bottom=0.02, wspace=0.06, hspace=0.02)
    save(fig, "foilprint-shape")


def dumbbells(ax, rows, colours, fmt="{:g}"):
    """One row per measure: (name, values in the order of colours)."""
    for y, (name, values) in enumerate(rows):
        ax.plot([min(values), max(values)], [y, y], color=RULE, lw=2.4, zorder=1)
        for v, colour in zip(values, colours):
            ax.plot(v, y, "o", ms=9, mfc=colour, mec=BG, mew=1.2, zorder=3)
    ax.set_yticks(range(len(rows)), [r[0] for r in rows]); ax.set_ylim(len(rows) - 0.5, -0.5)
    ax.tick_params(axis="y", length=0, labelsize=10); ax.spines["left"].set_visible(False); grid(ax, "x")


def keys(fig, items, y=0.945, size=9):
    """A legend across the top: (x, colour, label)."""
    for x, colour, label in items:
        fig.lines.append(plt.Line2D([x], [y], marker="o", ms=size, mfc=colour, mec=BG, mew=1.2, transform=fig.transFigure))
        fig.text(x + 0.016, y, label, va="center")


# docs/history.md, 11 December: full-20261211-193352 against full-fold0-wallfactor.
def foilprint_no_slip():
    fig, (a, b) = plt.subplots(1, 2, figsize=SIZE, width_ratios=(1, 1.05))
    d = np.logspace(-7, -1, 300); delta = 5e-5
    a.plot(d, d / (d + delta), color=ORANGE, lw=2.4)
    a.axvline(1e-6, color=FG3, lw=1, ls=(0, (4, 3))); a.text(1.4e-6, 0.72, "First mesh\npoint", color=FG2, fontsize=9.5, va="center")
    a.set(xscale="log", xlim=(1e-7, 1e-1), ylim=(0, 1.03), xlabel="Wall distance $d$ / chord", title="$\\phi(d) = d\\,/\\,(d+\\delta)$"); grid(a)
    dumbbells(b, [("Wall shear", (118.6, 7.18)), ("Surface pressure", (6.16, 3.79)), ("Field pressure", (3.60, 2.49)), ("Velocity", (1.73, 0.83))], (GREY, ORANGE))
    b.set(xscale="log", xlim=(0.5, 200), xlabel="Relative L2 error"); b.set_xticks([1, 10, 100], ["1%", "10%", "100%"]); b.minorticks_off()
    keys(fig, [(0.62, GREY, "Without"), (0.75, ORANGE, "With $\\phi(d)$")])
    fig.subplots_adjust(left=0.07, right=0.97, top=0.88, bottom=0.14, wspace=0.42)
    save(fig, "foilprint-no-slip")


# metrics.json of full-fold0-walllaw and its -phys and -force variants.
def foilprint_physics_loss():
    fig, axes = plt.subplots(1, 2, figsize=SIZE)
    x = np.arange(3)
    for ax, title, phys, force in ((axes[0], "Validation score", (87.68, 87.18, 77.78), (87.68, 87.39, 77.12)),
                                   (axes[1], "Surface pressure error, %", (3.56, 4.04, 5.17), (3.56, 6.00, 13.98))):
        ax.plot(x, phys, "-o", color=BLUE, ms=8, mec=BG, mew=1.2); ax.plot(x, force, "-o", color=ORANGE, ms=8, mec=BG, mew=1.2)
        ax.plot(0, phys[0], "o", ms=9, mfc=FG, mec=BG, mew=1.2)
        ax.set(title=title, xlabel="Loss weight", xlim=(-0.2, 2.2)); ax.set_xticks(x, ["0", "0.01", "0.1"]); grid(ax)
    axes[0].set_ylim(70, 90); axes[1].set_ylim(0, 15)
    axes[1].text(1.62, 11.6, "Pressure force", ha="right"); axes[1].text(1.62, 3.6, "RANS residual", ha="center")
    fig.subplots_adjust(left=0.07, right=0.97, top=0.9, bottom=0.14, wspace=0.18)
    save(fig, "foilprint-physics-loss")


# docs/history.md, 15 December: full-fold0-nearwall, full-fold0-nearestwall and full-fold0-long50k-nearwall.
def foilprint_nearest_wall():
    fig, ax = plt.subplots(figsize=SIZE)
    dumbbells(ax, [("Wall shear", (2.46, 1.72, 1.68)), ("Field pressure", (2.33, 1.94, 1.64)), ("Surface pressure", (2.03, 1.82, 1.42)),
                   ("Velocity", (0.95, 0.64, 0.83))], (GREY, BLUE, ORANGE))
    ax.set(xlim=(0, 2.6), xlabel="Relative L2 error, %")
    keys(fig, [(0.175, GREY, "Before, 26 min"), (0.4, BLUE, "Before, trained for 4 h"), (0.69, ORANGE, "With wall inputs, 32 min")])
    fig.subplots_adjust(left=0.165, right=0.97, top=0.88, bottom=0.14)
    save(fig, "foilprint-nearest-wall")


# stall.npz: the CFD of one training split airfoil (fold 4). fold4_drag.csv: drag of the fold's 160 validation airfoils.
def foilprint_stall():
    from scipy.interpolate import LinearNDInterpolator
    from scipy.spatial import Delaunay
    d = np.load(WORK / "stall.npz"); pos = d["pos"]
    near = (pos[:, 0] > -0.7) & (pos[:, 0] < 1.9) & (np.abs(pos[:, 1]) < 1.3); mesh = Delaunay(pos[near])
    view = (-0.2, 1.3, -0.79, 0.55)
    X, Y = np.meshgrid(np.linspace(*view[:2], 1700), np.linspace(view[3], view[2], 1519))
    at = lambda f: LinearNDInterpolator(mesh, f[near])(X, Y)
    speed, foil = at(d["speed"]), at(d["surface"].astype(float)) > 0.999
    fig = plt.figure(figsize=SIZE)
    ax = fig.add_axes((0.03, 0.14, 0.42, 0.67)); ax.axis("off")
    rgb = DIVERGING(np.clip((speed - 1) / SPEED_FULL, -1, 1) / 2 + 0.5)[..., :3]; rgb[foil] = (0.16, 0.16, 0.16)
    ax.imshow(rgb, aspect="auto"); ax.set_title("CFD, 5.2% thick, α = −4.4°")
    scale_bar(fig, (0.045, 0.21, 0.13, 0.02), DIVERGING, ("0.4", "1", "1.6"), "$|u|/U_\\infty$")
    with open(WORK / "fold4_drag.csv") as f: r = np.array([(float(q["cd_true"]), float(q["cd_pred"])) for q in csv.DictReader(f)])
    ax = fig.add_axes((0.555, 0.14, 0.415, 0.415 * 16 / 9 * 0.908)); out = r[:, 0] - r[:, 1] > 0.01
    ax.plot([0, 0.05], [0, 0.05], color=FG3, lw=0.9)
    ax.scatter(*r[~out].T, s=22, color=BLUE, edgecolor=BG, lw=0.6); ax.scatter(*r[out].T, s=48, color=ORANGE, edgecolor=BG, lw=0.8)
    ax.set(xlim=(0, 0.05), ylim=(0, 0.05), xlabel="CFD $C_D$", ylabel="Predicted $C_D$", title="160 validation airfoils"); ax.set_xticks([0, 0.02, 0.04]); ax.set_yticks([0, 0.02, 0.04]); grid(ax, "both")
    save(fig, "foilprint-stall")


# ------------------------------------------------------------- RL gust control

FLAPS = {   # control surface: STL name part, short label
    "wingtip": "Wingtip", "le_flap": "LEFlap", "obte_flap": "OBTEFlap", "ibte_flap": "IBTEFlap",
}
R2_MAP = LinearSegmentedColormap.from_list("r2", ["#ffffff", "#f6c9b7", ORANGE])


def wing_outline(ax, r2):
    """Plan view of the wing, with each control surface shaded by how well the taps give its deflection."""
    import pyvista as pv
    for path in sorted((WORK / "rl/cad/uav").glob("*.STL")):
        if "Splitter" in path.name:
            continue
        mesh = pv.read(path)
        tri = mesh.points[mesh.faces.reshape(-1, 4)[:, 1:]][:, :, :2]
        name = next((k for k, v in FLAPS.items() if re.search(rf"- (Mirror)?{v}\^", path.name)), None)
        if name is None:
            face, z = "#e1ded6", 1
        else:
            face, z = R2_MAP(np.clip(r2[f"{name}_{'l' if 'Mirror' in path.name else 'r'}"], 0, 1)), 2
        ax.add_collection(PolyCollection(tri[:, :, ::-1], facecolors=face, edgecolors=face, lw=0.35, zorder=z))
    ax.set(xlim=(-335, 335), ylim=(515, -35), aspect="equal"); ax.axis("off")


def taps(name):
    with open(WORK / f"taps_{name}.csv") as f:
        return [(float(r["y"]) * 1e3, float(r["x"]) * 1e3, r["group"]) for r in csv.DictReader(f)]


def observability(run):
    folder = next(SELECTIONS.glob(run))
    with open(folder / "actuator_observability.csv") as f:
        return {r["actuator"]: float(r["seen_alone_r2"]) for r in csv.DictReader(f)}


def wing_pair(name, left, right, accent):
    fig = plt.figure(figsize=SIZE)
    for k, (tap_file, run, title) in enumerate((left, right)):
        ax = fig.add_axes((0.01 + 0.5 * k, 0.13, 0.48, 0.74))
        r2 = observability(run); wing_outline(ax, r2)
        for y, x, group in taps(tap_file):
            hot = group in accent
            ax.plot(y, x, "o", ms=5.6 if hot else 3.6, mfc=BLUE if hot else FG, mec="white", mew=0.7, zorder=5)
        for surf, (dy, x) in {"le_flap": (188, 95), "obte_flap": (190, 497), "ibte_flap": (90, 497)}.items():
            for side, sgn in (("l", -1), ("r", 1)):
                ax.text(sgn * dy, x, f"{max(r2[f'{surf}_{side}'], 0):.2f}", ha="center", va="center", fontsize=9.5, color=FG)
        fig.text(0.035 + 0.5 * k, 0.93, title, fontsize=10.5)
    scale_bar(fig, (0.035, 0.065, 0.13, 0.022), R2_MAP, ("0", "1"), "R²")
    fig.lines.append(plt.Line2D([0.647], [0.076], marker="o", ms=5.6, mfc=BLUE, mec="white", mew=0.7, transform=fig.transFigure))
    fig.text(0.66, 0.066, ACCENT_LABEL[name], fontsize=9, color=FG2)
    save(fig, name)


ACCENT_LABEL = {"rl-actuator-taps": "The 12 taps that changed", "rl-confirmed-taps": "Taps chosen for the control surfaces"}


def rl_actuator_taps():
    wing_pair("rl-actuator-taps", ("uniform", "20261125-145030*", "Uniform taps"), ("actuator", "20261125-155004*", "Chosen for the control surfaces"), {"uniform", "actuator"})


def rl_confirmed_taps():
    wing_pair("rl-confirmed-taps", ("actuator", "20261125-155004*", "November layout"), ("confirmed", "20261209*", "Layout built into the wing"), {"actuator"})


# src/data/cfd_view/batch3_000_a+20.0_b+00.0, extracted from Isaac Emery's CFD.
def rl_vortex():
    import pyvista as pv
    folder = WORK / "rl/src/data/cfd_view/batch3_000_a+20.0_b+00.0"
    pv.OFF_SCREEN = True
    pl = pv.Plotter(off_screen=True, window_size=(1600, 900)); pl.set_background(BG)
    walls = pv.read(folder / "walls.vtp"); pl.add_mesh(walls, color="#d9d6ce", smooth_shading=True, specular=0.15)
    cmap = LinearSegmentedColormap.from_list("speed", ["#0f2f66", BLUE, "#dfe6ee", "#f3b39c", ORANGE])
    for mm in ("136", "240", "344", "447"):
        s = pv.read(folder / f"x_{mm}mm.vtp")
        if "U" in s.cell_data: s = s.cell_data_to_point_data()
        s["speed"] = np.linalg.norm(s["U"], axis=1) / 20
        s = s.clip_box((-9, 9, -0.34, 0.34, -0.05, 0.17), invert=False)
        pl.add_mesh(s, scalars="speed", clim=(0.4, 1.5), cmap=cmap, opacity=0.95, show_scalar_bar=False, lighting=False)
    pl.camera_position = [(-0.62, -0.62, 0.62), (0.24, 0.0, 0.03), (0, 0, 1)]; pl.camera.zoom(1.22)
    pl.enable_anti_aliasing("ssaa")
    im = pl.screenshot(return_img=True); pl.close()
    fig = plt.figure(figsize=SIZE)
    ax = fig.add_axes((0, 0, 1, 1)); ax.imshow(im, aspect="auto"); ax.axis("off")
    scale_bar(fig, (0.8, 0.09, 0.15, 0.018), cmap, ("0.4", "1.5"), "$|u|/U_\\infty$")
    save(fig, "rl-vortex")


# wall pressure of the 20 degree CFD case (Isaac Emery) and the 25 November layout, taps_uniform.csv.
def rl_vortex_taps():
    import pyvista as pv
    walls = pv.read(WORK / "rl/src/data/cfd_view/batch3_000_a+20.0_b+00.0/walls.vtp").triangulate()
    if "p" in walls.point_data: walls = walls.point_data_to_cell_data()
    walls = walls.compute_normals(cell_normals=True, point_normals=False, auto_orient_normals=False, consistent_normals=False)
    tri = walls.points[walls.faces.reshape(-1, 4)[:, 1:]]; cp = np.asarray(walls["p"]) / (0.5 * 20 ** 2)
    order = np.argsort(tri[:, :, 2].mean(1))      # the upper skin is drawn last
    cmap = LinearSegmentedColormap.from_list("cp", [ORANGE, "#f6c9b7", "#f1efe9"])
    fig = plt.figure(figsize=SIZE); ax = fig.add_axes((0.02, 0.03, 0.62, 0.94))
    ax.add_collection(PolyCollection(tri[order][:, :, 1::-1] * 1e3, array=cp[order], cmap=cmap, clim=(-3, 0), edgecolors="face", lw=0.2, rasterized=True))
    ax.set(xlim=(-335, 335), ylim=(515, -35), aspect="equal"); ax.axis("off")
    style = {"greedy": (FG, "Greedy", 16), "LEV": (BLUE, "Along the vortices", 20), "uniform": ("white", "Uniform", 12)}
    for y, x, group in taps("uniform"):
        ax.plot(y, x, "o", ms=6.6, mfc=style[group][0], mec=FG if group == "uniform" else "white", mew=0.8, zorder=5)
    for k, (colour, label, n) in enumerate((style["LEV"], style["greedy"], style["uniform"])):
        y = 0.68 - 0.075 * k
        fig.lines.append(plt.Line2D([0.7], [y], marker="o", ms=8, mfc=colour, mec=FG if colour == "white" else "white", mew=0.8, transform=fig.transFigure))
        fig.text(0.72, y, f"{label}, {n}", va="center", fontsize=11)
    scale_bar(fig, (0.7, 0.36, 0.18, 0.022), cmap, ("−3", "0"), "$C_p$, α = 20°")
    save(fig, "rl-vortex-taps")


# Sizes from docs/ml_timeline.md: about 15,000 weights against 122 training runs of about 50 taps.
def rl_autoencoder():
    fig, axes = plt.subplots(1, 2, figsize=SIZE, width_ratios=(15, 6))
    for ax, n, cols, colour, title in zip(axes, (150, 60), (15, 6), (ORANGE, BLUE), ("Weights, about 15,000", "Data values, about 6,000")):
        for i in range(n):
            ax.add_patch(plt.Rectangle((i % cols, i // cols), 0.84, 0.84, color=colour, lw=0))
        ax.set(xlim=(-0.1, cols), ylim=(10.05, -0.15), aspect="equal", anchor="W"); ax.axis("off"); ax.set_title(title)
    fig.text(0.045, 0.045, "1 square = 100", fontsize=9.5, color=FG2)
    fig.subplots_adjust(left=0.045, right=0.95, top=0.87, bottom=0.12, wspace=0.12)
    save(fig, "rl-autoencoder")


def rl_controller():
    fig = plt.figure(figsize=SIZE); ax = fig.add_axes((0, 0, 1, 1)); ax.set(xlim=(0, 16), ylim=(0, 9)); ax.axis("off")
    def box(x, y, w, h, title, sub, colour=FG):
        ax.add_patch(plt.Rectangle((x, y), w, h, fc="white", ec=colour, lw=1.4))
        ax.text(x + w / 2, y + h / 2 + (0.24 if sub else 0), title, ha="center", va="center", fontsize=12)
        if sub: ax.text(x + w / 2, y + h / 2 - 0.36, sub, ha="center", va="center", fontsize=9, color=FG2)
    def arrow(points, label=None, at=None, ha="center", colour=FG2):
        xs, ys = zip(*points)
        ax.plot(xs[:-1] + (xs[-1],), ys, color=colour, lw=1.4, solid_joinstyle="miter")
        ax.annotate("", points[-1], points[-2], arrowprops=dict(arrowstyle="-|>", color=colour, lw=1.4, shrinkA=0, shrinkB=0))
        if label: ax.text(*at, label, fontsize=9.5, color=FG2, ha=ha, va="center")
    ax.add_patch(plt.Rectangle((0.5, 5.0), 15, 3.5, fc="none", ec=RULE, lw=1.2)); ax.text(0.7, 8.17, "Tunnel laptop", fontsize=9.5, color=FG3, va="center")
    ax.add_patch(plt.Rectangle((0.5, 0.5), 15, 3.5, fc="none", ec=RULE, lw=1.2)); ax.text(0.7, 0.83, "Learner", fontsize=9.5, color=FG3, va="center")
    box(1.2, 5.7, 3.6, 1.7, "Wing", "in the wind tunnel"); box(9.6, 5.7, 4.2, 1.7, "Actor", "short history of taps", ORANGE)
    box(1.2, 1.4, 3.6, 1.7, "Replay buffer", ""); box(9.6, 1.4, 4.2, 1.7, "Twin critics", "taps and measured loads", BLUE)
    arrow([(4.8, 7.0), (9.6, 7.0)], "Pressure taps", (7.2, 7.3)); arrow([(9.6, 6.1), (4.8, 6.1)], "12 surface commands", (7.2, 5.78))
    arrow([(3.0, 5.7), (3.0, 3.1)], "Taps, commands, loads", (3.2, 4.5), "left")
    arrow([(4.8, 2.25), (9.6, 2.25)], "Batches", (7.2, 2.55)); arrow([(11.7, 3.1), (11.7, 5.7)], "Updated weights", (11.9, 4.5), "left")
    save(fig, "rl-controller")


# ------------------------------------------------------------------ TL-PINNs

# sig_*.npz: the cross-stream velocity at (2, 0) from the DNS and from the saved TL-PINN. No DNS data is published.
def tlpinns(tag, name):
    s = np.load(WORK / f"sig_{tag}.npz")
    fig, ax = plt.subplots(figsize=SIZE)
    ax.plot(s["t"], s["dns"], color=GREY, lw=5, alpha=0.45, solid_capstyle="round")
    ax.plot(s["t"], s["p"], color=ORANGE, lw=1.8)
    k = np.abs(s["t"][:, None] - s["ts"]).argmin(0)
    ax.plot(s["t"][k], s["dns"][k], "o", ms=9, mfc=FG, mec=BG, mew=1.5, zorder=5)
    top = np.abs(s["dns"]).max() * 1.55
    ax.set(xlim=(-0.3, 20.3), ylim=(-top / 1.25, top), xlabel="Time", ylabel="Cross-stream velocity behind the cylinder")
    ax.set_xticks([0, 5, 10, 15, 20]); grid(ax)
    y = top * 0.88
    for x, draw, label in ((0.2, dict(color=GREY, lw=5, alpha=0.45), "Simulation"), (4.6, dict(color=ORANGE, lw=1.8), "Fine tuned network")):
        ax.plot([x, x + 0.8], [y, y], **draw); ax.text(x + 1.1, y, label, va="center")
    ax.plot([11.2], [y], "o", ms=9, mfc=FG, mec=BG, mew=1.5); ax.text(11.8, y, "Training snapshots", va="center")
    fig.subplots_adjust(left=0.1, right=0.975, top=0.96, bottom=0.13)
    save(fig, name)


def tlpinns_five(): tlpinns("25x10x5", "tlpinns-five")


# field.npz: cross-stream velocity at t = 0 from the DNS and from the saved network, on a regular grid.
def tlpinns_four():
    f = np.load(WORK / "field.npz")
    cmap = LinearSegmentedColormap.from_list("div", ["#0f3f8a", BLUE, "#eceae4", ORANGE, "#9c2f0c"])
    fig, axes = plt.subplots(1, 3, figsize=SIZE)
    lim = np.abs(f["dns"]).max()
    diff = 0.04     # the difference at full colour; the fields run to 0.57, in units of the free stream speed
    for ax, a, lim, title in zip(axes, (f["dns"], f["net"], f["net"] - f["dns"]), (lim, lim, diff),
                                 ("Simulation, ±0.57", "Fine tuned network, ±0.57", "Difference, ±0.04")):
        # The flow runs up the picture, so that the three fields fit side by side.
        ax.imshow(a.T, origin="lower", extent=(-2, 2, 1, 8), cmap=cmap, vmin=-lim, vmax=lim, interpolation="bilinear")
        ax.set_title(title); ax.axis("off")
    xy = f["xy"]; axes[0].plot(xy[:, 1], xy[:, 0], "o", ms=3.4, mfc=FG, mec="white", mew=0.5, clip_on=False)
    fig.subplots_adjust(left=0.02, right=0.98, top=0.92, bottom=0.03, wspace=0.05)
    save(fig, "tlpinns-four")


# sig_first.npz: v at (2, 0) from the DNS and from the saved models base_150_1000 and base_100_10000_TL150_1000.
def tlpinns_first():
    s = np.load(WORK / "sig_first.npz"); t = s["t"]
    fig, ax = plt.subplots(figsize=SIZE)
    ax.plot(t, s["dns"], color=GREY, lw=5, alpha=0.45, solid_capstyle="round")
    ax.plot(t, s["base_150_1000"], color=BLUE); ax.plot(t, s["base_100_10000_TL150_1000"], color=ORANGE)
    ax.set(xlim=(-0.3, 20.3), ylim=(-0.65, 0.82), xlabel="Time", ylabel="$v\\,/\\,U_\\infty$"); ax.set_xticks([0, 5, 10, 15, 20]); grid(ax)
    for x, draw, label in ((0.2, dict(color=GREY, lw=5, alpha=0.45), "Simulation"), (4.6, dict(color=BLUE), "From scratch"), (9.4, dict(color=ORANGE), "Fine tuned from Re = 100")):
        ax.plot([x, x + 0.8], [0.74] * 2, **draw); ax.text(x + 1.1, 0.74, label, va="center")
    fig.subplots_adjust(left=0.09, right=0.975, top=0.96, bottom=0.13)
    save(fig, "tlpinns-first")


# ----------------------------------------------------------------- Sporeling

def sporeling_learning():
    text = (SITE / "assets/data/sporeling-learning.js").read_text()
    data = json.loads(text[text.index("{"):text.rindex("}") + 1])
    fig, axes = plt.subplots(1, 3, figsize=SIZE, sharey=True)
    for ax, (key, title) in zip(axes, [("never", "Nothing changes"), ("everyLife", "Changes every life"), ("withinLife", "Swaps during a life")]):
        d = data[key]; g = np.arange(21)
        ax.fill_between(g, d["luckLow"], d["luckHigh"], color=GREY, alpha=0.25, lw=0)
        for run in d["runs"]: ax.plot(g, run, color=ORANGE, lw=0.9, alpha=0.5)
        ax.plot(g, d["average"], color=ORANGE, lw=2.6)
        ax.set(title=title, xlim=(0, 20), ylim=(0, 1.03)); ax.set_xticks([0, 10, 20]); grid(ax)
    axes[0].set_ylabel("Average learning speed"); axes[1].set_xlabel("Generation")
    axes[0].text(20, 0.2, "Range from luck alone", ha="right", fontsize=9, color=FG2)
    fig.subplots_adjust(left=0.08, right=0.975, top=0.9, bottom=0.14, wspace=0.1)
    save(fig, "sporeling-learning")


# Best spore of each generation in the two "cheap" breeding runs (sporeling/runs/breeding, seed 0).
CHEAP_PRACTICE = [111, 172, 159, 183, 175, 197, 198, 210, 242, 268, 268, 317, 316, 320, 333, 349, 355, 338, 352, 346, 340, 358, 351, 354, 356, 341, 360, 348, 369, 356, 367, 356, 354, 362, 367, 367, 361, 381, 382, 381]
CHEAP_NONE = [113, 121, 147, 166, 170, 192, 194, 212, 213, 218, 218, 223, 260, 305, 375, 376, 373, 375, 377, 375, 377, 393, 395, 395, 392, 393, 391, 400, 429, 431, 434, 437, 430, 433, 432, 435, 429, 439, 437, 427]


def sporeling_practice():
    fig, ax = plt.subplots(figsize=SIZE); g = np.arange(1, 41)
    ax.plot(g, CHEAP_NONE, color=ORANGE, lw=2.4); ax.plot(g, CHEAP_PRACTICE, color=BLUE, lw=2.4)
    ax.axhline(46, color=FG3, lw=1, ls=(0, (4, 3))); ax.text(40.4, 54, "Best swimmer from the open world", fontsize=9.5, color=FG2, ha="right")
    ax.text(40.6, 430, "Bred without\npractice", va="center"); ax.text(40.6, 372, "Bred with\npractice", va="center")
    ax.set(xlim=(1, 40), ylim=(0, 480), xlabel="Generation", ylabel="Distance swum per unit of energy")
    ax.set_xticks([1, 10, 20, 30, 40]); grid(ax)
    fig.subplots_adjust(left=0.09, right=0.85, top=0.96, bottom=0.13)
    save(fig, "sporeling-practice")


# births_by_line.json: births per world by founding ancestor, counted from the ten-world run's records.
def sporeling_lineage():
    births = json.loads((WORK / "births_by_line.json").read_text())
    fig, ax = plt.subplots(figsize=SIZE)
    for w in range(1, 12):
        lines = births[str(w)]; total = sum(lines.values())
        rest = sorted((v for k, v in lines.items() if k != "1.6"), reverse=True)
        base = 0
        for value, colour in [(lines.get("1.6", 0), ORANGE)] + [(v, "#b9bbbd") for v in rest]:
            share = 100 * value / total
            ax.bar(w, share, bottom=base, width=0.78, color=colour, edgecolor=BG, lw=0.8 if share > 1.2 else 0); base += share
    ax.set(xlim=(0.4, 11.6), ylim=(0, 100), xlabel="World", ylabel="Share of births"); ax.set_xticks(range(1, 12))
    ax.set_yticks([0, 50, 100], ["0", "50", "100%"]); ax.tick_params(axis="x", length=0)
    ax.text(1, 50, "Other families", rotation=90, ha="center", va="center", fontsize=10, color=FG)
    ax.text(7, 50, "Descendants of one spore", ha="center", va="center", fontsize=11.5, color=FG,
            bbox=dict(fc=BG, ec="none", boxstyle="square,pad=0.5"))
    fig.subplots_adjust(left=0.09, right=0.98, top=0.95, bottom=0.13)
    save(fig, "sporeling-lineage")


# Fresh rounds of each run's best spore: sporeling/docs/breeding.md, "Body or brain?". One dot per seed.
def sporeling_body_brain():
    fig, axes = plt.subplots(1, 2, figsize=SIZE, sharey=True)
    for ax, title, rows, top in ((axes[0], "Finding food, patches per round", ((3.62, 2.25), (1.31, 2.12), (3.56, 2.06)), 4),
                                 (axes[1], "Swimming fast, cells per 100 steps", ((4.60, 3.81), (9.89, 9.47), (10.52, 8.76)), 12)):
        for y, (values, colour) in enumerate(zip(rows, (BLUE, ORANGE, GREY))):
            ax.plot([0, max(values)], [y, y], color=RULE, lw=2.4, zorder=1); ax.scatter(values, (y, y), s=130, color=colour, edgecolor=BG, lw=1.2, zorder=3)
        ax.set(title=title, xlim=(0, top), ylim=(2.5, -0.5)); ax.set_yticks(range(3), ["Brain only", "Body only", "Both"]); grid(ax, "x")
        ax.tick_params(axis="y", length=0, labelsize=10.5); ax.spines["left"].set_visible(False)
    fig.subplots_adjust(left=0.12, right=0.97, top=0.88, bottom=0.1, wspace=0.1)
    save(fig, "sporeling-body-brain")


# turning.json: compare.json of the two turning runs of 23 December, the best spore of a generation over 12 fresh rounds.
def sporeling_hidden_target():
    d = json.loads((WORK / "turning.json").read_text())
    fig, axes = plt.subplots(1, 2, figsize=SIZE, sharey=True)
    for ax, run, title in zip(axes, ("first", "second"), ("Target stays put", "Target keeps pace with the spore")):
        g, seen, hidden = zip(*d[run])
        ax.plot(g, seen, color=ORANGE, lw=2.4); ax.plot(g, hidden, color=GREY, lw=2.4)
        ax.set(title=title, xlim=(1, 40), ylim=(-0.1, 1), xlabel="Generation"); ax.set_xticks([1, 10, 20, 30, 40]); grid(ax)
    axes[0].set_ylabel("Turning score"); axes[1].text(39, 0.83, "Target visible", ha="right"); axes[1].text(39, 0.06, "Target hidden", ha="right")
    fig.subplots_adjust(left=0.09, right=0.975, top=0.9, bottom=0.14, wspace=0.08)
    save(fig, "sporeling-hidden-target")


# Survivors after 1,500 decisions as rules were added one by one, mean of four seeds (sporeling/docs/devlog.md, 22 December).
RULES = (("None", 60.0), ("Food with the flow", 46.5), ("Child share", 51.2), ("Sticky surfaces", 52.5), ("Two foods", 53.8), ("Chemicals", 42.2),
         ("Seasons", 35.2), ("Slowing down", 30.5), ("Mixing genes", 30.2), ("Building", 34.5), ("Solid limbs", 39.0))


def sporeling_ingredients():
    fig, ax = plt.subplots(figsize=SIZE)
    for y, (name, alive) in enumerate(RULES):
        ax.barh(y, alive, height=0.72, color=GREY if y == 0 else ORANGE)
        ax.text(alive + 0.6, y, f"{alive:g}", va="center", fontsize=9.5)
    ax.set(xlim=(0, 64), ylim=(10.6, -0.6), xlabel="Spores alive at the end, of 60")
    ax.set_yticks(range(11), [RULES[0][0]] + [f"+ {n}" for n, _ in RULES[1:]]); ax.tick_params(axis="y", length=0, labelsize=10); grid(ax, "x")
    fig.subplots_adjust(left=0.2, right=0.97, top=0.97, bottom=0.13)
    save(fig, "sporeling-ingredients")


# Population averages at step 200 and step 240,000 of the first run (sporeling/docs/site-notes.md, 21 December).
def sporeling_thrift():
    rows = (("Fin length", 5.0, 2.8), ("Trunk radius", 1.06, 0.73), ("Connections", 139, 114), ("Neurons", 4.1, 4.4), ("Food eaten per spore", 0.44, 0.54))
    fig, ax = plt.subplots(figsize=SIZE)
    for y, (name, a, b) in enumerate(rows):
        change = 100 * (b / a - 1); up = change > 0
        ax.barh(y, change, height=0.6, color=BLUE if up else ORANGE)
        ax.text(change + (1 if up else -1), y, f"{'+' if up else '−'}{abs(change):.0f}%", ha="left" if up else "right", va="center")
    ax.axvline(0, color=FG3, lw=0.9); ax.set(xlim=(-55, 35), ylim=(4.6, -0.6), xlabel="Change in the population average over 240,000 steps")
    ax.set_yticks(range(5), [r[0] for r in rows]); ax.tick_params(axis="y", length=0, labelsize=10.5); ax.spines["left"].set_visible(False)
    ax.set_xticks([-40, -20, 0, 20], ["−40%", "−20%", "0", "+20%"]); grid(ax, "x")
    fig.subplots_adjust(left=0.21, right=0.97, top=0.96, bottom=0.14)
    save(fig, "sporeling-thrift")


# ----------------------------------------------------------------- Neurolume

# a1.png, a2.png: Neurolume 0.1.9 drawing a small transformer trained to reverse words, and its attention matrix.
def neurolume_attention():
    layer, matrix = (Image.open(WORK / f).convert("RGB") for f in ("a1.png", "a2.png"))
    im = Image.new("RGB", (1600, 900), BG)
    a = layer.crop((432, 238, 1178, 970)); a = a.resize((840, round(a.height * 840 / a.width)), Image.LANCZOS)
    b = matrix.crop((50, 185, 850, 1170)); b = b.resize((round(b.width * 840 / b.height), 840), Image.LANCZOS)
    im.paste(a, (20, (900 - a.height) // 2)); im.paste(b, (1600 - 20 - b.width, 30))
    to_webp(im, "neurolume-attention")


# b.png: Neurolume 0.1.0 drawing a small CNN trained on handwritten digits.
def neurolume_first():
    im = Image.open(WORK / "b2.png").convert("RGB"); to_webp(im.resize((1600, 900), Image.LANCZOS), "neurolume-first")


FIGURES = {f.__name__: f for f in (
    foilprint_scarce_v2, foilprint_v2, foilprint_aoa, foilprint_scarce, foilprint_full, foilprint_normals, foilprint_drag, rl_confirmed_taps, rl_actuator_taps, rl_vortex,
    neurolume_attention, neurolume_first, tlpinns_four, tlpinns_five, sporeling_learning, sporeling_practice, sporeling_lineage,
    foilprint_shape, foilprint_no_slip, foilprint_physics_loss, foilprint_nearest_wall, foilprint_stall, rl_vortex_taps, rl_autoencoder,
    rl_controller, tlpinns_first, sporeling_body_brain, sporeling_hidden_target, sporeling_ingredients, sporeling_thrift)}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[2:] or FIGURES:
        FIGURES[name](); print(name)
