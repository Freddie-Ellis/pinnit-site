/* The Sporeling hero: the same start played twice, by a random spore and by the spore bred from it.

   Everything drawn is from two saved recordings (assets/data/sporeling-hero.js, from tools/build_sporeling.py): where the
   bodies are, how their limbs move, where the food is, and how the water spins. Between two recorded moments the picture is
   blended. The view follows the spore and the nearest way to its food. Plays only on screen; with reduced motion it shows
   the still moment STILL. */
{
// ---------- settings ----------
const PACE = 8;               // recorded moments a second
const STILL = 52;             // the moment shown when motion is off: the bred spore arriving at the food
const VIEW = 34;              // cells across the shorter side of each half
const MOST = 45;              // cells across the longer side, less than the tank's 48 so nothing shows twice
const CALM = 14;              // moments over which the view evens out its movement
const SPIN = .8;              // the strongest wake colour, 0 to 1
const FLOOR = .04;            // spin below this share of the strongest is left black
const FINE = 4;               // points of water colour to a cell
const FADE = 5;               // moments that food takes to appear or go
const CENTRE = innerWidth < 760 ? .5 : .4;   // where the view's middle sits, down each half
const COL = { bg: [8, 9, 11], fg: [236, 238, 241], one: [255, 106, 61], other: [90, 176, 255], food: "rgb(150 196 148 / .8)" };

const canvas = document.getElementById("hero"), button = document.getElementById("sp-play"), g = canvas.getContext("2d");
const counts = { before: document.getElementById("n-before"), after: document.getElementById("n-after") };
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const css = (c, a = 1) => `rgb(${c[0]} ${c[1]} ${c[2]} / ${a})`;
const mod = (v, n) => ((v % n) + n) % n, near = (d, n) => d - Math.round(d / n) * n, mix = (a, b, f) => a + (b - a) * f;
const turn = (a, b, f) => a + near(b - a, 2 * Math.PI) * f;
const rnd = (s) => { const v = Math.sin(s * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------- the recordings ----------
async function load() {
  const D = window.HERO_DATA, bytes = Uint8Array.from(atob(D.blob), (c) => c.charCodeAt(0));
  const buffer = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  return Object.entries(D.sides).map(([name, s]) => {
    const n = s.size, T = s.frames, cells = n * n, F = s.body.fin_size.length;
    const undo = (at) => { const a = new Int8Array(buffer, at, T * cells).slice(); for (let i = cells; i < a.length; i++) a[i] += a[i - cells]; return a; };
    const floats = (at, k) => new Float32Array(buffer, at, T * k);
    const side = { name, n, T, F, reached: s.reached, gene: s.body, spin: undo(s.at.spin), food: undo(s.at.food), levels: D.levels,
      position: floats(s.at.position, 2), heading: floats(s.at.heading, 1), fins: floats(s.at.fins, F), roots: floats(s.at.roots, 2 * F), centre: floats(s.at.centre, 2) };
    side.path = open(side.position, T, n); side.view = follow(side); side.dots = dots(side);
    return side;
  });
}
// a path with the jumps at the tank's edges taken out
function open(p, T, n) { const out = Float64Array.from(p); for (let t = 1; t < T; t++) for (const k of [0, 1]) out[2 * t + k] = out[2 * t - 2 + k] + near(p[2 * t + k] - p[2 * t - 2 + k], n); return out; }
// where the view looks: between the spore and the nearest way to its food, evened out over time
function follow({ path, centre, T, n }) {
  const want = path.map((v, i) => v + near(centre[i] - v, n) * .42), out = new Float64Array(want.length);
  for (let t = 0; t < T; t++) for (const k of [0, 1]) { let sum = 0, all = 0; for (let q = -3 * CALM; q <= 3 * CALM; q++) { const w = Math.exp(-.5 * (q / CALM) ** 2); sum += w * want[2 * Math.max(0, Math.min(T - 1, t + q)) + k]; all += w; } out[2 * t + k] = sum / all; }
  return out;
}
// food as dots: each cell has four, and shows more of them the more food it holds. Kept as how visible each is at each moment
function dots({ food, T, n }) {
  const out = [], per = 4;
  for (let c = 0; c < n * n; c++) for (let q = 0; q < per; q++) {
    const need = ((q + rnd(c * 1.3 + q * 7 + .3)) / per * .9 + .03) * 127, on = new Uint8Array(T); let any = false;
    for (let t = 0; t < T; t++) if (food[t * n * n + c] > need) { on[t] = 1; any = true; }
    if (!any) continue;
    const seen = new Float32Array(T); let run = 0; for (let t = 0; t < T; t++) { let s = 0; run += on[t]; if (t >= FADE) run -= on[t - FADE]; s = run / Math.min(FADE, t + 1); seen[t] = s; }
    out.push({ x: c % n + rnd(c + .5 + q * 31) - .5, y: Math.floor(c / n) + rnd(c * 1.7 + 9 + q * 17) - .5, seen });
  }
  return out;
}

// ---------- the water ----------
const SHADES = 1024, shade = new Uint32Array(2 * SHADES + 1);
for (let i = -SHADES; i <= SHADES; i++) { const v = Math.abs(i) / SHADES, a = SPIN * (1 - Math.exp(-1.6 * (Math.max(0, v - FLOOR) * 2.6) ** 1.4)), to = i > 0 ? COL.one : COL.other, c = COL.bg.map((b, k) => Math.round(mix(b, to[k], a))); shade[i + SHADES] = 255 << 24 | c[2] << 16 | c[1] << 8 | c[0]; }
const spline = (f) => { const e = 1 - f; return [e * e * e / 6, (3 * f ** 3 - 6 * f * f + 4) / 6, (3 * e ** 3 - 6 * e * e + 4) / 6, f ** 3 / 6]; };
const pad = document.createElement("canvas"), pg = pad.getContext("2d");
function water(side, t0, t1, f, cam) {
  const { n, spin, levels } = side, w = Math.ceil(cam.w / cam.k * FINE) + 2, h = Math.ceil(cam.h / cam.k * FINE) + 2, left = Math.floor(cam.x(cam.bx) * FINE), top = Math.ceil(cam.y(cam.by) * FINE);
  if (pad.width !== w || pad.height !== h) { pad.width = w; pad.height = h; side.image = null; }
  const image = pg.createImageData(w, h), px = new Uint32Array(image.data.buffer), a = t0 * n * n, b = t1 * n * n;
  const cols = [], rows = new Float32Array(n * w);
  for (let i = 0; i < w; i++) { const x = (left + i + .5) / FINE, c = Math.floor(x); cols.push([mod(c - 1, n), mod(c, n), mod(c + 1, n), mod(c + 2, n), ...spline(x - c)]); }
  for (let y = 0; y < n; y++) for (let i = 0; i < w; i++) { const c = cols[i]; let s = 0; for (let p = 0; p < 4; p++) { const at = y * n + c[p]; s += c[4 + p] * (spin[a + at] * (1 - f) + spin[b + at] * f); } rows[y * w + i] = s; }
  for (let j = 0; j < h; j++) { const y = (top - j - .5) / FINE, r = Math.floor(y), e = spline(y - r), r0 = mod(r - 1, n) * w, r1 = mod(r, n) * w, r2 = mod(r + 1, n) * w, r3 = mod(r + 2, n) * w;
    for (let i = 0; i < w; i++) { const v = (e[0] * rows[r0 + i] + e[1] * rows[r1 + i] + e[2] * rows[r2 + i] + e[3] * rows[r3 + i]) / levels; px[j * w + i] = shade[Math.round(Math.max(-1, Math.min(1, v)) * SHADES) + SHADES]; } }
  pg.putImageData(image, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "low";  // the field is already smooth
  g.drawImage(pad, cam.X(left / FINE), cam.Y(top / FINE), w / FINE * cam.k, h / FINE * cam.k);
}

// ---------- the body, in cells, facing +x: every shape comes from the genes, as in the viewer ----------
function body(side, t0, t1, f, cam) {
  const s = side.gene, F = side.F, r = s.radius, a = r * Math.sqrt(s.stretch), b = r / Math.sqrt(s.stretch), hue = s.hue * 360, line = Math.max(.05, 1.2 / cam.k);
  const tint = (l, c, x) => `oklch(${l} ${c} ${hue} / ${x})`, x = mix(side.path[2 * t0], side.path[2 * t1], f), y = mix(side.path[2 * t0 + 1], side.path[2 * t1 + 1], f);
  g.save(); g.translate(cam.X(x), cam.Y(y)); g.rotate(-turn(side.heading[t0], side.heading[t1], f)); g.scale(cam.k, -cam.k);
  for (let q = 0; q < F; q++) {
    const len = s.fin_size[q]; if (len < .05) continue;
    const L = len + .06, wide = .05 + (.1 + .2 * len) * s.width[q], A = side.fins, i0 = t0 * F + q, i1 = t1 * F + q, was = Math.max(0, t0 - 1) * F + q;
    const bend = Math.max(-1, Math.min(1, mix(near(A[i0] - A[was], 2 * Math.PI), near(A[i1] - A[i0], 2 * Math.PI), f))), lag = -bend * L * .4 * (1 - s.hard[q]);
    g.save(); g.translate(mix(side.roots[2 * i0], side.roots[2 * i1], f), mix(side.roots[2 * i0 + 1], side.roots[2 * i1 + 1], f)); g.rotate(turn(A[i0], A[i1], f));
    g.beginPath(); g.moveTo(-.05, 0); g.bezierCurveTo(L * .3, wide + lag * .25, L * .8, wide * 1.15 + lag * .8, L, lag); g.bezierCurveTo(L * .8, -wide * 1.15 + lag * .8, L * .3, -wide + lag * .25, -.05, 0);
    g.fillStyle = css(COL.bg, .75); g.fill(); g.fillStyle = tint(.72, .13, .6); g.fill(); g.lineWidth = line * .7; g.strokeStyle = tint(.82, .13, .85); g.stroke();
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * .5, lag * .35, L * .92, lag * .9); g.stroke(); g.restore();
  }
  const trunk = (grow = 0) => { g.beginPath(); g.ellipse(0, 0, a + grow, b + grow, 0, 0, 7); }, jaw = .22 + .24 * Math.sqrt(s.jaw);
  g.beginPath(); for (const m of [1, -1]) { g.moveTo(a * .93, m * b * .3); g.quadraticCurveTo(a * .93 + jaw * .8, m * (b * .3 + jaw * .45), a * .93 + jaw, m * (b * .3 - jaw * .02)); } g.lineWidth = line * 1.3; g.strokeStyle = tint(.88, .1, 1); g.stroke();
  const glow = g.createRadialGradient(a * .2, b * .2, 0, 0, 0, a); glow.addColorStop(0, tint(.84, .1, .8)); glow.addColorStop(1, tint(.6, .14, .85));
  trunk(); g.fillStyle = css(COL.bg); g.fill(); g.fillStyle = glow; g.fill(); g.lineWidth = line; g.strokeStyle = tint(.88, .13, .95); g.stroke();
  g.beginPath(); g.arc(-a * .15, 0, b * .34, 0, 7); g.fillStyle = tint(.93, .1, .8); g.fill();
  if (s.armour > .05) { g.beginPath(); g.ellipse(0, 0, a + .13, b + .13, 0, .5, 5.78); g.lineWidth = line * .8; g.strokeStyle = tint(.8, .06, .7); g.stroke(); }
  for (let e = 0; e < s.eyes.length; e += 3) if (s.eyes[e + 2] > .5) { const w = s.eyes[e], d = a * b / Math.hypot(b * Math.cos(w), a * Math.sin(w)), ex = d * Math.cos(w), ey = d * Math.sin(w); g.beginPath(); g.arc(ex, ey, .1, 0, 7); g.fillStyle = css(COL.bg); g.fill(); g.lineWidth = line; g.strokeStyle = css(COL.fg); g.stroke(); g.beginPath(); g.arc(ex, ey, .045, 0, 7); g.fillStyle = css(COL.fg); g.fill(); }
  g.restore();
}

// ---------- one picture ----------
let W = 0, H = 0, sides = [], now = 0;
function fit() { const box = canvas.getBoundingClientRect(), R = Math.min(2, devicePixelRatio || 1); W = box.width; H = box.height; canvas.width = Math.round(W * R); canvas.height = Math.round(H * R); g.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0); }
function half(i) { const tall = W < 760; return tall ? { bx: 0, by: i * H / 2, w: W, h: H / 2 } : { bx: i * W / 2, by: 0, w: W / 2, h: H }; }
function fadeEdge(x0, y0, x1, y1, x, y, w, h) { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, css(COL.bg, 1)); l.addColorStop(1, css(COL.bg, 0)); g.fillStyle = l; g.fillRect(x, y, w, h); }
function draw(time) {
  now = time; g.fillStyle = css(COL.bg); g.fillRect(0, 0, W, H);
  sides.forEach((side, i) => {
    const t0 = Math.min(side.T - 1, Math.floor(time)), t1 = Math.min(side.T - 1, t0 + 1), f = time - t0, box = half(i), k = Math.max(Math.min(box.w, box.h) / VIEW, Math.max(box.w, box.h) / MOST);
    const cx = mix(side.view[2 * t0], side.view[2 * t1], f), cy = mix(side.view[2 * t0 + 1], side.view[2 * t1 + 1], f), mx = box.bx + box.w / 2, my = box.by + box.h * CENTRE;
    const cam = { ...box, k, X: (x) => mx + (x - cx) * k, Y: (y) => my - (y - cy) * k, x: (p) => cx + (p - mx) / k, y: (p) => cy - (p - my) / k };
    g.save(); g.beginPath(); g.rect(box.bx, box.by, box.w, box.h); g.clip();
    water(side, t0, t1, f, cam);
    g.fillStyle = COL.food; const whole = new Path2D(), size = Math.max(1.1, k * .07), midX = cam.x(box.bx + box.w / 2), midY = cam.y(box.by + box.h / 2);
    for (const d of side.dots) { const v = mix(d.seen[t0], d.seen[t1], f); if (v < .02) continue; const x = cam.X(midX + near(d.x - midX, side.n)), y = cam.Y(midY + near(d.y - midY, side.n)); if (v > .98) { whole.moveTo(x + size, y); whole.arc(x, y, size, 0, 7); } else { g.globalAlpha = v; g.beginPath(); g.arc(x, y, size, 0, 7); g.fill(); } } g.globalAlpha = 1; g.fill(whole);
    body(side, t0, t1, f, cam);
    // the halves meet in black, so neither wake looks cut
    const e = 48; if (W < 760) { if (i) fadeEdge(0, box.by, 0, box.by + e, 0, box.by, W, e); else fadeEdge(0, box.by + box.h, 0, box.by + box.h - e, 0, box.by + box.h - e, W, e); }
    else if (i) fadeEdge(box.bx, 0, box.bx + e, 0, box.bx, 0, e, H); else fadeEdge(box.w, 0, box.w - e, 0, box.w - e, 0, e, H);
    g.restore();
    const count = String(side.reached.filter((t) => t <= time).length); if (counts[side.name].textContent !== count) counts[side.name].textContent = count;
  });
  // the loop starts and ends in black
  const last = sides[0].T - 1, dark = Math.max(0, 1 - time / 4, 1 - (last - time) / 6); if (dark > 0 && playing) { g.fillStyle = css(COL.bg, Math.min(1, dark)); g.fillRect(0, 0, W, H); }
}

// ---------- playing: only on screen, and not for visitors who turn motion off ----------
let playing = false, wanted = false, onScreen = true, before = 0;
function step(ms) { if (!playing) return; requestAnimationFrame(step); const dt = Math.max(0, Math.min(.1, (ms - before) / 1000));   // the first frame can carry a time from before play began
  before = ms; draw((now + dt * PACE) % (sides[0].T - 1)); }
function update() { const go = wanted && onScreen; button.textContent = wanted ? "Pause" : "Play"; if (go && !playing) { playing = true; before = performance.now(); requestAnimationFrame(step); } if (!go) playing = false; }
(async () => {
  sides = await load(); fit();
  wanted = !calm.matches; draw(wanted ? 0 : STILL); update();
  button.onclick = () => { wanted = !wanted; update(); };
  calm.addEventListener("change", () => { wanted = !calm.matches; update(); if (!wanted) draw(STILL); });
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; update(); }).observe(canvas);
  new ResizeObserver(() => { fit(); draw(now); }).observe(canvas);
})();
}
