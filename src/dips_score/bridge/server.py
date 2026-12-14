"""Stdlib-only loopback HTTP JSON + SSE bridge server (127.0.0.1, ephemeral port, strict offline CSP).

Zero external server dependencies (no aiohttp/uvicorn required). Serves both:
- /api/* JSON endpoints + /api/events Server-Sent Events stream
- Static production frontend assets from frontend/dist (or bundled dips_score/web_dist in frozen builds)
"""
from __future__ import annotations

import base64
import json
import mimetypes
import queue
import secrets
import sys
import threading
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from .clipboard_win32 import copy_png_to_clipboard, save_share_png
from .session import AppSession

OFFLINE_CSP = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:; "
    "font-src 'self' data:; "
    "connect-src 'self'; "
    "frame-ancestors 'none'"
)


def default_web_dist() -> Path:
    """Locate built frontend/dist in dev or frozen PyInstaller mode."""
    if getattr(sys, "frozen", False):
        meipass = Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
        cand = meipass / "dips_score" / "web_dist"
        if cand.is_dir():
            return cand
    root = Path(__file__).resolve().parents[3]
    return root / "frontend" / "dist"


class BridgeServer:
    """In-process loopback HTTP + SSE server backing the Edge WebView2 window and transparent overlay."""

    def __init__(
        self,
        session: AppSession,
        web_dist: Path | None = None,
        share_folder: Path | None = None,
        on_pick_folder=None,
        on_show_overlay=None,
        on_move_overlay=None,
        on_resize_overlay=None,
    ):
        self.session = session
        self.web_dist = web_dist or default_web_dist()
        self.share_folder = share_folder or (Path.home() / "Pictures" / "projectArthas")
        self.on_pick_folder = on_pick_folder
        self.on_show_overlay = on_show_overlay
        self.on_move_overlay = on_move_overlay
        self.on_resize_overlay = on_resize_overlay
        self.token = secrets.token_urlsafe(24)
        self._clients_lock = threading.Lock()
        self._clients: list[queue.Queue[str]] = []
        self._httpd: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None
        self.port: int = 0
        self.session.on_event = self.broadcast

    def broadcast(self, event: str, data: dict[str, Any]):
        msg = f"event: {event}\ndata: {json.dumps(data)}\n\n"
        with self._clients_lock:
            dead = []
            for q in self._clients:
                try:
                    q.put_nowait(msg)
                except queue.Full:
                    dead.append(q)
            for q in dead:
                self._clients.remove(q)

    def start(self, port: int = 0) -> str:
        bridge = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, fmt: str, *args):  # noqa: A002
                pass  # silent in desktop mode

            def _authed(self, parsed) -> bool:
                hdr = self.headers.get("X-Arthas-Token", "")
                qs = parse_qs(parsed.query)
                qtok = (qs.get("token") or [""])[0]
                return secrets.compare_digest(hdr, bridge.token) or secrets.compare_digest(qtok, bridge.token)

            def _send_json(self, obj: Any, status: int = 200):
                raw = json.dumps(obj).encode("utf-8")
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Security-Policy", OFFLINE_CSP)
                self.end_headers()
                self.wfile.write(raw)

            def _send_bytes(self, raw: bytes, ctype: str, status: int = 200):
                self.send_response(status)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Content-Security-Policy", OFFLINE_CSP)
                self.end_headers()
                self.wfile.write(raw)

            def _read_json(self) -> dict[str, Any]:
                length = int(self.headers.get("Content-Length", "0") or 0)
                if length <= 0 or length > 20 * 1024 * 1024:
                    return {}
                return json.loads(self.rfile.read(length).decode("utf-8"))

            def do_GET(self):  # noqa: N802
                parsed = urlparse(self.path)
                path = parsed.path

                if path == "/api/health":
                    return self._send_json({"ok": True})

                if path.startswith("/api/"):
                    if not self._authed(parsed):
                        return self._send_json({"error": "unauthorized"}, HTTPStatus.UNAUTHORIZED)
                    if path == "/api/events":
                        return self._handle_sse()
                    try:
                        return self._handle_api_get(path, parse_qs(parsed.query))
                    except KeyError as e:
                        return self._send_json({"error": str(e)}, HTTPStatus.NOT_FOUND)
                    except Exception as e:
                        return self._send_json({"error": str(e)}, HTTPStatus.INTERNAL_SERVER_ERROR)

                # Static SPA files from web_dist
                return self._serve_static(path)

            def do_POST(self):  # noqa: N802
                parsed = urlparse(self.path)
                if not self._authed(parsed):
                    return self._send_json({"error": "unauthorized"}, HTTPStatus.UNAUTHORIZED)
                try:
                    body = self._read_json()
                    return self._handle_api_post(parsed.path, body)
                except Exception as e:
                    return self._send_json({"error": str(e)}, HTTPStatus.BAD_REQUEST)

            def _handle_sse(self):
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Connection", "keep-alive")
                self.end_headers()
                q: queue.Queue[str] = queue.Queue(maxsize=64)
                with bridge._clients_lock:
                    bridge._clients.append(q)
                try:
                    self.wfile.write(b"event: connected\ndata: {}\n\n")
                    self.wfile.flush()
                    while True:
                        try:
                            msg = q.get(timeout=15.0)
                            self.wfile.write(msg.encode("utf-8"))
                            self.wfile.flush()
                        except queue.Empty:
                            self.wfile.write(b": keepalive\n\n")
                            self.wfile.flush()
                except (BrokenPipeError, ConnectionResetError, OSError):
                    pass
                finally:
                    with bridge._clients_lock:
                        if q in bridge._clients:
                            bridge._clients.remove(q)

            def _handle_api_get(self, path: str, qs: dict[str, list[str]]):
                s = bridge.session
                if path == "/api/bootstrap":
                    return self._send_json(s.bootstrap())
                if path == "/api/folders":
                    return self._send_json(s.folders_info())
                if path == "/api/weights":
                    return self._send_json(s.get_weights())
                if path == "/api/profile":
                    gold = int(qs["gold"][0]) if "gold" in qs and qs["gold"][0] else None
                    times = int(qs["times"][0]) if "times" in qs and qs["times"][0] else None
                    return self._send_json(s.get_profile(gold=gold, times=times))
                if path == "/api/habits":
                    return self._send_json(s.get_habits())
                if path == "/api/fights":
                    return self._send_json(s.get_fights())
                if path.startswith("/api/fights/"):
                    fight_id = unquote(path[len("/api/fights/"):])
                    return self._send_json(s.get_fight_detail(fight_id))
                if path.startswith("/api/dungeons/"):
                    zone = unquote(path[len("/api/dungeons/"):])
                    kind = qs["kind"][0] if "kind" in qs else None
                    return self._send_json(s.get_dungeon(zone, kind=kind))
                if path.startswith("/api/runs/"):
                    parts = path.strip("/").split("/")
                    if len(parts) == 4:
                        _, _, run_id, tab = parts
                        run_id = unquote(run_id)
                        if tab == "debrief":
                            guid = qs["guid"][0] if "guid" in qs and qs["guid"][0] else None
                            fidx = int(qs["fight"][0]) if "fight" in qs and qs["fight"][0] else -1
                            return self._send_json(s.get_debrief(run_id, guid=guid, fight_idx=fidx))
                        if tab == "group":
                            return self._send_json(s.get_group(run_id))
                        if tab == "pulls":
                            return self._send_json(s.get_pulls(run_id))
                        if tab == "spells":
                            guid = qs["guid"][0] if "guid" in qs and qs["guid"][0] else None
                            scope = qs["scope"][0] if "scope" in qs and qs["scope"][0] else "all"
                            return self._send_json(s.get_spells(run_id, guid=guid, scope=scope))
                        if tab == "timeline":
                            st = float(qs["start"][0]) if "start" in qs else None
                            en = float(qs["end"][0]) if "end" in qs else None
                            return self._send_json(s.get_timeline(run_id, st, en))
                        if tab == "deck":
                            guid = qs["guid"][0] if "guid" in qs and qs["guid"][0] else None
                            html = s.get_html_deck(run_id, guid=guid)
                            return self._send_bytes(html.encode("utf-8"), "text/html; charset=utf-8", 200)
                return self._send_json({"error": "not found"}, HTTPStatus.NOT_FOUND)

            def _handle_api_post(self, path: str, body: dict[str, Any]):
                s = bridge.session
                if path == "/api/reload":
                    saved = Path(body["saved"]) if body.get("saved") else None
                    return self._send_json(s.reload(saved))
                if path == "/api/settings":
                    return self._send_json(s.update_settings(body))
                if path == "/api/folders":
                    wow = body["wow"] if "wow" in body else ...
                    logs = body["logs"] if "logs" in body else ...
                    return self._send_json(s.set_folders(wow=wow, logs=logs))
                if path == "/api/folders/browse":
                    kind = str(body.get("kind", "wow"))
                    picked = bridge.on_pick_folder(kind) if bridge.on_pick_folder else None
                    if not picked:
                        return self._send_json({"cancelled": True, "folders": s.folders_info()})
                    res = s.set_folders(wow=picked) if kind == "wow" else s.set_folders(logs=picked)
                    return self._send_json({"cancelled": False, **res})
                if path == "/api/logs/import":
                    return self._send_json(s.import_old_logs())
                if path == "/api/overlay/show":
                    payload = s.test_overlay_payload()
                    bridge.broadcast("live_fight", payload)
                    if bridge.on_show_overlay:
                        bridge.on_show_overlay()
                    return self._send_json({"shown": True})
                if path == "/api/overlay/move":
                    enabled = bool(body.get("enabled", False))
                    if enabled:
                        bridge.broadcast("live_fight", s.test_overlay_payload(standin=not s.history.fights))
                    spot = bridge.on_move_overlay(enabled) if bridge.on_move_overlay else None
                    return self._send_json({"moving": enabled, "spot": spot})
                if path == "/api/overlay/resize":
                    h = max(48, min(360, int(round(float(body.get("height", 176))))))
                    if bridge.on_resize_overlay:
                        bridge.on_resize_overlay(h)
                    return self._send_json({"height": h})
                if path == "/api/weights":
                    return self._send_json(s.set_weights(str(body.get("role", "dps")), body.get("values") or {}))
                if path == "/api/weights/reset":
                    return self._send_json(s.reset_weights(body.get("role")))
                if path == "/api/prices/lookup":
                    return self._send_json(s.lookup_web_prices())
                if path == "/api/quests/pin":
                    return self._send_json(s.pin_quest(str(body.get("run_id", ""))))
                if path == "/api/quests/clear":
                    s.quests.clear()
                    return self._send_json({"quest": None})
                if path == "/api/rename":
                    return self._send_json(s.rename_item(str(body.get("id", "")), str(body.get("name", ""))))
                if path == "/api/runs/delete":
                    return self._send_json(s.delete_run(str(body.get("run_id", ""))))
                if path == "/api/runs/role":
                    return self._send_json(
                        s.set_player_role(
                            str(body.get("run_id", "")),
                            str(body.get("guid", "")),
                            str(body.get("role", "auto")),
                        )
                    )
                if path == "/api/runs/deck":
                    return self._send_json(
                        s.open_html_deck(
                            str(body.get("run_id", "")),
                            body.get("guid") or None,
                        )
                    )
                if path == "/api/fights/delete":
                    return self._send_json(s.delete_fight(str(body.get("id", ""))))
                if path == "/api/share/png":
                    b64 = str(body.get("png_base64", ""))
                    if "," in b64:
                        b64 = b64.split(",", 1)[1]
                    raw = base64.b64decode(b64)
                    saved_path = save_share_png(raw, bridge.share_folder, str(body.get("name", "projectArthas")))
                    copied = copy_png_to_clipboard(raw)
                    return self._send_json({"saved": str(saved_path), "clipboard": copied})
                return self._send_json({"error": "not found"}, HTTPStatus.NOT_FOUND)

            def _serve_static(self, path: str):
                dist = bridge.web_dist.resolve()
                if not dist.is_dir():
                    return self._send_bytes(b"Frontend bundle not built yet. Run: npm --prefix frontend run build", "text/plain", 503)
                rel = path.lstrip("/") or "index.html"
                candidate = (dist / rel).resolve()
                # Guard against directory traversal
                if not str(candidate).startswith(str(dist)) or not candidate.is_file():
                    candidate = dist / "index.html"
                ctype, _ = mimetypes.guess_type(str(candidate))
                raw = candidate.read_bytes()
                if candidate.name == "index.html":
                    # Inject session token into <meta name="arthas-token"> for zero-leak loopback auth
                    html = raw.decode("utf-8").replace("__ARTHAS_TOKEN__", bridge.token)
                    raw = html.encode("utf-8")
                return self._send_bytes(raw, ctype or "application/octet-stream", 200)

        self._httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        self.port = self._httpd.server_address[1]
        self._thread = threading.Thread(target=self._httpd.serve_forever, daemon=True, name="arthas-bridge")
        self._thread.start()
        return self.url

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    def stop(self):
        if self._httpd:
            self._httpd.shutdown()
            self._httpd.server_close()
            self._httpd = None
