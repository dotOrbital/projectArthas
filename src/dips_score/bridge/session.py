"""Qt-free application session controller backed by @arthas/wow-dungeon-grader v1.3.0.

Owns:
- SavedVariables + combat-log dungeon reload, character switcher, run_key memoization, and background .pkl warm-up
- Profile slice ownership write guard (read_ok, character match, all runs analyzed)
- Delete-run cascade (removed.json + names.json + enclosed live fights)
- Live combat-log polling, FrostfireStreak updates, and 2-tier Coach Quest progression
- Settings, ruleset, role overrides, and 8-slide HTML presentation deck export
"""
from __future__ import annotations

import re
import threading
import webbrowser
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Callable

from .. import analysis, names, removed, store
from ..analysis import Analysis
from ..config import Paths, game_folder
from ..debrief import FightCell, Fix, build_view as build_debrief, fight_cells as build_fight_cells, fmt_time
from ..dungeon_view import (
    bosses_text,
    build_bosses,
    build_history,
    build_records,
    history_meta,
    last_word,
    plate_text,
    records_text,
    trend_note,
    visits,
)
from ..fight_view import build_fight, run_window
from ..group_view import build_group, of_line
from ..habits_view import build_habits
from ..live import profile_history, profile_runs, upgrades, webprices
from ..live.coach import (
    QuestStore,
    StreakState,
    compute_frostfire_streak,
    evaluate_fight_mood,
    evaluate_run_mood,
    quest_from_fix,
)
from ..live.habits import habits as compute_habits
from ..live.history import History, Live, replay as replay_logs
from ..live.profile import profile as compute_profile
from ..model.combat import GCD, IDLE_GAP, busy_intervals, gaps, moving_intervals, ordinal, union
from ..model.roster import Overrides
from ..model.run import AUTO_REPEAT
from ..overlay_view import build_card, shows
from ..profile_view import build_profile, mine as mine_run_rows, run_row
from ..pulls_view import (
    build_pulls,
    fix_plate as pulls_fix_plate,
    safety_figures as pulls_safety_figures,
    slide_note as pulls_slide_note,
    slide_rows as pulls_slide_rows,
)
from ..scoring.grader import ROLES, RULESETS, ReportBundle
from ..sources import combatlog
from ..sources.savedvars import Run, load_char
from ..spells_view import build_spells
from ..timeline_view import fight_window, idle_view
from ..ui import settings_store
from ..upgrades_view import build_upgrades
from .serializers import to_jsonable


def _score_badge(a: Analysis | None) -> str:
    if a is None or a.bundle is None:
        return ""
    beg = a.bundle.beginner
    return f"{round(beg.raw_score)} {beg.final_grade}"


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9_-]+", "_", s.lower()).strip("_") or "run"


class AppSession:
    """Thread-safe, Qt-free session state backing both the WebView2 desktop window and live overlay."""

    def __init__(self, paths: Paths, on_event: Callable[[str, dict[str, Any]], None] | None = None):
        self.paths = paths
        self.on_event = on_event or (lambda _ev, _data: None)
        self._lock = threading.RLock()
        self.settings = settings_store.load(paths)
        names.load(paths.names_file)
        removed.load(paths.removed_file)

        self.history = History(paths)
        self.live = Live(paths, self.history)
        self.quests = QuestStore(paths)
        self.saved: Path | None = None
        self.selected_saved: Path | None = None
        self.read_ok: bool = False
        self.runs: list[Run] = []
        self.by_id: dict[str, Run] = {}
        self.keys: dict[str, tuple] = {}
        self.cache: dict[tuple, Analysis] = {}
        self.scores: dict[str, str] = {}
        self.run_rows: dict[str, dict | None] = {}
        self.warming: set[str] = set()
        self.active_run_id: str | None = None
        self.active_mode: str = "dungeons"   # dungeons | raids | fights | habits | profile
        self._pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="arthas-worker")
        self._load_chars()

    def close(self):
        self._pool.shutdown(wait=False, cancel_futures=True)

    def _emit(self, event: str, data: dict[str, Any]):
        try:
            self.on_event(event, data)
        except Exception:
            pass

    def _load_chars(self):
        try:
            self.history.load_types(self.paths.account_saved_files())
        except Exception:
            pass
        for path in self.paths.saved_files():
            try:
                char = load_char(path)
            except (OSError, ValueError):
                continue
            if char:
                self.history.set_char(char)

    def _ruleset(self) -> str:
        rs = str(self.settings.get("ruleset") or "forever").lower()
        return rs if rs in RULESETS else "forever"

    def _run_key(self, r: Run) -> tuple:
        if r.id not in self.keys:
            logs = combatlog.find_logs(self.paths.logs) if self.paths.logs.is_dir() else []
            picks = self.paths.roster_file.stat().st_mtime if self.paths.roster_file.exists() else 0.0
            self.keys[r.id] = (*analysis.run_key(r, logs, picks), self._ruleset())
        return self.keys[r.id]

    def reload(self, saved: Path | None = None) -> dict[str, Any]:
        """Reload SavedVariables and overlapping combat-log dungeon runs, preserve memoization, and warm cache."""
        with self._lock:
            prev_ids = set(self.by_id)
            if saved is not None:
                self.selected_saved = saved
            target = saved if saved is not None else self.selected_saved
            try:
                if target is not None:
                    self.saved = target
                    base_runs = [r for r in analysis.load_runs(target) if r.line_count > 1 and r.id not in removed.IDS]
                    merged = analysis.merge_visits(base_runs)
                    extra = analysis.combat_log_runs(self.paths.logs, existing=merged)
                    raw_runs = sorted(merged + extra, key=lambda r: r.started)
                else:
                    self.saved, raw_runs = analysis.load_saved(self.paths, include_combat_logs=True)
                self.read_ok = True
            except (OSError, ValueError):
                self.read_ok = False
                return self.bootstrap()

            self._load_chars()
            self.runs = [r for r in raw_runs if r.id not in removed.IDS]
            self.by_id = {r.id: r for r in self.runs}
            self.keys.clear()

            # Read cached v1.3.0 scores from disk store without holding full Analysis in RAM
            for r in self.runs:
                k = self._run_key(r)
                if k in self.cache:
                    badge = _score_badge(self.cache[k])
                    if badge:
                        self.scores[r.id] = badge
                else:
                    cached = store.load(self.paths.analysis_dir, r.id, k)
                    badge = _score_badge(cached)
                    if badge:
                        self.scores[r.id] = badge

            def _is_primary_run(r: Run) -> bool:
                if r.kind == "world":
                    return False
                if getattr(r, "log_path", None) is not None:
                    return True
                return getattr(r, "line_count", 0) >= 250 and (getattr(r, "end_estimate", 0) - getattr(r, "started", 0)) >= 300

            new_ids = [r.id for r in self.runs if r.id not in prev_ids]
            if new_ids:
                prim = [self.by_id[rid] for rid in new_ids if _is_primary_run(self.by_id[rid])]
                non_world = [self.by_id[rid] for rid in new_ids if self.by_id[rid].kind != "world"]
                newest = (prim or non_world or [self.by_id[new_ids[-1]]])[-1]
                self.active_run_id = newest.id
                if newest.kind == "raid":
                    self.active_mode = "raids"
            elif self.active_run_id not in self.by_id:
                prim = [r for r in self.runs if _is_primary_run(r)]
                non_world = [r for r in self.runs if r.kind != "world"]
                pick = (prim or non_world or self.runs)
                self.active_run_id = pick[-1].id if pick else None

            if self.runs:
                self._schedule_warmup([r.id for r in self.runs[-6:]])

            data = self.bootstrap()
        self._emit("reload", {"active_run_id": self.active_run_id, "run_count": len(self.runs)})
        return data

    def _schedule_warmup(self, run_ids: list[str]):
        for rid in run_ids:
            r = self.by_id.get(rid)
            if not r:
                continue
            k = self._run_key(r)
            if k in self.cache or store.load(self.paths.analysis_dir, rid, k) is not None:
                continue
            self.warming.add(rid)
            self._pool.submit(self._warm_one, rid, r, k)

    def _warm_one(self, rid: str, r: Run, k: tuple):
        try:
            a = analysis.analyze(r, self.paths, ruleset=self._ruleset())
            store.save(self.paths.analysis_dir, rid, k, a)
            with self._lock:
                badge = _score_badge(a)
                if badge:
                    self.scores[rid] = badge
                self.run_rows[rid] = run_row(a)
                should_notify = badge != ""
            if should_notify:
                self._emit("score_warmed", {"run_id": rid, "score": badge})
        except Exception:
            with self._lock:
                self.run_rows[rid] = None
        finally:
            with self._lock:
                self.warming.discard(rid)
                self._maybe_save_profile_slices()

    def _analyze_run(self, run_id: str) -> Analysis:
        with self._lock:
            r = self.by_id.get(run_id)
            if r is None:
                raise KeyError(f"Unknown run: {run_id}")
            k = self._run_key(r)
            if k in self.cache:
                return self.cache[k]
            rs = self._ruleset()
        cached = store.load(self.paths.analysis_dir, run_id, k)
        if cached is not None and hasattr(cached, "bundle"):
            with self._lock:
                self.cache[k] = cached
                badge = _score_badge(cached)
                if badge:
                    self.scores[run_id] = badge
                self.run_rows[run_id] = run_row(cached)
            return cached
        a = analysis.analyze(r, self.paths, ruleset=rs)
        store.save(self.paths.analysis_dir, run_id, k, a)
        with self._lock:
            for old_k in [ck for ck in self.cache if ck[0] == run_id and ck != k]:
                self.cache.pop(old_k, None)
            self.cache[k] = a
            badge = _score_badge(a)
            if badge:
                self.scores[run_id] = badge
            self.run_rows[run_id] = run_row(a)
            self._maybe_save_profile_slices()
        return a

    def _maybe_save_profile_slices(self):
        """Profile ownership guard: never write slices for wrong or partially loaded character."""
        if not self.read_ok or not self.paths.found() or self.warming:
            return
        if not self.history.fights:
            return
        newest_char = self.history.fights[-1].get("me") or ""
        if self.saved is not None:
            saved_char = self.paths.character_of(self.saved)
            if newest_char and saved_char and saved_char.lower() != newest_char.lower():
                return
        if any(rid not in self.run_rows for rid in self.by_id):
            return
        try:
            existing = profile_history.load(self.paths)
            if existing is None:
                return
            rows = [r for r in self.run_rows.values() if r]
            if rows:
                profile_runs.save(self.paths, rows)
        except Exception:
            pass

    def streak(self) -> StreakState:
        return compute_frostfire_streak(self.history.fights)

    def bootstrap(self) -> dict[str, Any]:
        """Initial payload for the React shell."""
        with self._lock:
            chars = []
            for p in self.paths.saved_files():
                chars.append({
                    "name": self.paths.character_of(p),
                    "path": str(p),
                    "active": self.saved is not None and Path(self.saved) == p,
                })
            run_items = []
            for r in reversed(self.runs):
                custom = names.get(r.id)
                run_items.append({
                    "id": r.id,
                    "zone": r.zone,
                    "kind": r.kind,
                    "label": custom or f"{r.start_time:%a %d %b %H:%M}",
                    "custom_name": custom,
                    "started": r.start_time.isoformat(),
                    "score": self.scores.get(r.id, ""),
                    "player_name": getattr(r, "player_name", ""),
                })
            return {
                "characters": chars,
                "runs": run_items,
                "active_run_id": self.active_run_id,
                "active_mode": self.active_mode,
                "settings": dict(self.settings),
                "folders": self.folders_info(),
                "streak": to_jsonable(self.streak()),
                "quest": to_jsonable(self.quests.active),
                "quests_completed": self.quests.completed_count,
                "fights_count": len(self.history.fights),
            }

    def folders_info(self) -> dict[str, Any]:
        return {
            "wow": str(self.paths.wow),
            "logs": str(self.paths.logs),
            "wow_found": self.paths.found(),
            "logs_found": self.paths.logs.is_dir(),
            "using_default_logs": self.paths.logs_dir is None,
            "saved_count": len(self.paths.saved_files()) if self.paths.found() else 0,
        }

    def set_folders(self, wow: str | None = ..., logs: str | None = ...) -> dict[str, Any]:  # type: ignore[assignment]
        with self._lock:
            if wow is not ...:
                if wow:
                    found = game_folder(wow)
                    if not found:
                        raise ValueError(f"{wow} has no WTF folder in it. Pick the _forever_ folder.")
                    self.paths.wow = found
                    self.settings["wow_folder"] = str(found)
                else:
                    self.settings["wow_folder"] = None
            if logs is not ...:
                if logs:
                    lp = Path(logs)
                    if not lp.is_dir():
                        raise ValueError(f"Logs folder not found: {logs}")
                    self.paths.logs_dir = lp
                    self.settings["logs_folder"] = str(lp)
                else:
                    self.paths.logs_dir = None
                    self.settings["logs_folder"] = None
            settings_store.save(self.paths, self.settings)
            self.cache.clear()
            self.scores.clear()
            self.keys.clear()
            self.run_rows.clear()
            self.live = Live(self.paths, self.history)
        self.reload()
        return {"folders": self.folders_info(), "settings": dict(self.settings)}

    def import_old_logs(self) -> dict[str, Any]:
        logs = combatlog.find_logs(self.paths.logs) if self.paths.logs.is_dir() else []
        added, refreshed = replay_logs(self.paths, logs)
        with self._lock:
            self.history.load()
            self.cache.clear()
            self.scores.clear()
            self.run_rows.clear()
        parts = []
        if added:
            parts.append(f"Added {added:,} fight{'s' if added != 1 else ''}")
        if refreshed:
            parts.append(f"refreshed {refreshed:,} saved fight{'s' if refreshed != 1 else ''}")
        note = (", ".join(parts) + ".") if parts else "Nothing new to add."
        if note and note[0].islower():
            note = note[0].upper() + note[1:]
        self._emit("reload", {"imported": added, "refreshed": refreshed})
        return {"added": added, "refreshed": refreshed, "note": note, "fights_count": len(self.history.fights)}

    def get_weights(self) -> dict[str, Any]:
        """v1.3.0 rubric metadata endpoint (weights are governed by @arthas/wow-dungeon-grader v1.3.0 rulesets)."""
        return {
            "roles": [r for r in ROLES if r != "auto"],
            "ruleset": self._ruleset(),
            "rulesets": list(RULESETS),
            "weights": {
                "dps": {
                    "Damage output & boss execution": 30,
                    "Threat discipline & pull control": 20,
                    "Interrupts, stops & utility": 20,
                    "Mechanics & positioning": 15,
                    "Self-preservation & survival": 15,
                },
                "healer": {
                    "Triage & life saving": 35,
                    "Mana, spell ranks & pacing": 25,
                    "Pull strategy, threat & cooldowns": 15,
                    "Dispels, utility & filler": 15,
                    "Self-care & positioning": 10,
                },
                "tank": {
                    "Threat control & pull anchor": 35,
                    "Mitigation, debuffs & stability": 25,
                    "Interrupts, stops & positioning": 15,
                    "Pace & healer mana awareness": 15,
                    "Tank damage & armor sunders": 10,
                },
            },
            "defaults": {},
        }

    def set_weights(self, role: str, values: dict[str, float]) -> dict[str, Any]:
        _ = (role, values)
        return self.get_weights()

    def reset_weights(self, role: str | None = None) -> dict[str, Any]:
        _ = role
        return self.get_weights()

    def set_player_role(self, run_id: str, guid: str, role: str) -> dict[str, Any]:
        """Override a player's role (auto | tank | healer | dps) and re-evaluate the run via v1.3.0."""
        role_norm = role.strip().lower()
        if role_norm not in ROLES:
            raise ValueError(f"Unknown role: {role}")
        with self._lock:
            ov = Overrides(self.paths.roster_file)
            if role_norm == "auto":
                cur = ov.get(guid)
                if cur.get("class"):
                    ov.data[guid] = {"class": cur["class"]}
                    ov.save()
                else:
                    ov.clear(guid)
            else:
                ov.set(guid, role=role_norm.upper())
            for old_k in [ck for ck in self.cache if ck[0] == run_id]:
                self.cache.pop(old_k, None)
            self.keys.pop(run_id, None)
            self.scores.pop(run_id, None)
        a = self._analyze_run(run_id)
        badge = _score_badge(a)
        if badge:
            with self._lock:
                self.scores[run_id] = badge
        self._emit("reload", {"role_updated": guid, "run_id": run_id})
        return {"run_id": run_id, "guid": guid, "role": role_norm, "score": badge}

    def _bundle_for(self, a: Analysis, guid: str | None) -> tuple[str, bool, ReportBundle | None]:
        me_guid = a.data.player_guid or ""
        target_guid = guid if guid else me_guid
        if a.party and a.party.reports:
            hit = next((r for r in a.party.reports if r.player.guid == target_guid), None)
            if hit is not None:
                return hit.player.guid, (hit.player.guid == me_guid or hit is a.bundle), hit
        if not target_guid or target_guid == me_guid:
            b = a.bundle
            resolved_guid = b.player.guid if b else me_guid
            return resolved_guid, True, b
        return target_guid, False, None

    def get_html_deck(self, run_id: str, guid: str | None = None) -> str:
        a = self._analyze_run(run_id)
        _, _, bundle = self._bundle_for(a, guid)
        if bundle is None or not bundle.html_deck:
            raise KeyError("No v1.3.0 HTML presentation deck available for this run.")
        return bundle.html_deck

    def open_html_deck(self, run_id: str, guid: str | None = None) -> dict[str, Any]:
        a = self._analyze_run(run_id)
        _, _, bundle = self._bundle_for(a, guid)
        if bundle is None or not bundle.html_deck:
            raise ValueError("No v1.3.0 HTML presentation deck available for this run.")
        decks_dir = self.paths.data_dir / "decks"
        decks_dir.mkdir(parents=True, exist_ok=True)
        fname = f"{_slug(bundle.zone_name)}_{_slug(bundle.player.short_name)}_{bundle.role}_v1.3.html"
        out_path = decks_dir / fname
        store.write_file(out_path, bundle.html_deck)
        try:
            webbrowser.open(out_path.as_uri())
            opened = True
        except Exception:
            opened = False
        return {"opened": opened, "path": str(out_path)}

    def lookup_web_prices(self) -> dict[str, Any]:
        if not self.settings.get("web_prices"):
            return {"note": "Turn on 'Look up auction prices on the web' first."}
        ids: list[int] = []
        for ch in self.history.chars.values():
            mkt = ch.get("market") or {}
            for row in mkt.get("rows") or []:
                if row.get("id") and row.get("name") == row.get("base") and row.get("stats"):
                    ids.append(int(row["id"]))
        ids = sorted(set(ids))
        if not ids:
            return {"note": "No auction house scan items found to look up."}
        note = webprices.refresh(self.paths, self.settings, ids)
        return {"note": note or "Price lookup complete."}

    def test_overlay_payload(self, standin: bool = False) -> dict[str, Any]:
        last = None if standin else (self.history.fights[-1] if self.history.fights else None)
        f = last or {
            "target": "Drag me where you want me",
            "kind": "World",
            "duration": 0,
            "result": "",
            "dps": 0,
            "damage": 0,
            "taken": 0,
        }
        st = self.streak()
        card = build_card(f)
        mood = evaluate_fight_mood(card, st.current)
        return {
            "card": to_jsonable(card),
            "mood": to_jsonable(mood),
            "streak": to_jsonable(st),
            "quest": to_jsonable(self.quests.active),
            "quest_progressed": False,
            "quest_thawed": False,
            "show_overlay": True,
            "compact": bool(self.settings.get("overlay_compact", False)),
        }

    def _active_char(self) -> str:
        if self.saved is not None:
            saved_name = self.paths.character_of(self.saved).lower()
            for guid, ch in self.history.chars.items():
                if (ch.get("name") or "").partition("-")[0].replace(" ", "-").lower() == saved_name:
                    return guid
            for f in reversed(self.history.fights):
                if (f.get("me_name") or "").partition("-")[0].replace(" ", "-").lower() == saved_name:
                    return f.get("me") or ""
        return self.history.fights[-1].get("me", "") if self.history.fights else ""

    def _players_list(self, a: Analysis) -> list[dict[str, Any]]:
        me_guid = a.data.player_guid or ""
        if a.party and a.party.reports:
            ranked = sorted(
                a.party.reports,
                key=lambda r: (-r.beginner.raw_score, r.beginner.penalty_steps, r.player.short_name),
            )
            ranks = {r.player.guid: idx for idx, r in enumerate(ranked, 1)}
            ordered = sorted(ranked, key=lambda r: (r.player.guid != me_guid, ranks.get(r.player.guid, 9)))
            out = []
            for rep in ordered:
                rk = ranks[rep.player.guid]
                is_me = rep.player.guid == me_guid or (not me_guid and rep is a.bundle)
                out.append({
                    "guid": rep.player.guid,
                    "name": rep.player.short_name,
                    "label": f"{rep.player.short_name}{' (you)' if is_me else ''} ({ordinal(rk)} · {rep.beginner.final_grade})",
                    "is_me": is_me,
                    "role": rep.role.upper(),
                    "cls": rep.player.class_name.upper() if rep.player.class_name else None,
                    "rank": rk,
                })
            return out

        players = sorted(a.roster.values(), key=lambda p: (not p.is_me, p.name))
        return [
            {
                "guid": p.guid,
                "name": p.name,
                "label": f"{p.name}{' (you)' if p.is_me else ''}",
                "is_me": p.is_me,
                "role": p.role or "DPS",
                "cls": p.cls,
                "rank": None,
            }
            for p in players
        ]

    def get_debrief(self, run_id: str, guid: str | None = None, fight_idx: int = -1) -> dict[str, Any]:
        a = self._analyze_run(run_id)
        target_guid, is_me, bundle = self._bundle_for(a, guid)
        cells = build_fight_cells(a, target_guid)
        custom = names.get(run_id)
        zone_title = names.titled(run_id, a.data.run.zone)

        view = build_debrief(bundle, cells, note=a.grader_error or "")
        selected_fight: int | None = fight_idx if 0 <= fight_idx < len(a.data.fights) else None
        if selected_fight is not None:
            f = a.data.fights[selected_fight]
            kill = "" if f.killed is None else (" · killed" if f.killed else " · wipe")
            title = f"{f.label}{kill}"
            zoom: list[float] | None = list(fight_window(f.start, f.end))
        else:
            p_name = bundle.player.short_name if bundle else (a.roster[target_guid].name if target_guid in a.roster else "Player")
            title = zone_title if is_me else f"{p_name} · {zone_title}"
            my_deaths = [d for d in a.deaths if d.guid == target_guid]
            first_boss = next((f for f in a.data.fights if f.boss), None)
            if my_deaths:
                dt = my_deaths[0].t
                zoom = [max(0.0, round(dt - 12.0, 2)), min(a.data.duration, round(dt + 6.0, 2))]
            elif first_boss:
                zoom = list(fight_window(first_boss.start, first_boss.end))
            elif a.data.fights:
                f0 = a.data.fights[0]
                zoom = list(fight_window(f0.start, f0.end))
            else:
                zoom = None

        st = self.streak()
        mood = evaluate_run_mood(view, st)
        thawed = self.quests.record_run(run_id, view) if (is_me and selected_fight is None) else False

        view_json = to_jsonable(view)
        has_deck = bool(view_json.pop("html_deck", ""))
        view_json["has_html_deck"] = has_deck
        review_indices = [c.index for c in cells if c.died or (c.boss and c.killed is False)]
        view_json["review"] = review_indices

        return {
            "run_id": run_id,
            "guid": target_guid,
            "is_me": is_me,
            "fight_index": selected_fight if selected_fight is not None else -1,
            "title": title,
            "zone": a.data.run.zone,
            "custom_name": custom,
            "started": a.data.start.isoformat(),
            "duration": a.data.duration,
            "combat_time": a.combat_time,
            "role": bundle.role if bundle else a.role,
            "ruleset": bundle.ruleset if bundle else self._ruleset(),
            "players": self._players_list(a),
            "zoom": zoom,
            "view": view_json,
            "mood": to_jsonable(mood),
            "streak": to_jsonable(st),
            "quest": to_jsonable(self.quests.active),
            "quest_just_thawed": thawed,
        }

    def get_group(self, run_id: str) -> dict[str, Any]:
        a = self._analyze_run(run_id)
        gv = build_group(a)
        return {
            "run_id": run_id,
            "zone": a.data.run.zone,
            "of_line": of_line(gv),
            "view": to_jsonable(gv),
        }

    def get_pulls(self, run_id: str) -> dict[str, Any]:
        a = self._analyze_run(run_id)
        pv = build_pulls(a)
        srows = pulls_slide_rows(pv.rows)
        return {
            "run_id": run_id,
            "zone": a.data.run.zone,
            "view": to_jsonable(pv),
            "fix_plate": list(pulls_fix_plate(pv.fix)),
            "safety": [list(x) for x in pulls_safety_figures(pv)],
            "slide_note": pulls_slide_note(srows) if srows else None,
        }

    def get_spells(self, run_id: str, guid: str | None = None, scope: str = "all") -> dict[str, Any]:
        a = self._analyze_run(run_id)
        target_guid = guid if (guid and guid in a.roster) else a.data.player_guid
        sc = scope if scope in ("all", "boss", "trash") else "all"
        sv = build_spells(a, target_guid, sc)
        return {
            "run_id": run_id,
            "zone": a.data.run.zone,
            "guid": target_guid,
            "scope": sc,
            "players": self._players_list(a),
            "view": to_jsonable(sv),
        }

    def get_timeline(self, run_id: str, start: float | None = None, end: float | None = None) -> dict[str, Any]:
        a = self._analyze_run(run_id)
        rd = a.data
        dur = max(1.0, rd.duration)
        w = (max(0.0, start) if start is not None else 0.0, min(dur, end) if end is not None else dur)
        if w[1] <= w[0]:
            w = (0.0, dur)

        cells = build_fight_cells(a)
        fight_opts = []
        for idx, c in enumerate(cells):
            f = rd.fights[idx] if idx < len(rd.fights) else None
            status = ""
            if c.boss and f is not None:
                status = " · Killed" if f.killed is True else (" · Wipe" if f.killed is False else "")
            dur_s = max(0.0, c.end - c.start)
            lbl = f"{c.at} · {c.label}{status} ({dur_s:.0f}s)"
            fight_opts.append({
                "index": idx,
                "label": lbl,
                "name": c.label,
                "at": c.at,
                "duration": round(dur_s, 1),
                "start": round(c.start, 2),
                "end": round(c.end, 2),
                "boss": c.boss,
                "killed": c.killed,
                "died": c.died,
            })

        busy, _ = busy_intervals(rd.lines)
        my_cast_events = a.casts.get(rd.player_guid or "", [])
        if not busy and my_cast_events:
            busy = union([
                (
                    ce.began if ce.began is not None else ce.t,
                    max(ce.t, (ce.began if ce.began is not None else ce.t) + GCD),
                )
                for ce in my_cast_events
                if ce.ok and not ce.auto
            ])

        combat_windows = [(f.start, f.end) for f in rd.fights] if rd.fights else [(0.0, dur)]
        idle_src = gaps(busy, combat_windows, IDLE_GAP)
        iv = idle_view(idle_src, w)

        pad = max(2.0, (w[1] - w[0]) * 0.05)
        lo, hi = max(0.0, w[0] - pad), min(dur, w[1] + pad)
        moving = moving_intervals(rd.lines, rd.segment_spans)

        spell_names: dict[int, str] = {}
        for e in rd.events:
            if e.spell_id and e.spell_name:
                spell_names.setdefault(e.spell_id, e.spell_name)

        casts_out: list[dict[str, Any]] = []
        fails_out: list[dict[str, Any]] = []
        if rd.lines:
            casting: tuple[int | None, float] | None = None
            for ln in rd.lines:
                c, t, sid = ln.code, ln.t, ln.num(0)
                if c == "CB":
                    casting = (sid, t)
                elif c in ("CK", "CF", "CI") and casting and casting[0] == sid:
                    if casting[1] <= hi and t >= lo:
                        casts_out.append({
                            "start": round(casting[1], 2),
                            "end": round(t, 2),
                            "spell": spell_names.get(sid, f"spell {sid}") if sid else "?",
                            "result": {"CK": "ok", "CF": "failed", "CI": "interrupted"}[c],
                        })
                    if c == "CF" and lo <= t <= hi:
                        fails_out.append({"t": round(t, 2), "spell": spell_names.get(sid, f"spell {sid}") if sid else "?"})
                    casting = None
                elif c == "CK" and sid not in AUTO_REPEAT:
                    if lo <= t <= hi:
                        casts_out.append({
                            "start": round(t, 2),
                            "end": round(t + GCD, 2),
                            "spell": spell_names.get(sid, f"spell {sid}") if sid else "?",
                            "result": "instant",
                        })
                elif c == "CF" and sid not in AUTO_REPEAT:
                    if lo <= t <= hi:
                        fails_out.append({"t": round(t, 2), "spell": spell_names.get(sid, f"spell {sid}") if sid else "?"})
        else:
            # Combat-log-only fallback so Casts & Refused lane always renders cleanly
            for ce in my_cast_events:
                c_start = ce.began if ce.began is not None else ce.t
                c_end = ce.t if ce.began is not None else (ce.t + GCD)
                if ce.ok and not ce.auto:
                    if c_start <= hi and c_end >= lo:
                        casts_out.append({
                            "start": round(c_start, 2),
                            "end": round(max(c_end, c_start + 0.35), 2),
                            "spell": ce.spell,
                            "result": "ok" if ce.began is not None else "instant",
                        })
                elif not ce.ok and lo <= ce.t <= hi:
                    fails_out.append({
                        "t": round(ce.t, 2),
                        "spell": f"{ce.spell} ({ce.reason})" if ce.reason else ce.spell,
                    })

        my_spells = []
        for ce in my_cast_events:
            if not ce.ok:
                continue
            sp_start = ce.began if ce.began is not None else ce.t
            sp_end = max(ce.t, sp_start + 0.6)
            if sp_start <= hi and sp_end >= lo:
                my_spells.append({
                    "start": round(sp_start, 2),
                    "end": round(sp_end, 2),
                    "spell": ce.spell,
                    "target": ce.target or "",
                })

        me_guid = rd.player_guid or ""
        tank_guid = next((p.guid for p in a.roster.values() if p.role == "TANK" and p.guid != me_guid), None)
        hp_raw: dict[str, list[tuple[float, float]]] = {}
        if me_guid:
            hp_raw[me_guid] = []
        if tank_guid:
            hp_raw[tank_guid] = []
        for e in rd.events:
            if e.info and e.info.guid in hp_raw and e.info.max_hp:
                t = rd.rel(e.ts)
                if lo <= t <= hi:
                    hp_raw[e.info.guid].append((round(t, 2), round(e.info.hp_pct, 3)))

        def _downsample(pts: list[tuple[float, float]], cap: int = 180) -> list[list[float]]:
            if len(pts) <= cap:
                return [[x, y] for x, y in pts]
            step = max(1, len(pts) // cap)
            return [[x, y] for x, y in pts[::step]]

        if a.pulls:
            pulls_lane = [
                {
                    "start": round(p.start, 2),
                    "end": round(p.fight.end, 2),
                    "label": p.fight.label,
                    "boss": p.fight.boss is not None,
                    "mobs": len(p.enemies),
                }
                for p in a.pulls
                if p.start <= hi and p.fight.end >= lo
            ]
        else:
            pulls_lane = [
                {
                    "start": round(f.start, 2),
                    "end": round(f.end, 2),
                    "label": f.label,
                    "boss": f.boss is not None,
                    "mobs": 1 if f.boss else 0,
                }
                for f in rd.fights
                if f.start <= hi and f.end >= lo
            ]

        deaths_lane = [
            {
                "t": round(d.t, 2),
                "name": a.roster[d.guid].name if d.guid in a.roster else d.name,
                "you": d.guid == me_guid,
                "cls": a.roster[d.guid].cls if d.guid in a.roster else None,
            }
            for d in a.deaths
            if lo <= d.t <= hi
        ]
        wipes_lane = [
            {"start": round(min((d.t for d in wp.deaths), default=wp.t - 3), 2), "end": round(wp.t + 2, 2)}
            for wp in a.wipes
            if wp.t + 2 >= lo and min((d.t for d in wp.deaths), default=wp.t - 3) <= hi
        ]

        return {
            "run_id": run_id,
            "zone": a.data.run.zone,
            "role": a.role,
            "duration": dur,
            "window": [round(w[0], 2), round(w[1], 2)],
            "idle": to_jsonable(iv),
            "answer": None,
            "fights": fight_opts,
            "lanes": {
                "pulls": pulls_lane,
                "deaths": deaths_lane,
                "wipes": wipes_lane,
                "busy": [[round(x, 2), round(y, 2)] for x, y in busy if x <= hi and y >= lo][:450],
                "idle_gaps": [[round(x, 2), round(y, 2)] for x, y in idle_src if x <= hi and y >= lo][:250],
                "moving": [[round(x, 2), round(y, 2)] for x, y in moving if x <= hi and y >= lo][:450],
                "casts": casts_out[:500],
                "fails": fails_out[:300],
                "spells": my_spells[:500],
                "dips": [],
                "hp_me": _downsample(hp_raw.get(me_guid, [])),
                "hp_tank": _downsample(hp_raw.get(tank_guid, [])) if tank_guid else [],
                "tank_name": a.roster[tank_guid].name if tank_guid and tank_guid in a.roster else None,
            },
        }

    def get_dungeon(self, zone: str, kind: str | None = None) -> dict[str, Any]:
        with self._lock:
            matching = [
                r
                for r in self.runs
                if r.zone == zone and (not kind or (r.kind == "raid" if kind == "raid" else r.kind != "raid"))
            ]
        pairs: list[tuple[Run, Analysis | None]] = []
        for r in matching:
            try:
                a = self._analyze_run(r.id)
            except Exception:
                a = None
            pairs.append((r, a))
        vs = visits(pairs)
        hv = build_history(vs)
        boss_rows, weakest, boss_avg = build_bosses(pairs)
        rec_rows, within = build_records(pairs)
        word = last_word(hv.last.when) if hv.last else "today"
        boss_caption, boss_verdict = bosses_text(boss_rows, weakest, word)
        rec_verdict, rec_plate_title, rec_plate_body = records_text(hv, within, word)
        h_plate_title, h_plate_body = plate_text(hv)
        return {
            "zone": zone,
            "kind": kind or (matching[-1].kind if matching else "dungeon"),
            "meta": history_meta(hv),
            "trend_note": trend_note(hv),
            "history": {
                "view": to_jsonable(hv),
                "plate": [h_plate_title, h_plate_body],
            },
            "bosses": {
                "rows": to_jsonable(boss_rows),
                "weakest": to_jsonable(weakest),
                "avg": boss_avg,
                "caption": boss_caption,
                "verdict": boss_verdict,
                "last_run_id": hv.last.run_id if hv.last else None,
            },
            "records": {
                "rows": to_jsonable(rec_rows),
                "within": list(within) if within else None,
                "verdict": rec_verdict,
                "plate": [rec_plate_title, rec_plate_body],
            },
        }

    def get_profile(self, gold: int | None = None, times: int | None = None) -> dict[str, Any]:
        with self._lock:
            me = self._active_char()
            fights = [f for f in self.history.fights if f.get("me") == me] if me else list(self.history.fights)
            char = self.history.chars.get(me) if me else None
            book = self.history.book(me) if me else None
            types = dict(getattr(self.history, "types", {}) or {})
            helped = self.history.helped(me) if me else None
            run_rows_snap = dict(self.run_rows)

        saved_slices: list[dict] = []
        runs_for_prof: list[dict] | None = None
        try:
            ph = profile_history.load(profile_history.file(self.paths)) or {}
            if me:
                saved_slices = ph.get(me, [])
            pr = profile_history.load(profile_runs.file(self.paths)) or {}
            was = pr.get(me, {}) if me else {}
            merged = profile_runs.merge(was, mine_run_rows(run_rows_snap, me, (char or {}).get("name", ""))) if me else {}
            runs_for_prof = list(merged.values()) or None
        except Exception:
            pass

        now = datetime.now()
        prof = compute_profile(fights, char, book, runs_for_prof, now, types, helped)
        if char and char.get("market"):
            try:
                prof["upgrades"] = upgrades.upgrades(
                    char,
                    prof.get("sheet"),
                    upgrades.remember(self.paths, char["market"]),
                    upgrades.web(self.paths),
                )
            except Exception:
                pass
        pv = build_profile(prof, saved_slices) if prof else None
        if pv is not None and prof.get("upgrades") and (gold is not None or times is not None):
            pv.upgrades = build_upgrades(
                prof["upgrades"],
                gold=gold,
                times=times if times is not None else pv.upgrades.times,
                now=now,
            )
        return {
            "profile": to_jsonable(pv),
            "streak": to_jsonable(self.streak()),
            "quests_completed": self.quests.completed_count,
        }

    def get_habits(self) -> dict[str, Any]:
        with self._lock:
            me = self._active_char()
            fights = [f for f in self.history.fights if f.get("me") == me] if me else list(self.history.fights)
            char = self.history.chars.get(me) if me else None
            book = self.history.book(me) if me else None
            types = dict(getattr(self.history, "types", {}) or {})
        hb = compute_habits(fights, char, book, types)
        hv = build_habits(hb) if hb else None
        return {"habits": to_jsonable(hv), "streak": to_jsonable(self.streak())}

    def _maybe_backfill_pvp_recap(self, f: dict) -> dict:
        """If an older saved PvP fight lacks pvp_recap, reconstruct it once from overlapping WoWCombatLog*.txt."""
        if f.get("kind") != "PvP" or f.get("pvp_recap"):
            return f
        if not self.paths.logs.is_dir():
            return f
        try:
            from ..live.summary import build_pvp_recap_from_events
            start_dt = datetime.fromisoformat(f["start"])
            end_dt = datetime.fromisoformat(f["end"]) if f.get("end") else (start_dt + timedelta(seconds=float(f.get("duration", 10))))
            me_guid = str(f.get("me") or "")
            me_name = str(f.get("me_name") or "You")
            if not me_guid:
                return f
            for lp in reversed(combatlog.find_logs(self.paths.logs)):
                span = combatlog.log_span(lp)
                if not span or span[1] < start_dt - timedelta(seconds=5) or span[0] > end_dt + timedelta(seconds=5):
                    continue
                evs = list(combatlog.read_events(lp, start=start_dt, end=end_dt, margin=1.5))
                if not evs:
                    continue
                recap = build_pvp_recap_from_events(evs, start_dt, end_dt, me_guid, me_name)
                if recap and recap.get("exchanges"):
                    updated = dict(f, pvp_recap=recap)
                    with self._lock:
                        self.history.add(updated, save=True)
                    return updated
        except Exception:
            pass
        return f

    def get_fights(self, limit: int = 120) -> dict[str, Any]:
        with self._lock:
            me = self._active_char()
            src = [f for f in self.history.fights if not me or f.get("me") == me]
            recent = list(reversed(src[-limit:]))
        items = []
        st = self.streak()
        for f in recent:
            fid = str(f.get("id") or f.get("start"))
            card = build_card(f)
            mood = evaluate_fight_mood(card, st.current)
            items.append({
                "id": fid,
                "custom_name": names.get(fid),
                "raw": to_jsonable(f),
                "card": to_jsonable(card),
                "mood": to_jsonable(mood),
            })
        return {"fights": items, "streak": to_jsonable(st)}

    def get_fight_detail(self, fight_id: str) -> dict[str, Any]:
        with self._lock:
            f = next((x for x in self.history.fights if str(x.get("id") or x.get("start")) == fight_id), None)
            runs_snap = list(self.runs)
        if f is None:
            raise KeyError(f"Unknown fight: {fight_id}")
        f = self._maybe_backfill_pvp_recap(f)
        fv = build_fight(f)
        card = build_card(f)
        st = self.streak()
        mood = evaluate_fight_mood(card, st.current)
        run_match = None
        try:
            ft = datetime.fromisoformat(f["start"])
            for r in runs_snap:
                end_dt = datetime.fromtimestamp(r.end_estimate)
                if r.start_time <= ft <= end_dt:
                    length = max(1.0, float(r.end_estimate - r.started))
                    win = run_window(f, r.start_time, length)
                    if win:
                        run_match = {
                            "run_id": r.id,
                            "zone": r.zone,
                            "start": round(max(0.0, win[0]), 2),
                            "end": round(win[1], 2),
                        }
                    break
        except Exception:
            pass
        return {
            "id": fight_id,
            "custom_name": names.get(fight_id),
            "view": to_jsonable(fv),
            "card": to_jsonable(card),
            "mood": to_jsonable(mood),
            "run_match": run_match,
        }

    def delete_fight(self, fight_id: str) -> dict[str, Any]:
        with self._lock:
            removed.add(self.paths.removed_file, [fight_id])
            self.history.remove([fight_id])
            names.rename(self.paths.names_file, fight_id, "")
        self._emit("reload", {"deleted_fight": fight_id})
        return {"deleted": fight_id}

    def pin_quest(self, run_id: str) -> dict[str, Any]:
        deb = self.get_debrief(run_id)
        fix_raw = deb["view"].get("fix")
        if not fix_raw:
            return {"quest": to_jsonable(self.quests.active), "error": "No fix on this run"}
        fix = Fix(
            title=fix_raw["title"],
            points=float(fix_raw["points"]),
            category=fix_raw["category"],
            culprit=fix_raw.get("culprit") or "",
            how=fix_raw.get("how") or "",
            payoff=fix_raw.get("payoff") or "",
            damage=fix_raw.get("damage"),
        )
        q = quest_from_fix(fix, run_id=run_id)
        self.quests.pin(q)
        payload = to_jsonable(q)
        self._emit("quest_updated", {"quest": payload})
        return {"quest": payload}

    def update_settings(self, patch: dict[str, Any]) -> dict[str, Any]:
        ruleset_changed = False
        with self._lock:
            old_rs = self._ruleset()
            for k, v in patch.items():
                if k in settings_store.DEFAULTS:
                    self.settings[k] = v
            settings_store.save(self.paths, self.settings)
            if self._ruleset() != old_rs:
                ruleset_changed = True
                self.cache.clear()
                self.scores.clear()
                self.keys.clear()
                self.run_rows.clear()
            out = dict(self.settings)
        self._emit("settings_updated", out)
        if ruleset_changed:
            self._emit("reload", {"ruleset": self._ruleset()})
        return out

    def rename_item(self, item_id: str, title: str) -> dict[str, Any]:
        names.rename(self.paths.names_file, item_id, title)
        return {"id": item_id, "name": names.get(item_id)}

    def delete_run(self, run_id: str) -> dict[str, Any]:
        """Delete-run cascade: removed.json + names.json + enclosed live fights."""
        with self._lock:
            r = self.by_id.pop(run_id, None)
            self.runs = [x for x in self.runs if x.id != run_id]
            removed.add(self.paths.removed_file, [run_id])
            names.rename(self.paths.names_file, run_id, "")
            if r is not None:
                start_ts = r.started
                end_ts = getattr(r, "ended", None) or getattr(r, "end_estimate", start_ts)
                kept = []
                for f in self.history.fights:
                    try:
                        ft = datetime.fromisoformat(f["start"]).timestamp()
                    except Exception:
                        kept.append(f)
                        continue
                    if not (start_ts - 5 <= ft <= end_ts + 5):
                        kept.append(f)
                if len(kept) != len(self.history.fights):
                    self.history.fights = kept
                    self.history.save()
        return {"deleted": run_id}

    def poll_live(self) -> list[dict[str, Any]]:
        """Poll WoWCombatLog.txt once; returns newly finished overlay payloads and updates streaks/quests."""
        done = self.live.poll()
        emitted: list[dict[str, Any]] = []
        for f in done:
            st = self.streak()
            progressed, thawed = self.quests.record_fight(f)
            card = build_card(f)
            mood = evaluate_fight_mood(card, st.current)
            payload = {
                "card": to_jsonable(card),
                "mood": to_jsonable(mood),
                "streak": to_jsonable(st),
                "quest": to_jsonable(self.quests.active),
                "quest_progressed": progressed,
                "quest_thawed": thawed,
                "show_overlay": shows(self.settings, f),
                "compact": bool(self.settings.get("overlay_compact", False)),
            }
            emitted.append(payload)
            self._emit("live_fight", payload)
        return emitted
