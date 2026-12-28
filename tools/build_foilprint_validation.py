"""Per-aerofoil results behind the per-airfoil charts on the foilprint page, written to assets/data/foilprint-validation.js:
  test    the final models' official pressure errors on the 200 test aerofoils, full (800 training aerofoils) and scarce
          (200), from foilprint's results/pinnit-test-errors.json. Sorted and without names on purpose: never match a
          value to an aerofoil.
  errors  640 validation aerofoils, folds 0, 2, 3 and 4 of wall-share-0.1 in the full-sweep2 cross-validation (the final
          model's settings; fold 1 has no per-case file), drag projection on: angle of attack, pressure error, drag and
          outline of each, predicted by a model that did not train on it.
  drag    the same 640: drag with the projection off and on. Also prints each fold's drag R2 for the table beside the
          chart.
  aoa     the angle of attack split, from results/pinnit-aoa-data.json: airfoils per 1 degree bin, and the official surface
          pressure errors of the 196 test airfoils, sorted and unnamed. Its other error lists stay out of the page.
Run with foilprint's environment; set FOILPRINT_REPO to the repo (default C:/dev/foilprint)."""
import base64, csv, json, os, sys
from pathlib import Path
ROOT = Path(os.environ.get("FOILPRINT_REPO", "C:/dev/foilprint"))
sys.path.insert(0, str(ROOT / "src"))
import numpy as np
from foilprint import geometry, naming

TEST_ERRORS = ROOT / "results/pinnit-test-errors.json"
AOA_DATA = ROOT / "results/pinnit-aoa-data.json"
RUN = ROOT / "runs/flow/full-sweep2/wall-share-0.1"
FOLDS = [0, 2, 3, 4]
NX = 24                                                        # outline stations per surface
XS = 0.5 * (1 - np.cos(np.linspace(0, np.pi, NX)))             # cosine spacing, LE to TE
SCALE = 20000                                                  # outline y, int16
EXPECTED = {"full": (0.49, 5.90), "scarce": (0.82, 10.25)}      # median and largest pressure error, %, from the brief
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


def main() -> None:
    source = json.loads(TEST_ERRORS.read_text(encoding="utf-8"))
    test = {split: sorted(source[split]["pressure"]) for split in EXPECTED}
    for split, (median, largest) in EXPECTED.items():
        e = np.array(test[split])
        print(split, len(e), "median", round(float(np.median(e)), 2), "mean", round(float(e.mean()), 2), "largest", round(float(e.max()), 2),
              "above 2%:", int((e > 2).sum()))
        if len(e) != 200 or abs(np.median(e) - median) > 0.005 or abs(e.max() - largest) > 0.005:
            raise SystemExit(f"{split} does not match the expected median {median}% and largest {largest}%")
    off, on = ([r for f in FOLDS for r in rows(RUN / f"fold{f}/{n}.csv")] for n in ("val_cases", "val_cases_proj"))
    assert [r["case_id"] for r in off] == [r["case_id"] for r in on]
    cd = lambda rs, key: [float(r[key]) for r in rs]
    true = cd(on, "cd_true")
    drag = dict(n=len(on), true=[round(v, 5) for v in true], off=[round(v, 5) for v in cd(off, "cd_pred")],
                on=[round(v, 5) for v in cd(on, "cd_pred")], r2Off=round(r2(cd(off, "cd_pred"), true), 2),
                r2On=round(r2(cd(on, "cd_pred"), true), 2))
    for key, rs in (("medOff", off), ("medOn", on)):
        drag[key] = round(float(np.median(np.abs(np.array(cd(rs, "cd_pred")) - np.array(true)))), 5)
    print("drag R2", drag["r2Off"], "->", drag["r2On"], "| median error", drag["medOff"], "->", drag["medOn"])
    folds = [json.loads((RUN / f"fold{f}/metrics.json").read_text()) for f in range(5)]
    table = np.array([[m["bench_cd_r2"], m["bench_proj_cd_r2"], m["bench_overall_score"], m["bench_proj_overall_score"]] for m in folds])
    print("fold drag R2 off, on; score off, on, then the mean\n", np.vstack([table, table.mean(0)]).round(3))
    OUT.write_text("/* Generated by tools/build_foilprint_validation.py; do not edit. */\nwindow.FOILPRINT_VALIDATION = "
                   + json.dumps(dict(test=test, errors=validation_errors(on), drag=drag, aoa=aoa_split()), separators=(",", ":")) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    main()
