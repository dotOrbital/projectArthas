"""The Debrief tab's page, painted from a v1.3.0 DebriefView: the hero grade and verdict, the primary HOW coaching
habit on the plate, the 5 role pillars, points breakdown, and the right-hand 3-Moment Replay & Strengths column."""
from __future__ import annotations

import math
import tempfile
from pathlib import Path

from PyQt6.QtCore import QEasingCurve, QRectF, Qt, QUrl, QVariantAnimation, pyqtSignal
from PyQt6.QtGui import QDesktopServices, QPainter
from PyQt6.QtWidgets import QHBoxLayout, QPushButton, QSizePolicy, QSpacerItem, QVBoxLayout, QWidget

from ..debrief import DebriefView, bar_fraction, breakdown_title, display_name
from . import theme
from .kit import (
    HEAD_H,
    MINUS,
    BarRow,
    BarRows,
    Drawer,
    Hero,
    KeyFigures,
    Part,
    Plate,
    adv,
    baseline,
    box,
    draw_label_tab,
    draw_page_head,
    elide,
    font,
    line,
    rule,
    text_at,
    wrapped,
)
from .theme import tok

NARROW = 1420
HIGHLIGHTS_W = 460
FIGHTS_W = HIGHLIGHTS_W
EDGE = 16
LEFT_MIN = 480
ENTRANCE_MS = 900
TARGET_SCORE = 85.0


class MeasureBars(Part):
    """Five role pillars as horizontal bars with the 85 Strong-band target tick."""

    def __init__(self):
        super().__init__()
        self.view = DebriefView()

    def set_view(self, view: DebriefView):
        self.view = view
        self.changed()

    def draw(self, p, w):
        if p:
            rule(p, 0, 0, w, tok("ln"))
        y = 1 + 12
        draw_label_tab(p, 0, y, "Role pillars")
        y += 25 + 8
        name_col = 224
        bx, bw = name_col + 14, max(40, w - (name_col + 14 + 124))
        nf, vf, rf, sf = font(14, 500), font(30, 700, num=True), font(11), font(11, 500)
        r1, r2 = 14 * 1.4, 11 * 1.4 - 2
        for k, m in enumerate(self.view.measures):
            if k:
                if p:
                    rule(p, 0, y, w, tok("ln"))
                y += 1
            y += 5
            if p:
                line(p, nf, tok("tx"), 0, y, r1, elide(nf, m.name, name_col))
                by = y + (r1 - 10) / 2
                p.fillRect(QRectF(bx, by, bw, 10), tok("track"))
                p.fillRect(
                    QRectF(bx, by, bw * max(0.0, min(100.0, m.score or 0)) / 100 * bar_fraction(self.p, k), 10),
                    tok(m.ink),
                )
                p.fillRect(QRectF(bx + bw * (TARGET_SCORE / 100.0), by - 4, 2, 18), tok("tx"))
                line(p, rf, tok("mu"), bx, y + r1 - 2, 11 * 1.4, elide(rf, m.reason, bw))
                score = "–" if m.score is None else f"{m.score:.0f}"
                base = baseline(vf, y + (r1 + r2 - 30) / 2, 30)
                sw = text_at(p, vf, tok("tx"), w - adv(vf, score), base, score)
                note = "on target" if m.on_target else "below 85"
                text_at(p, sf, tok("mu"), w - sw - 6 - adv(sf, note), base, note)
            y += r1 + r2 + 5
        return y + 12


class Breakdown(BarRows):
    """Where points were lost across the 5 pillars, with an All pillars drawer."""
    name_w, bar_w = 238, 200

    def __init__(self):
        super().__init__()
        self.view = DebriefView()
        self.open = False
        self.toggle = Drawer("All pillars", parent=self)
        self.toggle.toggled.connect(self._open)

    def set_view(self, view: DebriefView, whose: str):
        self.view = view
        most = max((lost.points for lost in view.lost), default=0) or 1
        rows = [
            BarRow(display_name(lost.name), f"{MINUS}{lost.points:.1f}", lost.points / most, lost.ink)
            for lost in view.lost
        ]
        self.title = breakdown_title(view.earned, rows, whose)
        self.lead = (view.penalty_note, 0.0) if view.penalty_note else None
        self.toggle.set_count(len(view.categories))
        self.toggle.setVisible(bool(view.categories))
        total_label = f"Raw score · {view.earned} of 100"
        if view.penalty_steps > 0:
            rungs = "rung" if view.penalty_steps == 1 else "rungs"
            total_label += f" ({MINUS}{view.penalty_steps} death {rungs} to {view.grade})"
        self.set(rows, (total_label, str(view.earned)))
        self._place()

    def resizeEvent(self, ev):
        self._place()
        super().resizeEvent(ev)

    def _place(self):
        self.toggle.move(self.width() - self.toggle.width() if self.view.measures else 0, 13)

    def _open(self, open_: bool):
        self.open = open_
        self.changed()

    def draw(self, p, w, open_: bool | None = None):
        open_ = self.open if open_ is None else open_
        if not self.view.measures:
            if p:
                rule(p, 0, 0, w, tok("ln"))
            y = 1 + 12 + 25
            return (self._drawer(p, w, y + 8) if open_ else y) + 12
        y = super().draw(p, w)
        return self._drawer(p, w, y) + 12 if open_ else y

    def _drawer(self, p, w, y) -> float:
        v = self.view
        nf, vf, df = font(14), font(15, 700, num=True), font(13)
        rows = [
            (
                display_name(c.name),
                "–" if c.unavailable or c.score is None else f"{c.score:.0f}",
                c.summary,
                c.unavailable,
            )
            for c in v.categories
        ]
        for name, score, detail, dim in rows:
            if p:
                rule(p, 0, y, w, tok("ln"))
            y += 1 + 4
            ink = tok("mu") if dim else tok("tx")
            if p:
                line(p, nf, ink, 0, y, 18, elide(nf, name, 224))
                line(p, vf, ink, 268 - adv(vf, score), y, 18, score)
            y += max(18.0, wrapped(p, df, tok("mu"), 282, y, max(40, w - 282), 18, detail)) + 4
        return y


class HighlightsCard(Part):
    """Paints the 3-Moment Replay Strip and Top Verified Strengths in the right-hand column."""

    def __init__(self):
        super().__init__()
        self.view = DebriefView()

    def set_view(self, view: DebriefView):
        self.view = view
        self.changed()

    def draw(self, p, w):
        v = self.view
        if not v.three_moments and not v.strengths:
            return 0.0
        y = 0.0
        kf = font(11, 700, num=True, spacing=0.12)
        tf = font(15, 600)
        bf = font(13)

        if v.three_moments:
            draw_label_tab(p, 0, y, "Three key moments")
            y += 25 + 10
            for m in v.three_moments[:3]:
                kind = str(m.get("label") or m.get("kind") or "Moment").upper()
                title = str(m.get("title") or "")
                detail = str(m.get("detail") or m.get("body") or m.get("summary") or "")
                inner_w = max(80.0, w - 28.0)
                th = wrapped(None, tf, tok("tx"), 0, 0, inner_w, 20, title) if title else 0.0
                dh = wrapped(None, bf, tok("tx2"), 0, 0, inner_w, 18, detail) if detail else 0.0
                card_h = 12 + 14 + (4 + th if th else 0) + (4 + dh if dh else 0) + 12
                if p:
                    box(p, QRectF(0, y, w, card_h), tok("ln"), tok("panel"))
                    line(p, kf, tok("gold"), 14, y + 11, 14, elide(kf, kind, inner_w))
                    cy = y + 11 + 16
                    if title:
                        cy += wrapped(p, tf, tok("tx"), 14, cy, inner_w, 20, title) + 4
                    if detail:
                        wrapped(p, bf, tok("tx2"), 14, cy, inner_w, 18, detail)
                y += card_h + 10

        if v.strengths:
            y += 6
            if p:
                rule(p, 0, y, w, tok("ln"))
            y += 13
            draw_label_tab(p, 0, y, "Verified strengths")
            y += 25 + 8
            for s in v.strengths[:3]:
                if p:
                    line(p, font(14, 700), tok("gS"), 0, y, 19, "+")
                y += wrapped(p, bf, tok("tx"), 16, y, max(60.0, w - 16.0), 19, s) + 6

        return y + 8


class HighlightsColumn(QWidget):
    """Right-hand column holding the 3-Moment Replay Strip, Verified Strengths, and HTML deck launcher."""

    def __init__(self):
        super().__init__()
        self.setFixedWidth(HIGHLIGHTS_W + EDGE)
        self.html_deck = ""
        self.slug = "dungeon_report"
        self.card = HighlightsCard()
        self.deck_btn = QPushButton("Open 8-slide HTML presentation")
        self.deck_btn.setCursor(Qt.CursorShape.PointingHandCursor)
        self.deck_btn.clicked.connect(self._open_html_deck)
        self.deck_btn.hide()

        lay = QVBoxLayout(self)
        lay.setContentsMargins(24, 14, EDGE, 14)
        lay.setSpacing(12)
        lay.addWidget(self.deck_btn, 0, Qt.AlignmentFlag.AlignLeft)
        lay.addWidget(self.card)
        lay.addStretch(1)

    def set_view(self, view: DebriefView, title: str):
        self.html_deck = view.html_deck
        safe = "".join(ch if ch.isalnum() else "_" for ch in (title or "report").lower()).strip("_") or "report"
        self.slug = safe
        self.deck_btn.setVisible(bool(self.html_deck))
        self.card.set_view(view)
        self.setVisible(bool(view.three_moments or view.strengths or view.html_deck))
        self.update()

    def _open_html_deck(self):
        if not self.html_deck:
            return
        out_dir = Path(tempfile.gettempdir()) / "projectArthas_decks"
        out_dir.mkdir(parents=True, exist_ok=True)
        out_file = out_dir / f"{self.slug}_presentation.html"
        out_file.write_text(self.html_deck, encoding="utf-8")
        QDesktopServices.openUrl(QUrl.fromLocalFile(str(out_file)))

    def paintEvent(self, _ev):
        p = QPainter(self)
        p.fillRect(QRectF(0, 0, 1, self.height()), tok("ln"))


class DebriefPage(QWidget):
    """The title and meta line, then the debrief on the left and key moments + strengths on the right."""
    zoom = pyqtSignal(float, float)
    picked = pyqtSignal(int)

    def __init__(self):
        super().__init__()
        self.title = self.sub = ""
        self.show_me: tuple[float, float] | None = None
        self.narrow = None
        self.settings: dict = {}
        self.shown = None
        self.entrance = QVariantAnimation(
            self,
            startValue=0.0,
            endValue=1.0,
            duration=ENTRANCE_MS,
            easingCurve=QEasingCurve.Type.OutQuart,
        )
        self.entrance.valueChanged.connect(self.set_progress)
        self.view, self.whose = DebriefView(), "your"
        self.hero, self.plate = Hero(), Plate("Priority habit")
        self.measures, self.breakdown = MeasureBars(), Breakdown()
        self.plate.clicked.connect(lambda: self.show_me and self.zoom.emit(*self.show_me))

        self.top = QWidget()
        self.top.setFixedHeight(HEAD_H)
        self.top.setContentsMargins(0, 0, EDGE, 0)
        self.head = QHBoxLayout(self.top)
        self.head.setContentsMargins(0, 0, 0, 0)
        self.head.addStretch(1)
        self.whole = QPushButton("Whole run")
        self.whole.hide()
        self.whole.clicked.connect(lambda: self.picked.emit(-1))
        self.head.addWidget(self.whole, 0, Qt.AlignmentFlag.AlignTop)

        self.hero_row = QHBoxLayout()
        self.hero_row.setContentsMargins(0, 14, 0, 16)
        self.hero_row.addWidget(self.hero, 0, Qt.AlignmentFlag.AlignTop)
        self.hero_row.addWidget(self.plate, 1, Qt.AlignmentFlag.AlignTop)
        self.hero_row.addStretch(0)

        left = QVBoxLayout()
        left.setContentsMargins(0, 0, 28, 0)
        left.setSpacing(0)
        left.addLayout(self.hero_row)
        self.combat = KeyFigures()
        left.addWidget(self.combat)
        left.addSpacing(16)
        left.addWidget(self.measures)
        left.addWidget(self.breakdown)
        left.addItem(QSpacerItem(LEFT_MIN, 0, QSizePolicy.Policy.MinimumExpanding, QSizePolicy.Policy.Expanding))

        self.highlights = HighlightsColumn()
        cols = QHBoxLayout()
        cols.setSpacing(0)
        cols.addLayout(left, 1)
        cols.addWidget(self.highlights)

        lay = QVBoxLayout(self)
        lay.setContentsMargins(16, 4, 0, 0)
        lay.setSpacing(0)
        lay.addWidget(self.top)
        lay.addLayout(cols, 1)
        self._fit()

    def show_view(
        self,
        view: DebriefView,
        title: str,
        sub: str,
        show_me: tuple[float, float] | None = None,
        whose: str = "your",
        one_fight: bool = False,
    ):
        self.title, self.sub = title, sub
        self.whole.setVisible(one_fight)
        self.view, self.whose = view, whose
        self.show_me = show_me if view.fix else None
        self.highlights.set_view(view, title)
        self._fill()
        self.plate.setVisible(view.grade != "-")
        self.measures.setVisible(bool(view.measures))
        self.breakdown.setVisible(bool(view.categories))
        self._wrap_next()
        self.update()
        key = (title, sub, whose, one_fight)
        if key != self.shown:
            self.shown = key
            self.entrance.stop()
            motion = bool(self.settings.get("motion", True))
            self.set_progress(0.0 if motion else 1.0)
            if motion:
                self.entrance.start()

    def _fill(self):
        v, fix = self.view, self.view.fix
        for part in (self.hero, self.plate, self.measures, self.breakdown):
            part.narrow = self.narrow
        self.hero.set(
            v.total,
            None if v.grade == "-" else v.grade,
            v.caption or None,
            None,
            v.verdict or v.note,
        )
        if fix:
            body_parts = [p for p in (fix.culprit, fix.how, f"Target: {fix.payoff}" if fix.payoff else "") if p]
            price = f"{MINUS}{fix.points:.1f} points" if fix.points > 0 else None
            self.plate.set(
                fix.title,
                price,
                display_name(fix.category),
                "Show me on the timeline" if self.show_me else None,
                [
                    (
                        nx.title,
                        (f"{MINUS}{nx.points:.1f} " if nx.points > 0 else "") + display_name(nx.category),
                    )
                    for nx in v.next_fixes
                ],
                body=" ".join(body_parts) or None,
            )
        else:
            self.plate.set("No major mechanical leaks detected.", None, None, None, [])
        self.measures.set_view(v)
        self.breakdown.set_view(v, self.whose)

    def set_progress(self, p: float):
        for part in (self.hero, self.measures, self.breakdown):
            part.p = p
            part.update()

    def resizeEvent(self, ev):
        self._fit()
        self._wrap_next()
        super().resizeEvent(ev)

    def _wrap_next(self):
        m = self.layout().contentsMargins()
        lw = self.measures.width()
        rest = (
            (self.measures.heightForWidth(lw) if self.measures.isVisibleTo(self) else 0)
            + (math.ceil(self.breakdown.draw(None, lw, open_=False)) if self.breakdown.isVisibleTo(self) else 0)
        )
        plate = math.ceil(self.plate.draw(None, self.plate.width(), wrap=True)) if self.plate.isVisibleTo(self) else 0
        need = m.top() + HEAD_H + 14 + max(self.hero.heightForWidth(self.hero.width()), plate) + 16 + rest + m.bottom()
        wrap = need <= (self.parentWidget() or self).height()
        if wrap != self.plate.wrap:
            self.plate.wrap = wrap
            self.plate.changed()

    def _fit(self):
        narrow = self.window().width() < NARROW
        if narrow == self.narrow:
            return
        self.narrow = narrow
        self.hero.setFixedWidth(214 if narrow else 260)
        self.hero_row.setSpacing(22 if narrow else 28)
        self._fill()

    def paintEvent(self, _ev):
        p = QPainter(self)
        if not theme.TEXTURE:
            p.fillRect(self.rect(), tok("bg"))
        m = self.layout().contentsMargins()
        x, top = m.left(), m.top()
        picker = self.top.childrenRect()
        right = self.top.x() + picker.left() - 16 if picker.isValid() else self.width() - EDGE
        draw_page_head(p, x, top, self.width() - EDGE, self.title, self.sub, right)
