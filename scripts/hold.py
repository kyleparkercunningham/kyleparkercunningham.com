"""The hold lists: what the exporters and the world build keep back.

They are regular expressions naming private people and works that are never
published, so they live outside this repository, which is public:
~/.config/kpc-site/hold.json on the Mac. Nothing here runs without that
file; an exporter that cannot screen must not export.
"""
import json, re, sys
from pathlib import Path

PATH = Path.home() / ".config/kpc-site/hold.json"

def load():
    if not PATH.exists():
        sys.exit(f"no hold list at {PATH}: refusing to export or build without the screen")
    return json.loads(PATH.read_text())

def rx(key, flags=re.I):
    return re.compile(load()[key], flags)
