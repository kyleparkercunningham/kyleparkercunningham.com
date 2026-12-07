#!/usr/bin/env python3
"""Write data/archive.json: what the archive holds today.

The catalogue of record is archive.kyleparkercunningham.com. This site's own
content/oeuvre is a July 2026 copy, so any count or "recent work" taken from
it goes stale the day a work is published. The front page and the footer read
this file instead: the total, the counts by category, and the newest works.

If the archive cannot be reached the committed copy is kept and the build goes
on with it; a stale count beats no site.
"""
from __future__ import annotations

import datetime
import json
import pathlib
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "archive.json"
ARCHIVE = "https://archive.kyleparkercunningham.com"
API = ARCHIVE + "/api/v1/works?per_page=100&page={}"
UA = "kpc-site-archive-now/1 (+https://kyleparkercunningham.com)"
NEWEST = 8


def fetch() -> list[dict]:
    works: list[dict] = []
    page = 1
    while True:
        req = urllib.request.Request(API.format(page), headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as r:
            d = json.load(r)
        works += d["works"]
        if len(works) >= d["total"] or not d["works"]:
            return works
        page += 1


def main() -> int:
    try:
        works = fetch()
    except Exception as e:  # network, shape: keep what we have
        print(f"archive_now: could not read the archive ({e}); keeping {OUT.name}", file=sys.stderr)
        return 0 if OUT.exists() else 1

    by_category: dict[str, int] = {}
    for w in works:
        for c in w["terms"].get("category", []):
            by_category[c["slug"]] = by_category.get(c["slug"], 0) + 1

    # Newest by the date the work was made, then by title so the order is stable.
    dated = [w for w in works if w["date"].get("made") and w.get("primary_image")]
    dated.sort(key=lambda w: w["title"])
    dated.sort(key=lambda w: w["date"]["made"], reverse=True)
    newest = [
        {
            "title": w["title"],
            "url": f"{ARCHIVE}/works/{w['slug']}",
            "year": w["date"]["display"],
            "medium": w.get("medium") or "",
            "thumb": w["primary_image"]["thumb_url"],
        }
        for w in dated[:NEWEST]
    ]
    OUT.write_text(
        json.dumps(
            {
                "fetched": datetime.date.today().isoformat(),
                "total": len(works),
                "by_category": dict(sorted(by_category.items())),
                "newest": newest,
            },
            indent=1,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"archive_now: {len(works)} works, {len(newest)} newest")
    return 0


if __name__ == "__main__":
    sys.exit(main())
