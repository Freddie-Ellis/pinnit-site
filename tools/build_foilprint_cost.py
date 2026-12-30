"""Official score against hours of final training for the full and scarce splits, written to assets/data/foilprint-cost.js.

Every published AirfRANS entry of each split, newest version only, from a clone of the FluidsBench submission repository, plus
foilprint's own version 2 of each model (scored, not submitted). Hours are the device hours that each
entry reports for the stages it marks as final training, added up and not adjusted for speed. Airbus MARIO marks no stages, and
all of its training stages are counted.

Set FLUIDSBENCH_REPO and FOILPRINT_REPO if the repositories are not under C:/dev. Prints the rows of the pages' tables."""
import json, os
from pathlib import Path

FLUIDSBENCH = Path(os.environ.get("FLUIDSBENCH_REPO", "C:/dev/fluidsbench-submission"))
FOILPRINT = Path(os.environ.get("FOILPRINT_REPO", "C:/dev/foilprint"))
NAMES = {   # split: {submission series, without the split's name: (name on the chart, GPU as shown)}
    "full": {
        "physicsnemo-ensemble-potential-flow-hybrid-airfrans": ("NVIDIA ensemble", "GB200 and GB300"),
        "potential-transolver-mlp-blend": ("Montréal blend", "A100"),
        "physicsnemo-globe-potential-flow-hybrid-airfrans": ("NVIDIA GLOBE hybrid", "GB200 and GB300"),
        "physicsnemo-isla-potential-flow-hybrid-airfrans": ("NVIDIA ISLA hybrid", "GB300"),
        "stochos-dimgp-airfrans": ("Stochos DIM-GP", "RTX 4090"),
        "physicsnemo-globe-airfrans": ("NVIDIA GLOBE", "GB200 and GB300"),
        "simullus-aerophys": ("Simullus", "RTX 5070 Ti"),
        "world-model-film": ("ENSEEIHT", "Tesla T4"),
        "panel-film-cdproj-ens5": ("Singapore (NUS)", "A40"),
        "panel-resp-film-mlp-ens3": ("Michigan", "RTX 4090"),
        "physicsnemo-isla-airfrans": ("NVIDIA ISLA", "GB300"),
        "panel-mtl-ens4": ("Reading", "A100, 1/7 slice"),
        "panel-resp-slice-attn-ens3": ("Michigan, attention", "RTX 4090"),
        "itri-panel-fmp-ens6": ("ITRI Taiwan", "L40S"),
        "panel-resp-film-mlp": ("Michigan, single", "RTX 4090"),
        "stochos-graph-airfrans": ("Stochos Point Transformer", "RTX 4090"),
        "physicsnemo-transolver-potential-flow-hybrid-airfrans": ("NVIDIA Transolver hybrid", "GB200 and GB300"),
        "physicsnemo-geotransolver-potential-flow-hybrid-airfrans": ("NVIDIA GeoTransolver hybrid", "GB200 and GB300"),
        "panel-resp-slice-attn": ("Michigan, attention, single", "RTX 4090"),
        "mario-ens10": ("Airbus MARIO", "A100, V100 and H200 slice"),
        "physicsnemo-geotransolver-airfrans": ("NVIDIA GeoTransolver", "GB300"),
        "physicsnemo-transolver-airfrans": ("NVIDIA Transolver", "GB200"),
        "hubbard-transolver-airfrans": ("Hubbard Transolver", "RTX A6000"),
        "pp-coordinate-net-wall-chord-weight": ("PINNeAPPle chord weight", "Apple M series"),
        "pp-coordinate-net-wall-leading-edge": ("PINNeAPPle leading edge", "Apple M series"),
        "pp-coordinate-net-wall-frozen-readout": ("PINNeAPPle frozen readout", "Apple M series"),
        "pp-coordinate-net-wall-frozen": ("PINNeAPPle frozen", "Apple M series"),
        "pp-coordinate-net-wall-aware": ("PINNeAPPle wall aware", "Apple M series"),
        "pp-coordinate-net-wall-prior": ("PINNeAPPle wall prior", "Apple M series"),
        "chord-residual-mlp": ("Huazhong", "Apple M5"),
        "pp-coordinate-net-wide-residual": ("PINNeAPPle wide", "Apple M series"),
        "pp-coordinate-net-physics": ("PINNeAPPle physics", "Apple M series"),
        "pp-coordinate-net": ("PINNeAPPle", "Apple M series"),
    },
    "scarce": {
        "simullus-aerophys-bem": ("Simullus BEM", "RTX 5070 Ti"),
        "physicsnemo-globe-potential-flow-hybrid-airfrans": ("NVIDIA GLOBE hybrid", "GB200 and GB300"),
        "simullus-aerophys": ("Simullus", "RTX 5070 Ti"),
        "potential-transolver-cdgp": ("Montréal ensemble", "A100"),
        "physicsnemo-isla-potential-flow-hybrid-airfrans": ("NVIDIA ISLA hybrid", "GB300"),
        "physicsnemo-transolver-potential-flow-hybrid-airfrans": ("NVIDIA Transolver hybrid", "GB200 and GB300"),
        "physicsnemo-globe-airfrans": ("NVIDIA GLOBE", "GB200 and GB300"),
        "physicsnemo-geotransolver-potential-flow-hybrid-airfrans": ("NVIDIA GeoTransolver hybrid", "GB200 and GB300"),
        "stochos-dimgp-airfrans": ("Stochos DIM-GP", "RTX 4090"),
        "le-profile": ("Chinese Academy of Sciences", "RTX 4080 SUPER"),
        "world-model-film": ("ENSEEIHT", "Tesla T4"),
        "panel-film-cdproj-ens5": ("Singapore (NUS)", "A40"),
        "panel-resp-film-mlp-ens3": ("Michigan", "RTX 4090"),
        "panel-resp-slice-attn-ens3": ("Michigan, attention", "RTX 4090"),
        "panel-resp-film-mlp": ("Michigan, single", "RTX 4090"),
        "panel-resp-slice-attn": ("Michigan, attention, single", "RTX 4090"),
        "panel-mtl-ens4": ("Reading", "A100, 1/7 slice"),
        "hubbard-transolver-airfrans": ("Hubbard Transolver", "RTX A6000"),
        "physicsnemo-isla-airfrans": ("NVIDIA ISLA", "GB300"),
        "physicsnemo-geotransolver-airfrans": ("NVIDIA GeoTransolver", "GB200 and GB300"),
        "physicsnemo-transolver-airfrans": ("NVIDIA Transolver", "GB200 and GB300"),
        "mario-ens10": ("Airbus MARIO", "V100 and H200 slice"),
        "itri-panel-fmp-ens6": ("ITRI Taiwan", "L40S"),
        "stochos-graph-airfrans": ("Stochos Point Transformer", "RTX 4090"),
        "pp-coordinate-net-wall-field": ("PINNeAPPle wall field", "Apple M series"),
        "chord-residual-mlp": ("Huazhong", "Apple M5"),
        "pp-coordinate-net": ("PINNeAPPle", "Apple M series"),
        "pp-coordinate-net-physics": ("PINNeAPPle physics", "Apple M series"),
    },
}
OUT = Path(__file__).resolve().parents[1] / "assets/data/foilprint-cost.js"


def entry(path: Path, name: str, gpu: str) -> dict:
    s = json.loads(path.read_text(encoding="utf-8"))
    m = s["methodology"]
    compute = [stage.get("compute") or {} for stage in m["training"]["stages"]]
    marked = [c for c in compute if c.get("cost_scope")]
    hours = sum(c["aggregate_device_hours"] for c in marked or compute if c.get("cost_scope", "final_training") == "final_training")
    return dict(name=name, score=round(s["metric_values"]["overall_score"], 2), hours=round(hours, 4), gpu=gpu,
                parameters=m["architecture"]["total_parameter_count"])


def full_v2() -> dict:
    d = json.loads((FOILPRINT / "results/pinnit-v2-data.json").read_text(encoding="utf-8"))
    e = next(e for e in d["score_vs_training"]["entries"] if e["name"] == "foilprint v2")
    return dict(name=e["name"], score=e["score"], hours=e["final_training_gpu_hours"], gpu=e["gpu"], parameters=e["parameters"])


def newest(split: str) -> dict[str, Path]:
    found = {}
    for path in (FLUIDSBENCH / "submissions/airfrans").glob("*/submission.json"):
        s = json.loads(path.read_text(encoding="utf-8"))
        if s["split_id"] != split or (s.get("approval") or {}).get("status") != "approved":
            continue
        series, version = path.parent.name.rsplit("-v", 1)
        series = series.removesuffix(f"-{split}")
        if series not in found or int(version) > found[series][0]:
            found[series] = (int(version), path)
    return {series: path for series, (_, path) in found.items()}


def main() -> None:
    ours = dict(full=full_v2(), scarce=entry(FOILPRINT / "results/scarce-v2-submission.json", "foilprint v2", "Tesla T4"))
    data = {}
    for split, names in NAMES.items():
        found = newest(split)
        if set(found) != set(names):
            raise SystemExit(f"{split}: entries to name or remove: {sorted(set(found) ^ set(names))}")
        rows = [entry(path, *names[series]) for series, path in found.items()] + [ours[split]]
        print(split)
        for r in sorted(rows, key=lambda r: -r["score"]):
            print(f"  {r['name']:30}{r['score']:7.2f}{r['hours']:11.4f} h  {r['gpu']:27}{r['parameters']:>14,}")
        data[split] = sorted(rows, key=lambda r: r["hours"])
    OUT.write_text("/* Generated by tools/build_foilprint_cost.py; do not edit. */\nwindow.FOILPRINT_COST = "
                   + json.dumps(data, separators=(",", ":"), ensure_ascii=False) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    main()
