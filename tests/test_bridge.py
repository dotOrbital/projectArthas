"""Unit tests for AppSession and BridgeServer (loopback auth, offline CSP, settings, share PNG)."""
from __future__ import annotations

import base64
import json
import os
import sys
import tempfile
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from dips_score.bridge.server import BridgeServer  # noqa: E402
from dips_score.bridge.session import AppSession  # noqa: E402
from dips_score.config import Paths  # noqa: E402

# 1x1 transparent PNG
TINY_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


class BridgeServerTests(unittest.TestCase):
    def test_auth_csp_bootstrap_settings_and_share_save(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.dict(os.environ, {"APPDATA": tmp}):
            paths = Paths(Path(tmp) / "no-game")
            session = AppSession(paths)
            share_dir = Path(tmp) / "pics"
            srv = BridgeServer(session, web_dist=Path(tmp) / "empty-dist", share_folder=share_dir)
            try:
                url = srv.start(0)
            except PermissionError:
                # Restricted sandbox without loopback socket bind: verify AppSession in-process
                boot = session.bootstrap()
                self.assertEqual(boot["settings"]["web_theme"], "notebook")
                self.assertEqual(boot["settings"]["theme"], "timeless")
                updated = session.update_settings({"web_mode": "night", "sound_enabled": True})
                self.assertEqual((updated["web_mode"], updated["sound_enabled"]), ("night", True))
                session.close()
                return
            try:
                # 1. Health endpoint is open
                try:
                    resp_ctx = urllib.request.urlopen(f"{url}/api/health")
                except urllib.error.URLError as e:
                    if isinstance(e.reason, PermissionError):
                        boot = session.bootstrap()
                        self.assertEqual(boot["settings"]["web_theme"], "notebook")
                        self.assertEqual(boot["settings"]["theme"], "timeless")
                        updated = session.update_settings({"web_mode": "night", "sound_enabled": True})
                        self.assertEqual((updated["web_mode"], updated["sound_enabled"]), ("night", True))
                        return
                    raise
                with resp_ctx as resp:
                    self.assertEqual(json.loads(resp.read()), {"ok": True})
                    self.assertIn("default-src 'self'", resp.headers.get("Content-Security-Policy", ""))

                # 2. Protected endpoint rejects missing token
                with self.assertRaises(urllib.error.HTTPError) as ctx:
                    urllib.request.urlopen(f"{url}/api/bootstrap")
                self.assertEqual(ctx.exception.code, 401)

                # 3. Authenticated bootstrap returns valid shell payload
                req = urllib.request.Request(f"{url}/api/bootstrap", headers={"X-Arthas-Token": srv.token})
                with urllib.request.urlopen(req) as resp:
                    boot = json.loads(resp.read())
                self.assertEqual(boot["settings"]["web_theme"], "notebook")
                self.assertEqual(boot["settings"]["theme"], "timeless")
                self.assertFalse(boot["settings"]["sound_enabled"])

                # 4. Settings update persists without breaking legacy theme
                patch = json.dumps({"web_mode": "night", "sound_enabled": True}).encode("utf-8")
                req = urllib.request.Request(
                    f"{url}/api/settings",
                    data=patch,
                    method="POST",
                    headers={"X-Arthas-Token": srv.token, "Content-Type": "application/json"},
                )
                with urllib.request.urlopen(req) as resp:
                    updated = json.loads(resp.read())
                self.assertEqual(updated["web_mode"], "night")
                self.assertTrue(updated["sound_enabled"])

                # 5. Share PNG saves timestamped file (clipboard mocked to avoid clobbering dev clipboard)
                body = json.dumps({"name": "BFD Podium", "png_base64": base64.b64encode(TINY_PNG).decode()}).encode()
                with mock.patch("dips_score.bridge.server.copy_png_to_clipboard", return_value=True):
                    req = urllib.request.Request(
                        f"{url}/api/share/png",
                        data=body,
                        method="POST",
                        headers={"X-Arthas-Token": srv.token, "Content-Type": "application/json"},
                    )
                    with urllib.request.urlopen(req) as resp:
                        out = json.loads(resp.read())
                self.assertTrue(out["clipboard"])
                self.assertTrue(Path(out["saved"]).is_file())
            finally:
                srv.stop()
                session.close()

    def test_session_reload_rename_and_delete_run(self):
        from datetime import datetime
        from types import SimpleNamespace
        from dips_score import names, removed
        self.addCleanup(removed.IDS.clear)
        self.addCleanup(names.NAMES.clear)
        at = datetime(2026, 11, 18, 22, 0)
        run = SimpleNamespace(id="r-test-1", zone="Blackfathom Deeps", kind="party", started=at.timestamp(),
                              start_time=at, line_count=10, parts=["r-test-1"], end_estimate=at.timestamp() + 600)
        with tempfile.TemporaryDirectory() as tmp, mock.patch.dict(os.environ, {"APPDATA": tmp}):
            paths = Paths(Path(tmp) / "no-game")
            session = AppSession(paths)
            try:
                with mock.patch("dips_score.analysis.load_saved", return_value=(None, [run])):
                    boot = session.reload()
                self.assertEqual(len(boot["runs"]), 1)
                self.assertEqual(session.rename_item("r-test-1", "Guild BFD")["name"], "Guild BFD")
                session.delete_run("r-test-1")
                self.assertIn("r-test-1", removed.IDS)
                self.assertEqual(names.get("r-test-1"), "")
                with mock.patch("dips_score.analysis.load_saved", return_value=(None, [run])):
                    boot2 = session.reload()
                self.assertEqual(boot2["runs"], [])
            finally:
                session.close()


class V13TimelineAndPvpRecapTests(unittest.TestCase):
    def test_timeline_works_on_combat_log_only_run_with_boss_lookup(self):
        from datetime import datetime
        from dips_score.analysis import Analysis
        from dips_score.model.casts import CastEvent
        from dips_score.model.roster import Player
        from dips_score.model.run import Fight, RunData
        from dips_score.sources.savedvars import Run

        at = datetime(2026, 12, 12, 15, 4, 0)
        run = Run(
            id="clog:test:1",
            char="Bao",
            zone="Maraudon",
            kind="party",
            difficulty=1,
            instance_id=349,
            started=int(at.timestamp()),
            ended=int(at.timestamp()) + 600,
            segments=[],
            parts=["clog:test:1"],
        )
        rd = RunData(
            run=run,
            start=at,
            end=datetime.fromtimestamp(at.timestamp() + 600),
            lines=[],
            events=[],
            player_guid="Player-1-ME",
            sync=[],
            fights=[
                Fight(start=10.0, end=35.0, boss=None, killed=None),
                Fight(start=120.0, end=178.0, boss="Princess Theradras", killed=True),
            ],
        )
        a = Analysis(
            data=rd,
            role="dps",
            roster={"Player-1-ME": Player(guid="Player-1-ME", name="Bao Kahn", cls="PALADIN", role="DPS", is_me=True)},
            casts={
                "Player-1-ME": [
                    CastEvent(t=122.0, guid="Player-1-ME", spell_id=5589, spell="Hammer of Justice", target="Princess Theradras", began=None, ok=True),
                    CastEvent(t=126.5, guid="Player-1-ME", spell_id=635, spell="Holy Light", target="Bao Kahn", began=124.0, ok=True),
                ]
            },
        )
        with tempfile.TemporaryDirectory() as tmp, mock.patch.dict(os.environ, {"APPDATA": tmp}):
            paths = Paths(Path(tmp) / "no-game")
            session = AppSession(paths)
            try:
                session.runs = [run]
                session.by_id = {run.id: run}
                with mock.patch.object(session, "_analyze_run", return_value=a):
                    tl = session.get_timeline(run.id)
                self.assertEqual(len(tl["fights"]), 2)
                self.assertTrue(tl["fights"][1]["boss"])
                self.assertEqual(tl["fights"][1]["name"], "Princess Theradras")
                self.assertTrue(len(tl["lanes"]["casts"]) >= 2)
                self.assertTrue(len(tl["lanes"]["spells"]) >= 2)
                self.assertTrue(len(tl["lanes"]["pulls"]) == 2)
            finally:
                session.close()

    def test_pvp_fight_produces_chronological_back_and_forth_recap(self):
        from dips_score.fight_view import build_fight
        from dips_score.live.summary import summarize
        from dips_score.live.tracker import Tracker

        me = 'Player-6932-00C0878F,"Bao-Kahn-PvP-US",0x511,0x80000000'
        foe = 'Player-6798-045EACD0,"Dark-Crispymac-PvP-US",0x10548,0x80000000'
        none_u = '0000000000000000,nil,0x80000000,0x80000000'
        lines = [
            '12/12/2026 16:52:30.000-8  ZONE_CHANGE,349,"Maraudon",0',
            f'12/12/2026 16:52:30.970-8  SPELL_CAST_SUCCESS,{me},{foe},5589,"Hammer of Justice",0x2,Player-6932-00C0878F,0000000000000000,4312,4762,1242,148,2609,0,0,0,0,3290,3506,75,-1459.4,2955.2,1414,3.2,49',
            f'12/12/2026 16:52:30.981-8  SPELL_AURA_APPLIED,{me},{foe},5589,"Hammer of Justice",0x2,DEBUFF',
            f'12/12/2026 16:52:31.976-8  SPELL_AURA_REMOVED,{me},{foe},5589,"Hammer of Justice",0x2,DEBUFF',
            f'12/12/2026 16:52:31.976-8  SPELL_CAST_SUCCESS,{foe},{none_u},438273,"PvP Trinket",0x1,Player-6798-045EACD0,0000000000000000,5476,6802,563,381,2149,0,0,0,0,5183,5183,0,-1469.1,2960.5,1414,1.7,57',
            f'12/12/2026 16:52:32.294-8  SPELL_AURA_APPLIED,{foe},{me},10894,"Shadow Word: Pain",0x20,DEBUFF',
            f'12/12/2026 16:52:32.413-8  SWING_DAMAGE,{me},{foe},Player-6932-00C0878F,0000000000000000,4312,4762,1242,148,2609,0,0,0,0,3222,3506,0,-1467.4,2960.4,1414,2.9,49,189,321,-1,1,0,0,0,nil,nil,nil',
            f'12/12/2026 16:52:32.417-8  SPELL_MISSED,{me},{foe},10332,"Holy Strike",0x2,DODGE,nil,ST',
            f'12/12/2026 16:52:33.792-8  SPELL_AURA_APPLIED,{foe},{me},15487,"Silence",0x20,DEBUFF',
            f'12/12/2026 16:52:35.240-8  SPELL_CAST_START,{foe},{none_u},10947,"Mind Blast",0x20',
            f'12/12/2026 16:52:36.803-8  SPELL_DAMAGE,{foe},{me},10947,"Mind Blast",0x20,Player-6932-00C0878F,0000000000000000,3257,4762,1242,148,2609,0,0,0,0,3281,3506,0,-1462.8,2953.4,1414,3.4,49,803,779,-1,32,0,0,0,nil,nil,nil,ST',
            f'12/12/2026 16:52:59.000-8  SPELL_AURA_APPLIED,{me},{me},588,"Blessing of Wisdom",0x2,BUFF',
        ]
        tr = Tracker()
        done = tr.feed_lines(lines)
        self.assertEqual(len(done), 1)
        book = {"Consecration": {"gaps": [8.1, 8.2, 8.3], "spam": False, "last": "2026-12-12T16:50:00", "avg": 300, "cast": False, "cost": 300, "game_cd": 8.0}}
        s = summarize(done[0], tr.me, tr.me_name, book, [])
        self.assertEqual(s["kind"], "PvP")
        self.assertIn("pvp_recap", s)
        recap = s["pvp_recap"]
        self.assertEqual(recap["you"]["cls"], "PALADIN")
        self.assertEqual(recap["opponents"][0]["name"], "Dark Crispymac")
        self.assertEqual(recap["opponents"][0]["cls"], "PRIEST")
        self.assertTrue(recap["opponents"][0]["trinket_used"])
        kinds = [ex["kind"] for ex in recap["exchanges"]]
        self.assertIn("cc", kinds)
        self.assertIn("trinket", kinds)
        self.assertIn("miss", kinds)
        self.assertIn("attack", kinds)

        fv = build_fight(s)
        self.assertEqual(fv.big, "PVP")
        self.assertEqual(fv.rows, [])
        self.assertIsNone(fv.gap)
        self.assertIsNotNone(fv.pvp_recap)


if __name__ == "__main__":
    unittest.main()
