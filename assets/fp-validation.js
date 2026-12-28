/* foilprint page: the per-airfoil charts.
   #fp-errors: the final models' pressure error on the 200 test aerofoils, full and scarce, stacked along a log axis.
   #fp-cases:  640 validation aerofoils, pressure error against angle of attack, with the shape and drag of the nearest
               dot on hover.
   #fp-drag:   640 validation aerofoils, predicted against CFD drag, moving between the network's own drag and the corrected one.
   #fp-aoa:    the angle of attack split: airfoils per 1° bin, and the 196 test airfoils' sorted surface pressure errors.
               Hover gives an error only, never an angle, so that no test airfoil can be identified.
   Data: assets/data/foilprint-validation.js, from tools/build_foilprint_validation.py. */
(function () {
  "use strict";
  // ---- settings ----
  const ERR = [0.12, 13], ERR_TICKS = [0.2, 0.5, 1, 2, 5, 10];   // pressure error, %
  const OUTLIER = 100;                       // % pressure error above which a validation dot is labelled
  const CASE_X = [-5, 15], CASE_Y = [0.1, 1000];
  const DRAG = [0, 0.05], DRAG_STEP = 0.01, SEPARATED = 0.034;   // the two dots above SEPARATED and far off the line are labelled
  const MOVE_MS = 700;                       // the drag dots' move between the two states
  const AOA_ERR = [0.1, 300], AOA_TICKS = [0.1, 1, 10, 100], AOA_STEP = 20;   // surface pressure error, %; airfoils per grid line
  const HOVER_PX = 40;                       // how near the pointer must be to a dot

  const V = window.FOILPRINT_VALIDATION;
  const errRoot = document.getElementById("fp-errors"), caseRoot = document.getElementById("fp-cases"), dragRoot = document.getElementById("fp-drag"), aoaRoot = document.getElementById("fp-aoa");
  if (!V || !errRoot || !caseRoot || !dragRoot || !aoaRoot) return;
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
      now = i; const [x, y] = at(i), W = svg.parentNode.clientWidth;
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

  // ---- 1. pressure error on the test aerofoils, stacked along a log axis ----
  const ROWS = [{ key: "full", name: "Full", note: "800 training airfoils" }, { key: "scarce", name: "Scarce", note: "200 training airfoils" }];
  const pct = (v) => v.toFixed(2) + "%";
  const median = (e) => (e[e.length / 2 - 1] + e[e.length / 2]) / 2;     // sorted, even count
  function drawErrors() {
    const svg = errRoot.querySelector(".chart svg"), W = width(errRoot), M = { l: 8, r: 14, b: 46 }, PW = W - M.l - M.r;
    const L = Math.log10, span = L(ERR[1]) - L(ERR[0]), X = (v) => M.l + (L(v) - L(ERR[0])) / span * PW;
    const D = W < 500 ? 5.5 : 8, bins = Math.round(PW / D), step = PW / bins;            // one dot per bin across, stacked upwards
    const dots = [], rows = ROWS.map((row) => {
      const e = V.test[row.key], count = new Array(bins).fill(0);
      const placed = e.map((v) => { const k = Math.floor((X(v) - M.l) / step); return { v, row, x: M.l + (k + 0.5) * step, up: count[k]++ }; });
      return { ...row, e, placed, tall: Math.max(...count) * D };
    });
    let y = 0;
    for (const r of rows) { r.top = y + 14; r.base = y + 50 + r.tall; y = r.base + 22; }   // name, median label, dots, axis line
    const bottom = rows[rows.length - 1].base, H = bottom + M.b;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.replaceChildren();
    for (const v of ERR_TICKS) {
      el("line", { x1: X(v), x2: X(v), y1: 24, y2: bottom, stroke: GRID }, svg);
      text(svg, X(v), bottom + 20, `${v}%`, { "text-anchor": "middle" });
    }
    text(svg, M.l + PW / 2, H - 6, "Pressure error", { "text-anchor": "middle" });
    for (const r of rows) {
      const m = median(r.e), last = r.placed[r.placed.length - 1];
      const name = el("text", { x: M.l, y: r.top, fill: INK, "font-size": 14, "font-family": "Inter Tight, sans-serif" }, svg);
      name.textContent = r.name + " ";
      const note = el("tspan", { fill: INK3, "font-size": 11, "font-family": MONO, dx: 6 }, name); note.textContent = r.note;
      el("line", { x1: M.l, x2: M.l + PW, y1: r.base, y2: r.base, stroke: "rgba(18,20,24,0.25)" }, svg);
      for (const d of r.placed) {
        d.y = r.base - D / 2 - d.up * D;
        el("circle", { cx: d.x, cy: d.y, r: D / 2 - 0.5, fill: BLUE }, svg);
        dots.push(d);
      }
      el("line", { x1: X(m), x2: X(m), y1: r.base - r.tall - 8, y2: r.base, stroke: INK, "stroke-width": 1.5, "stroke-dasharray": "6 4" }, svg);
      text(svg, X(m), r.base - r.tall - 14, `Median ${pct(m)}`, { "text-anchor": "middle", fill: INK });
      text(svg, last.x, last.y - 10, pct(last.v), { "text-anchor": "middle", fill: INK });
    }
    hover(errRoot, svg, dots.length, (i) => [dots[i].x, dots[i].y], dots.map((_, i) => i), (tip, i) => {
      tip.textContent = `Pressure error ${pct(dots[i].v)}`;
    });
  }

  // ---- 2. pressure error against angle of attack, validation aerofoils ----
  const E = V.errors, NX = E.xs.length;
  const raw = atob(E.outline), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const YS = new Int16Array(bytes.buffer);
  const byAngle = Array.from({ length: E.n }, (_, i) => i).sort((a, b) => E.aoa[a] - E.aoa[b]);
  const pctCase = (v) => v >= 100 ? v.toFixed(0) + "%" : v.toFixed(2) + "%";
  const caseMedian = median([...E.pErr].sort((a, b) => a - b));
  function foil(parent, i, W) {              // the outline, pitched to its angle of attack about the quarter chord
    const s = W * 0.86, x0 = W * 0.07, H = 58, cy = H / 2, pts = [];
    const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" }, parent);
    for (let k = 0; k < NX; k++) pts.push([E.xs[k], YS[i * 2 * NX + k] / E.scale]);
    for (let k = NX - 1; k >= 0; k--) pts.push([E.xs[k], YS[(i * 2 + 1) * NX + k] / E.scale]);
    el("path", { d: "M" + pts.map(([x, y]) => `${(x0 + x * s).toFixed(1)},${(cy - y * s).toFixed(1)}`).join("L") + "Z", fill: "#c9c6bd", stroke: INK,
      "stroke-width": 1, transform: `rotate(${E.aoa[i]} ${x0 + s / 4} ${cy})` }, svg);
  }
  function drawCases() {
    const svg = caseRoot.querySelector(".chart svg"), W = width(caseRoot), M = { l: 52, r: 14, t: 12, b: 46 };
    const PW = W - M.l - M.r, PH = Math.round(Math.min(420, Math.max(300, PW * 0.52))), H = M.t + PH + M.b;
    const X = (a) => M.l + (a - CASE_X[0]) / (CASE_X[1] - CASE_X[0]) * PW;
    const L = Math.log10, Y = (v) => M.t + (L(CASE_Y[1]) - L(v)) / (L(CASE_Y[1]) - L(CASE_Y[0])) * PH;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.replaceChildren();
    for (let v = CASE_Y[0]; v <= CASE_Y[1] * 1.01; v *= 10) {
      el("line", { x1: M.l, x2: M.l + PW, y1: Y(v), y2: Y(v), stroke: GRID }, svg);
      text(svg, M.l - 8, Y(v) + 4, +v.toFixed(1) + "%", { "text-anchor": "end" });
    }
    for (let a = CASE_X[0]; a <= CASE_X[1]; a += 5) text(svg, X(a), M.t + PH + 20, `${a}°`.replace("-", "−"), { "text-anchor": "middle" });
    text(svg, M.l + PW / 2, H - 6, "Angle of attack", { "text-anchor": "middle" });
    text(svg, 10, M.t + PH / 2, "Pressure error", { "text-anchor": "middle", transform: `rotate(-90 10 ${M.t + PH / 2})` });
    for (const i of byAngle) {
      const out = E.pErr[i] > OUTLIER;
      el("circle", { cx: X(E.aoa[i]), cy: Y(E.pErr[i]), r: out ? 5 : 3.5, fill: out ? ACCENT : BLUE, "fill-opacity": out ? 1 : 0.5, stroke: PAGE, "stroke-width": out ? 2 : 0.5 }, svg);
      if (out) text(svg, X(E.aoa[i]) + 12, Y(E.pErr[i]) + 4, `${pctCase(E.pErr[i])} · ${E.thick[i].toFixed(1)}% thick`, { fill: INK, "font-size": 12 });
    }
    el("line", { x1: M.l, x2: M.l + PW, y1: Y(caseMedian), y2: Y(caseMedian), stroke: "#4b5059", "stroke-width": 1.5, "stroke-dasharray": "6 4" }, svg);
    text(svg, M.l + PW, Y(10) - 8, `Dashed: median ${caseMedian.toFixed(2)}%`, { "text-anchor": "end", fill: INK });
    hover(caseRoot, svg, E.n, (i) => [X(E.aoa[i]), Y(E.pErr[i])], byAngle, (tip, i) => {
      tip.replaceChildren(); foil(tip, i, 190);
      const add = (tag, s) => { const e = document.createElement(tag); e.textContent = s; tip.appendChild(e); };
      add("small", `${E.digits[i]}-digit NACA, ${E.thick[i].toFixed(1)}% thick, α ${E.aoa[i].toFixed(1)}°`.replace("-", "\u2011").replace("α -", "α −"));
      add("div", `Pressure error ${pctCase(E.pErr[i])}`);
      add("div", `Drag: predicted ${E.cdPred[i].toFixed(4)}, CFD ${E.cdTrue[i].toFixed(4)}`);
    });
  }

  // ---- 3. drag with the correction off and on ----
  const G = V.drag, buttons = [...dragRoot.querySelectorAll("[data-state]")], [med, r2] = dragRoot.querySelectorAll(".fpd-r2 b");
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
      text(svg, M.l - 8, Y(v) + 4, v.toFixed(2), { "text-anchor": "end" });
      text(svg, X(v), M.t + PH + 20, v.toFixed(2), { "text-anchor": "middle" });
    }
    text(svg, M.l + PW / 2, H - 6, "Drag coefficient, CFD", { "text-anchor": "middle" });
    text(svg, 10, M.t + PH / 2, "Drag coefficient, predicted", { "text-anchor": "middle", transform: `rotate(-90 10 ${M.t + PH / 2})` });
    el("line", { x1: X(DRAG[0]), y1: Y(DRAG[0]), x2: X(DRAG[1]), y2: Y(DRAG[1]), stroke: "#4b5059", "stroke-width": 1.5, "stroke-dasharray": "6 4" }, svg);
    text(svg, X(0.042), Y(0.042) + 26, "Equal", { fill: INK });
    const sep = byDrag.filter((i) => G.true[i] > SEPARATED && G.on[i] < SEPARATED / 2);
    text(svg, M.l + PW, Y(G.on[sep[1]]) - 24, "Separated in the CFD", { "text-anchor": "end", fill: INK });
    const dots = byDrag.map((i) => [i, el("circle", { cx: X(G.true[i]), r: 3.5, fill: BLUE, "fill-opacity": 0.55, stroke: PAGE, "stroke-width": 0.5 }, svg)]);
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
    r2.textContent = (on ? G.r2On : G.r2Off).toFixed(2); med.textContent = (on ? G.medOn : G.medOff).toFixed(5);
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

  // ---- 4. the angle of attack split: airfoils per bin, and sorted test errors ----
  const A = V.aoa;
  function drawAoa() {
    const [left, right] = aoaRoot.querySelectorAll(".chart svg"), W = Math.max(280, left.parentNode.clientWidth || 400);
    const M = { l: 44, r: 10, t: 12, b: 46 }, PW = W - M.l - M.r, PH = 260, H = M.t + PH + M.b;
    for (const s of [left, right]) { s.setAttribute("viewBox", `0 0 ${W} ${H}`); s.replaceChildren(); }

    const n = A.binStart.length, most = Math.max(...A.training.map((v, i) => v + A.test[i])), top = Math.ceil(most / AOA_STEP) * AOA_STEP;
    const X = (a) => M.l + (a - A.binStart[0]) / n * PW, Y = (v) => M.t + (1 - v / top) * PH;
    for (let v = 0; v <= top; v += AOA_STEP) {
      el("line", { x1: M.l, x2: M.l + PW, y1: Y(v), y2: Y(v), stroke: GRID }, left);
      text(left, M.l - 8, Y(v) + 4, v, { "text-anchor": "end" });
    }
    A.binStart.forEach((a, i) => {
      const x = X(a) + 1, w = PW / n - 2, train = A.training[i], test = A.test[i];
      if (train) el("rect", { x, width: w, y: Y(train), height: Y(0) - Y(train), fill: BLUE }, left);
      if (test) el("rect", { x, width: w, y: Y(train + test), height: Y(train) - Y(train + test) - (train ? 2 : 0), fill: ACCENT }, left);
    });
    for (let a = -5; a <= 15; a += 5) text(left, X(a), M.t + PH + 20, `${a}°`.replace("-", "−"), { "text-anchor": "middle" });
    text(left, M.l + PW / 2, H - 6, "Angle of attack", { "text-anchor": "middle" });

    const L = Math.log10, e = A.surfacePressure, m = median(e);
    const x = (i) => M.l + (i + 0.5) / e.length * PW, y = (v) => M.t + (L(AOA_ERR[1]) - L(v)) / (L(AOA_ERR[1]) - L(AOA_ERR[0])) * PH;
    for (const v of AOA_TICKS) {
      el("line", { x1: M.l, x2: M.l + PW, y1: y(v), y2: y(v), stroke: GRID }, right);
      text(right, M.l - 8, y(v) + 4, `${v}%`, { "text-anchor": "end" });
    }
    e.forEach((v, i) => el("circle", { cx: x(i), cy: y(v), r: 3, fill: ACCENT, "fill-opacity": 0.75 }, right));
    el("line", { x1: M.l, x2: M.l + PW, y1: y(m), y2: y(m), stroke: INK, "stroke-width": 1.5, "stroke-dasharray": "6 4" }, right);
    text(right, M.l + 4, y(m) - 8, `Median ${pct(m)}`, { fill: INK });
    text(right, M.l + PW / 2, H - 6, "Surface pressure error, sorted", { "text-anchor": "middle" });
    hover(aoaRoot, right, e.length, (i) => [x(i), y(e[i])], e.map((_, i) => i), (tip, i) => { tip.textContent = `Surface pressure error ${pct(e[i])}`; });
  }

  const draw = () => { drawErrors(); drawCases(); drawDrag(); drawAoa(); };
  draw(); setState(false);
  let lastW = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== lastW) { lastW = innerWidth; draw(); } });
})();
