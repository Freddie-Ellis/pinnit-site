/* The Neurolume page's hero: the network from Neurolume's examples/live_training.py (8 → 128 → 128 → 1) drawn the way
   the viewer draws it, replaying its training run. Each line is one of the connections Neurolume sampled for its layer
   (the strongest at some point in the run); brightness follows |weight| at that step, interpolated between the kept
   snapshots. Lines add up where they overlap, as in the viewer's dark theme. Pointing at a neuron picks out its lines.
   Data: assets/data/neurolume-hero.js, from tools/build_neurolume_media.py. The canvas can set data-theme="light" (the
   viewer's light theme, used for the homepage card's video), data-span="a,b" and data-rows="top,bottom" (fractions).
*/
(function () {
  "use strict";
  // ---- settings ----
  const PLAY_S = 26, HOLD_S = 4, FADE_S = 1.2;          // the replay: steps 0 → 20,000, a pause, then fade back to the start
  const GAMMA = 2.6, FLOOR = 0.035, BOOST = 1.6;        // |w| (0-1 per layer) → line brightness, as the viewer's live look
  const BUCKETS = 14;                                   // brightness levels, one path each
  const EDGE_WIDTH = 0.8, NEURON_R = 1.6;
  const SPAN_WIDE = [0.46, 0.93], SPAN_NARROW = [0.06, 0.94];   // where the columns sit, as fractions of the width
  const ROWS_WIDE = [0.25, 0.82], ROWS_NARROW = [0.12, 0.44];   // vertical extent of the widest column (narrow: above the title)
  const THEMES = {   // Neurolume's Ember colour map in each theme, input → output
    dark: { gradient: ["#ffa94d", "#ff6b9a", "#c084fc", "#9f8cff"], bg: "#08090b", neuron: "#fafafa", blend: "lighter", alpha: 0.55 },
    light: { gradient: ["#e8590c", "#d6336c", "#7c3aed", "#5b21b6"], bg: "#f3f2ee", neuron: "#18181b", blend: "source-over", alpha: 0.5 },
  };
  const FPS = 30;

  const D = window.NL_HERO, canvas = document.getElementById("hero-nl");
  if (!D || !canvas) return;
  const T = THEMES[canvas.dataset.theme] || THEMES.dark;
  const nums = (v) => v && v.split(",").map(Number);
  const spanSet = nums(canvas.dataset.span), rowsSet = nums(canvas.dataset.rows);
  const ctx = canvas.getContext("2d");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nSnap = D.steps.length;

  // decode each layer's bytes: snapshot by snapshot, in pair order
  const layers = D.layers.map((l, i) => {
    const raw = Uint8Array.from(atob(l.w), (c) => c.charCodeAt(0));
    return { from: l.from, to: l.to, n: l.from.length, w: raw, left: i, right: i + 1 };
  });

  let W = 0, H = 0, colX = [], rowY = [];
  function layout() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [a, b] = spanSet || (W < 760 ? SPAN_NARROW : SPAN_WIDE);
    colX = D.sizes.map((_, i) => W * (a + (b - a) * i / (D.sizes.length - 1)));
    const [t0, t1] = rowsSet || (W < 760 ? ROWS_NARROW : ROWS_WIDE);
    const top = H * t0, bottom = H * t1, mid = (top + bottom) / 2;
    const pitch = (bottom - top) / (Math.max(...D.sizes) - 1);
    // small columns keep a wider pitch, centred, as in the viewer
    rowY = D.sizes.map((n) => {
      const p = n > 16 ? pitch : Math.min(pitch * 5, (bottom - top) / 4 / Math.max(1, n - 1));
      return Array.from({ length: n }, (_, j) => mid + (j - (n - 1) / 2) * p);
    });
  }

  // one cubic per connection, flat at both ends
  function curve(path, x0, y0, x1, y1) {
    const dx = (x1 - x0) * 0.5;
    path.moveTo(x0, y0); path.bezierCurveTo(x0 + dx, y0, x1 - dx, y1, x1, y1);
  }

  let hover = null;   // {col, row} of the neuron under the pointer
  function draw(s, fade) {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(colX[0], 0, colX[colX.length - 1], 0);
    T.gradient.forEach((c, i) => grad.addColorStop(i / (T.gradient.length - 1), c));
    ctx.strokeStyle = grad; ctx.lineWidth = EDGE_WIDTH;
    ctx.globalCompositeOperation = T.blend;

    const k0 = Math.floor(s), k1 = Math.min(nSnap - 1, k0 + 1), f = s - k0;
    for (const L of layers) {
      const paths = Array.from({ length: BUCKETS }, () => new Path2D());
      const lit = new Path2D();
      const a0 = k0 * L.n, a1 = k1 * L.n, xl = colX[L.left], xr = colX[L.right];
      const yl = rowY[L.left], yr = rowY[L.right];
      for (let e = 0; e < L.n; e++) {
        const v = ((1 - f) * L.w[a0 + e] + f * L.w[a1 + e]) / 255;
        const touches = hover && ((hover.col === L.left && hover.row === L.from[e]) || (hover.col === L.right && hover.row === L.to[e]));
        if (touches) { curve(lit, xl, yl[L.from[e]], xr, yr[L.to[e]]); continue; }
        const b = Math.min(1, FLOOR + BOOST * Math.pow(v, GAMMA));
        curve(paths[Math.min(BUCKETS - 1, Math.floor(b * BUCKETS))], xl, yl[L.from[e]], xr, yr[L.to[e]]);
      }
      const dim = hover ? 0.3 : 1;
      paths.forEach((p, i) => { ctx.globalAlpha = fade * dim * (i + 0.5) / BUCKETS * T.alpha; ctx.stroke(p); });
      ctx.globalAlpha = fade; ctx.lineWidth = EDGE_WIDTH * 1.4; ctx.stroke(lit); ctx.lineWidth = EDGE_WIDTH;
    }

    // neurons: white dots with a soft halo
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = T.neuron;
    rowY.forEach((ys, i) => ys.forEach((y) => {
      ctx.globalAlpha = fade; ctx.beginPath(); ctx.arc(colX[i], y, NEURON_R, 0, 2 * Math.PI); ctx.fill();
    }));
    ctx.globalAlpha = 1;
  }

  // ---- time ----
  const CYCLE = PLAY_S + HOLD_S + FADE_S;
  function frameAt(t) {
    const c = t % CYCLE;
    const s = Math.min(1, c / PLAY_S) * (nSnap - 1);
    const fade = c < FADE_S ? c / FADE_S : c > PLAY_S + HOLD_S ? 1 - (c - PLAY_S - HOLD_S) / FADE_S : 1;
    return [s, Math.max(0, Math.min(1, fade))];
  }
  let running = false, raf = 0, last = 0, t = 0, prev = 0;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (now - last < 1000 / FPS - 1) return;
    t += Math.min(0.1, (now - (prev || now)) / 1000); prev = now; last = now;
    draw(...frameAt(t));
  }
  const still = () => draw(nSnap - 1, 1);

  // ---- pointer: the nearest neuron in the nearest column ----
  canvas.addEventListener("pointermove", (ev) => {
    const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    let col = -1, best = 18;
    colX.forEach((cx, i) => { if (Math.abs(cx - x) < best) { best = Math.abs(cx - x); col = i; } });
    let next = null;
    if (col >= 0) {
      const ys = rowY[col]; let row = 0;
      ys.forEach((yy, j) => { if (Math.abs(yy - y) < Math.abs(ys[row] - y)) row = j; });
      if (Math.abs(ys[row] - y) < 14) next = { col, row };
    }
    if ((next && hover && next.col === hover.col && next.row === hover.row) || next === hover) return;
    hover = next;
    canvas.style.cursor = hover ? "crosshair" : "";
    if (!running) still();
  });
  canvas.addEventListener("pointerleave", () => { hover = null; canvas.style.cursor = ""; if (!running) still(); });

  layout(); still();
  addEventListener("resize", () => { layout(); if (!running) still(); });
  if (reduceMotion) return;
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !running) { running = true; prev = 0; raf = requestAnimationFrame(loop); }
    else if (!e.isIntersecting && running) { running = false; cancelAnimationFrame(raf); }
  }).observe(canvas);
})();
