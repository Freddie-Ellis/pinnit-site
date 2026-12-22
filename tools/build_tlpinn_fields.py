"""Build tl_fields.npz for tools/render_tlpinn_wake.py from Freddie's TL-PINNs repo (read-only).

DNS: velocities on the FreeFem++ mesh nodes (temp/data_re150_15x5x4.npz) are triangulated; vorticity is taken per
triangle (exact for a linear field), area-averaged to the nodes and interpolated onto a regular grid.
TL-PINN C: the saved weights (8 x 20 tanh, outputs psi and p) are evaluated in NumPy on the training box, and
vorticity is -lap(psi) by finite differences.

Run from anywhere with NumPy and SciPy: python tools/build_tlpinn_fields.py [path to TL-PINNs repo] [out.npz]
Writes only derived fields; the DNS itself stays in the TL-PINNs repo and is never published.
"""
import sys
from pathlib import Path

import numpy as np
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import Delaunay

# ---- settings ----
REPO = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / "OneDrive - University of Southampton/Desktop/University/Part III/Individual Project/Code/TL-PINNs"
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("tl_fields.npz")
DATA = "temp/data_re150_15x5x4.npz"                                          # TL-PINN C's training set
MODEL = "models/Re100wcp_TLnyq4snap150_[1, 2]/Re100wcp_60000_TL150_100000.npz"  # C from the 60k base model
NT = 251                       # frames 0..250 span the 20 s window (dt = 0.08)
H = 0.05                       # TL-PINN grid spacing, cylinder diameters
DNS_H = 0.02                   # DNS render grid spacing
VIEW = (-1.5, 12.0, -3.0, 3.0)  # DNS render extent
BOX = (1.0, 8.0, -2.0, 2.0)     # TL-PINN training box


def dns_vorticity(xy, uv, gx, gy):
    tri = Delaunay(xy); S = tri.simplices; P = xy[S]
    keep = (P.mean(1) ** 2).sum(1) > 0.25                     # drop triangles spanning the cylinder
    x1, y1, x2, y2, x3, y3 = P[:, 0, 0], P[:, 0, 1], P[:, 1, 0], P[:, 1, 1], P[:, 2, 0], P[:, 2, 1]
    det = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1); area = np.where(keep, np.abs(det) / 2, 0)
    nodew = np.bincount(S.ravel(), weights=np.repeat(area, 3), minlength=len(xy))
    GX, GY = np.meshgrid(gx, gy); inside = GX ** 2 + GY ** 2 <= 0.25
    interp = LinearNDInterpolator(tri, np.zeros(len(xy)))
    out = np.zeros((uv.shape[2],) + GX.shape, np.float16)
    for n in range(uv.shape[2]):
        u, v = uv[:, 0, n], uv[:, 1, n]
        vx = ((v[S[:, 1]] - v[S[:, 0]]) * (y3 - y1) - (v[S[:, 2]] - v[S[:, 0]]) * (y2 - y1)) / det
        uy = ((u[S[:, 2]] - u[S[:, 0]]) * (x2 - x1) - (u[S[:, 1]] - u[S[:, 0]]) * (x3 - x1)) / det
        w = np.where(keep, vx - uy, 0)
        interp.values = (np.bincount(S.ravel(), weights=np.repeat(w * area, 3), minlength=len(xy)) / np.maximum(nodew, 1e-12))[:, None]
        g = interp(GX, GY); g[np.isnan(g) | inside] = 0
        out[n] = g
    return out


def main():
    d = np.load(REPO / DATA)
    X = np.hstack([d["x_train"], d["y_train"], d["t_train"]]); lb, ub = X.min(0), X.max(0)
    c = d["coord_data"].astype(float)
    m = (c[:, 0] >= VIEW[0] - 0.5) & (c[:, 0] <= VIEW[1] + 0.5) & (c[:, 1] >= VIEW[2] - 0.5) & (c[:, 1] <= VIEW[3] + 0.5)
    uv = d["vel_data"][m][:, :, :NT].astype(float)
    t = np.linspace(0, 20, NT)
    gx = np.arange(VIEW[0], VIEW[1] + 1e-9, DNS_H); gy = np.arange(VIEW[2], VIEW[3] + 1e-9, DNS_H)
    dns_w = dns_vorticity(c[m], uv, gx, gy)

    w = np.load(REPO / MODEL)
    Ws = [w[f"weight_{i}"] for i in range(9)]; Bs = [w[f"bias_{i}"] for i in range(9)]
    def psi(x, y, tt):
        h = 2.0 * (np.stack([x, y, tt], 1) - lb) / (ub - lb) - 1.0
        for Wl, bl in zip(Ws[:-1], Bs[:-1]): h = np.tanh(h @ Wl + bl)
        return (h @ Ws[-1] + Bs[-1])[:, 0]
    bx = np.arange(BOX[0], BOX[1] + 1e-9, H); by = np.arange(BOX[2], BOX[3] + 1e-9, H); BX, BY = np.meshgrid(bx, by)
    pinn_w = np.zeros((NT,) + BX.shape, np.float16)
    for n in range(NT):
        p = psi(BX.ravel(), BY.ravel(), np.full(BX.size, t[n])).reshape(BX.shape)
        u = np.gradient(p, H, axis=0); v = -np.gradient(p, H, axis=1)
        pinn_w[n] = np.gradient(v, H, axis=1) - np.gradient(u, H, axis=0)

    # check against the report (3.38% in u at t = 0) and over the window
    inb = (c[:, 0] >= BOX[0]) & (c[:, 0] <= BOX[1]) & (c[:, 1] >= BOX[2]) & (c[:, 1] <= BOX[3]); Pb = c[inb]; e = 1e-3
    num = den = 0.0
    for n in range(NT):
        tt = np.full(len(Pb), t[n])
        u = (psi(Pb[:, 0], Pb[:, 1] + e, tt) - psi(Pb[:, 0], Pb[:, 1] - e, tt)) / (2 * e); U = d["vel_data"][inb, 0, n]
        if n == 0: print("rel L2 u at t = 0: %.2f%%" % (100 * np.linalg.norm(u - U) / np.linalg.norm(U)))
        num += ((u - U) ** 2).sum(); den += (U ** 2).sum()
    print("rel L2 u over the window: %.2f%%" % (100 * np.sqrt(num / den)))

    np.savez_compressed(OUT, dns_w=dns_w, pinn_w=pinn_w, gx=gx, gy=gy, bx=bx, by=by, t=t,
                        train_t=d["time_indices"], train_xy=d["coord_grid"])
    print("wrote", OUT)


if __name__ == "__main__":
    main()
