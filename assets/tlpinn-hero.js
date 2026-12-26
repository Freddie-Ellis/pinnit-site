/* TL-PINNs hero: the Re = 100 DNS wake (the source flow), played in full or only at the snapshots a TL-PINN is trained on.

   "Continuous" plays tlpinn-hero.mp4: every frame of the 20 s window (dt = 0.08). The snapshot modes cycle through
   stills at np.linspace(0, 250, n) frames, as the TL-PINNs pre-processing picks them. The wake sheds every 5.88 s
   (St = 0.17, measured from v at x = 1, y = 0), so 4 snapshots are 1.13 cycles apart: the wake barely seems to
   move, though it has shed a whole vortex pair between frames. Media from tools/render_tlpinn_wake.py.

   Expects: video#hero-wake, img#hero-snap, buttons in .alias-ui with data-n (0 = continuous), #alias-ro (optional).
*/
(function () {
  // ---- settings ----
  const PERIOD_S = 5.88, WINDOW_S = 20, NYQUIST_N = 7;
  const SNAP_MS = 700;                 // how long each snapshot is shown
  const SRC = (n, j) => `../assets/media/tlpinn-hero-s${n}-${j}.jpg`;

  const video = document.getElementById("hero-wake"), img = document.getElementById("hero-snap");
  const ro = document.getElementById("alias-ro"), buttons = [...document.querySelectorAll(".alias-ui button")];
  if (!video || !img) return;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let n = 0, j = 0, timer = 0, visible = true;

  // fetch the stills when the pointer or the focus reaches the buttons, so the cycling does not flash
  let fetched = false;
  function fetchStills() {
    if (fetched) return;
    fetched = true;
    for (const k of [4, 10]) for (let i = 0; i < k; i++) new Image().src = SRC(k, i);
  }
  for (const b of buttons) for (const t of ["pointerenter", "focus", "click"]) b.addEventListener(t, fetchStills);

  function describe() {
    if (!ro) return;                     // the page may leave the readout out
    if (!n) { ro.innerHTML = "Continuous: every frame of the DNS, 0.08 s apart."; return; }
    const cyc = WINDOW_S / (n - 1) / PERIOD_S, frac = cyc - Math.round(cyc);
    const seen = Math.abs(frac) < 0.15 ? "it barely seems to move" : frac > 0 ? "it moves downstream" : "it looks like it moves <b>upstream</b>";
    ro.innerHTML = `${n} snapshots: <b>${cyc.toFixed(2)}</b> shedding cycles apart, so ${seen}` +
                   (n < NYQUIST_N ? ` (Nyquist needs ${NYQUIST_N} in 20 s).` : ".");
  }
  function show() {
    clearInterval(timer);
    if (!n) {
      img.hidden = true; video.hidden = false;
      if (visible && !reduceMotion) video.play().catch(() => {});
      return;
    }
    video.pause(); video.hidden = true; img.hidden = false;
    j = 0; img.src = SRC(n, j);
    if (reduceMotion || !visible) return;
    timer = setInterval(() => { j = (j + 1) % n; img.src = SRC(n, j); }, SNAP_MS);
  }
  buttons.forEach((b) => b.addEventListener("click", () => {
    n = parseInt(b.dataset.n, 10);
    buttons.forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    describe(); show();
  }));
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; show(); }).observe(video.parentElement);
  describe(); show();
})();
