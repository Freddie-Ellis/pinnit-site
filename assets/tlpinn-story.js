/* The scroll story on the TL-PINNs page: the Re = 150 wake stays pinned while the steps scroll past.
   Each step's data-show picks a layer (dns, snap, pinn or err); data-n is the snapshot count for snap, and
   data-ov="1" shows the training box and its 75 points. The videos share one clock: on a switch the new one starts
   where the old one was, so the flow carries on. Renders and data: tools/render_tlpinn_story.py.
*/
(function () {
  "use strict";
  const S = window.TLPINN_STORY;
  const story = document.querySelector(".story");
  if (!S || !story) return;
  const SNAP_MS = 700;                       // time on each snapshot still
  const steps = [...story.querySelectorAll(".step")];
  const layers = Object.fromEntries([...story.querySelectorAll("[data-layer]")].map((el) => [el.dataset.layer, el]));
  const ov = document.getElementById("st-ov"), tl = document.getElementById("st-tl");
  const window_s = (S.nFrames - 1) * S.dt;

  // ---- overlay: the box and the training points ----
  const pct = (v) => (v * 100).toFixed(2) + "%";
  const bx = document.createElement("div");
  bx.className = "bx";
  Object.assign(bx.style, { left: pct(S.box[0]), top: pct(S.box[1]), width: pct(S.box[2]), height: pct(S.box[3]) });
  ov.appendChild(bx);
  const lab = document.createElement("span");
  lab.className = "lab"; lab.textContent = "Training box";
  Object.assign(lab.style, { left: pct(S.box[0]), top: pct(S.box[1]) });
  ov.appendChild(lab);
  for (const [x, y] of S.points) {
    const d = document.createElement("i");
    d.className = "pt"; d.style.left = pct(x); d.style.top = pct(y);
    ov.appendChild(d);
  }

  // ---- timeline: the window, the 4 training times, the error curve and a play head ----
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); tl.appendChild(e); return e; };
  let head, errPath, VW = 600;
  const H = 64, top = 8, base = 44;
  const X = (frame) => (frame / (S.nFrames - 1)) * VW;
  function drawTimeline() {
    VW = Math.max(300, tl.clientWidth || 600);
    tl.setAttribute("viewBox", `0 0 ${VW} ${H}`);
    tl.textContent = "";
    el("line", { class: "ax", x1: 0, x2: VW, y1: base, y2: base });
    const eMax = Math.max(...S.vortErr);
    errPath = el("path", { class: "err", d: S.vortErr.map((e, i) => (i ? "L" : "M") + X(i).toFixed(1) + "," + (base - (e / eMax) * (base - top)).toFixed(1)).join("") });
    for (const f of S.trainFrames) el("line", { class: "tick", x1: X(f), x2: X(f), y1: base - 6, y2: base + 6 });
    el("text", { x: 0, y: H - 2 }).textContent = "t = 0";
    el("text", { x: VW, y: H - 2, "text-anchor": "end" }).textContent = window_s.toFixed(0) + " s";
    el("text", { x: VW / 2, y: H - 2, "text-anchor": "middle" }).textContent = "Ticks: training snapshots";
    head = el("line", { class: "head", x1: 0, x2: 0, y1: top - 4, y2: base + 8 });
    if (state) errPath.classList.toggle("on", state.show === "err");
  }

  // ---- state ----
  let state = null, active = -1, clock = 0, snapTimer = 0, snapIdx = 0;   // clock: seconds into the video
  const videoOf = (show) => (show === "dns" || show === "pinn" || show === "err") ? layers[show] : null;
  function playing() { return state && videoOf(state.show); }

  function apply(k) {
    const el = steps[k], show = el.dataset.show, n = +el.dataset.n || 0;
    const prev = playing();
    if (prev) clock = prev.currentTime;
    state = { show, n, ov: el.dataset.ov === "1" };
    for (const [name, L] of Object.entries(layers)) {
      const on = name === show;
      L.classList.toggle("on", on);
      if (L.tagName === "VIDEO") {
        if (on) { try { L.currentTime = clock % L.duration || clock; } catch (e) {} L.play().catch(() => {}); }
        else L.pause();
      }
    }
    ov.classList.toggle("on", state.ov);
    if (errPath) errPath.classList.toggle("on", show === "err");
    clearInterval(snapTimer);
    if (show === "snap") {
      snapIdx = 0; showSnap();
      snapTimer = setInterval(() => { snapIdx = (snapIdx + 1) % n; showSnap(); }, SNAP_MS);
    }
  }
  function showSnap() {
    layers.snap.src = `../assets/media/tlpinn-story-s${state.n}-${snapIdx}.jpg`;
    const frame = Math.round((snapIdx / (state.n - 1)) * (S.nFrames - 1));
    if (head) { const x = X(frame); head.setAttribute("x1", x); head.setAttribute("x2", x); }
  }
  // a step's video or stills, opened while the reader is still on the step before
  const opened = new Set();
  let far = false;                           // well off screen: the videos are closed to free their memory
  function openStep(k) {
    if (far || !steps[k] || opened.has(k)) return;
    opened.add(k);
    const { show, n } = steps[k].dataset, v = videoOf(show);
    if (v) lazyVideo.open(v);
    if (show === "snap") for (let j = 0; j < +n; j++) new Image().src = `../assets/media/tlpinn-story-s${n}-${j}.jpg`;
  }

  function tick() {
    const v = playing();
    if (v && head && v.duration) {
      const frame = (v.currentTime * S.fps) % S.nFrames, x = X(frame);
      head.setAttribute("x1", x); head.setAttribute("x2", x);
    }
    requestAnimationFrame(tick);
  }

  function update() {
    ticking = false;
    const mid = innerHeight / 2;
    let k = steps.findIndex((s) => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    if (k < 0) k = steps[0].getBoundingClientRect().top > mid ? 0 : steps.length - 1;
    openStep(k);
    if (steps[0].getBoundingClientRect().top <= mid) openStep(k + 1);
    if (k !== active) {
      steps.forEach((s, j) => s.classList.toggle("on", j === k));
      active = k;
      apply(k);
    }
  }
  let ticking = false;
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", () => { drawTimeline(); onScroll(); });

  // play only while the story is on screen
  new IntersectionObserver(([e]) => {
    const v = playing();
    if (!v) return;
    if (e.isIntersecting) v.play().catch(() => {}); else v.pause();
  }).observe(story);

  lazyVideo.watch([story], lazyVideo.FAR, () => { far = false; active = -1; onScroll(); }, () => {
    far = true;
    opened.clear();
    for (const L of Object.values(layers)) if (L.tagName === "VIDEO") lazyVideo.close(L);
  });

  drawTimeline();
  update();
  tick();
})();
