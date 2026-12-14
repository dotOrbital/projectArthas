"""The Debrief tab and the dungeon page (its History, Bosses and Records tabs are historytab.py, bossestab.py and
recordstab.py); Pulls is pulls.py, Spells is spells.py, Group is group.py."""
from __future__ import annotations

from PyQt6.QtCore import Qt, pyqtSignal
from PyQt6.QtGui import QColor
from PyQt6.QtWidgets import (QAbstractItemView, QComboBox, QFrame, QHeaderView, QLabel, QScrollArea, QTableWidget,
                             QTableWidgetItem, QTabWidget, QVBoxLayout, QWidget)

from .. import names
from ..analysis import Analysis
from ..debrief import (DebriefView, build_view, combat_figures, combat_span, fight_cells, fmt_time)
from ..dungeon_view import build_bosses, build_history, build_records, history_meta, visits
from ..model.combat import ordinal
from ..scoring.grader import ReportBundle
from ..sources.savedvars import Run
from ..timeline_view import fight_window
from . import assets
from .bossestab import BossesTab
from .debrief import DebriefPage
from .historytab import HistoryTab
from .recordstab import RecordsTab
from .timeline import text_color


def fmt_num(n: float) -> str:
    if n >= 1e6:
        return f"{n / 1e6:.1f}M"
    if n >= 1e4:
        return f"{n / 1e3:.0f}K"
    if n >= 1e3:
        return f"{n / 1e3:.1f}K"
    return f"{n:.0f}"


def table(headers: list[str], stretch: int | None = None) -> QTableWidget:
    t = QTableWidget(0, len(headers))
    t.setHorizontalHeaderLabels(headers)
    t.verticalHeader().setVisible(False)
    t.setSelectionBehavior(QAbstractItemView.SelectionBehavior.SelectRows)
    t.setSelectionMode(QAbstractItemView.SelectionMode.SingleSelection)
    t.setEditTriggers(QAbstractItemView.EditTrigger.NoEditTriggers)
    hh = t.horizontalHeader()
    hh.setSectionResizeMode(QHeaderView.ResizeMode.ResizeToContents)
    if stretch is not None:
        hh.setSectionResizeMode(stretch, QHeaderView.ResizeMode.Stretch)
    return t


def item(text, color: QColor | None = None, align_right: bool = False, data=None) -> QTableWidgetItem:
    it = QTableWidgetItem(str(text))
    if color is not None:
        it.setForeground(color)
    if align_right:
        it.setTextAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)
    if data is not None:
        it.setData(Qt.ItemDataRole.UserRole, data)
    return it


def dim_label(text: str = "") -> QLabel:
    lbl = QLabel(text)
    lbl.setObjectName("dim")
    lbl.setWordWrap(True)
    return lbl


# ============================================================================ Debrief
ROLE_NAME = {"dps": "DPS", "healer": "Healer", "tank": "Tank"}


def run_meta(a: Analysis, role: bool = True) -> str:
    """a run page's meta line: when, how long, in combat, fights, and (role) the v1.3.0 role"""
    rd = a.data
    parts = f" ({len(rd.run.parts)} pieces)" if len(rd.run.parts) > 1 else ""
    sub = (f"{rd.run.start_time:%a %d %b %H:%M}{parts} · {fmt_time(rd.duration)} long · "
           f"{fmt_time(a.combat_time)} in combat · {len(rd.fights)} fights")
    r = a.bundle.role if a.bundle else a.role
    return sub if a.bundle is None or not role else f"{sub} · as {ROLE_NAME.get(r, r)}"


class ScoreTab(QWidget):
    """The Debrief tab: a player's v1.3.0 evaluation, HOW coaching habits, 5 pillars, and 3 key moments."""
    zoom = pyqtSignal(float, float)     # a fight picked: where the timeline should show (Show me is page.zoom)

    def __init__(self):
        super().__init__()
        self.a: Analysis | None = None
        self.fight = -1
        self.others: list[float] = []
        self.span = None
        self.cells: list = []
        self.deaths: list = []
        self.page = DebriefPage()
        self.page.picked.connect(self._pick)
        self.who = QComboBox()
        self.who.setMinimumWidth(220)
        self.who.currentIndexChanged.connect(self._who_changed)
        self.page.head.addWidget(dim_label("Player"), 0, Qt.AlignmentFlag.AlignTop)
        self.page.head.addWidget(self.who, 0, Qt.AlignmentFlag.AlignTop)
        scroll = QScrollArea()          # small windows: scroll rather than squeeze
        scroll.setWidget(self.page)
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QFrame.Shape.NoFrame)
        lay = QVBoxLayout(self)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.addWidget(scroll)

    # ------------------------------------------------------------------ who
    def _guid(self) -> str | None:
        return self.who.currentData()

    def _is_me(self) -> bool:
        a = self.a
        return bool(a) and self._guid() == a.data.player_guid

    def set_analysis(self, a: Analysis | None):
        keep = self._guid()
        self.a = a
        self.who.blockSignals(True)
        self.who.clear()
        if a:
            ranked = sorted(a.party.reports, key=lambda r: -r.beginner.raw_score) if a.party else []
            ranks = {r.player.guid: idx for idx, r in enumerate(ranked, 1)}
            players = sorted(a.roster.values(), key=lambda p: (not p.is_me, ranks.get(p.guid, 9)))
            for p in players:
                place = f"  ({ordinal(ranks[p.guid])})" if p.guid in ranks else ""
                self.who.addItem(p.name + (" (you)" if p.is_me else "") + place, p.guid)
                if (ic := assets.icon(assets.class_icon_name(p.cls) or "")) is not None:
                    self.who.setItemIcon(self.who.count() - 1, ic)
                self.who.setItemData(self.who.count() - 1, text_color(p), Qt.ItemDataRole.ForegroundRole)
            idx = self.who.findData(keep) if keep else -1
            self.who.setCurrentIndex(idx if idx >= 0 else 0)
        self.who.blockSignals(False)
        self._who_changed()

    def _who_changed(self):
        a, guid = self.a, self._guid()
        self.cells, self.deaths = [], []
        if a and guid:
            p = a.roster.get(guid)
            r_label = ROLE_NAME.get((p.role or "dps").lower(), "DPS") if p else "Player"
            self.who.setToolTip(f"Evaluated from the combat log as {r_label}")
            self.cells = fight_cells(a, guid)
            self.deaths = [d for d in a.deaths if d.guid == guid]
        self.show_whole()

    # ------------------------------------------------------------------ showing
    def _window(self, i: int) -> tuple[float, float]:
        f = self.a.data.fights[i]
        return fight_window(f.start, f.end)

    def _bundle_for(self, guid: str) -> ReportBundle | None:
        a = self.a
        if a is None:
            return None
        if a.party:
            for r in a.party.reports:
                if r.player.guid == guid:
                    return r
            p = a.roster.get(guid)
            if p:
                for r in a.party.reports:
                    if r.player.short_name.lower() == p.name.lower():
                        return r
        return a.bundle if self._is_me() else None

    def _show(self, bundle: ReportBundle | None, title: str, sub: str, fight: int | None):
        view = build_view(bundle, self.cells, note=self.a.grader_error or "" if self.a else "")
        role = ROLE_NAME.get(bundle.role, bundle.role) if bundle else ""
        whose = "your" if self._is_me() else f"{self.a.roster[self._guid()].name}'s"
        self.page.show_view(view, title, f"{sub} · as {role}" if bundle else sub,
                            self._window(fight) if fight is not None else None, whose, self.fight >= 0)

    def set_others(self, others: list[float]):
        self.others = others
        if self.fight < 0:
            self.page.combat.set(combat_figures(self.span, others))

    def show_whole(self):
        a = self.a
        self.fight = -1
        if not a or not self._guid():
            self.span = None
            self.page.combat.set([])
            self.page.show_view(DebriefView(), "No run selected", "")
            return
        rd = a.data
        zone = names.titled(rd.run.id, rd.run.zone)
        when = run_meta(a, role=False)
        self.span = combat_span(a)
        self.page.combat.set(combat_figures(self.span, self.others))
        bundle = self._bundle_for(self._guid())
        title = zone if self._is_me() else f"{a.roster[self._guid()].name} - {zone}"
        self._show(bundle, title, when, None)

    def _pick(self, i: int):
        self.show_fight(i)
        if self.fight >= 0:
            self.zoom.emit(*self._window(self.fight))

    def show_fight(self, i: int):
        a = self.a
        if not a or not self._guid() or not 0 <= i < len(a.data.fights):
            self.show_whole()
            return
        self.fight = i
        self.page.combat.set([])
        f = a.data.fights[i]
        kill = "" if f.killed is None else (" - killed" if f.killed else " - wipe")
        who = "" if self._is_me() else f"{a.roster[self._guid()].name} · "
        zone = names.titled(a.data.run.id, a.data.run.zone)
        self._show(self._bundle_for(self._guid()), f"{f.label}{kill}",
                   f"{who}{zone} · at {fmt_time(f.start)} · {f.duration:.0f}s", i)


# ============================================================================ Dungeon page
class DungeonPage(QTabWidget):
    """a dungeon's page, in text tabs like a run's: History (your score on every visit; historytab.py), Bosses (each
    boss on the last visit; bossestab.py) and Records (your bests here; recordstab.py)"""
    open_run = pyqtSignal(str)   # run id
    show_fight = pyqtSignal(str, float, float)      # a visit's run id, and where its timeline should show

    def __init__(self):
        super().__init__()
        self.pairs: list[tuple[Run, Analysis | None]] = []     # each visit, newest first, and its analysis
        self.history, self.bosses, self.records = HistoryTab(), BossesTab(), RecordsTab()
        self.history.open_run.connect(self.open_run)
        self.bosses.show_fight.connect(self.show_fight)
        self.records.open_run.connect(self.open_run)
        self.records.to_bosses.connect(lambda: self.setCurrentWidget(self.bosses))
        for tab, name in ((self.history, "History"), (self.bosses, "Bosses"), (self.records, "Records")):
            self.addTab(tab, name)

    def show_dungeon(self, zone: str, runs: list[Run], analyses: dict[str, Analysis]):
        """runs: the dungeon's visits; analyses: theirs by run id (one that couldn't be analysed is missing)"""
        self.pairs = [(r, analyses.get(r.id)) for r in runs]
        view = build_history(visits(self.pairs))
        meta = history_meta(view)
        self.history.show_view(zone, meta, view)
        rows, weakest, average = build_bosses(self.pairs)
        self.bosses.show_view(zone, meta, rows, weakest, average, view)
        self.records.show_view(zone, meta, *build_records(self.pairs), view, rows)
