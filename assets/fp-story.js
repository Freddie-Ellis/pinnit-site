/* The scroll story on the foilprint page: one validation aerofoil pinned while the steps scroll past.
   data-layer picks the still (foil, prior, corr, pred, cfd, err) and data-case the aerofoil, or a range such as
   "1-3" that is scrubbed by scrolling through the step. Renders and numbers: tools/render_foilprint_story.py.
*/
(function () {
  "use strict";
  const S = window.FP_STORY;
  const story = document.querySelector(".story");
  if (!S || !story) return;
  const LAYERS = ["foil", "prior", "corr", "pred", "cfd", "err"];
  const steps = [...story.querySelectorAll(".step")];
  const box = document.getElementById("fp-layers"), roCase = document.getElementById("fp-case"),
        roErr = document.getElementById("fp-err");
  const src = (k, layer) => `../assets/media/fp-story-${k}-${layer}.jpg`;

  // one img per layer; the src changes with the aerofoil
  const imgs = Object.fromEntries(LAYERS.map((l) => {
    const im = document.createElement("img");
    im.alt = ""; im.src = src(0, l); box.appendChild(im);
    return [l, im];
  }));
  // the other aerofoils' stills are fetched once the reader is into the story, so a switch does not wait
  let fetched = false;
  function fetchStills() {
    if (fetched) return;
    fetched = true;
    S.cases.forEach((_, k) => LAYERS.forEach((l) => { new Image().src = src(k, l); }));
  }
  box.setAttribute("role", "img");

  const pctf = (v) => (v * 100).toFixed(v < 0.1 ? 2 : 0) + "%";
  const DESCRIBE = { foil: "the airfoil", prior: "speed from the prior", corr: "the network's correction",
                     pred: "the predicted speed", cfd: "the CFD speed", err: "prediction minus CFD" };
  let shown = { layer: null, k: -1 };
  function show(layer, k) {
    if (layer === shown.layer && k === shown.k) return;
    for (const l of LAYERS) {
      if (imgs[l].dataset.k !== String(k)) { imgs[l].src = src(k, l); imgs[l].dataset.k = k; }
      imgs[l].classList.toggle("on", l === layer);
    }
    const c = S.cases[k];
    roCase.innerHTML = `${c.series} NACA, ${c.thick}% thick · α <b>${c.aoa.toFixed(1)}°</b> · Re ${c.re} M`;
    roErr.textContent = layer === "prior" ? pctf(c.priorErr) : (layer === "foil" || layer === "corr") ? "–" : layer === "cfd" ? "–" : pctf(c.predErr);
    box.setAttribute("aria-label", `${DESCRIBE[layer]}, ${c.series} NACA airfoil at ${c.aoa.toFixed(1)} degrees`);
    shown = { layer, k };
  }

  let active = -1, ticking = false;
  function update() {
    ticking = false;
    const mid = innerHeight / 2;
    let i = steps.findIndex((s) => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    if (steps[0].getBoundingClientRect().top <= mid) fetchStills();
    if (i < 0) i = steps[0].getBoundingClientRect().top > mid ? 0 : steps.length - 1;
    if (i !== active) { steps.forEach((s, j) => s.classList.toggle("on", j === i)); active = i; }
    const el = steps[i], range = el.dataset.case.split("-").map(Number);
    let k = range[0];
    if (range.length === 2) {
      const r = el.getBoundingClientRect(), p = Math.min(Math.max((mid - r.top) / r.height, 0), 0.999);
      k = range[0] + Math.floor(p * (range[1] - range[0] + 1));
      const bar = el.querySelector(".scrub i");
      if (bar) bar.style.width = (p * 100).toFixed(1) + "%";
    }
    show(el.dataset.layer, k);
  }
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  update();
})();
