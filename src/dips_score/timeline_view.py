"""Timeline scope and combat idle-moment summary (no Qt)."""
from __future__ import annotations

from bisect import bisect_left, bisect_right
from dataclasses import dataclass, field

from .debrief import fmt_time
from .model.combat import IDLE_GAP
from .model.pulls import LEAD_IN

NONE = f"No idle moments of {IDLE_GAP:g} s or more"
TIMES = {1: "once", 2: "twice"}


def idle_moments(
    idle: list[tuple[float, float]],
    window: tuple[float, float],
    min_s: float = IDLE_GAP,
) -> list[tuple[float, float]]:
    """Idle intervals clipped to window (start, end) lasting min_s or more, longest first."""
    a, b = window
    cut = [(max(s, a), min(e, b)) for s, e in idle]
    return sorted(((s, e) for s, e in cut if e - s >= min_s), key=lambda m: (m[0] - m[1], m[0]))


def fight_verdict(moments: list[tuple[float, float]]) -> str:
    if not moments:
        return f"{NONE} in combat."
    s, e = moments[0]
    n = len(moments)
    if n == 1:
        return f"Idle once for {IDLE_GAP:g} s or more: {e - s:.1f} s at {fmt_time(s)}."
    return f"Idle {TIMES.get(n, f'{n} times')} for {IDLE_GAP:g} s or more, longest {e - s:.1f} s at {fmt_time(s)}."


@dataclass
class IdleView:
    moments: list[tuple[float, float]] = field(default_factory=list)
    big: str = "0"
    verdict: str = ""
    gaps: str = ""
    plate: tuple[str, str | None, str | None] = ("", None, None)
    rows: list[tuple[str, str, float]] = field(default_factory=list)


def idle_view(idle: list[tuple[float, float]], window: tuple[float, float]) -> IdleView:
    m = idle_moments(idle, window)
    gaps = f"gap{'' if len(m) == 1 else 's'} of {IDLE_GAP:g} s or more"
    if not m:
        return IdleView(m, "0", fight_verdict(m), gaps, (NONE, None, None))
    s0, e0 = m[0]
    total = f"{sum(e - s for s, e in m):.0f}"
    return IdleView(
        m,
        total,
        fight_verdict(m),
        gaps,
        (f"Longest idle: {e0 - s0:.1f} s at {fmt_time(s0)}", f"{total} s idle", f"{len(m)} {gaps}"),
        [(fmt_time(s), f"{e - s:.1f} s", (e - s) / (e0 - s0)) for s, e in m],
    )


def with_fight(
    idle: list[tuple[float, float]],
    span: tuple[float, float],
    own: list[tuple[float, float]],
) -> list[tuple[float, float]]:
    s, e = span
    return [g for g in idle if not s <= g[0] <= e] + own


def _pad(start: float, end: float) -> float:
    return max(3.0, (end - start) * 0.08)


def fight_window(start: float, end: float) -> tuple[float, float]:
    return start - _pad(start, end), end + _pad(start, end)


def scope_for(
    spans: list[tuple[float, float]],
    duration: float,
    window: tuple[float, float],
) -> int | tuple[float, float] | None:
    a, b = window
    if a <= 0 and b >= duration:
        return None
    hits = [
        i
        for i, (s, e) in enumerate(spans)
        if a - 1 <= s and e <= b + 1 and max(s - a, b - e) <= _pad(s, e) + LEAD_IN + 1
    ]
    return hits[0] if len(hits) == 1 else (a, b)


def step(starts: list[float], scope, d: int) -> int | None:
    if isinstance(scope, int):
        i = scope + d
    elif scope is None:
        i = 0 if d > 0 else len(starts) - 1
    else:
        i = bisect_right(starts, scope[0]) if d > 0 else bisect_left(starts, scope[0]) - 1
    return i if 0 <= i < len(starts) else None


def option_text(cell) -> str:
    s = f"{cell.at} {cell.label} · {cell.end - cell.start:.0f} s"
    return s if cell.score is None else f"{s} · {cell.score} {cell.grade}"
