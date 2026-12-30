"""Per-aerofoil results behind the per-airfoil charts on the foilprint page, written to assets/data/foilprint-validation.js:
  test    the final models' official pressure errors on the 200 test airfoils: full, versions 1 and 2 (800 training airfoils), from
          foilprint's results/pinnit-v2-data.json, and scarce, version 2 (200), from results/pinnit-scarce-v2-data.json. Sorted and
          without names on purpose: never match a value to an airfoil.
  errors  the 800 validation airfoils, all five folds of smooth-prior-log-drag in the full-sweep3 cross-validation (version 2's
          settings), drag projection on: angle of attack, pressure error, drag and outline of each, predicted by a model
          that did not train on it.
  drag    the same 800: drag with the projection off and on. Also prints each fold's drag R2 for the table beside the
          chart.
  prior   wall pressure near the leading edge of one validation airfoil: the CFD and the priors of versions 1 and 2.
  aoa     the angle of attack split, from results/pinnit-aoa-data.json: airfoils per 1 degree bin, and the official surface
          pressure errors of the 196 test airfoils, sorted and unnamed. Its other error lists stay out of the page.
Run with foilprint's environment; set FOILPRINT_REPO to the repo (default C:/dev/foilprint)."""
import base64, csv, json, os, sys
from pathlib import Path
ROOT = Path(os.environ.get("FOILPRINT_REPO", "C:/dev/foilprint"))
sys.path.insert(0, str(ROOT / "src"))
import numpy as np
from foilprint import geometry, naming

SCARCE_DATA = ROOT / "results/pinnit-scarce-v2-data.json"
AOA_DATA = ROOT / "results/pinnit-aoa-data.json"
V2_DATA = ROOT / "results/pinnit-v2-data.json"
RUN = ROOT / "runs/flow/full-sweep3/smooth-prior-log-drag"
FOLDS = [0, 1, 2, 3, 4]
PRIOR_S = (1, 8)                                               # stretch of wall shown, % of the surface length from the leading edge
NX = 24                                                        # outline stations per surface
XS = 0.5 * (1 - np.cos(np.linspace(0, np.pi, NX)))             # cosine spacing, LE to TE
SCALE = 20000                                                  # outline y, int16
EXPECTED = {"v1": (0.49, 0.57), "v2": (0.40, 0.51), "scarce": (0.72, 1.12)}   # median and mean pressure error, %, from the briefs
EXPECTED_AOA = (804, 196, 0.95)                               # training and test airfoils, median surface pressure error, %
OUT = Path(__file__).resolve().parents[1] / "assets/data/foilprint-validation.js"


def rows(path: Path) -> list[dict]:
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def r2(pred: list[float], true: list[float]) -> float:
    p, t = np.array(pred), np.array(true)
    return float(1 - ((p - t) ** 2).sum() / ((t - t.mean()) ** 2).sum())


def outline(naca: tuple[float, ...]) -> np.ndarray:
    pts = geometry.naca_surface(naca, 200)
    le = int(np.argmin(pts[:, 0]))                             # point order TE -> upper -> LE -> lower -> TE
    up, lo = pts[:le + 1][::-1], pts[le:]
    return np.concatenate([np.interp(XS, s[:, 0], s[:, 1]) for s in (up, lo)])


def validation_errors(cases: list[dict]) -> dict:
    naca = [naming.parse_case_name(r["case_id"]).naca for r in cases]
    col = lambda key, nd: [round(float(r[key]), nd) for r in cases]
    y = np.round(np.array([outline(n) for n in naca]) * SCALE).astype("<i2")
    return dict(n=len(cases), aoa=col("aoa_deg", 2), pErr=col("flow_domain_pressure_rel_l2", 3), cdPred=col("cd_pred", 5),
                cdTrue=col("cd_true", 5), thick=[round(n[-1], 1) for n in naca], digits=[len(n) + 1 for n in naca],
                xs=np.round(XS, 5).tolist(), scale=SCALE, outline=base64.b64encode(y.tobytes()).decode())


def aoa_split() -> dict:
    d = json.loads(AOA_DATA.read_text(encoding="utf-8"))
    bins, e = d["angle_histogram"], sorted(d["errors"]["surface_pressure"])
    found = (sum(bins["training"]), sum(bins["test"]), round(float(np.median(e)), 2))
    print("angle split: training, test, median surface pressure error", found)
    if found != EXPECTED_AOA or len(e) != found[1]:
        raise SystemExit(f"the angle split does not match the brief: {EXPECTED_AOA}")
    return dict(binStart=bins["bin_start"], training=bins["training"], test=bins["test"], surfacePressure=e)


def prior_wall(w: dict) -> dict:
    keep = [i for i, s in enumerate(w["s"]) if PRIOR_S[0] <= s <= PRIOR_S[1]]
    return {out: [round(w[key][i], 4) for i in keep] for out, key in (("s", "s"), ("cfd", "cfd"), ("v1", "prior_v1"), ("v2", "prior_v2"))}


def main() -> None:
    v2 = json.loads(V2_DATA.read_text(encoding="utf-8"))
    scarce = json.loads(SCARCE_DATA.read_text(encoding="utf-8"))["test_errors"]["scarce-v2"]
    test = {**{v: sorted(v2["test_errors"][f"full-{v}"]["pressure"]) for v in ("v1", "v2")}, "scarce": sorted(scarce["pressure"])}
    for split, (median, mean) in EXPECTED.items():
        e = np.array(test[split])
        print(split, len(e), "median", round(float(np.median(e)), 2), "mean", round(float(e.mean()), 2), "largest", round(float(e.max()), 2),
              "above 2%:", int((e > 2).sum()))
        if len(e) != 200 or abs(np.median(e) - median) > 0.005 or abs(e.mean() - mean) > 0.005:
            raise SystemExit(f"{split} does not match the expected median {median}% and mean {mean}%")
    off, on = ([r for f in FOLDS for r in rows(RUN / f"fold{f}/{n}.csv")] for n in ("val_cases", "val_cases_proj"))
    assert [r["case_id"] for r in off] == [r["case_id"] for r in on]
    cd = lambda rs, key: [float(r[key]) for r in rs]
    true = cd(on, "cd_true")
    drag = dict(n=len(on), true=[round(v, 5) for v in true], off=[round(v, 5) for v in cd(off, "cd_pred")],
                on=[round(v, 5) for v in cd(on, "cd_pred")])
    for key, rs in (("medOff", off), ("medOn", on)):
        drag[key] = round(float(np.median(np.abs(np.array(cd(rs, "cd_pred")) - np.array(true)))), 5)
    print("drag R2", round(r2(cd(off, "cd_pred"), true), 2), "->", round(r2(cd(on, "cd_pred"), true), 2), "| median error", drag["medOff"], "->", drag["medOn"])
    folds = [json.loads((RUN / f"fold{f}/metrics.json").read_text()) for f in range(5)]
    table = np.array([[m["bench_cd_r2"], m["bench_proj_cd_r2"], m["bench_overall_score"], m["bench_proj_overall_score"]] for m in folds])
    print("fold drag R2 off, on; score off, on, then the mean\n", np.vstack([table, table.mean(0)]).round(3))
    OUT.write_text("/* Generated by tools/build_foilprint_validation.py; do not edit. */\nwindow.FOILPRINT_VALIDATION = "
                   + json.dumps(dict(test=test, errors=validation_errors(on), drag=drag, aoa=aoa_split(), prior=prior_wall(v2["wall_pressure"])),
                   separators=(",", ":")) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    main()
