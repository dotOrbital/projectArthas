"""Unit tests for the Dual-Persona Arthas Coach Engine (src/dips_score/live/coach.py)."""
from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from dips_score.config import Paths  # noqa: E402
from dips_score.debrief import DebriefView, Fix, Measure  # noqa: E402
from dips_score.live.coach import (  # noqa: E402
    QuestStore,
    StreakState,
    compute_frostfire_streak,
    evaluate_fight_mood,
    evaluate_run_mood,
    quest_from_fix,
)
from dips_score.overlay_view import CardView  # noqa: E402


class CoachMoodTests(unittest.TestCase):
    def test_run_mood_paladin_s_and_a(self):
        s_view = DebriefView(total="94", grade="S+")
        mood_s = evaluate_run_mood(s_view, StreakState(current=5, best=5, tier="frostfire"))
        self.assertEqual((mood_s.persona, mood_s.pose, mood_s.light_pct), ("paladin", "paladin-wink", 94))
        self.assertIn("5 clean fights", mood_s.line)

        a_view = DebriefView(
            total="88",
            grade="A+",
            fix=Fix("Let tank establish 1.5s anchor", 3.4, "Threat discipline & pull control"),
        )
        mood_a = evaluate_run_mood(a_view)
        self.assertEqual((mood_a.persona, mood_a.pose), ("paladin", "paladin-cheer"))
        self.assertIn("Threat discipline", mood_a.line)

    def test_run_mood_contested_b_and_lich_roast_d(self):
        b_view = DebriefView(
            total="79",
            grade="B+",
            fix=Fix("Save Hammer of Justice for dangerous casts", 4.2, "Interrupts, stops & utility"),
        )
        mood_b = evaluate_run_mood(b_view)
        self.assertEqual((mood_b.persona, mood_b.pose, mood_b.light_pct), ("contested", "lich-peek", 79))
        self.assertIn("Hammer of Justice", mood_b.line)

        d_view = DebriefView(total="53", grade="D", fix=Fix("Preventable fault death", 6.3, "Self-preservation & survival"))
        mood_d = evaluate_run_mood(d_view)
        self.assertEqual((mood_d.persona, mood_d.pose), ("lich", "lich-facepalm"))

    def test_fight_overlay_mood_states(self):
        clean_boss = CardView("Lady Sarevess", "11:23", "24 s", "Boss kill", 0.96, True, "Clean.", None, boss=True, big="96%")
        self.assertEqual(evaluate_fight_mood(clean_boss, streak=5).pose, "paladin-wink")

        died = CardView("Trash", "43:57", "12 s", "", 0.24, False, "Killed.", ("Died at 43:57", "Divine Shield was ready"), died=True, big="24%")
        self.assertEqual(evaluate_fight_mood(died).pose, "lich-facepalm")

        gap = CardView("Trash", "6:25", "90 s", "", 0.80, False, "Gap.", ("Consecration sat ready", "18 s"), big="80%")
        self.assertEqual(evaluate_fight_mood(gap).pose, "lich-peek")


class StreakAndQuestTests(unittest.TestCase):
    def test_frostfire_streak_counts_clean_runs_and_resets_on_death_or_gap(self):
        clean = lambda i: {"id": f"f{i}", "damage": 1000, "efficiency": 0.94, "result": "killed"}  # noqa: E731
        gap = {"id": "g1", "damage": 1000, "efficiency": 0.72, "result": "killed"}
        died = {"id": "d1", "damage": 1000, "efficiency": 0.95, "result": "you died"}
        fights = [clean(1), clean(2), clean(3), clean(4), clean(5), clean(6), gap, clean(7), clean(8), clean(9), clean(10), clean(11)]
        st = compute_frostfire_streak(fights)
        self.assertEqual((st.current, st.best, st.tier), (5, 6, "frostfire"))
        st_dead = compute_frostfire_streak([*fights, died])
        self.assertEqual((st_dead.current, st_dead.best, st_dead.tier), (0, 6, "spark"))

    def test_two_tier_quests_live_pull_and_run_checkpoint(self):
        with tempfile.TemporaryDirectory() as tmp, mock.patch.dict(os.environ, {"APPDATA": tmp}):
            paths = Paths(Path(tmp) / "wow")
            qs = QuestStore(paths)
            # 1. Live pull quest (v1.3.0 Utility pillar)
            q_live = quest_from_fix(
                Fix("Save Hammer of Justice for dangerous casts", 4.2, "Interrupts, stops & utility"),
                run_id="r1",
            )
            self.assertEqual((q_live.tier, q_live.target), ("live", 10))
            qs.pin(q_live)
            for i in range(10):
                prog, thawed = qs.record_fight({
                    "id": f"pull-{i}",
                    "interrupts": 1,
                    "result": "killed",
                })
                self.assertTrue(prog)
                self.assertEqual(thawed, i == 9)
            self.assertTrue(qs.active.thawed)
            self.assertEqual(qs.completed_count, 1)

            # 2. Run-checkpoint quest (v1.3.0 Threat discipline pillar)
            q_run = quest_from_fix(
                Fix("Let tank establish 1.5s anchor", 3.4, "Threat discipline & pull control"),
                run_id="r1",
            )
            self.assertEqual((q_run.tier, q_run.target), ("run", 1))
            qs.pin(q_run)
            # Same run does not thaw
            self.assertFalse(
                qs.record_run("r1", DebriefView(measures=[Measure("Threat discipline & pull control", 92.0, "m-cd", "", True)]))
            )
            # Next run with pillar >= 85 thaws it
            self.assertTrue(
                qs.record_run("r2", DebriefView(measures=[Measure("Threat discipline & pull control", 88.0, "m-cd", "", True)]))
            )
            self.assertEqual(qs.completed_count, 2)


if __name__ == "__main__":
    unittest.main()
