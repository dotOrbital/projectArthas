"""Tests for @arthas/wow-dungeon-grader v1.3.0 integration, view models, and UI tokens."""
from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from dips_score.debrief import build_view
from dips_score.group_view import build_group
from dips_score.scoring.grader import (
    SCHEMA_VERSION,
    PartyReport,
    ReportBundle,
    grade_for_score,
    list_dungeon_runs,
    write_party_report,
    write_report_bundle,
)
from dips_score.ui import tokens


def _real_shape_bundle_dict(name: str = "Bao", role: str = "dps", score: float = 87.2, grade: str = "A+", penalty: int = 0) -> dict:
    """Exact JSON contract emitted by packages/wow-dungeon-grader/src/orchestrator.mjs + ladder.mjs + coachingEngine.mjs."""
    return {
        "schemaVersion": SCHEMA_VERSION,
        "role": role,
        "ruleset": "forever",
        "zoneName": "Blackrock Depths",
        "player": {
            "guid": f"Player-{name}",
            "name": f"{name}-Kahn",
            "shortName": name,
            "className": "Paladin",
            "ilvl": 54,
        },
        "grades": {
            "beginner": {
                "rawScore": score,
                "rawGrade": "A+",
                "finalGrade": grade,
                "finalLabel": "High-Impact Dungeon DPS",
                "penaltySteps": penalty,
            },
            "intermediate": {
                "rawScore": round(score - 10.6, 1),
                "rawGrade": "B",
                "finalGrade": "B",
                "finalLabel": "Steady Dungeon Output",
                "penaltySteps": penalty,
            },
        },
        "coaching": {
            "strengths": [
                "Party damage share & DPS pace (96/100): 31.2% of party damage.",
                "Live combat uptime (91/100): 92% active combat seconds.",
            ],
            "habits": [
                {
                    "title": "Step behind mobs once the tank plants the pack",
                    "culprit": "Frontal cleave intake 18% maxHP/min",
                    "how": "Strafe through the mob's flank after Sunder lands",
                    "payoff": "+3.2 raw pts",
                    "criterionId": "D4_1",
                    "ptsLost": 3.2,
                }
            ],
            "threeMoments": [
                {"label": "Signature Play", "title": "Lord Incendius burn", "detail": "Top burst window with zero cleave hits."}
            ],
        },
        "evaluation": {
            "meterParityPct": 100.0,
            "totalCombatSec": 900.0,
            "scoring": {
                "beginner": {
                    "categories": [
                        {"id": 1, "name": "Damage output & boss execution", "baseWeight": 30, "effectiveWeight": 30.8, "score": 92.0, "band": "Strong", "points": 28.3},
                        {"id": 2, "name": "Threat discipline & pull control", "baseWeight": 25, "effectiveWeight": 25.6, "score": 88.0, "band": "Strong", "points": 22.5},
                        {"id": 3, "name": "Interrupts, stops & utility", "baseWeight": 15, "effectiveWeight": 12.8, "score": 76.0, "band": "Solid", "points": 9.7},
                        {"id": 4, "name": "Mechanics & positioning", "baseWeight": 15, "effectiveWeight": 15.4, "score": 85.0, "band": "Strong", "points": 13.1},
                        {"id": 5, "name": "Self-preservation & survival", "baseWeight": 15, "effectiveWeight": 15.4, "score": 88.0, "band": "Strong", "points": 13.6},
                        {"id": 6, "name": "Optional n/a category", "baseWeight": 0, "effectiveWeight": 0, "score": None, "band": "n/a", "points": 0},
                    ],
                    "criteria": [
                        {"id": "D4_1", "cat": 4, "catName": "Mechanics & positioning", "value": 68, "pointsLost": 3.2}
                    ],
                }
            },
        },
        "markdown": "# Sample Report\n",
        "htmlDeck": "<!doctype html><html><body>Deck</body></html>",
        "svgs": {"pillar_scores.svg": "<svg></svg>"},
        "sanity": {"ok": True, "issues": []},
    }


def _sample_bundle(name: str = "Bao", role: str = "dps", score: float = 87.2, grade: str = "A+", penalty: int = 0) -> ReportBundle:
    return ReportBundle.from_dict(_real_shape_bundle_dict(name, role, score, grade, penalty))


class GraderV13Tests(unittest.TestCase):
    def test_grade_ladder_matches_js_ladder_mjs(self):
        self.assertEqual(grade_for_score(97.5), "S+")
        self.assertEqual(grade_for_score(93.0), "S")
        self.assertEqual(grade_for_score(90.0), "S-")
        self.assertEqual(grade_for_score(87.2), "A+")
        self.assertEqual(grade_for_score(85.0), "A")
        self.assertEqual(grade_for_score(80.0), "A-")
        self.assertEqual(grade_for_score(77.0), "B+")
        self.assertEqual(grade_for_score(67.0), "C+")
        self.assertEqual(grade_for_score(50.0), "D")
        self.assertEqual(grade_for_score(49.9), "F")
        self.assertEqual(grade_for_score(None), "-")

    def test_all_15_v13_pillars_have_distinct_semantic_inks(self):
        pillars = [
            "Damage output & boss execution",
            "Threat discipline & pull control",
            "Interrupts, stops & utility",
            "Mechanics & positioning",
            "Self-preservation & survival",
            "Triage & life saving",
            "Mana, spell ranks & pacing",
            "Pull strategy, threat & cooldowns",
            "Dispels, utility & filler",
            "Self-care & positioning",
            "Threat control & pull anchor",
            "Mitigation, debuffs & stability",
            "Interrupts, stops & positioning",
            "Pace & healer mana awareness",
            "Tank damage & armor sunders",
        ]
        for name in pillars:
            self.assertNotEqual(tokens.ink_for(name), "m-act", f"{name} fell back to m-act")

    def test_debrief_view_from_real_js_contract(self):
        bundle = _sample_bundle(penalty=2, grade="A-")
        view = build_view(bundle, [])
        self.assertEqual(view.grade, "A-")
        self.assertEqual(view.raw_grade, "A+")
        self.assertEqual(view.penalty_steps, 2)
        self.assertIn("stepped down 2 rungs", view.penalty_note)
        self.assertEqual(view.intermediate_grade, "B")
        self.assertEqual(len(view.measures), 5)
        self.assertEqual(len(view.categories), 6)  # includes nullable n/a category without crashing
        self.assertTrue(view.categories[-1].unavailable)
        self.assertIsNotNone(view.fix)
        self.assertEqual(view.fix.points, 3.2)
        self.assertEqual(view.fix.category, "Mechanics & positioning")
        self.assertIn("Strafe through", view.fix.how)
        self.assertEqual(len(view.strengths), 2)
        self.assertNotIn("—", view.verdict)

    def test_group_view_from_real_party_contract(self):
        b1 = _sample_bundle("Zugz", "dps", 89.3, "A+")
        b2 = _sample_bundle("Spinnicker", "tank", 88.8, "A-")
        party = PartyReport(
            schema_version=SCHEMA_VERSION,
            zone_name="Blackrock Depths",
            file="WoWCombatLog.txt",
            line_range=[1, 100],
            meter_parity_pct=100.0,
            duration_sec=1800.0,
            total_combat_sec=900.0,
            pull_count=20,
            boss_stats=[],
            party_summary=[],
            reports=[b2, b1],
        )
        fake_analysis = SimpleNamespace(party=party, data=SimpleNamespace(player_guid="Player-Spinnicker"))
        gv = build_group(fake_analysis)
        self.assertEqual(gv.of, 2)
        self.assertEqual(gv.cards[0].name, "Zugz")
        self.assertEqual(gv.cards[1].name, "Spinnicker")
        self.assertEqual(gv.place, 2)
        self.assertAlmostEqual(gv.behind_next, 0.5)
        self.assertEqual(gv.cards[0].plus[0][0], "Party damage share & DPS pace (96/100)")

    def test_write_report_bundle_and_non_ascii_slug_safety(self):
        b1 = _sample_bundle("玩家一", "dps", 87.2, "A+")
        b2 = _sample_bundle("玩家二", "dps", 85.0, "A")
        with tempfile.TemporaryDirectory() as td:
            written = write_report_bundle(b1, Path(td) / "single")
            self.assertTrue(written["markdown"].is_file())
            self.assertTrue(written["html"].is_file())
            party = PartyReport(
                schema_version=SCHEMA_VERSION,
                zone_name="Blackrock Depths",
                file="WoWCombatLog.txt",
                line_range=[1, 100],
                meter_parity_pct=100.0,
                duration_sec=1800.0,
                total_combat_sec=900.0,
                pull_count=20,
                boss_stats=[],
                party_summary=[],
                reports=[b1, b2],
            )
            pw = write_party_report(party, Path(td) / "party")
            dirs = [p for p in (Path(td) / "party").iterdir() if p.is_dir()]
            self.assertEqual(len(dirs), 2)
            self.assertTrue(pw["party_summary"].is_file())

    def test_zone_scanner_filters_cities_and_merges_wipe_bosses(self):
        city_lines = [
            '12/12/2026 10:00:00.000-8  COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18',
            '12/12/2026 10:00:01.000-8  ZONE_CHANGE,1,"Orgrimmar",0',
        ] + [
            f'12/12/2026 10:01:{i % 60:02d}.000-8  SPELL_CAST_SUCCESS,Player-1,"Bao",0x511,0x0,Player-1,"Bao",0x511,0x0,6673,"Battle Shout",0x1'
            for i in range(900)
        ]
        with tempfile.TemporaryDirectory() as td:
            city_log = Path(td) / "WoWCombatLog-city.txt"
            city_log.write_text("\n".join(city_lines) + "\n", encoding="utf-8")
            self.assertEqual(list_dungeon_runs(city_log), [])

            wipe_lines = [
                '12/12/2026 10:00:00.000-8  COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18',
                '12/12/2026 10:00:01.000-8  ZONE_CHANGE,230,"Blackrock Depths",1',
                '12/12/2026 10:01:00.000-8  SPELL_CAST_SUCCESS,Player-1,"Bao",0x511,0x0,Player-1,"Bao",0x511,0x0,6673,"Battle Shout",0x1',
                '12/12/2026 10:03:00.000-8  ZONE_CHANGE,230,"Blackrock Depths",1',
                '12/12/2026 10:05:00.000-8  ENCOUNTER_START,227,"High Interrogator Gerstahn",1,5,230',
                '12/12/2026 10:06:00.000-8  ENCOUNTER_END,227,"High Interrogator Gerstahn",1,5,1,60000',
            ]
            wipe_log = Path(td) / "WoWCombatLog-wipe.txt"
            wipe_log.write_text("\n".join(wipe_lines) + "\n", encoding="utf-8")
            segs = list_dungeon_runs(wipe_log)
            self.assertEqual(len(segs), 1)
            self.assertEqual(segs[0].zone_name, "Blackrock Depths")
            self.assertEqual(segs[0].encounter_count, 1)
            self.assertGreater(segs[0].start_ts, 0)


if __name__ == "__main__":
    unittest.main()
