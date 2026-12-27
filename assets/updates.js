/* Project updates, from assets/data/updates.js.
   - #updates-feed (updates/index.html): every post, newest first, with a filter by project. ?project=foilprint opens it
     filtered, and #post-id goes to one post.
   - [data-updates="foilprint"] (project pages): the project's timeline, its newest TIMELINE_MAX posts.
     [data-updates=""] (homepage): the newest HOME_MAX posts of all projects, each with its project's name.
   - [data-last-update="foilprint"]: a link holding the date of the project's newest post. */
(function () {
  // ---- settings ----
  const TIMELINE_MAX = 5;
  const HOME_MAX = 4;
  const PROJECTS = {
    "sporeling": "Sporeling",
    "foilprint": "foilprint",
    "rl-gust-control": "RL gust control",
    "neurolume": "Neurolume",
    "tl-pinns": "TL-PINNs",
  };
  const MONTHS = "January February March April May June July August September October November December".split(" ");

  const root = document.currentScript.src.replace(/assets\/updates\.js.*$/, "");
  const posts = window.PINNIT_UPDATES.slice().sort((a, b) => b.date.localeCompare(a.date));   // stable: keeps the file's order within a day

  function longDate(date) {
    const [y, m, d] = date.split("-").map(Number);
    return `${d} ${MONTHS[m - 1]} ${y}`;
  }
  const time = (p) => `<time datetime="${p.date}">${longDate(p.date)}</time>`;
  const image = (p, alt) => `<img src="${root}assets/media/updates/${p.image}" alt="${alt.replace(/"/g, "&quot;")}" width="1600" height="900" loading="lazy">`;
  const address = (p) => `${root}updates/index.html#${p.id}`;

  function timeline(el) {
    const project = el.dataset.updates;
    const mine = project ? posts.filter((p) => p.project === project) : posts;
    const shown = mine.slice(0, project ? TIMELINE_MAX : HOME_MAX);
    const items = shown.map((p) => {
      const label = project ? time(p) : `<span class="u-from">${time(p)}<span>${PROJECTS[p.project]}</span></span>`;
      return `<li><a href="${address(p)}">${label}<strong>${p.title}</strong><span class="u-thumb">${image(p, "")}</span></a></li>`;
    }).join("");
    const all = mine.length > shown.length ? `All ${mine.length} updates` : "Read the updates in full";
    el.innerHTML = `<ol class="u-line">${items}</ol>`
      + `<p class="u-all"><a href="${root}updates/index.html${project ? `?project=${project}` : ""}">${all} →</a></p>`;
  }

  function article(p) {
    return `<article class="u-post" id="${p.id}" data-project="${p.project}">
      <header>${time(p)}<a href="${root}projects/${p.project}.html">${PROJECTS[p.project]}</a></header>
      <div>
        <h2><a href="#${p.id}">${p.title}</a></h2>
        <figure>${image(p, p.alt)}<figcaption>${p.caption}</figcaption></figure>
        <div class="u-text">${p.text.map((t) => `<p>${t}</p>`).join("")}</div>
      </div>
    </article>`;
  }

  function feed(el) {
    const filter = document.getElementById("updates-filter");
    el.innerHTML = posts.map(article).join("");
    const used = Object.keys(PROJECTS).filter((k) => posts.some((p) => p.project === k));
    filter.innerHTML = [["", "All"], ...used.map((k) => [k, PROJECTS[k]])]
      .map(([k, name]) => `<button type="button" data-project="${k}">${name}</button>`).join("");

    function show(project) {
      for (const post of el.children) post.hidden = Boolean(project) && post.dataset.project !== project;
      for (const b of filter.children) b.setAttribute("aria-pressed", String(b.dataset.project === project));
    }
    filter.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      show(b.dataset.project);
      const query = b.dataset.project ? `?project=${b.dataset.project}` : "";
      try { history.replaceState(null, "", location.pathname + query); } catch (_) { /* some browsers refuse this on file:// */ }
    });

    const asked = new URLSearchParams(location.search).get("project");
    show(used.includes(asked) ? asked : "");

    // The posts are drawn after the page loads, so the browser cannot find the #post-id by itself.
    function goToPost() {
      const post = location.hash && document.getElementById(location.hash.slice(1));
      if (!post || !el.contains(post)) return;
      if (post.hidden) show("");
      post.scrollIntoView({ behavior: "instant" });
    }
    window.addEventListener("hashchange", goToPost);
    goToPost();
  }

  document.querySelectorAll("[data-updates]").forEach(timeline);
  document.querySelectorAll("[data-last-update]").forEach((a) => {
    const newest = posts.find((p) => p.project === a.dataset.lastUpdate);
    if (newest) a.textContent = longDate(newest.date);
  });
  const el = document.getElementById("updates-feed");
  if (el) feed(el);
})();
