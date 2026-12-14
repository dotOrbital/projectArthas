"""Group view model backed by @arthas/wow-dungeon-grader v1.3.0 PartyReport (no Qt)."""
from __future__ import annotations

from dataclasses import dataclass, field

from .model.combat import ordinal

ROLE_WORD = {"tank": "Tank", "healer": "Healer", "dps": "DPS", "TANK": "Tank", "HEALER": "Healer", "DPS": "DPS"}
MINUS = "−"


@dataclass
class PlayerCard:
    rank: int
    name: str
    role: str
    you: bool
    mvp: bool
    reason: str
    plus: list[tuple[str, str]]
    minus: list[tuple[str, str]]
    score: float
    grade: str
    intermediate_grade: str = "-"
    intermediate_score: float = 0.0
    penalty_steps: int = 0
    breakdown: str = ""
    cls: str | None = None
    who: str = ""
    guid: str = ""
    points: float = 0.0
    pillars: list[tuple[str, float | None, float]] = field(default_factory=list)
    dps: float = 0.0
    hps: float = 0.0
    total_damage: int = 0
    total_healing: int = 0
    deaths: int = 0
    interrupts: int = 0
    dispels: int = 0


@dataclass
class GroupView:
    place: int | None = None
    of: int = 0
    behind_next: float | None = None
    behind_mvp: float | None = None
    reason: str = ""
    move_up: tuple[str, str] | None = None
    death_at: float | None = None
    podium: list[PlayerCard] = field(default_factory=list)
    cards: list[PlayerCard] = field(default_factory=list)
    meter_parity_pct: float = 0.0
    awards: list = field(default_factory=list)


def _split_strength(line_str: str) -> tuple[str, str]:
    if ": " in line_str:
        head, tail = line_str.split(": ", 1)
        return head.strip(), tail.strip()
    return line_str.strip(), ""


def of_line(v: GroupView) -> str:
    if not v.of:
        return ""
    if v.place is None:
        return f"{v.of} in the party"
    if v.behind_next is None:
        return f"of {v.of} · Top performer"
    above = "1st" if v.place == 2 else ordinal(v.place - 1)
    out = f"of {v.of} · {v.behind_next:.1f} raw pts behind {above}"
    return out + (f" · {v.behind_mvp:.0f} behind 1st" if v.place > 2 else "")


def build_group(a) -> GroupView:
    """Build GroupView from Analysis.party (v1.3.0 PartyReport)."""
    party = getattr(a, "party", None)
    if party is None or not party.reports:
        return GroupView()

    ranked = sorted(party.reports, key=lambda r: (-r.beginner.raw_score, r.beginner.penalty_steps, r.player.short_name))
    me_guid = a.data.player_guid if getattr(a, "data", None) else None
    my_deaths = [d.t for d in getattr(a, "deaths", []) if me_guid and d.guid == me_guid]
    v = GroupView(
        of=len(ranked),
        meter_parity_pct=party.meter_parity_pct,
        death_at=round(my_deaths[0], 2) if my_deaths else None,
    )

    summary_by_guid = {str(row.get("guid") or ""): row for row in (party.party_summary or [])}
    summary_by_name = {str(row.get("player") or "").lower(): row for row in (party.party_summary or [])}

    for rank, bundle in enumerate(ranked, 1):
        beg = bundle.beginner
        inter = bundle.intermediate
        is_me = bool(me_guid and bundle.player.guid == me_guid)
        plus = [_split_strength(s) for s in bundle.strengths[:3]]
        minus = [(h.title, h.how) for h in bundle.habits[:3]]
        pillar_lines = []
        pillar_rows: list[tuple[str, float | None, float]] = []
        for p in bundle.pillars:
            p_name = str(p.get("name", ""))
            p_wt = float(p.get("weight", 0.0))
            p_sc = None if p.get("score") is None else round(float(p["score"]), 1)
            pillar_rows.append((p_name, p_sc, p_wt))
            sc_txt = "n/a" if p_sc is None else f"{p_sc:.1f}/100"
            pillar_lines.append(f"{p_name}: {sc_txt} ({p_wt:.0f}%)")

        ev = bundle.evaluation or {}
        s_row = summary_by_guid.get(bundle.player.guid) or summary_by_name.get(bundle.player.short_name.lower()) or {}
        combat_s = max(1.0, float(ev.get("totalCombatSec") or 1.0))
        if bundle.role == "healer":
            hf = ev.get("healer") or {}
            tot_heal = int(round(float(hf.get("effHeal") or 0) + float(hf.get("absorbGiven") or 0)))
            hps_val = tot_heal / combat_s if tot_heal > 0 else float(s_row.get("hps") or 0.0)
            tot_dmg = int(round(float(hf.get("dmgDone") or 0)))
            dps_val = float(hf.get("dps") or 0.0)
            deaths_cnt = int(hf.get("deaths") or 0)
            ints_cnt = int(hf.get("stopsTotal") if hf.get("stopsTotal") is not None else (hf.get("interrupts") or 0))
            disp_cnt = int(max(int(hf.get("dispels") or 0), int(hf.get("purifyCasts") or 0)))
        elif bundle.role == "tank":
            tf = ev.get("tankForensics") or ev.get("targetPlayer") or ev.get("tank") or {}
            tot_dmg = int(round(float(tf.get("dmgDone") or 0)))
            dps_val = float(tf.get("dps") or 0.0)
            tot_heal = int(round(float(tf.get("selfHealEff") or 0)))
            hps_val = tot_heal / combat_s if tot_heal > 0 else 0.0
            deaths_cnt = int(tf.get("deaths") or 0)
            ints_cnt = int(tf.get("stopsTotal") if tf.get("stopsTotal") is not None else (tf.get("interrupts") or 0))
            disp_cnt = int(max(int(tf.get("dispels") or 0), int(tf.get("purifyCasts") or 0)))
        else:
            df = ev.get("targetPlayer") or ev.get("dpsForensics") or {}
            tot_dmg = int(round(float(df.get("dmgDone") or s_row.get("totalDamage") or 0)))
            dps_val = float(df.get("dps") or s_row.get("dps") or 0.0)
            tot_heal = 0
            hps_val = 0.0
            deaths_cnt = int(df.get("deaths") if df.get("deaths") is not None else (s_row.get("deaths") or 0))
            ints_cnt = int(df.get("stopsTotal") if df.get("stopsTotal") is not None else (df.get("interrupts") or 0))
            disp_cnt = int(max(int(df.get("dispels") or 0), int(df.get("purifyCasts") or 0)))

        role_label = ROLE_WORD.get(bundle.role, bundle.role.title())
        bd = "\n".join([
            f"{bundle.player.short_name} ({bundle.player.class_name} {role_label})",
            f"Beginner: {beg.final_grade} ({beg.raw_score:.1f} raw, {beg.penalty_steps} penalty steps)",
            f"Intermediate: {inter.final_grade} ({inter.raw_score:.1f} raw)",
            *pillar_lines,
        ])
        reason = f"Beginner {beg.final_grade} ({beg.raw_score:.1f} raw) · Intermediate {inter.final_grade} ({inter.raw_score:.1f})"
        if beg.penalty_steps > 0:
            rungs = "rung" if beg.penalty_steps == 1 else "rungs"
            reason += f" · {MINUS}{beg.penalty_steps} death {rungs}"
        v.cards.append(
            PlayerCard(
                rank=rank,
                name=bundle.player.short_name,
                role=role_label,
                you=is_me,
                mvp=(rank == 1),
                reason=reason,
                plus=plus,
                minus=minus,
                score=beg.raw_score,
                points=beg.raw_score,
                grade=beg.final_grade,
                intermediate_grade=inter.final_grade,
                intermediate_score=inter.raw_score,
                penalty_steps=beg.penalty_steps,
                breakdown=bd,
                cls=bundle.player.class_name.upper() if bundle.player.class_name else None,
                who=f"{bundle.player.class_name} iLvl {bundle.player.ilvl}" if bundle.player.ilvl else bundle.player.class_name,
                guid=bundle.player.guid,
                pillars=pillar_rows,
                dps=round(dps_val, 1),
                hps=round(hps_val, 1),
                total_damage=tot_dmg,
                total_healing=tot_heal,
                deaths=deaths_cnt,
                interrupts=ints_cnt,
                dispels=disp_cnt,
            )
        )

    v.podium = v.cards[:3]
    me_idx = next((i for i, c in enumerate(v.cards) if c.you), None)
    if me_idx is not None:
        me_card = v.cards[me_idx]
        v.place = me_card.rank
        v.reason = me_card.reason
        if me_idx > 0:
            v.behind_next = round(v.cards[me_idx - 1].score - me_card.score, 1)
            v.behind_mvp = round(v.cards[0].score - me_card.score, 1)
            top_habit = me_card.minus[0] if me_card.minus else None
            if top_habit:
                v.move_up = (top_habit[0], top_habit[1])
    return v
