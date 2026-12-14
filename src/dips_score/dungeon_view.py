"""Dungeon page view models (History, Bosses, Records) backed by @arthas/wow-dungeon-grader v1.3.0 (no Qt)."""
from __future__ import annotations

import math
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime

from .debrief import display_name, fmt_time
from .scoring.grader import grade_for_score as grade
from .sources.combatlog import is_enemy

MINUS = "−"
ORDER = ("first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth")
ROLE_LABEL = {"dps": "DPS", "healer": "Healer", "tank": "Tank"}
JUDGED_FROM = 60.0
TOO_SHORT = "too short to compare"
UNJUDGED = "too short to judge"
TREND_OF = 5


@dataclass
class Visit:
    when: datetime
    run_id: str
    length: float | None
    combat: float | None
    score: float | None
    grade: str
    bosses: str
    deaths: int | None
    wipes: int | None
    categories: dict[str, float] = field(default_factory=dict)
    lost: dict[str, float] = field(default_factory=dict)
    note: str = ""
    pieces: int = 1
    role: str = ""
    card_score: float | None = None


@dataclass
class HistoryView:
    visits: list[Visit] = field(default_factory=list)
    best: Visit | None = None
    last: Visit | None = None
    trend: float | None = None
    recurring: tuple[str, int, int, float] | None = None
    series: dict[str, list[float | None]] = field(default_factory=dict)


@dataclass
class BossRow:
    name: str
    today: float | None
    grade: str
    kill_s: float | None
    dps: float | None
    share: float | None
    lost: list[tuple[str, float]]
    history: list[float | None]
    best: tuple[float, str] | None
    missed: list[str] = field(default_factory=list)
    fight: tuple[float, float] | None = None
    killed: bool = False


@dataclass
class Record:
    name: str
    value: str
    when: str
    today: str
    status: str
    new_today: bool
    note: str = ""


def visits(pairs) -> list[Visit]:
    """Build a Visit for each (Run, Analysis | None), newest first."""
    out = []
    for run, a in pairs:
        pieces = max(1, len(run.parts))
        if a is None:
            out.append(
                Visit(
                    run.start_time,
                    run.id,
                    None,
                    None,
                    None,
                    "-",
                    "–",
                    None,
                    None,
                    note="could not be analyzed",
                    pieces=pieces,
                )
            )
            continue
        bundle, s, combat = a.bundle, a.summary, a.combat_time
        judged = bundle is not None
        scored = judged and combat >= JUDGED_FROM
        note = (
            ""
            if scored
            else TOO_SHORT
            if judged
            else UNJUDGED
            if combat < JUDGED_FROM
            else (a.grader_error or "could not be judged")
        )
        pillars: dict[str, float] = {}
        lost_map: dict[str, float] = {}
        if bundle:
            for p in bundle.pillars:
                sc = p.get("score")
                if sc is None:
                    continue
                name = str(p.get("name", ""))
                fsc = float(sc)
                wt = float(p.get("weight", 0.0))
                pillars[name] = fsc
                pts_lost = round(max(0.0, (100.0 - fsc) * wt / 100.0), 1)
                if pts_lost > 0:
                    lost_map[name] = pts_lost
        lost_sorted = dict(sorted(lost_map.items(), key=lambda kv: -kv[1]))
        raw_score = bundle.beginner.raw_score if bundle else None
        final_grade = bundle.beginner.final_grade if bundle else "-"
        out.append(
            Visit(
                run.start_time,
                run.id,
                a.data.duration,
                combat,
                raw_score if scored else None,
                final_grade if judged else "-",
                f"{s.bosses_killed} of {s.bosses}" if s and s.bosses else "–",
                sum(d.guid == a.data.player_guid for d in a.deaths),
                len(a.wipes),
                pillars if scored else {},
                lost_sorted if scored else {},
                note,
                pieces,
                bundle.role if bundle else a.role,
                raw_score if judged and not scored else None,
            )
        )
    return sorted(out, key=lambda v: v.when, reverse=True)


def build_history(vs: list[Visit]) -> HistoryView:
    scored = [v for v in vs if v.score is not None]
    h = HistoryView(
        vs,
        max(reversed(scored), key=lambda v: v.score, default=None),
        scored[0] if scored else None,
    )
    if len(scored) < 2:
        h.series = {n: [scored[0].categories[n]] for n in scored[0].categories} if scored else {}
        return h
    before = [v.score for v in scored[1 : 1 + TREND_OF]]
    h.trend = scored[0].score - sum(before) / len(before)
    lost = Counter(n for v in scored for n in v.lost)
    if lost:
        avg = {n: sum(v.lost.get(n, 0.0) for v in scored) / k for n, k in lost.items()}
        name = max(lost, key=lambda n: (lost[n], avg[n]))
        h.recurring = (name, lost[name], len(scored), round(avg[name], 1))
    names_order = dict.fromkeys(n for v in scored for n in v.categories)
    h.series = {n: [v.categories.get(n) for v in reversed(scored)] for n in names_order}
    return h


def _plural(n: int, word: str) -> str:
    return f"{n} {word}{'' if n == 1 else 's'}"


def history_meta(h: HistoryView) -> str:
    n = sum(v.score is not None for v in h.visits)
    if not n:
        return f"{_plural(len(h.visits), 'visit')} · none scored"
    role = ROLE_LABEL.get(h.last.role.lower(), h.last.role.title() if h.last.role else "Player")
    return (
        f"{_plural(len(h.visits), 'visit')} · {n} scored · best {h.best.score:.0f} {h.best.grade} · "
        f"last {h.last.score:.0f} {h.last.grade} · as {role}"
    )


def trend_note(h: HistoryView) -> str | None:
    if h.trend is None:
        return None
    k = min(TREND_OF, sum(v.score is not None for v in h.visits) - 1)
    d = round(h.trend)
    return f"{'+' if d > 0 else MINUS if d < 0 else '±'}{abs(d)} vs {'the visit' if k == 1 else f'the {k}'} before"


def plate_text(h: HistoryView) -> tuple[str, str | None]:
    if h.recurring:
        name, n, m, avg = h.recurring
        return f"{display_name(name)} cost points in {n} of {m} visits", f"Average {MINUS}{avg:.1f} points per visit."
    n = sum(v.score is not None for v in h.visits)
    if n >= 2:
        return "No pillar lost points on any visit", None
    why = (
        f"Visits with under {JUDGED_FROM:.0f} s in combat are too short to compare."
        if any(v.note == TOO_SHORT for v in h.visits)
        else None
    )
    if n == 1:
        return f"One {'' if len(h.visits) == 1 else 'scored '}visit so far. Run again to compare", why
    return "No scored visit yet. Complete a dungeon run to start tracking", why


# ---------------------------------------------------------------------------- Bosses and Records
def day(d) -> str:
    return f"{d.day} {d:%b}"


def last_word(when: datetime, today: date | None = None) -> str:
    return "today" if when.date() == (today or date.today()) else day(when)


def _scored(pairs) -> list[tuple[Visit, object]]:
    by = {r.id: a for r, a in pairs}
    return [(v, by[v.run_id]) for v in reversed(visits(pairs)) if v.score is not None]


def _fight_damage(a, f) -> tuple[float | None, float | None]:
    """Compute (player DPS, share vs even party split) during fight f from combat events."""
    rd = a.data
    me = rd.player_guid
    if not me or f.duration <= 0 or not rd.events:
        return None, None
    my_pets = a.pets.get(me, set())
    party_guids = set(a.roster.keys())
    all_pets = {pet: owner for owner, ps in a.pets.items() for pet in ps}
    lo, hi = f.start - 1.0, f.end + 1.0
    my_dmg = 0
    group_dmg = 0
    dps_count = max(1, len(party_guids))
    for e in rd.events:
        if not (e.event.endswith("_DAMAGE") and not e.event.endswith("_LANDED")):
            continue
        t = rd.rel(e.ts)
        if not (lo <= t <= hi) or not is_enemy(e.dst, e.dst_flags):
            continue
        owner = e.src if e.src in party_guids else all_pets.get(e.src)
        if owner:
            group_dmg += e.amount
            if owner == me or e.src in my_pets:
                my_dmg += e.amount
    dps = my_dmg / f.duration if my_dmg > 0 else None
    even_split = group_dmg / dps_count if group_dmg > 0 else 0.0
    share = (my_dmg / even_split) if (even_split > 0 and dps_count > 1) else None
    return dps, share


def _boss_fights(a) -> dict:
    """Each boss's fight on a visit, in encounter order: its kill, else its last attempt."""
    out = {}
    for f in a.data.fights:
        b = f.boss
        if b and not (b in out and out[b].killed):
            out[b] = f
    return out


def _boss_exec_score(a, f) -> float | None:
    """Compute a boss execution score grounded in the run's v1.3.0 score and deaths during the fight."""
    if f is None or f.killed is False or a.bundle is None:
        return None
    base = a.bundle.beginner.raw_score
    me = a.data.player_guid
    my_deaths = sum(1 for d in a.deaths if d.guid == me and f.start - 2 <= d.t <= f.end + 5)
    party_deaths = sum(1 for d in a.deaths if d.guid != me and f.start - 2 <= d.t <= f.end + 5)
    return max(0.0, min(100.0, round(base - 12.0 * my_deaths - 3.0 * party_deaths, 1)))


def _missed(a, f) -> str:
    if f is None:
        return "not reached"
    return "" if _boss_exec_score(a, f) is not None else "wipe" if f.killed is False else "not scored"


def _route(per: list[dict]) -> list[str]:
    order = list(per[-1]) if per else []
    for b in reversed(per[:-1]):
        prev = None
        for name in b:
            if name not in order:
                order.insert(order.index(prev) + 1 if prev else 0, name)
            prev = name
    return order


def build_bosses(pairs, today: date | None = None) -> tuple[list[BossRow], BossRow | None, float | None]:
    sv = _scored(pairs)
    per = [_boss_fights(a) for _, a in sv]
    rows = []
    for name in _route(per):
        hist = [_boss_exec_score(a, b[name]) if name in b else None for (_, a), b in zip(sv, per)]
        best = max(((s, v.when) for s, (v, _) in zip(hist, sv) if s is not None), key=lambda t: t[0], default=None)
        last_a = sv[-1][1] if sv else None
        f = per[-1].get(name) if per else None
        on = f if (hist and hist[-1] is not None) else None
        dps, share = _fight_damage(last_a, on) if (last_a and on) else (None, None)
        lost = list(sv[-1][0].lost.items())[:2] if (sv and on) else []
        rows.append(
            BossRow(
                name,
                hist[-1] if hist else None,
                grade(hist[-1]) if (hist and hist[-1] is not None) else "-",
                on.duration if on else (f.duration if f else None),
                dps,
                share,
                lost,
                hist,
                None if best is None else (best[0], last_word(best[1], today)),
                [_missed(a, b.get(name)) for (_, a), b in zip(sv, per)],
                (f.start, f.end) if f else None,
                bool(f) and f.killed is True,
            )
        )
    scored = [r for r in rows if r.today is not None]
    weakest = min(scored, key=lambda r: r.today, default=None)
    return rows, weakest, (sum(r.today for r in scored) / len(scored) if scored else None)


def bosses_text(rows: list[BossRow], weakest: BossRow | None, word: str) -> tuple[str | None, str]:
    if not rows:
        return None, "No boss fight recorded on a scored visit yet."
    when = "today" if word == "today" else f"on {word}"
    caption = f"boss execution {when} · {sum(r.killed for r in rows)} of {len(rows)} killed"
    if weakest is None:
        return caption, f"No boss kill was completed {when}."
    s = f"Lowest boss execution was {weakest.name} ({weakest.today:.0f} {weakest.grade})"
    i = rows.index(weakest)
    if len(rows) > 1:
        s += (
            ", the final boss"
            if i == len(rows) - 1
            else f", the {ORDER[i]} boss"
            if i < len(ORDER)
            else f", boss {i + 1} of {len(rows)}"
        )
    others = [r.today for r in rows if r is not weakest and r.today is not None]
    under = sum(x < 85 for x in others)
    if others:
        s += (
            ". Every other boss scored 85 or higher"
            if not under
            else f". {under} other {'boss was' if under == 1 else 'bosses were'} below 85"
        )
    return caption, s + "."


def _top_dps(a):
    """Return (peak fight DPS, fight) across fights of at least 8 seconds, or fallback to overallDps."""
    best = None
    for f in a.data.fights:
        if f.duration < 8.0:
            continue
        dps, _ = _fight_damage(a, f)
        if dps and (best is None or dps > best[0]):
            best = (dps, f)
    if best is not None:
        return best
    if a.bundle:
        ov = float(a.bundle.evaluation.get("overallDps", 0.0) or 0.0)
        if ov > 0 and a.data.fights:
            return (ov, a.data.fights[0])
    return None


def _score(s: float, _short: bool = True) -> str:
    return f"{s:.0f} {grade(s)}"


def _record(name, vals, sv, word, show, gap, low=False, note=lambda i: "") -> Record:
    n, t = len(vals), vals[-1]
    b = (min if low else max)((i for i in range(n - 1) if vals[i] is not None), key=lambda i: vals[i], default=None)
    new = "new record today" if word == "today" else "new record"
    if n == 1:
        at, status = (None if t is None else 0), "first visit"
    elif t is None:
        at, status = b, "not this visit"
    elif b is None:
        at, status = n - 1, new
    elif show(t, True) == show(vals[b], True):
        at, status = b, "ties your record"
    elif t < vals[b] if low else t > vals[b]:
        at, status = n - 1, f"{new} · was {show(vals[b], True)} · {day(sv[b][0].when)}"
    else:
        at, status = b, gap(vals[b], t)
    return Record(
        name,
        "–" if at is None else show(vals[at], False),
        "–" if at is None else word if at == n - 1 else day(sv[at][0].when),
        "–" if t is None else show(t, True),
        status,
        n > 1 and at == n - 1,
        note(at),
    )


def build_records(pairs, today: date | None = None) -> tuple[list[Record], tuple[str, str] | None]:
    sv = _scored(pairs)
    if not sv:
        return [], None
    n, last = len(sv), sv[-1][0]
    word = last_word(last.when, today)
    prior_best_v = max((v for v, _ in sv[:-1]), key=lambda v: v.score, default=None)
    prior = prior_best_v.score if prior_best_v else None
    top = next(iter(last.lost.items()), None)
    within = None
    if prior is not None and prior > last.score and top and last.score + top[1] > prior:
        within = (
            f"Best {prior:.0f} {prior_best_v.grade}",
            f"+{math.ceil(prior - last.score)} needed: {display_name(top[0])} holds {top[1]:.1f} pts",
        )
    killed = [{f.boss for f in a.data.fights if f.boss and f.killed} for _, a in sv]
    all_bosses = set().union(*killed) if killed else set()
    clear = [bool(k) and k >= all_bosses for k in killed]
    dps = [_top_dps(a) for _, a in sv]

    def clock(s, _short):
        return fmt_time(s)

    def behind(b, t):
        return f"{fmt_time(t - b)} behind"

    def dps_at(i):
        f = None if i is None else dps[i][1]
        return "" if f is None else f"{f.label}, {f.duration:.0f}s at {fmt_time(f.start)}"

    def show_visit_score(idx: int) -> str:
        v = sv[idx][0]
        return f"{v.score:.0f} {v.grade}"

    records = [
        _record(
            "Best score",
            [v.score for v, _ in sv],
            sv,
            word,
            lambda s, _short: f"{s:.0f} {next((v.grade for v, _ in reversed(sv) if v.score == s), grade(s))}",
            lambda b, t: f"{math.ceil(b - t)} short" + (" · within reach" if within else ""),
        ),
        _record(
            "Fastest clear",
            [a.data.duration if c else None for (_, a), c in zip(sv, clear)],
            sv,
            word,
            clock,
            behind,
            low=True,
            note=lambda i: "full dungeon visit, entry to exit",
        ),
        _record(
            "Least time in combat",
            [v.combat if c else None for (v, _), c in zip(sv, clear)],
            sv,
            word,
            clock,
            behind,
            low=True,
        ),
        _record(
            "Highest DPS in a fight",
            [None if d is None else d[0] for d in dps],
            sv,
            word,
            lambda s, short: f"{s:.0f}" if short else f"{s:.0f} DPS",
            lambda b, t: f"{b - t:.0f} DPS short",
            note=dps_at,
        ),
    ]
    clean = [i for i, (v, _) in enumerate(sv) if v.deaths == 0]
    d = last.deaths or 0
    records.append(
        Record(
            "Deathless visits",
            f"{len(clean)} of {n}",
            "–" if not clean else word if clean[-1] == n - 1 else f"last {day(sv[clean[-1]][0].when)}",
            _plural(d, "death") if d else "no deaths",
            "first visit" if n == 1 else "not this visit" if d else "deathless this visit",
            False,
            "visits with zero personal deaths",
        )
    )
    _ = show_visit_score  # keep helper available if extended
    return records, within


def records_text(h: HistoryView, within: tuple[str, str] | None, word: str) -> tuple[str, str, str | None]:
    t, b = h.last, h.best
    why = plate_text(h)[1]
    if t is None:
        return "No scored visit yet, so no records.", "No scored visit yet. Complete a run first", why
    today = word == "today"
    if sum(v.score is not None for v in h.visits) == 1:
        visit = "today's visit" if today else f"the {word} visit"
        return f"Every record here comes from {visit}, your first scored run.", "First visit: records start here", why
    whose = f"{'Today' if today else f'The {word} visit'}'s {t.score:.0f} {t.grade}"
    on = "today" if today else f"on {word}"
    alone = ""
    if within:
        cat, x = next(iter(t.lost.items()))
        alone = f" Recovering {display_name(cat)} ({MINUS}{x:.1f}) would beat your best."
    prior = max((v.score for v in h.visits if v.score is not None and v is not t), default=None)
    if prior is not None and round(prior) == round(t.score):
        return (
            f"{whose} ties your best score here.{alone}",
            ": ".join(within) if within else f"Tied best {on}: {t.score:.0f} {t.grade}",
            None,
        )
    if b is t:
        new = f"New best {on}: {t.score:.0f} {t.grade}"
        return f"{whose} sets your personal best here.", new, None
    need = math.ceil(b.score - t.score)
    short = f"{whose} is {_plural(need, 'point')} shy of your best."
    if within:
        return f"{short}{alone}", ": ".join(within), None
    return short, f"Best {b.score:.0f} {b.grade}: +{need} points needed across multiple pillars", None
