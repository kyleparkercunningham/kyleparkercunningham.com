/* Wander: one moment at a time, and threads that lead on.
   The first half is pure (no DOM) so node can test it over every moment;
   the second half draws the page. Nothing here makes a network request
   except fetching ../world.json and the image URLs inside it. */
(function (root) {
  "use strict";

  /* ---------- pure: keys and hashes ---------- */

  // A moment key: "w:slug", "l:id", "t:talkid.n" (n is the 0-based paragraph).
  function kindOf(key) { return key.charAt(0) === "w" ? "work" : key.charAt(0) === "l" ? "line" : "talk"; }

  function splitTalk(rest) {
    var i = rest.lastIndexOf(".");
    if (i < 1) return null;
    var n = rest.slice(i + 1);
    if (!/^\d+$/.test(n)) return null;
    return { id: rest.slice(0, i), n: parseInt(n, 10) };
  }

  function keyToHash(key) {
    var c = key.charAt(0), rest = key.slice(2);
    if (c === "t") { var p = splitTalk(rest); return "#t=" + encodeURIComponent(p.id) + "." + p.n; }
    return "#" + c + "=" + encodeURIComponent(rest);
  }

  // Returns a valid key, or null when the hash names nothing in the world.
  function hashToKey(hash, ix) {
    var m = /^#?([wlt])=(.+)$/.exec(hash || "");
    if (!m) return null;
    var val;
    try { val = decodeURIComponent(m[2]); } catch (e) { return null; }
    var key = m[1] + ":" + val;
    return resolve(key, ix) ? key : null;
  }

  function resolve(key, ix) {
    if (typeof key !== "string" || key.length < 3 || key.charAt(1) !== ":") return null;
    var c = key.charAt(0), rest = key.slice(2);
    if (c === "w") return ix.work[rest] ? { kind: "work", work: ix.work[rest] } : null;
    if (c === "l") return ix.line[rest] ? { kind: "line", line: ix.line[rest] } : null;
    if (c === "t") {
      var p = splitTalk(rest); if (!p) return null;
      var t = ix.talk[p.id];
      if (!t || p.n < 0 || p.n >= t.paras.length) return null;
      return { kind: "talk", talk: t, n: p.n, para: t.paras[p.n] };
    }
    return null;
  }

  /* ---------- pure: index ---------- */

  function yearOfDate(d) { return d && /^\d{4}/.test(d) ? d.slice(0, 4) : ""; }
  function dayNum(d) { return d && d.length === 10 ? Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5 : null; }
  function push(map, k, v) { if (k === "" || k == null) return; (map[k] || (map[k] = [])).push(v); }
  function hexRgb(h) {
    var m = /^#?([0-9a-f]{6})$/i.exec(h || ""); if (!m) return null;
    var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }

  function buildIndex(world) {
    var ix = {
      world: world, work: {}, line: {}, talk: {},
      all: [], byYear: {}, linesByKind: {}, linesByMode: {}, linesBySub: {},
      worksBySeries: {}, worksByMedium: {}, worksByKind: {}, talksByDate: {},
      talkOrder: [], themes: world.themes || {}, opening: []
    };
    world.works.forEach(function (w) {
      ix.work[w.slug] = w;
      var k = "w:" + w.slug; ix.all.push(k);
      if (w.year != null) push(ix.byYear, String(w.year), k);
      (w.series || []).forEach(function (s) { push(ix.worksBySeries, s, k); });
      push(ix.worksByMedium, (w.medium || "").trim().toLowerCase(), k);
      push(ix.worksByKind, w.kind || "", k);
      w._rgb = hexRgb(w.color);
      if (w.text || (w.talks && w.talks.length)) ix.opening.push(k);
    });
    world.lines.forEach(function (l) {
      ix.line[l.id] = l;
      var k = "l:" + l.id; ix.all.push(k);
      push(ix.byYear, yearOfDate(l.date), k);
      push(ix.linesByKind, l.kind || "", k);
      push(ix.linesByMode, l.mode || "", k);
      push(ix.linesBySub, l.theme || "", k);
      l._day = dayNum(l.date);
      if (l.grade === 3) ix.opening.push(k);
    });
    world.talks.forEach(function (t) {
      ix.talk[t.id] = t;
      t._day = dayNum(t.date);
      push(ix.talksByDate, t.date || "", t.id);
      ix.talkOrder.push(t.id);
      t.paras.forEach(function (p, n) {
        var k = "t:" + t.id + "." + n; ix.all.push(k);
        push(ix.byYear, yearOfDate(t.date), k);
      });
    });
    ix.talkOrder.sort(function (a, b) { var x = ix.talk[a]._day, y = ix.talk[b]._day; return (x == null ? 1e9 : x) - (y == null ? 1e9 : y); });
    // lines with a full date, sorted, for "that week"
    ix.datedLines = world.lines.filter(function (l) { return l._day != null; }).sort(function (a, b) { return a._day - b._day; });
    return ix;
  }

  /* ---------- pure: what a moment is about ---------- */

  function themesOf(key, ix) {
    var m = resolve(key, ix); if (!m) return [];
    if (m.kind === "work") return m.work.themes || [];
    if (m.kind === "line") return m.line.themes || [];
    return m.para.themes || [];
  }

  function workNoun(w) {
    return { painting: "painting", printmaking: "print", installation: "installation", sculpture: "sculpture" }[w.kind] || "work";
  }

  // The paragraph of a talk that names the work, else its first paragraph.
  function paraAbout(t, w) {
    var title = (w.title || "").toLowerCase();
    if (title.length > 3) for (var i = 0; i < t.paras.length; i++) if (t.paras[i].text.toLowerCase().indexOf(title) >= 0) return i;
    return 0;
  }

  /* ---------- pure: the visitor ---------- */

  function emptyModel() {
    return { v: 1, adapt: true, dwell: { work: 0, line: 0, talk: 0 }, themeDwell: {}, seen: {}, kindSeen: { work: 0, line: 0, talk: 0 },
      workKinds: {}, took: {}, offered: {}, trail: [], opens: [] };
  }

  function share(map, k) {
    var tot = 0; for (var x in map) tot += map[x];
    return tot > 0 ? (map[k] || 0) / tot : 0;
  }

  // How much this visitor leans toward a destination (1 = no lean).
  function destWeight(key, model, ix) {
    if (!model || !model.adapt) return 1;
    var w = 1 + 2.5 * share(model.dwell, kindOf(key));
    var th = themesOf(key, ix), s = 0;
    for (var i = 0; i < th.length; i++) s += share(model.themeDwell, th[i]);
    return w + 4 * Math.min(1, s);
  }

  // How much this visitor leans toward a kind of reason.
  function typeWeight(type, theme, model) {
    if (!model || !model.adapt) return 1;
    var took = model.took[type] || 0, off = model.offered[type] || 0;
    var w = 0.35 + 3 * (took + 1) / (off + 3);
    if (theme) w *= 1 + 3 * share(model.themeDwell, theme);
    return w;
  }

  function pickWeighted(items, weightFn, rng) {
    if (!items.length) return null;
    var ws = items.map(weightFn), tot = 0;
    for (var i = 0; i < ws.length; i++) tot += ws[i];
    var r = rng() * tot;
    for (i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; }
    return items[items.length - 1];
  }

  /* ---------- pure: threads ---------- */

  // Each candidate group: { type, label, dests [keys], theme?, fixed? }.
  // fixed groups are direct attachments (his words on it, the talk about it)
  // and are offered whatever the visitor's lean.
  function candidates(key, ix) {
    var m = resolve(key, ix), out = [];
    if (!m) return out;
    var add = function (type, label, dests, extra) {
      dests = dests.filter(function (d) { return d !== key; });
      if (!dests.length) return;
      var g = { type: type, label: label, dests: dests };
      for (var k in extra) g[k] = extra[k];
      out.push(g);
    };
    var themeGroups = function (themes) {
      themes.forEach(function (th) {
        var T = ix.themes[th]; if (!T) return;
        var d = (T.works || []).map(function (s) { return "w:" + s; })
          .concat((T.lines || []).map(function (id) { return "l:" + id; }))
          .concat((T.talks || []).map(function (p) { return "t:" + p[0] + "." + p[1]; }));
        add("theme", "also on " + th, d, { theme: th });
      });
    };

    if (m.kind === "work") {
      var w = m.work, noun = workNoun(w);
      (w.talks || []).forEach(function (tid) {
        var t = ix.talk[tid]; if (!t) return;
        add("talk", "a talk that may be about this " + noun, ["t:" + tid + "." + paraAbout(t, w)], { fixed: true });
      });
      if (w.lines && w.lines.length) add("words", "his words on it", w.lines.map(function (id) { return "l:" + id; }), { fixed: true });
      themeGroups(w.themes || []);
      if (w.year != null) add("year", "the same year, " + w.year, ix.byYear[String(w.year)] || []);
      (w.series || []).forEach(function (s) { add("series", "also in " + s, ix.worksBySeries[s] || []); });
      var med = (w.medium || "").trim().toLowerCase();
      if (med) add("medium", "also " + med, ix.worksByMedium[med] || []);
      if (w.kind) add("kind", "another " + noun, ix.worksByKind[w.kind] || []);
      if (w._rgb) {
        var near = ix.world.works.filter(function (o) { return o !== w && o._rgb; }).map(function (o) {
          var a = w._rgb, b = o._rgb, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
          return [dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11, o.slug];
        }).sort(function (a, b) { return a[0] - b[0]; }).slice(0, 8).map(function (x) { return "w:" + x[1]; });
        add("colour", "close in colour", near);
      }
    } else if (m.kind === "line") {
      var l = m.line;
      (l.works || []).forEach(function (s) {
        var ow = ix.work[s]; if (!ow) return;
        add("onwork", "the " + workNoun(ow) + " it is about", ["w:" + s], { fixed: true });
      });
      themeGroups(l.themes || []);
      if (l.theme && (l.themes || []).indexOf(l.theme) < 0) add("sub", "also on " + l.theme, ix.linesBySub[l.theme] || [], { theme: l.theme });
      if (l._day != null) {
        var wk = ix.datedLines.filter(function (o) { return o !== l && Math.abs(o._day - l._day) <= 3; }).map(function (o) { return "l:" + o.id; });
        add("week", "another line from that week", wk);
      }
      var y = yearOfDate(l.date);
      if (y) add("year", "the same year, " + y, ix.byYear[y] || []);
      if (l.kind) add("kind", "the same source, " + l.kind, ix.linesByKind[l.kind] || []);
      if (l.mode) {
        var md = ix.linesByMode[l.mode] || [];
        if (l.mode === "spoken") md = md.concat(ix.all.filter(function (k) { return k.charAt(0) === "t"; }));
        add("mode", "also " + l.mode, md);
      }
    } else {
      var t = m.talk, n = m.n;
      if (n + 1 < t.paras.length) add("next", "he goes on", ["t:" + t.id + "." + (n + 1)], { fixed: true });
      (t.works || []).forEach(function (s) {
        var ow = ix.work[s]; if (!ow) return;
        add("about", "the " + workNoun(ow) + " he is talking about", ["w:" + s], { fixed: true });
      });
      if (n > 0) add("prev", "a moment before", ["t:" + t.id + "." + (n - 1)]);
      themeGroups(m.para.themes || []);
      var same = (ix.talksByDate[t.date] || []).filter(function (id) { return id !== t.id; });
      if (same.length) add("day", "another talk that day, " + t.date, same.map(function (id) { return "t:" + id + ".0"; }));
      // the nearest talk on another day
      var best = null, bd = 1e9;
      ix.talkOrder.forEach(function (id) {
        var o = ix.talk[id]; if (o === t || o.date === t.date || o._day == null || t._day == null) return;
        var d = Math.abs(o._day - t._day); if (d < bd) { bd = d; best = o; }
      });
      if (best) add("near", "the nearest other day of talks, " + best.date, ["t:" + best.id + ".0"]);
      if (t.place) add("place", "also at " + t.place, ix.talkOrder.filter(function (id) { return ix.talk[id].place === t.place; }).map(function (id) { return "t:" + id + ".0"; }));
    }
    return out;
  }

  // Threads for a moment: up to two fixed attachments, then reasons drawn by
  // weight until four reasoned threads, then "somewhere else entirely".
  function threadsFor(key, model, ix, rng, avoid) {
    var groups = candidates(key, ix), used = {}, out = [];
    used[key] = 1;
    var recent = {}; (avoid || []).forEach(function (k) { recent[k] = 1; });
    var choose = function (g) {
      var fresh = g.dests.filter(function (d) { return !used[d] && !recent[d]; });
      if (!fresh.length) fresh = g.dests.filter(function (d) { return !used[d]; });
      if (!fresh.length) return null;
      return pickWeighted(fresh, function (d) { return destWeight(d, model, ix); }, rng);
    };
    var take = function (g) {
      var d = choose(g); if (!d) return false;
      used[d] = 1; out.push({ type: g.type, label: g.label, to: d, theme: g.theme || null });
      return true;
    };
    var fixed = groups.filter(function (g) { return g.fixed; });
    var rest = groups.filter(function (g) { return !g.fixed; });
    for (var i = 0; i < fixed.length && out.length < 2; i++) take(fixed[i]);
    // at most one thread per reason type, except themes, which may give two
    var typeCount = {};
    out.forEach(function (t) { typeCount[t.type] = (typeCount[t.type] || 0) + 1; });
    while (out.length < 4 && rest.length) {
      var g = pickWeighted(rest, function (g) { return typeWeight(g.type, g.theme, model); }, rng);
      rest.splice(rest.indexOf(g), 1);
      var cap = g.type === "theme" ? 2 : 1;
      if ((typeCount[g.type] || 0) >= cap) continue;
      if (take(g)) typeCount[g.type] = (typeCount[g.type] || 0) + 1;
    }
    // fixed attachments beyond the first two still count if room is left
    for (i = 2; i < fixed.length && out.length < 4; i++) take(fixed[i]);
    var away = elsewhere(model, ix, rng, used);
    out.push({ type: "elsewhere", label: "somewhere else entirely", to: away, theme: null });
    return out;
  }

  function elsewhere(model, ix, rng, used) {
    used = used || {};
    var pool = [];
    for (var i = 0; i < 40; i++) { var k = ix.all[Math.floor(rng() * ix.all.length)]; if (!used[k]) pool.push(k); }
    if (!pool.length) pool = ix.all.slice(0, 2);
    return pickWeighted(pool, function (d) { return destWeight(d, model, ix); }, rng);
  }

  function pickOpening(model, ix, rng) {
    var recent = {}; (model.opens || []).forEach(function (k) { recent[k] = 1; });
    var pool = ix.opening.filter(function (k) { return !recent[k]; });
    if (!pool.length) pool = ix.opening.slice();
    return pickWeighted(pool, function (d) { return destWeight(d, model, ix); }, rng);
  }

  /* ---------- pure: recording ---------- */

  var MAX_DWELL = 60;

  function recordDwell(model, key, seconds, ix) {
    var s = Math.max(0, Math.min(MAX_DWELL, seconds || 0));
    if (!s) return model;
    var k = kindOf(key);
    model.dwell[k] = (model.dwell[k] || 0) + s;
    themesOf(key, ix).forEach(function (th) { model.themeDwell[th] = (model.themeDwell[th] || 0) + s; });
    return model;
  }

  function recordVisit(model, key, ix) {
    var k = kindOf(key);
    model.kindSeen[k] = (model.kindSeen[k] || 0) + 1;
    themesOf(key, ix).forEach(function (th) { model.seen[th] = (model.seen[th] || 0) + 1; });
    if (k === "work") { var w = resolve(key, ix).work; if (w.kind) model.workKinds[w.kind] = (model.workKinds[w.kind] || 0) + 1; }
    if (model.trail[model.trail.length - 1] !== key) model.trail.push(key);
    if (model.trail.length > 80) model.trail = model.trail.slice(-80);
    return model;
  }

  function recordOffered(model, threads) {
    threads.forEach(function (t) { model.offered[t.type] = (model.offered[t.type] || 0) + 1; });
  }
  function recordTook(model, type) { if (type) model.took[type] = (model.took[type] || 0) + 1; }

  // What the site has noticed, as counts. Returns rows of [label, text].
  function noticed(model) {
    var rows = [];
    var top = function (map, n) {
      return Object.keys(map).filter(function (k) { return map[k] > 0; })
        .sort(function (a, b) { return map[b] - map[a] || (a < b ? -1 : 1); }).slice(0, n);
    };
    var th = top(model.seen, 5);
    if (th.length) rows.push(["themes", th.map(function (t) { return t + " " + model.seen[t]; }).join(" · ")]);
    var ks = model.kindSeen, names = { work: "works", line: "lines", talk: "talk passages" };
    var kinds = top(ks, 3);
    if (kinds.length) {
      var txt = kinds.map(function (k) { return names[k] + " " + ks[k]; }).join(" · ");
      var wk = top(model.workKinds, 1)[0], wtot = 0;
      for (var x in model.workKinds) wtot += model.workKinds[x];
      if (wk && wtot >= 3 && model.workKinds[wk] / wtot > 0.6) txt += " · mostly " + ({ painting: "paintings", printmaking: "prints" }[wk] || wk);
      rows.push(["seen", txt]);
    }
    var tot = model.dwell.work + model.dwell.line + model.dwell.talk;
    if (tot >= 30) {
      rows.push(["time", kinds.map(function (k) { return names[k] + " " + fmtTime(model.dwell[k] || 0); }).join(" · ")]);
    }
    var tk = top(model.took, 4);
    if (tk.length) rows.push(["threads taken", tk.map(function (t) { return (TYPE_NAMES[t] || t) + " " + model.took[t]; }).join(" · ")]);
    return rows;
  }
  function fmtTime(s) { return s < 60 ? Math.round(s) + " s" : Math.round(s / 60) + " min"; }
  var TYPE_NAMES = { talk: "his talks", words: "his words", theme: "themes", year: "same year", series: "series", medium: "medium",
    kind: "same kind", colour: "colour", onwork: "to the work", sub: "subjects", week: "that week", mode: "same voice",
    next: "goes on", about: "to the work", prev: "a moment before", day: "that day", near: "nearest day", place: "place", elsewhere: "elsewhere", trail: "your path" };

  /* ---------- pure: text ---------- */

  // The first whole sentence, never cut inside one. Whole text if no stop.
  function firstSentence(text) {
    // Stops after fewer than three words ("Mr.", "Yeah.") don't end it.
    var re = /[.!?…]+["'”’)\]]*(?=\s|$)/g, t = text || "", m;
    while ((m = re.exec(t))) {
      var s = t.slice(0, m.index + m[0].length).trim();
      if (s.split(/\s+/).length >= 3) return s;
    }
    return t.trim();
  }

  function mulberry(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  var api = { kindOf: kindOf, keyToHash: keyToHash, hashToKey: hashToKey, resolve: resolve, buildIndex: buildIndex,
    themesOf: themesOf, candidates: candidates, threadsFor: threadsFor, pickOpening: pickOpening, elsewhere: elsewhere,
    emptyModel: emptyModel, destWeight: destWeight, typeWeight: typeWeight, recordDwell: recordDwell, recordVisit: recordVisit,
    recordOffered: recordOffered, recordTook: recordTook, noticed: noticed, firstSentence: firstSentence, mulberry: mulberry };

  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  root.Wander = api;
  if (typeof document === "undefined") return;

  /* =================== the page =================== */

  var STORE = "wander.v1";
  var ix, model, rng = Math.random;
  var path = [], at = -1, current = null, threads = [], since = 0, token = 0;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s) { return document.querySelector(s); };

  function load() {
    try { var s = JSON.parse(localStorage.getItem(STORE)); if (s && s.v === 1) { var e = emptyModel(); for (var k in e) if (!(k in s)) s[k] = e[k]; return s; } } catch (e) {}
    return emptyModel();
  }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(model)); } catch (e) {} }
  function saveSession() { try { sessionStorage.setItem(STORE + ".path", JSON.stringify({ path: path, at: at })); } catch (e) {} }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function facts(parts) { return parts.filter(function (p) { return p !== "" && p != null; }).join(" · "); }
  function fmtDate(d) {
    if (!d) return "";
    if (d.length === 4) return d;
    var mo = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return +d.slice(8, 10) + " " + mo[+d.slice(5, 7) - 1] + " " + d.slice(0, 4);
  }

  function workImage(w, big) {
    var fig = el("div", "img" + (big ? " big" : ""));
    fig.style.setProperty("--ar", (w.w || 4) + " / " + (w.h || 3));
    fig.style.setProperty("--r", ((w.w || 4) / (w.h || 3)).toFixed(4));
    fig.style.backgroundColor = w.color || "var(--paper-2)";
    var img = el("img");
    img.alt = w.alt || w.title || "";
    img.decoding = "async";
    img.onload = function () { fig.classList.add("in"); };
    img.src = big ? w.img : (w.thumb || w.img);
    fig.appendChild(img);
    return fig;
  }

  function linkTo(key, cls, type) {
    var a = el("a", cls);
    a.href = keyToHash(key);
    a.addEventListener("click", function (e) { e.preventDefault(); go(key, type || "trail"); });
    return a;
  }

  function sizeFor(text) {
    var n = text.length;
    return n < 45 ? "xl" : n < 95 ? "l" : "m";
  }

  /* ---- drawing a moment ---- */

  function drawMoment(key) {
    var m = resolve(key, ix), box = el("article", "moment " + m.kind);
    if (m.kind === "work") {
      var w = m.work;
      box.appendChild(workImage(w, true));
      var cap = el("div", "cap");
      cap.appendChild(el("h1", "title", w.title || "Untitled"));
      cap.appendChild(el("p", "fact", facts([w.year != null ? String(w.year) : "", w.medium, w.dims])));
      if (w.series && w.series.length) cap.appendChild(el("p", "fact", w.series.join(" · ")));
      if (w.text) { var q = el("p", "words", w.text); cap.appendChild(q); }
      (w.lines || []).slice(0, 4).forEach(function (id) {
        var l = ix.line[id]; if (!l) return;
        var a = linkTo("l:" + id, "aside-line", "words");
        a.appendChild(el("span", "words", l.text));
        a.appendChild(el("span", "fact", facts([l.kind, fmtDate(l.date)])));
        cap.appendChild(a);
      });
      (w.talks || []).forEach(function (tid) {
        var t = ix.talk[tid]; if (!t) return;
        var a = linkTo("t:" + tid + "." + paraAbout(t, w), "aside-talk fact", "talk");
        a.textContent = facts(["paint talk", t.name, fmtDate(t.date)]);
        cap.appendChild(a);
      });
      box.appendChild(cap);
    } else if (m.kind === "line") {
      var l = m.line;
      box.appendChild(el("blockquote", "line-text size-" + sizeFor(l.text), l.text));
      box.appendChild(el("p", "fact", facts([fmtDate(l.date), l.kind, l.mode === "spoken" ? "spoken" : ""])));
      if (l.works && l.works.length) box.appendChild(thumbRow(l.works, "onwork"));
    } else {
      var t = m.talk;
      var head = el("p", "fact talk-head", facts([t.name, fmtDate(t.date), t.place]));
      box.appendChild(head);
      box.appendChild(el("p", "passage", m.para.text));
      box.appendChild(el("p", "fact", facts(["spoken, transcribed", "passage " + (m.n + 1) + " of " + t.paras.length])));
      if (t.works && t.works.length) box.appendChild(thumbRow(t.works, "about"));
    }
    return box;
  }

  function thumbRow(slugs, type) {
    var row = el("div", "thumbs");
    slugs.forEach(function (s) {
      var w = ix.work[s]; if (!w) return;
      var a = linkTo("w:" + s, "thumb", type);
      a.appendChild(workImage(w, false));
      a.appendChild(el("span", "fact", facts([w.title, w.year != null ? String(w.year) : ""])));
      row.appendChild(a);
    });
    return row;
  }

  function preview(key) {
    var m = resolve(key, ix), p = el("span", "pv");
    if (m.kind === "work") {
      p.appendChild(workImage(m.work, false));
      p.appendChild(el("span", "pv-title", m.work.title || "Untitled"));
    } else if (m.kind === "line") {
      p.appendChild(el("span", "pv-words", firstSentence(m.line.text)));
    } else {
      // a transcript with no stop for hundreds of words: name the talk instead
      var fs = firstSentence(m.para.text);
      var col = el("span", "pv-col");
      if (fs.length <= 220) col.appendChild(el("span", "pv-words", fs));
      col.appendChild(el("span", "pv-fact", m.talk.name + " · spoken, transcribed"));
      p.appendChild(col);
    }
    return p;
  }

  function drawThreads(list) {
    var nav = el("nav", "threads");
    nav.setAttribute("aria-label", "Threads");
    list.forEach(function (t, i) {
      var a = el("a", "thread" + (t.type === "elsewhere" ? " away" : ""));
      a.href = keyToHash(t.to);
      a.dataset.n = i + 1;
      a.appendChild(el("span", "why", t.label));
      if (t.type !== "elsewhere") a.appendChild(preview(t.to));
      a.addEventListener("click", function (e) { e.preventDefault(); take(i); });
      nav.appendChild(a);
    });
    return nav;
  }

  /* ---- moving ---- */

  function leave() {
    if (current && since && !document.hidden) recordDwell(model, current, (Date.now() - since) / 1000, ix);
    since = 0;
  }

  function show(key, dir) {
    leave();
    current = key;
    since = Date.now();
    recordVisit(model, key, ix);
    threads = threadsFor(key, model, ix, rng, path.slice(Math.max(0, at - 15), at));
    recordOffered(model, threads);
    save();
    var my = ++token, stage = $("#stage");
    var next = el("div", "view");
    next.appendChild(drawMoment(key));
    next.appendChild(drawThreads(threads));
    var old = stage.querySelector(".view:not(.out)");
    var swap = function () {
      if (my !== token) return;
      stage.querySelectorAll(".view").forEach(function (v) { if (v !== next) v.remove(); });
      stage.appendChild(next);
      window.scrollTo(0, 0);
      if (!reduce) {
        next.classList.add("enter", dir < 0 ? "from-left" : "from-right");
        requestAnimationFrame(function () { requestAnimationFrame(function () { next.classList.remove("enter", "from-left", "from-right"); }); });
      }
      drawPath();
    };
    if (old && !reduce) { old.classList.add("out", dir < 0 ? "to-right" : "to-left"); setTimeout(swap, 140); }
    else swap();
    document.title = titleFor(key);
    $("#back").disabled = at <= 0;
  }

  function titleFor(key) {
    var m = resolve(key, ix);
    var n = "Kyle Parker Cunningham";
    if (m.kind === "work") return (m.work.title || "Untitled") + " · " + n;
    if (m.kind === "talk") return m.talk.name + " · " + n;
    return n;
  }

  // A new step along the path.
  function go(key, type) {
    if (!resolve(key, ix)) return;
    recordTook(model, type);
    path = path.slice(0, at + 1);
    path.push(key); at = path.length - 1;
    history.pushState({ at: at }, "", keyToHash(key));
    saveSession();
    show(key, 1);
  }

  function take(i) { var t = threads[i]; if (t) go(t.to, t.type); }

  function back() { if (at > 0) history.back(); }
  function forward() {
    if (at < path.length - 1) history.forward();
    else { var first = threads.filter(function (t) { return t.type !== "elsewhere"; })[0] || threads[0]; if (first) go(first.to, first.type); }
  }
  function away() { var t = threads[threads.length - 1]; if (t) go(t.to, t.type); }

  window.addEventListener("popstate", function (e) {
    var st = e.state;
    if (st && typeof st.at === "number" && path[st.at] && keyToHash(path[st.at]) === location.hash) {
      var dir = st.at < at ? -1 : 1; at = st.at; saveSession(); show(path[at], dir); return;
    }
    var k = hashToKey(location.hash, ix);
    if (k && k !== current) { path = path.slice(0, at + 1); path.push(k); at = path.length - 1; history.replaceState({ at: at }, "", keyToHash(k)); saveSession(); show(k, 1); }
  });

  /* ---- your path drawer ---- */

  function drawPath() {
    var trail = $("#trail"); trail.textContent = "";
    model.trail.forEach(function (k) {
      var m = resolve(k, ix); if (!m) return;
      var a = linkTo(k, "chip" + (k === current ? " here" : ""), "trail");
      if (m.kind === "work") a.appendChild(workImage(m.work, false));
      else if (m.kind === "talk" && m.talk.works.length && ix.work[m.talk.works[0]]) {
        a.appendChild(workImage(ix.work[m.talk.works[0]], false)); a.classList.add("spoken");
      } else {
        var s = firstSentence(m.kind === "line" ? m.line.text : m.para.text);
        if (s.length <= 64) a.appendChild(el("span", "chip-words", s));
        else a.appendChild(el("span", "chip-mark", m.kind === "line" ? "line" : "talk"));
      }
      a.title = m.kind === "work" ? m.work.title : m.kind === "talk" ? m.talk.name : "";
      trail.appendChild(a);
    });
    trail.scrollLeft = trail.scrollWidth;
    var rows = noticed(model), box = $("#noticed"); box.textContent = "";
    if (!rows.length) box.appendChild(el("p", "fact", "nothing yet"));
    rows.forEach(function (r) {
      var p = el("p", "row");
      p.appendChild(el("span", "k", r[0])); p.appendChild(el("span", "v", r[1]));
      box.appendChild(p);
    });
    $("#adapt").setAttribute("aria-checked", model.adapt ? "true" : "false");
    $("#adapt .state").textContent = model.adapt ? "on" : "off";
    $("#count").textContent = model.trail.length ? String(model.trail.length) : "";
  }

  function openDrawer(open) {
    var d = $("#drawer");
    d.hidden = false;
    requestAnimationFrame(function () { d.classList.toggle("open", open); });
    $("#pathbtn").setAttribute("aria-expanded", open ? "true" : "false");
    if (!open) setTimeout(function () { if (!d.classList.contains("open")) d.hidden = true; }, reduce ? 0 : 260);
    else drawPath();
  }

  /* ---- start ---- */

  function start(world) {
    ix = buildIndex(world);
    model = load();
    var k = hashToKey(location.hash, ix), sess = null;
    try { sess = JSON.parse(sessionStorage.getItem(STORE + ".path")); } catch (e) {}
    if (sess && sess.path && sess.path.every(function (x) { return resolve(x, ix); }) && k && sess.path[sess.at] === k) {
      path = sess.path; at = sess.at;
    } else {
      if (!k) {
        k = pickOpening(model, ix, rng);
        model.opens = (model.opens || []).concat([k]).slice(-12);
      }
      path = [k]; at = 0;
    }
    history.replaceState({ at: at }, "", keyToHash(k));
    saveSession();
    show(k, 1);

    $("#back").addEventListener("click", back);
    $("#fwd").addEventListener("click", forward);
    $("#pathbtn").addEventListener("click", function () { openDrawer(!$("#drawer").classList.contains("open")); });
    $("#close").addEventListener("click", function () { openDrawer(false); });
    $("#adapt").addEventListener("click", function () {
      model.adapt = !model.adapt; save();
      threads = threadsFor(current, model, ix, rng, path.slice(Math.max(0, at - 15), at));
      var v = $("#stage .view:not(.out)"), old = v && v.querySelector(".threads");
      if (old) old.replaceWith(drawThreads(threads));
      drawPath();
    });
    $("#forget").addEventListener("click", function () {
      try { localStorage.removeItem(STORE); sessionStorage.removeItem(STORE + ".path"); } catch (e) {}
      var adapt = model.adapt;
      model = emptyModel(); model.adapt = adapt; since = Date.now();
      path = [current]; at = 0; history.replaceState({ at: 0 }, "", keyToHash(current));
      recordVisit(model, current, ix); save(); saveSession();
      $("#back").disabled = true;
      drawPath();
    });

    document.addEventListener("keydown", function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      if (e.key === "Escape") { openDrawer(false); return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); forward(); }
      else if (e.key === " " && tag !== "BUTTON" && tag !== "A") { e.preventDefault(); away(); }
      else if (/^[1-5]$/.test(e.key)) take(+e.key - 1);
    });

    var sx = 0, sy = 0, st = 0;
    var stage = $("#stage");
    stage.addEventListener("touchstart", function (e) { var t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); }, { passive: true });
    stage.addEventListener("touchend", function (e) {
      var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Date.now() - st > 700 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
      if (sx < 24) return; // leave the screen's edge to the browser's own back
      if (dx > 0) back(); else forward();
    }, { passive: true });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { if (current && since) recordDwell(model, current, (Date.now() - since) / 1000, ix); since = 0; save(); }
      else since = Date.now();
    });
    window.addEventListener("pagehide", function () { leave(); save(); });
  }

  fetch("../world.json").then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(start).catch(function () {
    var s = $("#stage"); s.textContent = "";
    s.appendChild(el("p", "fact failed", "world.json did not load"));
  });
})(this);
