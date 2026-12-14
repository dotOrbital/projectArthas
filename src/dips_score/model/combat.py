"""Low-level combat-log interval, resource, and hit-table helpers (non-grading).

Used by timeline, pulls, spells, and live fight-summary views. All dungeon
grading, role rubrics, KPIs, and coaching live in `dips_score.scoring.grader`
(@arthas/wow-dungeon-grader v1.3.0).
"""
from __future__ import annotations

import statistics

from .run import AUTO_REPEAT, TLine
from ..sources.spelldata import NEXT_SWING_NAMES

GCD = 1.5
ENERGY_GCD = 1.0
RAGE, ENERGY = 1, 3
SWING_SLACK = 0.6
AUTO_GAP = 2.0
IDLE_GAP = 2.5
SPAM_WINDOW = 1.0
SPAM_COUNT = 3
WAND = 5019
LEAD = 0.5
NEXT_SWING = NEXT_SWING_NAMES

Interval = tuple[float, float]


def ordinal(n: int) -> str:
    return f"{n}{'th' if 11 <= n % 100 <= 13 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def union(iv: list[Interval]) -> list[Interval]:
    out: list[Interval] = []
    for a, b in sorted(iv):
        if b <= a:
            continue
        if out and a <= out[-1][1]:
            out[-1] = (out[-1][0], max(out[-1][1], b))
        else:
            out.append((a, b))
    return out


def clip(iv: list[Interval], windows: list[Interval]) -> list[Interval]:
    out = []
    for a, b in union(iv):
        for wa, wb in windows:
            lo, hi = max(a, wa), min(b, wb)
            if hi > lo:
                out.append((lo, hi))
    return union(out)


def total(iv: list[Interval]) -> float:
    return sum(b - a for a, b in iv)


def gaps(iv: list[Interval], windows: list[Interval], min_len: float) -> list[Interval]:
    out = []
    busy = union(iv)
    for wa, wb in windows:
        cur = wa
        for a, b in busy:
            if b <= wa or a >= wb:
                continue
            if a - cur >= min_len:
                out.append((cur, a))
            cur = max(cur, b)
        if wb - cur >= min_len:
            out.append((cur, wb))
    return out


def inside(t: float, windows: list[Interval]) -> bool:
    return any(a <= t <= b for a, b in windows)


def swing_stats(
    swings: list[float],
    casting: list[Interval],
    windows: list[Interval] | None = None,
    excused: list[Interval] = (),
) -> tuple[float, int, int]:
    pairs = [
        (a, b)
        for a, b in zip(swings, swings[1:])
        if windows is None or any(wa <= a and b <= wb for wa, wb in windows)
    ]
    speed = statistics.median([b - a for a, b in pairs]) if pairs else 0.0
    lost_casting = lost_other = 0
    for a, b in pairs:
        n_lost = int((b - a - total(clip(excused, [(a, b)]))) / speed - SWING_SLACK) if speed else 0
        if n_lost > 0:
            if any(s <= b and e >= a for s, e in casting):
                lost_casting += n_lost
            else:
                lost_other += n_lost
    return speed, lost_casting, lost_other


def auto_running(times: list[float], speed: float) -> list[Interval]:
    ends = times[1:] + [times[-1] + speed] if times else []
    return [(t, t + min(speed, max(0.0, nxt - t))) for t, nxt in zip(times, ends)]


def hit_table() -> dict:
    return {
        "landed": 0,
        "crits": 0,
        "glancing": 0,
        "crushing": 0,
        "blocked": 0,
        "misses": {},
        "offhand_misses": 0,
        "damage": 0,
    }


def count_hit(table: dict, e) -> None:
    if e.event.endswith("_MISSED"):
        kind = e.miss_type.lower() or "?"
        table["misses"][kind] = table["misses"].get(kind, 0) + 1
        table["offhand_misses"] += e.off_hand
    else:
        table["landed"] += 1
        table["damage"] = table.get("damage", 0) + e.amount
        table["crits"] += e.crit
        table["glancing"] += e.glancing
        table["crushing"] += e.crushing
        table["blocked"] += e.blocked > 0


def busy_intervals(lines: list[TLine], gcd: float = GCD) -> tuple[list[Interval], list[Interval]]:
    busy: list[Interval] = []
    wasted: list[Interval] = []
    casting: tuple[int | None, float] | None = None
    channel: float | None = None
    shots: list[float] = []
    seg = None
    for ln in lines:
        if ln.seg != seg:
            casting, channel, seg = None, None, ln.seg
        c = ln.code
        sid = ln.num(0)
        if c == "CB":
            casting = (sid, ln.t)
        elif c in ("CK", "CF", "CI") and casting and casting[0] == sid:
            start = casting[1]
            if c == "CK":
                busy.append((start, max(ln.t, start + gcd)))
            else:
                busy.append((start, ln.t))
                if c == "CI":
                    wasted.append((start, ln.t))
            casting = None
        elif c == "CK":
            if sid in AUTO_REPEAT:
                shots.append(ln.t)
            else:
                busy.append((ln.t, ln.t + gcd))
        elif c == "CC":
            channel = ln.t
            busy.append((ln.t, ln.t + gcd))
        elif c == "CE" and channel is not None:
            busy.append((channel, ln.t))
            channel = None
    for i, t in enumerate(shots):
        nxt = shots[i + 1] if i + 1 < len(shots) else t + AUTO_GAP
        busy.append((t, t + min(AUTO_GAP, max(0.0, nxt - t))))
    return union(busy), wasted


def moving_intervals(lines: list[TLine], spans: list[Interval]) -> list[Interval]:
    out, start, seg = [], None, None
    for ln in lines:
        if ln.seg != seg:
            if start is not None and seg is not None:
                out.append((start, spans[seg][1]))
            start, seg = None, ln.seg
        if ln.code == "M":
            if ln.f(0) == "1" and start is None:
                start = ln.t
            elif ln.f(0) == "0" and start is not None:
                out.append((start, ln.t))
                start = None
    if start is not None and seg is not None:
        out.append((start, spans[seg][1]))
    return union(out)


def resource_at(events, guid, t) -> tuple[float | None, float | None]:
    """(health, mana) fractions from guid's last samples at or before t."""
    hp = mana = None
    for e in events:
        if e.ts > t:
            break
        i = e.info
        if i is None or i.guid != guid or not i.max_hp:
            continue
        hp = i.hp_pct
        if i.power_type == 0 and i.max_power > 0:
            mana = i.power / i.max_power
    return hp, mana
