/* TL-PINNs hero: flow past a cylinder, solved live in the page, then sampled the way a PINN sees its training data.

   The solver is a D2Q9 BGK lattice Boltzmann method on a coarse grid (300 × 90 cells, cylinder 12 cells across,
   Re = 150): uniform inflow on the left, a copy outlet on the right, periodic top and bottom, bounce-back on the
   cylinder. It starts from uniform flow with a small sideways kick behind the cylinder, so shedding begins within a
   few cycles. It is an illustration, not the project's DNS.

   "Continuous" shows every step. The snapshot modes show only N evenly spaced samples of a 20 s window (the DNS
   window at Re = 150 holds about 3.4 shedding cycles), one after another. Each sample moves the wake on by 3.4 / N
   of a cycle; below 2 samples per cycle (7 in 20 s) that is more than half a cycle, and the eye reads it as a
   smaller step backwards.

   Expects: canvas#hero-wake, buttons in .alias-ui with data-n (0 = continuous), and #alias-ro for the readout.
*/
(function () {
  // ---- settings ----
  const NX = 300, NY = 90;            // lattice cells
  const D = 12, U = 0.1, RE = 150;    // cylinder diameter (cells), inflow speed (lattice units), Reynolds number
  const PERIOD_STEPS = 615;           // shedding period on this grid, measured offline (St ≈ 0.195 with this blockage)
  const CYCLES_IN_WINDOW = 3.4;       // shedding cycles in the 20 s DNS window (St 0.17 × 20)
  const FRAME_BUDGET_MS = 9;          // solver time per animation frame; slower machines just play slower
  const CROP_RIGHT = 4;               // outlet columns left undrawn
  const NOISE = 0.06;                // |vorticity| below this (fraction of full colour) is drawn as background
  const CENTRE = 0.27;                // where the wake sits down the hero on wide screens (fraction of height)
  const NEG = [90, 176, 255], POS = [255, 106, 61], BG = [8, 9, 11];

  const canvas = document.getElementById("hero-wake");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const ro = document.getElementById("alias-ro");
  const buttons = [...document.querySelectorAll(".alias-ui button")];
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- solver ----
  const N = NX * NY, om = 1 / (3 * U * D / RE + 0.5);
  let f = new Float32Array(9 * N), g = new Float32Array(9 * N);
  const solid = new Uint8Array(N), ux = new Float32Array(N), uy = new Float32Array(N);
  const cx = Math.round(NX * 0.16), cy = NY / 2 - 0.5;
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= (D / 2) ** 2) solid[x + y * NX] = 1;
  const W0 = 4 / 9, W1 = 1 / 9, W2 = 1 / 36;
  const EX = [0, 1, 0, -1, 0, 1, -1, -1, 1], EY = [0, 0, 1, 0, -1, 1, 1, -1, -1], OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];

  function setEq(a, i, rh, u, v) {
    const usq = 1.5 * (u * u + v * v);
    a[i] = W0 * rh * (1 - usq);
    a[N + i] = W1 * rh * (1 + 3 * u + 4.5 * u * u - usq);
    a[2 * N + i] = W1 * rh * (1 + 3 * v + 4.5 * v * v - usq);
    a[3 * N + i] = W1 * rh * (1 - 3 * u + 4.5 * u * u - usq);
    a[4 * N + i] = W1 * rh * (1 - 3 * v + 4.5 * v * v - usq);
    let e = u + v; a[5 * N + i] = W2 * rh * (1 + 3 * e + 4.5 * e * e - usq);
    e = -u + v;    a[6 * N + i] = W2 * rh * (1 + 3 * e + 4.5 * e * e - usq);
    e = -u - v;    a[7 * N + i] = W2 * rh * (1 + 3 * e + 4.5 * e * e - usq);
    e = u - v;     a[8 * N + i] = W2 * rh * (1 + 3 * e + 4.5 * e * e - usq);
  }
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const i = x + y * NX, kick = x > cx && x < cx + 4 * D ? 0.08 * U * Math.sin((x - cx) / D * 1.6) : 0;
    setEq(f, i, 1, solid[i] ? 0 : U, solid[i] ? 0 : kick);
  }

  const fk = new Float32Array(9);
  let steps = 0;
  function step() {
    for (let y = 0; y < NY; y++) {
      const ym = y === 0 ? NY - 1 : y - 1, yp = y === NY - 1 ? 0 : y + 1;
      for (let x = 1; x < NX - 1; x++) {
        const i = x + y * NX;
        if (solid[i]) continue;
        // pull streaming: f_k arrives from (x - ex, y - ey); from a solid cell it is the bounced-back f_opp
        for (let k = 0; k < 9; k++) {
          const j = x - EX[k] + (EY[k] === 1 ? ym : EY[k] === -1 ? yp : y) * NX;
          fk[k] = solid[j] ? f[OPP[k] * N + i] : f[k * N + j];
        }
        const rh = fk[0] + fk[1] + fk[2] + fk[3] + fk[4] + fk[5] + fk[6] + fk[7] + fk[8];
        const u = (fk[1] - fk[3] + fk[5] - fk[6] - fk[7] + fk[8]) / rh, v = (fk[2] - fk[4] + fk[5] + fk[6] - fk[7] - fk[8]) / rh;
        ux[i] = u; uy[i] = v;
        const usq = 1.5 * (u * u + v * v);
        g[i]         = fk[0] + om * (W0 * rh * (1 - usq) - fk[0]);
        g[N + i]     = fk[1] + om * (W1 * rh * (1 + 3 * u + 4.5 * u * u - usq) - fk[1]);
        g[2 * N + i] = fk[2] + om * (W1 * rh * (1 + 3 * v + 4.5 * v * v - usq) - fk[2]);
        g[3 * N + i] = fk[3] + om * (W1 * rh * (1 - 3 * u + 4.5 * u * u - usq) - fk[3]);
        g[4 * N + i] = fk[4] + om * (W1 * rh * (1 - 3 * v + 4.5 * v * v - usq) - fk[4]);
        let e = u + v; g[5 * N + i] = fk[5] + om * (W2 * rh * (1 + 3 * e + 4.5 * e * e - usq) - fk[5]);
        e = -u + v;    g[6 * N + i] = fk[6] + om * (W2 * rh * (1 + 3 * e + 4.5 * e * e - usq) - fk[6]);
        e = -u - v;    g[7 * N + i] = fk[7] + om * (W2 * rh * (1 + 3 * e + 4.5 * e * e - usq) - fk[7]);
        e = u - v;     g[8 * N + i] = fk[8] + om * (W2 * rh * (1 + 3 * e + 4.5 * e * e - usq) - fk[8]);
      }
      setEq(g, y * NX, 1, U, 0);                                                                   // inlet
      const o = NX - 1 + y * NX; for (let k = 0; k < 9; k++) g[k * N + o] = g[k * N + o - 1];      // outlet
    }
    const t = f; f = g; g = t;
    steps++;
  }

  // ---- drawing: vorticity, accent for anticlockwise, blue for clockwise ----
  const DW = NX - CROP_RIGHT;
  const field = document.createElement("canvas"); field.width = DW; field.height = NY;
  const fctx = field.getContext("2d"), img = fctx.createImageData(DW, NY);
  const W_SCALE = 4 * U / D;          // vorticity (central differences, not halved) that maps to full colour
  let W = 0, H = 0;

  const curl = new Float32Array(N);
  function render() {
    const d = img.data;
    for (let y = 1; y < NY - 1; y++) for (let x = 1; x < NX - 1; x++) {
      const i = x + y * NX;
      curl[i] = solid[i] ? 0 : ((uy[i + 1] - uy[i - 1]) - (ux[i + NX] - ux[i - NX])) / W_SCALE;
    }
    for (let y = 0; y < NY; y++) {
      const row = (NY - 1 - y) * DW;   // lattice y points up, canvas y down
      for (let x = 0; x < DW; x++) {
        const i = x + y * NX, o = (row + x) * 4;
        let w = 0;
        // 3 × 3 average: hides the grid-scale checkerboard the coarse solve leaves near the cylinder
        if (x > 1 && y > 1 && y < NY - 2) w = (curl[i - NX - 1] + curl[i - NX] + curl[i - NX + 1] + curl[i - 1] + curl[i] + curl[i + 1] + curl[i + NX - 1] + curl[i + NX] + curl[i + NX + 1]) / 9;
        const a = Math.pow(Math.max(0, Math.min(Math.abs(w), 1) - NOISE) / (1 - NOISE), 0.7), c = w > 0 ? POS : NEG;
        d[o] = BG[0] + (c[0] - BG[0]) * a; d[o + 1] = BG[1] + (c[1] - BG[1]) * a; d[o + 2] = BG[2] + (c[2] - BG[2]) * a; d[o + 3] = 255;
      }
    }
    fctx.putImageData(img, 0, 0);
    ctx.fillStyle = "#08090b"; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    const fw = W, fh = fw * NY / DW, fy = H * (W < 760 ? 0.3 : CENTRE) - fh / 2, s = fw / DW;
    ctx.drawImage(field, 0, fy, fw, fh);
    // soften the field's top and bottom edges into the hero
    const fade = Math.min(90, fh * 0.25);
    for (const [a, b] of [[fy + fh - fade, fy + fh], [fy + fade, fy]]) {
      const gr = ctx.createLinearGradient(0, a, 0, b); gr.addColorStop(0, "rgba(8,9,11,0)"); gr.addColorStop(1, "rgba(8,9,11,1)");
      ctx.fillStyle = gr; ctx.fillRect(0, Math.min(a, b), W, fade);
    }
    ctx.fillStyle = "#eceef1";
    ctx.beginPath(); ctx.arc((cx + 0.5) * s, fy + (NY - 1 - cy + 0.5) * s, D / 2 * s, 0, 2 * Math.PI); ctx.fill();
  }

  // ---- sampling ----
  let snapshots = 4, nextShot = 0, running = false;
  const spacing = () => Math.round(CYCLES_IN_WINDOW / snapshots * PERIOD_STEPS);

  function describe() {
    if (!ro) return;
    if (!snapshots) { ro.innerHTML = "Continuous: the vortices travel downstream."; return; }
    const stepC = CYCLES_IN_WINDOW / snapshots, frac = stepC - Math.round(stepC);
    const seen = Math.abs(frac) < 0.02 ? "it looks frozen" : frac > 0 ? "it moves downstream, as it should" : "it looks like it moves <b>upstream</b>";
    ro.innerHTML = `${snapshots} snapshots: each moves the wake on by <b>${stepC.toFixed(2)}</b> of a cycle, so ${seen}` +
                   (snapshots < 7 ? " (below the Nyquist rate of 7 in 20 s)." : ".");
  }

  function tick() {
    if (!running) return;
    const t0 = performance.now();
    if (!snapshots) {
      do step(); while (performance.now() - t0 < FRAME_BUDGET_MS);
      render();
    } else {
      // solve towards the next sample; show it only when it is reached
      while (steps < nextShot && performance.now() - t0 < FRAME_BUDGET_MS) step();
      if (steps >= nextShot) { render(); nextShot = steps + spacing(); }
    }
    requestAnimationFrame(tick);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), r = canvas.getBoundingClientRect();
    W = r.width; H = r.height; canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  buttons.forEach((b) => b.addEventListener("click", () => {
    snapshots = parseInt(b.dataset.n, 10); nextShot = steps;
    buttons.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    describe();
    if (reduceMotion) render();
  }));

  resize(); describe(); render();
  addEventListener("resize", () => { resize(); render(); });

  if (reduceMotion) {
    // no animation: develop the wake in small idle chunks, then show one frame
    const warm = () => { const t0 = performance.now(); while (steps < 4000 && performance.now() - t0 < 12) step(); render(); if (steps < 4000) setTimeout(warm, 30); };
    warm();
    return;
  }
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !running) { running = true; requestAnimationFrame(tick); }
    else if (!e.isIntersecting) running = false;
  }).observe(canvas);
})();
