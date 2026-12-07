#!/usr/bin/env python3
"""Write data/said.json: Kyle's short lines, verbatim, each with its source.

Run by hand on the Mac, never in the build. It reads lab/concordance's index
as a finder only (the site must not depend on it: concordance
ARCHITECTURE.md), and the file it writes is the site's own committed copy.
Each line carries its date, its kind and whether it was written, typed or
spoken. Where exactly it comes from (a brain path, a daybook capture, a work)
is written to world/out/cache/said-sources.json, which stays on the Mac: the
repository is public and those paths name unpublished documents.

Which rules may show is decided here, on Kyle's words of 2026-12-07: "use
paint talks quotations", "be liberal with what you use - i'll turn you back
if it's too far". Text messages, phone calls, the notebooks, lines typed to
Claude and anything he took down stay out. HELD lists what never goes out.

    python3 scripts/said_export.py [path/to/concordance.sqlite]
"""
import json, re, sqlite3, sys, hashlib
from pathlib import Path
import hold

ROOT = Path(__file__).resolve().parent.parent
DB = sys.argv[1] if len(sys.argv) > 1 else str(ROOT.parent.parent / "lab/concordance/concordance.sqlite")

# rule -> the plain label a reader sees
SHOW = {
    "brain.instagram-post": "Instagram",
    "brain.instagram-story": "Instagram story",
    "brain.instagram-comment": "Instagram, in reply",
    "brain.repo-published": "From his websites",
    "brain.repo-catalogue": "On a work",
    "brain.interview-answer": "Interview",
    "brain.doc-published": "Published writing",
    "brain.own-public": "Writing",
    "brain.note-public": "Writing, unpublished until now",
    "brain.doc-unpublished": "Writing, unpublished until now",
    "oeuvre.published-site": "On a work",
    "oeuvre.published-tag": "Wall tag",
    "oeuvre.talk-published": "Paint talk",
    "daybook.caption": "Film caption",
    "daybook.said-shown": "Said to camera",
    "daybook.paint-talk": "Paint talk",
    "daybook.paint-talk-series": "Paint talk",
    "daybook.to-camera": "Said to camera",
}
# Never out, whatever the rule, plus people: a line that names or addresses
# someone waits for a later pass. The list itself is outside the repo (hold.py).
HELD = hold.rx("lines")

def main():
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    rows = con.execute(
        "SELECT text, grade, theme, source, store, ref, locator, title, said_on, mode, visibility_rule "
        "FROM stickful_text WHERE status='kept'"
    ).fetchall()
    out, held, skipped, seen, sources = [], 0, {}, set(), {}
    for text, grade, theme, source, store, ref, locator, title, said_on, mode, rule in rows:
        if rule not in SHOW:
            skipped[rule] = skipped.get(rule, 0) + 1
            continue
        text = " ".join(text.split())
        if HELD.search(text):
            held += 1
            continue
        key = re.sub(r"\W+", "", text.lower())
        if key in seen:
            continue
        seen.add(key)
        out.append({
            "id": hashlib.sha256(key.encode()).hexdigest()[:10],
            "text": text,
            "date": (said_on or "")[:10],
            "year": (said_on or "")[:4],
            "mode": mode,
            "kind": SHOW[rule],
            "theme": theme or "",
            "grade": grade or 1,
            "first_shown_here": rule in ("brain.note-public", "brain.doc-unpublished",
                                         "daybook.paint-talk", "daybook.paint-talk-series", "daybook.to-camera"),
        })
        sources[out[-1]["id"]] = {"store": store, "ref": ref, "at": locator, "title": title or ""}
    out.sort(key=lambda q: (q["date"] or "0000", q["id"]))
    # where each line comes from: kept on the Mac only (world/out is not committed)
    priv = ROOT / "world/out/cache/said-sources.json"
    priv.parent.mkdir(parents=True, exist_ok=True)
    priv.write_text(json.dumps(sources, ensure_ascii=False, indent=1))
    (ROOT / "data/said.json").write_text(json.dumps({"count": len(out), "lines": out}, ensure_ascii=False, indent=1) + "\n")
    # The slim copy pages fetch: [id, text, date, kind, mode, theme, grade].
    slim = [[q["id"], q["text"], q["date"], q["kind"], q["mode"], q["theme"], q["grade"]] for q in out]
    (ROOT / "static/said.json").write_text(json.dumps(slim, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"said: {len(out)} lines written, {held} held by the screen")
    for r, n in sorted(skipped.items(), key=lambda x: -x[1]):
        print(f"  left out {n:4d}  {r}")

if __name__ == "__main__":
    main()
