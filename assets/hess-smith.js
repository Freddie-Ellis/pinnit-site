/* Hess–Smith panel method for a NACA 4-digit aerofoil, small enough to run in a page.

   The same method foilprint uses for its physics prior (there in Python, with 300 panels a side). Each straight panel
   carries a uniform source of its own strength, and every panel shares one uniform vortex strength. Flow tangency at
   each panel's midpoint gives N equations; the Kutta condition (equal tangential speed on the two trailing-edge
   panels) gives the last. Solved once per angle by Gaussian elimination.

   Formulation after Moran (1984) and Kuethe & Chow: nodes run clockwise from the trailing edge along the lower surface
   to the leading edge and back along the upper surface.

   Exposed as window.HessSmith (and module.exports, for testing under Node).
*/
(function (root) {
  "use strict";

  /* Nodes of a NACA 4-digit section, chord 1, as {x, y} arrays: lower TE → LE → upper TE, cosine-spaced. */
  function naca4Nodes(code, nSide) {
    const m = +code[0] / 100, p = +code[1] / 10, t = +code.slice(2) / 100;
    const surf = (x, upper) => {
      const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.1260 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
      let yc = 0, dyc = 0;
      if (m > 0) {
        if (x < p) { yc = m / (p * p) * (2 * p * x - x * x); dyc = 2 * m / (p * p) * (p - x); }
        else { yc = m / ((1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x); dyc = 2 * m / ((1 - p) ** 2) * (p - x); }
      }
      const th = Math.atan(dyc), sg = upper ? 1 : -1;
      return [x - sg * yt * Math.sin(th), yc + sg * yt * Math.cos(th)];
    };
    const xs = [], ys = [];
    for (let i = nSide; i >= 0; i--) { const [x, y] = surf((1 - Math.cos(Math.PI * i / nSide)) / 2, false); xs.push(x); ys.push(y); }
    for (let i = 1; i <= nSide; i++) { const [x, y] = surf((1 - Math.cos(Math.PI * i / nSide)) / 2, true); xs.push(x); ys.push(y); }
    // close the trailing edge exactly
    xs[xs.length - 1] = xs[0]; ys[ys.length - 1] = ys[0];
    return {x: xs, y: ys};
  }

  /* Solve A x = b in place (partial pivoting). A is an array of row arrays. */
  function solve(A, b) {
    const n = b.length;
    for (let k = 0; k < n; k++) {
      let piv = k;
      for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[piv][k])) piv = i;
      [A[k], A[piv]] = [A[piv], A[k]]; [b[k], b[piv]] = [b[piv], b[k]];
      for (let i = k + 1; i < n; i++) {
        const f = A[i][k] / A[k][k];
        for (let j = k; j < n; j++) A[i][j] -= f * A[k][j];
        b[i] -= f * b[k];
      }
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let j = i + 1; j < n; j++) s -= A[i][j] * x[j];
      x[i] = s / A[i][i];
    }
    return x;
  }

  /* Panel geometry and the angle-independent influence coefficients, computed once per shape. */
  function geometry(nodes) {
    const {x, y} = nodes, N = x.length - 1;
    const xm = [], ym = [], len = [], th = [];
    for (let j = 0; j < N; j++) {
      xm.push((x[j] + x[j + 1]) / 2); ym.push((y[j] + y[j + 1]) / 2);
      len.push(Math.hypot(x[j + 1] - x[j], y[j + 1] - y[j]));
      th.push(Math.atan2(y[j + 1] - y[j], x[j + 1] - x[j]));
    }
    // ln(r_{i,j+1} / r_{i,j}) and the angle β_ij that panel j subtends at midpoint i
    const lnr = [], beta = [];
    for (let i = 0; i < N; i++) {
      const lr = new Array(N), be = new Array(N);
      for (let j = 0; j < N; j++) {
        if (i === j) { lr[j] = 0; be[j] = Math.PI; continue; }
        const ax = x[j] - xm[i], ay = y[j] - ym[i], bx = x[j + 1] - xm[i], by = y[j + 1] - ym[i];
        lr[j] = Math.log(Math.hypot(bx, by) / Math.hypot(ax, ay));
        be[j] = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
      }
      lnr.push(lr); beta.push(be);
    }
    return {N, x, y, xm, ym, len, th, lnr, beta};
  }

  /* Surface solution at angle of attack `alpha` (radians), free stream 1.
     Returns per-panel midpoints, tangential speed, Cp, and the lift coefficient from the circulation. */
  function solveAt(g, alpha) {
    const {N, th, lnr, beta, len} = g, TWO_PI = 2 * Math.PI;
    const A = [], b = [];
    // tangency at each midpoint: Σ_j q_j An_ij + γ Σ_j Bn_ij = sin(θ_i − α)
    for (let i = 0; i < N; i++) {
      const row = new Array(N + 1).fill(0);
      for (let j = 0; j < N; j++) {
        const s = Math.sin(th[i] - th[j]), c = Math.cos(th[i] - th[j]);
        row[j] = (s * lnr[i][j] + c * beta[i][j]) / TWO_PI;
        row[N] += (c * lnr[i][j] - s * beta[i][j]) / TWO_PI;
      }
      A.push(row); b.push(Math.sin(th[i] - alpha));
    }
    // tangential-velocity coefficients, for the Kutta condition and the answer
    const tq = (i, j) => (Math.sin(th[i] - th[j]) * beta[i][j] - Math.cos(th[i] - th[j]) * lnr[i][j]) / TWO_PI;
    const tg = i => { let s = 0; for (let j = 0; j < N; j++) s += Math.sin(th[i] - th[j]) * lnr[i][j] + Math.cos(th[i] - th[j]) * beta[i][j]; return s / TWO_PI; };
    // Kutta: V_t on the first (lower TE) panel + V_t on the last (upper TE) panel = 0
    const krow = new Array(N + 1).fill(0);
    for (let j = 0; j < N; j++) krow[j] = tq(0, j) + tq(N - 1, j);
    krow[N] = tg(0) + tg(N - 1);
    A.push(krow); b.push(-Math.cos(th[0] - alpha) - Math.cos(th[N - 1] - alpha));

    const sol = solve(A, b), gamma = sol[N];
    const vt = [], cp = [];
    for (let i = 0; i < N; i++) {
      let v = Math.cos(th[i] - alpha) + gamma * tg(i);
      for (let j = 0; j < N; j++) v += sol[j] * tq(i, j);
      vt.push(v); cp.push(1 - v * v);
    }
    const perimeter = len.reduce((a, l) => a + l, 0);
    return {xm: g.xm, ym: g.ym, th: g.th, vt, cp, gamma, cl: 2 * gamma * perimeter};   // chord is 1
  }

  const api = {naca4Nodes, geometry, solveAt};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HessSmith = api;
})(typeof window !== "undefined" ? window : globalThis);
