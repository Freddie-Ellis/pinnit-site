/* The scroll story on the Neurolume page: screenshots of the viewer pinned while the steps scroll past.
   Each step's data-shot names its still, assets/media/nl-story-<shot>.jpg (tools/build_neurolume_media.py).
*/
(function () {
  "use strict";
  const story = document.querySelector(".story");
  const box = document.getElementById("nl-layers");
  if (!story || !box) return;
  const steps = [...story.querySelectorAll(".step")];

  // one img per still, all loaded up front so a switch never waits
  const imgs = {};
  for (const s of steps) {
    const shot = s.dataset.shot;
    if (imgs[shot]) continue;
    const im = document.createElement("img");
    im.src = `../assets/media/nl-story-${shot}.jpg`;
    im.alt = s.querySelector("h3").textContent;
    box.appendChild(im);
    imgs[shot] = im;
  }

  let active = -1, ticking = false;
  function update() {
    ticking = false;
    const mid = innerHeight / 2;
    let i = steps.findIndex((s) => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    if (i < 0) i = steps[0].getBoundingClientRect().top > mid ? 0 : steps.length - 1;
    if (i === active) return;
    active = i;
    steps.forEach((s, j) => s.classList.toggle("on", j === i));
    for (const shot in imgs) imgs[shot].classList.toggle("on", shot === steps[i].dataset.shot);
  }
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  update();
})();
