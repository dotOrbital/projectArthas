"""Python bridge to @arthas/wow-dungeon-grader (v1.3.0 ESM)."""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

ROLES = ("auto", "healer", "dps", "tank")
RULESETS = ("forever", "midnight")
SCHEMA_VERSION = "1.3.0"
BRIDGE_TIMEOUT_S = 90

# Verbatim 14-rung grade ladder from packages/wow-dungeon-grader/src/scoring/ladder.mjs
GRADE_LADDER: tuple[tuple[str, float, str], ...] = (
    ("S+", 97.0, "Benchmark Execution"),
    ("S", 93.0, "Dominant Run Control"),
    ("S-", 90.0, "Sharp & Proactive"),
    ("A+", 87.0, "Very Strong Anchor"),
    ("A", 83.0, "Reliable Dungeon Execution"),
    ("A-", 80.0, "Solid Fundamentals"),
    ("B+", 77.0, "Dependable with Minor Leaks"),
    ("B", 73.0, "Serviceable Dungeon Pace"),
    ("B-", 70.0, "Uneven Reaction Windows"),
    ("C+", 67.0, "Reactive & Strained"),
    ("C", 63.0, "Frequent Recovery Scrambles"),
    ("C-", 60.0, "Fragile Fundamentals"),
    ("D", 50.0, "Needs Core Toolkit Reset"),
    ("F", 0.0, "Full Fundamentals Rebuild"),
)


def grade_for_score(score: float | None) -> str:
    """Return the v1.3.0 letter grade for a 0..100 score."""
    if score is None:
        return "-"
    for rung, floor, _ in GRADE_LADDER:
        if score >= floor:
            return rung
    return "F"


def _bridge_script() -> Path:
    """Locate packages/wow-dungeon-grader/bin/bridge.mjs in source or PyInstaller bundle."""
    roots: list[Path] = []
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        roots.append(Path(meipass))
    here = Path(__file__).resolve()
    roots.extend(here.parents)
    for parent in roots:
        candidate = parent / "packages" / "wow-dungeon-grader" / "bin" / "bridge.mjs"
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(
        "Missing packages/wow-dungeon-grader/bin/bridge.mjs relative to " + str(here)
    )


def _slugify(value: str, fallback_key: str = "") -> str:
    raw = str(value or "").strip()
    ascii_slug = re.sub(r"[^a-z0-9]+", "_", raw.lower()).strip("_")
    if ascii_slug and (ascii_slug == raw.lower() or len(ascii_slug) >= 3):
        return ascii_slug
    seed = (fallback_key or raw or "run").encode("utf-8")
    digest = hashlib.sha1(seed).hexdigest()[:6]
    return f"{ascii_slug}_{digest}" if ascii_slug else f"player_{digest}"


def _node_binary() -> str:
    found = shutil.which("node")
    if found:
        return found
    for candidate in (
        Path(r"C:\Program Files\nodejs\node.exe"),
        Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "nodejs" / "node.exe",
        Path(os.environ.get("NVM_SYMLINK", "")) / "node.exe",
    ):
        if candidate.is_file():
            return str(candidate)
    return "node"


def _invoke_bridge(cmd: str, log_path: str | Path, options: dict[str, Any] | None = None) -> Any:
    bridge = _bridge_script()
    payload = json.dumps({
        "cmd": cmd,
        "logPath": str(Path(log_path).resolve()),
        "options": {k: v for k, v in (options or {}).items() if v is not None},
    })
    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0
    try:
        proc = subprocess.run(
            [_node_binary(), str(bridge)],
            input=payload,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=BRIDGE_TIMEOUT_S,
            creationflags=creationflags,
            check=False,
        )
    except FileNotFoundError as exc:
        raise RuntimeError(
            "Node.js (node >= 18) is required to run @arthas/wow-dungeon-grader but was not found on PATH."
        ) from exc
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError(
            f"wow-dungeon-grader timed out after {BRIDGE_TIMEOUT_S}s on {Path(log_path).name} ({cmd})."
        ) from exc

    stdout = proc.stdout.strip()
    if not stdout:
        stderr = proc.stderr.strip() or f"exit code {proc.returncode}"
        raise RuntimeError(f"wow-dungeon-grader bridge failed ({cmd}): {stderr}")
    try:
        data = json.loads(stdout)
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"Invalid JSON from wow-dungeon-grader bridge: {stdout[:300]}") from exc
    if not data.get("ok"):
        raise RuntimeError(data.get("error") or f"wow-dungeon-grader error ({cmd})")
    return data["result"]


@dataclass
class DungeonSegment:
    index: int
    zone_name: str
    line_start: int
    line_end: int
    encounter_count: int
    encounters: list[str] = field(default_factory=list)
    difficulty_id: int = 0
    zone_id: int = 0
    start_ts: int = 0
    end_ts: int = 0

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> DungeonSegment:
        return cls(
            index=int(d.get("index", 0)),
            zone_name=str(d.get("zoneName", "Dungeon Run")),
            line_start=int(d.get("lineStart", 1)),
            line_end=int(d.get("lineEnd", 1)),
            encounter_count=int(d.get("encounterCount", 0)),
            encounters=list(d.get("encounters") or []),
            difficulty_id=int(d.get("difficultyId", 0)),
            zone_id=int(d.get("zoneId", 0)),
            start_ts=int(d.get("startTs", 0)),
            end_ts=int(d.get("endTs", 0)),
        )


@dataclass
class TrackGrade:
    raw_score: float
    raw_grade: str
    final_grade: str
    final_label: str
    penalty_steps: int

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> TrackGrade:
        return cls(
            raw_score=float(d.get("rawScore", 0.0)),
            raw_grade=str(d.get("rawGrade", "-")),
            final_grade=str(d.get("finalGrade", "-")),
            final_label=str(d.get("finalLabel", "")),
            penalty_steps=int(d.get("penaltySteps", 0)),
        )


@dataclass
class Habit:
    title: str
    culprit: str
    how: str
    payoff: str
    pillar: str = ""
    criterion_id: str = ""
    pts_lost: float = 0.0

    @classmethod
    def from_dict(cls, d: dict[str, Any], criterion_pillars: dict[str, str] | None = None) -> Habit:
        cid = str(d.get("criterionId", ""))
        pillar = str(d.get("pillar") or (criterion_pillars or {}).get(cid, ""))
        pts = d.get("ptsLost", d.get("pointsLost", 0.0))
        return cls(
            title=str(d.get("title", "")),
            culprit=str(d.get("culprit", "")),
            how=str(d.get("how", "")),
            payoff=str(d.get("payoff", "")),
            pillar=pillar,
            criterion_id=cid,
            pts_lost=float(pts or 0.0),
        )


@dataclass
class PlayerIdentity:
    guid: str
    name: str
    short_name: str
    class_name: str
    ilvl: int | float | None = None

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> PlayerIdentity:
        return cls(
            guid=str(d.get("guid", "")),
            name=str(d.get("name", "")),
            short_name=str(d.get("shortName", "")),
            class_name=str(d.get("className", "")),
            ilvl=d.get("ilvl"),
        )


@dataclass
class ReportBundle:
    schema_version: str
    role: str
    ruleset: str
    zone_name: str
    player: PlayerIdentity
    beginner: TrackGrade
    intermediate: TrackGrade
    strengths: list[str]
    habits: list[Habit]
    three_moments: list[dict[str, Any]]
    evaluation: dict[str, Any]
    markdown: str
    html_deck: str
    svgs: dict[str, str]
    sanity_ok: bool
    sanity_issues: list[str]

    @property
    def meter_parity_pct(self) -> float:
        return float(self.evaluation.get("meterParityPct", 0.0))

    @property
    def pillars(self) -> list[dict[str, Any]]:
        """Return normalized 5-pillar rows from scoring.beginner.categories (or legacy pillars)."""
        scoring = self.evaluation.get("scoring") or {}
        beg = scoring.get("beginner") or {}
        cats = beg.get("categories") or beg.get("pillars") or []
        out: list[dict[str, Any]] = []
        for c in cats:
            raw_score = c.get("score")
            eff_w = c.get("effectiveWeight")
            base_w = c.get("baseWeight", c.get("weight", 0.0))
            weight = float(eff_w if eff_w is not None else (base_w or 0.0))
            out.append({
                "id": c.get("id"),
                "name": str(c.get("name", "")),
                "score": float(raw_score) if raw_score is not None else None,
                "weight": weight,
                "base_weight": float(base_w or 0.0),
                "band": str(c.get("band", "")),
                "points": float(c.get("points", 0.0) or 0.0),
            })
        return out

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> ReportBundle:
        grades = d.get("grades") or {}
        coaching = d.get("coaching") or {}
        sanity = d.get("sanity") or {}
        evaluation = dict(d.get("evaluation") or {})

        criterion_pillars: dict[str, str] = {}
        beg = (evaluation.get("scoring") or {}).get("beginner") or {}
        for crit in beg.get("criteria") or []:
            cid = str(crit.get("id", ""))
            cname = str(crit.get("catName", ""))
            if cid and cname:
                criterion_pillars[cid] = cname

        raw_strengths = coaching.get("strengths") or []
        strengths: list[str] = []
        for item in raw_strengths:
            if isinstance(item, str):
                strengths.append(item)
            elif isinstance(item, dict):
                nm = str(item.get("name", item.get("label", "")))
                sc = item.get("score", item.get("value"))
                strengths.append(f"{nm} ({float(sc):.0f}/100)" if sc is not None else nm)

        return cls(
            schema_version=str(d.get("schemaVersion", SCHEMA_VERSION)),
            role=str(d.get("role", "healer")),
            ruleset=str(d.get("ruleset", "forever")),
            zone_name=str(d.get("zoneName", "")),
            player=PlayerIdentity.from_dict(d.get("player") or {}),
            beginner=TrackGrade.from_dict(grades.get("beginner") or {}),
            intermediate=TrackGrade.from_dict(grades.get("intermediate") or {}),
            strengths=strengths,
            habits=[Habit.from_dict(h, criterion_pillars) for h in (coaching.get("habits") or [])],
            three_moments=list(coaching.get("threeMoments") or []),
            evaluation=evaluation,
            markdown=str(d.get("markdown", "")),
            html_deck=str(d.get("htmlDeck", "")),
            svgs=dict(d.get("svgs") or {}),
            sanity_ok=bool(sanity.get("ok", False)),
            sanity_issues=list(sanity.get("issues") or []),
        )


@dataclass
class PartyReport:
    schema_version: str
    zone_name: str
    file: str
    line_range: list[int]
    meter_parity_pct: float
    duration_sec: float
    total_combat_sec: float
    pull_count: int
    boss_stats: list[dict[str, Any]]
    party_summary: list[dict[str, Any]]
    reports: list[ReportBundle]

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> PartyReport:
        return cls(
            schema_version=str(d.get("schemaVersion", SCHEMA_VERSION)),
            zone_name=str(d.get("zoneName", "")),
            file=str(d.get("file", "")),
            line_range=list(d.get("lineRange") or []),
            meter_parity_pct=float(d.get("meterParityPct", 0.0)),
            duration_sec=float(d.get("durationSec", 0.0)),
            total_combat_sec=float(d.get("totalCombatSec", 0.0)),
            pull_count=int(d.get("pullCount", 0)),
            boss_stats=list(d.get("bossStats") or []),
            party_summary=list(d.get("partySummary") or []),
            reports=[ReportBundle.from_dict(r) for r in (d.get("reports") or [])],
        )


def list_dungeon_runs(log_path: str | Path, *, include_all_zones: bool = False) -> list[DungeonSegment]:
    """List real dungeon/raid segments in a WoWCombatLog.txt file."""
    rows = _invoke_bridge("listDungeonRuns", log_path, {"includeAllZones": include_all_zones})
    return [DungeonSegment.from_dict(r) for r in rows]


def evaluate_dungeon_run(
    log_path: str | Path,
    *,
    zone: str | None = None,
    player: str | None = None,
    player_guid: str | None = None,
    role: str = "auto",
    ruleset: str = "forever",
    line_start: int | None = None,
    line_end: int | None = None,
    zone_name: str | None = None,
    target_start_ts: int | None = None,
    role_overrides: dict[str, str] | None = None,
    include_all_zones: bool = False,
    strict_sanity: bool = True,
) -> ReportBundle:
    """Evaluate a single player's dungeon run using @arthas/wow-dungeon-grader v1.3.0."""
    raw = _invoke_bridge(
        "evaluateDungeonRun",
        log_path,
        {
            "zone": zone,
            "player": player,
            "playerGuid": player_guid,
            "role": role,
            "ruleset": ruleset,
            "lineStart": line_start,
            "lineEnd": line_end,
            "zoneName": zone_name,
            "targetStartTs": target_start_ts,
            "roleOverrides": role_overrides,
            "includeAllZones": include_all_zones,
            "strictSanity": strict_sanity,
        },
    )
    return ReportBundle.from_dict(raw)


def evaluate_full_party_run(
    log_path: str | Path,
    *,
    zone: str | None = None,
    ruleset: str = "forever",
    line_start: int | None = None,
    line_end: int | None = None,
    zone_name: str | None = None,
    target_start_ts: int | None = None,
    role_overrides: dict[str, str] | None = None,
    include_all_zones: bool = False,
    strict_sanity: bool = True,
) -> PartyReport:
    """Evaluate all party members in a single dungeon run."""
    raw = _invoke_bridge(
        "evaluateFullPartyRun",
        log_path,
        {
            "zone": zone,
            "ruleset": ruleset,
            "lineStart": line_start,
            "lineEnd": line_end,
            "zoneName": zone_name,
            "targetStartTs": target_start_ts,
            "roleOverrides": role_overrides,
            "includeAllZones": include_all_zones,
            "strictSanity": strict_sanity,
        },
    )
    return PartyReport.from_dict(raw)


def write_report_bundle(bundle: ReportBundle, out_dir: str | Path) -> dict[str, Path]:
    """Write Markdown, 8-slide HTML deck, warm-paper SVGs, and canonical JSON to out_dir."""
    out = Path(out_dir)
    charts = out / "charts"
    charts.mkdir(parents=True, exist_ok=True)
    pslug = _slugify(bundle.player.short_name, bundle.player.guid)
    slug = f"{_slugify(bundle.zone_name)}_{pslug}_{bundle.role}"
    written: dict[str, Path] = {}
    for fname, svg_text in bundle.svgs.items():
        p = charts / fname
        p.write_text(svg_text, encoding="utf-8")
        written[f"charts/{fname}"] = p
    md_path = out / f"{slug}_report.md"
    md_path.write_text(bundle.markdown, encoding="utf-8")
    written["markdown"] = md_path
    html_path = out / f"{slug}_presentation.html"
    html_path.write_text(bundle.html_deck, encoding="utf-8")
    written["html"] = html_path
    json_path = out / f"{slug}_evaluation.json"
    json_path.write_text(json.dumps(bundle.evaluation, indent=2), encoding="utf-8")
    written["json"] = json_path
    return written


def write_party_report(party: PartyReport, out_dir: str | Path) -> dict[str, Path]:
    """Write party_summary.json and all member report bundles to out_dir."""
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    summary_path = out / "party_summary.json"
    summary_path.write_text(json.dumps(party.party_summary, indent=2), encoding="utf-8")
    written: dict[str, Path] = {"party_summary": summary_path}
    for bundle in party.reports:
        pslug = _slugify(bundle.player.short_name, bundle.player.guid)
        member_dir = out / f"{pslug}_{bundle.role}"
        sub = write_report_bundle(bundle, member_dir)
        for k, v in sub.items():
            written[f"{pslug}/{k}"] = v
    return written
