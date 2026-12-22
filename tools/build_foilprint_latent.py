"""The shape latent behind the map on the foilprint page: writes assets/data/foilprint-latent.js.

z is the 16 number code of foilprint's fold-0 shape autoencoder (the encoder run 19 uses). The file holds the principal
components of z over the fold's 640 training aerofoils, each aerofoil's position in them and its maximum camber, and the
decoder's weights, so assets/fp-latent.js can decode any point of the map. Training aerofoils only; the fold's 160
validation aerofoils are used for the printed checks, and the benchmark test set is never read.

Run with foilprint's environment, with FOILPRINT_REPO pointing at the repo (default C:/dev/foilprint):
    python tools/build_foilprint_latent.py
"""
import base64
import json
import os
import sys
from pathlib import Path

ROOT = Path(os.environ.get("FOILPRINT_REPO", "C:/dev/foilprint"))
os.environ.setdefault("FOILPRINT_DATA", str(ROOT / "data"))
sys.path.insert(0, str(ROOT / "src"))

import numpy as np  # noqa: E402
import torch  # noqa: E402
from foilprint.models.autoencoder import MultiTaskShapeAE  # noqa: E402
from foilprint.train_shape import shape_arrays  # noqa: E402

ENCODER = ROOT / "runs/shape_ae/full-20261211-183501/cand1/fold0/model.pt"
CACHE = ROOT / "data/cache"
OUT = Path(__file__).resolve().parents[1] / "assets/data/foilprint-latent.js"
N_MAP = 3   # components the page controls: two on the map, one on the slider


def pack(a: np.ndarray) -> dict:
    """An array as base64 int16 with its own scale."""
    scale = 32767 / float(np.abs(a).max())
    return {"shape": list(a.shape), "scale": scale, "b64": base64.b64encode(np.round(a * scale).astype("<i2").tobytes()).decode()}


def thickness_camber(shape: np.ndarray, n: int) -> tuple[np.ndarray, np.ndarray]:
    """Maximum thickness and camber (% chord): point i on the upper surface pairs with -i on the lower."""
    p = shape.reshape(len(shape), 2 * n, 2)
    up, lo = p[:, 1:n], p[:, :n:-1]
    return 100 * np.linalg.norm(up - lo, axis=2).max(1), 100 * np.abs((up + lo)[..., 1] / 2).max(1)


def main() -> None:
    state = torch.load(ENCODER, map_location="cpu", weights_only=True)
    cfg = state["config"]
    mean, std = (np.array(a, np.float32) for a in state["norm"]["shape"])
    model = MultiTaskShapeAE(n_in=len(mean), latent=cfg["latent"], hidden=cfg["hidden"])
    model.load_state_dict(state["model"])
    model.eval()

    @torch.no_grad()
    def encode(shape):
        return model.encode(torch.as_tensor((shape - mean) / std)).numpy()

    @torch.no_grad()
    def decode(z):
        return model.decoder(torch.as_tensor(z, dtype=torch.float32)).numpy() * std + mean

    shapes = {k: shape_arrays(state[f"{k}_cases"], cfg["n_per_side"], CACHE)["shape"] for k in ("train", "val")}
    z, z_val = encode(shapes["train"]), encode(shapes["val"])
    centre = z.mean(0)
    _, s, axes = np.linalg.svd(z - centre, full_matrices=False)
    var = s**2 / (s**2).sum()
    pc = (z - centre) @ axes.T
    thick, camber = thickness_camber(shapes["train"], cfg["n_per_side"])

    # checks, on the validation aerofoils
    def rmse(z_):
        return 100 * np.sqrt(((decode(z_) - shapes["val"]) ** 2).mean(1)).mean()

    print("variance per component", var[:6].round(3), "| first three", var[:N_MAP].sum().round(3))
    print(f"outline RMSE, % chord: all 16 {rmse(z_val):.3f}", end="")
    for k in (2, 3):
        print(f", first {k} components {rmse((z_val - centre) @ axes[:k].T @ axes[:k] + centre):.3f}", end="")
    print("\ncorrelation of PC 1-3 with thickness", [round(float(np.corrcoef(pc[:, j], thick)[0, 1]), 3) for j in range(3)],
          "camber", [round(float(np.corrcoef(pc[:, j], camber)[0, 1]), 3) for j in range(3)])

    layers = [model.decoder[i] for i in (0, 2, 4)]
    data = {
        "var": [round(float(v), 4) for v in var],
        "centre": centre.round(5).tolist(),
        "zmax": round(float(np.abs(z).max()), 3),
        "axes": pack(axes),
        "pc": pack(pc),
        "camber": camber.round(2).tolist(),
        "decoder": [{"w": pack(m.weight.detach().numpy()), "b": pack(m.bias.detach().numpy())} for m in layers],
        "outMean": pack(mean),
        "outStd": float(std[0]),
    }
    data = json.loads(json.dumps(data, default=float))
    OUT.write_text("window.FOILPRINT_LATENT=" + json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(OUT, OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
