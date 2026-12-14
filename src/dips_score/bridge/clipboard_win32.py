"""Windows dual-format clipboard writer (CF_DIB + PNG) and PNG file saver for Discord Share Cards (5H + 2H).

Requires zero Qt dependencies. Uses Win32 ctypes for clipboard and Pillow (if available) for CF_DIB BMP conversion.
"""
from __future__ import annotations

import ctypes
import io
import re
import sys
from datetime import datetime
from pathlib import Path

CF_DIB = 8
GMEM_MOVEABLE = 0x0002


def save_share_png(png_bytes: bytes, folder: Path, name: str) -> Path:
    """Save PNG bytes to <folder>/<sanitized-name>-YYYYMMDD-HHMMSS.png."""
    folder.mkdir(parents=True, exist_ok=True)
    clean = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "", name).strip(" .") or "projectArthas"
    path = folder / f"{clean}-{datetime.now():%Y%m%d-%H%M%S}.png"
    path.write_bytes(png_bytes)
    return path


def _png_to_dib(png_bytes: bytes) -> bytes | None:
    try:
        from PIL import Image
        im = Image.open(io.BytesIO(png_bytes)).convert("RGB")
        buf = io.BytesIO()
        im.save(buf, format="BMP")
        raw = buf.getvalue()
        return raw[14:] if len(raw) > 14 else None  # strip 14-byte BITMAPFILEHEADER -> CF_DIB
    except Exception:
        return None


def copy_png_to_clipboard(png_bytes: bytes) -> bool:
    """Write both registered 'PNG' and 'CF_DIB' formats to the Windows clipboard for Discord & Paint compatibility."""
    if sys.platform != "win32" or not png_bytes:
        return False
    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    kernel32.GlobalAlloc.argtypes = [ctypes.c_uint, ctypes.c_size_t]
    kernel32.GlobalAlloc.restype = ctypes.c_void_p
    kernel32.GlobalLock.argtypes = [ctypes.c_void_p]
    kernel32.GlobalLock.restype = ctypes.c_void_p
    kernel32.GlobalUnlock.argtypes = [ctypes.c_void_p]
    kernel32.GlobalFree.argtypes = [ctypes.c_void_p]
    user32.SetClipboardData.argtypes = [ctypes.c_uint, ctypes.c_void_p]
    user32.SetClipboardData.restype = ctypes.c_void_p

    def _put(fmt: int, data: bytes) -> bool:
        hmem = kernel32.GlobalAlloc(GMEM_MOVEABLE, len(data))
        if not hmem:
            return False
        ptr = kernel32.GlobalLock(hmem)
        if not ptr:
            kernel32.GlobalFree(hmem)
            return False
        ctypes.memmove(ptr, data, len(data))
        kernel32.GlobalUnlock(hmem)
        if not user32.SetClipboardData(fmt, hmem):
            kernel32.GlobalFree(hmem)
            return False
        return True

    if not user32.OpenClipboard(None):
        return False
    try:
        user32.EmptyClipboard()
        wrote = False
        png_fmt = user32.RegisterClipboardFormatW("PNG")
        if png_fmt:
            wrote = _put(png_fmt, png_bytes) or wrote
        dib = _png_to_dib(png_bytes)
        if dib:
            wrote = _put(CF_DIB, dib) or wrote
        return wrote
    finally:
        user32.CloseClipboard()
