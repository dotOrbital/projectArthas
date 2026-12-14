"""Loading runs from disk and analyzing them with @arthas/wow-dungeon-grader (v1.3.0)."""
from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import datetime, timezone
from pathlib import Path

from . import removed
from .config import Paths
from .model.casts import CastEvent, pets_of, player_casts
from .model.deaths import Death, Wipe, find_deaths
from .model.pulls import Enemy, Pull, build_pulls
from .model.roster import Overrides, Player, build_roster
from .model.run import RunData, build
from .model.summary import Summary, summarize
from .scoring.grader import (
    SCHEMA_VERSION,
    DungeonSegment,
    PartyReport,
    ReportBundle,
    evaluate_dungeon_run,
    evaluate_full_party_run,
    list_dungeon_runs,
)
from .sources import combatlog
from .sources.savedvars import Run, load_char, load_runs

DEFAULT_ROLE = "auto"
MERGE_GAP = 15 * 60
SETTLED_S = 120
RAID_DIFFICULTIES = {3, 4, 5, 6, 7, 9, 14, 15, 16, 17, 33, 148, 151, 175, 176, 185, 186, 193, 198, 215, 226}


@dataclass
class Analysis:
    """Run analysis backed by @arthas/wow-dungeon-grader v1.3.0."""
    data: RunData
    role: str
    bundle: ReportBundle | None = None
    party: PartyReport | None = None
    log_path: Path | None = None
    roster: dict[str, Player] = field(default_factory=dict)
    pulls: list[Pull] = field(default_factory=list)
    loose_enemies: list[Enemy] = field(default_factory=list)
    deaths: list[Death] = field(default_factory=list)
    wipes: list[Wipe] = field(default_factory=list)
    casts: dict[str, list[CastEvent]] = field(default_factory=dict)
    pets: dict[str, set[str]] = field(default_factory=dict)
    summary: Summary | None = None
    grader_error: str | None = None

    @property
    def me(self) -> Player | None:
        g = self.data.player_guid
        return self.roster.get(g) if g else None

    @property
    def combat_time(self) -> float:
        if self.bundle is not None:
            return float(self.bundle.evaluation.get("totalCombatSec", 0.0))
        return sum(f.duration for f in self.data.fights)


def _naive_to_scanner_ms(dt: datetime) -> int:
    """Convert a naive local datetime to the UTC-digit epoch ms used by zoneScanner.parseTs."""
    return int(dt.replace(tzinfo=timezone.utc).timestamp() * 1000)


def _scanner_ms_to_local_epoch(ms: int) -> int:
    """Convert zoneScanner.parseTs UTC-digit ms back to a local time() epoch integer."""
    if not ms:
        return int(datetime.now().timestamp())
    naive = datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).replace(tzinfo=None)
    return int(naive.timestamp())


def run_key(run: Run, logs: list[Path], picks: float) -> tuple:
    """Cache key for a run's analysis: depends only on logs that can still overlap this run."""
    done = run.end_estimate + SETTLED_S
    if getattr(run, "log_path", None) is not None and run.log_path.exists():
        t = run.log_path.stat().st_mtime
        files: tuple = ((run.log_path.name, t if t <= done else "settled", run.line_start, run.line_end),)
    else:
        relevant = []
        for p in logs:
            try:
                mt = p.stat().st_mtime
            except OSError:
                continue
            # A log created long after the run ended can never affect it
            span = combatlog.log_span(p)
            if span:
                lo_ep = int(span[0].timestamp())
                hi_ep = int(span[1].timestamp())
                if hi_ep < run.started - 60 or lo_ep > done:
                    continue
            relevant.append((p.name, mt if mt <= done else "settled"))
        files = tuple(sorted(relevant))
    return (run.id, run.line_count, files, picks, SCHEMA_VERSION)


def merge_visits(runs: list[Run]) -> list[Run]:
    """Pieces of the same visit, joined. Oldest first."""
    out: list[Run] = []
    for r in sorted(runs, key=lambda r: r.started):
        prev = out[-1] if out else None
        if (
            prev
            and r.kind != "world"
            and prev.kind == r.kind
            and prev.instance_id == r.instance_id
            and prev.zone == r.zone
            and getattr(r, "log_path", None) is None
            and getattr(prev, "log_path", None) is None
            and 0 <= r.started - prev.end_estimate <= MERGE_GAP
        ):
            out[-1] = replace(
                prev,
                segments=prev.segments + r.segments,
                ended=r.ended,
                parts=prev.parts + [r.id],
            )
        else:
            out.append(replace(r, segments=list(r.segments), parts=[r.id]))
    return out


def dungeons(runs: list[Run], raid: bool = False) -> dict[str, list[Run]]:
    """zone -> its visits, newest first; zones by their latest visit."""
    by: dict[str, list[Run]] = {}
    for r in runs:
        if (r.kind == "raid") != raid:
            continue
        by.setdefault(r.zone if r.kind != "world" else "Open world", []).append(r)
    for v in by.values():
        v.sort(key=lambda r: r.started, reverse=True)
    return dict(sorted(by.items(), key=lambda kv: kv[1][0].started, reverse=True))


def combat_log_runs(logs_dir: Path, existing: list[Run] | None = None, limit_logs: int = 12) -> list[Run]:
    """Synthesize Run entries for WoWCombatLog*.txt dungeon segments not already covered by addon runs."""
    if not logs_dir.is_dir():
        return []
    logs = sorted(combatlog.find_logs(logs_dir), key=lambda p: p.stat().st_mtime, reverse=True)[:limit_logs]
    addon_runs = existing or []
    out: list[Run] = []
    for lp in logs:
        try:
            segs = list_dungeon_runs(lp)
        except RuntimeError as exc:
            if "Node.js" in str(exc):
                raise
            continue
        except Exception:
            continue
        for seg in segs:
            if seg.encounter_count <= 0 and seg.difficulty_id <= 0:
                continue
            started = _scanner_ms_to_local_epoch(seg.start_ts)
            ended = max(started + 60, _scanner_ms_to_local_epoch(seg.end_ts))
            overlaps_addon = any(
                ar.zone.lower() in seg.zone_name.lower()
                and ar.started <= ended + 300
                and ar.end_estimate >= started - 300
                for ar in addon_runs
            )
            if overlaps_addon:
                continue
            rid = f"clog:{lp.stem}:{seg.line_start}"
            if rid in removed.IDS:
                continue
            kind = "raid" if seg.difficulty_id in RAID_DIFFICULTIES else "party"
            out.append(
                Run(
                    id=rid,
                    char="",
                    zone=seg.zone_name,
                    kind=kind,
                    difficulty=seg.difficulty_id or None,
                    instance_id=seg.zone_id or None,
                    started=started,
                    ended=ended,
                    segments=[],
                    parts=[rid],
                    log_path=lp,
                    line_start=seg.line_start,
                    line_end=seg.line_end,
                )
            )
    out.sort(key=lambda r: r.started)
    return out


def load_saved(
    paths: Paths,
    saved: Path | None = None,
    merge: bool = True,
    char_guid: str | None = None,
    include_combat_logs: bool = False,
) -> tuple[Path | None, list[Run]]:
    files = [saved] if saved else paths.saved_files()
    chosen: Path | None = files[0] if files else None
    if char_guid and saved is None and files:
        for f in files:
            try:
                c = load_char(f)
            except (OSError, ValueError):
                continue
            if c and c.get("guid") == char_guid:
                chosen = f
                break
    runs = [r for r in load_runs(chosen) if r.line_count > 1 and r.id not in removed.IDS] if chosen else []
    merged = merge_visits(runs) if merge else runs
    if include_combat_logs and saved is None:
        extra = combat_log_runs(paths.logs, existing=merged)
        merged = sorted(merged + extra, key=lambda r: r.started)
    return chosen, merged


def role_of(p: Player | None) -> str:
    if p is None or p.role is None:
        return DEFAULT_ROLE
    return {"HEALER": "healer", "TANK": "tank"}.get(p.role, "dps")


def your_char(paths: Paths, me: str | None) -> dict | None:
    """Return the add-on's character snapshot for `me`, from whichever saved file holds it."""
    for path in paths.saved_files() if me else []:
        try:
            char = load_char(path)
        except (OSError, ValueError):
            continue
        if char and char["guid"] == me:
            return char
    return None


def _match_log_and_segment(run: Run, rd: RunData) -> tuple[Path | None, int | None, int | None, str | None]:
    """Match a RunData window to its exact overlapping combat log file and line range."""
    if getattr(run, "log_path", None) and run.log_path.is_file():
        return run.log_path, run.line_start, run.line_end, run.zone or None

    if not rd.log_files:
        return None, None, None, None

    run_start_ms = _naive_to_scanner_ms(rd.start)
    run_end_ms = _naive_to_scanner_ms(rd.end)
    best: tuple[int, Path, DungeonSegment] | None = None

    for lp in rd.log_files:
        try:
            segs = list_dungeon_runs(lp, include_all_zones=True)
        except Exception:
            continue
        for seg in segs:
            if run.zone and run.zone.lower() not in seg.zone_name.lower() and seg.zone_name.lower() not in run.zone.lower():
                continue
            # Overlap score in ms (positive = overlap, negative = distance)
            s_lo = seg.start_ts or run_start_ms
            s_hi = seg.end_ts or s_lo
            overlap = min(run_end_ms + 60_000, s_hi + 60_000) - max(run_start_ms - 60_000, s_lo - 60_000)
            if best is None or overlap > best[0]:
                best = (overlap, lp, seg)

    if best is not None and best[0] > 0:
        _, lp, seg = best
        return lp, seg.line_start, seg.line_end, seg.zone_name

    # Fallback only if the run itself has dungeon bosses or >= 60s of combat
    has_boss = any(f.boss for f in rd.fights)
    if has_boss or rd.combat_time >= 60.0:
        return rd.log_files[0], None, None, run.zone or None
    return None, None, None, None


def find_recent_dungeon_runs(
    logs_dir: Path,
    count: int = 3,
    *,
    require_bosses: bool = True,
    include_all_zones: bool = False,
) -> list[tuple[Path, DungeonSegment]]:
    """Scan combat logs newest-first and return the latest `count` dungeon segments."""
    logs = sorted(combatlog.find_logs(logs_dir), key=lambda p: p.stat().st_mtime, reverse=True)
    found: list[tuple[Path, DungeonSegment]] = []
    for log in logs:
        if len(found) >= count:
            break
        try:
            segs = list_dungeon_runs(log, include_all_zones=include_all_zones)
        except RuntimeError as exc:
            if "Node.js" in str(exc):
                raise
            continue
        except Exception:
            continue
        for seg in reversed(segs):
            if require_bosses and not include_all_zones and seg.encounter_count <= 0:
                continue
            found.append((log, seg))
            if len(found) >= count:
                break
    return found


def analyze_combat_log(
    log_path: str | Path,
    *,
    zone: str | None = None,
    player: str | None = None,
    role: str = "auto",
    ruleset: str = "forever",
    full_party: bool = False,
    line_start: int | None = None,
    line_end: int | None = None,
    zone_name: str | None = None,
    include_all_zones: bool = False,
    strict_sanity: bool = True,
) -> ReportBundle | PartyReport:
    """Direct entry point to @arthas/wow-dungeon-grader v1.3.0 from a WoWCombatLog.txt."""
    if full_party:
        return evaluate_full_party_run(
            log_path,
            zone=zone,
            ruleset=ruleset,
            line_start=line_start,
            line_end=line_end,
            zone_name=zone_name,
            include_all_zones=include_all_zones,
            strict_sanity=strict_sanity,
        )
    return evaluate_dungeon_run(
        log_path,
        zone=zone,
        player=player,
        role=role,
        ruleset=ruleset,
        line_start=line_start,
        line_end=line_end,
        zone_name=zone_name,
        include_all_zones=include_all_zones,
        strict_sanity=strict_sanity,
    )


def _role_overrides_map(overrides: Overrides, requested_role: str, player_guid: str | None) -> dict[str, str]:
    out: dict[str, str] = {}
    for guid, entry in getattr(overrides, "data", {}).items():
        if isinstance(entry, dict) and entry.get("role"):
            r = str(entry["role"]).upper()
            out[guid] = {"HEALER": "healer", "TANK": "tank"}.get(r, "dps")
    if requested_role and requested_role != "auto" and player_guid:
        out[player_guid] = requested_role
    return out


def analyze(
    run: Run,
    paths: Paths,
    role: str | None = None,
    *,
    ruleset: str | None = None,
    full_party: bool = True,
) -> Analysis:
    """Analyze a run using @arthas/wow-dungeon-grader v1.3.0 for all grading and reporting."""
    if ruleset is None:
        from .config import _picked
        ruleset = "midnight" if _picked().get("ruleset") == "midnight" else "forever"

    logs = combatlog.find_logs(paths.logs)
    rd = build(run, logs)
    overrides = Overrides(paths.roster_file)
    roster = build_roster(
        rd.events,
        [ln for ln in rd.lines if ln.code == "P"],
        rd.player_guid,
        overrides,
        your_char(paths, rd.player_guid),
    )
    requested_role = (role or "auto").lower()
    deaths, wipes = find_deaths(rd, roster)
    pulls, loose = build_pulls(rd, roster)
    pets = pets_of(rd, roster)

    is_open_world = run.kind == "world"
    too_short_fragment = (
        not is_open_world
        and getattr(run, "log_path", None) is None
        and not any(f.boss for f in rd.fights)
        and rd.combat_time < 60.0
    )
    summary_data: Summary | None = None
    grader_error: str | None = None
    if is_open_world:
        log_path, line_start, line_end, seg_zone = None, None, None, None
        grader_error = "Open-world sessions are tracked on the Fights page rather than graded as a 5-player dungeon."
    elif too_short_fragment:
        log_path, line_start, line_end, seg_zone = None, None, None, None
        grader_error = "Brief entrance visit under 60s of combat (not a full dungeon run)."
    else:
        log_path, line_start, line_end, seg_zone = (
            _match_log_and_segment(run, rd) if rd.has_combat_log else (None, None, None, None)
        )
    bundle: ReportBundle | None = None
    party: PartyReport | None = None

    me = roster.get(rd.player_guid or "")
    player_name = me.name if me else None
    role_map = _role_overrides_map(overrides, requested_role, rd.player_guid)
    target_start_ts = _naive_to_scanner_ms(rd.start)

    if log_path is not None:
        try:
            if full_party:
                party = evaluate_full_party_run(
                    log_path,
                    zone=seg_zone or run.zone or None,
                    ruleset=ruleset,
                    line_start=line_start,
                    line_end=line_end,
                    zone_name=seg_zone or run.zone or None,
                    target_start_ts=target_start_ts,
                    role_overrides=role_map or None,
                )
                # 1. Exact GUID match first (safe against Forever surnames like "Priime-Tiime")
                if rd.player_guid:
                    bundle = next((r for r in party.reports if r.player.guid == rd.player_guid), None)
                # 2. Fallback to exact short_name / clean_name first-token match
                if bundle is None and player_name:
                    first_tok = player_name.split()[0].lower()
                    bundle = next(
                        (
                            r
                            for r in party.reports
                            if r.player.short_name.lower() == player_name.lower()
                            or r.player.short_name.lower() == first_tok
                        ),
                        None,
                    )
                if bundle is None and party.reports:
                    bundle = party.reports[0]
            else:
                bundle = evaluate_dungeon_run(
                    log_path,
                    zone=seg_zone or run.zone or None,
                    player=player_name,
                    player_guid=rd.player_guid,
                    role=requested_role,
                    ruleset=ruleset,
                    line_start=line_start,
                    line_end=line_end,
                    zone_name=seg_zone or run.zone or None,
                    target_start_ts=target_start_ts,
                    role_overrides=role_map or None,
                )
        except Exception as exc:
            grader_error = str(exc)

    summary = summarize(rd, roster, pulls, deaths, pets, len(wipes), party=party)
    resolved_role = bundle.role if bundle is not None else (requested_role if requested_role != "auto" else role_of(me))
    return Analysis(
        data=rd,
        role=resolved_role,
        bundle=bundle,
        party=party,
        log_path=log_path,
        roster=roster,
        pulls=pulls,
        loose_enemies=loose,
        deaths=deaths,
        wipes=wipes,
        casts=player_casts(rd, roster),
        pets=pets,
        summary=summary,
        grader_error=grader_error,
    )
