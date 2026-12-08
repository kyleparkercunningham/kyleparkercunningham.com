#!/usr/bin/env python3
"""Gather Kyle's world into one file every prototype reads: world/out/world.json.

It reads the primary stores, never a derived index: the archive's public API
(works), daybook's talk list and transcripts (paint talks), the site's own
data/said.json (his lines), and YouTube's feed (newest films). Run it again
and whatever is new in those stores is in the world, placed by the same
rules: a talk lands on the works daybook names for it and on the themes its
own words touch. Nobody places anything by hand; that is the growth.

The output is not committed (it holds transcripts nobody has heard against
the tape) and is deployed only to the key-gated preview.

    python3 world/build.py            # write world/out/world.json
    python3 world/build.py --offline  # reuse the last archive and film fetch
"""
import json, re, sys, urllib.request, datetime, hashlib
import graph
from pathlib import Path
import talks as talks_reader
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import hold

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = HERE / "out"
ARCHIVE = "https://archive.kyleparkercunningham.com"
UA = {"User-Agent": "kpc-site-build"}
YT_CHANNEL = "https://www.youtube.com/@kyleparkercunningham"

# A paragraph that names a private person is held, counted, and never written.
# The lists are outside the repo (scripts/hold.py).
PEOPLE = hold.rx("talk_people", 0)
NEVER = hold.rx("never")

# Theme -> the words that put a passage on it. The themes are the ones his
# short lines were sorted into; the words are plain and may be added to.
THEMES = {
    "painting": r"\bpaint(ing|ings|ed|s)?\b|\bbrush|\bcanvas|\blinen\b|\bgesso",
    "making": r"\bmak(e|es|ing)\b|\bbuild|\bbuilt\b|\bhand-?bound|\bbound by hand|\btinker",
    "time": r"\btime\b|\bmoments?\b|\byears? ago\b|\bancient\b",
    "memory": r"\bmemor(y|ies)\b|\bremember|\breminisc",
    "machines": r"\brobot|\bmachine|\bAI\b|\btechnolog|\bdrone|\bcomputer|\bStarlink",
    "future": r"\bfutur",
    "animals": r"\banimal|\bbison|\belephant|\bgiraffe|\bwhale|\bcrane|\bhorse|\bdinosaur|\brhino|\bmammoth",
    "sky": r"\bsky\b|\bskies\b|\bcloud|\batmospher",
    "land": r"\blandscape|\bmountain|\bdesert|\bcanyon|\bvolcan|\brange\b|\bland\b",
    "stone": r"\bstone|\bmarble|\brock\b|\brocks\b",
    "books": r"\bbooks?\b|\bbookbinding|\bbind(ing)?\b|\bprinted\b|\blibrary\b",
    "colour": r"\bcolou?r|\bwhite\b|\borange\b|\bblue\b|\byellow\b|\bpurple\b|\bgreen\b",
    "light": r"\blight\b|\blamp|\bglow",
    "fire": r"\bfire\b|\bwildfire|\bburn",
    "survival": r"\bsurviv|\bnomad|\btent\b",
    "place": r"\bTruth or Consequences\b|\bNew Mexico\b|\bIndia\b|\bMontana\b|\bWyoming\b|\btown\b",
    "abstraction": r"\babstract|\bgeometr|\btriangle|\bshapes?\b|\blines?\b",
    "work": r"\bwork(ing)?\b|\bstudio\b|\bchores\b",
    "climate": r"\bclimate|\bdrought|\bflood",
    "mind": r"\bmind\b|\bbrain\b|\bthink(ing)?\b|\bidea",
}
# Business notices and appeals are his but are not him talking about the work.
WRITING_SKIP = {"art-teaching-2021", "technical-notes-evolution-2023", "three-blue-corn-raffle"}
# A document's file name is not a title. These are plain labels of fact
# (the 2023 one is the document's own heading); Kyle's to change.
WRITING_TITLE = {
    "draft-started-may-1-by-kyle-2019": "A draft started on the first of May",
    "kyle-on-why-t-or-c-2019": "Why Truth or Consequences",
    "torc-film-kickstarter-2019": "Text for a film about the cranes",
    "sundance-interview-draft-2019": "Answers for an interview, a draft",
    "migrations-book-2020": "Migrations",
    "untitled-document": "Advice to my twenty year old self",
    "swc-final-2022": "A statement, 2022",
    "swc-radical-futures-animistic-futurism-2024": "Animistic futurism",
    "kpc-interview-transcript-2026-06-13": "An interview, 13 June 2026",
    "cyclic-repetition-1-raw-transcript": "On Cyclic Repetition, spoken",
    "kpc-conversation-2026-09-27-ai-style-and-the-life": "AI, style, and the life as the work",
}

THEME_RX = {k: re.compile(v, re.I) for k, v in THEMES.items()}

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
        return r.read()

def cached(name, fetch, offline):
    p = OUT / "cache" / name
    if offline and p.exists():
        return json.loads(p.read_text())
    try:
        d = fetch()
        p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(d))
        return d
    except Exception as e:
        if p.exists():
            print(f"  {name}: {e}; using the last copy", file=sys.stderr)
            return json.loads(p.read_text())
        raise

def fetch_works():
    out, page = [], 1
    while True:
        d = json.loads(get(f"{ARCHIVE}/api/v1/works?per_page=100&page={page}"))
        out += d["works"]
        if len(out) >= d["total"] or not d["works"]: break
        page += 1
    return out

def fetch_films():
    html = get(YT_CHANNEL).decode("utf-8", "replace")
    m = re.search(r'"(?:channelId|externalId)":"(UC[\w-]{22})"', html)
    if not m: raise RuntimeError("no channel id on the channel page")
    xml = get(f"https://www.youtube.com/feeds/videos.xml?channel_id={m.group(1)}").decode()
    films = []
    for e in re.findall(r"<entry>(.*?)</entry>", xml, re.S):
        g = lambda rx: (re.search(rx, e, re.S) or [None, ""])[1]
        vid = g(r"<yt:videoId>(.*?)</yt:videoId>")
        films.append({"id": vid, "title": g(r"<title>(.*?)</title>"), "date": g(r"<published>(.*?)</published>")[:10],
                      "url": f"https://www.youtube.com/watch?v={vid}", "thumb": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
                      "about": g(r"<media:description>(.*?)</media:description>")[:400]})
    return films

def accent(palette):
    """The most vivid colour in a work's palette: its dominant colour is often the paper."""
    best, score = "", -1
    for c in palette:
        h = c.get("hex", "")
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", h): continue
        r, g, b = (int(h[i:i+2], 16) / 255 for i in (1, 3, 5))
        mx, mn = max(r, g, b), min(r, g, b)
        l = (mx + mn) / 2
        sat = 0 if mx == mn else (mx - mn) / (1 - abs(2 * l - 1))
        sc = sat * (1 - abs(l - 0.5) * 1.2) + 0.15 * c.get("fraction", 0)
        if sc > score: best, score = h, sc
    return best

def themes_of(text):
    return [k for k, rx in THEME_RX.items() if rx.search(text)]

def norm(s):
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()

def main():
    offline = "--offline" in sys.argv
    OUT.mkdir(exist_ok=True)

    # works
    raw = cached("works.json", fetch_works, offline)
    works, by_id, by_title = [], {}, {}
    for w in raw:
        if w.get("artist") not in (None, "kyle"): continue
        im = w.get("primary_image") or {}
        mid = next((s["url"] for s in im.get("srcset", []) if s["width"] == 960), im.get("url", ""))
        text = w.get("description") or ""
        terms = w.get("terms") or {}
        dims = w.get("dimensions") or {}
        if NEVER.search(w["title"] + " " + text): continue
        rec = {
            "slug": w["slug"], "title": w["title"], "year": (w.get("date") or {}).get("year"),
            "date": (w.get("date") or {}).get("made") or "", "medium": w.get("medium") or "",
            "dims": (f'{round(dims["height_in"],1):g} × {round(dims["width_in"],1):g} in' if dims.get("height_in") and dims.get("width_in") else dims.get("note") or ""),
            "kind": (terms.get("category") or [{}])[0].get("slug", ""),
            "series": [x["name"] for x in terms.get("series", [])] + [x["name"] for x in terms.get("collection", [])],
            "thumb": im.get("thumb_url", ""), "img": mid, "w": im.get("width"), "h": im.get("height"),
            "color": im.get("dominant_color") or "", "accent": accent(im.get("palette") or []), "alt": im.get("alt") or "",
            "text": text, "url": f"{ARCHIVE}/works/{w['slug']}",
            "themes": themes_of(w["title"] + " " + text), "lines": [], "talks": [],
        }
        works.append(rec); by_id[w["id"]] = rec; by_title.setdefault(norm(w["title"]), rec)
    by_slug = {w["slug"]: w for w in works}

    # his lines
    said = json.loads((ROOT / "data/said.json").read_text())["lines"]
    sp = OUT / "cache/said-sources.json"
    said_src = json.loads(sp.read_text()) if sp.exists() else {}
    lines = []
    for q in said:
        l = {k: q[k] for k in ("id", "text", "date", "kind", "mode", "theme", "grade")}
        l["themes"] = sorted(set(([q["theme"]] if q["theme"] in THEMES else []) + themes_of(q["text"])))
        l["works"] = []
        src = said_src.get(q["id"], {"store": "", "ref": "", "title": ""})
        w = None
        if src["store"] == "oeuvre":
            w = by_id.get(src["ref"].split("/")[-1])
        if not w and q["kind"] == "On a work":
            w = by_title.get(norm(re.sub(r"\s+—.*$", "", src["title"])))
        if w:
            l["works"].append(w["slug"]); w["lines"].append(q["id"])
        lines.append(l)

    # paint talks
    tk, _ = talks_reader.load()
    talks, held = [], 0
    for t in tk:
        paras = []
        for p in t["paras"]:
            if PEOPLE.search(p["text"]) or NEVER.search(p["text"]):
                held += 1; continue
            paras.append({"t": p["t"], "text": p["text"], "themes": themes_of(p["text"])})
        if not paras: continue
        # daybook's candidates are proposals "for Kyle to choose"; he has marked none
        # yet. A talk with exactly one public candidate is linked, and says so;
        # one with several is left on its themes only until he picks.
        pub = [s for s in t["candidates"] if s in by_slug]
        on = pub if len(pub) == 1 else []
        rec = {"id": t["id"], "name": t["name"], "date": t["date"], "place": t["place"], "works": on,
               "themes": sorted({x for p in paras for x in p["themes"]}), "paras": paras,
               "words": sum(len(p["text"].split()) for p in paras), "heard": False,
               "works_confirmed": False, "works_undecided": len(pub) if len(pub) > 1 else 0}
        for s in on: by_slug[s]["talks"].append(t["id"])
        talks.append(rec)

    films = cached("films.json", fetch_films, offline)

    # his longer writing and interview answers, if the hand-run export is here
    writings = []
    wp = OUT / "cache/writings.json"
    if wp.exists():
        for d in json.loads(wp.read_text()):
            if d["id"] in WRITING_SKIP: continue
            paras = [{"text": t, "themes": themes_of(t)} for t in d["paras"]]
            writings.append({"id": d["id"], "title": WRITING_TITLE.get(d["id"], d["title"]), "date": d["date"], "kind": d["kind"],
                             "mode": d["mode"], "words": d["words"], "themes": sorted({x for p in paras for x in p["themes"]}), "paras": paras})

    # the themes, as places everything lands
    themes = {}
    for k in THEMES:
        themes[k] = {
            "lines": [l["id"] for l in lines if k in l["themes"]],
            "talks": [[t["id"], i] for t in talks for i, p in enumerate(t["paras"]) if k in p["themes"]],
            "works": [w["slug"] for w in works if k in w["themes"]],
            "writings": [[d["id"], i] for d in writings for i, p in enumerate(d["paras"]) if k in p["themes"]],
        }

    # the newest things, so a page can show what just arrived without knowing why
    arrivals = sorted(
        [{"kind": "talk", "id": t["id"], "date": t["date"], "title": t["name"]} for t in talks] +
        [{"kind": "writing", "id": d["id"], "date": d["date"], "title": d["title"]} for d in writings if len(d["date"]) == 10] +
        [{"kind": "film", "id": f["id"], "date": f["date"], "title": f["title"]} for f in films] +
        [{"kind": "work", "id": w["slug"], "date": w["date"], "title": w["title"]} for w in works if w["date"]] +
        [{"kind": "line", "id": l["id"], "date": l["date"], "title": l["text"][:80]} for l in lines if len(l["date"]) == 10],
        key=lambda a: a["date"], reverse=True)[:60]

    world = {
        "built": datetime.datetime.now().astimezone().isoformat(timespec="minutes"),
        "counts": {"works": len(works), "lines": len(lines), "talks": len(talks), "films": len(films),
                   "talk_words": sum(t["words"] for t in talks), "held_paragraphs": held,
                   "writings": len(writings), "writing_words": sum(d["words"] for d in writings)},
        "works": works, "lines": lines, "talks": talks, "films": films, "writings": writings, "themes": themes, "arrivals": arrivals,
        "graph": graph.build(works, lines, talks, films, writings),
    }
    (OUT / "world.json").write_text(json.dumps(world, ensure_ascii=False, separators=(",", ":")))
    c = world["counts"]
    print(f"world: {c['works']} works, {c['lines']} lines, {c['talks']} talks ({c['talk_words']} words, {held} paragraphs held), {c['films']} films, {c['writings']} writings ({c['writing_words']} words); "
          f"{(OUT / 'world.json').stat().st_size // 1024} KB")
    print("  works with a talk:", sum(1 for w in works if w["talks"]), "· works with his lines:", sum(1 for w in works if w["lines"]),
          "· works with his text:", sum(1 for w in works if w["text"]))
    by, reach = graph.census(world["graph"])
    print("  links:", ", ".join(f"{k} {n}" for k, n in by.most_common()))
    print("  things with a link beyond their own talk or piece:", ", ".join(f"{k} {a}/{b}" for k, (a, b) in reach.items()))
    for k, v in themes.items():
        print(f"  {k:12s} {len(v['lines']):4d} lines {len(v['talks']):4d} talk passages {len(v['works']):4d} works")

if __name__ == "__main__":
    main()
