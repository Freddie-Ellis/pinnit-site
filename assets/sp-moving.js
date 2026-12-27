/* Plays recordings of spores on the light page: spores in their own tint, soft pale water that fades into the page, and
   gentle orange and blue where the water spins. Everything drawn is from saved recordings; between two recorded moments the
   picture is blended. An element with data-film="name" holds the pictures: each <canvas data-side="n"> in it shows one
   recording of SPORELING_FILMS[name] (assets/data/sporeling-<name>.js), all at the same time and scale, and an optional
   button.play pauses them. Plays only on screen; with reduced motion it shows one still moment.
   A film may have an onMoment(time, seen), called with each moment drawn (see assets/sp-life.js). */
for (const root of document.querySelectorAll("[data-film]:not([data-started])")) {
const MOVING = (window.SPORELING_FILMS || {})[root.dataset.film];
if (!MOVING) continue;   // its data has not been loaded yet: this script runs again after it
root.dataset.started = "";
// ---------- settings ----------
const PACE = MOVING.pace, STILL = MOVING.still;   // recorded moments a second, and the moment shown when motion is off
const SPIN = .5, FLOOR = .05;  // the strongest wake colour, and the share of the strongest spin below which none is drawn
const WATER = .42;             // how much of the pale blue still water has
const EDGE = MOVING.edge;     // cells over which the water fades into the page
const FINE = 3;                // points of water colour to a cell
const COL = { bg: [243, 242, 238], fg: [18, 20, 24], pale: [196, 214, 226], one: [226, 80, 31], other: [31, 111, 209], food: "rgb(86 130 84 / .8)", meat: "rgb(92 74 98 / .85)" };

const canvases = [...root.querySelectorAll("canvas[data-side]")], button = root.querySelector("button.play");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const css = (c, a = 1) => `rgb(${c[0]} ${c[1]} ${c[2]} / ${a})`, mix = (a, b, f) => a + (b - a) * f;
const near = (d, n) => d - Math.round(d / n) * n, turn = (a, b, f) => a + near(b - a, 2 * Math.PI) * f, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (s) => { const v = Math.sin(s * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

async function load() {
  const bytes = Uint8Array.from(atob(MOVING.blob), (c) => c.charCodeAt(0));
  const buffer = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  return MOVING.sides.map((s) => {
    const T = s.frames, cells = s.wide * s.high, F = s.body.fin_size.length;
    const undo = (at) => { const a = new Int8Array(buffer, at, T * cells).slice(); for (let i = cells; i < a.length; i++) a[i] += a[i - cells]; return a; };
    const floats = (at, k) => new Float32Array(buffer, at, T * k);
    const fins = floats(s.at.fins, F), roots = floats(s.at.roots, 2 * F), size = s.body.fin_size;
    // pieces with another piece on their tip are drawn straight, so that the next one never looks torn off
    const carries = size.map((len, q) => len > .05 && size.some((other, o) => o !== q && other > .05 && Math.hypot(roots[2 * o] - roots[2 * q] - len * Math.cos(fins[q]), roots[2 * o + 1] - roots[2 * q + 1] - len * Math.sin(fins[q])) < .05));
    return { ...s, T, F, carries, spin: undo(s.at.spin), food: undo(s.at.food), meat: "meat" in s.at ? undo(s.at.meat) : null, position: floats(s.at.position, 2), heading: floats(s.at.heading, 1), fins, roots };
  });
}

// ---------- the water ----------
const spline = (f) => { const e = 1 - f; return [e * e * e / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (3 * e ** 3 - 6 * e * e + 4) / 6, f ** 3 / 6]; };
function water(p, t0, t1, f) {
  const { side, pad, g } = p, { wide, high, spin } = side, w = wide * FINE, h = high * FINE, cells = wide * high;
  if (!p.image) { pad.width = w; pad.height = h; p.image = pad.getContext("2d").createImageData(w, h); p.rows = new Float32Array(high * w);
    p.cols = Array.from({ length: w }, (_, i) => { const x = (i + .5) / FINE - .5, c = Math.floor(x); return [...[-1, 0, 1, 2].map((q) => clamp(c + q, 0, wide - 1)), ...spline(x - c)]; }); }
  const px = p.image.data, rows = p.rows, a = t0 * cells, b = t1 * cells;
  for (let y = 0; y < high; y++) for (let i = 0; i < w; i++) { const c = p.cols[i]; let s = 0; for (let q = 0; q < 4; q++) { const at = y * wide + c[q]; s += c[4 + q] * (spin[a + at] * (1 - f) + spin[b + at] * f); } rows[y * w + i] = s; }
  const ease = (d) => { const v = clamp(d / EDGE, 0, 1); return v * v * (3 - 2 * v); };
  for (let j = 0; j < h; j++) { const y = high - (j + .5) / FINE - .5, r = Math.floor(y), e = spline(y - r), at = [-1, 0, 1, 2].map((q) => clamp(r + q, 0, high - 1) * w), ey = ease(Math.min(j + .5, h - j - .5) / FINE);
    for (let i = 0; i < w; i++) {
      const v = (e[0] * rows[at[0] + i] + e[1] * rows[at[1] + i] + e[2] * rows[at[2] + i] + e[3] * rows[at[3] + i]) / MOVING.levels, to = v > 0 ? COL.one : COL.other;
      const s = SPIN * (1 - Math.exp(-1.6 * (Math.max(0, Math.abs(v) - FLOOR) * 2.6) ** 1.4)), o = 4 * (j * w + i);
      for (let k = 0; k < 3; k++) px[o + k] = mix(mix(COL.bg[k], COL.pale[k], WATER), to[k], s);
      px[o + 3] = 255 * ey * ease(Math.min(i + .5, w - i - .5) / FINE);
    } }
  pad.getContext("2d").putImageData(p.image, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(pad, 0, 0, p.W, p.H);
}

// ---------- the body, in cells, facing +x: every shape comes from the genes, as in the viewer ----------
function body(p, t0, t1, f) {
  const { side, g, k } = p, s = side.body, F = side.F, r = s.radius, a = r * Math.sqrt(s.stretch), b = r / Math.sqrt(s.stretch), line = Math.max(.05, 1.1 / k), hue = s.hue;
  const left = side.life ? mix(side.life[t0], side.life[t1], f) : 1;  // share of its colour that is left
  const tint = (l, c, x) => `oklch(${mix(.8, l, .3 + .7 * left)} ${c * left} ${hue} / ${x})`, x = mix(side.position[2 * t0], side.position[2 * t1], f), y = mix(side.position[2 * t0 + 1], side.position[2 * t1 + 1], f);
  g.save(); g.translate(x * k, p.H - y * k); g.rotate(-turn(side.heading[t0], side.heading[t1], f)); g.scale(k, -k);
  for (let q = 0; q < F; q++) {
    const len = s.fin_size[q]; if (len < .05) continue;
    const L = len + .06, wide = .05 + (.1 + .2 * len) * s.width[q], A = side.fins, i0 = t0 * F + q, i1 = t1 * F + q, was = Math.max(0, t0 - 1) * F + q;
    const bend = clamp(mix(near(A[i0] - A[was], 2 * Math.PI), near(A[i1] - A[i0], 2 * Math.PI), f), -1, 1), lag = side.carries[q] ? 0 : -bend * L * .4 * (1 - s.hard[q]);
    g.save(); g.translate(mix(side.roots[2 * i0], side.roots[2 * i1], f), mix(side.roots[2 * i0 + 1], side.roots[2 * i1 + 1], f)); g.rotate(turn(A[i0], A[i1], f));
    g.beginPath(); g.moveTo(-.05, 0); g.bezierCurveTo(L * .3, wide + lag * .25, L * .8, wide * 1.15 + lag * .8, L, lag); g.bezierCurveTo(L * .8, -wide * 1.15 + lag * .8, L * .3, -wide + lag * .25, -.05, 0);
    g.fillStyle = css(COL.bg, .6); g.fill(); g.fillStyle = tint(.62, .13, .45); g.fill(); g.lineWidth = line * .7; g.strokeStyle = tint(.45, .13, .8); g.stroke();
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * .5, lag * .35, L * .92, lag * .9); g.stroke(); g.restore();
  }
  const jaw = .22 + .24 * Math.sqrt(s.jaw);
  g.beginPath(); for (const m of [1, -1]) { g.moveTo(a * .93, m * b * .3); g.quadraticCurveTo(a * .93 + jaw * .8, m * (b * .3 + jaw * .45), a * .93 + jaw, m * (b * .3 - jaw * .02)); } g.lineWidth = line * 1.3; g.strokeStyle = tint(.35, .1, 1); g.stroke();
  const glow = g.createRadialGradient(a * .2, b * .2, 0, 0, 0, a); glow.addColorStop(0, tint(.8, .1, .8)); glow.addColorStop(1, tint(.6, .14, .85));
  g.beginPath(); g.ellipse(0, 0, a, b, 0, 0, 7); g.fillStyle = css(COL.bg); g.fill(); g.fillStyle = glow; g.fill(); g.lineWidth = line; g.strokeStyle = tint(.4, .13, .95); g.stroke();
  g.beginPath(); g.arc(-a * .15, 0, b * .34, 0, 7); g.fillStyle = tint(.42, .12, .7); g.fill();
  if (s.armour > .05) { g.beginPath(); g.ellipse(0, 0, a + .13, b + .13, 0, .5, 5.78); g.lineWidth = line * .8; g.strokeStyle = tint(.45, .06, .7); g.stroke(); }
  for (let e = 0; e < s.eyes.length; e += 3) if (s.eyes[e + 2] > .5) { const w = s.eyes[e], d = a * b / Math.hypot(b * Math.cos(w), a * Math.sin(w)), ex = d * Math.cos(w), ey = d * Math.sin(w); g.beginPath(); g.arc(ex, ey, .1, 0, 7); g.fillStyle = css(COL.bg); g.fill(); g.lineWidth = line; g.strokeStyle = css(COL.fg); g.stroke(); g.beginPath(); g.arc(ex, ey, .045, 0, 7); g.fillStyle = css(COL.fg); g.fill(); }
  g.restore();
}

function dots(p, t0, t1, f, what = "food") {  // each cell has three, and shows more of them the more food it holds
  const { side, g, k } = p, cells = side.wide * side.high, size = Math.max(1, k * .075); g.fillStyle = COL[what]; g.beginPath();
  for (let c = 0; c < cells; c++) { const v = mix(side[what][t0 * cells + c], side[what][t1 * cells + c], f) / 127; if (v < .04) continue;
    for (let q = 0; q < 3; q++) if (v > (q + rnd(c * 1.3 + q * 7 + .3)) / 3 * .9 + .03) { const x = (c % side.wide + rnd(c + .5 + q * 31)) * k, y = p.H - (Math.floor(c / side.wide) + rnd(c * 1.7 + 9 + q * 17)) * k; g.moveTo(x + size, y); g.arc(x, y, size, 0, 7); } }
  g.fill();
}
function trail(p, time) {  // where it has been
  const { side, g, k } = p, last = Math.floor(time); g.beginPath(); g.moveTo(side.position[0] * k, p.H - side.position[1] * k);
  for (let t = 1; t <= last; t++) g.lineTo(side.position[2 * t] * k, p.H - side.position[2 * t + 1] * k);
  g.setLineDash([2, 4]); g.lineWidth = 1.2; g.strokeStyle = css(COL.fg, .55); g.stroke(); g.setLineDash([]);
}
function marks(p, time) {  // rings where food is, or would be: [first moment, last moment, x, y, radius]
  const { side, g, k } = p; for (const [from, to, x, y, r] of side.marks) if (time >= from && time < to) { g.beginPath(); g.arc(x * k, p.H - y * k, r * k, 0, 7); g.setLineDash([4, 4]); g.lineWidth = 1.2; g.strokeStyle = css(COL.fg, .6); g.stroke(); g.setLineDash([]); }
}

let panes = [], now = 0, playing = false, wanted = false, onScreen = true, before = 0;
function fit() { for (const p of panes) { const R = Math.min(2, devicePixelRatio || 1); p.W = p.canvas.clientWidth; p.H = p.W * p.side.high / p.side.wide; p.k = p.W / p.side.wide; p.canvas.width = Math.round(p.W * R); p.canvas.height = Math.round(p.H * R); p.g.setTransform(R, 0, 0, R, 0, 0); } }
function draw(time) {
  now = time; const last = panes[0].side.T - 1, seen = playing ? clamp(Math.min(time / 3, (last - time) / 4), 0, 1) : 1;  // the loop fades out and in
  for (const p of panes) { const t0 = Math.min(last, Math.floor(time)), t1 = Math.min(last, t0 + 1), f = time - t0; p.g.clearRect(0, 0, p.W, p.H); p.canvas.style.opacity = seen; water(p, t0, t1, f); dots(p, t0, t1, f); if (p.side.meat) dots(p, t0, t1, f, "meat"); marks(p, time); if (MOVING.trail !== false) trail(p, time); body(p, t0, t1, f); }
  if (MOVING.onMoment) MOVING.onMoment(time, seen);
}
function step(ms) { if (!playing) return; requestAnimationFrame(step); const dt = Math.max(0, Math.min(.1, (ms - before) / 1000));   // the first frame can carry a time from before play began
  before = ms; draw((now + dt * PACE) % (panes[0].side.T - 1)); }
function update() { const go = wanted && onScreen; if (button) button.textContent = wanted ? "Pause" : "Play"; if (go && !playing) { playing = true; before = performance.now(); requestAnimationFrame(step); } if (!go) playing = false; }
(async () => {
  const sides = await load(); panes = canvases.map((canvas) => ({ canvas, g: canvas.getContext("2d"), pad: document.createElement("canvas"), side: sides[+canvas.dataset.side] })); fit();
  wanted = !calm.matches; draw(wanted ? 0 : STILL); update();
  if (button) button.onclick = () => { wanted = !wanted; update(); };
  calm.addEventListener("change", () => { wanted = !calm.matches; update(); if (!wanted) draw(STILL); });
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; update(); }).observe(root);
  new ResizeObserver(() => { fit(); draw(now); }).observe(canvases[0]);
})();
}
