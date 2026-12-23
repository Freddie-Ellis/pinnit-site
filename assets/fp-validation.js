/* foilprint page: two charts of the cross-validation results, one dot per aerofoil.
   #fp-errors: pressure error against angle of attack, with the shape and drag of the nearest dot on hover.
   #fp-drag:   predicted against CFD drag, moving between the network's own drag and the corrected one.
   Data: assets/data/foilprint-validation.js, from tools/build_foilprint_validation.py. */
(function () {
  "use strict";
  // ---- settings ----
  const OUTLIER = 100;                       // % pressure error above which a dot is labelled
  const ERR_X = [-5, 15], ERR_Y = [0.1, 1000];
  const DRAG = [0.005, 0.03], DRAG_STEP = 0.005;
  const MOVE_MS = 700;                       // the drag dots' move between the two states
  const HOVER_PX = 40;                       // how near the pointer must be to a dot

  const V = window.FOILPRINT_VALIDATION;
  const errRoot = document.getElementById("fp-errors"), dragRoot = document.getElementById("fp-drag");
  if (!V || !errRoot || !dragRoot) return;
  const NS = "http://www.w3.org/2000/svg", MONO = "IBM Plex Mono, monospace";
  const INK = "#121418", INK3 = "#6f747c", BLUE = "#1f6fd1", ACCENT = "#e2501f", GRID = "rgba(18,20,24,0.09)", PAGE = "#f3f2ee";
  const el = (name, attrs, parent) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
  const text = (parent, x, y, s, attrs = {}) => { el("text", { x, y, fill: INK3, "font-size": 11, "font-family": MONO, ...attrs }, parent).textContent = s; };
  const width = (root) => Math.max(300, root.querySelector(".chart").clientWidth || 700);

  // nearest dot to the pointer, or by arrow keys in the order given; show(i, x, y) fills the tooltip
  function hover(root, svg, n, at, order, show) {
    const tip = root.querySelector(".tip"), ring = el("circle", { r: 7, fill: "none", stroke: INK, "stroke-width": 1.5, opacity: 0 }, svg);
    let now = -1;
    const hide = () => { now = -1; tip.style.opacity = 0; ring.setAttribute("opacity", 0); };
    const pick = (i) => {
      now = i; const [x, y] = at(i), W = root.querySelector(".chart").clientWidth;
      ring.setAttribute("cx", x); ring.setAttribute("cy", y); ring.setAttribute("opacity", 1);
      show(tip, i); tip.style.opacity = 1;
      const half = tip.offsetWidth / 2, below = y < tip.offsetHeight + 20;
      tip.style.left = Math.min(W - half, Math.max(half, x)) + "px"; tip.style.top = y + "px";
      tip.style.transform = below ? "translate(-50%,16px)" : "translate(-50%,calc(-100% - 14px))";
    };
    const move = (e) => {
      const r = svg.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      let best = HOVER_PX, i = -1;
      for (let k = 0; k < n; k++) { const [x, y] = at(k), d = Math.hypot(x - px, y - py); if (d < best) { best = d; i = k; } }
      if (i < 0) hide(); else if (i !== now) pick(i);
    };
    svg.onpointermove = move; svg.onpointerdown = move; svg.onpointerleave = hide; svg.onblur = hide;
    svg.onkeydown = (e) => {
      const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (e.key === "Escape") hide();
      if (!s) return;
      e.preventDefault(); pick(order[(order.indexOf(now) + s + n) % n]);
    };
    return hide;
  }

  // ---- 1. pressure error against angle of attack ----
  const E = V.errors, NX = E.xs.length;
  const raw = atob(E.outline), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const YS = new Int16Array(bytes.buffer);
  const byAngle = Array.from({ length: E.n }, (_, i) => i).sort((a, b) => E.aoa[a] - E.aoa[b]);
  const pct = (v) => v >= 100 ? v.toFixed(0) + "%" : v.toFixed(2) + "%";
  const median = (() => { const s = [...E.pErr].sort((a, b) => a - b); return (s[E.n / 2 - 1] + s[E.n / 2]) / 2; })();
  function foil(parent, i, W) {              // the outline, pitched to its angle of attack about the quarter chord
    const s = W * 0.86, x0 = W * 0.07, H = 58, cy = H / 2, pts = [];
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" }, parent);
    for (let k = 0; k < NX; k++) pts.push([E.xs[k], YS[i * 2 * NX + k] / E.scale]);
    for (let k = NX - 1; k >= 0; k--) pts.push([E.xs[k], YS[(i * 2 + 1) * NX + k] / E.scale]);
    el("path", { d: "M" + pts.map(([x, y]) => `${(x0 + x * s).toFixed(1)},${(cy - y * s).toFixed(1)}`).join("L") + "Z", fill: "#c9c6bd", stroke: INK,
      "stroke-width": 1, transform: `rotate(${E.aoa[i]} ${x0 + s / 4} ${cy})` }, svg);
  }
  function drawErrors() {
    const svg = errRoot.querySelector(".chart svg"), W = width(errRoot), M = { l: 52, r: 14, t: 12, b: 46 };
    const PW = W - M.l - M.r, PH = Math.round(Math.min(420, Math.max(300, PW * 0.52))), H = M.t + PH + M.b;
    const X = (a) => M.l + (a - ERR_X[0]) / (ERR_X[1] - ERR_X[0]) * PW;
    const L = Math.log10, Y = (v) => M.t + (L(ERR_Y[1]) - L(v)) / (L(ERR_Y[1]) - L(ERR_Y[0])) * PH;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.replaceChildren();
    for (let v = ERR_Y[0]; v <= ERR_Y[1] * 1.01; v *= 10) {
      el("line", { x1: M.l, x2: M.l + PW, y1: Y(v), y2: Y(v), stroke: GRID }, svg);
      text(svg, M.l - 8, Y(v) + 4, +v.toFixed(1) + "%", { "text-anchor": "end" });
    }
    for (let a = ERR_X[0]; a <= ERR_X[1]; a += 5) text(svg, X(a), M.t + PH + 20, `${a}°`.replace("-", "−"), { "text-anchor": "middle" });
    text(svg, M.l + PW / 2, H - 6, "Angle of attack", { "text-anchor": "middle" });
    text(svg, 10, M.t + PH / 2, "Pressure error", { "text-anchor": "middle", transform: `rotate(-90 10 ${M.t + PH / 2})` });
    for (const i of byAngle) {
      const out = E.pErr[i] > OUTLIER;
      el("circle", { cx: X(E.aoa[i]), cy: Y(E.pErr[i]), r: out ? 5 : 3.5, fill: out ? ACCENT : BLUE, "fill-opacity": out ? 1 : 0.5, stroke: PAGE, "stroke-width": out ? 2 : 0.5 }, svg);
      if (out) text(svg, X(E.aoa[i]) + 12, Y(E.pErr[i]) + 4, `${pct(E.pErr[i])} · ${E.thick[i].toFixed(1)}% thick`, { fill: INK, "font-size": 12 });
    }
    el("line", { x1: M.l, x2: M.l + PW, y1: Y(median), y2: Y(median), stroke: "#4b5059", "stroke-width": 1.5, "stroke-dasharray": "6 4" }, svg);
    text(svg, M.l + PW, Y(10) - 8, `Dashed: median ${median.toFixed(2)}%`, { "text-anchor": "end", fill: INK });
    hover(errRoot, svg, E.n, (i) => [X(E.aoa[i]), Y(E.pErr[i])], byAngle, (tip, i) => {
      tip.replaceChildren(); foil(tip, i, 190);
      const add = (tag, s) => { const e = document.createElement(tag); e.textContent = s; tip.appendChild(e); };
      add("small", `${E.digits[i]}-digit NACA, ${E.thick[i].toFixed(1)}% thick, α ${E.aoa[i].toFixed(1)}°`.replace("-", "\u2011").replace("α -", "α −"));
      add("div", `Pressure error ${pct(E.pErr[i])}`);
      add("div", `Drag: predicted ${E.cdPred[i].toFixed(4)}, CFD ${E.cdTrue[i].toFixed(4)}`);
    });
  }

  // ---- 2. drag with the correction off and on ----
  const G = V.drag, buttons = [...dragRoot.querySelectorAll("[data-state]")], r2 = dragRoot.querySelector(".fpd-r2 b");
  const byDrag = Array.from({ length: G.n }, (_, i) => i).sort((a, b) => G.true[a] - G.true[b]);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let t = 0, goal = 0, raf = 0, place = () => {}, hideTip = () => {};
  const value = (i) => G.off[i] + (G.on[i] - G.off[i]) * t;
  function drawDrag() {
    const svg = dragRoot.querySelector(".chart svg"), W = width(dragRoot), M = { l: 66, r: 20, t: 12, b: 46 };
    const PW = W - M.l - M.r, PH = Math.min(PW, 460), H = M.t + PH + M.b, f = (v) => (v - DRAG[0]) / (DRAG[1] - DRAG[0]);
    const X = (v) => M.l + f(v) * PW, Y = (v) => M.t + (1 - f(v)) * PH;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.replaceChildren();
    for (let v = DRAG[0]; v <= DRAG[1] + 1e-9; v += DRAG_STEP) {
      el("line", { x1: M.l, x2: M.l + PW, y1: Y(v), y2: Y(v), stroke: GRID }, svg);
      text(svg, M.l - 8, Y(v) + 4, v.toFixed(3), { "text-anchor": "end" });
      text(svg, X(v), M.t + PH + 20, v.toFixed(3), { "text-anchor": "middle" });
    }
    text(svg, M.l + PW / 2, H - 6, "Drag coefficient, CFD", { "text-anchor": "middle" });
    text(svg, 10, M.t + PH / 2, "Drag coefficient, predicted", { "text-anchor": "middle", transform: `rotate(-90 10 ${M.t + PH / 2})` });
    el("line", { x1: X(DRAG[0]), y1: Y(DRAG[0]), x2: X(DRAG[1]), y2: Y(DRAG[1]), stroke: "#4b5059", "stroke-width": 1.5, "stroke-dasharray": "6 4" }, svg);
    text(svg, X(0.0255), Y(0.0255) + 26, "Equal", { fill: INK });
    const dots = byDrag.map((i) => [i, el("circle", { cx: X(G.true[i]), r: 4, fill: BLUE, "fill-opacity": 0.6, stroke: PAGE, "stroke-width": 1 }, svg)]);
    place = () => { for (const [i, d] of dots) d.setAttribute("cy", Y(value(i))); };
    place();
    hideTip = hover(dragRoot, svg, G.n, (i) => [X(G.true[i]), Y(value(i))], byDrag, (tip, i) => {
      tip.replaceChildren();
      for (const s of [`CFD ${G.true[i].toFixed(4)}`, `Network only ${G.off[i].toFixed(4)}`, `Corrected ${G.on[i].toFixed(4)}`]) {
        const e = document.createElement("div"); e.textContent = s; tip.appendChild(e);
      }
    });
  }
  function setState(on) {
    goal = on ? 1 : 0; hideTip();
    for (const b of buttons) b.setAttribute("aria-pressed", String((b.dataset.state === "on") === on));
    r2.textContent = (on ? G.r2On : G.r2Off).toFixed(2);
    cancelAnimationFrame(raf);
    const from = t, t0 = performance.now();
    const step = (now) => {
      const p = still ? 1 : Math.min(1, Math.max(0, (now - t0) / MOVE_MS));
      t = from + (goal - from) * p * p * (3 - 2 * p); place();
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  for (const b of buttons) b.addEventListener("click", () => setState(b.dataset.state === "on"));

  const draw = () => { drawErrors(); drawDrag(); };
  draw(); setState(false);
  let lastW = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== lastW) { lastW = innerWidth; draw(); } });
})();
