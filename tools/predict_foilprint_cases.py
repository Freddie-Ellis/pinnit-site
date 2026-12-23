"""Runs foilprint's fold-0 cross-validation model (sweep full-sweep2, wall-share-0.1) on a few fold-0 validation aerofoils and saves
the fields the scroll story on the foilprint page shows: the wall-law panel prior, the model's prediction and the
CFD, all as u/U, v/U, Cp on the case's mesh points.

Validation cases only (it refuses others), never the benchmark test set. Run from anywhere with foilprint's
environment, with FOILPRINT_REPO pointing at the repo (default C:/dev/foilprint):
    python tools/predict_foilprint_cases.py <out_dir> <case name> [<case name> ...]
The drag projection (a 0.3% nudge to wall Cp) is left out; it does not change the fields shown.
"""
import os
import sys
from pathlib import Path

ROOT = Path(os.environ.get("FOILPRINT_REPO", "C:/dev/foilprint"))
os.environ.setdefault("FOILPRINT_DATA", str(ROOT / "data"))
sys.path.insert(0, str(ROOT / "src"))

import numpy as np  # noqa: E402
import torch  # noqa: E402
from foilprint import train_flow as tf  # noqa: E402
from foilprint.models.flow import FiLMFlowNet  # noqa: E402

RUN = ROOT / "runs/flow/full-sweep2/wall-share-0.1/fold0"
ENCODER = ROOT / "runs/shape_ae/full-hpc/cand0/fold0/model.pt"   # this model's own encoder; another gives wrong fields silently


def main(out_dir: Path, names: list[str]) -> None:
    state = torch.load(RUN / "model.pt", map_location="cpu", weights_only=False)
    cfg = tf.FlowTrainConfig.from_saved(state["config"])
    norm = tf.FlowNorm.from_dict(state["norm"])
    cols = tf.model_columns(cfg, norm)
    for n in names:
        if n not in state["val_cases"]:
            raise SystemExit(f"{n} is not a fold-0 validation case")
    cond = tf.conditions(names, tf.encode_shapes(names, ENCODER, None, torch.device("cpu")))
    model = FiLMFlowNet(n_features=len(cols), n_cond=cond.shape[1], n_out=4, width=cfg.width, depth=cfg.depth,
                        cond_hidden=cfg.cond_hidden)
    model.load_state_dict(state["model"])
    model.eval()
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, c in zip(names, cond):
        case = tf.load_flow_case(tf.paths.CACHE_DIR, name, cfg.nearest_wall_features, cfg.prior_panels)
        with torch.no_grad():
            pred = tf.predict_case(model, case, c, norm, cfg.wall_scale, cfg.prior, torch.device("cpu"), columns=cols)
        print(name, {k: round(v, 4) for k, v in tf.field_metrics(pred, case).items()})
        np.savez_compressed(out_dir / f"{name}.npz", pos=case.position.astype(np.float32), surface=case.surface,
                            pred=pred[:, :3].astype(np.float32), prior=tf.prior_prediction(case, cfg.prior).astype(np.float32),
                            truth=case.target[:, :3].astype(np.float32))


if __name__ == "__main__":
    main(Path(sys.argv[1]), sys.argv[2:])
