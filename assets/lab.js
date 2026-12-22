/* Small behaviours shared by the project pages.

   - The header bar over a full-bleed title fills in once the page scrolls (.site-nav.over-hero → .scrolled).
   - The contents list marks the section being read (.p-toc a.on).
*/
(function () {
  "use strict";

  const nav = document.querySelector(".site-nav.over-hero");
  if (nav) {
    const update = () => nav.classList.toggle("scrolled", scrollY > 40);
    addEventListener("scroll", update, {passive: true});
    update();
  }

  const links = [...document.querySelectorAll(".p-toc a[href^='#']")];
  if (links.length) {
    const byId = new Map(links.map(a => [a.getAttribute("href").slice(1), a]));
    const seen = new Set();
    const io = new IntersectionObserver(entries => {
      for (const e of entries) e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id);
      // the first section, in page order, that is in the reading band
      const first = links.find(a => seen.has(a.getAttribute("href").slice(1)));
      links.forEach(a => a.classList.toggle("on", a === first));
    }, {rootMargin: "-20% 0px -55% 0px"});
    byId.forEach((_, id) => { const el = document.getElementById(id); if (el) io.observe(el); });
  }
})();
