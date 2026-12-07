#!/usr/bin/env bash
# Build the site with root-relative links and put it on the key-gated preview
# Worker (preview/README.md). Prototypes in preview/prototypes/ are copied in
# beside it at /p/. Never touches the live site.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/archive_now.py
rm -rf preview/public
zola build --base-url / -o preview/public
if [ -d preview/prototypes ]; then mkdir -p preview/public/p && cp -R preview/prototypes/. preview/public/p/; fi
set -a; . "$HOME/.config/cloudflare/torc.env"; set +a
cd preview && npx --yes wrangler@4 deploy
