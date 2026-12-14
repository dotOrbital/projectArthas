"""WoW class metadata (talent-tree role mapping and defensive spell lists)."""
from __future__ import annotations

DEFENSIVES: dict[str, list[str]] = {
    "WARRIOR": ["Shield Wall", "Last Stand"],
    "PALADIN": ["Divine Protection", "Divine Shield", "Lay on Hands", "Blessing of Protection"],
    "HUNTER": ["Feign Death", "Deterrence"],
    "ROGUE": ["Evasion", "Vanish", "Cloak of Shadows"],
    "PRIEST": ["Power Word: Shield", "Desperate Prayer"],
    "SHAMAN": ["Shamanistic Rage"],
    "MAGE": ["Ice Block", "Ice Barrier", "Mana Shield"],
    "WARLOCK": ["Death Coil", "Howl of Terror"],
    "DRUID": ["Barkskin", "Frenzied Regeneration", "Survival Instincts"],
}

# Feral Combat is left out: it can tank or do damage, so the guess from spells decides
TREE_ROLE: dict[str, dict[str, str]] = {
    "WARRIOR": {"Arms": "DPS", "Fury": "DPS", "Protection": "TANK"},
    "PALADIN": {"Holy": "HEALER", "Protection": "TANK", "Retribution": "DPS"},
    "PRIEST": {"Discipline": "HEALER", "Holy": "HEALER", "Shadow": "DPS"},
    "SHAMAN": {"Elemental": "DPS", "Enhancement": "DPS", "Restoration": "HEALER"},
    "DRUID": {"Balance": "DPS", "Restoration": "HEALER"},
    "HUNTER": {"Beast Mastery": "DPS", "Marksmanship": "DPS", "Survival": "DPS"},
    "ROGUE": {"Assassination": "DPS", "Combat": "DPS", "Subtlety": "DPS"},
    "MAGE": {"Arcane": "DPS", "Fire": "DPS", "Frost": "DPS"},
    "WARLOCK": {"Affliction": "DPS", "Demonology": "DPS", "Destruction": "DPS"},
}


def talent_role(cls: str | None, talents: list[tuple[str, int]]) -> str | None:
    """Return the role of the talent tree with the most points, or None if unknown/tied."""
    top = sorted(talents, key=lambda t: -t[1])
    if not top or top[0][1] <= 0 or (len(top) > 1 and top[1][1] == top[0][1]):
        return None
    return TREE_ROLE.get(cls or "", {}).get(top[0][0])
