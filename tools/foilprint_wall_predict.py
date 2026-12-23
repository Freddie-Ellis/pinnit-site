"""Wall-only foilprint prediction for any NACA 4-digit shape: geometry -> panel prior -> the final model -> wall Cp.

Builds the network's wall-point inputs from the NACA outline (the generator AirfRANS used for its meshes) instead
of a CFD mesh, so it runs on shapes with no CFD. The final model is the one submitted to FluidsBench, trained on all
800 official training cases, so never compare it with CFD here: use a cross-validation model for that. The wall-only
route was checked with an earlier fold-0 model on its validation cases: within 1-2% of the full-mesh prediction at
N_SIDE = 500, the difference coming from where the wall points sit.
Set FOILPRINT_REPO to the foilprint repo."""
import os, sys, math
from pathlib import Path
ROOT = Path(os.environ.get("FOILPRINT_REPO", "C:/dev/foilprint"))
os.environ.setdefault("FOILPRINT_DATA", str(ROOT / "data"))
sys.path.insert(0, str(ROOT / "src"))
import numpy as np, torch
from foilprint import train_flow as tf, flow_data as fd, geometry, naming
from foilprint.models.flow import FiLMFlowNet
from foilprint.train_shape import shape_arrays  # noqa
RUN = ROOT / "runs/flow/full-sweep2/final-gpu/wall-share-0.1"
ENC = RUN / "shape_encoder.pt"
state = torch.load(RUN / "model.pt", map_location="cpu", weights_only=False)
cfg = tf.FlowTrainConfig.from_saved(state["config"]); norm = tf.FlowNorm.from_dict(state["norm"]); cols = tf.model_columns(cfg, norm)
enc_model, enc_state = tf.load_encoder(ENC, torch.device("cpu"))
model = FiLMFlowNet(n_features=len(cols), n_cond=len(norm.cond_mean), n_out=4, width=cfg.width, depth=cfg.depth, cond_hidden=cfg.cond_hidden)
model.load_state_dict(state["model"]); model.eval()
N_SIDE = int(os.environ.get("N_SIDE", 160))

def name_for(u, aoa, naca):
    return naming.PREFIX + "_".join(f"{v:g}" for v in (u, aoa, *naca))

def wall_case(name):
    c = naming.parse_case_name(name)
    pts = geometry.naca_surface(c.naca, N_SIDE)[:-1]           # TE -> upper -> LE -> lower, open
    nxt, prv = np.roll(pts, -1, 0), np.roll(pts, 1, 0)
    t = nxt - prv; t /= np.linalg.norm(t, axis=1, keepdims=True)
    nrm = np.column_stack([t[:, 1], -t[:, 0]])                  # outward for this point order
    if (nrm * (pts - pts.mean(0))).sum(1).mean() < 0: nrm = -nrm
    sdf = np.zeros(len(pts))
    prior, yplus, bl = fd.prior_fields(name, pts, sdf, nrm, cfg.prior_panels)
    case = fd.CaseArrays(name=name, position=pts.astype(np.float32), sdf=sdf.astype(np.float32), normals=nrm.astype(np.float32),
                         surface=np.ones(len(pts), bool), prior=prior.astype(np.float32), yplus_est=yplus.astype(np.float32),
                         bl_frac=bl.astype(np.float32), target=None)
    if cfg.nearest_wall_features:
        case.wall_fields = fd.case_wall_fields(name, pts, cfg.prior_panels)
    return case

@torch.no_grad()
def predict(names):
    z = tf.encode_with(enc_model, enc_state, names, None, torch.device("cpu"))
    cond = tf.conditions(names, z)
    out = []
    for name, cr in zip(names, cond):
        case = wall_case(name)
        feats = (case.features()[:, cols] - norm.feat_mean) / norm.feat_std
        cc = torch.as_tensor((cr - norm.cond_mean) / norm.cond_std).unsqueeze(0)
        o = model(torch.as_tensor(feats).unsqueeze(0), cc)[0].numpy() * norm.target_std + norm.target_mean
        out.append((case.position, case.prior[:, 2] + o[:, 2], case.prior[:, 2]))
    return out
