"""The links between things, each with who made it and why.

Computed only from the world that build.py has already screened, never from
the sources, so nothing held can come back in through a link.

  nodes  "w:<slug>" a work · "l:<id>" a line · "t:<talk>.<n>" a talk passage
         "p:<writing>.<n>" a paragraph of writing · "f:<id>" a film
  edges  [a, b, kind, why]   a and b are positions in nodes; undirected
  kinds  kind -> {by, says}  by is who made the link:
           record    the archive or the line's own source says so
           proposal  daybook's reading, not yet Kyle's say
           computed  arithmetic over his words, dates and colours
           rule      the theme rules: only for a thing with fewer than three
                     other links, so nothing is an island

Themes are not edges: they are in world["themes"] and are a rule's doing.
"""
import collections, math, re, zlib

KINDS = {
    "of":     {"by": "record",   "says": "said of this work"},
    "series": {"by": "record",   "says": "same series"},
    "about":  {"by": "proposal", "says": "may be about this work"},
    "talk":   {"by": "computed", "says": "same talk"},
    "piece":  {"by": "computed", "says": "same piece of writing"},
    "day":    {"by": "computed", "says": "same day"},
    "words":  {"by": "computed", "says": "both say"},
    "colour": {"by": "computed", "says": "near in colour"},
    "word":   {"by": "rule",     "says": "stand on the same words"},
}
STOP = set("""about above after again also always another around because been before being both could does doing done down
each even every from going gonna have having here into just kind know like little look made make many maybe more most much
never only other over really right same some something sort still such than that their them then there these they thing
things think this those through very want well were what when where which while will with would yeah your youre thats
dont didnt cant its ive actually different first back come came getting goes good great keep long lots need okay
course trying interesting struck handle painting paintings paint painted work works working talk piece pieces time year years today kyle cunningham parker""".split())
WORD = re.compile(r"[a-z][a-z']{3,}")
PER = 4          # links by shared words kept per thing
RARE = 10        # a word counts when at most this many things say it

def toks(s): return {w.replace("'", "") for w in WORD.findall(s.lower())} - STOP

def lab(hexc):
    r, g, b = (int(hexc[i:i+2], 16) / 255 for i in (1, 3, 5))
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    r, g, b = f(r), f(g), f(b)
    x, y, z = (.4124*r + .3576*g + .1805*b) / .9505, .2126*r + .7152*g + .0722*b, (.0193*r + .1192*g + .9505*b) / 1.089
    g_ = lambda t: t ** (1/3) if t > .008856 else 7.787 * t + 16/116
    return 116*g_(y) - 16, 500*(g_(x) - g_(y)), 200*(g_(y) - g_(z))

def build(works, lines, talks, films, writings):
    nodes, at, text, day, group, th = [], {}, {}, {}, {}, {}
    def add(i, t="", d="", grp=None, themes=()):
        at[i] = len(nodes); nodes.append(i); text[i] = t; group[i] = grp; th[i] = set(themes)
        if len(d or "") == 10: day[i] = d
    for w in works: add("w:" + w["slug"], w["title"] + " " + (w["text"] or ""), w["date"] or "", None, w["themes"])
    for l in lines: add("l:" + l["id"], l["text"], l["date"], None, l["themes"])
    for t in talks:
        for n, p in enumerate(t["paras"]): add(f"t:{t['id']}.{n}", p["text"], t["date"], "t:" + t["id"], p["themes"])
    for d in writings:
        for n, p in enumerate(d["paras"]): add(f"p:{d['id']}.{n}", p["text"], d["date"], "p:" + d["id"], p["themes"])
    for f in films: add("f:" + f["id"], f["title"] + " " + f["about"], f["date"])

    edges, seen = [], set()
    def link(a, b, kind, why=""):
        if a == b or a not in at or b not in at: return
        k = (min(at[a], at[b]), max(at[a], at[b]), kind)
        if k in seen: return
        seen.add(k); edges.append([k[0], k[1], kind, why])

    # what the records say
    for l in lines:
        for s in l["works"]: link("l:" + l["id"], "w:" + s, "of")
    by_series = collections.defaultdict(list)
    for w in works:
        for s in (w["series"] or []): by_series[s if isinstance(s, str) else s.get("name", "")].append(w["slug"])
    for s, ws in by_series.items():
        for i, a in enumerate(ws):                      # a ring, not every pair
            if len(ws) > 1: link("w:" + a, "w:" + ws[(i + 1) % len(ws)], "series", s)
    # daybook's proposals
    for t in talks:
        for s in t["works"]: link(f"t:{t['id']}.0", "w:" + s, "about")
    # neighbours inside one talk or one piece of writing
    for t in talks:
        for n in range(len(t["paras"]) - 1): link(f"t:{t['id']}.{n}", f"t:{t['id']}.{n+1}", "talk", t["name"])
    for d in writings:
        for n in range(len(d["paras"]) - 1): link(f"p:{d['id']}.{n}", f"p:{d['id']}.{n+1}", "piece", d["title"])
    # the same day, across kinds only (two passages of one talk already touch)
    by_day = collections.defaultdict(list)
    for i, d in day.items(): by_day[d].append(i)
    for d, ids in by_day.items():
        heads = [i for i in ids if not (group[i] and not i.endswith(".0"))]
        if len(heads) > 12: continue                    # a bulk-dated day says nothing
        for x in range(len(heads)):
            for y in range(x + 1, len(heads)):
                if heads[x][0] != heads[y][0]: link(heads[x], heads[y], "day", d)
    # the same uncommon words
    T = {i: toks(t) for i, t in text.items()}
    df = collections.Counter(w for s in T.values() for w in s)
    said = collections.defaultdict(list)
    for i, s in T.items():
        for w in s:
            if 2 <= df[w] <= RARE: said[w].append(i)
    score = collections.defaultdict(lambda: [0.0, []])
    for w, ids in said.items():
        idf = math.log(len(T) / df[w])
        for x in range(len(ids)):
            for y in range(x + 1, len(ids)):
                a, b = ids[x], ids[y]
                if group[a] and group[a] == group[b]: continue
                k = (a, b) if at[a] < at[b] else (b, a)
                score[k][0] += idf; score[k][1].append((idf, w))
    best = collections.defaultdict(list)
    for (a, b), (sc, ws) in score.items():
        best[a].append((sc, b, ws)); best[b].append((sc, a, ws))
    for a, c in best.items():
        for sc, b, ws in sorted(c, key=lambda x: -x[0])[:PER]:
            # one shared word is a link only when hardly anything else says it
            if len(ws) < 2 and df[ws[0][1]] > 3: continue
            link(a, b, "words", ", ".join(w for _, w in sorted(ws, reverse=True)[:3]))
    # works near in colour
    col = [(w["slug"], lab(w["accent"] or w["color"])) for w in works
           if re.fullmatch(r"#[0-9a-fA-F]{6}", w["accent"] or w["color"] or "")]
    for s, c in col:
        near = sorted(((sum((p - q) ** 2 for p, q in zip(c, c2)), s2) for s2, c2 in col if s2 != s))[:2]
        for dist, s2 in near:
            if dist < 15 ** 2: link("w:" + s, "w:" + s2, "colour")
    # nothing is an island: a thing with few links meets what shares its themes
    deg = collections.Counter()
    for a, b, _, _ in edges: deg[a] += 1; deg[b] += 1
    for i in list(nodes):
        if deg[at[i]] >= 3 or not th[i]: continue
        c = sorted(((len(th[i] & th[j]) + (0.5 if j[0] != i[0] else 0), zlib.crc32((i + j).encode()), j)
                    for j in nodes if j != i and th[i] & th[j] and group[j] != (group[i] or i)), reverse=True)[:3]
        for _, _, j in c: link(i, j, "word", ", ".join(sorted(th[i] & th[j])[:3]))
    return {"nodes": nodes, "kinds": KINDS, "edges": edges}

def census(g):
    by = collections.Counter(e[2] for e in g["edges"])
    touched = collections.defaultdict(set)
    for a, b, k, _ in g["edges"]:
        if k not in ("talk", "piece"): touched[g["nodes"][a][0]].add(a); touched[g["nodes"][b][0]].add(b)
    total = collections.Counter(n[0] for n in g["nodes"])
    return by, {k: (len(touched[k]), total[k]) for k in total}
