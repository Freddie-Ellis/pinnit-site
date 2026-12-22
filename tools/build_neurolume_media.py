"""The Neurolume page's media, made with Neurolume itself from the examples in its repository.

1. Trains the model from ``examples/live_training.py`` under ``neurolume.watch()`` and keeps the run:
   - ``assets/neurolume-run.html``: the run exported with ``export_html`` (the page's interactive figure),
   - ``assets/data/neurolume-hero.js``: the sampled connections of each dense layer and their values at
     ``HERO_SNAPSHOTS`` points in training (quantised to bytes), drawn by ``assets/nl-hero.js``.
2. Exports the README's examples (MLP, LeNet on the sample digit, the sensor system, the plant monitor) and
   screenshots them, and the run, in headless Chrome: ``assets/media/nl-story-*.jpg`` for the scroll story.
3. Films ``assets/nl-hero.js`` in the viewer's light theme for the homepage card: ``assets/media/nl-card.mp4`` (+ .jpg),
   one replay of the run, by stepping the page's clock frame by frame.

Needs neurolume (``pip install -e`` of the repository), torch, playwright and ffmpeg, with a Chrome or Chromium:
    python tools/build_neurolume_media.py [path to the neurolume repository] [path to chrome]
"""
import asyncio
import base64
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import torch
from torch import nn

import neurolume

# ---- settings ----
REPO = Path(sys.argv[1] if len(sys.argv) > 1 else "C:/dev/Neurolume/neurolume")
CHROME = sys.argv[2] if len(sys.argv) > 2 else None   # None: playwright's own Chromium
SITE = Path(__file__).resolve().parents[1]
STEPS = 20000                 # as in examples/live_training.py
EVERY_SECONDS = 0.02          # weight readings: often, so the hero has a reading near every snapshot it keeps
HERO_SNAPSHOTS = 40
HERO_MAX_PAIRS = 4000         # per layer: the connections that are strongest at any kept snapshot
EXPORT_SNAPSHOTS = 16         # weight snapshots in the page's run export (Neurolume's default is 50; 16 keeps it near 5 MB)
VIEW = {"width": 1600, "height": 1000}
JPEG_QUALITY = 88
CARD = {"width": 1280, "height": 800}
CARD_FPS = 24
CARD_SECONDS = 31.2          # one cycle of the hero's replay (PLAY_S + HOLD_S + FADE_S in assets/nl-hero.js)

sys.path.insert(0, str(REPO / "examples"))
from live_training import target  # noqa: E402
from mlp import MLP  # noqa: E402
from cnn import LeNet  # noqa: E402
from system import build_system  # noqa: E402
from nested_system import build_nested_system  # noqa: E402
from neurolume.demo import sample_digit  # noqa: E402


def train_run() -> neurolume.live.Session:
    """examples/live_training.py, with the viewer's browser left closed."""
    torch.manual_seed(0)
    x_train, x_val = torch.randn(200, 8), torch.randn(512, 8)
    y_train = target(x_train) + 0.8 * torch.randn(200, 1)
    y_val = target(x_val) + 0.8 * torch.randn(512, 1)
    model = nn.Sequential(nn.Linear(8, 128), nn.ReLU(), nn.Linear(128, 128), nn.ReLU(), nn.Linear(128, 1))
    optimiser = torch.optim.Adam(model.parameters(), lr=5e-5)
    live = neurolume.watch(model, (8,), open_browser=False, every_seconds=EVERY_SECONDS)
    for step in range(STEPS):
        batch = torch.randint(0, 200, (32,))
        loss = nn.functional.mse_loss(model(x_train[batch]), y_train[batch])
        optimiser.zero_grad()
        loss.backward()
        optimiser.step()
        live.log(step, loss=loss)
        if step % 100 == 0:
            with torch.no_grad():
                predicted = model(x_val)
            live.log(step, split="val", loss=nn.functional.mse_loss(predicted, y_val))
            live.predictions(step, predicted, y_val)
    live.finish(block=False)
    return live


def hero_data(live: neurolume.live.Session) -> dict:
    """Per dense layer: its sampled connections and |weight| at each kept snapshot, scaled to 0-255 per layer."""
    saved = live.run.saved(HERO_SNAPSHOTS)
    graph = saved.graph
    dense = [n for n in graph.nodes if n.type == "dense"]
    sizes = [graph.nodes[0].output_shape[-1]] + [n.output_shape[-1] for n in dense]
    layers = []
    for node in dense:
        pairs = np.array(graph.weights[node.id].pairs)
        values = np.stack([np.frombuffer(base64.b64decode(s.layers[node.id]), "<f4") for s in saved.snapshots])
        mag = np.abs(values)
        keep = np.sort(np.argsort(-mag.max(axis=0))[:HERO_MAX_PAIRS])
        pairs, mag = pairs[keep], mag[:, keep]
        q = np.round(255 * mag / mag.max()).astype(np.uint8)
        layers.append({
            "id": node.id,
            "from": pairs[:, 0].astype(int).tolist(),
            "to": pairs[:, 1].astype(int).tolist(),
            "w": base64.b64encode(q.tobytes()).decode(),   # snapshot by snapshot, in pair order
        })
    return {"sizes": sizes, "steps": [s.step for s in saved.snapshots], "layers": layers}


# The run export sits on the light page: it opens in the light theme whatever the visitor's system prefers, and on the
# network with the Training panel closed (the viewer's own defaults are the system theme and the panel open).
EMBED_DEFAULTS = ("<script>(function(){const get=Storage.prototype.getItem;Storage.prototype.getItem=function(k){"
                  "if(k==='neurolume-theme')return 'light';const v=get.call(this,k);"
                  "return v===null&&k.startsWith('neurolume-layout:')?'{\"open\":false}':v}})()</script>")


def write_exports(live: neurolume.live.Session, out: Path) -> dict[str, Path]:
    neurolume.live.EXPORT_SNAPSHOTS = EXPORT_SNAPSHOTS
    torch.manual_seed(0)
    digit = torch.from_numpy(sample_digit()).reshape(1, 1, 28, 28)
    pages = {
        "mlp": neurolume.export_html(MLP(), (1, 28, 28), out / "mlp.html"),
        "cnn": neurolume.export_html(LeNet(), digit, out / "cnn.html"),
        "system": neurolume.export_html(build_system(), path=out / "system.html"),
        "nested": neurolume.export_html(build_nested_system(), path=out / "nested.html"),
        "run": neurolume.export_html(live, path=out / "run.html"),
    }
    return pages


async def screenshots(pages: dict[str, Path], media: Path) -> None:
    from playwright.async_api import async_playwright

    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=CHROME, args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])

        async def shot(name: str, page_key: str, action=None, wait_ms: int = 3500) -> None:
            page = await browser.new_page(viewport=VIEW)
            await page.add_init_script("localStorage.setItem('neurolume-theme', 'dark')")
            await page.goto(pages[page_key].resolve().as_uri())
            await page.wait_for_timeout(wait_ms)
            if action:
                await action(page)
                await page.wait_for_timeout(2000)
            await page.screenshot(path=str(media / f"nl-story-{name}.jpg"), type="jpeg", quality=JPEG_QUALITY)
            await page.close()

        async def close_training(page) -> None:
            # a finished run opens with its Training panel showing; close it to see the network
            await page.locator("button[data-action=close]").click()

        async def show_change(page) -> None:
            await close_training(page)
            await page.locator("[data-edges=change]").click()

        async def open_detector(page) -> None:
            await page.get_by_text("Fault detector", exact=True).last.click()

        await shot("mlp", "mlp")
        await shot("cnn", "cnn")
        await shot("system", "system")
        await shot("nested", "nested")
        await shot("nested-open", "nested", open_detector)
        await shot("run", "run", close_training)
        await shot("change", "run", show_change)
        await shot("training", "run")
        await browser.close()


# The card: the hero script on a bare page, its animation clock driven from here.
CARD_PAGE = """<!doctype html><html><body style="margin:0;background:#f3f2ee">
<canvas id="hero-nl" data-theme="light" data-span="0.1,0.9" data-rows="0.12,0.88" style="display:block;width:{w}px;height:{h}px"></canvas>
<script src="{site}/assets/data/neurolume-hero.js"></script><script src="{site}/assets/nl-hero.js"></script></body></html>"""
MANUAL_CLOCK = """window.__frames = [];
window.requestAnimationFrame = (cb) => { window.__frames.push(cb); return window.__frames.length; };
window.cancelAnimationFrame = () => {};
window.IntersectionObserver = class { constructor(cb) { this.cb = cb; } observe() { this.cb([{ isIntersecting: true }]); } };
window.__tick = (now) => { const due = window.__frames; window.__frames = []; due.forEach((cb) => cb(now)); };"""


async def film_card(media: Path) -> None:
    from playwright.async_api import async_playwright

    out = media / "nl-card.mp4"
    ffmpeg = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(CARD_FPS), "-i", "-",
                               "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", "-preset", "slow", "-movflags", "+faststart", "-an", str(out)],
                              stdin=subprocess.PIPE)
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=CHROME)
        page = await browser.new_page(viewport=CARD, device_scale_factor=1)
        await page.add_init_script(MANUAL_CLOCK)
        html = Path(tempfile.gettempdir()) / "nl-card.html"
        html.write_text(CARD_PAGE.format(w=CARD["width"], h=CARD["height"], site=SITE.as_uri()), encoding="utf-8")
        await page.goto(html.as_uri())
        n = round(CARD_SECONDS * CARD_FPS)
        for i in range(n):
            await page.evaluate(f"window.__tick({1000 + i * 1000 / CARD_FPS})")
            jpeg = await page.evaluate("document.getElementById('hero-nl').toDataURL('image/jpeg', 0.92).split(',')[1]")
            frame = base64.b64decode(jpeg)
            ffmpeg.stdin.write(frame)
            if i == round(0.8 * 26 * CARD_FPS):   # the poster: late in training
                (media / "nl-card.jpg").write_bytes(frame)
        await browser.close()
    ffmpeg.stdin.close()
    ffmpeg.wait()


def main() -> None:
    live = train_run()
    data = hero_data(live)
    (SITE / "assets/data/neurolume-hero.js").write_text(
        "/* Built by tools/build_neurolume_media.py: examples/live_training.py's run, sampled connections per dense layer. */\n"
        f"window.NL_HERO = {json.dumps(data, separators=(',', ':'))};\n", encoding="utf-8")
    with tempfile.TemporaryDirectory() as tmp:
        pages = write_exports(live, Path(tmp))
        run_page = pages["run"].read_text(encoding="utf-8").replace("<head>", "<head>" + EMBED_DEFAULTS, 1)
        (SITE / "assets/neurolume-run.html").write_text(run_page, encoding="utf-8")
        asyncio.run(screenshots(pages, SITE / "assets/media"))
    asyncio.run(film_card(SITE / "assets/media"))
    live.stop()
    print("hero:", data["sizes"], [len(layer["from"]) for layer in data["layers"]], "steps", data["steps"][0], "to", data["steps"][-1])


if __name__ == "__main__":
    main()
