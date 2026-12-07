#!/usr/bin/env bash
# One turn of growth: read the stores again, rebuild the world, and put the
# site and its prototypes on the private preview. Safe to run as often as
# wanted; meant to run after daybook's nightly ingest so a talk recorded
# today is on its works and themes tomorrow. It publishes nothing public.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/said_export.py || echo "said: the words index was not readable; keeping the lines as they are" >&2
./preview/deploy.sh
