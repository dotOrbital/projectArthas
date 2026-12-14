"""What the Spells page shows, as plain data (no Qt): a player's abilities merged by name, ranked by damage and by
healing, the cooldown that cost you most, the damage abilities the game refused, and the verdict (led by the healing
for a healer, else by the damage)."""
from dataclasses import dataclass, field

from .model.casts import SpellRow, spell_table
from .model.combat import count_hit, hit_table
from .model.usable import across
from .sources.combatlog import is_enemy

REFUSED = 0.25      # refused on more than this share of presses: worth a look
SUMS = ("casts", "failed", "damage", "healing", "overheal", "hits", "crits")
# a miss type's word in the hit table line; others are said as the log names them
MISSED = {"dodge": "dodged", "parry": "parried", "miss": "missed", "block": "blocked", "evade": "evaded",
          "resist": "resisted", "absorb": "absorbed", "deflect": "deflected"}


@dataclass
class Merged(SpellRow):
    note: str | None = None     # where its damage came from, when another row's was folded in


@dataclass
class AbilityRow:
    name: str
    note: str | None
    casts: int
    refused: int
    refused_share: float | None     # of the presses; None: none, or not in the log (only yours are)
    damage: int
    share: float                    # of the damage
    per_min: float | None           # casts per combat minute; None: never cast
    crit: float | None              # of the hits; None: no hits
    healing: int
    overheal_share: float
    auto: int | None = None         # swings or shots, for Melee / Auto Shot / Shoot (they're not cast)
    evidence: list[str] = field(default_factory=list)   # the hit table line, the extra swings line


@dataclass
class SpellsView:
    total_damage: int = 0
    dps: float = 0.0
    total_healing: int = 0
    hps: float = 0.0
    healer: bool = False                                 # scored as a healer: the healing leads
    verdict: str = ""
    fix: tuple[str, str, str] | None = None             # (title, price, caption)
    next_rows: list[tuple[str, str]] = field(default_factory=list)
    damage_rows: list[AbilityRow] = field(default_factory=list)
    healing_rows: list[AbilityRow] = field(default_factory=list)
    buff_rows: list[AbilityRow] = field(default_factory=list)
    all_rows: list[AbilityRow] = field(default_factory=list)
    show: tuple[float, float, str] | None = None         # "Show on the timeline": (start, end, spell)
    refused_most: str | None = None                      # the damage ability refused most, over REFUSED


def _and(names: list[str]) -> str:
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def merge_by_name(rows: list[SpellRow]) -> list[SpellRow]:
    """rows of one name summed; a damage-only "<X> of <Y>" folded into a pressed-only X (Judgement of Command into
    Judgement), noted; first seen first. The rows given are left as they were."""
    by: dict[str, Merged] = {}
    for r in rows:
        m = by.setdefault(r.spell, Merged(r.spell_id, r.spell))
        for k in SUMS:
            setattr(m, k, getattr(m, k) + getattr(r, k))
    pressed = {n for n, m in by.items() if (m.casts or m.failed) and not (m.damage or m.healing)}
    out, folded = [], {}
    for name, m in by.items():
        x, of, _ = name.partition(" of ")
        if of and x in pressed and m.damage and not (m.casts or m.failed or m.healing):
            for k in SUMS:
                setattr(by[x], k, getattr(by[x], k) + getattr(m, k))
            folded.setdefault(x, []).append(name)
        else:
            out.append(m)
    for x, names in folded.items():
        by[x].note = f"damage from {_and(names)}"
    return out


def _casts(n: float) -> str:
    k = round(n)
    return "under one more cast" if k < 1 else f"about {k} more cast{'' if k == 1 else 's'}"


def hit_line(n: int, word: str, speed: float | None, t: dict) -> str:
    """"1,240 swings every 3.4 s · 82% landed: 11% crit, 7% glancing · 5% dodged": landed and the misses of all the
    swings (or shots), crit and glancing of the landed ones (as the Crit column); under half a percent left out"""
    def said(parts, of):
        return ", ".join(f"{c / of:.0%} {w}" for c, w in parts if of and c / of >= 0.005)
    landed = t["landed"]
    on = said([(t["crits"], "crit"), (t["glancing"], "glancing")], landed)
    out = [f"{landed / n:.0%} landed" + (f": {on}" if on else "")]
    if off := said([(c, MISSED.get(k, k)) for k, c in sorted(t["misses"].items(), key=lambda kv: -kv[1])], n):
        out.append(off)
    every = f" every {speed:.1f} s" if speed else ""
    return f"{n:,} {word}{'' if n == 1 else 's'}{every} · " + " · ".join(out)


def auto_tables(rd, guid: str, windows=None, swing_speed: float | None = None,
                shot_speed: float | None = None) -> dict[str, dict]:
    """guid's own swings and shots on enemies, as the rows they're in ("Melee", "Auto Shot", "Shoot"): each its
    count, speed, hit table, word, and (Melee) the extra swings by the spell that gave them"""
    out: dict[str, dict] = {}
    extra: dict[str, int] = {}
    for e in rd.events:
        if e.src != guid or windows is not None and not any(a <= rd.rel(e.ts) <= b for a, b in windows):
            continue
        ev = e.event
        if ev == "SPELL_EXTRA_ATTACKS":
            extra[e.spell_name] = extra.get(e.spell_name, 0) + e.extra_count
        elif ev in ("SWING_DAMAGE", "SWING_MISSED", "RANGE_DAMAGE", "RANGE_MISSED") and is_enemy(e.dst, e.dst_flags):
            melee = ev.startswith("SWING")
            name = "Melee" if melee else e.spell_name
            r = out.setdefault(name, {"word": "swing" if melee else "shot", "table": hit_table(),
                                      "speed": swing_speed if melee else shot_speed})
            count_hit(r["table"], e)
    for r in out.values():
        r["n"] = r["table"]["landed"] + sum(r["table"]["misses"].values())
    if "Melee" in out and extra:
        out["Melee"]["extra"] = extra
    return out


def _evidence(a: dict) -> list[str]:
    out = [hit_line(a["n"], a["word"], a["speed"], a["table"])]
    if extra := a.get("extra"):
        top = sorted(extra.items(), key=lambda kv: -kv[1])
        out.append(f"+{sum(extra.values()):,} extra swings: " + ", ".join(f"{k} {c:,}" for k, c in top))
    return out


def spells_view(rows: list[SpellRow], combat_s: float, cooldowns=None, who: str | None = None,
                where: dict[str, tuple[float, float]] | None = None, role: str = "dps",
                auto: dict[str, dict] | None = None) -> SpellsView:
    """rows: spell_table's; cooldowns: your CooldownRows (name, free, missed, lost), None when not measured;
    who: another player's name (None: you); where: the (start, end) of the fight each cooldown cost most in;
    role: what they're scored as ("healer", "tank", "dps"); auto: auto_tables' (None: no hit table line)"""
    auto = auto or {}
    merged = [r for r in merge_by_name(rows) if r.casts or r.failed or r.damage or r.healing]
    total = sum(r.damage for r in merged)
    minutes = combat_s / 60
    abilities = [AbilityRow(
        name=r.spell, note=r.note, casts=r.casts, refused=r.failed,
        refused_share=r.failed / (r.casts + r.failed) if who is None and r.casts + r.failed else None,
        damage=r.damage, share=r.damage / total if total else 0.0,
        per_min=r.casts / minutes if r.casts and minutes else None, crit=r.crits / r.hits if r.hits else None,
        healing=r.healing, overheal_share=r.overheal_share,
        auto=auto[r.spell]["n"] if r.spell in auto else None,
        evidence=_evidence(auto[r.spell]) if r.spell in auto else []) for r in merged]
    healed = sum(r.healing for r in merged)
    v = SpellsView(total_damage=total, dps=total / combat_s if combat_s else 0.0, total_healing=healed,
                   hps=healed / combat_s if combat_s else 0.0, healer=role == "healer")
    v.all_rows = sorted(abilities, key=lambda r: (r.damage, r.healing, r.casts), reverse=True)
    v.damage_rows = sorted((r for r in abilities if r.damage), key=lambda r: r.damage, reverse=True)
    v.healing_rows = sorted((r for r in abilities if r.healing), key=lambda r: r.healing, reverse=True)
    v.buff_rows = sorted((r for r in abilities if r.casts and not (r.damage or r.healing)), key=lambda r: r.casts,
                         reverse=True)
    # Refused presses are informational only (multi-spell macros normally trigger them and are never penalized).
    known = cooldowns if who is None and cooldowns else []
    cds = sorted((c for c in known if c.lost >= 1), key=lambda c: c.lost, reverse=True)
    fix = cds[0] if cds else None
    if fix:
        chances = across(getattr(fix, "chances", None))
        v.fix = (f"{fix.name} sat ready {fix.free:.0f} s{chances}", f"~{fix.lost:,.0f} damage", _casts(fix.missed))
        if where and fix.name in where:
            v.show = (*where[fix.name], fix.name)
    v.next_rows = [(f"{c.name} sat ready {c.free:.0f} s{across(getattr(c, 'chances', None))}",
                    f"~{c.lost:,.0f} damage") for c in cds[1:2]]
    v.refused_most = None
    v.verdict = _verdict(v, None, fix, "your" if who is None else f"{who}'s")
    return v


def _verdict(v: SpellsView, refused: AbilityRow | None, fix, whose: str) -> str:
    """the top two abilities' share (a healer's healing, else the damage; the other when there's none), then the
    worst refusal and the cooldown to fix"""
    lead = {"damage": v.damage_rows, "healing": v.healing_rows}
    what = next((w for w in (("healing", "damage") if v.healer else ("damage", "healing")) if lead[w]), None)
    if what is None:
        return "No damage or healing logged."
    top = lead[what][:2]
    part, total = (sum(getattr(r, what) for r in rs) for rs in (top, lead[what]))
    out = [f"{_and([r.name for r in top])} did {part / total:.0%} of {whose} {what}."]
    chances = across(getattr(fix, "chances", None))
    bits = ([f"{refused.name} was refused on {refused.refused} of {refused.casts + refused.refused} presses"]
            if refused else []) + ([f"{fix.name} sat ready for {fix.free:.0f} s{chances}"] if fix else [])
    if bits:
        out.append(", and ".join(bits) + ".")
    return " ".join(out)


def build_spells(a, guid: str, scope: str = "all") -> SpellsView:
    """guid's spells in the analysis a, over scope: "all" (the whole run), "boss" or "trash" fights"""
    def kept(f) -> bool:
        return scope == "all" or (f.boss is not None) == (scope == "boss")
    windows = None if scope == "all" else [(f.start - 2, f.end + 2) for f in a.data.fights if kept(f)]
    rows = spell_table(a.data, guid, windows, a.pets.get(guid))
    combat = sum(b - c for c, b in windows) if windows else getattr(a, "combat_time", 0.0) or 0.0
    me = guid == a.data.player_guid
    cds, where = None, None
    role = a.role if me else (a.roster[guid].role or "dps").lower()
    auto = auto_tables(a.data, guid, windows, None, None) if getattr(a.data, "has_combat_log", False) else None
    return spells_view(rows, combat, cds, None if me else a.roster[guid].name, where, role, auto)
