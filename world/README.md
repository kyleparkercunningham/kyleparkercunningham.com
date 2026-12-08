# The world

One file every prototype reads: `world/out/world.json`, written by
`python3 world/build.py` (not committed; `--offline` reuses the last archive
and film fetch). It is read from the primary stores each time it runs, and
places everything by rule, so the site grows when Kyle's records do: a new
paint talk in daybook is on its works and themes at the next build.

## Shape (frozen 2026-12-07; add fields, never rename)

```
world = {
  built:   "2026-12-07T12:01-07:00",
  counts:  { works, lines, talks, films, talk_words, held_paragraphs },
  works:   [ { slug, title, year, date "YYYY-MM-DD"|"", medium, dims, kind
               ("painting"|"printmaking"|…|""), series [names], thumb (480w url),
               img (960w url), w, h (pixels of the original), color "#rrggbb"
               (dominant), accent "#rrggbb" (most vivid in its palette; added 12-07), alt, text (Kyle's own words on the work, may be ""),
               url (archive page), themes [..], lines [line ids], talks [talk ids] } ],
  lines:   [ { id, text, date "YYYY-MM-DD"|"YYYY"|"", kind ("Instagram",
               "Paint talk", "On a work", …), mode ("written"|"typed"|"spoken"),
               theme, grade 1..3 (3 best), themes [..], works [slugs] } ],
  talks:   [ { id, name, date, place, works [slugs] (daybook's proposal, see
               works_confirmed), works_confirmed false, works_undecided n, themes [..], words,
               heard false, paras [ { t seconds, text, themes [..] } ] } ],
  films:   [ { id, title, date, url (YouTube), thumb, about } ],   // newest 15
  writings:[ { id, title, date, kind, mode, words, themes [..],     // added 12-07; may be []
               paras [ { text, themes [..] } ] } ],
  themes:  { <theme>: { lines [ids], talks [[talk id, paragraph index]], works [slugs],
                        writings [[writing id, paragraph index]] } },
  arrivals:[ { kind "talk"|"film"|"work"|"line", id, date, title } ]  // newest 60
}
```

Whose words: `lines[].text`, `talks[].paras[].text`, `writings[].paras[].text` and `works[].text` are
Kyle's, verbatim (talks are whisper transcripts nobody has checked by ear).
Titles, media, dates and counts are facts. Nothing else in the file is prose.

## The graph

`world.json` also carries `graph`: every thing as a node and every link
between two things as an edge with its kind and its reason. `world/graph.py`
makes it from the screened world only, and its docstring is the shape. Each
kind says who made the link (record, proposal, computed, rule), and a page
that shows a link shows that too. A system that replaces these placeholder
files has only to write the same `world.json`.

## What is automatic and what is not

A talk reaches the world once it is in daybook's `library/talks/talks.json`,
which a session writes when it splits a shoot into talks. From there on
nothing is placed by hand. The link from a talk to a work is daybook's
proposal until Kyle marks it; a talk with several candidates is linked to
none.

## What is held

Paragraphs of a talk that name a private person are dropped and counted
(`counts.held_paragraphs`). Works and passages on the never list are dropped.
Only public works are in the file.

`writings` comes from `world/writings_export.py`, run by hand (it uses the
words index as a finder, as `scripts/said_export.py` does). Paragraphs that
name private people, or touch money or health, are dropped there.
