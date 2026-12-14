"""End-of-dungeon party numbers table, synchronized with v1.3.0 party telemetry when available."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from ..sources.combatlog import is_enemy
from .deaths import Death
from .pulls import Pull
from .roster import Player
from .run import RunData


@dataclass
class PlayerStats:
    player: Player
    damage: int = 0
    boss_damage: int = 0
    trash_damage: int = 0
    healing: int = 0
    overheal: int = 0
    taken: int = 0
    deaths: int = 0
    interrupts: int = 0
    dispels: int = 0
    killing_blows: int = 0
    pulls_started: int = 0
    casts: int = 0
    active_time: float = 0.0

    @property
    def dps(self) -> float:
        return self.damage / self.active_time if self.active_time else 0.0

    @property
    def hps(self) -> float:
        return self.healing / self.active_time if self.active_time else 0.0

    @property
    def overheal_share(self) -> float:
        n = self.healing + self.overheal
        return self.overheal / n if n else 0.0


@dataclass
class Summary:
    stats: dict[str, PlayerStats] = field(default_factory=dict)
    combat_time: float = 0.0
    bosses_killed: int = 0
    bosses: int = 0
    trash_killed: int = 0
    wipes: int = 0


def summarize(
    rd: RunData,
    roster: dict[str, Player],
    pulls: list[Pull],
    deaths: list[Death],
    pets: dict[str, set[str]],
    wipes: int = 0,
    *,
    party: Any = None,
) -> Summary:
    combat_t = float(party.total_combat_sec) if (party and party.total_combat_sec) else sum(f.duration for f in rd.fights)
    s = Summary(combat_time=combat_t, wipes=wipes)
    s.stats = {g: PlayerStats(p, active_time=s.combat_time) for g, p in roster.items()}
    owner = {pet: g for g, ps in pets.items() for pet in ps}
    boss_windows = [(f.start - 2, f.end + 2) for f in rd.fights if f.boss]

    def who(guid: str) -> str | None:
        return guid if guid in s.stats else owner.get(guid)

    for e in rd.events:
        g = who(e.src)
        ev = e.event
        if g:
            st = s.stats[g]
            if ev.endswith("_DAMAGE") and not ev.endswith("_LANDED") and is_enemy(e.dst, e.dst_flags):
                st.damage += e.amount
                t = rd.rel(e.ts)
                if any(a <= t <= b for a, b in boss_windows):
                    st.boss_damage += e.amount
                else:
                    st.trash_damage += e.amount
            elif ev.endswith("_HEAL"):
                st.healing += max(0, e.amount - e.overheal)
                st.overheal += e.overheal
            elif ev.endswith("_INTERRUPT"):
                st.interrupts += 1
            elif ev.endswith("_DISPEL"):
                st.dispels += 1
            elif ev == "PARTY_KILL":
                st.killing_blows += 1
            elif ev == "SPELL_CAST_SUCCESS" and g == e.src:
                st.casts += 1
        if e.dst in s.stats and ev.endswith("_DAMAGE") and not ev.endswith("_LANDED"):
            s.stats[e.dst].taken += e.amount
    for d in deaths:
        if d.guid in s.stats:
            s.stats[d.guid].deaths += 1
    for pl in pulls:
        for pk in pl.packs:
            if pk.puller in s.stats:
                s.stats[pk.puller].pulls_started += 1
            s.trash_killed += sum(1 for en in pk.enemies if en.died is not None and not pl.fight.boss)

    # Overlay authoritative v1.3.0 zero-leak party totals when available
    if party and getattr(party, "reports", None):
        ev0 = party.reports[0].evaluation
        for row in ev0.get("party") or []:
            guid = str(row.get("guid", ""))
            st = s.stats.get(guid)
            if st is None:
                continue
            st.damage = int(row.get("dmgDone", st.damage))
            st.healing = int(row.get("effHeal", 0)) + int(row.get("absorbGiven", 0))
            st.overheal = int(row.get("ohGiven", st.overheal))
            st.taken = int(row.get("dmgTaken", st.taken))
            st.deaths = int(row.get("deaths", st.deaths))
            st.interrupts = int(row.get("interrupts", st.interrupts))
            st.dispels = int(row.get("dispels", st.dispels))
        if party.boss_stats:
            s.bosses = len(party.boss_stats)
            s.bosses_killed = sum(1 for b in party.boss_stats if b.get("success") or b.get("kills", 0) > 0)
            return s

    s.bosses = sum(1 for f in rd.fights if f.boss)
    s.bosses_killed = sum(1 for f in rd.fights if f.boss and f.killed)
    return s
