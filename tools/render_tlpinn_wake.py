"""Render the TL-PINNs wake media for projects/tl-pinns.html.

Input: tl_fields.npz, built by tools/build_tlpinn_fields.py from the TL-PINNs repo (DNS vorticity on a
regular grid over x -1.5..12, y -3..3, and the TL-PINN C prediction over the training box x 1..8, y -2..2, for the
251 frames of the 20 s window). The raw DNS is never copied into the site, only these renders.

Output (assets/media/):
  tlpinn-wake.jpg          DNS vorticity behind the cylinder at t = 0, on the page colour
  tlpinn-compare.mp4/.jpg  DNS (left), the Re = 100 base model unchanged (centre, if given) and TL-PINN C (right) over the 20 s window, with the 4 training
                           snapshots marked on a timeline underneath
  tlpinn-card.mp4/.jpg     homepage card: the Re = 100 wake on the page colour, 3 whole cycles so it loops
  tlpinn-hero.mp4/.jpg     the hero: Re = 100 DNS vorticity over the 20 s window on the dark hero colour
  tlpinn-hero-s4-*.jpg,    the same, only at the 4 or 10 evenly spaced snapshots a TL-PINN would be trained on
  tlpinn-hero-s10-*.jpg    (np.linspace(0, 250, n).astype(int), as in the TL-PINNs pre-processing)

Run: python tools/render_tlpinn_wake.py tl_fields.npz [tl_fields_re100.npz]
(the second file, built the same way from data_re100_35x15x10.npz, gives the hero its more regular Re = 100 wake;
without it the hero uses the Re = 150 DNS)
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

# ---- settings ----
SITE = Path(__file__).resolve().parents[1]
OUT = SITE / "assets" / "media"
BG = np.array([243, 242, 238], float)        # the page colour
POS = np.array([226, 80, 31], float)         # anticlockwise vorticity, the accent
NEG = np.array([31, 111, 209], float)        # clockwise vorticity, the data blue
CYL = (178, 181, 186)
W_FULL = 2.6                                 # |vorticity| drawn at full colour (99th percentile of the DNS)
GAMMA = 0.8
PANEL_W = 720                                # each panel of the comparison, px (box is 7 x 4)
GAP = 24
TIMELINE_H = 44
FPS = 25
CRF = 22


# the dark hero's palette (lab.css .dark tokens)
DARK = dict(bg=np.array([8, 9, 11], float), pos=np.array([255, 106, 61], float), neg=np.array([90, 176, 255], float), cyl=(236, 238, 241))
HERO_W = 1920


def colour(w, bg=BG, pos=POS, neg=NEG):
    """Vorticity to RGB on a background: accent for positive, blue for negative."""
    a = np.clip(np.abs(w) / W_FULL, 0, 1) ** GAMMA
    c = np.where((w > 0)[..., None], pos, neg)
    return (bg + (c - bg) * a[..., None]).astype(np.uint8)


def panel(w, size, **pal):
    """One field (rows = y ascending) as an image of the given size, y up."""
    return Image.fromarray(colour(np.flipud(w), **pal)).resize(size, Image.BICUBIC)


def panel_banded(w, size, bg, pos, neg, levels=7, floor=0.07, ss=2):
    """Crisp version for the hero: the field is upsampled first, then cut into filled contour bands with thin
    darker lines between them, at 2x and downsampled, so edges stay sharp instead of smeared."""
    big = (size[0] * ss, size[1] * ss)
    wi = np.asarray(Image.fromarray(np.flipud(w)).resize(big, Image.BICUBIC))
    a = np.clip(np.abs(wi) / W_FULL, 0, 1)
    lvl = np.where(a < floor, 0, np.ceil(a * levels - 0.15))
    q = np.clip(lvl / levels, 0, 1) ** 0.85
    rgb = bg + (np.where((wi > 0)[..., None], pos, neg) - bg) * q[..., None]
    sl = lvl * np.sign(wi)
    edge = (np.diff(sl, axis=0, prepend=sl[:1]) != 0) | (np.diff(sl, axis=1, prepend=sl[:, :1]) != 0)
    rgb[edge] = rgb[edge] * 0.55 + bg * 0.45
    return Image.fromarray(rgb.astype(np.uint8)).resize(size, Image.LANCZOS)


def panel_smooth(w, size, bg, pos, neg, w_full=2.4, floor=0.03):
    """Smooth shading for the hero, sharper than panel(): the field (not the colours) is upsampled to full size,
    then coloured with a steeper ramp, so edges of the vortices read clearly."""
    wi = np.asarray(Image.fromarray(np.flipud(w)).resize(size, Image.BICUBIC))
    a = np.clip((np.abs(wi) / w_full - floor) / (1 - floor), 0, 1)
    a = a ** 0.75
    rgb = bg + (np.where((wi > 0)[..., None], pos, neg) - bg) * a[..., None]
    return Image.fromarray(rgb.astype(np.uint8))


def draw_cylinder(img, x0, x1, y0, y1, fill=CYL):
    """Disc for the cylinder (D = 1 at the origin) in an image spanning x0..x1, y0..y1."""
    d = ImageDraw.Draw(img)
    sx, sy = img.width / (x1 - x0), img.height / (y1 - y0)
    d.ellipse([(-0.5 - x0) * sx, (y1 - 0.5) * sy, (0.5 - x0) * sx, (y1 + 0.5) * sy], fill=fill)


def encode(frames, out):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", str(frames / "%04d.png"),
                    "-c:v", "libx264", "-crf", str(CRF), "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                    "-an", "-map_metadata", "-1", str(out)], check=True)


HERO_Y = 2.4                                 # hero shows |y| <= this, a wide strip that sits above the title


def hero(dns, gx, gy):
    """Dark hero: every frame as a video, plus the 4- and 10-snapshot samplings as stills."""
    iy = np.abs(gy) <= HERO_Y + 1e-6
    dns, gy = dns[:, iy, :], gy[iy]
    size = (HERO_W, round(HERO_W * (gy[-1] - gy[0]) / (gx[-1] - gx[0])) // 2 * 2)
    # pure black: the page shows these with mix-blend-mode: lighten, so black takes the hero colour exactly
    pal = dict(bg=np.zeros(3), pos=DARK["pos"], neg=DARK["neg"])
    def frame(n):
        im = panel_smooth(dns[n], size, **pal)
        draw_cylinder(im, gx[0], gx[-1], gy[0], gy[-1], fill=DARK["cyl"])
        return im
    frames = Path("/tmp/tlpinn_hero"); frames.mkdir(exist_ok=True)
    for f in frames.glob("*.png"):
        f.unlink()
    for n in range(dns.shape[0]):
        im = frame(n); im.save(frames / f"{n:04d}.png")
        if n == 0:
            im.save(OUT / "tlpinn-hero.jpg", quality=84)
    encode(frames, OUT / "tlpinn-hero.mp4")
    for k in (4, 10):
        for j, n in enumerate(np.linspace(0, dns.shape[0] - 1, k).astype(int)):
            frame(n).save(OUT / f"tlpinn-hero-s{k}-{j}.jpg", quality=80)


def card(dns, gx, gy, period_frames=73.5, cycles=3, width=1280):
    """Homepage card: the wake on the page colour, cropped to 16:10 and cut to whole shedding cycles so it loops."""
    x0, x1 = -1.2, -1.2 + (gy[-1] - gy[0]) * 1.6
    ix = (gx >= x0) & (gx <= x1 + 1e-6)
    size = (width, round(width / 1.6) // 2 * 2)
    frames = Path("/tmp/tlpinn_card"); frames.mkdir(exist_ok=True)
    for f in frames.glob("*.png"):
        f.unlink()
    n_end = int(round(period_frames * cycles))
    for n in range(n_end):
        im = panel_smooth(dns[n][:, ix], size, bg=BG, pos=POS, neg=NEG)
        draw_cylinder(im, gx[ix][0], gx[ix][-1], gy[0], gy[-1])
        im.save(frames / f"{n:04d}.png")
        if n == 0:
            im.save(OUT / "tlpinn-card.jpg", quality=86)
    encode(frames, OUT / "tlpinn-card.mp4")


def main(src, hero_src=None, base_src=None):
    d = np.load(src)
    dns, pinn = d["dns_w"].astype(np.float32), d["pinn_w"].astype(np.float32)
    gx, gy, bx, by = d["gx"], d["gy"], d["bx"], d["by"]
    train = set(int(i) for i in d["train_t"])
    grid = d["train_xy"]
    nt = dns.shape[0]

    # ---- still: the whole DNS wake at t = 0 ----
    W = 1800
    still = panel(dns[0], (W, round(W * (gy[-1] - gy[0]) / (gx[-1] - gx[0]))))
    draw_cylinder(still, gx[0], gx[-1], gy[0], gy[-1])
    still.save(OUT / "tlpinn-wake.jpg", quality=88)

    compare(dns, pinn, gx, gy, bx, by, train, grid, base_src)
    if hero_src:
        h = np.load(hero_src)
        hero(h["dns_w"].astype(np.float32), h["gx"], h["gy"])
        card(h["dns_w"].astype(np.float32), h["gx"], h["gy"])
    else:
        hero(dns, gx, gy)
    print("wrote", OUT / "tlpinn-wake.jpg", OUT / "tlpinn-compare.mp4")


def compare(dns, pinn, gx, gy, bx, by, train, grid, base_src=None):
    """DNS cropped to the box, then (if given) the Re = 100 base model applied unchanged, then TL-PINN C."""
    base = np.load(base_src)["base_w"].astype(np.float32) if base_src else None
    nt = dns.shape[0]
    ix = (gx >= bx[0] - 1e-6) & (gx <= bx[-1] + 1e-6)
    iy = (gy >= by[0] - 1e-6) & (gy <= by[-1] + 1e-6)
    ph = round(PANEL_W * 4 / 7) // 2 * 2
    size = (PANEL_W, ph)
    panels = 3 if base is not None else 2
    Wv, Hv = panels * PANEL_W + (panels - 1) * GAP, ph + TIMELINE_H
    frames = Path("/tmp/tlpinn_frames"); frames.mkdir(exist_ok=True)
    for f in frames.glob("*.png"):
        f.unlink()
    gxp = (grid[:, 0] - bx[0]) / (bx[-1] - bx[0]) * PANEL_W + (panels - 1) * (PANEL_W + GAP)
    gyp = (by[-1] - grid[:, 1]) / (by[-1] - by[0]) * ph
    t0, t1 = 40, Wv - 40
    for n in range(nt):
        im = Image.new("RGB", (Wv, Hv), tuple(BG.astype(int)))
        im.paste(panel(dns[n][np.ix_(iy, ix)], size), (0, 0))
        if base is not None:
            im.paste(panel(base[n], size), (PANEL_W + GAP, 0))
        im.paste(panel(pinn[n], size), ((panels - 1) * (PANEL_W + GAP), 0))
        dr = ImageDraw.Draw(im)
        on = n in train
        r = 4 if on else 1.6
        for x, y in zip(gxp, gyp):        # the TL-PINN's 15 x 5 data points; full size on a training snapshot
            dr.ellipse([x - r, y - r, x + r, y + r], fill=(18, 20, 24) if on else (111, 116, 124))
        # timeline: the 20 s window, ticks at the training snapshots, a dot for now
        y = ph + TIMELINE_H // 2
        dr.line([t0, y, t1, y], fill=(200, 198, 192), width=2)
        for k in train:
            x = t0 + k / (nt - 1) * (t1 - t0)
            dr.line([x, y - 9, x, y + 9], fill=(18, 20, 24), width=2)
        x = t0 + n / (nt - 1) * (t1 - t0)
        dr.ellipse([x - 6, y - 6, x + 6, y + 6], fill=tuple(POS.astype(int)))
        im.save(frames / f"{n:04d}.png")
        if n == 0:
            im.save(OUT / "tlpinn-compare.jpg", quality=88)
    encode(frames, OUT / "tlpinn-compare.mp4")


if __name__ == "__main__":
    a = sys.argv[1:] + [None] * 3
    main(a[0] or "tl_fields.npz", a[1], a[2])
