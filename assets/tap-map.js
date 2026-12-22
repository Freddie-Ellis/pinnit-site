/* The RL gust control page's tap figures, drawn from the confirmed 48-tap layout (window.RLGC_WING.taps).

   1. Tap map: the planform (the CFD wall mesh seen from above), upper and lower skin side by side, with each tap
      coloured by the rule that placed it. The slider adds the taps in the order the layout was scored; the readout
      and the curve give the fraction of each load's variance still unexplained with that many taps in.
   2. Actuator observability: how well all 48 taps, on their own, give each control surface's deflection
      (cross-validated R², with sensor noise).

   Every number here comes from RLGustControl (src/ml/taps/confirmed_taps.py); nothing is computed in the page
   except the drawing. Markup: #tap-map (canvas), #tap-n (range), #tap-play, #tap-ro-*, #tap-curve, #tap-obs (svg).
*/
(function () {
  "use strict";

  const D = window.RLGC_WING;
  if (!D || !D.taps) return;
  const T = D.taps;

  // ---- settings ----
  const GROUP = {   // colour and name for each placement rule (validated as a categorical set on the page colour)
    actuator: { colour: "#e2501f", name: "Actuator-observable" },
    LEV:      { colour: "#1f6fd1", name: "Along the vortex" },
    greedy:   { colour: "#1b8a5a", name: "Greedy" },
  };
  const LOADS = [   // the three targets, told apart by line style (colour is taken by the groups)
    { key: "C_L", label: "C<sub>L</sub>", text: "CL", dash: "" },
    { key: "C_m", label: "C<sub>m</sub>", text: "Cm", dash: "6 4" },
    { key: "C_l", label: "C<sub>l</sub>", text: "Cl", dash: "2 3" },
  ];
  const PLAY_MS_PER_TAP = 260;
  const INK = "#121418", INK_3 = "#6f747c", LINE = "rgba(18,20,24,0.12)", SILHOUETTE = "#e2dfd7";

  const $ = (id) => document.getElementById(id);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const n = T.list.length;

  // ---- planform: the wall mesh's triangles projected on to x-y ----
  function decode(b64, Type) {
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Type(bytes.buffer);
  }
  // a coarse copy of the wall mesh (x, y only): the full one has 120k triangles, far too many to fill as a canvas path
  const pos = decode(D.planform.positions, Float32Array), idx = decode(D.planform.indices, Uint16Array);
  let xLo = Infinity, xHi = -Infinity, yLo = Infinity, yHi = -Infinity;
  for (let i = 0; i < pos.length; i += 2) {
    xLo = Math.min(xLo, pos[i]); xHi = Math.max(xHi, pos[i]); yLo = Math.min(yLo, pos[i + 1]); yHi = Math.max(yHi, pos[i + 1]);
  }

  // ---- 1. tap map ----
  const canvas = $("tap-map");
  let shown = n, hover = null, panels = [];
  if (canvas) {
    const ctx = canvas.getContext("2d");
    const slider = $("tap-n"), playBtn = $("tap-play"), tip = $("tap-tip");
    let planform = null, W = 0, H = 0;

    function layout() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // two panels, nose up: x runs down the page, y across (seen from above for both skins); stacked on a phone
      const stack = W < 560, gap = 28, top = 30;
      const pw = stack ? W : (W - gap) / 2, ph = stack ? (H - 2 * top) / 2 : H - top - 6;
      const s = Math.min(pw / (yHi - yLo), ph / (xHi - xLo));
      panels = [false, true].map((lower, k) => {
        const bx = stack ? 0 : k * (pw + gap), by = stack ? k * (ph + top) : 0;
        const ox = bx + (pw - s * (yHi - yLo)) / 2, oy = by + top + (ph - s * (xHi - xLo)) / 2;
        return { lower, ox, oy, s, X: (y) => ox + (y - yLo) * s, Y: (x) => oy + (x - xLo) * s, ty: by + 14,
                 title: lower ? "Lower skin, seen from above" : "Upper skin" };
      });
      // the silhouette is the same for both panels: draw it once off screen and stamp it
      planform = document.createElement("canvas");
      planform.width = canvas.width; planform.height = canvas.height;
      const pc = planform.getContext("2d");
      pc.setTransform(dpr, 0, 0, dpr, 0, 0);
      pc.fillStyle = SILHOUETTE; pc.strokeStyle = SILHOUETTE; pc.lineWidth = 0.8;
      for (const p of panels) {
        pc.beginPath();
        for (let t = 0; t < idx.length; t += 3) {
          let A = [p.X(pos[idx[t] * 2 + 1]), p.Y(pos[idx[t] * 2])], B = [p.X(pos[idx[t + 1] * 2 + 1]), p.Y(pos[idx[t + 1] * 2])];
          const C = [p.X(pos[idx[t + 2] * 2 + 1]), p.Y(pos[idx[t + 2] * 2])];
          // the upper and lower skins project with opposite windings, which would cancel under the non-zero fill rule
          if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0) [A, B] = [B, A];
          pc.moveTo(A[0], A[1]); pc.lineTo(B[0], B[1]); pc.lineTo(C[0], C[1]); pc.closePath();
        }
        pc.fill(); pc.stroke();
      }
      draw();
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(planform, 0, 0, W, H);
      ctx.font = '11px "IBM Plex Mono", monospace'; ctx.fillStyle = INK_3; ctx.textAlign = "center";
      for (const p of panels) ctx.fillText(p.title.toUpperCase(), p.X((yLo + yHi) / 2), p.ty);
      T.list.forEach((t, i) => {
        const p = panels[t.lower ? 1 : 0], x = p.X(t.p[1]), y = p.Y(t.p[0]);
        const on = i < shown, latest = i === shown - 1;
        ctx.beginPath(); ctx.arc(x, y, latest ? 7 : 5, 0, Math.PI * 2);
        if (on) {
          ctx.fillStyle = GROUP[t.group].colour; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = "#f3f2ee"; ctx.stroke();   // surface ring keeps close taps apart
        } else {
          ctx.lineWidth = 1; ctx.strokeStyle = "rgba(18,20,24,0.25)"; ctx.stroke();
        }
        if (hover === i) { ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke(); }
      });
      // readouts
      const u = T.list[shown - 1].u;
      $("tap-ro-n").textContent = shown;
      LOADS.forEach((l, k) => { $("tap-ro-" + l.key).textContent = (u[k] * 100).toFixed(u[k] < 0.1 ? 1 : 0) + "%"; });
      curve.mark(shown);
    }

    function nearest(e) {
      const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      let best = null, bd = 12 * 12;
      T.list.forEach((t, i) => {
        const p = panels[t.lower ? 1 : 0], dx = p.X(t.p[1]) - mx, dy = p.Y(t.p[0]) - my, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    }
    const ordinal = (k) => k + (["th", "st", "nd", "rd"][(k % 100 - 20) % 10] || ["th", "st", "nd", "rd"][k % 100] || "th");
    canvas.addEventListener("pointermove", (e) => {
      const i = nearest(e);
      if (i !== hover) { hover = i; draw(); }
      if (i === null) { tip.style.opacity = 0; return; }
      const t = T.list[i], r = canvas.getBoundingClientRect(), p = panels[t.lower ? 1 : 0];
      tip.innerHTML = `<small>TAP ${t.n} · ${t.lower ? "LOWER" : "UPPER"} SKIN</small>${GROUP[t.group].name}, ${ordinal(i + 1)} in`;
      tip.style.left = p.X(t.p[1]) + "px"; tip.style.top = p.Y(t.p[0]) + "px"; tip.style.opacity = 1;
    });
    canvas.addEventListener("pointerleave", () => { hover = null; tip.style.opacity = 0; draw(); });

    // slider and play
    let timer = null;
    const setShown = (k) => { shown = Math.max(1, Math.min(n, k)); slider.value = shown; draw(); };
    const stop = () => { clearInterval(timer); timer = null; playBtn.textContent = "Play"; playBtn.setAttribute("aria-pressed", "false"); };
    slider.max = n;
    slider.addEventListener("input", () => { stop(); setShown(parseInt(slider.value, 10)); });
    playBtn.addEventListener("click", () => {
      if (timer) { stop(); return; }
      if (shown >= n) setShown(1);
      playBtn.textContent = "Pause"; playBtn.setAttribute("aria-pressed", "true");
      timer = setInterval(() => { if (shown >= n) stop(); else setShown(shown + 1); }, PLAY_MS_PER_TAP);
    });
    window.addEventListener("resize", layout);

    // start: play once from the first tap when the map scrolls into view
    shown = reduceMotion ? n : 1;
    slider.value = shown;
    var started = false;
    new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !started) { started = true; if (!reduceMotion) playBtn.click(); }
    }, { threshold: 0.4 }).observe(canvas);
    requestAnimationFrame(layout);
  }

  // ---- the unexplained-variance curve, log scale ----
  const svgNS = "http://www.w3.org/2000/svg";
  function el(tag, attrs, parent) {
    const e = document.createElementNS(svgNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  var curve = { mark() {} };
  const cs = $("tap-curve");
  if (cs) {
    const VW = Math.max(340, Math.min(640, cs.clientWidth || 640)), VH = 260, M = { l: 46, r: 40, t: 10, b: 30 };
    cs.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
    const lo = Math.log10(0.002), hi = Math.log10(0.3);
    const X = (i) => M.l + (i - 1) / (n - 1) * (VW - M.l - M.r);
    const Y = (v) => M.t + (hi - Math.log10(Math.max(v, 0.002))) / (hi - lo) * (VH - M.t - M.b);
    [0.003, 0.01, 0.03, 0.1, 0.3].forEach((v) => {
      el("line", { x1: M.l, x2: VW - M.r, y1: Y(v), y2: Y(v), stroke: LINE }, cs);
      el("text", { x: M.l - 8, y: Y(v) + 4, "text-anchor": "end", fill: INK_3, "font-size": 10, "font-family": "IBM Plex Mono, monospace" }, cs).textContent = (v * 100) + "%";
    });
    [1, 12, 24, 36, 48].forEach((i) => {
      el("text", { x: X(i), y: VH - M.b + 18, "text-anchor": "middle", fill: INK_3, "font-size": 10, "font-family": "IBM Plex Mono, monospace" }, cs).textContent = i;
    });
    const ends = LOADS.map((l, k) => {
      const pts = T.list.map((t, i) => [X(i + 1), Y(t.u[k])]);
      el("path", { d: "M" + pts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join("L"), fill: "none", stroke: INK,
                   "stroke-width": 2, "stroke-dasharray": l.dash, "stroke-linejoin": "round", opacity: 0.85 }, cs);
      return { l, x: pts[n - 1][0], y: pts[n - 1][1] };
    }).sort((a, b) => a.y - b.y);
    // end labels, pushed apart where the curves finish close together
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13);
    ends.forEach((e) => {
      el("text", { x: e.x + 6, y: e.y + 4, fill: INK, "font-size": 11, "font-family": "Inter Tight, sans-serif" }, cs).textContent = e.l.text;
    });
    const marker = el("line", { y1: M.t, y2: VH - M.b, stroke: "#e2501f", "stroke-width": 1.5 }, cs);
    curve = { mark: (k) => { marker.setAttribute("x1", X(k)); marker.setAttribute("x2", X(k)); } };
  }

  // ---- 2. actuator observability: horizontal bars, one hue ----
  const os = $("tap-obs");
  if (os) {
    const NAMES = { wingtip: "Wingtip", le_flap: "Leading-edge flap", obte_flap: "Outboard TE flap", ibte_flap: "Inboard TE flap",
                    upr_splitter_flap: "Upper splitter flap", lwr_splitter_flap: "Lower splitter flap" };
    const rows = T.observability.map((o) => {
      const m = o.actuator.match(/^(.*)_([rl])$/);
      return { name: NAMES[m[1]] + (m[2] === "r" ? " R" : " L"), r2: o.r2 };
    });
    const VW = Math.max(340, Math.min(640, os.clientWidth || 640)), row = 24, M = { l: 140, r: 46, t: 6, b: 26 }, VH = M.t + rows.length * row + M.b;
    os.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
    const X = (v) => M.l + Math.max(v, 0) * (VW - M.l - M.r);
    [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
      el("line", { x1: X(v), x2: X(v), y1: M.t, y2: VH - M.b, stroke: LINE }, os);
      el("text", { x: X(v), y: VH - 8, "text-anchor": "middle", fill: INK_3, "font-size": 10, "font-family": "IBM Plex Mono, monospace" }, os).textContent = v;
    });
    rows.forEach((r, i) => {
      const y = M.t + i * row;
      el("text", { x: M.l - 10, y: y + row / 2 + 4, "text-anchor": "end", fill: INK, "font-size": 12, "font-family": "Inter, sans-serif" }, os).textContent = r.name;
      const w = X(r.r2) - X(0);
      if (w > 0) el("rect", { x: X(0), y: y + 5, width: w, height: row - 10, rx: 2, fill: "#1f6fd1" }, os);
      el("text", { x: X(r.r2) + 6, y: y + row / 2 + 4, fill: INK_3, "font-size": 10.5, "font-family": "IBM Plex Mono, monospace" }, os)
        .textContent = r.r2 > 0.005 ? r.r2.toFixed(2) : "≈ 0";
    });
  }
})();
