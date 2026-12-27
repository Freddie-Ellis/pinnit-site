/* A spore finding its food by smell in a current and holding its place beside it, as a moving line drawing.

   Everything is from one recorded round (assets/data/sporeling-holding.js, from tools/build_sporeling.py): the spore's
   path and limbs, the food, its smell, and the water, whose streaks drift with the recorded flow. Where each streak starts
   is chosen at random. Between two recorded moments the picture is blended. Plays only on screen; with reduced motion it
   shows the still moment STILL. */
(function () {
  "use strict";

  // ---------- settings ----------
  const PACE = 12;            // recorded moments a second
  const STILL = 244;          // the moment shown when motion is off: beside the food
  const STREAKS = 640;        // lines in the water
  const TRAVEL = 95;          // steps of water travel that a streak shows, and
  const LONGEST = 3;          // the longest one, in cells
  const LIFE = [18, 50];      // moments a streak lasts, at least and at most
  const SMELL = .32;          // how strong the shade of the strongest smell is
  const FAINTEST = .24;       // share of the strongest smell below which none is drawn
  const FINE = 3;             // points of shade to a cell
  const INK = "18,20,24", ORANGE = [226, 80, 31];

  const root = document.getElementById("sp-holding"), D = window.SPORELING_HOLDING;
  const canvas = root.querySelector("canvas"), g = canvas.getContext("2d"), svg = root.querySelector("svg"), button = root.querySelector("button.play");
  const spore = svg.querySelector(".spore"), trail = svg.querySelector(".trail"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  const [left, low, NX, NY] = D.grid, [x0, y0] = D.corner, T = D.frames, last = T - 1, cells = NX * NY;
  const mix = (a, b, f) => a + (b - a) * f, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TURN = 2 * Math.PI;
  const turn = (a, b, f) => { const d = b - a; return a + (d - Math.round(d / TURN) * TURN) * f; }, deg = (a) => a * 360 / TURN;
  const rnd = (s) => { const v = Math.sin(s * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  // ---------- the recording ----------
  let A;
  async function load() {
    const bytes = Uint8Array.from(atob(D.blob), (c) => c.charCodeAt(0));
    const buffer = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const floats = (k, n) => new Float32Array(buffer, D.at[k], T * n);
    const field = (k) => { const a = new Int8Array(buffer, D.at[k], T * cells).slice(); for (let i = cells; i < a.length; i++) a[i] += a[i - cells]; return a; };
    A = { position: floats("position", 2), heading: floats("heading", 1), fins: floats("fins", 12), roots: floats("roots", 24),
          flowX: field("flow_x"), flowY: field("flow_y"), smell: field("smell"), food: field("food_cells") };
  }
  // a field at a place in the tank and a time, between cells and moments, from 0 to 1 (or -1 to 1)
  function at(a, x, y, t0, t1, f) {
    x = clamp(x - left, 0, NX - 1.001); y = clamp(y - low, 0, NY - 1.001);
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, c = j * NX + i;
    const one = (o) => mix(mix(a[o + c], a[o + c + 1], u), mix(a[o + c + NX], a[o + c + NX + 1], u), v);
    return mix(one(t0 * cells), one(t1 * cells), f) / D.levels;
  }

  // ---------- the smell: the one soft shade ----------
  const pad = document.createElement("canvas"), pw = pad.width = D.wide * FINE, ph = pad.height = D.high * FINE, pg = pad.getContext("2d"), image = pg.createImageData(pw, ph);
  const B = (f) => { const e = 1 - f; return [e * e * e / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (3 * e ** 3 - 6 * e * e + 4) / 6, f ** 3 / 6]; };
  const knots = (n, from, first, size) => Array.from({ length: n }, (_, i) => { const p = from + (i + .5) / FINE - first, c = Math.floor(p); return [[-1, 0, 1, 2].map((q) => clamp(c + q, 0, size - 1)), B(p - c)]; });
  const cols = knots(pw, x0, left, NX), rows = knots(ph, y0, low, NY), across = new Float32Array(NY * pw);
  function smell(t0, t1, f) {
    const s = A.smell, a = t0 * cells, b = t1 * cells;
    for (let y = 0; y < NY; y++) for (let i = 0; i < pw; i++) { const [c, w] = cols[i]; let v = 0; for (let q = 0; q < 4; q++) v += w[q] * mix(s[a + y * NX + c[q]], s[b + y * NX + c[q]], f); across[y * pw + i] = v; }
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
      const [r, w] = rows[j]; let v = 0; for (let q = 0; q < 4; q++) v += w[q] * across[r[q] * pw + i];
      const o = 4 * (j * pw + i); image.data.set(ORANGE, o); image.data[o + 3] = 255 * SMELL * clamp((v / D.levels - FAINTEST) / (1 - FAINTEST), 0, 1);
    }
    pg.putImageData(image, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(pad, x0, y0, D.wide, D.high);
  }

  // ---------- the water: streaks that drift with it ----------
  const streaks = Array.from({ length: STREAKS }, (_, i) => ({ x: x0 + D.wide * rnd(i + .2), y: y0 + D.high * rnd(i * 1.7 + 5), life: mix(...LIFE, rnd(i * 2.3)), age: LIFE[1] * rnd(i * 3.1) }));
  const velocity = (x, y, t0, t1, f) => [at(A.flowX, x, y, t0, t1, f) * D.speed, at(A.flowY, x, y, t0, t1, f) * D.speed];   // cells a step
  function water(t0, t1, f, moments) {
    g.lineCap = "round";
    for (const s of streaks) {
      s.age += moments;
      const [u, v] = velocity(s.x, s.y, t0, t1, f); s.x += u * D.steps * moments; s.y += v * D.steps * moments;
      const out = s.x < x0 - 1 || s.x > x0 + D.wide + 1 || s.y < y0 - 1 || s.y > y0 + D.high + 1;
      if (s.age > s.life || out) { s.x = x0 + D.wide * Math.random(); s.y = y0 + D.high * Math.random(); s.age = 0; s.life = mix(...LIFE, Math.random()); }
      const seen = clamp(Math.min(s.age, s.life - s.age) / 6, 0, 1); if (seen <= 0) continue;
      let x = s.x, y = s.y; g.beginPath(); g.moveTo(x, y);
      for (let n = 0; n < 4; n++) { const [p, q] = velocity(x, y, t0, t1, f), k = Math.min(TRAVEL, LONGEST / Math.max(1e-9, Math.hypot(p, q))) / 4; x -= p * k; y -= q * k; g.lineTo(x, y); }
      g.strokeStyle = `rgba(${INK},${.4 * seen})`; g.stroke();
    }
  }
  function food(t0, t1, f) {   // each cell has up to three dots, more of them the more food it holds
    g.fillStyle = `rgb(${ORANGE})`; g.beginPath();
    for (let c = 0; c < cells; c++) { const v = mix(A.food[t0 * cells + c], A.food[t1 * cells + c], f) / D.levels; if (v < .15) continue;
      for (let q = 0; q < 3; q++) if (v > (q + rnd(c * 1.3 + q * 7 + .3)) / 3 * .9 + .1) { const x = left + c % NX + rnd(c + .5 + q * 31) - .5, y = low + Math.floor(c / NX) + rnd(c * 1.7 + 9 + q * 17) - .5; g.moveTo(x + dot, y); g.arc(x, y, dot, 0, 7); } }
    g.fill();
  }

  // ---------- the spore: the drawn parts, moved to the recorded pose ----------
  spore.innerHTML = Object.entries(D.limbs).map(([f, art]) => `<g data-limb="${f}">${art}</g>`).join("") + D.trunk;
  const limbs = [...spore.querySelectorAll("[data-limb]")].map((e) => [+e.dataset.limb, e]);
  function body(t0, t1, f) {
    const P = A.position, x = mix(P[2 * t0], P[2 * t1], f), y = mix(P[2 * t0 + 1], P[2 * t1 + 1], f);
    spore.setAttribute("transform", `translate(${x} ${y}) rotate(${deg(turn(A.heading[t0], A.heading[t1], f))})`);
    for (const [q, e] of limbs) { const a = t0 * 24 + 2 * q, b = t1 * 24 + 2 * q, R = A.roots; e.setAttribute("transform", `translate(${mix(R[a], R[b], f)} ${mix(R[a + 1], R[b + 1], f)}) rotate(${deg(turn(A.fins[t0 * 12 + q], A.fins[t1 * 12 + q], f))})`); }
    let d = `M${P[0]} ${P[1]}`; for (let t = 1; t <= t0; t++) d += `L${P[2 * t].toFixed(2)} ${P[2 * t + 1].toFixed(2)}`;
    trail.setAttribute("d", `${d}L${x} ${y}`);
  }

  // ---------- one picture, and playing ----------
  let k = 1, dot = .05, now = 0, playing = false, wanted = false, onScreen = true, before = 0;
  function fit() { const W = canvas.clientWidth, R = Math.min(2, devicePixelRatio || 1); k = W / D.wide; canvas.width = Math.round(W * R); canvas.height = Math.round(W * D.high / D.wide * R); g.setTransform(k * R, 0, 0, k * R, -x0 * k * R, -y0 * k * R); g.lineWidth = .8 / k; dot = Math.max(.9, k * .05) / k; }
  function draw(time, moments = 0) {
    now = time; const t0 = Math.min(last, Math.floor(time)), t1 = Math.min(last, t0 + 1), f = time - t0;
    g.clearRect(x0, y0, D.wide, D.high); smell(t0, t1, f); water(t0, t1, f, moments); food(t0, t1, f); body(t0, t1, f);
    root.querySelector(".picture").style.opacity = playing ? clamp(Math.min(time / 3, (last - time) / 6), 0, 1) : 1;   // the loop fades out and in
  }
  function step(ms) { if (!playing) return; requestAnimationFrame(step); const dt = clamp((ms - before) / 1000, 0, .1); before = ms; draw((now + dt * PACE) % last, dt * PACE); }
  function update() { const go = wanted && onScreen; button.textContent = wanted ? "Pause" : "Play"; if (go && !playing) { playing = true; before = performance.now(); requestAnimationFrame(step); } if (!go) playing = false; }
  (async () => {
    await load(); fit(); wanted = !calm.matches; draw(wanted ? 0 : STILL); update();
    button.onclick = () => { wanted = !wanted; update(); };
    calm.addEventListener("change", () => { wanted = !calm.matches; update(); if (!wanted) draw(STILL); });
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; update(); }).observe(canvas);
    new ResizeObserver(() => { fit(); draw(now); }).observe(canvas);
  })();
})();
