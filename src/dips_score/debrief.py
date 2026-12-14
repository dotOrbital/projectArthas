"""Debrief view model backed by @arthas/wow-dungeon-grader v1.3.0 (no Qt)."""
from __future__ import annotations

from dataclasses import dataclass, field

from .model.combat import clip, total
from .scoring.grader import ReportBundle
from .ui.tokens import ink_for


@dataclass
class FightCell:
    index: int
    at: str
    label: str
    score: int | None
    grade: str
    boss: bool
    died: bool
    start: float
    end: float
    killed: bool | None = None
    duration: float = 0.0


@dataclass
class Measure:
    name: str
    score: float | None
    ink: str
    reason: str
    on_target: bool


@dataclass
class Lost:
    name: str
    points: float
    ink: str


@dataclass
class Fix:
    title: str
    points: float
    category: str
    culprit: str = ""
    how: str = ""
    payoff: str = ""
    damage: str | None = None


@dataclass
class PillarItem:
    """Normalized v1.3.0 pillar row for UI drawers and cards."""
    name: str
    score: float | None
    weight: float
    summary: str = ""
    unavailable: bool = False


@dataclass
class DebriefView:
    total: str = "–"
    grade: str = "-"
    raw_grade: str = "-"
    penalty_steps: int = 0
    intermediate_grade: str = "-"
    intermediate_score: str = "–"
    role: str = ""
    note: str = ""
    caption: str = ""
    verdict: str = ""
    penalty_note: str = ""
    fix: Fix | None = None
    next_fixes: list[Fix] = field(default_factory=list)
    measures: list[Measure] = field(default_factory=list)
    lost: list[Lost] = field(default_factory=list)
    earned: int = 0
    fights: list[FightCell] = field(default_factory=list)
    categories: list[PillarItem] = field(default_factory=list)
    strengths: list[str] = field(default_factory=list)
    three_moments: list[dict] = field(default_factory=list)
    meter_parity_pct: float = 0.0
    sanity_ok: bool = False
    html_deck: str = ""


def _clamp(x: float) -> float:
    return max(0.0, min(1.0, round(x, 9)))


def bar_fraction(p: float, i: int) -> float:
    return _clamp((p - min(i, 6) * 0.06) / 0.6)


def ticker(total_str: str, p: float) -> str:
    t = _clamp(p / 0.78)
    return str(round(int(total_str) * t)) if t < 1 and total_str.isdigit() else total_str


def display_name(category: str) -> str:
    return category


def breakdown_title(earned: int, rows: list, whose: str) -> str:
    if 100 - earned <= 0 and rows:
        return "Where the points went"
    return f"Where {whose} {max(0, 100 - earned)} points went"


def build_view(bundle: ReportBundle | None, fights: list[FightCell], note: str = "") -> DebriefView:
    """Build a DebriefView directly from a v1.3.0 ReportBundle."""
    if bundle is None:
        return DebriefView(note=note or "No combat log covers this run.", fights=fights)

    beg = bundle.beginner
    inter = bundle.intermediate
    pillars = bundle.pillars

    categories: list[PillarItem] = []
    measures: list[Measure] = []
    lost: list[Lost] = []
    for pil in pillars:
        name = str(pil.get("name", ""))
        raw_sc = pil.get("score")
        wt = float(pil.get("weight", 0.0))
        if raw_sc is None:
            categories.append(PillarItem(name=name, score=None, weight=0.0, summary="not applicable this run", unavailable=True))
            continue
        sc = float(raw_sc)
        band = str(pil.get("band") or "")
        pts_lost = round(max(0.0, (100.0 - sc) * wt / 100.0), 1)
        reason = f"{wt:.0f}% weight" + (f" · {band}" if band else "")
        categories.append(PillarItem(name=name, score=sc, weight=wt, summary=f"{sc:.1f}/100 ({wt:.0f}% weight)"))
        measures.append(Measure(name=name, score=sc, ink=ink_for(name), reason=reason, on_target=sc >= 85.0))
        if pts_lost > 0:
            lost.append(Lost(name=name, points=pts_lost, ink=ink_for(name)))
    lost.sort(key=lambda item: -item.points)

    fixes = [
        Fix(
            title=h.title,
            points=round(h.pts_lost, 1),
            category=h.pillar or "Execution",
            culprit=h.culprit,
            how=h.how,
            payoff=h.payoff,
        )
        for h in bundle.habits
    ]
    fix = fixes[0] if fixes else None

    caption_parts = [f"Intermediate track: {inter.final_grade} ({inter.raw_score:.1f})"]
    if bundle.meter_parity_pct > 0:
        caption_parts.append(f"{bundle.meter_parity_pct:.0f}% meter parity")
    caption = " · ".join(caption_parts)

    penalty_note = ""
    if beg.penalty_steps > 0:
        rungs = "rung" if beg.penalty_steps == 1 else "rungs"
        penalty_note = (
            f"Raw score {beg.raw_score:.1f} ({beg.raw_grade}) stepped down {beg.penalty_steps} {rungs} "
            f"to {beg.final_grade} from preventable fault deaths."
        )

    if penalty_note and fix:
        verdict = f"{beg.final_label}. {penalty_note}"
    elif fix:
        verdict = f"{beg.final_label}. Priority habit: {fix.title}."
    else:
        verdict = f"{beg.final_label}."

    return DebriefView(
        total=f"{beg.raw_score:.0f}",
        grade=beg.final_grade,
        raw_grade=beg.raw_grade,
        penalty_steps=beg.penalty_steps,
        intermediate_grade=inter.final_grade,
        intermediate_score=f"{inter.raw_score:.0f}",
        role=bundle.role,
        note=note,
        caption=caption,
        verdict=verdict,
        penalty_note=penalty_note,
        fix=fix,
        next_fixes=fixes[1:3],
        measures=measures[:5],
        lost=lost,
        earned=round(beg.raw_score),
        fights=fights,
        categories=categories,
        strengths=list(bundle.strengths),
        three_moments=list(bundle.three_moments),
        meter_parity_pct=bundle.meter_parity_pct,
        sanity_ok=bundle.sanity_ok,
        html_deck=bundle.html_deck,
    )


AUTO_SHARE = 0.10


def auto_share(melee: float | None, shots: float | None, total_dmg: float) -> tuple[str, float] | None:
    if not total_dmg:
        return None
    parts = [(w, v / total_dmg) for w, v in (("Melee", melee), ("Shots", shots)) if v and v / total_dmg >= AUTO_SHARE]
    if not parts:
        return None
    said = " and ".join(f"{w if k == 0 else w.lower()} {x:.0%}" for k, (w, x) in enumerate(parts))
    return f"{said} of your damage", sum(x for _, x in parts)


def combat_span(a) -> tuple[float, float] | None:
    rd = a.data
    if not rd.fights:
        return None
    first = min([p.start for p in a.pulls] + [rd.fights[0].start])
    span = total(clip([(first, rd.fights[-1].end)], rd.segment_spans or [(0.0, rd.duration)]))
    return (rd.combat_time, span) if span > 0 else None


RANGE_RUNS = 5


def combat_figures(span: tuple[float, float] | None, others: list[float]) -> list[tuple[str, str]]:
    if span is None:
        return []
    combat, whole = span
    out = [
        (f"{min(1.0, combat / whole):.0%}", "of the run in combat"),
        (fmt_time(combat), f"of {fmt_time(whole)}, first pull to last fight"),
    ]
    if len(others) >= RANGE_RUNS:
        lo, hi = min(others[-RANGE_RUNS:]), max(others[-RANGE_RUNS:])
        out.append((
            f"{lo:.0%}" if round(lo * 100) == round(hi * 100) else f"{lo * 100:.0f}% to {hi:.0%}",
            f"your last {RANGE_RUNS} runs",
        ))
    return out


def fmt_time(s: float) -> str:
    s = int(max(0, s))
    return f"{s // 60}:{s % 60:02d}"


def fight_of(deaths, fights) -> dict[int, list]:
    out: dict[int, list] = {}
    for d in deaths:
        for i, f in enumerate(fights):
            if f.start - 2 <= d.t <= f.end + 5:
                out.setdefault(i, []).append(d)
                break
    return out


def fight_cells(a, guid: str | None = None) -> list[FightCell]:
    """Structural fight list for the Debrief encounter strip and Timeline scope picker."""
    guid = guid or a.data.player_guid
    mine = fight_of([d for d in a.deaths if d.guid == guid], a.data.fights)
    return [
        FightCell(
            index=i + 1,
            at=fmt_time(f.start),
            label=f.label,
            score=None,
            grade="-",
            boss=f.boss is not None,
            died=i in mine,
            start=round(f.start, 2),
            end=round(f.end, 2),
            killed=f.killed,
            duration=round(f.duration, 1),
        )
        for i, f in enumerate(a.data.fights)
    ]
