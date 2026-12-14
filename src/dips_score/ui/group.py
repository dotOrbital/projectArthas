"""The Group tab's page, painted from a v1.3.0 GroupView: party placement, priority habit plate, top-3 podium,
per-member role scorecards (Beginner + Intermediate grades, verified strengths, HOW habits), numbers table, and role editor."""
from __future__ import annotations

from PyQt6.QtCore import QPointF, QRectF, Qt, pyqtSignal
from PyQt6.QtGui import QColor, QFont, QPen
from PyQt6.QtWidgets import (
    QAbstractItemView,
    QComboBox,
    QFrame,
    QHBoxLayout,
    QPushButton,
    QScrollArea,
    QVBoxLayout,
    QWidget,
)

from .. import names
from ..debrief import combat_figures, combat_span, fmt_time
from ..group_view import ROLE_WORD, GroupView, PlayerCard, build_group, of_line
from ..model.combat import ordinal
from ..model.roster import CLASS_COLORS, CLASSES, ROLES
from . import assets, theme
from .debrief import NARROW
from .kit import (
    HEAD_H,
    Drawer,
    Fold,
    KeyFigures,
    Part,
    Plate,
    Sheet,
    Tips,
    adv,
    baseline,
    box,
    draw_label_tab,
    draw_tag,
    elide,
    flow,
    font,
    line,
    rule,
    text_at,
    wrapped,
)
from .pages import dim_label, fmt_num, item, run_meta, table
from .theme import tok

PLATE_W = 400
STEP_W, STEP_GAP = 190, 12
STEP_H = {1: 156, 2: 128, 3: 120}
RANK_W, PTS_W, GAP = 80, 112, 24
SOURCE = {
    "you": "your pick",
    "addon": "from the add-on",
    "spells": "from spells cast",
    "talents": "from talents",
    "?": "unknown",
}
STATS = {
    "Damage": ("damage to enemies, pets and shields included", lambda st: st.damage),
    "DPS": ("damage per second of combat", lambda st: st.dps),
    "On bosses": ("damage during boss fights", lambda st: st.boss_damage),
    "Healing": ("effective healing and absorbs", lambda st: st.healing),
    "Overheal": ("share of raw healing wasted on full health", lambda st: st.overheal_share),
    "Taken": ("damage taken", lambda st: st.taken),
    "Deaths": ("times died (Feign Death excluded)", lambda st: st.deaths),
    "Interrupts": ("enemy casts interrupted", lambda st: st.interrupts),
    "Dispels": ("hostile debuffs or buffs dispelled", lambda st: st.dispels),
    "Killing blows": ("killing blows landed", lambda st: st.killing_blows),
    "Pulls": ("packs touched first", lambda st: st.pulls_started),
}


def _sign(p, x: float, y: float, plus: bool, ink, size: float = 10):
    p.save()
    p.setPen(QPen(ink, size / 5))
    m, c = size / 10, size / 2
    p.drawLine(QPointF(x + m, y + c), QPointF(x + size - m, y + c))
    if plus:
        p.drawLine(QPointF(x + c, y + m), QPointF(x + c, y + size - m))
    p.restore()


def _mvp(p, x: float, y: float) -> QRectF:
    f = font(11, 700, num=True, spacing=0.16)
    r = QRectF(x, y, adv(f, "MVP") + 12, 19)
    if p:
        box(p, r, tok("gold"))
        line(p, f, tok("tx"), x + 6, y + 4, 11, "MVP")
    return r


def _mod_head(p, title: str, note: str = "") -> float:
    r = draw_label_tab(p, 0, 0, title)
    if p and note:
        f = font(13)
        text_at(p, f, tok("mu"), r.right() + 14, baseline(f, 0, 25), note)
    return 25 + 12


class Placing(Part):
    """Hero placement figure and summary line."""

    def __init__(self):
        super().__init__()
        self.place, self.of, self.reason = None, "", ""

    def set(self, place: int | None, of: str, reason: str):
        self.place, self.of, self.reason = place, of, reason
        self.changed()

    def draw(self, p, w):
        px, spx = (126, 46) if self.narrow else (150, 56)
        f, sf = font(px, 700, num=True, spacing=-0.02), font(spx, 700, num=True)
        of_f, rf = font(21, 600, num=True, spacing=0.04), font(15)
        num = str(self.place) if self.place else "–"
        sup = ordinal(self.place)[len(num):] if self.place else ""
        tx = adv(f, num) + (2 + adv(sf, sup) if sup else 0) + 22
        tw = max(0.0, min(w - tx, 48 * adv(rf, "0")))
        lh, of = px * 0.82, self.of.upper()
        of_h = wrapped(None, of_f, None, 0, 0, max(0.0, w - tx), 21 * 1.15, of)
        text_h = of_h + (8 + wrapped(None, rf, None, 0, 0, tw, 15 * 1.45, self.reason) if self.reason else 0)
        h = max(lh, text_h)
        if p:
            top = 14 + h - lh
            text_at(p, f, tok("tx" if self.place else "mu"), 0, baseline(f, top, lh), num)
            if sup:
                line(p, sf, tok("tx"), adv(f, num) + 2, top + 8, spx * 0.82, sup)
            ty = 14 + h - text_h
            wrapped(p, of_f, tok("tx"), tx, ty, max(0.0, w - tx), 21 * 1.15, of)
            if self.reason:
                wrapped(p, rf, tok("tx2"), tx, ty + of_h + 8, tw, 15 * 1.45, self.reason)
        return 14 + h


class Podium(Part):
    """Top three party members on flat steps (2nd, 1st, 3rd)."""

    def __init__(self):
        super().__init__()
        self.cards: list[PlayerCard] = []

    def set(self, cards: list[PlayerCard]):
        self.cards = cards
        self.changed()

    def draw(self, p, w):
        y = _mod_head(p, "Podium", "Ordered by role-specific 5-pillar raw score")
        floor = y + STEP_H[1]
        if p:
            steps = [self.cards[k] for k in (1, 0, 2) if k < len(self.cards)]
            for i, c in enumerate(steps):
                self._step(p, QRectF(i * (STEP_W + STEP_GAP), floor - STEP_H[c.rank], STEP_W, STEP_H[c.rank]), c)
            if steps:
                rule(p, 0, floor, len(steps) * (STEP_W + STEP_GAP) - STEP_GAP, tok("tx"))
        return floor + 1

    @staticmethod
    def _step(p, r: QRectF, c: PlayerCard):
        edge, k = (tok("hl"), 3) if c.you else (tok("ln"), 1)
        p.fillRect(r, tok("panel"))
        for e in (
            QRectF(r.x(), r.y(), r.width(), k),
            QRectF(r.x(), r.y(), k, r.height()),
            QRectF(r.right() - k, r.y(), k, r.height()),
        ):
            p.fillRect(e, edge)
        x, y, cw = r.x() + 15, r.y() + 13, r.width() - 30
        line(p, font(34, 700, num=True), tok("tx"), x, y, 34, ordinal(c.rank))
        if c.mvp:
            _mvp(p, r.right() - 13 - _mvp(None, 0, 0).width(), r.y() + 13)
        nf = font(15, 600)
        nw = line(
            p,
            nf,
            tok("tx"),
            x,
            y + 34,
            21,
            elide(nf, c.name, cw - (draw_tag(None, 0, 0, "you") + 8 if c.you else 0)),
        )
        if c.you:
            draw_tag(p, x + nw + 8, y + 34 + 10.5, "you")
        line(p, font(12), tok("mu"), x, y + 34 + 21, 12 * 1.4, c.role)
        gf, sf = font(26, 700, num=True), font(13, 600, num=True)
        base = baseline(gf, r.bottom() - 12 - 26, 26)
        gw = text_at(p, gf, theme.grade_color(c.grade), x, base, c.grade)
        text_at(p, sf, tok("mu"), x + gw + 6, base, f"{c.score:.1f} · Int {c.intermediate_grade}")


class Standings(Tips):
    """Full party cards: rank, class/role, Beginner & Intermediate grades, verified strengths (+), and HOW habits (−)."""

    def __init__(self):
        super().__init__()
        self.cards: list[PlayerCard] = []
        self.parity_pct: float = 0.0

    def set(self, cards: list[PlayerCard], parity_pct: float = 0.0):
        self.cards = cards
        self.parity_pct = parity_pct
        self.setAccessibleName(
            "Party standings: "
            + "; ".join(f"{ordinal(c.rank)} {c.name}, {c.role}, {c.grade} ({c.score:.1f})" for c in cards)
        )
        self.changed()

    def draw(self, p, w):
        note = "Every party member evaluated from the combat log"
        if self.parity_pct > 0:
            note += f" ({self.parity_pct:.0f}% meter parity verified)"
        y = _mod_head(p, "Party scorecards", note)
        tips = []
        for k, c in enumerate(self.cards):
            y += 10 if k else 0
            y += self._card(p, y, w, c, tips)
        if p:
            self.tips = tips
        return y

    def _card(self, p, top, w, c: PlayerCard, tips) -> float:
        x0, y0 = 21, top + 17
        bx = x0 + RANK_W + GAP
        bw = max(120.0, w - 42 - RANK_W - PTS_W - 2 * GAP)
        body = self._body(None, bx, y0, bw, c)
        h = max(body, 40.8 + 6 + 14 + 14 + 18)
        if not p:
            return h + 34
        box(p, QRectF(0, top, w, h + 34), tok("ln"), tok("panel"))
        line(p, font(40, 700, num=True), tok("tx"), x0, y0, 36, ordinal(c.rank))
        if c.mvp:
            _mvp(p, x0, y0 + 36 + 8)
        self._body(p, bx, y0, bw, c)
        right = w - 21
        gf = font(44, 700, num=True)
        sf = font(12, 600, num=True, spacing=0.08)
        inf = font(14, 600, num=True)
        line(p, gf, theme.grade_color(c.grade), right - adv(gf, c.grade), y0, 38, c.grade)
        raw_lbl = f"{c.score:.1f} RAW"
        line(p, sf, tok("mu"), right - adv(sf, raw_lbl), y0 + 38 + 6, 13, raw_lbl)
        int_lbl = f"Int {c.intermediate_grade} ({c.intermediate_score:.0f})"
        base = baseline(inf, y0 + 38 + 6 + 13 + 8, 18)
        iw = text_at(p, inf, tok("tx2"), right - adv(inf, int_lbl), base, int_lbl)
        tips.append((QRectF(right - max(iw, 90), y0, max(iw, 90), 82), c.breakdown))
        return h + 34

    @staticmethod
    def _body(p, x, y, w, c: PlayerCard) -> float:
        nf, rf, f, bf = font(17, 600), font(14), font(14), font(14, 600)
        top = y
        if p:
            nw = line(p, nf, tok("tx"), x, y, 23.8, c.name)
            base = baseline(nf, y, 23.8)
            cx = x + nw + 10
            if c.who:
                sq = QRectF(cx, base - 10, 10, 10)
                p.fillRect(sq, QColor(*(round(v * 255) for v in CLASS_COLORS.get(c.cls, (0.75, 0.75, 0.78)))))
                box(p, sq, tok("tx2"))
                ww = text_at(p, font(14, 500), tok("tx2"), cx + 16, base, c.who)
                cx += 16 + ww + 10
            rw = text_at(p, rf, tok("mu"), cx, base, c.role)
            if c.you:
                draw_tag(p, cx + rw + 10, y + 23.8 / 2, "you")
        y += 23.8 + 3
        y += wrapped(p, f, tok("tx2"), x, y, w, 14 * 1.4, c.reason)
        rows = [(True, s) for s in c.plus] + [(False, s) for s in c.minus]
        if rows:
            y += 10
            if p:
                rule(p, x, y, w, tok("ln"))
            y += 1
            space = adv(f, " ")
            for plus, (name, evidence) in rows:
                label = f"{name}:" if evidence else name
                items = [(label, bf, tok("tx"))] + ([(s, f, tok("tx2")) for s in evidence.split()] if evidence else [])
                rh = flow(p, items, x + 20, y + 5 + 1.4, max(40.0, w - 20), space, 2.8) + 2.8
                if p:
                    _sign(p, x, y + 5 + 5, plus, tok("m-dmg" if plus else "gD"))
                y += 5 + rh + 5
                if p:
                    rule(p, x, y, w, tok("ln"))
                y += 1
        return y - top


class GroupTab(QScrollArea):
    """The Group tab: party scorecards, numbers drawer, and role override drawer."""
    changed = pyqtSignal(str, str, str)
    forget = pyqtSignal()
    show_me = pyqtSignal(float, float)

    def __init__(self):
        super().__init__()
        self.view = GroupView()
        self.narrow = None
        self.page = Sheet()
        self.placing, self.plate = Placing(), Plate("Next habit to climb")
        self.plate.setFixedWidth(PLATE_W)
        self.podium, self.standings = Podium(), Standings()

        roles = QWidget()
        rl = QVBoxLayout(roles)
        rl.setContentsMargins(0, 0, 0, 12)
        head = QHBoxLayout()
        head.addWidget(
            dim_label(
                "Class and role for everyone in the party. Pick a different role to re-evaluate that player under "
                "the Tank, Healer, or DPS rubric."
            ),
            1,
        )
        btn = QPushButton("Forget my picks")
        btn.clicked.connect(self.forget.emit)
        head.addWidget(btn, 0, Qt.AlignmentFlag.AlignTop)
        rl.addLayout(head)
        self.t = table(
            ["", "Player", "Class", "Role", "From", "Damage", "Healing", "Taken", "Deaths", "Interrupts", "Dispels"],
            stretch=1,
        )
        self.t.setSelectionMode(QAbstractItemView.SelectionMode.NoSelection)
        self.t.setVerticalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        rl.addWidget(self.t)
        self.roles_drawer = Drawer("Edit roles", roles)

        numbers = QWidget()
        nl = QVBoxLayout(numbers)
        nl.setContentsMargins(0, 0, 0, 12)
        self.run_line = dim_label()
        nl.addWidget(self.run_line)
        self.numbers = table(["Player", "Role", *STATS], stretch=0)
        self.numbers.setSelectionMode(QAbstractItemView.SelectionMode.NoSelection)
        self.numbers.setVerticalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        for col, (what, _) in enumerate(STATS.values(), 2):
            self.numbers.horizontalHeaderItem(col).setToolTip(what)
        nl.addWidget(self.numbers)
        self.numbers_drawer = Drawer("All the numbers", numbers)

        hero_row = QHBoxLayout()
        hero_row.setContentsMargins(0, 8, 0, 0)
        hero_row.setSpacing(28)
        hero_row.addWidget(self.placing, 1, Qt.AlignmentFlag.AlignTop)
        hero_row.addWidget(self.plate, 0, Qt.AlignmentFlag.AlignTop)
        self.combat = KeyFigures()
        self.others: list[float] = []
        self.span = None

        lay = QVBoxLayout(self.page)
        lay.setContentsMargins(16, 4, 16, 16)
        lay.setSpacing(0)
        lay.addSpacing(HEAD_H)
        lay.addLayout(hero_row)
        lay.addSpacing(16)
        lay.addWidget(self.combat)
        for part in (self.podium, self.standings):
            lay.addSpacing(26)
            lay.addWidget(part)
        lay.addSpacing(26)
        lay.addWidget(Fold(self.numbers_drawer))
        lay.addWidget(Fold(self.roles_drawer, last=True))
        lay.addStretch(1)
        self.setWidget(self.page)
        self.setWidgetResizable(True)
        self.setFrameShape(QFrame.Shape.NoFrame)

    def set_analysis(self, a):
        self._fill_roles(a)
        self._fill_numbers(a)
        if not a:
            self.show_view(GroupView(), "No run selected", "")
            self.span = None
            self.combat.set([])
            return
        self.show_view(build_group(a), names.titled(a.data.run.id, a.data.run.zone), run_meta(a))
        self.span = combat_span(a)
        self.combat.set(combat_figures(self.span, self.others))

    def set_others(self, others: list[float]):
        self.others = others
        self.combat.set(combat_figures(self.span, others))

    def show_view(self, view: GroupView, title: str, sub: str):
        self.view = view
        self.page.title, self.page.sub = title, sub
        you = next((c for c in view.cards if c.you), None)
        reason = view.reason or (
            "Your character is not listed in this party." if view.cards else "No party members found in this run."
        )
        self.placing.set(view.place, of_line(view), reason)
        if view.move_up:
            p_title, p_body = view.move_up
        else:
            p_title = "Top raw score in the party."
            p_body = f"{you.plus[0][0]}: {you.plus[0][1]}" if you and you.plus else None
        self.plate.set(p_title, None, None, None, [], p_body)
        self.plate.setVisible(you is not None)
        self.podium.set(view.podium)
        self.standings.set(view.cards, view.meter_parity_pct)
        self.podium.setVisible(bool(view.podium))
        self.standings.setVisible(bool(view.cards))
        self.roles_drawer.set_count(len(view.cards))
        self.page.update()

    def _fill_roles(self, a):
        self.t.setRowCount(0)
        if not a or not a.summary:
            return
        bold = QFont()
        bold.setBold(True)
        stats = sorted(a.summary.stats.values(), key=lambda st: (not st.player.is_me, -st.damage - st.healing))
        for st in stats:
            p = st.player
            r = self.t.rowCount()
            self.t.insertRow(r)
            color = QColor(*(round(c * 255) for c in CLASS_COLORS.get(p.cls, (0.75, 0.75, 0.78))))
            who = item(p.name + (" (you)" if p.is_me else ""), color)
            if p.is_me:
                who.setFont(bold)
            if ic := assets.icon(assets.class_icon_name(p.cls) or ""):
                who.setIcon(ic)
            self.t.setItem(r, 0, item(assets.ROLE_MARK.get(p.role or "", ""), theme.DIM))
            self.t.setItem(r, 1, who)

            cls_box = QComboBox()
            cls_box.addItem("Unknown", "")
            for c in CLASSES:
                cls_box.addItem(c.title(), c)
                if ic := assets.icon(assets.class_icon_name(c) or ""):
                    cls_box.setItemIcon(cls_box.count() - 1, ic)
            cls_box.setCurrentIndex(max(0, cls_box.findData(p.cls or "")))

            role_box = QComboBox()
            for rl in ROLES:
                role_box.addItem(ROLE_WORD.get(rl, rl), rl)
            role_box.setCurrentIndex(max(0, role_box.findData(p.role or "DPS")))

            def picked(_=0, g=p.guid, cb=cls_box, rb=role_box):
                self.changed.emit(g, cb.currentData(), rb.currentData())

            cls_box.currentIndexChanged.connect(picked)
            role_box.currentIndexChanged.connect(picked)
            self.t.setCellWidget(r, 2, cls_box)
            self.t.setCellWidget(r, 3, role_box)

            src = SOURCE.get(p.cls_from, p.cls_from)
            rsrc = SOURCE.get(p.role_from, p.role_from)
            from_txt = src if src == rsrc else f"class: {src}, role: {rsrc}"
            for col, (txt, right) in enumerate(
                [
                    (from_txt, False),
                    (fmt_num(st.damage), True),
                    (fmt_num(st.healing), True),
                    (fmt_num(st.taken), True),
                    (st.deaths or "", True),
                    (st.interrupts or "", True),
                    (st.dispels or "", True),
                ],
                4,
            ):
                self.t.setItem(r, col, item(txt, theme.DIM if col == 4 else None, align_right=right))
        self.t.resizeRowsToContents()
        hh = self.t.horizontalHeader().height()
        rh = sum(self.t.rowHeight(i) for i in range(self.t.rowCount()))
        self.t.setFixedHeight(hh + rh + 4)

    def _fill_numbers(self, a):
        t = self.numbers
        t.setRowCount(0)
        s = a.summary if a else None
        self.run_line.setText(
            ""
            if not s
            else f"{fmt_time(a.data.duration)} total, {fmt_time(s.combat_time)} in combat · bosses "
            f"{s.bosses_killed}/{s.bosses} · {s.trash_killed} trash killed · {len(a.deaths)} "
            f"death{'s' if len(a.deaths) != 1 else ''}"
            + (f" · {s.wipes} wipe{'s' if s.wipes != 1 else ''}" if s.wipes else "")
        )
        stats = list(s.stats.values()) if s else []
        party_reports = a.party.reports if (a and a.party) else []
        order = [r.player.guid for r in sorted(party_reports, key=lambda r: -r.beginner.raw_score)]
        for st in sorted(stats, key=lambda st: order.index(st.player.guid) if st.player.guid in order else 99):
            p, r = st.player, t.rowCount()
            t.insertRow(r)
            vals = [
                p.name,
                ROLE_WORD.get((p.role or "dps").lower(), "DPS"),
                fmt_num(st.damage),
                f"{st.dps:.0f}",
                fmt_num(st.boss_damage),
                fmt_num(st.healing),
                f"{st.overheal_share:.0%}" if st.healing else "",
                fmt_num(st.taken),
                st.deaths or "",
                st.interrupts or "",
                st.dispels or "",
                st.killing_blows or "",
                st.pulls_started or "",
            ]
            for col, v in enumerate(vals):
                name = (["Player", "Role"] + list(STATS))[col]
                it = item(v, theme.DEATH if name == "Deaths" and v else None, align_right=col >= 2)
                if name in STATS:
                    what, key = STATS[name]
                    mine, tot = key(st), sum(key(o) for o in stats)
                    share = f", {mine / tot:.0%} of party total" if tot and name not in ("DPS", "Overheal") else ""
                    it.setToolTip(
                        f"{p.name} ({name.lower()}: {what})\n"
                        f"{ordinal(1 + sum(key(o) > mine for o in stats))} in the party{share}"
                    )
                t.setItem(r, col, it)
        t.resizeRowsToContents()
        hh = t.horizontalHeader().height()
        rh = sum(t.rowHeight(i) for i in range(t.rowCount()))
        t.setFixedHeight(hh + rh + 4)
        self.numbers_drawer.set_count(len(stats))

    def resizeEvent(self, ev):
        narrow = self.window().width() < NARROW
        if narrow != self.narrow:
            self.narrow = narrow
            self.placing.narrow = narrow
            self.placing.changed()
        super().resizeEvent(ev)
