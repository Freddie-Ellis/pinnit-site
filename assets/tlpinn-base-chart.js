/* TL-PINNs results: error over the 20 s window for the Re = 100 base model applied unchanged and for TL-PINN C.
   Data: assets/data/tlpinn-base-vs-tl.js. Crosshair and tooltip on hover; ticks mark TL-PINN C's training snapshots. */
(function () {
  const D = window.TLPINN_BASE_VS_TL, wrap = document.getElementById("base-chart");
  if (!D || !wrap) return;
  const svg = wrap.querySelector("svg"), tip = wrap.querySelector(".tip"), NS = "http://www.w3.org/2000/svg";
  const SERIES = [
    { key: "base", name: "Base model", colour: "#4a4f57" },
    { key: "tl", name: "TL-PINN C", colour: "#e2501f" },
  ];
  const el = (name, attrs, parent = svg) => { const e = document.createElementNS(NS, name); for (const a in attrs) e.setAttribute(a, attrs[a]); parent.appendChild(e); return e; };
  const MONO = "IBM Plex Mono, monospace", INK3 = "#6f747c";
  const VH = 300, M = { l: 44, r: 92, t: 14, b: 40 }, Y_HI = 40, T_HI = 20;
  let VW = 720;
  const X = (t) => M.l + t / T_HI * (VW - M.l - M.r);
  const Y = (v) => M.t + (Y_HI - v) / Y_HI * (VH - M.t - M.b);

  function draw() {
    VW = Math.max(340, Math.min(720, wrap.clientWidth || 720));
    svg.setAttribute("viewBox", `0 0 ${VW} ${VH}`);
    svg.replaceChildren();
    for (let v = 0; v <= Y_HI; v += 10) {
      el("line", { x1: M.l, x2: VW - M.r, y1: Y(v), y2: Y(v), stroke: "rgba(18,20,24,0.09)" });
      el("text", { x: M.l - 10, y: Y(v) + 4, "text-anchor": "end", fill: INK3, "font-size": 11, "font-family": MONO }).textContent = v + "%";
    }
    for (let t = 0; t <= T_HI; t += 5)
      el("text", { x: X(t), y: VH - M.b + 20, "text-anchor": "middle", fill: INK3, "font-size": 10, "font-family": MONO }).textContent = t + " s";
    for (const t of D.train) el("line", { x1: X(t), x2: X(t), y1: Y(0), y2: Y(0) + 6, stroke: "#121418", "stroke-width": 2 });
    el("text", { x: M.l, y: VH - 2, fill: INK3, "font-size": 10, "font-family": MONO, "letter-spacing": "1" }).textContent = "TIME · TICKS AT TL-PINN C'S TRAINING SNAPSHOTS";
    for (const s of SERIES)
      el("path", { d: "M" + D[s.key].map((v, i) => `${X(D.t[i])},${Y(v)}`).join("L"), fill: "none", stroke: s.colour, "stroke-width": 2, "stroke-linejoin": "round" });
    const last = D.t.length - 1;
    const ends = SERIES.map((s) => ({ name: s.name, y: Y(D[s.key][last]) + 4 })).sort((p, q) => p.y - q.y);
    for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 14);
    for (const e of ends) el("text", { x: X(T_HI) + 8, y: e.y, fill: "#121418", "font-size": 12, "font-family": "Inter Tight, sans-serif" }).textContent = e.name;
    // crosshair layer
    const cross = el("line", { y1: M.t, y2: Y(0), stroke: "rgba(18,20,24,0.35)", "stroke-width": 1, opacity: 0 });
    const dots = SERIES.map((s) => el("circle", { r: 4.5, fill: s.colour, stroke: "#f3f2ee", "stroke-width": 2, opacity: 0 }));
    const hit = el("rect", { x: M.l, y: M.t, width: X(T_HI) - M.l, height: Y(0) - M.t, fill: "transparent" });
    const at = (cx) => {
      const r = svg.getBoundingClientRect(), sc = r.width / VW;
      const t = Math.min(T_HI, Math.max(0, ((cx - r.left) / sc - M.l) / (X(T_HI) - M.l) * T_HI));
      const i = Math.round(t / T_HI * last), x = X(D.t[i]);
      cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("opacity", 1);
      SERIES.forEach((s, k) => { dots[k].setAttribute("cx", x); dots[k].setAttribute("cy", Y(D[s.key][i])); dots[k].setAttribute("opacity", 1); });
      tip.innerHTML = `<small>t = ${D.t[i].toFixed(2)} s</small>Base model ${D.base[i].toFixed(1)}%<br>TL-PINN C ${D.tl[i].toFixed(1)}%`;
      tip.style.left = x * sc + "px"; tip.style.top = Y(Math.max(D.base[i], D.tl[i])) * sc + "px"; tip.style.opacity = 1;
    };
    const hide = () => { tip.style.opacity = 0; cross.setAttribute("opacity", 0); dots.forEach((d) => d.setAttribute("opacity", 0)); };
    hit.addEventListener("pointermove", (e) => at(e.clientX));
    hit.addEventListener("pointerleave", hide);
  }
  draw();
  addEventListener("resize", draw);
})();
