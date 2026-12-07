// River: everything Kyle has made and said, as one dated stream.
// Pure functions first (exported for node tests), then the renderer, then boot.
(function () {
  'use strict';

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  var MON = MONTHS.map(function (m) { return m.slice(0, 3); });
  var KINDS = ['works', 'words', 'talks', 'films'];
  var KIND_LABEL = { works: 'Works', words: 'Words', talks: 'Talks', films: 'Films' };
  var GROUP_OF = { work: 'works', line: 'words', talk: 'talks', film: 'films' };
  var PREFIX = { work: 'w-', line: 'l-', talk: 't-', film: 'f-' };
  var RANK = { film: 0, talk: 1, work: 2, line: 3 };
  var NOUN = { works: ['work', 'works'], words: ['line', 'lines'], talks: ['talk', 'talks'], films: ['film', 'films'] };
  var CHUNK = 36;

  // ---------- dates ----------
  function precision(d) {
    if (typeof d !== 'string') return 0;
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return 3;
    if (/^\d{4}-\d{2}$/.test(d)) return 2;
    if (/^\d{4}$/.test(d)) return 1;
    return 0;
  }
  function yearOf(d) { return precision(d) ? d.slice(0, 4) : ''; }
  function monthName(d) { var m = +d.slice(5, 7); return MONTHS[m - 1] || ''; }
  function fmtDate(d) {
    var p = precision(d);
    if (p === 3) return String(+d.slice(8, 10)) + ' ' + monthName(d) + ' ' + d.slice(0, 4);
    if (p === 2) return monthName(d) + ' ' + d.slice(0, 4);
    if (p === 1) return d;
    return '';
  }
  // The margin date: the year is in the heading above, so it is left out.
  function marginDate(d) {
    var p = precision(d);
    if (p === 3) return String(+d.slice(8, 10)) + ' ' + (MON[+d.slice(5, 7) - 1] || '');
    if (p === 2) return monthName(d);
    if (p === 1) return d;
    return '';
  }
  // A sortable key. Month-only and year-only dates sit at the end of their
  // month or year, whichever way the river runs.
  function posKey(d, dir) {
    var p = precision(d);
    if (p === 3) return d;
    if (p === 2) return d + (dir === 'old' ? '-32' : '-00');
    if (p === 1) return d + (dir === 'old' ? '-13-00' : '-00-00');
    return '';
  }

  // ---------- entries ----------
  function arr(x) { return Array.isArray(x) ? x : []; }

  function buildEntries(world) {
    var out = [], seen = {}, n = 0;
    var bySlug = {};
    arr(world && world.works).forEach(function (w) { if (w && w.slug) bySlug[w.slug] = w; });
    function push(kind, id, date, themes, ref) {
      if (id == null || id === '') return;
      var eid = PREFIX[kind] + String(id);
      if (seen[eid]) return;
      seen[eid] = true;
      var dt = typeof date === 'string' ? date : '';
      out.push({ id: eid, kind: kind, group: GROUP_OF[kind], date: dt, prec: precision(dt),
        year: yearOf(dt), themes: arr(themes), ref: ref, n: n++ });
    }
    arr(world && world.works).forEach(function (w) {
      if (!w) return;
      var d = w.date || (w.year ? String(w.year) : '');
      push('work', w.slug, d, w.themes, w);
    });
    arr(world && world.lines).forEach(function (l) {
      if (!l || typeof l.text !== 'string') return;
      // A line that is word for word the text already set on its work is shown there.
      var dup = arr(l.works).some(function (s) {
        var w = bySlug[s]; return w && typeof w.text === 'string' && w.text.trim() === l.text.trim();
      });
      if (dup) return;
      push('line', l.id, l.date, l.themes, l);
    });
    arr(world && world.talks).forEach(function (t) { if (t) push('talk', t.id, t.date, t.themes, t); });
    arr(world && world.films).forEach(function (f) { if (f) push('film', f.id, f.date, [], f); });
    return out;
  }

  function compareEntries(a, b, dir) {
    var ka = posKey(a.date, dir), kb = posKey(b.date, dir);
    if (ka !== kb) {
      if (!ka) return 1;
      if (!kb) return -1;
      if (dir === 'old') return ka < kb ? -1 : 1;
      return ka > kb ? -1 : 1;
    }
    if (RANK[a.kind] !== RANK[b.kind]) return RANK[a.kind] - RANK[b.kind];
    return a.n - b.n;
  }
  function sortEntries(list, dir) {
    return list.slice().sort(function (a, b) { return compareEntries(a, b, dir); });
  }
  function filterEntries(sorted, st) {
    return sorted.filter(function (e) {
      if (st.k && st.k !== 'all' && e.group !== st.k) return false;
      if (st.t && e.themes.indexOf(st.t) < 0) return false;
      return true;
    });
  }
  function yearKey(e) { return e.year || 'undated'; }
  function yearCounts(items) {
    var c = {};
    items.forEach(function (e) { var y = yearKey(e); c[y] = (c[y] || 0) + 1; });
    return c;
  }
  function yearKindCounts(items) {
    var c = {};
    items.forEach(function (e) {
      var y = yearKey(e);
      if (!c[y]) c[y] = { works: 0, words: 0, talks: 0, films: 0 };
      c[y][e.group]++;
    });
    return c;
  }
  // Every year from the first to the last, gaps included, newest first; then undated.
  function yearsRange(entries) {
    var ys = entries.map(function (e) { return e.year; }).filter(Boolean).map(Number);
    var out = [];
    if (ys.length) {
      var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys);
      for (var y = hi; y >= lo; y--) out.push(String(y));
    }
    if (entries.some(function (e) { return !e.year; })) out.push('undated');
    return out;
  }
  function nearestIndex(items, key, dir) {
    if (!items.length) return -1;
    if (!key) {
      for (var j = 0; j < items.length; j++) if (!items[j].year) return j;
      return items.length - 1;
    }
    for (var i = 0; i < items.length; i++) {
      var k = posKey(items[i].date, dir);
      if (!k) return i;
      if (dir === 'old' ? k >= key : k <= key) return i;
    }
    return items.length - 1;
  }
  function firstIndexOfYear(items, y) {
    for (var i = 0; i < items.length; i++) if (yearKey(items[i]) === y) return i;
    return -1;
  }

  // ---------- on this day ----------
  function dayNumber(m, d) { return Math.round((Date.UTC(2001, m - 1, d) - Date.UTC(2001, 0, 1)) / 864e5); }
  function onThisDay(entries, month, day, curYear) {
    var target = dayNumber(month, day);
    var mm = (month < 10 ? '0' : '') + month, dd = (day < 10 ? '0' : '') + day;
    var full = entries.filter(function (e) { return e.prec === 3 && e.year !== String(curYear); });
    var exact = full.filter(function (e) { return e.date.slice(5) === mm + '-' + dd; });
    var mode = 'day', items = exact;
    if (!exact.length) {
      mode = 'week';
      items = full.filter(function (e) {
        var m = +e.date.slice(5, 7), d = +e.date.slice(8, 10);
        if (m === 2 && d === 29) d = 28;
        var diff = Math.abs(dayNumber(m, d) - target);
        return Math.min(diff, 365 - diff) <= 3;
      });
    }
    items = items.slice().sort(function (a, b) { return compareEntries(a, b, 'new'); });
    return { mode: mode, items: items };
  }

  // ---------- talks ----------
  function talkPassage(talk, theme) {
    var ps = arr(talk && talk.paras);
    if (!ps.length) return -1;
    if (theme) {
      for (var i = 0; i < ps.length; i++) if (arr(ps[i] && ps[i].themes).indexOf(theme) >= 0) return i;
    }
    return 0;
  }
  function clock(t) {
    t = Math.max(0, Math.floor(+t || 0));
    var m = Math.floor(t / 60), s = t % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  // ---------- hash ----------
  function defaults() { return { y: '', k: 'all', t: '', o: 'new', d: 1, e: '' }; }
  function safeDecode(s) { try { return decodeURIComponent(s); } catch (_) { return ''; } }
  function parseHash(h, themes) {
    var st = defaults();
    h = String(h || '').replace(/^#/, '');
    if (!h) return st;
    if (h.indexOf('=') < 0) {
      var bare = safeDecode(h);
      if (/^[wltf]-./.test(bare)) st.e = bare;
      return st;
    }
    h.split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i < 0) return;
      var k = kv.slice(0, i), v = safeDecode(kv.slice(i + 1));
      if (k === 'y' && (/^\d{4}$/.test(v) || v === 'undated')) st.y = v;
      else if (k === 'k' && KINDS.indexOf(v) >= 0) st.k = v;
      else if (k === 't' && arr(themes).indexOf(v) >= 0) st.t = v;
      else if (k === 'o' && (v === 'old' || v === 'new')) st.o = v;
      else if (k === 'd' && (v === '0' || v === '1')) st.d = +v;
      else if (k === 'e' && /^[wltf]-./.test(v)) st.e = v;
    });
    return st;
  }
  function serializeHash(st) {
    var p = [];
    if (st.y) p.push('y=' + encodeURIComponent(st.y));
    if (st.k && st.k !== 'all') p.push('k=' + st.k);
    if (st.t) p.push('t=' + encodeURIComponent(st.t));
    if (st.o === 'old') p.push('o=old');
    if (st.d === 0) p.push('d=0');
    if (st.e) p.push('e=' + encodeURIComponent(st.e));
    return p.length ? '#' + p.join('&') : '';
  }

  // ---------- rendering (document passed in, so node can drive it) ----------
  function el(doc, tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null && text !== '') n.textContent = text;
    return n;
  }
  function entryLink(doc, id, text, cls) {
    var a = el(doc, 'a', cls || '', text);
    a.setAttribute('href', '#e=' + encodeURIComponent(id));
    a.setAttribute('data-go', id);
    return a;
  }
  function facts(doc, parts, cls) {
    var p = el(doc, 'p', 'fact' + (cls ? ' ' + cls : ''));
    var first = true;
    parts.forEach(function (x) {
      if (x == null || x === '') return;
      if (!first) p.appendChild(doc.createTextNode(' · '));
      first = false;
      if (typeof x === 'string') p.appendChild(doc.createTextNode(x));
      else p.appendChild(x);
    });
    return p;
  }
  function ratio(w) { var r = (+w.w > 0 && +w.h > 0) ? (+w.w / +w.h) : 1; return r; }
  function frame(doc, w, sizes) {
    var f = el(doc, 'div', 'frame');
    var r = ratio(w);
    f.setAttribute('style', 'aspect-ratio:' + r.toFixed(4) + ';background:' +
      (/^#[0-9a-fA-F]{3,8}$/.test(w.color || '') ? w.color : 'var(--paper-2)') +
      ';--r:' + r.toFixed(4));
    if (w.thumb || w.img) {
      var img = el(doc, 'img');
      img.setAttribute('alt', w.alt || w.title || '');
      img.setAttribute('decoding', 'async');
      img.setAttribute('loading', 'lazy');
      if (+w.w > 0 && +w.h > 0) { img.setAttribute('width', String(w.w)); img.setAttribute('height', String(w.h)); }
      img.setAttribute('data-src', w.thumb || w.img);
      if (w.thumb && w.img) img.setAttribute('data-srcset', w.thumb + ' 480w, ' + w.img + ' 960w');
      img.setAttribute('data-sizes', sizes);
      f.appendChild(img);
    }
    return f;
  }
  function shell(doc, e, cls, ctx) {
    var a = el(doc, 'article', 'entry ' + cls);
    a.id = e.id;
    var when = el(doc, 'div', 'when');
    var md = marginDate(e.date);
    var link = el(doc, 'a', 'fact', md || 'undated');
    link.setAttribute('href', '#e=' + encodeURIComponent(e.id));
    link.setAttribute('title', fmtDate(e.date) || 'undated');
    when.appendChild(link);
    a.appendChild(when);
    var body = el(doc, 'div', 'body');
    a.appendChild(body);
    return { node: a, body: body };
  }
  function hisText(doc, text, cls) {
    // His words exactly as given: paragraphs only where he broke them.
    var box = el(doc, 'div', 'his ' + (cls || ''));
    String(text).split(/\n{2,}/).forEach(function (para) {
      if (para.trim() === '') return;
      box.appendChild(el(doc, 'p', '', para));
    });
    return box;
  }
  function talkLinks(doc, ids, ctx) {
    var bits = [];
    arr(ids).forEach(function (tid) {
      var t = ctx.talkById[tid];
      if (t) bits.push(entryLink(doc, 't-' + tid, t.name || tid));
    });
    return bits;
  }

  function renderWork(doc, e, ctx) {
    var w = e.ref, s = shell(doc, e, 'work', ctx);
    var fig = el(doc, 'figure', 'plate');
    fig.appendChild(frame(doc, w, '(min-width: 900px) 40rem, 100vw'));
    var cap = el(doc, 'figcaption');
    cap.appendChild(el(doc, 'span', 'title', w.title || 'Untitled'));
    cap.appendChild(facts(doc, [w.medium, w.dims, w.year ? String(w.year) : '']));
    fig.appendChild(cap);
    s.body.appendChild(fig);
    if (w.text) s.body.appendChild(hisText(doc, w.text, 'on-work'));
    var rel = [];
    var tl = talkLinks(doc, w.talks, ctx);
    if (tl.length) { rel.push('Talked about in'); }
    var p = facts(doc, rel, 'rel');
    tl.forEach(function (a, i) { p.appendChild(doc.createTextNode(i ? ', ' : ' ')); p.appendChild(a); });
    if (w.url) {
      var arch = el(doc, 'a', '', 'In the archive');
      arch.setAttribute('href', w.url);
      arch.setAttribute('rel', 'noopener');
      if (tl.length) p.appendChild(doc.createTextNode(' · '));
      p.appendChild(arch);
    }
    if (p.childNodes.length) s.body.appendChild(p);
    return s.node;
  }

  function lineSize(text) {
    var n = String(text).length;
    return n < 70 ? 'l-s' : n < 130 ? 'l-m' : 'l-l';
  }
  function renderLine(doc, e, ctx) {
    var l = e.ref, s = shell(doc, e, 'line ' + lineSize(l.text), ctx);
    var q = el(doc, 'blockquote', 'his said');
    q.appendChild(el(doc, 'p', '', l.text));
    s.body.appendChild(q);
    var parts = [l.kind || ''];
    var spoken = l.mode === 'spoken' || l.kind === 'Paint talk';
    if (spoken) parts.push('spoken, transcribed');
    var p = facts(doc, parts);
    var on = [];
    arr(l.works).forEach(function (slug) {
      var w = ctx.bySlug[slug];
      if (w) on.push(entryLink(doc, 'w-' + slug, w.title || slug));
    });
    if (on.length) {
      p.appendChild(doc.createTextNode(p.childNodes.length ? ' · on ' : 'on '));
      on.forEach(function (a, i) { if (i) p.appendChild(doc.createTextNode(', ')); p.appendChild(a); });
    }
    s.body.appendChild(p);
    return s.node;
  }

  function workStrip(doc, slugs, ctx) {
    var ws = arr(slugs).map(function (s) { return ctx.bySlug[s]; }).filter(Boolean);
    if (!ws.length) return null;
    var box = el(doc, 'div', 'about');
    box.appendChild(el(doc, 'p', 'label', ws.length === 1 ? 'The work' : 'The works'));
    var row = el(doc, 'ul', 'strip');
    ws.forEach(function (w) {
      var li = el(doc, 'li');
      var a = entryLink(doc, 'w-' + w.slug, '');
      a.appendChild(frame(doc, w, '8rem'));
      a.appendChild(el(doc, 'span', 'title', w.title || 'Untitled'));
      a.appendChild(el(doc, 'span', 'fact', w.year ? String(w.year) : 'undated'));
      li.appendChild(a);
      row.appendChild(li);
    });
    box.appendChild(row);
    return box;
  }
  function buildWholeTalk(doc, t, mark) {
    var whole = el(doc, 'div', 'whole');
    arr(t.paras).forEach(function (p, i) {
      if (!p || typeof p.text !== 'string') return;
      var row = el(doc, 'div', 'para' + (i === mark ? ' marked' : ''));
      row.appendChild(el(doc, 'span', 'ts fact', clock(p.t)));
      row.appendChild(hisText(doc, p.text, 'talk-text'));
      whole.appendChild(row);
    });
    return whole;
  }
  function renderTalk(doc, e, ctx) {
    var t = e.ref, s = shell(doc, e, 'talk', ctx);
    s.body.appendChild(el(doc, 'h3', 'talk-name', t.name || 'Paint talk'));
    var paras = arr(t.paras);
    var idx = talkPassage(t, ctx.st.t);
    s.body.appendChild(facts(doc, ['Paint talk', t.place || '',
      t.words ? Number(t.words).toLocaleString('en-US') + ' words' : '', 'spoken, transcribed']));
    if (idx >= 0 && paras[idx] && typeof paras[idx].text === 'string') {
      var pass = el(doc, 'div', 'passage');
      if (idx > 0) pass.appendChild(el(doc, 'p', 'fact at', 'At ' + clock(paras[idx].t) + ', passage ' + (idx + 1) + ' of ' + paras.length));
      pass.appendChild(hisText(doc, paras[idx].text, 'talk-text'));
      s.body.appendChild(pass);
    }
    if (paras.length > 1) {
      var b = el(doc, 'button', 'open', 'The whole talk, ' + paras.length + ' passages');
      b.setAttribute('type', 'button');
      b.setAttribute('aria-expanded', 'false');
      b.setAttribute('data-talk', t.id);
      var marked = ctx.st.t && idx >= 0 && arr(paras[idx].themes).indexOf(ctx.st.t) >= 0 ? idx : -1;
      b.setAttribute('data-mark', String(marked));
      s.body.appendChild(b);
      var slot = el(doc, 'div', 'whole-slot');
      slot.hidden = true;
      s.body.appendChild(slot);
    } else {
      var strip = workStrip(doc, t.works, ctx);
      if (strip) s.body.appendChild(strip);
    }
    return s.node;
  }
  function openTalk(doc, button, ctx) {
    var t = ctx.talkById[button.getAttribute('data-talk')];
    var art = button.parentNode;
    var slot = art.querySelector('.whole-slot');
    var pass = art.querySelector('.passage');
    if (!t || !slot) return;
    var open = button.getAttribute('aria-expanded') === 'true';
    if (!slot.firstChild) {
      slot.appendChild(buildWholeTalk(doc, t, +button.getAttribute('data-mark')));
      var strip = workStrip(doc, t.works, ctx);
      if (strip) slot.appendChild(strip);
    }
    slot.hidden = open;
    if (pass) pass.hidden = !open;
    button.setAttribute('aria-expanded', open ? 'false' : 'true');
    button.textContent = open ? 'The whole talk, ' + arr(t.paras).length + ' passages' : 'Close the talk';
    // Move the button below the open talk, so closing is where the reader is.
    if (!open) art.appendChild(button); else art.insertBefore(button, slot);
    if (ctx.observe) ctx.observe(slot);
  }

  function renderFilm(doc, e, ctx) {
    var f = e.ref, s = shell(doc, e, 'film', ctx);
    var a = el(doc, 'a', 'film-link');
    a.setAttribute('href', f.url || ('https://www.youtube.com/watch?v=' + encodeURIComponent(f.id)));
    a.setAttribute('rel', 'noopener');
    if (f.thumb) {
      var fr = el(doc, 'div', 'frame wide');
      var img = el(doc, 'img');
      img.setAttribute('alt', '');
      img.setAttribute('loading', 'lazy');
      img.setAttribute('data-src', f.thumb);
      fr.appendChild(img);
      fr.appendChild(el(doc, 'span', 'play', 'Play'));
      a.appendChild(fr);
    }
    a.appendChild(el(doc, 'span', 'title film-title', f.title || 'Film'));
    s.body.appendChild(a);
    s.body.appendChild(facts(doc, ['Film', 'on YouTube']));
    return s.node;
  }

  function renderTile(doc, e) {
    var w = e.ref;
    var fig = el(doc, 'figure', 'tile');
    fig.id = e.id;
    var a = el(doc, 'a');
    a.setAttribute('href', '#e=' + encodeURIComponent(e.id));
    a.setAttribute('data-tile', e.id);
    a.setAttribute('aria-expanded', 'false');
    a.appendChild(frame(doc, w, '(min-width: 900px) 13rem, 46vw'));
    fig.appendChild(a);
    var cap = el(doc, 'figcaption');
    cap.appendChild(el(doc, 'span', 'title', w.title || 'Untitled'));
    if (w.medium) cap.appendChild(el(doc, 'span', 'fact', w.medium));
    fig.appendChild(cap);
    if (w.text) fig.appendChild(hisText(doc, w.text, 'on-work small'));
    return fig;
  }

  // A tile opens in place to the full plate and its facts.
  function toggleTile(doc, fig, ctx) {
    var w = ctx.bySlug[fig.id.slice(2)];
    var a = fig.querySelector('[data-tile]') || fig.firstChild;
    var open = !(' ' + fig.className + ' ').match(/ open /);
    fig.className = open ? fig.className + ' open' : fig.className.replace(/\s*\bopen\b/g, '');
    if (a && a.setAttribute) a.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!w) return open;
    var img = fig.querySelector('img');
    if (img && img.setAttribute) {
      var sz = open ? '(min-width: 900px) 40rem, 100vw' : '(min-width: 900px) 13rem, 46vw';
      img.setAttribute('data-sizes', sz);
      if (img.getAttribute('srcset')) img.setAttribute('sizes', sz);
    }
    var more = fig.querySelector('.tile-more');
    if (open && !more) {
      more = el(doc, 'div', 'tile-more');
      more.appendChild(facts(doc, [w.dims, w.year ? String(w.year) : 'undated']));
      var tl = talkLinks(doc, w.talks, ctx);
      var p = facts(doc, tl.length ? ['Talked about in'] : [], 'rel');
      tl.forEach(function (x, i) { p.appendChild(doc.createTextNode(i ? ', ' : ' ')); p.appendChild(x); });
      if (w.url) {
        var arch = el(doc, 'a', '', 'In the archive');
        arch.setAttribute('href', w.url);
        arch.setAttribute('rel', 'noopener');
        if (tl.length) p.appendChild(doc.createTextNode(' · '));
        p.appendChild(arch);
      }
      if (p.childNodes.length) more.appendChild(p);
      fig.appendChild(more);
    }
    if (more) more.hidden = !open;
    return open;
  }

  function renderEntry(doc, e, ctx) {
    if (e.kind === 'work') return renderWork(doc, e, ctx);
    if (e.kind === 'line') return renderLine(doc, e, ctx);
    if (e.kind === 'talk') return renderTalk(doc, e, ctx);
    if (e.kind === 'film') return renderFilm(doc, e, ctx);
    return null;
  }

  function yearHeader(doc, y, kc) {
    var h = el(doc, 'header', 'year');
    h.id = 'y-' + y;
    h.setAttribute('data-year', y);
    h.appendChild(el(doc, 'h2', 'year-n', y === 'undated' ? 'Undated' : y));
    var c = kc[y] || {};
    var parts = KINDS.filter(function (k) { return c[k]; }).map(function (k) {
      var noun = NOUN[k];
      return c[k] + ' ' + (c[k] === 1 ? noun[0] : noun[1]);
    });
    h.appendChild(facts(doc, parts));
    return h;
  }

  // A river is a cursor over the filtered list, appending in order.
  function makeRiver(doc, root, items, ctx) {
    var R = { items: items, rendered: 0, lastYear: null, sheet: null, kc: yearKindCounts(items) };
    R.more = function (n) {
      var end = Math.min(R.items.length, R.rendered + n);
      for (var i = R.rendered; i < end; i++) {
        var e = R.items[i];
        try {
          var y = yearKey(e);
          if (y !== R.lastYear) {
            root.appendChild(yearHeader(doc, y, R.kc));
            R.lastYear = y; R.sheet = null;
          }
          if (e.kind === 'work' && e.prec <= 1) {
            if (!R.sheet) {
              var sh = el(doc, 'section', 'sheet');
              sh.appendChild(el(doc, 'p', 'fact sheet-head', y === 'undated' ? 'Works with no date recorded' : y + ', no day recorded'));
              R.sheet = el(doc, 'div', 'tiles');
              sh.appendChild(R.sheet);
              root.appendChild(sh);
              if (ctx.observe) ctx.observe(sh);
            }
            var tile = renderTile(doc, e);
            R.sheet.appendChild(tile);
            if (ctx.observe) ctx.observe(tile);
          } else {
            R.sheet = null;
            var node = renderEntry(doc, e, ctx);
            if (node) { root.appendChild(node); if (ctx.observe) ctx.observe(node); }
          }
        } catch (err) {
          if (typeof console !== 'undefined') console.warn('river: could not set', e && e.id, err);
        }
      }
      R.rendered = end;
      return end;
    };
    R.through = function (idx) {
      while (R.rendered <= idx && R.rendered < R.items.length) R.more(CHUNK);
    };
    R.done = function () { return R.rendered >= R.items.length; };
    return R;
  }

  var api = {
    precision: precision, yearOf: yearOf, fmtDate: fmtDate, marginDate: marginDate, posKey: posKey,
    buildEntries: buildEntries, sortEntries: sortEntries, compareEntries: compareEntries,
    filterEntries: filterEntries, yearCounts: yearCounts, yearKindCounts: yearKindCounts,
    yearsRange: yearsRange, nearestIndex: nearestIndex, firstIndexOfYear: firstIndexOfYear,
    onThisDay: onThisDay, talkPassage: talkPassage, clock: clock, parseHash: parseHash,
    serializeHash: serializeHash, defaults: defaults, renderEntry: renderEntry,
    renderTile: renderTile, toggleTile: toggleTile, openTalk: openTalk, buildWholeTalk: buildWholeTalk, workStrip: workStrip,
    makeRiver: makeRiver, yearHeader: yearHeader, CHUNK: CHUNK
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // ---------- boot ----------
  var doc = document;
  var $ = function (id) { return doc.getElementById(id); };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var W, ALL, THEMES, YEARS, ctx, R, st, sortedNew, sortedOld;
  var imgIO = null, moreIO = null, ticking = false, currentYear = '';

  function setImg(img) {
    var src = img.getAttribute('data-src');
    if (!src) return;
    var ss = img.getAttribute('data-srcset');
    if (ss) { img.setAttribute('sizes', img.getAttribute('data-sizes') || '100vw'); img.setAttribute('srcset', ss); }
    img.setAttribute('src', src);
    img.removeAttribute('data-src');
    img.addEventListener('load', function () { img.classList.add('in'); }, { once: true });
  }
  function observe(node) {
    var imgs = node.querySelectorAll ? node.querySelectorAll('img[data-src]') : [];
    for (var i = 0; i < imgs.length; i++) {
      if (imgIO) imgIO.observe(imgs[i]); else setImg(imgs[i]);
    }
  }

  function barH() { return $('bar').offsetHeight || 0; }
  function setBarVar() { doc.documentElement.style.setProperty('--bar-h', barH() + 'px'); }

  function writeHash() {
    var h = serializeHash(st);
    try { history.replaceState(null, '', h || location.pathname + location.search); } catch (_) {}
  }

  function scrollToNode(node) {
    if (!node) return;
    var go = function () {
      var top = node.getBoundingClientRect().top + window.pageYOffset - barH() - 12;
      window.scrollTo(0, Math.max(0, top));
    };
    go();
    requestAnimationFrame(function () { requestAnimationFrame(go); });
  }

  function currentItems() { return filterEntries(st.o === 'old' ? sortedOld : sortedNew, st); }

  function rebuild() {
    var items = currentItems();
    var root = $('river');
    root.textContent = '';
    currentYear = '';
    R = makeRiver(doc, root, items, ctx);
    if (!items.length) {
      root.appendChild(el(doc, 'p', 'empty fact', 'Nothing here under these filters.'));
    }
    R.more(CHUNK);
    drawControls();
    drawRail();
    $('mouth').hidden = !R.done();
    $('mouth-count').textContent = items.length.toLocaleString('en-US') + ' entries';
    setBarVar();
  }

  function renderUntilFull() {
    if (R && !R.done()) {
      var s = $('sentinel').getBoundingClientRect();
      if (s.top < window.innerHeight + 1600) { R.more(CHUNK); $('mouth').hidden = !R.done(); }
    }
  }

  function goTo(id, opts) {
    var items = R.items, idx = -1, i;
    for (i = 0; i < items.length; i++) if (items[i].id === id) { idx = i; break; }
    if (idx < 0) {
      if (!ALL.some(function (e) { return e.id === id; })) return false;
      st.k = 'all'; st.t = '';
      rebuild();
      items = R.items;
      for (i = 0; i < items.length; i++) if (items[i].id === id) { idx = i; break; }
      if (idx < 0) return false;
    }
    R.through(idx + 4);
    $('mouth').hidden = !R.done();
    var node = $(id);
    var prev = doc.querySelectorAll('.here');
    for (i = 0; i < prev.length; i++) prev[i].classList.remove('here');
    if (node) node.classList.add('here');
    scrollToNode(node);
    st.e = id; st.y = yearKey(items[idx]);
    markYear(st.y);
    if (!opts || !opts.quiet) writeHash();
    return true;
  }

  function goToYear(y) {
    var idx = firstIndexOfYear(R.items, y);
    if (idx < 0) return;
    R.through(idx + CHUNK);
    $('mouth').hidden = !R.done();
    scrollToNode($('y-' + y));
    st.y = y; st.e = '';
    writeHash();
    markYear(y);
  }

  // Where is the reader standing? The first entry below the bar.
  function standingKey() {
    var nodes = $('river').querySelectorAll('.entry, .tile');
    var top = barH() + 8;
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect();
      if (r.bottom > top) {
        for (var j = 0; j < R.items.length; j++) if (R.items[j].id === nodes[i].id) return { key: posKey(R.items[j].date, st.o), id: nodes[i].id };
        return null;
      }
    }
    return null;
  }

  function refilter() {
    var riverTop = $('river').getBoundingClientRect().top;
    var stand = riverTop < barH() ? standingKey() : null;
    rebuild();
    if (stand) {
      var idx = nearestIndex(R.items, stand.key, st.o);
      if (idx >= 0) {
        R.through(idx + 4);
        scrollToNode($(R.items[idx].id));
        st.y = yearKey(R.items[idx]);
      }
    }
    st.e = '';
    writeHash();
  }

  function drawControls() {
    var base = filterEntries(sortedNew, { k: 'all', t: st.t });
    var kinds = $('kinds');
    kinds.textContent = '';
    ['all'].concat(KINDS).forEach(function (k) {
      var n = k === 'all' ? base.length : base.filter(function (e) { return e.group === k; }).length;
      var b = el(doc, 'button', 'kind');
      b.setAttribute('type', 'button');
      b.setAttribute('aria-pressed', st.k === k ? 'true' : 'false');
      b.setAttribute('data-k', k);
      b.appendChild(doc.createTextNode(k === 'all' ? 'All' : KIND_LABEL[k]));
      b.appendChild(el(doc, 'span', 'n', String(n)));
      if (!n && k !== 'all') b.disabled = true;
      kinds.appendChild(b);
    });
    var tb = $('themes-btn');
    tb.textContent = st.t ? 'Theme: ' + st.t : 'Themes';
    tb.classList.toggle('on', !!st.t);
    $('order-btn').textContent = st.o === 'old' ? 'Oldest first' : 'Newest first';
    var tp = $('themes');
    tp.textContent = '';
    var byK = filterEntries(sortedNew, { k: st.k, t: '' });
    [''].concat(THEMES).forEach(function (t) {
      var n = t ? byK.filter(function (e) { return e.themes.indexOf(t) >= 0; }).length : byK.length;
      var b = el(doc, 'button', 'theme');
      b.setAttribute('type', 'button');
      b.setAttribute('aria-pressed', st.t === t ? 'true' : 'false');
      b.setAttribute('data-t', t);
      b.appendChild(doc.createTextNode(t || 'Any'));
      b.appendChild(el(doc, 'span', 'n', String(n)));
      if (!n && t) b.disabled = true;
      tp.appendChild(b);
    });
  }

  function drawRail() {
    var rail = $('rail');
    rail.textContent = '';
    var c = yearCounts(R.items);
    var max = 0;
    YEARS.forEach(function (y) { if ((c[y] || 0) > max) max = c[y]; });
    var ys = st.o === 'old' ? YEARS.filter(function (y) { return y !== 'undated'; }).reverse().concat(YEARS.indexOf('undated') >= 0 ? ['undated'] : []) : YEARS;
    ys.forEach(function (y) {
      var n = c[y] || 0;
      var b = el(doc, 'button', 'yr');
      b.setAttribute('type', 'button');
      b.setAttribute('data-year', y);
      b.setAttribute('aria-label', (y === 'undated' ? 'Undated' : y) + ', ' + n + (n === 1 ? ' entry' : ' entries'));
      b.style.setProperty('--d', max ? (n / max).toFixed(3) : '0');
      b.appendChild(el(doc, 'span', 'mark'));
      b.appendChild(el(doc, 'span', 'y', y === 'undated' ? 'undated' : y));
      if (!n) b.disabled = true;
      rail.appendChild(b);
    });
    markYear(currentYear);
  }

  function markYear(y) {
    currentYear = y;
    var bs = $('rail').querySelectorAll('.yr');
    var active = null;
    for (var i = 0; i < bs.length; i++) {
      var on = bs[i].getAttribute('data-year') === y;
      bs[i].classList.toggle('on', on);
      if (on) { bs[i].setAttribute('aria-current', 'true'); active = bs[i]; } else bs[i].removeAttribute('aria-current');
    }
    var rail = $('rail');
    if (active && rail.scrollWidth > rail.clientWidth + 2) {
      rail.scrollLeft = active.offsetLeft - rail.clientWidth / 2 + active.offsetWidth / 2;
    }
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      renderUntilFull();
      var hs = $('river').querySelectorAll('.year');
      var line = barH() + 40, y = '';
      for (var i = 0; i < hs.length; i++) {
        if (hs[i].getBoundingClientRect().top <= line) y = hs[i].getAttribute('data-year'); else break;
      }
      if (y !== currentYear) {
        markYear(y);
        st.y = y; st.e = '';
        writeHash();
      }
    });
  }

  function drawNow() {
    var b = String(W.built || '');
    var d = b.slice(0, 10);
    $('built').textContent = fmtDate(d) || '';
    var c = W.counts || {};
    var bits = [];
    if (b.length >= 16) bits.push('built ' + b.slice(11, 16));
    if (c.works != null) bits.push(Number(c.works).toLocaleString('en-US') + ' works');
    if (c.lines != null) bits.push(Number(c.lines).toLocaleString('en-US') + ' lines');
    if (c.talks != null) bits.push(Number(c.talks).toLocaleString('en-US') + ' talks');
    if (c.films != null) bits.push(Number(c.films).toLocaleString('en-US') + ' films');
    $('tally').textContent = bits.join(' · ');

    var ol = $('lately');
    var pref = { talk: 't-', film: 'f-', work: 'w-', line: 'l-' };
    var known = {};
    ALL.forEach(function (e) { known[e.id] = e; });
    arr(W.arrivals).filter(function (a) { return a && pref[a.kind] && known[pref[a.kind] + a.id]; }).slice(0, 8).forEach(function (a) {
      var li = el(doc, 'li');
      li.appendChild(el(doc, 'span', 'fact', fmtDate(a.date)));
      li.appendChild(el(doc, 'span', 'kind-word fact', a.kind));
      var e = known[pref[a.kind] + a.id];
      li.appendChild(entryLink(doc, e.id, a.title || (e.ref && (e.ref.title || e.ref.name)) || a.id, 'title'));
      ol.appendChild(li);
    });
    drawOnThisDay();
  }

  function drawOnThisDay() {
    var now = new Date();
    var res = onThisDay(ALL, now.getMonth() + 1, now.getDate(), now.getFullYear());
    var box = $('otd'), ol = $('otd-list');
    ol.textContent = '';
    if (!res.items.length) { box.hidden = true; $('otd-show').hidden = true; return; }
    $('otd-h').textContent = res.mode === 'day'
      ? 'On ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + ', other years'
      : 'This week, other years';
    var shown = res.items.slice(0, 12);
    shown.forEach(function (e) {
      var li = el(doc, 'li', 'otd-' + e.kind);
      var a = el(doc, 'a');
      a.setAttribute('href', '#e=' + encodeURIComponent(e.id));
      a.setAttribute('data-go', e.id);
      a.appendChild(el(doc, 'span', 'fact', res.mode === 'day' ? e.year : fmtDate(e.date)));
      if (e.kind === 'line') {
        a.appendChild(el(doc, 'span', 'his said', e.ref.text));
        if (e.ref.mode === 'spoken' || e.ref.kind === 'Paint talk') a.appendChild(el(doc, 'span', 'fact otd-spoken', 'spoken, transcribed'));
      }
      else if (e.kind === 'work') {
        var f = frame(doc, e.ref, '4rem'); f.className += ' mini'; a.appendChild(f);
        a.appendChild(el(doc, 'span', 'title', e.ref.title || 'Untitled'));
      } else a.appendChild(el(doc, 'span', 'title', e.ref.name || e.ref.title || ''));
      li.appendChild(a);
      ol.appendChild(li);
    });
    if (res.items.length > shown.length) {
      var more = el(doc, 'li', 'fact otd-more', shown.length + ' of ' + res.items.length);
      ol.appendChild(more);
    }
    box.hidden = st.d === 0;
    $('otd-show').hidden = st.d !== 0;
    observe(ol);
  }

  function applyHash(first) {
    var next = parseHash(location.hash, THEMES);
    var changed = next.k !== st.k || next.t !== st.t || next.o !== st.o;
    st.k = next.k; st.t = next.t; st.o = next.o; st.d = next.d;
    $('otd').hidden = st.d === 0 || !$('otd-list').firstChild;
    $('otd-show').hidden = st.d !== 0 || !$('otd-list').firstChild;
    if (changed || first) rebuild();
    if (next.e && goTo(next.e)) return;
    if (next.y) {
      var y = next.y;
      if (firstIndexOfYear(R.items, y) < 0 && y !== 'undated') {
        // Nothing in that year under these filters: stand at the nearest year that has some.
        var idx = nearestIndex(R.items, posKey(y, st.o), st.o);
        if (idx >= 0) y = yearKey(R.items[idx]);
      }
      goToYear(y);
    }
  }

  function wire() {
    doc.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      var tileA = t.closest('a[data-tile]');
      if (tileA && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
        ev.preventDefault();
        var fig = tileA.parentNode;
        var opened = toggleTile(doc, fig, ctx);
        var prev = doc.querySelectorAll('.here');
        for (var i = 0; i < prev.length; i++) prev[i].classList.remove('here');
        if (opened) { fig.classList.add('here'); st.e = fig.id; } else st.e = '';
        for (var j = 0; j < R.items.length; j++) if (R.items[j].id === fig.id) { st.y = yearKey(R.items[j]); markYear(st.y); break; }
        scrollToNode(fig);
        writeHash();
        return;
      }
      var go = t.closest('a[data-go], a[href^="#e="]');
      if (go && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
        var id = go.getAttribute('data-go') || safeDecode(go.getAttribute('href').slice(3));
        if (goTo(id)) ev.preventDefault();
        return;
      }
      var kb = t.closest('button.kind');
      if (kb) { st.k = kb.getAttribute('data-k'); refilter(); return; }
      var th = t.closest('button.theme');
      if (th) {
        st.t = th.getAttribute('data-t');
        $('themes').hidden = true;
        $('themes-btn').setAttribute('aria-expanded', 'false');
        refilter();
        return;
      }
      var yr = t.closest('button.yr');
      if (yr) { goToYear(yr.getAttribute('data-year')); return; }
      var ob = t.closest('button.open');
      if (ob) {
        var wasOpen = ob.getAttribute('aria-expanded') === 'true';
        openTalk(doc, ob, ctx);
        if (wasOpen) scrollToNode(ob.closest('.entry'));
        return;
      }
    });
    $('themes-btn').addEventListener('click', function () {
      var p = $('themes'), open = p.hidden;
      p.hidden = !open;
      this.setAttribute('aria-expanded', open ? 'true' : 'false');
      setBarVar();
    });
    $('order-btn').addEventListener('click', function () {
      st.o = st.o === 'old' ? 'new' : 'old';
      refilter();
    });
    $('otd-hide').addEventListener('click', function () {
      st.d = 0; $('otd').hidden = true; $('otd-show').hidden = false; writeHash();
    });
    $('otd-show').addEventListener('click', function () {
      st.d = 1; $('otd').hidden = false; $('otd-show').hidden = true; writeHash();
    });
    $('to-top').addEventListener('click', function () {
      window.scrollTo(0, 0); st.y = ''; st.e = ''; writeHash();
    });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { setBarVar(); onScroll(); });
    window.addEventListener('hashchange', function () { applyHash(false); });
  }

  function init(world) {
    W = world || {};
    ALL = buildEntries(W);
    THEMES = Object.keys(W.themes || {});
    YEARS = yearsRange(ALL);
    sortedNew = sortEntries(ALL, 'new');
    sortedOld = sortEntries(ALL, 'old');
    var bySlug = {}, talkById = {};
    arr(W.works).forEach(function (w) { if (w && w.slug) bySlug[w.slug] = w; });
    arr(W.talks).forEach(function (t) { if (t && t.id) talkById[t.id] = t; });
    if ('IntersectionObserver' in window) {
      imgIO = new IntersectionObserver(function (es) {
        es.forEach(function (x) { if (x.isIntersecting) { setImg(x.target); imgIO.unobserve(x.target); } });
      }, { rootMargin: '900px 0px' });
      moreIO = new IntersectionObserver(function (es) {
        if (es.some(function (x) { return x.isIntersecting; })) renderUntilFull();
      }, { rootMargin: '1600px 0px' });
      moreIO.observe($('sentinel'));
    }
    st = defaults();
    ctx = { st: st, bySlug: bySlug, talkById: talkById, observe: observe };
    if (reduce) doc.documentElement.classList.add('still');
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (_) {}
    drawNow();
    wire();
    setBarVar();
    applyHash(true);
    if (st.e || st.y) {
      var landed = st.e ? st.e : 'y-' + st.y;
      if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { setBarVar(); scrollToNode($(landed)); });
    }
  }

  fetch('../world.json').then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(init).catch(function (err) {
    var p = el(doc, 'p', 'empty fact', 'The river could not load.');
    $('river').appendChild(p);
    if (typeof console !== 'undefined') console.error(err);
  });
})();
