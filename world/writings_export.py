#!/usr/bin/env python3
"""Write world/out/cache/writings.json: Kyle's longer writing and interview
answers, whole, paragraph by paragraph, for the world file.

Run by hand on the Mac, like scripts/said_export.py: it uses lab/concordance
as a finder for which stretches of a brain document are his own words (the
brain's notes sit in the same files), and the result is a copy the build
reads. It is never committed: most of this writing was unpublished, and the
site's repo is public.

    python3 world/writings_export.py
"""
import json, re, sqlite3, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import hold
HERE = Path(__file__).resolve().parent
DB = HERE.parents[2] / "lab/concordance/concordance.sqlite"
RULES = {"brain.doc-unpublished": "Writing, unpublished until now", "brain.note-public": "Writing, unpublished until now",
         "brain.own-public": "Typed, in conversation", "brain.doc-published": "Published writing",
         "brain.interview-answer": "Interview, spoken"}
# A paragraph naming a private person, or about money or health, is dropped
# and counted. The list is outside the repo (scripts/hold.py).
HOLD = hold.rx("writings")
QUOTED = re.compile(r"^\**\s*[“\"].*[”\"]\s*\**$", re.S)

def main():
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    rows = con.execute(
        "SELECT ref, title, said_on, mode, visibility_rule, locator, text FROM passage "
        f"WHERE source='brain' AND visibility_rule IN ({','.join('?'*len(RULES))})", list(RULES)).fetchall()
    docs = {}
    for ref, title, said_on, mode, rule, loc, text in rows:
        m = re.match(r"chars:(\d+)", loc or "")
        d = docs.setdefault(ref, {"ref": ref, "title": title or "", "date": (said_on or "")[:10], "mode": mode, "kind": RULES[rule], "p": []})
        d["p"].append((int(m.group(1)) if m else 0, text.strip()))
    out, held, quoted = [], 0, 0
    for d in docs.values():
        paras = []
        for _, t in sorted(d["p"]):
            if HOLD.search(t): held += 1; continue
            # a paragraph that is one quotation, start to end, is someone else's sentence
            if QUOTED.match(t.strip()): quoted += 1; continue
            paras.append(t)
        words = sum(len(p.split()) for p in paras)
        if words < 120: continue
        slug = re.sub(r"[^a-z0-9]+", "-", Path(d["ref"]).stem.lower()).strip("-")
        out.append({"id": slug, "title": d["title"], "date": d["date"], "mode": d["mode"], "kind": d["kind"],
                    "source": d["ref"], "words": words, "paras": paras})
    out.sort(key=lambda d: d["date"] or "0")
    p = HERE / "out/cache/writings.json"; p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print(f"writings: {len(out)} pieces, {sum(d['words'] for d in out)} words, {held} paragraphs held, {quoted} dropped as quotations of others")
    for d in out: print(f"  {d['date'] or '----':10s} {d['words']:5d}  {d['title'][:70]}")

if __name__ == "__main__":
    main()
