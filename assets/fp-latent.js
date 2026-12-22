/* foilprint page: the shape autoencoder's latent z. The map shows the training aerofoils in the first two principal
   components of z; the marker (drag, click or arrow keys) and the slider (third component) pick a point, which the
   trained decoder turns into an outline. Data: assets/data/foilprint-latent.js. */
(function () {
  // ---- settings ----
  const REACH = 0.6;             // furthest the marker may sit from a training aerofoil on the map (latent units)
  const BANDWIDTH = 0.8;         // Gaussian width used to fill in components 4 to 16 from nearby training aerofoils
  const PC3_MAX = 6.5;           // slider range, inside the training range
  const START = [-7, 4, 0];      // first point shown
  const KEY_STEP = 0.4;
  const RAMP = [[168, 197, 232], [58, 126, 205], [12, 45, 96]];   // dots, zero to maximum camber

  const D = window.FOILPRINT_LATENT, root = document.getElementById("fp-latent");
  if (!D || !root) return;

  // ---- the decoder ----
  const unpack = (p) => {
    const s = atob(p.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return Float32Array.from(new Int16Array(u.buffer), (v) => v / p.scale);
  };
  const AXES = unpack(D.axes), PC = unpack(D.pc), [N, NZ] = D.pc.shape, MEAN = unpack(D.outMean);
  const LAYERS = D.decoder.map((l) => ({ w: unpack(l.w), b: unpack(l.b) }));
  const erf = (x) => {           // Abramowitz and Stegun 7.1.26
    const t = 1 / (1 + 0.3275911 * Math.abs(x));
    const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return x < 0 ? -y : y;
  };
  const gelu = (x) => 0.5 * x * (1 + erf(x / Math.SQRT2));
  function decode(z) {           // z -> [[x, y], ...], trailing edge, upper surface, leading edge, lower surface
    let h = z;
    LAYERS.forEach(({ w, b }, k) => {
      const nIn = h.length, out = new Float32Array(b.length);
      for (let i = 0; i < b.length; i++) { let s = b[i]; for (let j = 0; j < nIn; j++) s += w[i * nIn + j] * h[j]; out[i] = k < 2 ? gelu(s) : s; }
      h = out;
    });
    return Array.from({ length: h.length / 2 }, (_, i) => [h[2 * i] * D.outStd + MEAN[2 * i], h[2 * i + 1] * D.outStd + MEAN[2 * i + 1]]);
  }
  function latentAt(p) {         // three chosen components, the other thirteen averaged over nearby training aerofoils
    const d2 = new Float32Array(N); let least = Infinity;
    for (let n = 0; n < N; n++) { for (let j = 0; j < 3; j++) d2[n] += (PC[n * NZ + j] - p[j]) ** 2; least = Math.min(least, d2[n]); }
    const c = new Float32Array(NZ); let sum = 0;
    for (let n = 0; n < N; n++) { const w = Math.exp((least - d2[n]) / (2 * BANDWIDTH ** 2)); sum += w; for (let j = 3; j < NZ; j++) c[j] += w * PC[n * NZ + j]; }
    for (let j = 0; j < NZ; j++) c[j] = j < 3 ? p[j] : c[j] / sum;
    return D.centre.map((m, k) => { let s = m; for (let j = 0; j < NZ; j++) s += c[j] * AXES[j * NZ + k]; return s; });
  }
  function nearData(x, y) {      // the closest allowed point: within REACH of a training aerofoil on the map
    let best = Infinity, bx = 0, by = 0;
    for (let n = 0; n < N; n++) { const d = Math.hypot(PC[n * NZ] - x, PC[n * NZ + 1] - y); if (d < best) { best = d; bx = PC[n * NZ]; by = PC[n * NZ + 1]; } }
    if (best <= REACH) return [x, y];
    return [bx + (x - bx) * REACH / best, by + (y - by) * REACH / best];
  }
  function measure(pts) {        // maximum thickness and camber (% chord); point i on top pairs with -i below
    let t = 0, c = 0, xc = 0;
    for (let i = 1; i < pts.length / 2; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[pts.length - i];
      t = Math.max(t, Math.hypot(x1 - x2, y1 - y2));
      const m = (y1 + y2) / 2; if (Math.abs(m) > Math.abs(c)) { c = m; xc = (x1 + x2) / 2; }
    }
    return { t: 100 * t, c: 100 * c, xc: 100 * xc };
  }

  // ---- drawing ----
  const NS = "http://www.w3.org/2000/svg", MONO = "IBM Plex Mono, monospace", INK = "#121418", INK3 = "#6f747c", ACCENT = "#e2501f";
  const map = root.querySelector(".fpl-map"), foil = root.querySelector(".fpl-foil"), bars = root.querySelector(".fpl-z");
  const slider = root.querySelector("#fpl-pc3"), out3 = root.querySelector('output[for="fpl-pc3"]'), readout = root.querySelector(".fpl-ro");
  const el = (name, attrs, parent) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
  const label = (parent, x, y, text, attrs = {}) => { el("text", { x, y, fill: INK3, "font-size": 11, "font-family": MONO, ...attrs }, parent).textContent = text; };
  const camberMax = Math.max(...D.camber);
  const colour = (c) => {
    const f = 2 * c / camberMax, i = Math.min(1, Math.floor(f));
    return `rgb(${RAMP[i].map((v, k) => Math.round(v + (RAMP[i + 1][k] - v) * (f - i)))})`;
  };

  // map: equal scales on both axes
  const W = 460, M = { l: 26, r: 8, t: 8, b: 30 };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let n = 0; n < N; n++) { const x = PC[n * NZ], y = PC[n * NZ + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  x0 -= 1.3; x1 += 1.3; y0 -= 1.3; y1 += 1.3;
  const S = (W - M.l - M.r) / (x1 - x0), PH = (y1 - y0) * S, H = M.t + PH + M.b;
  const X = (x) => M.l + (x - x0) * S, Y = (y) => M.t + (y1 - y) * S;
  map.setAttribute("viewBox", `0 0 ${W} ${H.toFixed(1)}`);
  el("rect", { x: M.l, y: M.t, width: W - M.l - M.r, height: PH, fill: "transparent", stroke: "rgba(18,20,24,0.12)" }, map);
  for (let n = 0; n < N; n++) el("circle", { cx: X(PC[n * NZ]).toFixed(1), cy: Y(PC[n * NZ + 1]).toFixed(1), r: 2.6, fill: colour(D.camber[n]) }, map);
  const pct = (j) => `PC ${j + 1} (${Math.round(100 * D.var[j])}%)`;
  label(map, M.l + (W - M.l - M.r) / 2, H - 8, pct(0), { "text-anchor": "middle" });
  label(map, 12, M.t + PH / 2, pct(1), { "text-anchor": "middle", transform: `rotate(-90 12 ${M.t + PH / 2})` });
  label(map, M.l + 10, M.t + 18, "NACA 4 digit"); label(map, W - M.r - 10, M.t + 18, "NACA 5 digit", { "text-anchor": "end" });
  const marker = el("g", { tabindex: 0, role: "application", "aria-label": "Point on the map, moved with the arrow keys", class: "fpl-marker" }, map);
  el("circle", { r: 20, fill: "transparent" }, marker);
  el("circle", { r: 7, fill: ACCENT, stroke: "#f3f2ee", "stroke-width": 2 }, marker);

  // outline and the 16 values of z
  const FW = 400, FX = (x) => 10 + x * (FW - 20), FY = (y) => 66 - y * (FW - 20);
  foil.setAttribute("viewBox", `0 0 ${FW} 116`);
  const outline = el("path", { fill: "#dcdad3", stroke: INK, "stroke-width": 1.2, "stroke-linejoin": "round" }, foil);
  const BW = 400, BH = 92, STEP = (BW - 20) / NZ, ZMAX = D.zmax, BY = (v) => 38 - 34 * v / ZMAX;
  bars.setAttribute("viewBox", `0 0 ${BW} ${BH}`);
  const bar = Array.from({ length: NZ }, (_, k) => {
    label(bars, 10 + (k + 0.5) * STEP, BH - 4, k + 1, { "text-anchor": "middle", "font-size": 10 });
    return el("rect", { x: 10 + k * STEP + 2, width: STEP - 4, fill: INK3 }, bars);
  });
  el("line", { x1: 10, x2: BW - 10, y1: BY(0), y2: BY(0), stroke: "rgba(18,20,24,0.3)" }, bars);

  // ---- state ----
  let p = START.slice();
  function update() {
    const z = latentAt(p), pts = decode(z), m = measure(pts);
    marker.setAttribute("transform", `translate(${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)})`);
    outline.setAttribute("d", "M" + pts.map(([x, y]) => `${FX(x).toFixed(2)},${FY(y).toFixed(2)}`).join("L") + "Z");
    bar.forEach((b, k) => { b.setAttribute("y", Math.min(BY(0), BY(z[k])).toFixed(1)); b.setAttribute("height", Math.abs(BY(z[k]) - BY(0)).toFixed(1)); });
    out3.textContent = p[2].toFixed(1).replace("-", "−");
    readout.textContent = `Thickness ${m.t.toFixed(1)}% · Camber ${Math.abs(m.c).toFixed(1)}%` + (Math.abs(m.c) >= 0.5 ? ` at ${m.xc.toFixed(0)}% chord` : "");
  }
  let queued = false;
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); } };
  const moveTo = (x, y) => { [p[0], p[1]] = nearData(x, y); request(); };
  const fromEvent = (e) => { const r = map.getBoundingClientRect(), k = W / r.width; moveTo(x0 + ((e.clientX - r.left) * k - M.l) / S, y1 - ((e.clientY - r.top) * k - M.t) / S); };

  let dragging = false;
  map.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" && !marker.contains(e.target)) return;   // a touch elsewhere may be a scroll; a tap is handled by click
    dragging = true; map.setPointerCapture(e.pointerId); fromEvent(e);
  });
  map.addEventListener("pointermove", (e) => { if (dragging) fromEvent(e); });
  for (const t of ["pointerup", "pointercancel"]) map.addEventListener(t, () => { dragging = false; });
  map.addEventListener("click", fromEvent);
  marker.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!d) return;
    e.preventDefault(); moveTo(p[0] + d[0] * KEY_STEP, p[1] + d[1] * KEY_STEP);
  });
  slider.min = -PC3_MAX; slider.max = PC3_MAX; slider.step = 0.1; slider.value = p[2];
  slider.addEventListener("input", () => { p[2] = +slider.value; request(); });
  [p[0], p[1]] = nearData(p[0], p[1]);
  update();
  window.fpLatent = { decode, latentAt, nearData, measure };   // for tests
})();
