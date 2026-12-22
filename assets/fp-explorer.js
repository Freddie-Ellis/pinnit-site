/* foilprint page: wall Cp from the trained model against the panel method it corrects, for NACA 4-digit
   aerofoils chosen with the sliders. Data: assets/data/foilprint-explorer.js. */
(function () {
  const D = window.FOILPRINT_EXPLORER, root = document.getElementById("fp-explorer");
  if (!D || !root) return;
  const dec = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Int16Array(u.buffer); };
  const PRED = dec(D.pred), PAN = dec(D.panel), [NR, NC, NT, NA, , NX] = D.shape;
  const at = (arr, r, c, t, a, side) => { const o = ((((r * NC + c) * NT + t) * NA + a) * 2 + side) * NX; return Array.from(arr.subarray(o, o + NX), (v) => v / D.scale); };

  const svg = root.querySelector("svg"), tip = root.querySelector(".tip"), NS = "http://www.w3.org/2000/svg";
  const el = (name, attrs, parent = svg) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
  const MONO = "IBM Plex Mono, monospace", INK = "#121418", INK3 = "#6f747c";
  const SERIES = [{ key: "pan", name: "Panel method", colour: "#8a8f97", width: 1.5 }, { key: "pred", name: "Model", colour: "#e2501f", width: 2 }];
  const inputs = {
    aoa: root.querySelector("#fpx-aoa"), thick: root.querySelector("#fpx-thick"),
    camber: root.querySelector("#fpx-camber"), re: root.querySelector("#fpx-re"),
  };
  const outs = {
    aoa: (i) => `${D.aoa[i]}°`, thick: (i) => `${D.thick[i]}%`, camber: (i) => `${D.camber[i]}%`, re: (i) => `${D.re[i] / 1e6}M`,
  };
  for (const k in inputs) inputs[k].max = { aoa: NA, thick: NT, camber: NC, re: NR }[k] - 1;

  const nice = (v) => { const s = v <= 2 ? 0.5 : v <= 5 ? 1 : v <= 12 ? 2 : v <= 30 ? 5 : 10; return s; };
  let VW = 760;
  function draw() {
    const ix = Object.fromEntries(Object.entries(inputs).map(([k, e]) => [k, +e.value]));
    for (const k in inputs) root.querySelector(`output[for="${inputs[k].id}"]`).textContent = outs[k](ix[k]);
    const data = {
      pred: [0, 1].map((s) => at(PRED, ix.re, ix.camber, ix.thick, ix.aoa, s)),
      pan: [0, 1].map((s) => at(PAN, ix.re, ix.camber, ix.thick, ix.aoa, s)),
    };
    let hi = 1, lo = -1;
    for (const k in data) for (const side of data[k]) for (const v of side) { hi = Math.max(hi, -v); lo = Math.min(lo, -v); }
    const step = nice(hi - lo); hi = Math.ceil(hi / step) * step; lo = Math.floor(lo / step) * step;

    VW = Math.max(340, Math.min(760, root.clientWidth || 760));
    const M = { l: 44, r: VW < 500 ? 16 : 104, t: 14, b: 50 }, PW = VW - M.l - M.r;
    const PH = Math.round(Math.min(300, PW * 0.5)), FOIL = Math.round(PW * 0.22), VH = M.t + PH + M.b + FOIL;
    const X = (x) => M.l + x * PW, Y = (v) => M.t + (hi - v) / (hi - lo) * PH;
    svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
    svg.replaceChildren();
    for (let v = lo; v <= hi + 1e-9; v += step) {
      el("line", { x1: M.l, x2: M.l + PW, y1: Y(v), y2: Y(v), stroke: v === 0 ? "rgba(18,20,24,0.25)" : "rgba(18,20,24,0.09)" });
      el("text", { x: M.l - 10, y: Y(v) + 4, "text-anchor": "end", fill: INK3, "font-size": 11, "font-family": MONO }).textContent = +v.toFixed(1);
    }
    for (let x = 0; x <= 1.001; x += 0.25)
      el("text", { x: X(x), y: M.t + PH + 20, "text-anchor": "middle", fill: INK3, "font-size": 10, "font-family": MONO }).textContent = x.toFixed(2);
    const ly = M.t + PH / 2;
    el("text", { x: 10, y: ly, fill: INK3, "font-size": 10, "font-family": MONO, "letter-spacing": "1", "text-anchor": "middle", transform: `rotate(-90 10 ${ly})` }).textContent = "−Cp";
    el("text", { x: M.l + PW / 2, y: M.t + PH + 38, "text-anchor": "middle", fill: INK3, "font-size": 10, "font-family": MONO, "letter-spacing": "1" }).textContent = "x/c";
    const path = (arr) => "M" + arr.map((v, i) => `${X(D.xs[i]).toFixed(1)},${Y(-v).toFixed(1)}`).join("L");
    for (const s of SERIES) for (const side of data[s.key])
      el("path", { d: path(side), fill: "none", stroke: s.colour, "stroke-width": s.width, "stroke-linejoin": "round" });
    if (M.r > 40) {
      const ends = SERIES.map((s) => ({ name: s.name, y: Y(-data[s.key][0][NX - 1]) + 4 })).sort((p, q) => p.y - q.y);
      for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 14);
      for (const e of ends) el("text", { x: M.l + PW + 8, y: e.y, fill: INK, "font-size": 12, "font-family": "Inter Tight, sans-serif" }).textContent = e.name;
    }
    // the aerofoil, at the chart's x scale, pitched to the angle of attack about the quarter chord
    const ol = D.outline[ix.camber][ix.thick], cy = M.t + PH + M.b + FOIL / 2, a = D.aoa[ix.aoa];
    const pts = [...D.xs.map((x, i) => [x, ol[0][i]]), ...D.xs.map((x, i) => [x, ol[1][i]]).reverse()];
    el("path", { d: "M" + pts.map(([x, y]) => `${X(x).toFixed(1)},${(cy - y * PW).toFixed(1)}`).join("L") + "Z",
      fill: "#dcdad3", stroke: INK, "stroke-width": 1, transform: `rotate(${a} ${X(0.25)} ${cy})` });
    el("text", { x: M.l, y: VH - 4, fill: INK3, "font-size": 10, "font-family": MONO, "letter-spacing": "1" }).textContent = `NACA ${D.camber[ix.camber]}${D.camber[ix.camber] ? Math.round(D.camberPos * 10) : 0}${String(D.thick[ix.thick]).padStart(2, "0")} · α ${a}° · Re ${D.re[ix.re] / 1e6}M`;
    // hover: crosshair and values at the nearest station
    const cross = el("line", { y1: M.t, y2: M.t + PH, stroke: "rgba(18,20,24,0.35)", opacity: 0 });
    const hit = el("rect", { x: M.l, y: M.t, width: PW, height: PH, fill: "transparent" });
    const show = (cx) => {
      const r = svg.getBoundingClientRect(), sc = r.width / VW, x = Math.min(1, Math.max(0, ((cx - r.left) / sc - M.l) / PW));
      let i = 0; while (i < NX - 1 && D.xs[i + 1] < x) i++; if (i < NX - 1 && x - D.xs[i] > D.xs[i + 1] - x) i++;
      cross.setAttribute("x1", X(D.xs[i])); cross.setAttribute("x2", X(D.xs[i])); cross.setAttribute("opacity", 1);
      const f = (v) => v.toFixed(2);
      tip.innerHTML = `<small>x/c ${D.xs[i].toFixed(3)}</small>Model: upper ${f(data.pred[0][i])}, lower ${f(data.pred[1][i])}<br>Panel: upper ${f(data.pan[0][i])}, lower ${f(data.pan[1][i])}`;
      tip.style.left = X(D.xs[i]) * sc + "px"; tip.style.top = Y(-Math.min(data.pred[0][i], data.pan[0][i])) * sc + "px"; tip.style.opacity = 1;
    };
    hit.addEventListener("pointermove", (e) => show(e.clientX));
    hit.addEventListener("pointerleave", () => { tip.style.opacity = 0; cross.setAttribute("opacity", 0); });
  }
  for (const k in inputs) inputs[k].addEventListener("input", draw);
  draw();
  addEventListener("resize", draw);
})();
