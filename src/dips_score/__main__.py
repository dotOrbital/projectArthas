"""projectArthas CLI — powered by @arthas/wow-dungeon-grader v1.3.0.

    python -m dips_score                         open the window
    python -m dips_score runs [--log FILE]       list dungeon runs
    python -m dips_score report [N] [options]    v1.3.0 scorecard, coaching & HTML/MD export
    python -m dips_score analyze-recent [--count 3] [--party] [--out DIR]
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

from . import analysis, removed
from .config import Paths, paths as get_paths
from .scoring.grader import (
    ROLES,
    RULESETS,
    PartyReport,
    ReportBundle,
    evaluate_dungeon_run,
    evaluate_full_party_run,
    list_dungeon_runs,
    write_party_report,
    write_report_bundle,
)


def _slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(value or "run").lower()).strip("_") or "run"


def _print_bundle(bundle: ReportBundle) -> None:
    beg = bundle.beginner
    inter = bundle.intermediate
    print(f"\n{bundle.zone_name}: {bundle.player.short_name} "
          f"({bundle.player.class_name} {bundle.role.upper()})  [v{bundle.schema_version} | {bundle.ruleset}]")
    print(f"  Sanity Gate:  {'PASS' if bundle.sanity_ok else 'FAIL'} "
          f"(meter parity {bundle.meter_parity_pct:.1f}%)")
    print(f"  Beginner:     {beg.final_grade:<2} ({beg.raw_score:.1f} raw, {beg.penalty_steps} penalty steps): {beg.final_label}")
    print(f"  Intermediate: {inter.final_grade:<2} ({inter.raw_score:.1f} raw, {inter.penalty_steps} penalty steps): {inter.final_label}")
    if bundle.pillars:
        print("\n  Pillars (Beginner):")
        for pil in bundle.pillars:
            name = pil.get("name", "")
            raw_sc = pil.get("score")
            weight = float(pil.get("weight", 0.0))
            if raw_sc is None:
                print(f"    {name:<34} ({weight:>2.0f}%) {'n/a':>16}")
            else:
                score = float(raw_sc)
                bar = "#" * round(score / 10) + "." * (10 - round(score / 10))
                print(f"    {name:<34} ({weight:>2.0f}%) {bar} {score:5.1f}")
    if bundle.habits:
        print("\n  Top HOW Coaching Habits:")
        for i, h in enumerate(bundle.habits[:3], 1):
            print(f"    {i}. {h.title}")
            if h.how:
                print(f"       HOW: {h.how}")
    print()


def _print_party(party: PartyReport) -> None:
    print(f"\n{party.zone_name}: Full Party Scorecard "
          f"({party.meter_parity_pct:.1f}% meter parity, {party.pull_count} pulls)")
    for row in party.party_summary:
        role = str(row.get("role", "")).upper()
        player = str(row.get("player", ""))
        cls = str(row.get("className", ""))
        beg_g = str(row.get("beginnerGrade", "-"))
        beg_r = float(row.get("beginnerRaw", 0.0))
        int_g = str(row.get("intermediateGrade", "-"))
        habit = str(row.get("topHabit", ""))
        print(f"  [{role:<6}] {player:<14} ({cls:<7})  Beg: {beg_g:<2} ({beg_r:5.1f}) | Int: {int_g:<2} | Top Habit: {habit}")
    print()


def cmd_runs(p: Paths, log: str | None = None, all_zones: bool = False) -> int:
    if log:
        segs = list_dungeon_runs(log, include_all_zones=all_zones)
        print(f"{log} ({len(segs)} dungeon run(s)):\n")
        for s in segs:
            bosses = ", ".join(s.encounters) if s.encounters else "trash only"
            print(f"  [{s.index}] {s.zone_name:<28} lines {s.line_start}..{s.line_end}  ({s.encounter_count} bosses: {bosses})")
        return 0
    recent = analysis.find_recent_dungeon_runs(p.logs, count=15, include_all_zones=all_zones)
    if recent:
        print(f"Combat logs under {p.logs}:\n")
        for i, (lp, seg) in enumerate(recent, 1):
            bosses = ", ".join(seg.encounters) if seg.encounters else "trash only"
            print(f"{i:3}  {lp.name:<30}  {seg.zone_name:<26}  lines {seg.line_start}..{seg.line_end}  ({seg.encounter_count} bosses: {bosses})")
        return 0
    saved, runs = analysis.load_saved(p)
    if not runs:
        print("No dungeon runs found under", p.logs, "or", p.accounts)
        return 1
    print(f"{saved}\n")
    for i, r in enumerate(runs, 1):
        print(f"{i:3}  {r.start_time:%Y-%m-%d %H:%M}  {r.zone:<28} {r.kind:<8} "
              f"{len(r.segments)} seg  {r.line_count:6} lines")
    return 0


def cmd_report(
    p: Paths,
    *,
    n: int | None = None,
    log: str | None = None,
    zone: str | None = None,
    player: str | None = None,
    role: str = "auto",
    ruleset: str = "forever",
    party: bool = False,
    out: str | None = None,
    all_zones: bool = False,
) -> int:
    target_log: Path | None = Path(log) if log else None
    line_start = line_end = None
    zone_name = zone

    if target_log is None:
        recent = analysis.find_recent_dungeon_runs(p.logs, count=max(n or 1, 10))
        if not recent:
            print("No combat log dungeon runs found under", p.logs)
            return 1
        idx = (n - 1) if n else 0
        if idx < 0 or idx >= len(recent):
            print(f"Run index {n} out of range (found {len(recent)} runs).")
            return 1
        target_log, seg = recent[idx]
        if zone is None:
            line_start, line_end, zone_name = seg.line_start, seg.line_end, seg.zone_name

    if party:
        res = evaluate_full_party_run(
            target_log,
            zone=zone,
            ruleset=ruleset,
            line_start=line_start,
            line_end=line_end,
            zone_name=zone_name,
            include_all_zones=all_zones,
        )
        _print_party(res)
        if out:
            write_party_report(res, out)
            print(f"  Party reports written to: {Path(out).resolve()}")
        return 0

    bundle = evaluate_dungeon_run(
        target_log,
        zone=zone,
        player=player,
        role=role,
        ruleset=ruleset,
        line_start=line_start,
        line_end=line_end,
        zone_name=zone_name,
        include_all_zones=all_zones,
    )
    _print_bundle(bundle)
    if out:
        write_report_bundle(bundle, out)
        print(f"  Report bundle written to: {Path(out).resolve()}")
    return 0


def cmd_analyze_recent(
    p: Paths,
    *,
    count: int = 3,
    ruleset: str = "forever",
    party: bool = True,
    out: str | None = None,
) -> int:
    recent = analysis.find_recent_dungeon_runs(p.logs, count=count)
    if not recent:
        print("No dungeon runs found under", p.logs)
        return 1
    out_root = Path(out).resolve() if out else None
    for idx, (lp, seg) in enumerate(recent, 1):
        print(f"=== Run {idx}/{len(recent)}: {seg.zone_name} ({lp.name}, lines {seg.line_start}..{seg.line_end}) ===")
        run_dir = (out_root / f"run_{idx}_{_slugify(seg.zone_name)}_{lp.stem}") if out_root else None
        if party:
            res = evaluate_full_party_run(
                lp,
                line_start=seg.line_start,
                line_end=seg.line_end,
                zone_name=seg.zone_name,
                ruleset=ruleset,
            )
            _print_party(res)
            if run_dir:
                write_party_report(res, run_dir)
                print(f"  Saved to: {run_dir}")
        else:
            bundle = evaluate_dungeon_run(
                lp,
                line_start=seg.line_start,
                line_end=seg.line_end,
                zone_name=seg.zone_name,
                ruleset=ruleset,
            )
            _print_bundle(bundle)
            if run_dir:
                write_report_bundle(bundle, run_dir)
                print(f"  Saved to: {run_dir}")
    return 0


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    ap = argparse.ArgumentParser(
        prog="projectArthas",
        description="Scores WoW dungeon runs using @arthas/wow-dungeon-grader v1.3.0.",
    )
    ap.add_argument("--wow", help="the WoW folder with WTF and Logs in it")
    ap.add_argument("--logs", help="explicit Logs folder containing WoWCombatLog-*.txt")
    ap.add_argument("--legacy-qt", action="store_true", help="launch the legacy PyQt6 UI instead of Edge WebView2")
    ap.add_argument("--self-test", action="store_true", help="verify web bundle & v1.3.0 grader wiring then exit")
    sub = ap.add_subparsers(dest="cmd")

    p_runs = sub.add_parser("runs", help="list detected dungeon runs")
    p_runs.add_argument("--log", help="specific WoWCombatLog.txt file")
    p_runs.add_argument("--all-zones", action="store_true", help="include non-dungeon/open-world zones")

    rp = sub.add_parser("report", help="print a v1.3.0 run scorecard and optionally export HTML/MD/SVGs")
    rp.add_argument("n", nargs="?", type=int, help="run number from `runs` (1 = newest)")
    rp.add_argument("--log", help="specific WoWCombatLog.txt file")
    rp.add_argument("--zone", help="zone name substring to match in the log")
    rp.add_argument("--player", help="player name to evaluate")
    rp.add_argument("--role", choices=list(ROLES), default="auto", help="role override (default: auto)")
    rp.add_argument("--ruleset", choices=list(RULESETS), default="forever", help="forever (default) or midnight")
    rp.add_argument("--party", action="store_true", help="grade all 5 party members together")
    rp.add_argument("--out", help="directory to write Markdown, 8-slide HTML deck, SVGs, and JSON")
    rp.add_argument("--all-zones", action="store_true", help="include non-dungeon/open-world zones")

    ar = sub.add_parser("analyze-recent", help="re-analyze the latest N dungeon runs from combat logs")
    ar.add_argument("--count", type=int, default=3, help="number of recent dungeon runs (default: 3)")
    ar.add_argument("--ruleset", choices=list(RULESETS), default="forever", help="forever (default) or midnight")
    ar.add_argument("--single", action="store_true", help="grade only the log recorder instead of full 5-player party")
    ar.add_argument("--out", help="output directory for generated reports")

    sub.add_parser("gui", help="open the window (default)")
    sub.add_parser("live", help="after-fight overlay from the system tray")
    sub.add_parser("replay", help="sum up the fights in old combat logs (for the Fights page)")

    args = ap.parse_args(argv)
    p = get_paths(args.wow)
    if args.logs:
        p = Paths(p.wow, Path(args.logs))
    removed.load(p.removed_file)

    if args.cmd == "runs":
        return cmd_runs(p, log=args.log, all_zones=args.all_zones)
    if args.cmd == "report":
        return cmd_report(
            p,
            n=args.n,
            log=args.log,
            zone=args.zone,
            player=args.player,
            role=args.role,
            ruleset=args.ruleset,
            party=args.party,
            out=args.out,
            all_zones=args.all_zones,
        )
    if args.cmd == "analyze-recent":
        return cmd_analyze_recent(
            p,
            count=args.count,
            ruleset=args.ruleset,
            party=not args.single,
            out=args.out,
        )
    if args.cmd == "replay":
        from .live.history import replay
        from .sources import combatlog
        added, again = replay(p, combatlog.find_logs(p.logs))
        print(f"Added {added} fights, refreshed {again}.")
        return 0
    if args.self_test:
        from .web_shell.window import self_test
        return self_test(p)
    if args.cmd == "live":
        if not args.legacy_qt:
            try:
                from .web_shell.window import run_web_app
                return run_web_app(p, tray_only=True)
            except ImportError:
                pass
        from .ui.live_ui import run_tray
        return run_tray(p)
    if not args.legacy_qt:
        try:
            from .web_shell.window import run_web_app
            return run_web_app(p, tray_only=False)
        except ImportError:
            pass
    from .ui.app import run_app
    return run_app(p)


if __name__ == "__main__":
    sys.exit(main())
