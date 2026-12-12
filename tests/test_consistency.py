"""Consistency tests for Phase 1: cooldown overlap, permanent pet attribution, alt-switch,
clock fallback, exact player GUID, and Forever SpellData channel/next-swing rules."""
from __future__ import annotations

import unittest
from datetime import datetime, timedelta

from dips_score.live.summary import summarize
from dips_score.live.tracker import Tracker
from dips_score.model.casts import pets_of
from dips_score.model.pulls import find_enemies
from dips_score.model.roster import Player
from dips_score.model.run import Fight, RunData, TLine, build
from dips_score.scoring.cooldowns import measure_cooldowns
from dips_score.scoring.healer import healer_base, measure_healer
from dips_score.scoring.metrics import NEXT_SWING, measure
from dips_score.sources.combatlog import (
    AFFILIATION_MINE,
    REACTION_FRIENDLY,
    REACTION_HOSTILE,
    TYPE_NPC,
    TYPE_PET,
    TYPE_PLAYER,
    Event,
    UnitInfo,
    parse_line,
)
from dips_score.sources.savedvars import Anchor, Line, Run, Segment
from dips_score.sources.spelldata import channel_duration

T0 = datetime(2026, 11, 25, 20, 0, 0)
ME = "Player-1-0001"
TANK = "Player-1-0002"
PARTY_LOCK = "Player-1-0003"
MY_PET = "Pet-0-1-1-1-100-0001"
PARTY_PET = "Pet-0-1-1-1-200-0002"
MOB = "Creature-0-1-48-1-500-0001"
ME_FLAGS = AFFILIATION_MINE | REACTION_FRIENDLY | TYPE_PLAYER
MY_PET_FLAGS = AFFILIATION_MINE | REACTION_FRIENDLY | TYPE_PET
PARTY_FLAGS = 0x2 | REACTION_FRIENDLY | TYPE_PLAYER
PARTY_PET_FLAGS = 0x2 | REACTION_FRIENDLY | TYPE_PET
MOB_FLAGS = 0x8 | REACTION_HOSTILE | TYPE_NPC


def _ev(dt: float, event: str, src: str, src_name: str, src_flags: int,
        dst: str, dst_name: str, dst_flags: int, **kw) -> Event:
    return Event(T0 + timedelta(seconds=dt), event, src, src_name, src_flags,
                 dst, dst_name, dst_flags, **kw)


class CooldownOverlapTests(unittest.TestCase):
    def test_party_pulled_fight_is_not_dropped_from_cooldowns(self):
        # Tank pulls at t=0; player enters combat (R,1 -> w.start) at t=4.0.
        events = [
            _ev(0.0, "SWING_DAMAGE", TANK, "Tank", PARTY_FLAGS, MOB, "Guard", MOB_FLAGS, amount=50),
            _ev(2.0, "SWING_DAMAGE", TANK, "Tank", PARTY_FLAGS, MOB, "Guard", MOB_FLAGS, amount=50),
            _ev(4.0, "SPELL_CAST_SUCCESS", ME, "Me", ME_FLAGS, MOB, "Guard", MOB_FLAGS,
                spell_id=20271, spell_name="Judgement"),
            _ev(4.0, "SPELL_DAMAGE", ME, "Me", ME_FLAGS, MOB, "Guard", MOB_FLAGS,
                spell_id=20271, spell_name="Judgement", amount=200),
            *[_ev(t, "SWING_DAMAGE", TANK, "Tank", PARTY_FLAGS, MOB, "Guard", MOB_FLAGS, amount=50)
              for t in (6.0, 8.0, 10.0, 12.0, 14.0, 16.0)],
            _ev(18.0, "SWING_DAMAGE", ME, "Me", ME_FLAGS, MOB, "Guard", MOB_FLAGS, amount=100),
            _ev(20.0, "UNIT_DIED", "", "", 0, MOB, "Guard", MOB_FLAGS),
        ]
        rd = RunData(
            run=Run("r1", "Me - Realm", "BFD", "party", 1, 48, int(T0.timestamp()), None),
            start=T0, end=T0 + timedelta(seconds=25),
            lines=[], events=events, player_guid=ME, sync=[],
            fights=[Fight(4.0, 20.0)],
        )
        book = {"Judgement": {"gaps": [8.0, 8.0, 8.0], "avg": 200.0, "last": None, "cast": False}}
        whole, per_fight = measure_cooldowns(rd, book)
        self.assertEqual(len(per_fight), 1)
        self.assertGreater(whole.damage, 0)
        self.assertTrue(any(r.name == "Judgement" for r in whole.rows))
        self.assertGreater(whole.lost, 0)


class PetAttributionTests(unittest.TestCase):
    def test_owner_guid_parsed_from_advanced_combat_log(self):
        line = (
            '11/25/2026 20:00:05.000-8  SPELL_CAST_SUCCESS,'
            f'{PARTY_PET},"Imp",0x1112,0x0,{MOB},"Guard",0x10a48,0x0,'
            f'3110,"Firebolt",0x4,{PARTY_PET},{PARTY_LOCK},500,500,0,0,10,0,0,0,0,100,100,20,1.0,2.0,48,0.0,30'
        )
        e = parse_line(line)
        self.assertIsNotNone(e)
        self.assertIsNotNone(e.info)
        self.assertEqual(e.info.owner_guid, PARTY_LOCK)

    def test_permanent_pet_attributed_without_spell_summon_across_live_and_run(self):
        # No SPELL_SUMMON and no ACL: player's permanent pet has AFFILIATION_MINE | TYPE_PET.
        # Party warlock's pre-summoned pet has owner_guid on its SPELL_CAST_SUCCESS UnitInfo.
        pet_info = UnitInfo(PARTY_PET, 500, 500, 0, 100, 100, 0.0, 0.0, 48, 0.0, 30, owner_guid=PARTY_LOCK)
        events = [
            _ev(0.0, "SWING_DAMAGE", MY_PET, "Wolf", MY_PET_FLAGS, MOB, "Guard", MOB_FLAGS, amount=120),
            _ev(1.0, "SPELL_CAST_SUCCESS", ME, "Me", ME_FLAGS, MOB, "Guard", MOB_FLAGS,
                spell_id=1978, spell_name="Serpent Sting"),
            _ev(1.0, "SPELL_DAMAGE", ME, "Me", ME_FLAGS, MOB, "Guard", MOB_FLAGS,
                spell_id=1978, spell_name="Serpent Sting", amount=80),
            _ev(1.5, "SPELL_CAST_SUCCESS", PARTY_LOCK, "Lock", PARTY_FLAGS, MOB, "Guard", MOB_FLAGS,
                spell_id=686, spell_name="Shadow Bolt"),
            _ev(2.0, "SPELL_CAST_SUCCESS", PARTY_PET, "Imp", PARTY_PET_FLAGS, MOB, "Guard", MOB_FLAGS,
                spell_id=3110, spell_name="Firebolt", info=pet_info),
            _ev(2.1, "SPELL_DAMAGE", PARTY_PET, "Imp", PARTY_PET_FLAGS, MOB, "Guard", MOB_FLAGS,
                spell_id=3110, spell_name="Firebolt", amount=150),
            _ev(5.0, "PARTY_KILL", MY_PET, "Wolf", MY_PET_FLAGS, MOB, "Guard", MOB_FLAGS),
            _ev(5.0, "UNIT_DIED", "", "", 0, MOB, "Guard", MOB_FLAGS),
        ]

        # 1. Live Tracker + summarize
        tr = Tracker()
        for e in events:
            tr.feed(e)
        f = tr.flush()
        self.assertIsNotNone(f)
        s = summarize(f, ME, "Me", {}, [])
        self.assertIsNotNone(s)
        self.assertEqual(s["damage"], 200)  # 80 player + 120 permanent pet
        self.assertEqual(s["group"]["members"][0]["damage"], 150)  # party pet via owner_guid

        # 2. Run model: pets_of, find_enemies, metrics, healer_base
        roster = {
            ME: Player(ME, "Me", "HUNTER", "DPS", is_me=True),
            PARTY_LOCK: Player(PARTY_LOCK, "Lock", "WARLOCK", "DPS"),
        }
        rd = RunData(
            run=Run("r1", "Me - Realm", "BFD", "party", 1, 48, int(T0.timestamp()), None),
            start=T0, end=T0 + timedelta(seconds=10),
            lines=[TLine(0.0, "R", ["1"], 0), TLine(5.0, "R", ["0"], 0)],
            events=events, player_guid=ME, sync=[], fights=[Fight(0.0, 5.0)],
        )
        owned = pets_of(rd, roster)
        self.assertIn(MY_PET, owned[ME])
        self.assertIn(PARTY_PET, owned[PARTY_LOCK])

        enemies = find_enemies(rd, roster)
        self.assertEqual(enemies[MOB].engaged_by, ME)
        self.assertEqual(enemies[MOB].killer, ME)

        m = measure(rd)
        self.assertEqual(m.damage, 200)
        self.assertEqual(m.kills, 1)

        hb = healer_base(rd)
        hm = measure_healer(rd, base=hb)
        self.assertEqual(hm.group_damage, 350)  # 80 + 120 + 150


class AltSwitchAndSyncTests(unittest.TestCase):
    def test_tracker_switches_character_on_alt_login(self):
        alt = "Player-1-9999"
        tr = Tracker()
        tr.feed(_ev(0.0, "SWING_DAMAGE", ME, "Main", ME_FLAGS, MOB, "Guard", MOB_FLAGS, amount=100))
        tr.feed(_ev(2.0, "UNIT_DIED", "", "", 0, MOB, "Guard", MOB_FLAGS))
        # Log onto alt without restarting the app
        mob2 = "Creature-0-1-48-1-501-0002"
        done = tr.feed(_ev(10.0, "SWING_DAMAGE", alt, "Alt", ME_FLAGS, mob2, "Wolf", MOB_FLAGS, amount=90))
        self.assertIsNotNone(done)
        self.assertEqual(tr.me, alt)
        tr.feed(_ev(12.0, "SWING_DAMAGE", alt, "Alt", ME_FLAGS, mob2, "Wolf", MOB_FLAGS, amount=90))
        tr.feed(_ev(13.0, "UNIT_DIED", "", "", 0, mob2, "Wolf", MOB_FLAGS))
        f2 = tr.flush()
        self.assertIsNotNone(f2)
        s2 = summarize(f2, alt, "Alt", {}, [])
        self.assertIsNotNone(s2)
        self.assertEqual(s2["damage"], 180)

    def test_unanchored_segment_two_stays_after_segment_one_and_uses_run_guid(self):
        t0_epoch = int(T0.timestamp())
        seg1 = Segment(
            t0=0.0,
            anchors=[Anchor(t0_epoch, T0, 0.0, 2.0)],
            lines=[Line(0, "R", ["1"]), Line(60000, "R", ["0"])],
        )
        seg2 = Segment(
            t0=0.0,
            anchors=[],
            lines=[Line(1000, "R", ["1"]), Line(5000, "R", ["0"])],
        )
        run = Run("r1", "Me - Realm", "BFD", "party", 1, 48, t0_epoch, None, [seg1, seg2], guid=ME)
        rd = build(run, [])
        self.assertEqual(rd.player_guid, ME)
        self.assertEqual(len(rd.fights), 2)
        self.assertGreaterEqual(rd.fights[1].start, rd.fights[0].end)


class ForeverSpellDataTests(unittest.TestCase):
    def test_holy_strike_is_next_swing_and_drain_life_channel_prevents_fake_idle(self):
        self.assertIn("Holy Strike", NEXT_SWING)
        self.assertEqual(channel_duration(689), 5.0)

        events = [
            _ev(0.0, "SPELL_CAST_SUCCESS", ME, "Me", ME_FLAGS, MOB, "Guard", MOB_FLAGS,
                spell_id=689, spell_name="Drain Life"),
            _ev(1.0, "SPELL_PERIODIC_DAMAGE", ME, "Me", ME_FLAGS, MOB, "Guard", MOB_FLAGS,
                spell_id=689, spell_name="Drain Life", amount=50),
            _ev(5.0, "SPELL_CAST_SUCCESS", ME, "Me", ME_FLAGS, MOB, "Guard", MOB_FLAGS,
                spell_id=686, spell_name="Shadow Bolt"),
            _ev(5.0, "SPELL_DAMAGE", ME, "Me", ME_FLAGS, MOB, "Guard", MOB_FLAGS,
                spell_id=686, spell_name="Shadow Bolt", amount=150),
            _ev(5.5, "UNIT_DIED", "", "", 0, MOB, "Guard", MOB_FLAGS),
        ]
        tr = Tracker()
        for e in events:
            tr.feed(e)
        f = tr.flush()
        book = {"Shadow Bolt": {"gaps": [1.5, 1.5], "avg": 150.0}}
        s = summarize(f, ME, "Me", book, [])
        self.assertIsNotNone(s)
        self.assertEqual(s["idle"]["with_resource"], 0.0)


class Phase2FairnessTests(unittest.TestCase):
    def test_healer_pacing_exempt_from_late_press(self):
        from dips_score.model.pulls import Pack, Pull
        from dips_score.scoring.pacing import measure_pacing
        info = UnitInfo(ME, 1000, 1000, 0, 1000, 1000, 0.0, 0.0, 48, 0.0, 30)
        events = [_ev(0.0, "SPELL_CAST_SUCCESS", ME, "Me", ME_FLAGS, ME, "Me", ME_FLAGS, info=info)]
        fight = Fight(2.0, 20.0)
        pull = Pull(0, fight, [Pack(2.0, [], TANK, "Charge", False)])
        rd = RunData(
            run=Run("r1", "Me - Realm", "BFD", "party", 1, 48, int(T0.timestamp()), None),
            start=T0, end=T0 + timedelta(seconds=25),
            lines=[TLine(8.0, "A", ["1", "spell", "2050", "K"], 0)],  # first press 6s after pull
            events=events, player_guid=ME, sync=[], fights=[fight],
        )
        pc_dps = measure_pacing(rd, [pull], ME, exempt_late=False)
        pc_heal = measure_pacing(rd, [pull], ME, exempt_late=True)
        self.assertEqual(len(pc_dps.late), 1)
        self.assertEqual(len(pc_heal.late), 0)

    def test_overflowing_cup_ignores_efficient_healer(self):
        from dips_score.model.summary import PlayerStats, Summary, _awards
        healer = Player(ME, "Heals", "PRIEST", "HEALER", is_me=True)
        s = Summary(stats={ME: PlayerStats(healer, healing=18000, overheal=2000)})  # 10% overheal
        titles = [a.title for a in _awards(s)]
        self.assertNotIn("Overflowing Cup", titles)

    def test_cross_class_dispels_do_not_penalize_other_class(self):
        from dips_score.scoring.interrupts import interrupt_base, measure_interrupts
        events = [
            _ev(1.0, "SPELL_AURA_APPLIED", MOB, "Guard", MOB_FLAGS, TANK, "Tank", PARTY_FLAGS,
                spell_id=101, spell_name="Poison", aura_type="DEBUFF"),
            _ev(2.0, "SPELL_DISPEL", ME, "Shaman", ME_FLAGS, TANK, "Tank", PARTY_FLAGS,
                spell_id=526, spell_name="Cure Poison", extra_spell_id=101),
            _ev(3.0, "SPELL_AURA_APPLIED", MOB, "Guard", MOB_FLAGS, TANK, "Tank", PARTY_FLAGS,
                spell_id=202, spell_name="Curse", aura_type="DEBUFF"),
            _ev(4.0, "SPELL_DISPEL", PARTY_LOCK, "Mage", PARTY_FLAGS, TANK, "Tank", PARTY_FLAGS,
                spell_id=475, spell_name="Remove Curse", extra_spell_id=202),
            # Second Curse goes undispelled; Shaman must not be penalized for Curse (202).
            _ev(5.0, "SPELL_AURA_APPLIED", MOB, "Guard", MOB_FLAGS, TANK, "Tank", PARTY_FLAGS,
                spell_id=202, spell_name="Curse", aura_type="DEBUFF"),
        ]
        rd = RunData(
            run=Run("r1", "Me - Realm", "BFD", "party", 1, 48, int(T0.timestamp()), None),
            start=T0, end=T0 + timedelta(seconds=20),
            lines=[], events=events, player_guid=ME, sync=[], fights=[Fight(0.0, 20.0)],
        )
        ib = interrupt_base(rd, {ME})
        im = measure_interrupts(rd, base=ib)
        self.assertIsNotNone(im.dispel)
        self.assertEqual(im.dispel.missed, 0)

    def test_paladin_dual_seals_union_in_upkeep(self):
        from dips_score.scoring.upkeep import measure_upkeep, upkeep_base
        events = [
            _ev(0.0, "SPELL_AURA_APPLIED", ME, "Pal", ME_FLAGS, ME, "Pal", ME_FLAGS,
                spell_id=20154, spell_name="Seal of Righteousness", aura_type="BUFF"),
            _ev(10.0, "SPELL_AURA_REMOVED", ME, "Pal", ME_FLAGS, ME, "Pal", ME_FLAGS,
                spell_id=20154, spell_name="Seal of Righteousness", aura_type="BUFF"),
            _ev(10.0, "SPELL_AURA_APPLIED", ME, "Pal", ME_FLAGS, ME, "Pal", ME_FLAGS,
                spell_id=407798, spell_name="Seal of Martyrdom", aura_type="BUFF"),
            _ev(20.0, "SPELL_AURA_REMOVED", ME, "Pal", ME_FLAGS, ME, "Pal", ME_FLAGS,
                spell_id=407798, spell_name="Seal of Martyrdom", aura_type="BUFF"),
        ]
        rd = RunData(
            run=Run("r1", "Pal - Realm", "BFD", "party", 1, 48, int(T0.timestamp()), None),
            start=T0, end=T0 + timedelta(seconds=20),
            lines=[], events=events, player_guid=ME, sync=[], fights=[Fight(0.0, 20.0)],
        )
        ub = upkeep_base(rd, "PALADIN")
        um = measure_upkeep(rd, base=ub)
        self.assertEqual(len(um.rows), 1)
        self.assertEqual(um.rows[0].name, "Seal")
        self.assertAlmostEqual(um.rows[0].uptime, 1.0, places=2)

    def test_tank_initial_miss_not_double_counted_in_pickups(self):
        from dips_score.scoring.tank import measure_tank, tank_base
        events = [
            # Mob's very first swing hits DPS (not tank) -> Holding mobs issue, not Pickups loss.
            _ev(1.0, "SWING_DAMAGE", MOB, "Guard", MOB_FLAGS, PARTY_LOCK, "Lock", PARTY_FLAGS, amount=100),
            # Tank then picks it up at t=3.0 and later loses it at t=6.0 -> 1 Pickups loss.
            _ev(3.0, "SWING_DAMAGE", MOB, "Guard", MOB_FLAGS, ME, "Tank", ME_FLAGS, amount=80),
            _ev(6.0, "SWING_DAMAGE", MOB, "Guard", MOB_FLAGS, PARTY_LOCK, "Lock", PARTY_FLAGS, amount=100),
            _ev(7.5, "SWING_DAMAGE", MOB, "Guard", MOB_FLAGS, ME, "Tank", ME_FLAGS, amount=80),
        ]
        rd = RunData(
            run=Run("r1", "Tank - Realm", "BFD", "party", 1, 48, int(T0.timestamp()), None),
            start=T0, end=T0 + timedelta(seconds=15),
            lines=[], events=events, player_guid=ME, sync=[], fights=[Fight(0.0, 15.0)],
        )
        tb = tank_base(rd, [], [], who=ME)
        tm = measure_tank(rd, base=tb)
        self.assertEqual(len(tm.losses), 1)
        self.assertAlmostEqual(tm.losses[0].response, 1.5, places=2)


class Phase3UpgradeAndWipeTests(unittest.TestCase):
    def test_dual_wield_one_hand_compares_against_weaker_weapon_slot(self):
        from dips_score.live import gearworth, upgrades
        char = {
            "class": "ROGUE",
            "items": {16: {"id": 1}, 17: {"id": 2}},
            "itemstats": {
                16: {gearworth.DPS: 30.0, gearworth.AGI: 10},  # strong main hand
                17: {gearworth.DPS: 15.0, gearworth.AGI: 2},   # weak off hand
            },
            "tips": {16: [(0, "One-Hand", "")], 17: [(0, "One-Hand", "")]},
            "market": {
                "taken": int(T0.timestamp()), "money": 500000,
                "rows": [{
                    "n": 1, "id": 999, "name": "Sharp Dagger", "base": "Sharp Dagger",
                    "quality": 3, "kind": 13, "price": 100000, "count": 1, "unique": False,
                    "stats": {gearworth.DPS: 22.0, gearworth.AGI: 6}, "tips": [],
                }],
            },
        }
        res = upgrades.upgrades(char, {"gear_role": "melee"}, now=T0)
        self.assertIsNotNone(res)
        self.assertEqual(len(res["rows"]), 1)
        self.assertGreater(res["rows"][0]["gain"]["rank"], 0)

    def test_wipe_detected_after_mid_run_party_replacement(self):
        from dips_score.model.deaths import find_deaths
        p_ids = [f"Player-1-{i}" for i in range(1, 7)]  # 6 total players (p1 left, p6 replaced)
        roster = {g: Player(g, f"P{i}", "WARRIOR", "DPS") for i, g in enumerate(p_ids, 1)}
        # Players 2..6 are active in the second fight at t=200 and all 5 die.
        events = [
            _ev(1.0, "SWING_DAMAGE", p_ids[0], "P1", PARTY_FLAGS, MOB, "Guard", MOB_FLAGS, amount=50),
            *[_ev(200.0, "SWING_DAMAGE", g, "Px", PARTY_FLAGS, MOB, "Guard", MOB_FLAGS, amount=50) for g in p_ids[1:]],
            *[_ev(205.0 + i, "UNIT_DIED", "", "", 0, g, "Px", PARTY_FLAGS) for i, g in enumerate(p_ids[1:])],
        ]
        rd = RunData(
            run=Run("r1", "P2 - Realm", "BFD", "party", 1, 48, int(T0.timestamp()), None),
            start=T0, end=T0 + timedelta(seconds=220),
            lines=[], events=events, player_guid=p_ids[1], sync=[], fights=[Fight(195.0, 215.0)],
        )
        _, wipes = find_deaths(rd, roster)
        self.assertEqual(len(wipes), 1)


class Phase4UiViewTests(unittest.TestCase):
    def test_healer_fight_card_and_detail_hero_use_dip_response(self):
        from dips_score.fight_view import build_fight
        from dips_score.overlay_view import build_card
        tank_low = UnitInfo(TANK, 400, 1000, 1, 20, 100, 0.0, 0.0, 48, 0.0, 30)
        tank_full = UnitInfo(TANK, 1000, 1000, 1, 20, 100, 0.0, 0.0, 48, 0.0, 30)
        events = [
            _ev(0.0, "SWING_DAMAGE", MOB, "Guard", MOB_FLAGS, TANK, "Tank", PARTY_FLAGS, amount=600, info=tank_low),
            _ev(1.5, "SPELL_HEAL", ME, "Heals", ME_FLAGS, TANK, "Tank", PARTY_FLAGS,
                spell_id=2050, spell_name="Lesser Heal", amount=700, overheal=100, info=tank_full),
            _ev(8.0, "SWING_DAMAGE", TANK, "Tank", PARTY_FLAGS, MOB, "Guard", MOB_FLAGS, amount=100),
            _ev(9.0, "UNIT_DIED", "", "", 0, MOB, "Guard", MOB_FLAGS),
        ]
        tr = Tracker()
        for e in events:
            tr.feed(e)
        f = tr.flush()
        s = summarize(f, ME, "Heals", {}, [])
        self.assertIsNotNone(s)
        self.assertTrue(s["healing_role"])
        self.assertEqual(s["healer"]["dips"], 1)
        self.assertAlmostEqual(s["healer"]["median"], 1.5, places=1)
        card = build_card(s)
        self.assertEqual(card.big, "1.5 s")
        self.assertEqual(card.kind, "Healer")
        fv = build_fight(s)
        self.assertEqual(fv.big, "1.5")
        self.assertEqual(fv.unit, " s")
        self.assertIn("median response", fv.caption)

    def test_non_healer_saves_bonus_and_group_card_badge(self):
        from dips_score.analysis import Analysis
        from dips_score.group_view import build_group
        from dips_score.model.summary import Award, PlayerStats, Summary
        from dips_score.scoring.group import group_data, rank_group
        from dips_score.scoring.healer import HealerMetrics
        from dips_score.scoring.metrics import Metrics
        from dips_score.scoring.score import Scorecard
        # Tank drops to 20% (<35% -> +1.0) and 50% (<60% -> +0.5); DPS Paladin heals both -> +1.5 saves.
        low_crit = UnitInfo(TANK, 200, 1000, 1, 20, 100, 0.0, 0.0, 48, 0.0, 30)
        low_dip = UnitInfo(TANK, 500, 1000, 1, 20, 100, 0.0, 0.0, 48, 0.0, 30)
        events = [
            _ev(1.0, "SWING_DAMAGE", MOB, "Guard", MOB_FLAGS, TANK, "Tank", PARTY_FLAGS, amount=800, info=low_crit),
            _ev(2.0, "SPELL_HEAL", ME, "Pal", ME_FLAGS, TANK, "Tank", PARTY_FLAGS,
                spell_id=635, spell_name="Holy Light", amount=400, overheal=0),
            _ev(10.0, "SWING_DAMAGE", MOB, "Guard", MOB_FLAGS, TANK, "Tank", PARTY_FLAGS, amount=500, info=low_dip),
            _ev(11.0, "SPELL_HEAL", ME, "Pal", ME_FLAGS, TANK, "Tank", PARTY_FLAGS,
                spell_id=635, spell_name="Holy Light", amount=400, overheal=0),
            _ev(12.0, "SWING_DAMAGE", ME, "Pal", ME_FLAGS, MOB, "Guard", MOB_FLAGS, amount=500),
            _ev(12.0, "SWING_DAMAGE", TANK, "Tank", PARTY_FLAGS, MOB, "Guard", MOB_FLAGS, amount=500),
        ]
        roster = {
            ME: Player(ME, "Pal", "PALADIN", "DPS", is_me=True),
            TANK: Player(TANK, "Tank", "WARRIOR", "TANK"),
        }
        rd = RunData(
            run=Run("r1", "Pal - Realm", "BFD", "party", 1, 48, int(T0.timestamp()), None),
            start=T0, end=T0 + timedelta(seconds=20),
            lines=[], events=events, player_guid=ME, sync=[], fights=[Fight(0.0, 20.0)],
        )
        summary = Summary(stats={ME: PlayerStats(roster[ME], damage=500, healing=800),
                                 TANK: PlayerStats(roster[TANK], damage=500)})
        a = Analysis(rd, "dps", Metrics(), HealerMetrics(), Scorecard(80, "A"), [], roster=roster, summary=summary)
        a.group = group_data(a)
        a.ranking = rank_group(a)
        pal_pl = next(pl for pl in a.ranking if pl.guid == ME)
        self.assertAlmostEqual(pal_pl.saves_points, 1.5, places=2)
        gv = build_group(a)
        pal_card = next(c for c in gv.cards if c.you)
        self.assertEqual(pal_card.saves_badge, "+1.5 SAVES")
        self.assertIn("saves", pal_card.reason)

        # With Patch Kit (+2), saves (+1.5) must NOT stack on top of Patch Kit.
        a.summary.awards = [Award("Patch Kit", "Most healing", ME, "800 healing", good=True)]
        a.ranking = rank_group(a)
        pal_with_patch = next(pl for pl in a.ranking if pl.guid == ME)
        self.assertAlmostEqual(pal_with_patch.points - pal_pl.points, 0.5, places=2)


if __name__ == "__main__":
    unittest.main()
