"""settings.json: the defaults and reading/writing them. Pure Python, so tests can import it without Qt."""
from __future__ import annotations

import json

from .. import store
from ..config import Paths
from . import tokens

DEFAULTS = {"theme": "timeless",
            "ruleset": "forever",     # forever (1.60.1) | midnight (Retail)
            "web_theme": "notebook",  # notebook (4A Field Notebook)
            "web_mode": "auto",       # day | night | auto (Parchment Day <-> Midnight Inkwell Dark)
            "motion": True,           # the debrief's short entrance (number ticks, bars grow, circles draw on)
            "mode": "auto",           # day | night | auto (follow the OS, legacy Qt)
            "sound_enabled": False,   # optional crisp UI/overlay Web Audio cues (off by default)
            "sound_volume": 0.4,
            "overlay": True,          # the card after each fight
            "overlay_compact": False, # 1-line compact overlay bar mid-pull
            "overlay_dungeons": False,    # only after fights in dungeons and raids
            "overlay_seconds": 12,
            "overlay_keep": False,    # stay up, updated after each fight, instead of fading out
            "overlay_side": "right",
            "overlay_spot": None,     # [x, y] where it was dragged (fractions of the WoW window); None: overlay_side
            "share_style": "arcade",  # arcade (5H) | foil (2H)
            "texture": None,          # None: follow dips-Core's own setting; True/False: your pick here
            "texture_alpha": None,
            "wow_folder": None,       # None: --wow, DIPS_WOW or the default (config.paths reads these two)
            "logs_folder": None,      # None: <wow folder>\Logs
            "web_prices": False,      # live/webprices.py: no network unless this is on
            "web_server": "forever-us",   # forever-us | forever-eu
            "web_realm": "pvp",       # pve | pvp | rp | rp-pvp, joined to the server as wowauctions.net's realm slug
            "web_faction": "alliance",
            "undermine_key": ""}      # your own Undermine Exchange API key


def load(paths: Paths) -> dict:
    out = dict(DEFAULTS)
    f = paths.data_dir / "settings.json"
    if f.exists():
        try:
            saved = json.loads(f.read_text(encoding="utf-8"))
            if isinstance(saved, dict):
                out.update({k: v for k, v in saved.items() if k in DEFAULTS})
        except (ValueError, OSError):
            pass
    out["theme"], out["mode"] = tokens.normalize(out["theme"], out["mode"])
    return out


def save(paths: Paths, settings: dict):
    paths.data_dir.mkdir(parents=True, exist_ok=True)
    store.write_file(paths.data_dir / "settings.json", json.dumps(settings, indent=1))
