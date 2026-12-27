/* The Sporeling page's charts.

   - #sp-worlds: spores alive over time in the 11 newest worlds, one small chart each, on the same axes. Data in
     assets/data/sporeling-worlds.js, from tools/build_sporeling.py.
   - [data-bars]: bars from the BARS table below. The numbers are the mean scores in sporeling's docs/breeding.md; `se` is
     the standard error where it was recorded, drawn as a thin line. Each panel has its own scale, starting at 0.
   - #sp-learning: how fast spores learn over the generations in three worlds, and what they score with learning on and
     off. Data in assets/data/sporeling-learning.js.
*/
(function () {
  "use strict";

  // ---------- settings ----------
  const MOST = 120, FULL_TIME = 240000;               // spores a world can hold, and the steps it lasts at most
  const ENDED = { died: ["✕", "Died out"], full: ["●", "Reached the end"], stopped: ["○", "Stopped by hand"] };

  const LEARN_WORLDS = [["never", "Never changes"], ["everyLife", "Changes every life"], ["withinLife", "Swaps within a life"]];
  const SLOWEST = .01, SCORE = [-1, 11];              // bottom of the log scale of learning speeds (its top is 1), and the scale of scores

  // panel: { title, unit, max (the end of the scale), digits, rows: [[name, value, colour class, { se, show }], …],
  //          band: [from, to, label] }; a row without a name is the second run of the row above it
  const BARS = {
    skills: [
      { title: "Swim fast", unit: "cells per 100 steps", max: 11, digits: 1, rows: [["Spore 869", 1.3, "base"], ["Best bred", 10.4, "bred"]] },
      { title: "Swim cheaply", unit: "cells per unit of energy", max: 415, digits: 0, rows: [["Spore 869", 46, "base"], ["Best bred", 392, "bred"]] },
      { title: "Face a moving target", unit: "1 is perfect", max: 1, digits: 2, rows: [["Spore 869", .026, "base", { se: .008 }], ["Best bred", .767, "bred", { se: .003 }], ["Target hidden", .007, "hidden", { se: .003 }]] },
      { title: "Find food", unit: "patches per round", max: 3.7, digits: 2, rows: [["Spore 869", .33, "base", { se: .06 }], ["Best bred", 3.38, "bred", { se: .12 }], ["Target hidden", .25, "hidden", { se: .06 }]] },
      { title: "Eat carcasses", unit: "energy per round", max: 1.32, digits: 2, rows: [["Spore 869", .17, "base", { se: .03 }], ["Best bred", 1.22, "bred", { se: .02 }], ["Target hidden", .002, "hidden", { se: .001, show: "0.002" }]] },
    ],
    parts: [
      { title: "Speed", unit: "cells per 100 steps", max: 11.2, digits: 1, rows: [["Only the body", 9.9, "bred"], ["", 9.5, "second"], ["Only the brain", 4.6, "bred"], ["", 3.8, "second"], ["Both", 10.5, "bred"], ["", 8.8, "second"]] },
      { title: "Food", unit: "patches per round", max: 3.9, digits: 1, rows: [["Only the body", 1.3, "bred"], ["", 2.1, "second"], ["Only the brain", 3.6, "bred"], ["", 2.3, "second"], ["Both", 3.6, "bred"], ["", 2.1, "second"]] },
    ],
    blends: [
      { title: "Food", unit: "patches per round", max: 5.8, digits: 2, rows: blend([3.81, .25], [0], [.31, .15], [5.12, .29], [5.06, .31], [4.75, .34], [4.94, .30]) },
      { title: "Carcasses", unit: "energy per round", max: 2.3, digits: 2, rows: blend([.01], [1.11, .03], [.02], null, null, [2.06, .09], [1.69, .07]) },
      { title: "Speed", unit: "cells per 100 steps", max: 11.5, digits: 1, rows: blend([2.7], [.3], [10.6], [4.1], [5], [4.3], [4.1]) },
    ],
    survival: [
      { title: "How long it lasts", unit: "% of the test", max: 100, digits: 0, band: [61, 67, "Sitting still, 61 to 67"], rows: [["Glider", 73, "bred", { se: 6 }], ["Eater", 61, "bred", { se: 8 }]] },
      { title: "Energy from carcasses", unit: "per life", max: .58, digits: 2, rows: [["Glider", .01, "bred"], ["Eater", .52, "bred"]] },
    ],
  };
  function blend(...values) {
    const names = ["Food specialist", "Carcass specialist", "Speed specialist", "Two skills, run 1", "Two skills, run 2", "Three skills, run 1", "Three skills, run 2"];
    return names.map((n, i) => [n, values[i] && values[i][0], i < 3 ? "base" : i < 5 ? "second" : "bred", values[i] ? { se: values[i][1] } : {}]);
  }

  // ---------- bars ----------
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function panel(p) {
    const box = el("div", "sp-panel"), head = el("h4", "", p.title), list = el("ul"), at = (v) => `${100 * v / p.max}%`;
    head.append(el("small", "", p.unit)); box.append(head, list);
    for (const [name, value, cls, more = {}] of p.rows) {
      const row = el("li", name ? "" : "again"), track = el("span", "track");
      row.append(el("span", "name", name || "")); row.append(track);
      if (value === null) track.append(el("span", "none", "not tested"));
      else {
        const bar = el("i", cls); bar.style.width = at(value); track.append(bar);
        if (more.se) { const w = el("u"); w.style.left = at(Math.max(0, value - more.se)); w.style.width = at(more.se + Math.min(value, more.se)); track.append(w); row.title = `Standard error ${more.se}`; }
      }
      row.append(el("b", "", value === null ? "\u00a0" : more.show || value.toFixed(p.digits)));
      if (p.band) { const b = el("s"); b.style.left = at(p.band[0]); b.style.width = at(p.band[1] - p.band[0]); track.prepend(b); }
      list.append(row);
    }
    if (p.band) { const key = el("p", "band-key"); key.append(el("s"), p.band[2]); box.append(key); }
    return box;
  }
  document.querySelectorAll("[data-bars]").forEach((d) => d.append(...BARS[d.dataset.bars].map(panel)));

  // ---------- worlds ----------
  const grid = document.getElementById("sp-worlds");
  for (const w of window.SPORELING_WORLDS || []) {
    const x = (s) => 100 * s / FULL_TIME, y = (n) => 100 - 100 * n / MOST, last = w.step.length - 1, [mark, how] = ENDED[w.ended];
    const box = el("div", `sp-world ${w.ended}`), plot = el("div", "plot"), ro = el("span", "ro", `${mark} ${how}`), end = el("span", "end", mark), cross = el("span", "cross");
    const head = el("p", "head"); head.append(el("b", "", `Run ${w.run}, world ${w.world}`), ro);
    plot.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Run ${w.run}, world ${w.world}: ${how.toLowerCase()} at step ${w.step[last].toLocaleString("en-GB")}, with ${w.alive[last]} spores alive"><path d="${w.step.map((s, i) => `${i ? "L" : "M"}${x(s).toFixed(2)} ${y(w.alive[i]).toFixed(1)}`).join("")}"/></svg>`;
    end.style.left = `${x(w.step[last])}%`; end.style.top = `${y(w.alive[last])}%`; end.setAttribute("aria-hidden", "true");
    plot.append(cross, end); box.append(head, plot); grid.append(box);
    plot.addEventListener("pointermove", (e) => {
      const r = plot.getBoundingClientRect(), want = (e.clientX - r.left) / r.width * FULL_TIME;
      let i = w.step.findIndex((s) => s >= want); if (i < 0) i = last;
      cross.style.left = `${x(w.step[i])}%`; cross.style.opacity = 1; ro.textContent = `${w.alive[i]} at ${w.step[i].toLocaleString("en-GB")}`;
    });
    plot.addEventListener("pointerleave", () => { cross.style.opacity = 0; ro.textContent = `${mark} ${how}`; });
  }

  // ---------- learning in three worlds ----------
  const learning = document.getElementById("sp-learning");
  for (const [key, title] of learning ? LEARN_WORLDS : []) {
    const w = window.SPORELING_LEARNING[key], last = w.average.length - 1;
    const mean = (v) => v.reduce((a, b) => a + b) / v.length;
    const x = (i) => 100 * i / last, y = (v) => 100 * Math.log(v) / Math.log(SLOWEST), up = (v) => 100 * (SCORE[1] - v) / (SCORE[1] - SCORE[0]);
    const points = (v) => v.map((n, i) => `${x(i).toFixed(2)} ${y(n).toFixed(2)}`), line = (v, cls = "") => `<path class="${cls}" d="M${points(v).join("L")}"/>`;
    const tick = (at, text) => { const t = el("div", "tick"); t.style.top = `${at}%`; t.append(el("span", "", text)); return t; };
    const under = (at, text) => { const t = el("span", "gen", text); t.style.left = `${at}%`; return t; };

    const box = el("div", "sp-learn"), top = el("div", "top"), score = el("div", "score");
    const rest = `From ${w.average[0].toFixed(2)} to ${w.average[last].toFixed(2)}`, ro = el("span", "", rest), says = el("p", "", "Learning speed"), plot = el("div", "plot"), cross = el("span", "cross");
    says.append(el("br"), ro);
    plot.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="${title}: average learning speed goes from ${w.average[0].toFixed(2)} to ${w.average[last].toFixed(2)} in ${last} generations. Luck alone would leave it between ${w.luckLow[last].toFixed(2)} and ${w.luckHigh[last].toFixed(2)}">`
      + `<path class="luck" d="M${[...points(w.luckHigh), ...points(w.luckLow).reverse()].join("L")}Z"/>${w.runs.map((r) => line(r)).join("")}${line(w.average, "average")}</svg>`;
    plot.prepend(tick(0, "1"), tick(50, "0.1"), tick(100, "0.01"));
    plot.append(cross, under(0, "0"), under(50, "Generation"), under(100, last));
    plot.addEventListener("pointermove", (e) => {
      const r = plot.getBoundingClientRect(), i = Math.max(0, Math.min(last, Math.round((e.clientX - r.left) / r.width * last)));
      cross.style.left = `${x(i)}%`; cross.style.opacity = 1; ro.textContent = `${w.average[i].toFixed(2)} at generation ${i}`;
    });
    plot.addEventListener("pointerleave", () => { cross.style.opacity = 0; ro.textContent = rest; });

    const dots = el("div", "plot");
    dots.append(tick(up(0), "0"), tick(up(5), "5"), tick(up(10), "10"));
    for (const [at, name, runs, cls] of [[25, "On", w.scoreOn, "c-accent"], [75, "Off", w.scoreOff, "c-data"]]) {
      const m = el("div", "mean"); m.style.left = `${at}%`; m.style.top = `${up(mean(runs))}%`; m.append(el("b", "", Math.abs(mean(runs)).toFixed(1)));
      dots.append(m, under(at, name));
      runs.forEach((v, i) => { const d = el("span", `dot ${cls}`); d.style.left = `${at + 9 * (i - 1)}%`; d.style.top = `${up(v)}%`; d.title = `Run ${i + 1}: ${v}`; dots.append(d); });
    }
    top.append(says, plot); score.append(el("p", "", "Score, learning on and off"), dots); box.append(el("h4", "", title), top, score); learning.append(box);
  }
})();
