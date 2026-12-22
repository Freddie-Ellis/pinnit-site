/* The scroll story on the RL page: the wing (a data-story viewer from wing-viewer.js) stays pinned while the steps
   scroll past. The step crossing the middle of the screen is the active one, and its data-* attributes set the view:
     data-view="yaw,pitch,dist"  camera orbit (rad, rad, m), as START_VIEW in wing-viewer.js
     data-alpha="15" or "0-25"   a fixed angle, or a range scrubbed by scrolling through the step
     data-field="0|1"            |U| on the planes
     data-taps="n"               taps shown, whole groups in order (18 actuator, +14 vortex, +16 greedy)
*/
(function () {
  "use strict";
  const story = document.querySelector(".story");
  const canvas = story && story.querySelector("canvas[data-wing]");
  if (!canvas || !canvas.wing) return;
  const steps = [...story.querySelectorAll(".step")];
  const roAlpha = document.getElementById("st-alpha"), roTaps = document.getElementById("st-taps");

  const parse = (el) => {
    const d = el.dataset, v = d.view.split(",").map(Number), a = d.alpha.split("-").map(Number);
    return { view: { yaw: v[0], pitch: v[1], dist: v[2] }, alpha: a, field: d.field === "1", taps: +d.taps };
  };
  const states = steps.map(parse);
  let active = -1, ticking = false;

  function progress(el) {        // 0 when the step's top reaches the middle of the screen, 1 when its bottom does
    const r = el.getBoundingClientRect(), mid = innerHeight / 2;
    return Math.min(Math.max((mid - r.top) / r.height, 0), 1);
  }

  // Every bit of scroll moves the wing: through the second half of each step the camera and α blend towards the next
  // step's, so the view is never still while the page moves. Field and taps switch at the step boundaries.
  const smooth = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const startAlpha = (st) => st.alpha[0];
  const endAlpha = (st) => st.alpha[st.alpha.length - 1];

  function update() {
    ticking = false;
    const mid = innerHeight / 2;
    let k = steps.findIndex((el) => { const r = el.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    if (k < 0) k = steps[0].getBoundingClientRect().top > mid ? 0 : steps.length - 1;
    const st = states[k], next = states[Math.min(k + 1, states.length - 1)];
    const p = progress(steps[k]);
    if (k !== active) {
      steps.forEach((el, j) => el.classList.toggle("on", j === k));
      active = k;
      if (roTaps) roTaps.textContent = st.taps;
    }
    let alpha;
    if (st.alpha.length === 2) {                                    // a scrubbed step: α runs over the whole step
      alpha = lerp(st.alpha[0], st.alpha[1], p);
      const bar = steps[k].querySelector(".scrub i");
      if (bar) bar.style.width = (p * 100).toFixed(1) + "%";
    } else {
      alpha = lerp(endAlpha(st), startAlpha(next), smooth(Math.min(Math.max((p - 0.5) / 0.5, 0), 1)));
    }
    const t = smooth(Math.min(Math.max((p - 0.5) / 0.5, 0), 1));
    let dy = next.view.yaw - st.view.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const view = { yaw: st.view.yaw + dy * t, pitch: lerp(st.view.pitch, next.view.pitch, t), dist: lerp(st.view.dist, next.view.dist, t) };
    canvas.wing.go({ view, field: st.field, taps: st.taps, alpha });
  }
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);

  // the α readout follows the viewer, which eases between steps
  (function readout() {
    if (roAlpha && canvas.wing.alpha) roAlpha.textContent = canvas.wing.alpha().toFixed(1) + "°";
    requestAnimationFrame(readout);
  })();
  update();
})();
