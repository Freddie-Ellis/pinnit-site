/* RL gust control page: the volume mesh and |U| on a spanwise section through each control surface, at every solved
   deflection. On a change of deflection the CAD outline turns about its hinge, then that case's own mesh is drawn from
   the surface outwards. Data: assets/data/rlgc-sections.js. */
(function () {
  // ---- settings ----
  const TURN_MS_PER_DEG = 14, TURN_MIN_MS = 260;   // outline movement
  const GROW_MS = 700;                             // mesh drawn outwards
  const HOLD_MS = 1500;                            // pause at each deflection while playing
  const U_INF = 20;                                // m/s
  const SLOW = [31, 111, 209], FAST = [226, 80, 31];                 // |U| = 0 and |U| = 2 U_inf; the page colour at U_inf
  const LINE = "rgba(18,20,24,.62)", LINE_ON_FLOW = "rgba(18,20,24,.3)", BODY = "#121418", MOVING = "#e2501f";

  const D = window.RLGC_SECTIONS, root = document.getElementById("mesh-sec");
  if (!D || !root) return;
  const canvas = root.querySelector("canvas"), ctx = canvas.getContext("2d");
  const tabs = root.querySelector(".sec-tabs"), stops = root.querySelector(".sec-stops");
  const play = root.querySelector(".sec-play"), flow = root.querySelector(".sec-flow input");
  const roDeg = root.querySelector("[data-ro=deg]"), roCells = root.querySelector("[data-ro=cells]"), roY = root.querySelector("[data-ro=y]");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- data ----
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const words = (s) => new Uint16Array(bytes(s).buffer), longs = (s) => new Int32Array(bytes(s).buffer);
  function unpack(sec) {
    if (sec.ready) return sec;
    sec.fixed = sec.fixed.map(longs);
    sec.flaps = sec.flaps.map((loops) => loops.map(longs));
    for (const st of sec.stops) {
      const n = bytes(st.n), idx = words(st.i), p = words(st.p), cells = [];
      const flap = sec.flaps[Math.round((st.deg - sec.flapFrom) / sec.flapStep)], u = bytes(st.u);
      for (let c = 0, k = 0; c < n.length; k += n[c++]) {
        let x = 0, z = 0, d = Infinity;
        for (let j = 0; j < n[c]; j++) { x += p[2 * idx[k + j]]; z += p[2 * idx[k + j] + 1]; }
        x /= n[c]; z /= n[c];
        for (const loop of [...sec.fixed, ...flap]) d = Math.min(d, distance(loop, x, z));
        cells.push({ at: k, n: n[c], u: u[c] / 255 * D.uMax, d });
      }
      cells.sort((a, b) => a.d - b.d);           // nearest the surface first
      Object.assign(st, { idx, p, list: cells });
    }
    sec.ready = true;
    return sec;
  }
  function distance(loop, x, z) {                // squared distance from a point to a closed outline
    let best = Infinity;
    for (let i = 0, n = loop.length / 2; i < n; i++) {
      const j = (i + 1) % n, ax = loop[2 * i], az = loop[2 * i + 1], bx = loop[2 * j] - ax, bz = loop[2 * j + 1] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1)));
      best = Math.min(best, (ax + t * bx - x) ** 2 + (az + t * bz - z) ** 2);
    }
    return best;
  }

  // ---- state ----
  let sec = unpack(D.sections[0]), stop = zero(sec), deg = sec.stops[stop].deg, grown = 1;
  let playing = !still, visible = false, anim = 0, timer = 0, way = 1;
  function zero(s) { return s.stops.findIndex((q) => q.deg === 0); }

  // ---- drawing ----
  function colour(u) {
    const page = [243, 242, 238], t = Math.max(-1, Math.min(1, (u - U_INF) / U_INF)), end = t < 0 ? SLOW : FAST, a = Math.abs(t);
    return `rgb(${page.map((c, i) => Math.round(c + (end[i] - c) * a)).join()})`;
  }
  function draw(first = 0) {                      // with `first`, only the cells from there on are added to the picture
    const W = canvas.clientWidth, H = canvas.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    const s = W * dpr / (sec.box[1] - sec.box[0]), k = sec.span / 65535;
    const X = (q) => (sec.lo[0] + q * k - sec.box[0]) * s, Z = (q) => (sec.box[3] - sec.lo[1] - q * k) * s;
    if (!first) ctx.clearRect(0, 0, canvas.width, canvas.height);
    const st = sec.stops[stop], count = Math.round(st.list.length * grown);
    const trace = (path, c) => {
      for (let j = 0; j < c.n; j++) { const q = 2 * st.idx[c.at + j], x = X(st.p[q]), z = Z(st.p[q + 1]); if (j) path.lineTo(x, z); else path.moveTo(x, z); }
      path.closePath();
    };
    if (count > first) {
      if (flow.checked) {                         // cells grouped into 1 m/s bands, one fill each
        const bands = new Map();
        for (let c = first; c < count; c++) { const u = Math.round(st.list[c].u); if (!bands.has(u)) bands.set(u, new Path2D()); trace(bands.get(u), st.list[c]); }
        ctx.lineWidth = dpr;
        for (const [u, path] of bands) { ctx.fillStyle = ctx.strokeStyle = colour(u); ctx.fill(path); ctx.stroke(path); }
      }
      const lines = new Path2D(); for (let c = first; c < count; c++) trace(lines, st.list[c]);
      ctx.strokeStyle = flow.checked ? LINE_ON_FLOW : LINE; ctx.lineWidth = 0.6 * dpr; ctx.stroke(lines);
    }
    const shape = (loop, fill) => {
      ctx.beginPath();
      for (let i = 0; i < loop.length; i += 2) ctx.lineTo(X(loop[i]), Z(loop[i + 1]));
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    };
    const f = Math.max(0, Math.min(sec.flaps.length - 1, Math.round((deg - sec.flapFrom) / sec.flapStep)));
    for (const loop of sec.fixed) shape(loop, BODY);
    for (const loop of sec.flaps[f]) shape(loop, MOVING);
  }
  function readout() {
    const st = sec.stops[stop], sign = (d) => (d > 0 ? "+" : d < 0 ? "−" : "") + Math.abs(d) + "°";
    roDeg.textContent = sign(st.deg); roCells.textContent = (st.cells / 1e6).toFixed(2) + " million"; roY.textContent = sec.y + " mm";
    [...stops.children].forEach((b, i) => b.setAttribute("aria-pressed", i === stop));
    [...tabs.children].forEach((b, i) => b.setAttribute("aria-pressed", D.sections[i] === sec));
  }

  // ---- movement ----
  function go(next) {
    cancelAnimationFrame(anim); clearTimeout(timer);
    const from = deg, to = sec.stops[next].deg, turn = from === to ? 0 : Math.max(TURN_MIN_MS, Math.abs(to - from) * TURN_MS_PER_DEG);
    stop = next; readout();
    if (still) { deg = to; grown = 1; draw(); return; }
    const t0 = performance.now(); let shown = 0; grown = 0;
    (function frame(now) {
      const t = Math.max(0, now - t0);
      if (t < turn) { const e = t / turn; deg = from + (to - from) * e * e * (3 - 2 * e); }
      else { deg = to; grown = Math.min(1, (t - turn) / GROW_MS); }
      draw(shown);
      shown = Math.round(sec.stops[stop].list.length * grown);
      if (grown < 1) anim = requestAnimationFrame(frame); else queue();
    })(t0);
  }
  function queue() {
    clearTimeout(timer);
    if (!playing || !visible) return;
    timer = setTimeout(() => {
      if (stop + way < 0 || stop + way >= sec.stops.length) way = -way;
      go(stop + way);
    }, HOLD_MS);
  }
  function setPlaying(on) { playing = on; play.textContent = on ? "Pause" : "Play"; play.setAttribute("aria-pressed", on); if (on) queue(); else clearTimeout(timer); }

  // ---- controls ----
  const button = (parent, text, act) => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.addEventListener("click", act); parent.append(b); };
  function fillStops() {
    stops.replaceChildren();
    sec.stops.forEach((q, i) => button(stops, (q.deg > 0 ? "+" : q.deg < 0 ? "−" : "") + Math.abs(q.deg) + "°", () => { setPlaying(false); go(i); }));
  }
  D.sections.forEach((s) => button(tabs, s.title, () => {
    sec = unpack(s); stop = zero(sec); deg = 0; way = 1; fillStops(); go(stop);
  }));
  play.addEventListener("click", () => setPlaying(!playing));
  flow.addEventListener("change", () => draw());
  new ResizeObserver(() => draw()).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && grown === 1) queue(); else if (!visible) clearTimeout(timer); }, { threshold: 0.3 }).observe(canvas);
  fillStops(); readout(); setPlaying(playing); draw();
})();
