"""Bring the Sporeling page's pictures and chart data across from the sporeling repo.

    python tools/build_sporeling.py          (needs numpy)

Reads C:/dev/sporeling/runs (set SPORELING_REPO if it is elsewhere; read only) and writes to assets/data:
  sporeling-hero.js    the two recordings behind the hero, as packed by runs/look/hero/build_hero.py
  sporeling-world.js   the drawing of the whole world, in cells (runs/look/world)
  sporeling-spore.js   the drawing of spore 869 (runs/look/spore)
  sporeling-card.js, -swimmers.js, -smell.js, -life.js   recordings for the homepage card and the moving pictures, as
                       packed by runs/look
  sporeling-holding.js the recorded round of a spore holding its place in a current, from the upstream breeding run: its pose,
                       the water, the smell and the food at 250 moments, with the drawn parts from runs/look/holding
  sporeling-worlds.js  spores alive over time in the 11 newest worlds, from their stats.csv
"""
import base64
import csv
import gzip
import json
import os
import re
import shutil
from pathlib import Path

import numpy as np

# ---------- settings ----------
REPO = Path(os.environ.get("SPORELING_REPO", Path(__file__).resolve().parents[3] / "sporeling"))
OUT = Path(__file__).resolve().parents[1] / "assets" / "data"
RUNS = ["20261222-210759-seed0", "20261222-225559-seed0"]
EVERY = 1000  # steps between plotted points (stats.csv has one row every 200)
FULL_TIME = 240_000  # steps a world lasts at most


HOLDING = "breeding/20261224-073822-upstream-seed1-no-practice/watch/family-1.html"
CORNER, WIDE, HIGH = (13.0, 13.5), 35, 19  # the part of the 48-cell tank that the drawing in runs/look/holding shows
LEVELS = 60  # steps of water speed, smell and food kept: more cannot be seen, and fewer pack smaller


def film(name: str) -> None:
    """A recording that runs/look has packed, filed under its name so that a page can hold several."""
    text = (REPO / "runs/look" / name / "data.js").read_text(encoding="utf8")
    assert text.startswith("window.MOVING="), name
    text = f"(window.SPORELING_FILMS ||= {{}}).{name}={text.removeprefix('window.MOVING=')}"
    (OUT / f"sporeling-{name}.js").write_text(text, encoding="utf8", newline="\n")


def holding() -> None:
    record = json.loads(re.search(r'id="recording">(.*?)</script>', (REPO / "runs" / HOLDING).read_text(encoding="utf8"), re.S)[1].replace("<\\/", "</"))
    raw = gzip.decompress(base64.b64decode(record["blob"]))
    a = {}
    for name, f in record["arrays"].items():
        a[name] = np.frombuffer(raw, "<f4" if f["scale"] is None else "i1", int(np.prod(f["shape"])), f["offset"]).reshape(f["shape"])
    path, frames = a["position"][:, 0], len(a["position"])
    assert np.abs(np.diff(path, axis=0)).max() < 10, "the path crosses the tank's edge"
    # the cells of the picture and two more on every side, so that values can be read between them
    left, low = int(CORNER[0]) - 2, int(CORNER[1]) - 2
    ys, xs = np.arange(low, low + HIGH + 5) % 48, np.arange(left, left + WIDE + 4) % 48
    crop = lambda k: a[k][:, ys][:, :, xs].astype(float)  # noqa: E731
    top = a["flow_top"][:, None, None] / 127
    speed = max(np.abs(crop(k) * top).max() for k in ("flow_x", "flow_y"))
    fields = {k: crop(k) * top / speed for k in ("flow_x", "flow_y")} | {k: np.clip(crop(k), 0, None) / 127 for k in ("smell", "food_cells")}
    chunks, at, offset = [], {}, 0
    poses = {"position": path, "heading": a["heading"][:, 0], "fins": a["fins"][:, 0], "roots": a["roots"][:, 0]}
    kept = {k: np.round(v * LEVELS).astype("i1") for k, v in fields.items()}
    for k, v in ({k: v.astype("<f4") for k, v in poses.items()} | {k: np.diff(v, axis=0, prepend=np.zeros_like(v[:1])) for k, v in kept.items()}).items():
        at[k] = offset
        chunks.append(v.tobytes())
        offset += len(chunks[-1])
    # the drawn parts, each facing along x from its joint; the page moves them
    page = (REPO / "runs/look/holding/index.html").read_text(encoding="utf8")
    creature = re.search(r'<g transform="translate\([^)]*\) rotate\([^)]*\)">((?:<g transform=.*?</g>)+)(.*?)</g></g>', page, re.S)
    limbs = re.findall(r'<g transform="[^"]*">(.*?)</g>', creature[1], re.S)
    which = [f for f in range(12) if a["fin_size"][0, 0, f] > 0.05]
    assert len(limbs) == len(which), (len(limbs), which)
    told = {"frames": frames, "steps": float(np.diff(a["steps"]).mean()), "speed": float(speed), "levels": LEVELS, "corner": CORNER, "wide": WIDE, "high": HIGH,
            "grid": [left, low, len(xs), len(ys)], "at": at, "limbs": dict(zip(which, limbs, strict=True)), "trunk": creature[2],
            "blob": base64.b64encode(gzip.compress(b"".join(chunks), 9, mtime=0)).decode()}
    out = OUT / "sporeling-holding.js"
    out.write_text("window.SPORELING_HOLDING=" + json.dumps(told) + ";\n", encoding="utf8", newline="\n")
    print(out.name, f"{out.stat().st_size / 1e3:.0f} kB,", told["steps"], "steps a moment, top speed", told["speed"])


def drawing(folder: str, target: str, start: str, end: str) -> None:
    """The part of a test page's drawing between two marks, as a script that puts it in the page's element `target`."""
    page = (REPO / "runs/look" / folder / "index.html").read_text(encoding="utf8")
    markup = page[(i := page.index(start) + len(start)) : page.index(end, i)]
    markup = re.sub(r'<circle class="num".*?/>|<text class="n".*?</text>|<path class="lead".*?/>', "", markup)  # the page has its own names
    for name in re.findall(r'\bid="([^"]+)"', markup):  # ids are shared by the whole page
        markup = re.sub(rf'(id="|#){name}(?=["\)])', rf"\g<1>{target}-{name}", markup)
    out = OUT / f"sporeling-{folder}.js"
    out.write_text(f"document.getElementById({json.dumps(target)}).innerHTML = {json.dumps(markup)};\n", encoding="utf8", newline="\n")
    print(out.name, f"{out.stat().st_size / 1e3:.0f} kB")


def world(folder: Path) -> dict:
    """One world's line: spores alive every EVERY steps, up to its end or the first moment nobody was alive."""
    with (folder / "stats.csv").open(encoding="utf8") as f:
        rows = [{k: int(r[k]) for k in ("step", "alive", "starved", "killed", "aged")} for r in csv.DictReader(f)]
    last = next((i for i, r in enumerate(rows) if r["alive"] == 0), len(rows) - 1)
    kept = [r for i, r in enumerate(rows[: last + 1]) if i in (0, last) or r["step"] % EVERY == 0]
    ended = "died" if rows[last]["alive"] == 0 else "full" if rows[last]["step"] >= FULL_TIME else "stopped"
    return {"run": RUNS.index(folder.parent.name) + 1, "world": int(folder.name[-3:]), "ended": ended,
            "step": [r["step"] for r in kept], "alive": [r["alive"] for r in kept], "deaths": [rows[-1][k] for k in ("starved", "killed", "aged")]}


def run_build() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(REPO / "runs/look/hero/hero-data.js", OUT / "sporeling-hero.js")
    drawing("world", "sp-world-map", "<defs>", "</defs>")
    drawing("spore", "sp-spore-body", '<svg class="narrow" viewBox="0 0 360 236" role="img" aria-label="Spore 869 seen from above, drawn from its genes, with its parts named">', "</svg>")
    for name in ("card", "swimmers", "smell", "life"):
        film(name)
    holding()
    worlds = [world(d) for run in RUNS for d in sorted((REPO / "runs/history" / run).glob("round-*"))]
    (OUT / "sporeling-worlds.js").write_text("window.SPORELING_WORLDS=" + json.dumps(worlds, separators=(",", ":")) + ";\n", encoding="utf8", newline="\n")
    ended = [w["ended"] for w in worlds]
    print(len(worlds), "worlds:", {k: ended.count(k) for k in ("died", "full", "stopped")},
          "starved, killed, old age:", [sum(w["deaths"][k] for w in worlds) for k in range(3)])


if __name__ == "__main__":
    run_build()
