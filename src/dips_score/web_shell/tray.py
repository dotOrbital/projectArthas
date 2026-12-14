"""Detached system tray controller (pystray.Icon.run_detached) coexisting with pywebview's main STA thread."""
from __future__ import annotations

from pathlib import Path
from typing import Callable


def start_detached_tray(
    icon_path: Path,
    on_open: Callable[[], None],
    on_toggle_compact: Callable[[], None],
    on_toggle_move: Callable[[], None],
    on_quit: Callable[[], None],
):
    """Start a non-blocking Windows system tray icon; returns the Icon handle or None if pystray is unavailable."""
    try:
        import pystray
        from PIL import Image
    except ImportError:
        return None

    img = Image.open(icon_path) if icon_path.is_file() else Image.new("RGBA", (64, 64), (212, 155, 42, 255))
    menu = pystray.Menu(
        pystray.MenuItem("Open projectArthas", lambda _i, _m: on_open(), default=True),
        pystray.MenuItem("Toggle Compact Overlay", lambda _i, _m: on_toggle_compact()),
        pystray.MenuItem("Move Overlay (Unlock Drag)", lambda _i, _m: on_toggle_move()),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Quit", lambda _i, _m: on_quit()),
    )
    icon = pystray.Icon("projectArthas", img, "projectArthas — Dungeon Coach", menu)
    icon.run_detached()
    return icon
