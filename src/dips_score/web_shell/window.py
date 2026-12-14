"""Single main-thread STA Edge WebView2 shell powering both `gui` and `live` tray modes."""
from __future__ import annotations

import os
import threading
import time
from pathlib import Path

from .. import version
from ..bridge.server import BridgeServer, default_web_dist
from ..bridge.session import AppSession
from ..config import Paths
from .overlay import (
    CHROMA_HEX,
    OVERLAY_HEIGHT,
    OVERLAY_WIDTH,
    compute_overlay_pos,
    configure_clickthrough_hwnd,
    hide_overlay,
    resize_no_activate,
    set_webview_transparent_bg,
    show_no_activate,
)
from .tray import start_detached_tray

POLL_INTERVAL_S = 0.25


def self_test(paths: Paths) -> int:
    """Offline smoke-check invoked by `projectArthas.exe --self-test` in packaging/build.ps1."""
    from ..scoring.grader import _bridge_script
    dist = default_web_dist()
    idx = dist / "index.html"
    if not idx.is_file():
        print(f"FAIL: missing frontend bundle at {idx}")
        return 2
    bridge_js = _bridge_script()
    if not bridge_js.is_file():
        print(f"FAIL: missing wow-dungeon-grader v1.3.0 bridge at {bridge_js}")
        return 3
    try:
        import webview  # noqa: F401
    except ImportError as e:
        print(f"WARN: pywebview not installed ({e}); --legacy-qt fallback available")
        return 0
    session = AppSession(paths)
    try:
        boot = session.reload()
        assert "settings" in boot and "streak" in boot
    finally:
        session.close()
    print(f"OK: projectArthas {version()} web shell + v1.3.0 grader self-test passed ({dist})")
    return 0


def _native_hwnd(win) -> int:
    try:
        native = getattr(win, "native", None)
        if native is not None and hasattr(native, "Handle"):
            return int(native.Handle.ToInt64())
    except Exception:
        pass
    return 0


def run_web_app(paths: Paths, tray_only: bool = False) -> int:
    """Launch the native Edge WebView2 shell (always owns the main STA thread on Windows)."""
    import webview

    session = AppSession(paths)
    session.reload()

    main_win_ref = {"win": None}
    ov_win_ref = {"win": None}
    stop_event = threading.Event()
    move_unlocked = {"on": False}
    hide_deadline = {"ts": 0.0}

    def _pick_folder(kind: str) -> str | None:
        win = main_win_ref["win"]
        if win is None:
            return None
        start_dir = str(session.paths.wow if kind == "wow" else session.paths.logs)
        try:
            dlg = getattr(webview, "FileDialog", None)
            folder_type = dlg.FOLDER if dlg is not None else webview.FOLDER_DIALOG
            res = win.create_file_dialog(folder_type, directory=start_dir if Path(start_dir).exists() else "")
            if res and len(res) > 0:
                return str(res[0])
        except Exception:
            pass
        return None

    ov_height = {"h": OVERLAY_HEIGHT}

    def _show_overlay_now():
        ov_hwnd = _native_hwnd(ov_win_ref["win"])
        if not ov_hwnd:
            return
        x, y = compute_overlay_pos(
            side=session.settings.get("overlay_side", "right"),
            spot=tuple(session.settings["overlay_spot"]) if session.settings.get("overlay_spot") else None,
            width=OVERLAY_WIDTH,
            height=ov_height["h"],
        )
        show_no_activate(ov_hwnd, x, y, OVERLAY_WIDTH, ov_height["h"])
        if not session.settings.get("overlay_keep", False) and not move_unlocked["on"]:
            hide_deadline["ts"] = time.monotonic() + float(session.settings.get("overlay_seconds", 12))

    def _resize_overlay(h: int):
        ov_height["h"] = h
        ov = ov_win_ref["win"]
        if ov is not None:
            try:
                ov.resize(OVERLAY_WIDTH, h)
            except Exception:
                pass
        ov_hwnd = _native_hwnd(ov)
        if ov_hwnd:
            resize_no_activate(ov_hwnd, OVERLAY_WIDTH, h)

    def _move_overlay(enabled: bool):
        move_unlocked["on"] = enabled
        ov_hwnd = _native_hwnd(ov_win_ref["win"])
        if not ov_hwnd:
            return None
        configure_clickthrough_hwnd(ov_hwnd, click_through=not enabled)
        if enabled:
            hide_deadline["ts"] = 0.0
            _show_overlay_now()
            return None
        # Save dragged center position relative to WoW window (or primary screen)
        try:
            import ctypes
            from ctypes import wintypes
            from .overlay import wow_window_rect
            r = wintypes.RECT()
            if ctypes.windll.user32.GetWindowRect(ov_hwnd, ctypes.byref(r)):
                area = wow_window_rect() or (0, 0, ctypes.windll.user32.GetSystemMetrics(0), ctypes.windll.user32.GetSystemMetrics(1))
                cx, cy = (r.left + r.right) / 2, (r.top + r.bottom) / 2
                sx = round(max(0.0, min(1.0, (cx - area[0]) / max(1, area[2]))), 4)
                sy = round(max(0.0, min(1.0, (cy - area[1]) / max(1, area[3]))), 4)
                session.update_settings({"overlay_spot": [sx, sy]})
                return [sx, sy]
        except Exception:
            pass
        return None

    bridge = BridgeServer(
        session,
        on_pick_folder=_pick_folder,
        on_show_overlay=_show_overlay_now,
        on_move_overlay=_move_overlay,
        on_resize_overlay=_resize_overlay,
    )
    base_url = bridge.start(0)
    dev_url = os.environ.get("ARTHAS_DEV_URL")
    app_url = f"{dev_url}?token={bridge.token}" if dev_url else f"{base_url}/"
    overlay_url = f"{dev_url}/overlay?token={bridge.token}" if dev_url else f"{base_url}/overlay"

    title = f"projectArthas {version()}".strip()
    main_win = webview.create_window(
        title,
        app_url,
        width=1440,
        height=920,
        min_size=(1080, 700),
        hidden=tray_only,
    )
    main_win_ref["win"] = main_win
    ov_x, ov_y = compute_overlay_pos(
        side=session.settings.get("overlay_side", "right"),
        spot=tuple(session.settings["overlay_spot"]) if session.settings.get("overlay_spot") else None,
    )
    ov_win = webview.create_window(
        "projectArthas Overlay",
        overlay_url,
        width=OVERLAY_WIDTH,
        height=OVERLAY_HEIGHT,
        min_size=(200, 48),
        x=ov_x,
        y=ov_y,
        frameless=True,
        on_top=True,
        transparent=True,
        background_color=CHROMA_HEX,
        hidden=True,
        focus=False,
    )
    ov_win_ref["win"] = ov_win

    def _on_started():
        set_webview_transparent_bg(ov_win)
        hwnd = _native_hwnd(ov_win)
        if hwnd:
            configure_clickthrough_hwnd(hwnd, click_through=True)

        def _poll_loop():
            while not stop_event.is_set():
                try:
                    events = session.poll_live()
                    ov_hwnd = _native_hwnd(ov_win)
                    for ev in events:
                        if ev.get("show_overlay") and ov_hwnd:
                            x, y = compute_overlay_pos(
                                side=session.settings.get("overlay_side", "right"),
                                spot=tuple(session.settings["overlay_spot"]) if session.settings.get("overlay_spot") else None,
                                width=OVERLAY_WIDTH,
                                height=ov_height["h"],
                            )
                            show_no_activate(ov_hwnd, x, y, OVERLAY_WIDTH, ov_height["h"])
                            if not session.settings.get("overlay_keep", False):
                                hide_deadline["ts"] = time.monotonic() + float(session.settings.get("overlay_seconds", 12))
                    if hide_deadline["ts"] and time.monotonic() >= hide_deadline["ts"] and not move_unlocked["on"]:
                        hide_deadline["ts"] = 0.0
                        if ov_hwnd:
                            hide_overlay(ov_hwnd)
                except Exception:
                    pass
                stop_event.wait(POLL_INTERVAL_S)

        threading.Thread(target=_poll_loop, daemon=True, name="arthas-live-poll").start()

    icon_path = Path(__file__).resolve().parents[1] / "ui" / "icon.ico"
    tray = start_detached_tray(
        icon_path=icon_path,
        on_open=lambda: main_win.show(),
        on_toggle_compact=lambda: session.update_settings({"overlay_compact": not session.settings.get("overlay_compact", False)}),
        on_toggle_move=lambda: (
            move_unlocked.__setitem__("on", not move_unlocked["on"]),
            configure_clickthrough_hwnd(_native_hwnd(ov_win), click_through=not move_unlocked["on"]),
        ),
        on_quit=lambda: (stop_event.set(), main_win.destroy(), ov_win.destroy()),
    )

    try:
        webview.start(_on_started, gui="edgechromium")
    finally:
        stop_event.set()
        if tray is not None:
            try:
                tray.stop()
            except Exception:
                pass
        bridge.stop()
        session.close()
    return 0
