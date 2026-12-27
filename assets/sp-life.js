/* One life of the glider: the names beside food and carcasses, and the line of its energy with each meal marked.
   The picture itself is played by assets/sp-moving.js, which calls onMoment with each moment it draws; load this file after
   assets/data/sporeling-life.js and before the player. */
(function () {
  "use strict";
  const PAD = { left: 48, right: 12, top: 26, bottom: 8 }, MEAL = "#4c7a4a", INK = "#121418";

  const film = window.SPORELING_FILMS.life, root = document.querySelector('[data-film="life"]');
  const water = root.querySelector(".water"), svg = root.querySelector(".energy"), side = film.sides[0], { energy, meals, end } = film;
  const labels = film.names.map(([first, last, x, y, text]) => {
    const d = document.createElement("span"); d.className = "name"; d.textContent = text;
    d.style.left = `${100 * x / side.wide}%`; d.style.top = `calc(${100 * (1 - y / side.high)}% + clamp(20px, 3.2vw, 42px))`;
    water.append(d);
    return { d, first, last };
  });

  let X, Y, past, dot, drawn = 0;
  function chart() {   // redrawn only when the width changes
    const W = svg.clientWidth, H = svg.clientHeight; if (W === drawn) return; drawn = W;
    X = (t) => PAD.left + (W - PAD.left - PAD.right) * t / end; Y = (e) => H - PAD.bottom - (H - PAD.top - PAD.bottom) * e;
    const d = line(end);
    svg.innerHTML = `<text x="0" y="14">Energy</text><text x="0" y="${Y(0) + 4}">Empty</text><line x1="${PAD.left}" x2="${W - PAD.right}" y1="${Y(0)}" y2="${Y(0)}" stroke="rgba(18,20,24,.26)"/>`
      + meals.map(([a, b]) => `<rect x="${X(a)}" y="${PAD.top}" width="${X(b) - X(a)}" height="${H - PAD.top - PAD.bottom}" fill="${MEAL}" opacity=".16"/><text x="${(X(a) + X(b)) / 2}" y="18" text-anchor="middle" style="fill:${MEAL}">Meal</text>`).join("")
      + `<path d="${d}" fill="none" stroke="${INK}" stroke-opacity=".25" stroke-width="2"/><path d="${d}" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><circle r="5" fill="${INK}"/>`;
    past = svg.querySelectorAll("path")[1]; dot = svg.querySelector("circle");
  }
  const line = (last) => energy.slice(0, last + 1).map((e, t) => `${t ? "L" : "M"}${X(t).toFixed(1)} ${Y(e).toFixed(1)}`).join("");

  film.onMoment = (time, seen) => {
    chart();
    const t = Math.min(end, time), a = Math.floor(t), b = Math.min(end, a + 1), e = energy[a] + (energy[b] - energy[a]) * (t - a);
    past.setAttribute("d", `${line(a)}L${X(t).toFixed(1)} ${Y(e).toFixed(1)}`);
    dot.setAttribute("cx", X(t)); dot.setAttribute("cy", Y(e));
    for (const { d, first, last } of labels) d.style.opacity = time >= first && time < last ? seen : 0;
  };
})();
