/* Loads the heavy parts of a page only as the reader gets near them, and lets go of videos left far behind.

   - <video data-src="…" preload="none">: gets its src when it is within NEAR of the screen; the poster shows until then.
     An autoplay video starts by itself once it has one. Beyond FAR it loses the src again, because each open video
     holds 10 to 20 MB of memory; coming back loads it from the browser's cache.
   - <figure data-scripts="data.js figure.js">: the figure's scripts, loaded once, in that order. The markup must keep
     the figure's height (a viewBox or an aspect-ratio), so the page does not move when it is drawn.
*/
(function () {
  "use strict";
  const NEAR = "75% 0px", FAR = "125% 0px";          // screens above and below the visible one

  // call fn(element) when an element comes within, or goes beyond, the margin
  function watch(els, margin, onEnter, onLeave) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) { const fn = e.isIntersecting ? onEnter : onLeave; if (fn) fn(e.target); }
    }, { rootMargin: margin });
    els.forEach((el) => io.observe(el));
  }
  function open(video) { if (!video.hasAttribute("src")) video.src = video.dataset.src; }
  function close(video) { if (video.hasAttribute("src")) { video.removeAttribute("src"); video.load(); } }
  window.lazyVideo = { FAR, watch, open, close };    // the TL-PINNs story opens its own layers, step by step

  const videos = document.querySelectorAll("video[data-src]:not([data-layer])");
  watch(videos, NEAR, open);
  watch(videos, FAR, null, close);

  watch(document.querySelectorAll("[data-scripts]"), NEAR, (el) => {
    const list = (el.dataset.scripts || "").split(" ").filter(Boolean);
    el.removeAttribute("data-scripts");
    for (const src of list) {
      const s = document.createElement("script");
      s.src = src; s.async = false;                  // keep the order: data first
      document.body.appendChild(s);
    }
  });
})();
