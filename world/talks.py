"""Read the paint talks from daybook: the talk list it keeps in git and the
whisper transcripts in its database (opened read-only). daybook is the
authority; nothing here is written back."""
import json, re, sqlite3
from pathlib import Path

DAYBOOK = Path(__file__).resolve().parents[3] / "daybook"

def paragraphs(con, capture, t_from=None, t_to=None, gaps=()):
    rows = con.execute(
        "SELECT t_in, t_out, text FROM transcript_line WHERE capture_id=? ORDER BY source, t_in", (capture,)
    ).fetchall()
    # one whisper source per capture is the rule; if there are several, keep the last
    src = con.execute("SELECT source FROM transcript_line WHERE capture_id=? ORDER BY source DESC LIMIT 1", (capture,)).fetchone()
    if src:
        rows = con.execute(
            "SELECT t_in, t_out, text FROM transcript_line WHERE capture_id=? AND source=? ORDER BY t_in", (capture, src[0])
        ).fetchall()
    out, cur, start, last = [], [], None, None
    def flush():
        nonlocal cur, start
        if cur:
            out.append({"t": round(start, 1), "text": " ".join(cur)})
        cur, start = [], None
    for t_in, t_out, text in rows:
        if t_from is not None and t_out < t_from: continue
        if t_to is not None and t_in > t_to: continue
        text = " ".join(text.split())
        if not text: continue
        if last is not None and (t_in - last > 2.2 or sum(len(x) for x in cur) > 420) and re.search(r"[.?!]$", cur[-1] if cur else "."):
            flush()
        if start is None: start = t_in
        cur.append(text); last = t_out
    flush()
    return out

def load():
    lib = json.loads((DAYBOOK / "library/talks/talks.json").read_text())
    con = sqlite3.connect(f"file:{DAYBOOK / 'data/daybook.db'}?mode=ro", uri=True)
    talks = []
    for t in lib["talks"]:
        paras = []
        for p in t.get("pieces", []):
            paras += paragraphs(con, p["capture"], p.get("from"), p.get("to"))
        talks.append({
            "id": t["id"], "name": t["name"], "date": t["recorded_on"], "place": t.get("place", ""),
            "candidates": t.get("candidates", []), "reading": t.get("note", ""), "paras": paras,
        })
    return talks, lib.get("works", {})

if __name__ == "__main__":
    import collections
    talks, works = load()
    words = sum(len(p["text"].split()) for t in talks for p in t["paras"])
    print(len(talks), "talks", sum(len(t["paras"]) for t in talks), "paragraphs", words, "words", sum(1 for t in talks if not t["paras"]), "empty")
    c = collections.Counter(); ex = {}
    for t in talks:
        for p in t["paras"]:
            for m in re.finditer(r"(?<![.!?]\s)(?<!^)\b([A-Z][a-z]{2,})\b", p["text"]):
                c[m.group(1)] += 1; ex.setdefault(m.group(1), p["text"][max(0, m.start()-40):m.end()+30])
    for w, n in sorted(c.items()): print(n, w, "|", ex[w])
