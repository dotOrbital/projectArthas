"""Dual-Persona Arthas Coach Engine: mood evaluation, Frostfire Clean-Fight Streaks, and 2-tier Coach Quests.

Pure Python (no Qt, no webview). Grounded directly in @arthas/wow-dungeon-grader v1.3.0 grades, pillars, and HOW habits.
"""
from __future__ import annotations

import json
import re
from dataclasses import asdict, dataclass, field
from datetime import datetime
from pathlib import Path

from .. import store
from ..config import Paths
from ..debrief import DebriefView, Fix
from ..fight_view import CLEAN
from ..overlay_view import CardView

LIVE_QUEST_CATEGORIES = frozenset({
    "Cooldowns",
    "Abilities on time",
    "Survival",
    "Activity",
    "Pacing",
    "Response",
    "Group health",
    "Self-preservation & survival",
    "Self-care & positioning",
    "Interrupts, stops & utility",
    "Interrupts, stops & positioning",
    "Dispels, utility & filler",
    "Triage & life saving",
})


@dataclass
class ArthasMood:
    persona: str          # "paladin" | "contested" | "lich"
    pose: str             # "paladin-cheer" | "paladin-wink" | "lich-peek" | "lich-facepalm"
    tag: str              # short state label
    line: str             # grounded coaching note
    light_pct: int        # 0..100 for the Light vs. Frost Tug-of-War bar


@dataclass
class StreakState:
    current: int = 0
    best: int = 0
    tier: str = "spark"   # "spark" (<3) | "flame" (3..4) | "frostfire" (5..9) | "unstoppable" (10+)


@dataclass
class CoachQuest:
    id: str
    title: str
    category: str
    tier: str             # "live" (ticks after each fight) | "run" (evaluated on /reload run save)
    target: int
    progress: int = 0
    spell: str | None = None
    points_at_stake: float = 0.0
    damage_at_stake: str | None = None
    run_id: str | None = None
    pinned_at: str = ""
    thawed: bool = False
    completed_at: str | None = None
    seen_fights: list[str] = field(default_factory=list)


def _extract_spell_from_fix(title: str) -> str | None:
    """Pull a leading spell name if a live-pull fix names one explicitly."""
    m = re.match(r"^([A-Z][A-Za-z0-9' -]{1,32}?)\s+sat ready\b", title.strip())
    return m.group(1).strip() if m else None


def _base_grade_letter(grade: str) -> str:
    g = (grade or "-").strip().upper()
    return g[0] if g and g[0] in ("S", "A", "B", "C", "D", "F") else "-"


def evaluate_run_mood(view: DebriefView, streak: StreakState | None = None) -> ArthasMood:
    """Map a v1.3.0 DebriefView (14-rung S+..F ladder) to Paladin or Lich coaching reactions."""
    try:
        raw_score = round(float(view.total))
    except (TypeError, ValueError):
        raw_score = 0
    light_pct = max(5, min(100, raw_score))
    grade = (view.grade or "-").strip().upper()
    letter = _base_grade_letter(grade)
    fix = view.fix
    cur_streak = streak.current if streak else 0

    if letter == "S" or (letter == "-" and raw_score >= 90):
        extra = f" ({cur_streak} clean fights in a row!)" if cur_streak >= 3 else ""
        line = f"{raw_score} {grade}! Crisp execution across every role pillar.{extra}"
        return ArthasMood("paladin", "paladin-wink", f"PALADIN · {grade} MASTERY", line, light_pct)

    if letter == "A" or (letter == "-" and raw_score >= 83):
        if view.penalty_steps > 0:
            rungs = "rung" if view.penalty_steps == 1 else "rungs"
            hint = f"Preventable deaths stepped {view.raw_grade} down {view.penalty_steps} {rungs}."
        elif fix:
            spell = _extract_spell_from_fix(fix.title)
            focus = spell or fix.category
            hint = f"Tighten {focus} (−{fix.points:g} pts) to push S-Rank."
        else:
            hint = "Clean fundamentals across every encounter."
        return ArthasMood("paladin", "paladin-cheer", f"PALADIN · {grade} RUN", f"{raw_score} {grade}! {hint}", light_pct)

    if letter == "B" or (letter == "-" and raw_score >= 73):
        if fix:
            line = f"{fix.title}. Recover +{fix.points:g} pts in {fix.category} next run."
        else:
            line = f"{raw_score} {grade}. Push past 83 raw to break into A-tier."
        return ArthasMood("contested", "lich-peek", "LICH PEEK · TOP HABIT", line, light_pct)

    # C / D / F or unscored rough run
    if fix:
        line = f"{fix.title} (−{fix.points:g} pts). Focus on {fix.category} on the next run."
    elif view.verdict:
        line = f"{view.verdict} Reset on the next pull."
    else:
        line = "Review the costliest leak below before queuing the next dungeon."
    return ArthasMood("lich", "lich-facepalm", "LICH MODE · PRIORITY FIX", line, light_pct)


def evaluate_fight_mood(card: CardView, streak: int = 0) -> ArthasMood:
    """Map a live after-fight CardView to an overlay reaction."""
    if card.kind == "PvP":
        if card.died:
            return ArthasMood("lich", "lich-facepalm", "PVP DEFEAT", f"Fell to {card.name}. Check the exchange log for the burst sequence.", 25)
        if "killed" in (card.verdict or "").lower() or "won" in (card.verdict or "").lower():
            return ArthasMood("paladin", "paladin-wink", "PVP VICTORY", card.verdict or f"Defeated {card.name} ({card.big}).", 92)
        return ArthasMood("contested", "lich-peek", "PVP EXCHANGE", card.verdict or f"Traded blows with {card.name}.", 60)

    eff_pct = round(card.efficiency * 100) if card.efficiency is not None else 0
    if card.died:
        has_unused = bool(card.gap and card.gap[1])
        line = (f"Down at {card.name} with defensives ready."
                if has_unused else f"Down at {card.name}. Check the final hits before death.")
        return ArthasMood("lich", "lich-facepalm", "YOU DIED", line, max(10, min(40, eff_pct)))
    if card.clean:
        bonus = f" · x{streak} streak!" if streak >= 3 else "!"
        if card.boss:
            return ArthasMood("paladin", "paladin-wink", "CLEAN BOSS KILL", f"Clean {card.name} ({card.big}){bonus}", max(90, eff_pct))
        return ArthasMood("paladin", "paladin-cheer", "CLEAN FIGHT", f"Clean fight ({card.big}){bonus}", max(90, eff_pct))
    if card.gap:
        label, _ = card.gap
        return ArthasMood("contested", "lich-peek", "BIGGEST GAP", f"{label}. Tighten this on the next pull.", max(15, min(89, eff_pct)))
    return ArthasMood("contested", "lich-peek", "FIGHT LOGGED", card.verdict or "Fight recorded.", max(25, min(85, eff_pct)))


def _is_clean_fight(f: dict) -> bool:
    if f.get("result") == "you died":
        return False
    if f.get("kind") == "PvP":
        return f.get("result") == "killed"
    if f.get("healing_role"):
        h = f.get("healer") or {}
        return bool(h.get("dips", 0) > 0 and h.get("missed", 0) == 0)
    eff = f.get("efficiency")
    return eff is not None and (f.get("damage", 0) or 0) > 0 and eff >= CLEAN


def compute_frostfire_streak(fights: list[dict]) -> StreakState:
    """Compute current consecutive Clean fights (newest last) and best streak in the saved history."""
    if not fights:
        return StreakState()
    best = 0
    run = 0
    for f in fights:
        if not f.get("healing_role") and not (f.get("damage", 0) or 0):
            continue
        if _is_clean_fight(f):
            run += 1
            if run > best:
                best = run
        else:
            run = 0
    tier = "unstoppable" if run >= 10 else "frostfire" if run >= 5 else "flame" if run >= 3 else "spark"
    return StreakState(current=run, best=best, tier=tier)


def quest_from_fix(fix: Fix, run_id: str | None = None) -> CoachQuest:
    """Create a 2-tier Coach Quest from a v1.3.0 HOW Coaching Habit."""
    spell = _extract_spell_from_fix(fix.title)
    is_live = fix.category in LIVE_QUEST_CATEGORIES
    tier = "live" if is_live else "run"
    target = 10 if is_live else 1
    cat_low = fix.category.lower()

    if is_live and spell:
        title = f"Cast {spell} on time in 10 pulls"
    elif is_live and ("survival" in cat_low or "self-care" in cat_low):
        title = "Survive 10 pulls cleanly (use defensives or potions under 35% HP)"
    elif is_live and ("interrupt" in cat_low or "dispel" in cat_low or "utility" in cat_low):
        title = f"Practice in 10 pulls: {fix.title}"
    elif is_live and "activity" in cat_low:
        title = "Stay active (no 2.5s+ idle gaps) in 10 pulls"
    elif is_live and "pacing" in cat_low:
        title = "Enter 10 pulls above 50% HP"
    elif is_live and ("triage" in cat_low or "response" in cat_low or "group health" in cat_low):
        title = "Answer low-HP dips cleanly in 10 pulls"
    elif is_live:
        title = f"Hit clean {fix.category} in 10 pulls"
    else:
        title = f"Next run: {fix.title}"

    slug_cat = re.sub(r"[^a-z0-9]+", "_", cat_low).strip("_") or "habit"
    slug_sp = re.sub(r"[^a-z0-9]+", "_", spell.lower()).strip("_") if spell else "focus"
    qid = f"{slug_cat}_{slug_sp}"
    stake = fix.payoff or fix.damage or None
    return CoachQuest(
        id=qid,
        title=title,
        category=fix.category,
        tier=tier,
        target=target,
        progress=0,
        spell=spell,
        points_at_stake=float(fix.points),
        damage_at_stake=stake,
        run_id=run_id,
        pinned_at=datetime.now().isoformat(timespec="seconds"),
    )


def _fight_satisfies_quest(q: CoachQuest, fight: dict) -> bool:
    if q.tier != "live" or q.thawed:
        return False
    cat = q.category
    cat_low = cat.lower()
    if cat in ("Cooldowns", "Abilities on time"):
        rows = fight.get("cooldowns") or []
        if q.spell:
            for r in rows:
                if (r.get("name") or "").lower() == q.spell.lower():
                    missed = r.get("missed", 0)
                    free = r.get("free", 0.0) or 0.0
                    return missed == 0 and free < 3.0
            return False
        return bool(rows) and all((r.get("missed", 0) == 0 and (r.get("free", 0.0) or 0.0) < 3.0) for r in rows)
    if "survival" in cat_low or "self-care" in cat_low:
        if fight.get("result") == "you died":
            return False
        danger = fight.get("danger")
        return True if not danger else bool(danger.get("answered", True))
    if "interrupt" in cat_low or "dispel" in cat_low or "utility" in cat_low:
        if fight.get("result") == "you died":
            return False
        return bool((fight.get("interrupts") or 0) > 0 or (fight.get("dispels") or 0) > 0 or _is_clean_fight(fight))
    if cat == "Activity":
        idle = (fight.get("idle") or {}).get("with_resource", 0.0) or 0.0
        lost_swings = (fight.get("auto") or {}).get("lost", 0) or 0
        return idle < 2.5 and lost_swings <= 1
    if cat == "Pacing":
        hp = (fight.get("resource") or {}).get("start_hp")
        return hp is not None and hp >= 0.50
    if "triage" in cat_low or cat in ("Response", "Group health"):
        h = fight.get("healer") or {}
        return bool(fight.get("healing_role") and h.get("dips", 0) > 0 and h.get("missed", 0) == 0)
    return _is_clean_fight(fight)


class QuestStore:
    """Persists the active Coach Quest and completed history in <data_dir>/quests.json."""

    def __init__(self, paths: Paths):
        self.path: Path = paths.data_dir / "quests.json"
        self.active: CoachQuest | None = None
        self.completed_count: int = 0
        self.load()

    def load(self):
        if not self.path.exists():
            return
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                self.completed_count = int(raw.get("completed_count", 0))
                act = raw.get("active")
                if isinstance(act, dict):
                    self.active = CoachQuest(**{k: act[k] for k in CoachQuest.__dataclass_fields__ if k in act})
        except (OSError, ValueError, TypeError):
            self.active = None

    def save(self):
        payload = {
            "active": asdict(self.active) if self.active else None,
            "completed_count": self.completed_count,
        }
        store.write_file(self.path, json.dumps(payload, indent=2))

    def pin(self, quest: CoachQuest) -> CoachQuest:
        self.active = quest
        self.save()
        return quest

    def clear(self):
        self.active = None
        self.save()

    def record_fight(self, fight: dict) -> tuple[bool, bool]:
        """Evaluate one live fight against the active quest. Returns (progressed, just_thawed)."""
        q = self.active
        if not q or q.tier != "live" or q.thawed:
            return False, False
        fid = str(fight.get("id") or fight.get("start") or "")
        if fid and fid in q.seen_fights:
            return False, False
        if not _fight_satisfies_quest(q, fight):
            return False, False
        if fid:
            q.seen_fights.append(fid)
        q.progress = min(q.target, q.progress + 1)
        just_thawed = False
        if q.progress >= q.target:
            q.thawed = True
            q.completed_at = datetime.now().isoformat(timespec="seconds")
            self.completed_count += 1
            just_thawed = True
        self.save()
        return True, just_thawed

    def record_run(self, run_id: str, view: DebriefView) -> bool:
        """Evaluate a run-checkpoint quest on a newly saved run. Returns True if just thawed."""
        q = self.active
        if not q or q.tier != "run" or q.thawed or (q.run_id and q.run_id == run_id):
            return False
        for m in view.measures:
            if m.name == q.category and m.score is not None and m.score >= 85:
                q.progress = q.target
                q.thawed = True
                q.completed_at = datetime.now().isoformat(timespec="seconds")
                self.completed_count += 1
                self.save()
                return True
            if m.name == q.category and m.score is not None and m.score >= 80 and q.category in ("Casting", "Upkeep"):
                q.progress = q.target
                q.thawed = True
                q.completed_at = datetime.now().isoformat(timespec="seconds")
                self.completed_count += 1
                self.save()
                return True
        if view.fix is None or view.fix.category != q.category:
            q.progress = q.target
            q.thawed = True
            q.completed_at = datetime.now().isoformat(timespec="seconds")
            self.completed_count += 1
            self.save()
            return True
        return False
