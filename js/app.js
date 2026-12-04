/* Netflix Catalog Explorer - PV251 project (Varsha Thakur, Falguni Borkar)
   One shared filter state; every view listens and redraws.
   Each view ignores the filter on its own dimension (cross-filtering), so it
   can still show the selected item next to the alternatives. */
{
const D = window.NETFLIX;
const CENT = window.CENTROIDS;
const Y0 = 2014, Y1 = 2021, YEARS = d3.range(Y0, Y1 + 1);
const COL = { movie: "#ee7fac", tv: "#e76624", other: "#6b6b72", extra: "#d9d9de", red: "#e50914" };

// --- genres: six featured hues (validated for colour-vision deficiency on the dark surface) ---
const GEN = D.genres;                       // ordered by frequency, "Other" last
const OTHER = GEN.indexOf("Other");
const FEAT = [0, 1, 2, 3, 4, 5];            // International, Drama, Comedy, Documentary, Kids & Family, Action & Adventure
const FEAT_COL = ["#338ced", "#d28e05", "#00a888", "#eb6263", "#9887ef", "#0aac23"];
const gColor = g => FEAT.includes(g) ? FEAT_COL[FEAT.indexOf(g)] : COL.other;

const RATING_GROUPS = {
  kids:   { label: "Kids", list: ["TV-Y", "TV-Y7", "TV-Y7-FV", "G", "TV-G"] },
  teens:  { label: "Teens", list: ["PG", "TV-PG", "PG-13", "TV-14"] },
  adults: { label: "Adults", list: ["R", "TV-MA", "NC-17"] },
  nr:     { label: "Not rated", list: ["NR", "UR"] },
};

// --- decode rows ---
const ROWS = D.rows.map((a, i) => {
  const added = a[4];
  return {
    i, title: String(a[0]), type: a[1], c: a[2], g: a[3], added,
    year: Math.max(Y0, Math.min(Y1, Math.floor(added))),
    release: a[5], rating: D.ratings[a[6]], min: a[7], seasons: a[8],
    director: a[9], desc: a[10], cats: a[11],
    lag: Math.max(0, Math.floor(added) - a[5]),
    jit: ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1,   // stable jitter
  };
});

// --- state ---
const S = { type: "all", country: null, genre: null, rating: "all", d0: 0, d1: 240, y0: Y0, y1: Y1,
            aMode: "share", hoverCountry: null, pick: null, playing: null };
const DUR_MAX = 240;

function ratingOk(r) {
  if (S.rating === "all") return true;
  if (S.rating.startsWith("g:")) return RATING_GROUPS[S.rating.slice(2)].list.includes(r.rating);
  return r.rating === S.rating.slice(2);
}
function pass(r, skip = {}) {
  if (!skip.type && S.type !== "all" && r.type !== +S.type) return false;
  if (!skip.country && S.country !== null && !r.c.includes(S.country)) return false;
  if (!skip.genre && S.genre !== null && !r.g.includes(S.genre)) return false;
  if (!skip.rating && !ratingOk(r)) return false;
  if (!skip.dur && r.type === 0 && (S.d0 > 0 || S.d1 < DUR_MAX)) {
    if (r.min == null || r.min < S.d0 || (S.d1 < DUR_MAX && r.min > S.d1)) return false;
  }
  if (!skip.year && (r.year < S.y0 || r.year > S.y1)) return false;
  return true;
}
const durActive = () => S.d0 > 0 || S.d1 < DUR_MAX;

// --- helpers ---
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = d3.format(",");
const pct = v => (v * 100 < 1 && v > 0 ? "<1" : Math.round(v * 100)) + "%";
const tip = $("tip");
function showTip(html, ev) {
  tip.innerHTML = html; tip.classList.add("on");
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
  if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
  tip.style.left = x + "px"; tip.style.top = y + "px";
}
const hideTip = () => tip.classList.remove("on");
function size(el) { return [el.clientWidth, el.clientHeight]; }
function svgIn(el) {
  el.innerHTML = "";
  const [W, H] = size(el);
  return [d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`), W, H];
}
function emptyMsg(svg, W, H, msg = "No titles match these filters") {
  svg.append("text").attr("x", W / 2).attr("y", H / 2).attr("text-anchor", "middle").attr("class", "lab soft").text(msg);
}

// ===================== controls =====================
function buildControls() {
  // country select: alphabetical, with counts
  const cCount = new Map();
  ROWS.forEach(r => r.c.forEach(c => cCount.set(c, (cCount.get(c) || 0) + 1)));
  $("f-country").innerHTML = `<option value="">All countries</option>` +
    D.countries.map((c, i) => [c, i]).filter(([, i]) => cCount.get(i))
      .map(([c, i]) => `<option value="${i}">${esc(c)} (${cCount.get(i)})</option>`).join("");
  $("f-genre").innerHTML = `<option value="">All genres</option>` +
    GEN.map((g, i) => [g, i]).filter(([, i]) => i !== OTHER)
      .map(([g, i]) => `<option value="${i}">${esc(g)}</option>`).join("");
  $("f-rating").innerHTML = `<option value="all">All ratings</option><optgroup label="Audience">` +
    Object.entries(RATING_GROUPS).map(([k, v]) => `<option value="g:${k}">${v.label}</option>`).join("") +
    `</optgroup><optgroup label="Rating">` +
    D.ratings.filter(r => r !== "UR").map(r => `<option value="r:${r}">${r}</option>`).join("") + `</optgroup>`;
  // titles for search (sorted, unique)
  const names = [...new Set(ROWS.map(r => r.title))].sort((a, b) => a.localeCompare(b));
  $("titles").innerHTML = names.map(n => `<option value="${esc(n)}"></option>`).join("");

  document.querySelectorAll("#f-type button").forEach(b => b.onclick = () => { S.type = b.dataset.v; update(); });
  document.querySelectorAll("#a-mode button").forEach(b => b.onclick = () => { S.aMode = b.dataset.v; update(); });
  $("f-country").onchange = e => { S.country = e.target.value === "" ? null : +e.target.value; update(); };
  $("f-genre").onchange = e => { S.genre = e.target.value === "" ? null : +e.target.value; update(); };
  $("f-rating").onchange = e => { S.rating = e.target.value; update(); };

  for (const id of ["dur-a", "dur-b", "yr-a", "yr-b"]) {
    const box = $(id).parentNode;
    if (!box.querySelector(".fill")) box.insertAdjacentHTML("afterbegin", `<div class="fill"></div>`);
  }
  const durIn = () => {
    let a = +$("dur-a").value, b = +$("dur-b").value; if (a > b) [a, b] = [b, a];
    S.d0 = a; S.d1 = b; update();
  };
  $("dur-a").oninput = durIn; $("dur-b").oninput = durIn;
  const yrIn = () => {
    stopPlay();
    let a = +$("yr-a").value, b = +$("yr-b").value; if (a > b) [a, b] = [b, a];
    S.y0 = a; S.y1 = b; update();
  };
  $("yr-a").oninput = yrIn; $("yr-b").oninput = yrIn;

  $("play").onclick = () => S.playing ? stopPlay() : startPlay();
  $("reset").onclick = () => {
    stopPlay();
    Object.assign(S, { type: "all", country: null, genre: null, rating: "all", d0: 0, d1: DUR_MAX, y0: Y0, y1: Y1, pick: null });
    $("search").value = ""; closeDrawer(); update();
  };
  $("search").onchange = e => {
    const v = e.target.value.trim().toLowerCase();
    const r = ROWS.find(r => r.title.toLowerCase() === v) || ROWS.find(r => r.title.toLowerCase().startsWith(v));
    if (r) openDrawer(r);
  };
  $("drawer-x").onclick = closeDrawer;
  addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });
}

function syncControls() {
  document.querySelectorAll("#f-type button").forEach(b => b.classList.toggle("on", b.dataset.v === String(S.type)));
  document.querySelectorAll("#a-mode button").forEach(b => b.classList.toggle("on", b.dataset.v === S.aMode));
  $("f-country").value = S.country === null ? "" : S.country;
  $("f-genre").value = S.genre === null ? "" : S.genre;
  $("f-rating").value = S.rating;
  $("dur-a").value = S.d0; $("dur-b").value = S.d1;
  $("yr-a").value = S.y0; $("yr-b").value = S.y1;
  $("dur-label").textContent = durActive() ? `${S.d0}–${S.d1 >= DUR_MAX ? "240+" : S.d1} min` : "any";
  $("year-label").textContent = S.y0 === S.y1 ? `${S.y0}` : `${S.y0 === Y0 ? "≤" + Y0 : S.y0} – ${S.y1}`;
  const fill = (a, b, lo, hi) => { const box = $(a).parentNode.querySelector(".fill");
    const p = v => (v - lo) / (hi - lo) * 100;
    box.style.left = p(+$(a).value < +$(b).value ? +$(a).value : +$(b).value) + "%";
    box.style.width = Math.abs(p(+$(b).value) - p(+$(a).value)) + "%"; };
  fill("dur-a", "dur-b", 0, DUR_MAX); fill("yr-a", "yr-b", Y0, Y1);

  // chips
  const chips = [];
  if (S.type !== "all") chips.push(["type", S.type === "0" ? "Movies" : "TV shows"]);
  if (S.country !== null) chips.push(["country", D.countries[S.country]]);
  if (S.genre !== null) chips.push(["genre", GEN[S.genre]]);
  if (S.rating !== "all") chips.push(["rating", S.rating.startsWith("g:") ? RATING_GROUPS[S.rating.slice(2)].label : S.rating.slice(2)]);
  if (durActive()) chips.push(["dur", "Movies " + $("dur-label").textContent]);
  if (S.y0 !== Y0 || S.y1 !== Y1) chips.push(["year", "Added " + $("year-label").textContent]);
  $("chips").innerHTML = chips.map(([k, l]) => `<span class="chip">${esc(l)}<button data-k="${k}" aria-label="Remove ${esc(l)}">×</button></span>`).join("");
  $("chips").querySelectorAll("button").forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    if (k === "type") S.type = "all"; if (k === "country") S.country = null; if (k === "genre") S.genre = null;
    if (k === "rating") S.rating = "all"; if (k === "dur") { S.d0 = 0; S.d1 = DUR_MAX; }
    if (k === "year") { stopPlay(); S.y0 = Y0; S.y1 = Y1; }
    update();
  });
}

// ===================== timeline play =====================
function startPlay() {
  S.y0 = Y0; S.y1 = S.y1 >= Y1 ? Y0 : S.y1;
  $("play").classList.add("on"); $("play-icon").setAttribute("d", "M6 5h4v14H6zM14 5h4v14h-4z");
  update();
  S.playing = setInterval(() => {
    if (S.y1 >= Y1) return stopPlay();
    S.y1++; update();
  }, 1100);
}
function stopPlay() {
  if (S.playing) clearInterval(S.playing);
  S.playing = null; $("play").classList.remove("on"); $("play-icon").setAttribute("d", "M8 5v14l11-7z");
}

// ===================== KPIs =====================
function drawKpis() {
  const rows = ROWS.filter(r => pass(r));
  const n = rows.length;
  const cs = new Set(); rows.forEach(r => r.c.forEach(c => cs.add(c)));
  $("k-titles").textContent = fmt(n);
  $("k-movies").textContent = n ? pct(rows.filter(r => r.type === 0).length / n) : "–";
  $("k-countries").textContent = fmt(cs.size);
  const med = d3.median(rows, r => r.lag);
  $("k-wait").textContent = n ? (med < 1 ? "< 1 yr" : med + (med === 1 ? " yr" : " yrs")) : "–";
}

// ===================== A · movies vs TV over time (T1) =====================
function drawA() {
  const el = $("vA"), [svg, W, H] = svgIn(el);
  const m = { l: 44, r: 70, t: 10, b: 26 };
  const rows = ROWS.filter(r => pass(r, { type: true, year: true }));
  if (!rows.length) return emptyMsg(svg, W, H);
  const data = YEARS.map(y => ({ y, m: 0, t: 0 }));
  rows.forEach(r => data[r.year - Y0][r.type ? "t" : "m"]++);
  data.forEach(d => { d.n = d.m + d.t; });
  const share = S.aMode === "share";
  const x = d3.scaleLinear([Y0, Y1], [m.l, W - m.r]);
  const yMax = share ? 1 : d3.max(data, d => d.n) || 1;
  const y = d3.scaleLinear([0, yMax], [H - m.b, m.t]).nice();
  const val = (d, k) => share ? (d.n ? d[k] / d.n : 0) : d[k];

  svg.append("g").attr("class", "gridl").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)).tickFormat(""));
  const ok = d => !share || d.n > 0;
  const area = d3.area().defined(ok).x(d => x(d.y)).curve(d3.curveMonotoneX);
  const movieA = area.y0(y(0)).y1(d => y(val(d, "m")));
  const mPath = movieA(data);
  const tvA = d3.area().defined(ok).x(d => x(d.y)).curve(d3.curveMonotoneX).y0(d => y(val(d, "m")) - 1).y1(d => y(val(d, "m") + val(d, "t")));
  const dimM = S.type === "1", dimT = S.type === "0";
  svg.append("path").attr("d", tvA(data)).attr("fill", COL.tv).attr("opacity", dimT ? .25 : .95);
  svg.append("path").attr("d", mPath).attr("fill", COL.movie).attr("opacity", dimM ? .25 : .95);

  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).ticks(W < 420 ? 4 : 8).tickFormat(d => d === Y0 ? "≤" + Y0 : d));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(4).tickFormat(share ? d3.format(".0%") : d3.format("~s")));

  // direct labels at the right edge
  const last = [...data].reverse().find(d => d.n > 0);
  const ym = y(val(last, "m") / 2), yt = y(val(last, "m") + val(last, "t") / 2);
  if (last.m) svg.append("text").attr("class", "lab").attr("x", W - m.r + 6).attr("y", ym + 4).text("Movies");
  if (last.t) svg.append("text").attr("class", "lab").attr("x", W - m.r + 6).attr("y", last.m ? Math.min(yt + 4, ym - 14) : yt + 4).text("TV shows");

  // dim the years outside the filter
  const shade = (a, b) => svg.append("rect").attr("x", x(a)).attr("width", Math.max(0, x(b) - x(a)))
    .attr("y", m.t).attr("height", H - m.t - m.b).attr("fill", "#0e0e10").attr("opacity", .65).attr("pointer-events", "none");
  if (S.y0 > Y0) shade(Y0, S.y0 - .5);
  if (S.y1 < Y1) shade(S.y1 + .5, Y1);
  if (S.playing) svg.append("line").attr("x1", x(S.y1)).attr("x2", x(S.y1)).attr("y1", m.t - 4).attr("y2", H - m.b)
    .attr("stroke", "#fff").attr("stroke-dasharray", "4 3").attr("stroke-width", 1.5);

  // brush to filter years
  const brush = d3.brushX().extent([[m.l, m.t], [W - m.r, H - m.b]])
    .on("end", ev => {
      if (!ev.sourceEvent) return;
      if (!ev.selection) { stopPlay(); S.y0 = Y0; S.y1 = Y1; return update(); }
      let [a, b] = ev.selection.map(v => Math.round(x.invert(v)));
      if (a === b) { b = Math.min(Y1, a); }
      stopPlay(); S.y0 = a; S.y1 = b; update();
    });
  const bg = svg.append("g").call(brush);
  bg.selectAll(".selection").attr("fill", "#fff").attr("fill-opacity", .06).attr("stroke", "none");

  // crosshair tooltip
  const cross = svg.append("line").attr("y1", m.t).attr("y2", H - m.b).attr("stroke", "#fff").attr("stroke-width", 1).attr("opacity", 0).attr("pointer-events", "none");
  svg.on("pointermove", ev => {
    const [px] = d3.pointer(ev, svg.node());
    const yr = Math.max(Y0, Math.min(Y1, Math.round(x.invert(px)))), d = data[yr - Y0];
    cross.attr("x1", x(yr)).attr("x2", x(yr)).attr("opacity", .7);
    showTip(`<h4>Added in ${yr === Y0 ? Y0 + " or earlier" : yr}${yr === Y1 ? " (until Sept)" : ""}</h4>
      <div class="r"><b><i class="sw movie"></i>Movies</b><span>${fmt(d.m)} · ${d.n ? pct(d.m / d.n) : "–"}</span></div>
      <div class="r"><b><i class="sw tv"></i>TV shows</b><span>${fmt(d.t)} · ${d.n ? pct(d.t / d.n) : "–"}</span></div>`, ev);
  }).on("pointerleave", () => { cross.attr("opacity", 0); hideTip(); });
}

// ===================== B · map + top countries + genre mix (T2) =====================
let WORLD = null;
// tiny TopoJSON -> GeoJSON decoder (enough for the land outline; avoids an extra library)
function topoToGeo(topo, obj) {
  const tf = topo.transform;
  const arcs = topo.arcs.map(arc => {
    let x = 0, y = 0;
    return arc.map(p => { if (tf) { x += p[0]; y += p[1]; return [x * tf.scale[0] + tf.translate[0], y * tf.scale[1] + tf.translate[1]]; } return p; });
  });
  const ring = ids => { const pts = []; ids.forEach((i, k) => {
    const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
    pts.push(...(k ? a.slice(1) : a)); }); return pts; };
  const geom = g => g.type === "Polygon" ? { type: "Polygon", coordinates: g.arcs.map(ring) }
    : g.type === "MultiPolygon" ? { type: "MultiPolygon", coordinates: g.arcs.map(p => p.map(ring)) } : null;
  return { type: "FeatureCollection", features: obj.geometries.map(g => ({ type: "Feature", properties: {}, geometry: geom(g) })).filter(f => f.geometry) };
}
function loadWorld() {
  try { if (window.WORLD_TOPO) { WORLD = topoToGeo(WORLD_TOPO, WORLD_TOPO.objects.land); drawB(); } }
  catch (e) { console.warn("World outline unavailable, showing bubbles on the graticule only.", e); }
}

function countryCounts() {
  const rows = ROWS.filter(r => pass(r, { country: true }));
  const cnt = new Map();
  rows.forEach(r => r.c.forEach(c => cnt.set(c, (cnt.get(c) || 0) + 1)));
  return [rows, cnt];
}
function drawB() {
  const el = $("vB"); const [W, H] = size(el);
  let svg = d3.select(el).select("svg");
  if (svg.empty() || +svg.attr("data-w") !== W || +svg.attr("data-h") !== H || (WORLD && !svg.attr("data-world"))) {
    el.innerHTML = "";
    svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("data-w", W).attr("data-h", H).attr("data-world", WORLD ? 1 : null);
    const proj = d3.geoNaturalEarth1().fitExtent([[4, 4], [W - 4, H - 4]], { type: "Sphere" });
    el._proj = proj;
    const path = d3.geoPath(proj);
    svg.append("path").attr("class", "sphere").attr("d", path({ type: "Sphere" }));
    svg.append("path").attr("class", "grat").attr("d", path(d3.geoGraticule10()));
    if (WORLD) svg.append("path").attr("class", "land").attr("d", path(WORLD));
    svg.append("g").attr("class", "bubs");
    svg.on("click", ev => { if (ev.target.tagName !== "circle" && S.country !== null) { S.country = null; update(); } });
  }
  const proj = el._proj;
  const [, cnt] = countryCounts();
  const max = d3.max(cnt.values()) || 1;
  const rS = d3.scaleSqrt([0, max], [0, Math.max(14, Math.min(W, H * 1.9) / 18)]);
  const data = [...cnt].filter(([c]) => CENT[D.countries[c]]).sort((a, b) => b[1] - a[1]);
  svg.select(".bubs").selectAll("circle").data(data, d => d[0])
    .join(
      enter => enter.append("circle").attr("class", "bub").attr("r", 0)
        .attr("cx", d => proj(CENT[D.countries[d[0]]])[0]).attr("cy", d => proj(CENT[D.countries[d[0]]])[1]),
      upd => upd, exit => exit.transition().duration(400).attr("r", 0).remove())
    .classed("sel", d => d[0] === S.country)
    .classed("dim", d => S.country !== null && d[0] !== S.country)
    .on("pointermove", (ev, d) => {
      showTip(`<h4>${esc(D.countries[d[0]])}</h4><div class="r"><span>Titles</span><b>${fmt(d[1])}</b></div><div class="r"><span>Click to</span><b>${d[0] === S.country ? "clear filter" : "filter"}</b></div>`, ev);
      if (S.hoverCountry !== d[0]) { S.hoverCountry = d[0]; drawMix(); }
    })
    .on("pointerleave", () => { hideTip(); S.hoverCountry = null; drawMix(); })
    .on("click", (ev, d) => { ev.stopPropagation(); S.country = S.country === d[0] ? null : d[0]; update(); })
    .order()
    .transition().duration(S.playing ? 900 : 450)
    .attr("r", d => Math.max(2, rS(d[1])));

  // top countries
  const top = data.slice(0, 8);
  if (S.country !== null && !top.find(d => d[0] === S.country) && cnt.get(S.country)) top.push([S.country, cnt.get(S.country)]);
  const tmax = top.length ? top[0][1] : 1;
  const bars = d3.select("#vBbars").selectAll(".row").data(top, d => d[0])
    .join(enter => {
      const r = enter.append("div").attr("class", "row");
      r.append("span").attr("class", "name"); r.append("div").attr("class", "track").append("div").attr("class", "bar").style("width", "0%");
      r.append("span").attr("class", "v"); return r;
    });
  bars.order().classed("sel", d => d[0] === S.country)
    .on("click", (ev, d) => { S.country = S.country === d[0] ? null : d[0]; update(); })
    .on("pointerenter", (ev, d) => { S.hoverCountry = d[0]; drawMix(); })
    .on("pointerleave", () => { S.hoverCountry = null; drawMix(); });
  bars.select(".name").text(d => D.countries[d[0]]);
  bars.select(".v").text(d => fmt(d[1]));
  bars.select(".bar").transition().duration(450).style("width", d => (d[1] / tmax * 100) + "%");
  if (!top.length) $("vBbars").innerHTML = `<p class="hint" style="margin:0">No titles match.</p>`;
  drawMix();
}
function drawMix() {
  const c = S.hoverCountry ?? S.country;
  const rows = ROWS.filter(r => pass(r, { country: true, genre: true }) && (c === null || c === undefined || r.c.includes(c)));
  $("mix-title").textContent = "Genre mix · " + (c === null || c === undefined ? "all countries" : D.countries[c]);
  const n = rows.length;
  const cnt = GEN.map(() => 0);
  rows.forEach(r => r.g.forEach(g => cnt[g]++));
  const list = cnt.map((v, g) => [g, v]).filter(([g, v]) => g !== OTHER && v > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
  $("vBmix").innerHTML = n ? list.map(([g, v]) => `<div class="row"><span class="name">${esc(GEN[g])}</span>
      <div><div class="bar" style="width:${v / n * 100}%;background:${gColor(g)}"></div></div><span class="v">${pct(v / n)}</span></div>`).join("")
    : `<p class="hint" style="margin:0">No titles match.</p>`;
}

// ===================== C · genre lean by type (T3) =====================
function drawC() {
  const rows = ROWS.filter(r => pass(r, { type: true, genre: true }));
  const nm = rows.filter(r => r.type === 0).length, nt = rows.length - nm;
  const cm = GEN.map(() => 0), ct = GEN.map(() => 0);
  rows.forEach(r => r.g.forEach(g => (r.type ? ct : cm)[g]++));
  let data = GEN.map((name, g) => ({ g, name, pm: nm ? cm[g] / nm : 0, pt: nt ? ct[g] / nt : 0 }))
    .filter(d => d.g !== OTHER && d.pm + d.pt > 0)
    .sort((a, b) => (b.pm + b.pt) - (a.pm + a.pt)).slice(0, 12);
  if (S.genre !== null && !data.find(d => d.g === S.genre)) {
    const g = S.genre; if (cm[g] + ct[g]) data.push({ g, name: GEN[g], pm: nm ? cm[g] / nm : 0, pt: nt ? ct[g] / nt : 0 });
  }
  const box = d3.select("#vC");
  if (!rows.length) { box.html(`<p class="hint" style="text-align:center">No titles match these filters</p>`); return; }
  box.selectAll("p").remove();
  const rowsSel = box.selectAll(".row").data(data, d => d.g).join(enter => {
    const r = enter.append("div").attr("class", "row").attr("tabindex", 0);
    const nmEl = r.append("span").attr("class", "name");
    nmEl.append("i").attr("class", "gdot"); nmEl.append("span");
    const t = r.append("div").attr("class", "track");
    t.append("div").attr("class", "m"); t.append("div").attr("class", "t"); t.append("div").attr("class", "mid");
    r.append("span").attr("class", "v"); return r;
  });
  rowsSel.order()
    .classed("sel", d => d.g === S.genre).classed("dim", d => S.genre !== null && d.g !== S.genre)
    .on("click", (ev, d) => { S.genre = S.genre === d.g ? null : d.g; update(); })
    .on("keydown", (ev, d) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); S.genre = S.genre === d.g ? null : d.g; update(); } })
    .on("pointermove", (ev, d) => showTip(`<h4>${esc(d.name)}</h4>
      <div class="r"><b><i class="sw movie"></i>of movies</b><span>${pct(d.pm)} (${fmt(cm[d.g])})</span></div>
      <div class="r"><b><i class="sw tv"></i>of TV shows</b><span>${pct(d.pt)} (${fmt(ct[d.g])})</span></div>
      <div class="r"><span>Leans</span><b>${Math.abs(d.pm - d.pt) < .02 ? "balanced" : d.pm > d.pt ? "movies" : "TV shows"}</b></div>`, ev))
    .on("pointerleave", hideTip);
  rowsSel.select(".gdot").style("background", d => gColor(d.g));
  rowsSel.select(".name span").text(d => d.name);
  const lean = d => d.pm + d.pt ? d.pm / (d.pm + d.pt) : .5;
  rowsSel.select(".m").style("flex", d => `0 0 calc(${lean(d) * 100}% - 1px)`);
  rowsSel.select(".t").style("flex", d => `1 1 auto`);
  rowsSel.select(".v").html(d => `<b>${pct(d.pm)}</b> · <u>${pct(d.pt)}</u>`);
}

// ===================== D · movie duration violins (T4) =====================
function kde(values, grid, bw) {
  return grid.map(v => {
    let s = 0;
    for (const x of values) { const u = (v - x) / bw; if (u > -1 && u < 1) s += .75 * (1 - u * u); }
    return [v, s / (values.length * bw)];
  });
}
function drawD() {
  const el = $("vD"), [svg, W, H] = svgIn(el);
  const m = { l: 44, r: 10, t: 22, b: 40 };
  const rows = ROWS.filter(r => r.type === 0 && r.min != null && pass(r, { type: true, genre: true, dur: true }));
  if (S.type === "1") return emptyMsg(svg, W, H, "Movie length applies to movies only. Switch type to All or Movies.");
  if (rows.length < 3) return emptyMsg(svg, W, H);
  const cnt = GEN.map(() => []);
  rows.forEach(r => r.g.forEach(g => cnt[g].push(Math.min(r.min, DUR_MAX))));
  const k = W < 460 ? 5 : 8;
  let gs = cnt.map((v, g) => [g, v]).filter(([g, v]) => g !== OTHER && v.length >= 5).sort((a, b) => b[1].length - a[1].length).slice(0, k);
  if (S.genre !== null && !gs.find(d => d[0] === S.genre) && cnt[S.genre].length >= 2) gs[gs.length - 1] = [S.genre, cnt[S.genre]];
  if (!gs.length) return emptyMsg(svg, W, H, "Too few movies to draw a distribution");
  const x = d3.scaleBand(gs.map(d => d[0]), [m.l, W - m.r]).padding(.12);
  const y = d3.scaleLinear([0, DUR_MAX], [H - m.b, m.t]);
  svg.append("g").attr("class", "gridl").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).tickValues([30, 60, 90, 120, 150, 180, 210]).tickSize(-(W - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).tickValues([0, 60, 90, 120, 180, 240]).tickFormat(d => d === 240 ? "240+" : d));
  svg.append("text").attr("class", "lab soft").attr("x", 6).attr("y", 11).attr("font-size", 11).text("minutes");
  if (durActive()) svg.append("rect").attr("x", m.l).attr("width", W - m.l - m.r).attr("y", y(S.d1)).attr("height", y(S.d0) - y(S.d1))
    .attr("fill", COL.red).attr("opacity", .08).attr("stroke", COL.red).attr("stroke-opacity", .5).attr("stroke-dasharray", "3 3");

  const grid = d3.range(0, DUR_MAX + 1, 3);
  const dens = gs.map(([g, v]) => [g, v, kde(v, grid, 9)]);
  const dmax = d3.max(dens, d => d3.max(d[2], p => p[1]));
  const wS = d3.scaleLinear([0, dmax], [0, x.bandwidth() / 2]);
  dens.forEach(([g, v, dn]) => {
    const cx = x(g) + x.bandwidth() / 2, c = gColor(g) === COL.other ? "#b9b9c0" : gColor(g);
    const dim = S.genre !== null && S.genre !== g;
    const gEl = svg.append("g").attr("opacity", dim ? .28 : 1).style("cursor", "pointer");
    const ar = d3.area().y(p => y(p[0])).x0(p => cx - wS(p[1])).x1(p => cx + wS(p[1])).curve(d3.curveBasis);
    gEl.append("path").attr("d", ar(dn.filter(p => p[1] > dmax * .012))).attr("fill", c).attr("fill-opacity", S.genre === g ? .55 : .3).attr("stroke", c).attr("stroke-width", 1.5);
    const s = v.slice().sort(d3.ascending);
    const q1 = d3.quantileSorted(s, .25), md = d3.quantileSorted(s, .5), q3 = d3.quantileSorted(s, .75);
    gEl.append("line").attr("x1", cx).attr("x2", cx).attr("y1", y(q1)).attr("y2", y(q3)).attr("stroke", "#fff").attr("stroke-width", 3).attr("stroke-linecap", "round").attr("opacity", .85);
    gEl.append("circle").attr("cx", cx).attr("cy", y(md)).attr("r", 4.5).attr("fill", "#fff").attr("stroke", "#18181b").attr("stroke-width", 2);
    gEl.append("rect").attr("x", x(g)).attr("width", x.bandwidth()).attr("y", m.t).attr("height", H - m.t - m.b).attr("fill", "transparent")
      .on("pointermove", ev => showTip(`<h4>${esc(GEN[g])} movies</h4>
        <div class="r"><span>Movies</span><b>${fmt(v.length)}</b></div>
        <div class="r"><span>Median</span><b>${Math.round(md)} min</b></div>
        <div class="r"><span>Middle 50%</span><b>${Math.round(q1)}–${Math.round(q3)} min</b></div>`, ev))
      .on("pointerleave", hideTip)
      .on("click", () => { S.genre = S.genre === g ? null : g; update(); });
    const short = { "International": "Intern'l", "Documentary": "Docs", "Kids & Family": "Kids", "Action & Adventure": "Action", "Thriller & Mystery": "Thriller", "Stand-Up & Talk": "Stand-up", "Sci-Fi & Fantasy": "Sci-Fi" };
    const name = x.bandwidth() < 74 ? (short[GEN[g]] || GEN[g]) : GEN[g];
    svg.append("text").attr("class", "lab soft").attr("x", cx).attr("y", H - m.b + 16).attr("text-anchor", "middle").attr("font-size", 11.5).text(name);
    svg.append("text").attr("class", "lab soft").attr("x", cx).attr("y", H - m.b + 30).attr("text-anchor", "middle").attr("font-size", 10.5).attr("fill", "#77767c").text("n=" + fmt(v.length));
  });
}

// ===================== E · genre composition over time (T6) =====================
function drawE() {
  const el = $("vE"), [svg, W, H] = svgIn(el);
  const m = { l: 44, r: 92, t: 8, b: 26 };
  const rows = ROWS.filter(r => pass(r, { genre: true, year: true }));
  const extra = S.genre !== null && !FEAT.includes(S.genre) ? S.genre : null;
  const keys = [...FEAT, ...(extra !== null ? [extra] : []), "o"];
  const kName = k => k === "o" ? "Others" : GEN[k];
  const kCol = k => k === "o" ? COL.other : k === extra ? COL.extra : gColor(k);
  // legend
  $("legE").innerHTML = keys.map(k => `<span class="lg${S.genre !== null && S.genre !== k ? " dim" : ""}" data-k="${k}"><i class="sw" style="background:${kCol(k)}"></i>${esc(kName(k))}</span>`).join("");
  $("legE").querySelectorAll(".lg").forEach(s => s.onclick = () => { const k = s.dataset.k; if (k === "o") return; S.genre = S.genre === +k ? null : +k; update(); });
  if (!rows.length) return emptyMsg(svg, W, H);
  const data = YEARS.map(y => { const o = { y, n: 0 }; keys.forEach(k => o[k] = 0); return o; });
  rows.forEach(r => {
    const d = data[r.year - Y0]; let other = false;
    r.g.forEach(g => { if (keys.includes(g)) { d[g]++; d.n++; } else other = true; });
    if (other) { d.o++; d.n++; }
  });
  data.forEach(d => keys.forEach(k => d[k] = d.n ? d[k] / d.n : 0));
  const lastYear = [...data].reverse().find(d => d.n > 0);
  const stack = d3.stack().keys(keys)(data);
  const x = d3.scaleLinear([Y0, Y1], [m.l, W - m.r]);
  const y = d3.scaleLinear([0, 1], [H - m.b, m.t]);
  const ar = d3.area().defined(d => d.data.n > 0).x(d => x(d.data.y)).y0(d => y(d[0])).y1(d => y(d[1]) + (d[1] < 1 ? 1 : 0)).curve(d3.curveMonotoneX);
  svg.append("g").selectAll("path").data(stack).join("path")
    .attr("d", ar).attr("fill", s => kCol(s.key)).attr("stroke", "#18181b").attr("stroke-width", 1.2)
    .attr("opacity", s => S.genre === null || S.genre === s.key ? .95 : .22)
    .style("cursor", s => s.key === "o" ? "default" : "pointer")
    .on("click", (ev, s) => { if (s.key === "o") return; S.genre = S.genre === s.key ? null : s.key; update(); })
    .on("pointermove", (ev, s) => {
      const [px] = d3.pointer(ev, svg.node());
      const yr = Math.max(Y0, Math.min(Y1, Math.round(x.invert(px)))), d = data[yr - Y0];
      showTip(`<h4>${esc(kName(s.key))} · ${yr === Y0 ? "≤" + Y0 : yr}</h4><div class="r"><span>Share of genre tags</span><b>${pct(d[s.key])}</b></div>
        <div class="r"><span>Change since ${Y0}</span><b>${d3.format("+.0f")((d[s.key] - data[0][s.key]) * 100)} pts</b></div>`, ev);
    }).on("pointerleave", hideTip);
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).ticks(W < 420 ? 4 : 8).tickFormat(d => d === Y0 ? "≤" + Y0 : d));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(d3.format(".0%")));
  // direct labels where the band is thick enough
  stack.forEach(s => {
    const p = s[lastYear.y - Y0], h = y(p[0]) - y(p[1]);
    if (h > 13) svg.append("text").attr("class", "lab").attr("x", W - m.r + 6).attr("y", (y(p[0]) + y(p[1])) / 2 + 4)
      .attr("font-size", 11).attr("opacity", S.genre === null || S.genre === s.key ? 1 : .4).text(kName(s.key).replace(" & Adventure", " & Adv."));
  });
  const shade = (a, b) => svg.append("rect").attr("x", x(a)).attr("width", Math.max(0, x(b) - x(a))).attr("y", m.t).attr("height", H - m.t - m.b)
    .attr("fill", "#0e0e10").attr("opacity", .65).attr("pointer-events", "none");
  if (S.y0 > Y0) shade(Y0, S.y0 - .5);
  if (S.y1 < Y1) shade(S.y1 + .5, Y1);
}

// ===================== F · release-to-Netflix scatter (T5) =====================
function drawF() {
  const el = $("vF"); el.innerHTML = "";
  const [W, H] = size(el), dpr = devicePixelRatio || 1;
  const m = { l: 44, r: 12, t: 10, b: 26 };
  const canvas = d3.select(el).append("canvas").attr("width", W * dpr).attr("height", H * dpr).node();
  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`);
  const rows = ROWS.filter(r => pass(r, { year: true }));
  if (!rows.length) return emptyMsg(svg, W, H);
  const x = d3.scaleLinear([Y0, Y1 + 1], [m.l, W - m.r]);
  const maxLag = Math.max(10, d3.max(rows, r => r.lag));
  const y = d3.scaleSymlog([0, maxLag + 1], [H - m.b, m.t]).constant(1);
  svg.append("g").attr("class", "gridl").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).tickValues([1, 2, 5, 10, 25, 50].filter(v => v <= maxLag)).tickSize(-(W - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).tickValues(YEARS.filter(v => W > 420 || v % 2 === 0)).tickFormat(d => d === Y0 ? "≤" + Y0 : d));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).tickValues([0, 1, 2, 5, 10, 25, 50, 75].filter(v => v <= maxLag)).tickFormat(d => d + (d === 0 ? "" : "y")));
  svg.append("text").attr("class", "lab soft").attr("x", m.l + 6).attr("y", m.t + 10).attr("font-size", 11).text("years after release");

  const ctx = canvas.getContext("2d"); ctx.scale(dpr, dpr);
  const pts = rows.map(r => {
    const px = x(r.year === Y0 && r.added < Y0 ? Y0 + r.jit * .9 : r.added);
    const py = y(Math.max(0, r.lag + (r.jit - .5) * .8 + .4));
    return { r, px, py, inY: r.year >= S.y0 && r.year <= S.y1 };
  });
  const rad = rows.length > 4000 ? 1.8 : rows.length > 800 ? 2.4 : 3.2;
  for (const p of pts) {
    ctx.globalAlpha = p.inY ? (rows.length > 4000 ? .45 : .7) : .07;
    ctx.fillStyle = p.r.type ? COL.tv : COL.movie;
    ctx.beginPath(); ctx.arc(p.px, p.py, rad, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // median wait per year and type
  [0, 1].forEach(t => {
    if (S.type !== "all" && +S.type !== t) return;
    const md = YEARS.map(yr => { const v = rows.filter(r => r.type === t && r.year === yr).map(r => r.lag); return v.length >= 5 ? [yr, d3.median(v)] : null; }).filter(Boolean);
    if (md.length < 2) return;
    const line = d3.line().x(d => x(d[0] + .5)).y(d => y(d[1] + .4)).curve(d3.curveMonotoneX);
    svg.append("path").attr("d", line(md)).attr("fill", "none").attr("stroke", "#18181b").attr("stroke-width", 5);
    svg.append("path").attr("d", line(md)).attr("fill", "none").attr("stroke", t ? "#ffb27a" : "#ffd1e2").attr("stroke-width", 2.5);
    svg.append("g").selectAll("circle").data(md).join("circle").attr("cx", d => x(d[0] + .5)).attr("cy", d => y(d[1] + .4)).attr("r", 3.5)
      .attr("fill", t ? "#ffb27a" : "#ffd1e2").attr("stroke", "#18181b").attr("stroke-width", 1.5);
  });
  if (S.pick) {
    const p = pts.find(p => p.r === S.pick);
    if (p) {
      svg.append("circle").attr("cx", p.px).attr("cy", p.py).attr("r", 9).attr("fill", "none").attr("stroke", "#fff").attr("stroke-width", 2.5);
      svg.append("text").attr("class", "lab").attr("x", Math.min(p.px + 12, W - 150)).attr("y", Math.max(p.py - 10, 20)).text(p.r.title.length > 28 ? p.r.title.slice(0, 27) + "…" : p.r.title);
    }
  }
  const qt = d3.quadtree(pts.filter(p => p.inY), p => p.px, p => p.py);
  const hov = svg.append("circle").attr("r", 6).attr("fill", "none").attr("stroke", "#fff").attr("stroke-width", 2).attr("opacity", 0);
  const near = ev => { const [mx, my] = d3.pointer(ev, svg.node()); return qt.find(mx, my, 10); };
  svg.style("cursor", "crosshair")
    .on("pointermove", ev => {
      const p = near(ev);
      if (!p) { hov.attr("opacity", 0); return hideTip(); }
      hov.attr("cx", p.px).attr("cy", p.py).attr("opacity", 1);
      const r = p.r;
      showTip(`<h4>${esc(r.title)}</h4><div class="r"><span>${r.type ? "TV show" : "Movie"} · released</span><b>${r.release}</b></div>
        <div class="r"><span>Added to Netflix</span><b>${Math.floor(r.added)}</b></div><div class="r"><span>Wait</span><b>${r.lag < 1 ? "same year" : r.lag + " yr"}</b></div>`, ev);
    })
    .on("pointerleave", () => { hov.attr("opacity", 0); hideTip(); })
    .on("click", ev => { const p = near(ev); if (p) openDrawer(p.r); });
}

// ===================== detail drawer =====================
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function openDrawer(r) {
  S.pick = r;
  const month = MONTHS[Math.min(11, Math.floor((r.added % 1) * 12))];
  const len = r.type ? (r.seasons ? `${r.seasons} season${r.seasons > 1 ? "s" : ""}` : "") : (r.min ? `${r.min} min` : "");
  $("drawer-body").innerHTML = `<h3>${esc(r.title)}</h3>
    <div class="meta"><i class="sw ${r.type ? "tv" : "movie"}"></i> ${r.type ? "TV show" : "Movie"} · ${r.release} · ${esc(r.rating)}${len ? " · " + len : ""}</div>
    <p>Added to Netflix in <b>${month} ${Math.floor(r.added)}</b>, ${r.lag < 1 ? "in its release year" : `<b>${r.lag} year${r.lag > 1 ? "s" : ""}</b> after release`}.</p>
    ${r.desc ? `<p>${esc(r.desc)}</p>` : ""}
    ${r.director ? `<p style="color:var(--ink2)">Directed by ${esc(r.director)}</p>` : ""}
    <p style="color:var(--ink2)">${r.c.length ? esc(r.c.map(c => D.countries[c]).join(", ")) : "Country unknown"}</p>
    <div class="tags">${r.cats.split(", ").map(c => `<span>${esc(c)}</span>`).join("")}</div>`;
  $("drawer").hidden = false;
  drawF();
}
function closeDrawer() { $("drawer").hidden = true; if (S.pick) { S.pick = null; drawF(); } }

// ===================== update loop =====================
function update() {
  syncControls(); drawKpis(); drawA(); drawB(); drawC(); drawD(); drawE(); drawF();
}
buildControls();
update();
loadWorld();
let rT; const ro = new ResizeObserver(() => { clearTimeout(rT); rT = setTimeout(update, 120); });
["vA", "vB", "vD", "vE", "vF"].forEach(id => ro.observe($(id)));
window.__S = S; // handy for debugging in the console
}
