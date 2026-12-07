#!/usr/bin/env bash
# Build the site with root-relative links and put it on the key-gated preview
# Worker (preview/README.md). Prototypes in preview/prototypes/ are copied in
# beside it at /p/. Never touches the live site.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/archive_now.py
rm -rf preview/public
zola build --base-url / -o preview/public
python3 world/build.py
mkdir -p preview/public/p && cp -RL preview/prototypes/. preview/public/p/ && cp world/out/world.json preview/public/p/world.json
# the built site is the Line prototype: give its pages the switcher too
python3 - <<'PY'
import pathlib
for f in ("preview/public/index.html", "preview/public/said/index.html"):
    p = pathlib.Path(f); s = p.read_text()
    p.write_text(s.replace("</body>", '<link rel="stylesheet" href="/p/shared/base.css"><script src="/p/shared/bar.js" defer></script></body>'))
PY
set -a; . "$HOME/.config/cloudflare/torc.env"; set +a
cd preview && npx --yes wrangler@4 deploy
