/* The scroll stories on the Sporeling page: a picture stays pinned while short steps scroll past.

   Each .step's data-show names the [data-layer] that its story shows, and data-focus the part of it to pick out (the
   page's styles do the rest, from .stage[data-focus]). Layers that are not shown sit off the stage, so their recordings
   pause by themselves. A step of the world map also has data-view="x,y,cells": the middle of the view and how many cells
   it is across. The map is assets/data/sporeling-world.js, the names on it are in PLACES.
*/
(function () {
  "use strict";

  // ---------- settings ----------
  const WORLD = [256, 160];                            // cells
  const MOVE = 1500;                                   // ms for the view to travel from one step to the next
  const PLACES = [["Sunlit spot", 139, 21, "light"], ["Stream", 227, 37, "water"], ["Rock", 166, 153, "water"],
                  ["Carcass", 151, 67.5, "matter"]];   // name, x, y, the focus it shows in

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const mix = (a, b, f) => a + (b - a) * f;

  // ---------- the world map: a view that travels ----------
  function camera(box) {
    const map = box.querySelector("g");
    const names = PLACES.map(([text, x, y, focus]) => {
      const d = document.createElement("span"); d.className = "place"; d.textContent = text; d.dataset.in = focus; box.append(d);
      return { d, x, y };
    });
    let from = null, now = null, to = null, start = 0, moving = false;
    function draw() {
      const W = box.clientWidth, H = box.clientHeight, [x, y, wide] = now;
      const k = Math.min(W / wide, wide >= WORLD[0] ? H / WORLD[1] : Infinity);   // the whole world always fits
      map.setAttribute("transform", `translate(${W / 2 - x * k} ${H / 2 - y * k}) scale(${k})`);
      map.style.setProperty("--near", Math.sqrt(WORLD[0] / wide).toFixed(3));   // food dots grow with the view, or they would be lost
      for (const n of names) n.d.style.transform = `translate(${W / 2 + (n.x - x) * k}px,${H / 2 + (n.y - y) * k}px)`;
    }
    function step(ms) {
      const p = Math.max(0, Math.min(1, (ms - start) / MOVE)), f = p * p * (3 - 2 * p);
      now = [mix(from[0], to[0], f), mix(from[1], to[1], f), from[2] * (to[2] / from[2]) ** f];
      draw();
      if (p < 1) requestAnimationFrame(step); else moving = false;
    }
    new ResizeObserver(() => { if (now) draw(); }).observe(box);
    return (view) => {
      if (!now || calm.matches) { now = to = view; draw(); return; }
      from = now; to = view; start = performance.now();
      if (!moving) { moving = true; requestAnimationFrame(step); }
    };
  }

  // ---------- the steps ----------
  document.querySelectorAll(".sp-story").forEach((story) => {
    const world = story.querySelector("#sp-world");
    const steps = [...story.querySelectorAll(".step")], stage = story.querySelector(".stage"), layers = [...story.querySelectorAll("[data-layer]")];
    const look = world && camera(world);
    let active = -1, waiting = false;
    function update() {
      waiting = false;
      const mid = innerHeight / 2;
      let k = steps.findIndex((s) => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
      if (k < 0) k = steps[0].getBoundingClientRect().top > mid ? 0 : steps.length - 1;
      if (k === active) return;
      active = k;
      const { show, focus = "", view } = steps[k].dataset;
      steps.forEach((s, j) => s.classList.toggle("on", j === k));
      layers.forEach((l) => l.classList.toggle("on", l.dataset.layer === show));
      stage.dataset.focus = focus;
      stage.dataset.seen = [...new Set(steps.slice(0, k + 1).map((s) => s.dataset.focus))].join(" ");   // what has been shown so far stays drawn
      if (look && view) look(view.split(",").map(Number));
    }
    const ask = () => { if (!waiting) { waiting = true; requestAnimationFrame(update); } };
    addEventListener("scroll", ask, { passive: true });
    addEventListener("resize", ask);
    update();
  });
})();
