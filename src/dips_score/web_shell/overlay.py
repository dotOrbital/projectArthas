"""Win32 DWM glass + SW_SHOWNOACTIVATE + WS_EX_TRANSPARENT click-through helpers for the Edge WebView2 WoW overlay.

Hardened per Carbon review:
- Never calls Form.Show() (which steals WoW focus / drops right-click mouselook).
- Applies DwmExtendFrameIntoClientArea(-1) + SetLayeredWindowAttributes(255, LWA_ALPHA) + WS_EX_TRANSPARENT.
- Toggleable click-through for drag-to-reposition Move Mode.
"""
from __future__ import annotations

import ctypes
import sys
from ctypes import wintypes

GWL_EXSTYLE = -20
WS_EX_TRANSPARENT = 0x00000020
WS_EX_TOOLWINDOW = 0x00000080
WS_EX_LAYERED = 0x00080000
WS_EX_NOACTIVATE = 0x08000000
LWA_COLORKEY = 0x00000001
LWA_ALPHA = 0x00000002
# Near-black chroma key (RGB 1,2,3 -> COLORREF BGR 0x00030201) never used inside card UI
CHROMA_RGB = (1, 2, 3)
CHROMA_HEX = "#010203"
CHROMA_COLORREF = 0x00030201
SW_HIDE = 0
SW_SHOWNOACTIVATE = 4
HWND_TOPMOST = -1
SWP_NOACTIVATE = 0x0010
SWP_SHOWWINDOW = 0x0040
SWP_NOMOVE = 0x0002
SWP_NOSIZE = 0x0001

OVERLAY_WIDTH = 408
OVERLAY_HEIGHT = 176
OVERLAY_RADIUS = 16


def _dpi_scale(hwnd: int) -> float:
    if sys.platform != "win32" or not hwnd:
        return 1.0
    try:
        dpi = ctypes.windll.user32.GetDpiForWindow(hwnd)
        return max(1.0, dpi / 96.0) if dpi else 1.0
    except Exception:
        return 1.0


def set_webview_transparent_bg(win) -> None:
    """Configure WinForms TransparencyKey + Edge WebView2 Transparent background for pixel-perfect rounded corners."""
    try:
        import System.Drawing as Drawing  # type: ignore[import-not-found]
        native = getattr(win, "native", None)
        if native is None:
            return
        key = Drawing.Color.FromArgb(*CHROMA_RGB)
        native.BackColor = key
        native.TransparencyKey = key
        for attr in ("webview", "browser", "_webview"):
            ctrl = getattr(native, attr, None)
            if ctrl is not None:
                if hasattr(ctrl, "DefaultBackgroundColor"):
                    ctrl.DefaultBackgroundColor = Drawing.Color.Transparent
                    break
                inner = getattr(ctrl, "webview", None)
                if inner is not None and hasattr(inner, "DefaultBackgroundColor"):
                    inner.DefaultBackgroundColor = Drawing.Color.Transparent
                    break
    except Exception:
        pass


class MARGINS(ctypes.Structure):
    _fields_ = [
        ("cxLeftWidth", ctypes.c_int),
        ("cxRightWidth", ctypes.c_int),
        ("cyTopHeight", ctypes.c_int),
        ("cyBottomHeight", ctypes.c_int),
    ]


def wow_window_rect() -> tuple[int, int, int, int] | None:
    """Return (left, top, width, height) of the World of Warcraft window in screen pixels, or None."""
    if sys.platform != "win32":
        return None
    try:
        user32 = ctypes.windll.user32
        hwnd = user32.FindWindowW(None, "World of Warcraft")
        if not hwnd or user32.IsIconic(hwnd):
            return None
        r = wintypes.RECT()
        if not user32.GetWindowRect(hwnd, ctypes.byref(r)):
            return None
        return (r.left, r.top, max(1, r.right - r.left), max(1, r.bottom - r.top))
    except Exception:
        return None


def compute_overlay_pos(
    side: str = "right",
    spot: tuple[float, float] | None = None,
    width: int = OVERLAY_WIDTH,
    height: int = OVERLAY_HEIGHT,
) -> tuple[int, int]:
    """Compute overlay top-left (x, y) anchored inside WoW's window (or primary monitor fallback)."""
    area = wow_window_rect()
    if area is None and sys.platform == "win32":
        user32 = ctypes.windll.user32
        area = (0, 0, user32.GetSystemMetrics(0), user32.GetSystemMetrics(1))
    left, top, aw, ah = area or (0, 0, 1920, 1080)
    if spot:
        x = left + round(spot[0] * aw) - width // 2
        y = top + round(spot[1] * ah) - height // 2
        return (max(left, min(x, left + aw - width)), max(top, min(y, top + ah - height)))
    x = left + aw - width - 36 if side == "right" else left + 36
    y = top + (ah - height) // 2
    return (x, y)


def configure_clickthrough_hwnd(hwnd: int, click_through: bool = True) -> bool:
    """Apply DWM per-pixel alpha + non-activating topmost click-through flags to a Win32 HWND."""
    if sys.platform != "win32" or not hwnd:
        return False
    try:
        user32 = ctypes.windll.user32
        dwmapi = ctypes.windll.dwmapi
        dwmapi.DwmExtendFrameIntoClientArea(hwnd, ctypes.byref(MARGINS(-1, -1, -1, -1)))
        ex = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
        ex |= WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_LAYERED
        if click_through:
            ex |= WS_EX_TRANSPARENT
        else:
            ex &= ~WS_EX_TRANSPARENT
        user32.SetWindowLongW(hwnd, GWL_EXSTYLE, ex)
        user32.SetLayeredWindowAttributes(hwnd, CHROMA_COLORREF, 255, LWA_COLORKEY | LWA_ALPHA)
        return True
    except Exception:
        return False


def show_no_activate(hwnd: int, x: int, y: int, width: int = OVERLAY_WIDTH, height: int = OVERLAY_HEIGHT):
    """Reveal and position the overlay strictly without stealing foreground focus from WoW."""
    if sys.platform != "win32" or not hwnd:
        return
    scale = _dpi_scale(hwnd)
    pw, ph = round(width * scale), round(height * scale)
    user32 = ctypes.windll.user32
    user32.SetWindowPos(hwnd, HWND_TOPMOST, x, y, pw, ph, SWP_NOACTIVATE | SWP_SHOWWINDOW)
    user32.ShowWindow(hwnd, SW_SHOWNOACTIVATE)


def resize_no_activate(hwnd: int, width: int, height: int):
    """Resize the overlay to match exact rendered HTML card height without stealing focus."""
    if sys.platform != "win32" or not hwnd:
        return
    scale = _dpi_scale(hwnd)
    pw, ph = round(width * scale), round(height * scale)
    ctypes.windll.user32.SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, pw, ph, SWP_NOACTIVATE | SWP_NOMOVE)


def hide_overlay(hwnd: int):
    if sys.platform == "win32" and hwnd:
        ctypes.windll.user32.ShowWindow(hwnd, SW_HIDE)
