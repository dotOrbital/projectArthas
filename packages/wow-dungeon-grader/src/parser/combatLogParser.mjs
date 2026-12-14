import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { parseCsv, parseTs } from "./zoneScanner.mjs";

const ALL_CLASS_SIGNATURES = {
  Priest: ["Power Word: Shield", "Flash Heal", "Greater Heal", "Heal", "Renew", "Penance", "Prayer of Healing", "Lesser Heal", "Dispel Magic", "Power Word: Fortitude", "Shadowform", "Mind Blast"],
  Paladin: ["Holy Light", "Flash of Light", "Holy Shock", "Cleanse", "Purify", "Lay on Hands", "Blessing of Wisdom", "Blessing of Kings", "Seal of Command", "Crusader Strike", "Holy Strike", "Divine Storm", "Judgement", "Consecration", "Hammer of Justice", "Exorcism", "Retribution Aura", "Devotion Aura"],
  Druid: ["Healing Touch", "Regrowth", "Rejuvenation", "Swiftmend", "Tranquility", "Abolish Poison", "Remove Curse", "Mark of the Wild", "Shred", "Wrath", "Starfire", "Moonfire", "Bear Form", "Dire Bear Form", "Cat Form", "Maul", "Swipe"],
  Shaman: ["Chain Heal", "Healing Wave", "Lesser Healing Wave", "Riptide", "Healing Stream Totem", "Cure Poison", "Cure Disease", "Disease Cleansing Totem", "Poison Cleansing Totem", "Lightning Bolt", "Chain Lightning", "Stormstrike", "Mana Spring Totem", "Grace of Air Totem", "Windfury Totem"],
  Warrior: ["Heroic Strike", "Shield Slam", "Bloodthirst", "Mortal Strike", "Whirlwind", "Execute", "Sunder Armor", "Revenge", "Shield Bash", "Taunt", "Shield Block", "Battle Shout", "Battle Stance", "Defensive Stance", "Berserker Stance", "Cleave", "Thunder Clap"],
  Rogue: ["Sinister Strike", "Eviscerate", "Backstab", "Kick", "Slice and Dice", "Blade Flurry", "Adrenaline Rush", "Gouge", "Kidney Shot", "Stealth"],
  Warlock: ["Shadow Bolt", "Corruption", "Curse of Agony", "Life Tap", "Drain Life", "Immolate", "Fear", "Incinerate", "Demon Armor"],
  Mage: ["Frostbolt", "Fireball", "Arcane Missiles", "Blizzard", "Polymorph", "Counterspell", "Cone of Cold", "Flamestrike", "Arcane Intellect", "Frost Armor"],
  Hunter: ["Aimed Shot", "Multi-Shot", "Arcane Shot", "Auto Shot", "Serpent Sting", "Feign Death", "Explosive Shot", "Steady Shot", "Trueshot Aura", "Aspect of the Hawk", "Hunter's Mark"],
};

const ALL_HEAL_SPELLS = new Set([
  "Chain Heal", "Healing Wave", "Lesser Healing Wave", "Riptide", "Healing Stream Totem", "Healing Stream",
  "Flash Heal", "Greater Heal", "Heal", "Lesser Heal", "Renew", "Penance", "Prayer of Healing", "Power Word: Shield", "Binding Heal",
  "Holy Light", "Flash of Light", "Holy Shock", "Lay on Hands",
  "Healing Touch", "Regrowth", "Rejuvenation", "Swiftmend", "Tranquility", "Lifebloom", "Wild Growth",
]);

const OFFENSIVE_SPELLS = new Set([
  "Lightning Bolt", "Chain Lightning", "Flame Shock", "Earth Shock", "Magma Totem", "Fire Nova", "Searing Totem",
  "Smite", "Holy Fire", "Mind Blast", "Shadow Word: Pain", "Mind Flay", "Devouring Plague",
  "Wrath", "Starfire", "Moonfire", "Insect Swarm", "Hurricane",
  "Judgement", "Consecration", "Exorcism", "Hammer of Wrath", "Holy Wrath", "Holy Strike",
]);

const MAJOR_CDS = new Set([
  "Inner Focus", "Power Infusion", "Pain Suppression", "Divine Hymn", "Berserking",
  "Nature's Swiftness", "Mana Tide Totem", "Elemental Mastery", "Lightning Mastery",
  "Divine Favor", "Divine Illumination", "Avenging Wrath", "Innervate", "Tranquility",
]);

const STOP_CC_SPELLS = new Set([
  "Hammer of Justice", "Repentance", "Turn Evil", "Kick", "Gouge", "Kidney Shot", "Blind",
  "Counterspell", "Polymorph", "Frost Nova", "Earth Shock", "Shield Bash", "Pummel", "Intimidating Shout", "Concussion Blow",
  "Death Coil", "Fear", "Howl of Terror", "Psychic Scream", "Silence", "Bash", "Cyclone", "Scatter Shot", "Freezing Trap",
]);

const DEFENSIVE_SPELLS = new Set([
  "Divine Shield", "Divine Protection", "Blessing of Protection", "Lay on Hands", "Flash of Light", "Holy Light",
  "Ice Block", "Evasion", "Vanish", "Cloak of Shadows", "Shield Wall", "Last Stand", "Barkskin", "Healthstone",
  "Healing Potion", "Major Healing Potion", "Superior Healing Potion", "Greater Healing Potion", "Lesser Healing Potion",
  "Lifegiving Gem", "Whipper Root Tuber", "Dispersion",
]);

const OFFENSIVE_DPS_CDS = new Set([
  "Avenging Wrath", "Divine Favor", "Berserking", "Blood Fury", "Adrenaline Rush", "Blade Flurry",
  "Death Wish", "Recklessness", "Rapid Fire", "Bestial Wrath", "Arcane Power", "Combustion", "Icy Veins",
  "Elemental Mastery", "Lightning Mastery", "Power Infusion",
]);

const BUFF_UTILITY_SPELLS = new Set([
  "Blessing of Might", "Blessing of Wisdom", "Blessing of Kings", "Blessing of Salvation", "Blessing of Sanctuary",
  "Blessing of Freedom", "Blessing of Protection", "Blessing of Sacrifice", "Greater Blessing of Might",
  "Greater Blessing of Wisdom", "Greater Blessing of Kings", "Greater Blessing of Salvation",
  "Cleanse", "Purify", "Devotion Aura", "Retribution Aura", "Sanctity Aura", "Concentration Aura", "Fire Resistance Aura",
  "Power Word: Fortitude", "Mark of the Wild", "Arcane Intellect", "Battle Shout",
]);

// Disjoint Tank Buckets (F10: no overlap between active self-mitigation, debuff shouts, and armor sunders)
const TANK_ACTIVE_MIT_SPELLS = new Set([
  "Shield Block", "Disarm", "Spell Reflection", "Holy Shield", "Barkskin", "Frenzied Regeneration", "Stoneskin Totem",
]);
const TANK_DEBUFF_SHOUT_SPELLS = new Set([
  "Demoralizing Shout", "Thunder Clap", "Battle Shout", "Commanding Shout", "Demoralizing Roar",
]);
const TANK_SUNDER_SPELLS = new Set([
  "Sunder Armor", "Devastate", "Faerie Fire (Feral)",
]);
const TANK_TAUNT_SPELLS = new Set([
  "Taunt", "Mocking Blow", "Challenging Shout", "Growl", "Challenging Roar", "Righteous Defense",
]);
const TANK_MAJOR_CDS = new Set([
  "Shield Wall", "Last Stand", "Lifegiving Gem", "Divine Shield", "Lay on Hands", "Ardent Defender",
  "Survival Instincts", "Barkskin", "Healing Potion", "Major Healing Potion", "Superior Healing Potion",
  "Greater Healing Potion", "Healthstone",
]);

// 3-Bucket Damage-Taken Taxonomy (Pillar 3)
const FRONTAL_CLEAVE_RE = /^(Cleave|Swipe|Thrash|Flame Breath|Frost Breath|Cone of Cold|Backhand|Shockwave|Head Crack|Strike)$/i;
const AVOIDABLE_HAZARD_RE = /^(Lava|Fire|Slime|Falling|Flamestrike|Rain of Fire|Blizzard|Hellfire|Bomb|Throw Dynamite|Goblin Sapper|Flame Buffet|Conflagration|Magma Spit| Magma Blast|Void Zone|Fireball Volley)$/i;

// Capability-gated dispel map & physical/undispellable exclusion
const CLASS_DISPEL_SCHOOLS = {
  Paladin: new Set(["Magic", "Poison", "Disease"]),
  Priest: new Set(["Magic", "Disease"]),
  Shaman: new Set(["Poison", "Disease"]),
  Druid: new Set(["Poison", "Curse"]),
  Mage: new Set(["Curse"]),
};

const PHYSICAL_OR_UNDISPELLABLE_RE = /^(Rend|Hamstring|Dire Growl|Disarm|Backhand|Sunder Armor|Hooked Net|Net|Dazed|Skull Crack|Expose Weakness|Pierce Armor|Gouge|Kidney Shot|Knockdown|Mortal Strike|Deep Wounds|Gushing Wound|Thrash|Tendon Rip|Shield Bash|Kick|Pummel|Charge Stun|Intercept Stun|Intimidating Shout|Fist of Ragnaros)$/i;

const CLUTCH_WIPE_SAVES_BY_CLASS = {
  Paladin: [
    { name: "Lay on Hands", cdSec: 3600, target: "ally_or_self" },
    { name: "Blessing of Protection", cdSec: 300, target: "ally_or_self" },
    { name: "Divine Shield", cdSec: 300, target: "self" },
  ],
  Warrior: [
    { name: "Shield Wall", cdSec: 1800, target: "self" },
    { name: "Last Stand", cdSec: 480, target: "self" },
    { name: "Healing Potion", cdSec: 120, target: "self" },
  ],
  Shaman: [
    { name: "Nature's Swiftness", cdSec: 180, target: "ally_or_self" },
    { name: "Restore Mana", cdSec: 120, target: "self" },
  ],
  Priest: [
    { name: "Power Word: Shield", cdSec: 15, target: "ally_or_self" },
    { name: "Restore Mana", cdSec: 120, target: "self" },
  ],
  Druid: [
    { name: "Nature's Swiftness", cdSec: 180, target: "ally_or_self" },
    { name: "Innervate", cdSec: 360, target: "ally_or_self" },
  ],
};

function classifyDebuffType(spellName, schoolHex) {
  if (PHYSICAL_OR_UNDISPELLABLE_RE.test(spellName)) return "Physical";
  const school = parseInt(schoolHex || "0", 16);
  if (/Poison|Venom|Sting/i.test(spellName)) return "Poison";
  if (/Disease|Plague|Fever|Infected|Cadaver|Decay/i.test(spellName)) return "Disease";
  if (/Curse|Hex of/i.test(spellName)) return "Curse";
  if (school === 0x1) return "Physical";
  return "Magic";
}

function fmtRel(ms) {
  const totSec = Math.max(0, ms / 1000);
  const m = Math.floor(totSec / 60);
  const s = (totSec - m * 60).toFixed(1).padStart(4, "0");
  return `${String(m).padStart(2, "0")}:${s}`;
}

function isPartyFlag(hexStr) {
  const n = parseInt(hexStr, 16);
  return ((n & 0x400) !== 0) && ((n & 0x3) !== 0);
}

function isPartyPetOrGuardianFlag(hexStr) {
  const n = parseInt(hexStr, 16);
  return ((n & 0x3000) !== 0) && ((n & 0x3) !== 0);
}

function isHostileCreature(guid, flagsHex) {
  if (!guid || (!guid.startsWith("Creature-") && !guid.startsWith("Vehicle-"))) return false;
  if (!flagsHex) return true;
  const n = parseInt(flagsHex, 16);
  return (n & 0x3) === 0; // not affiliated with party/raid
}

function detectClass(castsMap) {
  let bestClass = "Unknown";
  let bestScore = 0;
  for (const [cls, sigs] of Object.entries(ALL_CLASS_SIGNATURES)) {
    let score = 0;
    for (const s of sigs) score += castsMap.get(s) || 0;
    if (score > bestScore) {
      bestScore = score;
      bestClass = cls;
    }
  }
  return bestClass;
}

function isManaConsumable(sname) {
  return /^(Restore Mana|Wildvine Potion|Mana Potion|Dark Rune|Demonic Rune)$/i.test(sname);
}

function isHealConsumable(sname) {
  return /Healing Potion|Healthstone|Lifegiving Gem|Whipper Root/i.test(sname);
}

/**
 * Parses a single dungeon run segment from a WoWCombatLog.txt into zero-leak,
 * role-extensible 5-player telemetry (v1.3.0).
 */
export async function readLogLines(logPath, lineStart = 1, lineEnd = Infinity) {
  const rl = readline.createInterface({
    input: fs.createReadStream(logPath, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });
  const out = [];
  let ln = 0;
  for await (const line of rl) {
    ln++;
    if (ln < lineStart) continue;
    if (ln > lineEnd) break;
    out.push({ ln, line });
  }
  return out;
}

export async function parseDungeonRun(logPath, options = {}) {
  const lineStart = options.lineStart ?? 1;
  const lineEnd = options.lineEnd ?? Infinity;
  const zoneName = options.zoneName || "Dungeon Run";

  const preloaded = Array.isArray(options.preloadedLines) ? options.preloadedLines : null;
  const rl = preloaded
    ? null
    : readline.createInterface({
        input: fs.createReadStream(logPath, { encoding: "utf8" }),
        crlfDelay: Infinity,
      });

  let ln = 0;
  let firstTs = 0;
  let lastTs = 0;
  let aclDetected = false;
  let rawHostileDmgFromParty = 0;

  const players = new Map();
  const petOwnerMap = new Map(); // pet/totem GUID -> owner Player GUID
  const petNameMap = new Map();  // pet/totem GUID -> pet display name
  const events = [];
  const encounters = [];

  function ensurePlayer(guid, name, flags) {
    if (!guid || !guid.startsWith("Player-") || !isPartyFlag(flags)) return null;
    if (!players.has(guid)) {
      const cleanName = (name || guid).replace(/^"|"$/g, "");
      const flagInt = parseInt(flags, 16);
      players.set(guid, {
        guid,
        name: cleanName,
        shortName: cleanName.split("-")[0],
        isLogger: (flagInt & 0x1) !== 0,
        meleeTaken: 0,
        dmgTaken: 0,
        envDmgTaken: 0,
        dmgDone: 0,
        petDmgDone: 0,
        shieldDmgDone: 0,
        effHeal: 0,
        selfHealEff: 0,
        ohGiven: 0,
        absorbGiven: 0,
        interrupts: 0,
        dispels: 0,
        deaths: 0,
        feignDeaths: 0,
        maxHp: 0,
        maxMana: 0,
        powerType: null,
        spellPower: 0,
        ilvl: 0,
        casts: new Map(),
        selfHealsBySpell: new Map(),
      });
    }
    return players.get(guid);
  }

  function resolvePetOwner(petGuid, petName, petFlags, aclOwnerGuid) {
    if (!petGuid || petGuid.startsWith("Player-")) return null;
    if (aclOwnerGuid && aclOwnerGuid.startsWith("Player-") && players.has(aclOwnerGuid)) {
      petOwnerMap.set(petGuid, aclOwnerGuid);
      if (petName) petNameMap.set(petGuid, petName.replace(/^"|"$/g, ""));
      return players.get(aclOwnerGuid);
    }
    if (petOwnerMap.has(petGuid)) {
      return players.get(petOwnerMap.get(petGuid)) || null;
    }
    if (isPartyPetOrGuardianFlag(petFlags)) {
      // Fallback if ACL ownerGUID was omitted: assign to Hunter/Warlock/Shaman in party later if unambiguous
      const cleanPet = (petName || "Pet").replace(/^"|"$/g, "");
      petNameMap.set(petGuid, cleanPet);
      if (/Totem/i.test(cleanPet)) {
        const sham = [...players.values()].find((p) => detectClass(p.casts) === "Shaman");
        if (sham) { petOwnerMap.set(petGuid, sham.guid); return sham; }
      }
      const hunterOrLock = [...players.values()].find((p) => ["Hunter", "Warlock"].includes(detectClass(p.casts)));
      if (hunterOrLock) { petOwnerMap.set(petGuid, hunterOrLock.guid); return hunterOrLock; }
    }
    return null;
  }

  const lineIter = preloaded
    ? (async function* () {
        for (const item of preloaded) yield item;
      })()
    : (async function* () {
        let idx = 0;
        for await (const rawLine of rl) {
          idx++;
          if (idx < lineStart) continue;
          if (idx > lineEnd) break;
          yield { ln: idx, line: rawLine };
        }
      })();

  for await (const { ln: curLn, line } of lineIter) {
    ln = curLn;

    const sep = line.indexOf("  ");
    if (sep < 0) continue;
    const ts = parseTs(line.slice(0, sep));
    if (!ts) continue;
    const cols = parseCsv(line.slice(sep + 2));
    const ev = cols[0];

    if (ev === "ENCOUNTER_START") {
      encounters.push({
        id: cols[1],
        name: (cols[2] || "Boss").replace(/^"|"$/g, ""),
        startTs: ts,
        endTs: null,
        success: null,
        durationSec: null,
      });
      continue;
    }
    if (ev === "ENCOUNTER_END") {
      const enc = [...encounters].reverse().find((e) => e.id === cols[1] && e.endTs === null);
      if (enc) {
        enc.endTs = ts;
        enc.success = cols[5] === "1";
        enc.durationSec = +(Number(cols[6]) / 1000).toFixed(1);
      }
      continue;
    }

    const srcG = cols[1], srcN = cols[2], srcF = cols[3];
    const dstG = cols[5], dstN = cols[6], dstF = cols[7];
    const srcP = ensurePlayer(srcG, srcN, srcF);
    const dstP = ensurePlayer(dstG, dstN, dstF);
    if (!firstTs && (srcP || dstP)) firstTs = ts;
    if (srcP || dstP) lastTs = ts;

    if (ev === "SPELL_SUMMON" && srcP && dstG) {
      petOwnerMap.set(dstG, srcP.guid);
      petNameMap.set(dstG, (dstN || "Guardian").replace(/^"|"$/g, ""));
      continue;
    }

    if (ev === "SPELL_CAST_SUCCESS" && srcP) {
      const sid = Number(cols[9]), sname = (cols[10] || "").replace(/^"|"$/g, "");
      srcP.casts.set(sname, (srcP.casts.get(sname) || 0) + 1);
      if (cols.length >= 31) {
        aclDetected = true;
        const hp = Number(cols[14]), mhp = Number(cols[15]), sp = Number(cols[17]);
        const pt = Number(cols[22]), pw = Number(cols[23]), mpw = Number(cols[24]), cost = Number(cols[25]);
        const px = Number(cols[26]), py = Number(cols[27]), ilvl = Number(cols[30]);
        if (mhp > srcP.maxHp) srcP.maxHp = mhp;
        if (pt === 0 && mpw > srcP.maxMana) srcP.maxMana = mpw;
        if (srcP.powerType === null) srcP.powerType = pt;
        if (sp > srcP.spellPower) srcP.spellPower = sp;
        if (ilvl > srcP.ilvl) srcP.ilvl = ilvl;
        events.push({ ln, ts, ev, srcG, dstG, sid, sname, hp, mhp, pt, pw, mpw, cost, px, py });
      } else {
        events.push({ ln, ts, ev, srcG, dstG, sid, sname, cost: 0 });
      }
    } else if (ev === "SPELL_CAST_START" && srcP) {
      events.push({ ln, ts, ev, srcG, dstG, sid: Number(cols[9]), sname: (cols[10] || "").replace(/^"|"$/g, "") });
    } else if ((ev === "SPELL_HEAL" || ev === "SPELL_PERIODIC_HEAL") && srcP && dstP && cols.length >= 35) {
      aclDetected = true;
      const sid = Number(cols[9]), sname = (cols[10] || "").replace(/^"|"$/g, "");
      const hp = Number(cols[14]), mhp = Number(cols[15]), px = Number(cols[26]), py = Number(cols[27]);
      const amt = Number(cols[31]) || 0, oh = Number(cols[33]) || 0, crit = cols[35] === "1";
      const eff = Math.max(0, amt - oh);
      srcP.effHeal += eff;
      srcP.ohGiven += oh;
      if (srcG === dstG) {
        srcP.selfHealEff += eff;
        srcP.selfHealsBySpell.set(sname, (srcP.selfHealsBySpell.get(sname) || 0) + eff);
      }
      if (isHealConsumable(sname)) {
        srcP.casts.set(sname, (srcP.casts.get(sname) || 0) + 1);
      }
      if (mhp > dstP.maxHp) dstP.maxHp = mhp;
      events.push({ ln, ts, ev, srcG, dstG, sid, sname, hp, mhp, px, py, amt, eff, oh, crit });
    } else if (ev === "SPELL_ABSORBED") {
      let shieldCasterG = null, sid = 0, sname = "", amt = 0;
      if (cols.length >= 20 && cols[12] && cols[12].startsWith("Player-")) {
        shieldCasterG = cols[12]; sid = Number(cols[16]); sname = (cols[17] || "").replace(/^"|"$/g, ""); amt = Number(cols[19]) || 0;
      } else if (cols.length >= 17 && cols[9] && cols[9].startsWith("Player-")) {
        shieldCasterG = cols[9]; sid = Number(cols[13]); sname = (cols[14] || "").replace(/^"|"$/g, ""); amt = Number(cols[16]) || 0;
      }
      if (shieldCasterG && players.has(shieldCasterG) && amt > 0) {
        players.get(shieldCasterG).absorbGiven += amt;
        events.push({ ln, ts, ev, srcG: shieldCasterG, dstG, sid, sname, amt });
      }
    } else if (ev === "ENVIRONMENTAL_DAMAGE" && dstP && cols.length >= 30) {
      // Zero-leak ENVIRONMENTAL_DAMAGE (Lava, Fire, Falling)
      const hp = Number(cols[11]), mhp = Number(cols[12]), px = Number(cols[23]), py = Number(cols[24]);
      const envType = (cols[28] || "Environment").replace(/^"|"$/g, "");
      const amt = Number(cols[29]) || 0;
      dstP.dmgTaken += amt;
      dstP.envDmgTaken += amt;
      if (mhp > dstP.maxHp) dstP.maxHp = mhp;
      events.push({ ln, ts, ev, srcG: "Environment", srcN: "Environment", dstG, hp, mhp, px, py, amt, ok: 0, sname: envType });
    } else if (ev === "SWING_DAMAGE" && isHostileCreature(srcG, srcF) && dstP) {
      dstP.meleeTaken++;
      const amt = Number(cols[28]) || 0;
      dstP.dmgTaken += amt;
      events.push({ ln, ts, ev, srcG, srcN: (srcN || "").replace(/^"|"$/g, ""), dstG, amt, sname: "Melee" });
    } else if (ev === "SWING_DAMAGE_LANDED" && isHostileCreature(srcG, srcF) && dstP && cols.length >= 29) {
      const hp = Number(cols[11]), mhp = Number(cols[12]), px = Number(cols[23]), py = Number(cols[24]);
      const amt = Number(cols[28]) || 0, ok = Number(cols[30]) || 0;
      if (mhp > dstP.maxHp) dstP.maxHp = mhp;
      events.push({ ln, ts, ev, srcG, srcN: (srcN || "").replace(/^"|"$/g, ""), dstG, hp, mhp, px, py, amt, ok, sname: "Melee" });
    } else if ((ev === "SPELL_DAMAGE" || ev === "SPELL_PERIODIC_DAMAGE" || ev === "RANGE_DAMAGE") && isHostileCreature(srcG, srcF) && dstP && cols.length >= 34) {
      const sid = Number(cols[9]), sname = (cols[10] || "").replace(/^"|"$/g, "");
      const hp = Number(cols[14]), mhp = Number(cols[15]), px = Number(cols[26]), py = Number(cols[27]);
      const amt = Number(cols[31]) || 0, ok = Number(cols[33]) || 0;
      dstP.dmgTaken += amt;
      if (mhp > dstP.maxHp) dstP.maxHp = mhp;
      events.push({ ln, ts, ev, srcG, srcN: (srcN || "").replace(/^"|"$/g, ""), dstG, sid, sname, school: cols[11], hp, mhp, px, py, amt, ok });
    } else if ((ev === "SWING_DAMAGE" || ev === "SPELL_DAMAGE" || ev === "SPELL_PERIODIC_DAMAGE" || ev === "RANGE_DAMAGE" || ev === "DAMAGE_SHIELD") && isHostileCreature(dstG, dstF)) {
      const amt = ev === "SWING_DAMAGE" ? (Number(cols[28]) || 0) : (Number(cols[31]) || 0);
      const aclOwner = ev === "SWING_DAMAGE" ? cols[10] : cols[13];
      if (srcP) {
        srcP.dmgDone += amt;
        if (ev === "DAMAGE_SHIELD") srcP.shieldDmgDone += amt;
        rawHostileDmgFromParty += amt;
        const abilityName = ev === "SWING_DAMAGE" ? "Melee" : (cols[10] || "Spell").replace(/^"|"$/g, "");
        events.push({ ln, ts, ev: "PLAYER_DMG", srcG: srcP.guid, dstG, amt, sname: abilityName, isShield: ev === "DAMAGE_SHIELD" });
      } else {
        const ownerP = resolvePetOwner(srcG, srcN, srcF, aclOwner);
        if (ownerP) {
          ownerP.dmgDone += amt;
          ownerP.petDmgDone += amt;
          rawHostileDmgFromParty += amt;
          const pName = petNameMap.get(srcG) || (srcN || "Pet").replace(/^"|"$/g, "");
          const subSpell = ev === "SWING_DAMAGE" ? "Melee" : (cols[10] || "Attack").replace(/^"|"$/g, "");
          events.push({ ln, ts, ev: "PLAYER_DMG", srcG: ownerP.guid, dstG, amt, sname: `Pet: ${pName} (${subSpell})`, isPet: true });
        } else if (isPartyPetOrGuardianFlag(srcF)) {
          rawHostileDmgFromParty += amt;
        }
      }
    } else if (ev === "SPELL_INTERRUPT" && srcP) {
      srcP.interrupts++;
      events.push({ ln, ts, ev, srcG, dstG, sid: Number(cols[9]), sname: (cols[10] || "").replace(/^"|"$/g, ""), extraName: cols[13] });
    } else if (ev === "SPELL_DISPEL" && srcP) {
      srcP.dispels++;
      events.push({ ln, ts, ev, srcG, dstG, sid: Number(cols[9]), sname: (cols[10] || "").replace(/^"|"$/g, ""), extraName: (cols[13] || "").replace(/^"|"$/g, "") });
    } else if ((ev === "SPELL_AURA_APPLIED" || ev === "SPELL_AURA_REMOVED") && dstP) {
      events.push({
        ln, ts, ev, srcG, srcN: (srcN || "").replace(/^"|"$/g, ""), dstG,
        sid: Number(cols[9]), sname: (cols[10] || "").replace(/^"|"$/g, ""),
        school: cols[11], auraType: cols[12],
      });
    } else if ((ev === "SPELL_ENERGIZE" || ev === "SPELL_PERIODIC_ENERGIZE") && dstP && cols.length >= 34) {
      events.push({ ln, ts, ev, srcG, dstG, sid: Number(cols[9]), sname: (cols[10] || "").replace(/^"|"$/g, ""), pw: Number(cols[23]), mpw: Number(cols[24]), amt: Number(cols[31]) });
    } else if (ev === "UNIT_DIED" && dstP) {
      // Hardening F1: Check unconsciousOnDeath (cols[9] === "1") for Hunter Feign Death
      const isFeignDeath = cols[9] === "1";
      if (isFeignDeath) {
        dstP.feignDeaths++;
      } else {
        dstP.deaths++;
        events.push({ ln, ts, ev, dstG, dstN: (dstN || "").replace(/^"|"$/g, "") });
      }
    }
  }

  const partyList = [...players.values()];
  if (partyList.length === 0) {
    throw new Error(`No party player events found in ${logPath} (lines ${lineStart}..${lineEnd})`);
  }

  const healer = options.healerGuid
    ? partyList.find((p) => p.guid === options.healerGuid) || partyList[0]
    : options.healerName
      ? partyList.find((p) => p.shortName.toLowerCase() === options.healerName.toLowerCase() || p.name.toLowerCase() === options.healerName.toLowerCase()) || partyList[0]
      : [...partyList].sort((a, b) => (b.effHeal + b.absorbGiven) - (a.effHeal + a.absorbGiven))[0];
  const nonHealers = partyList.filter((p) => p.guid !== healer.guid);
  const tank = options.tankGuid
    ? nonHealers.find((p) => p.guid === options.tankGuid) || partyList.find((p) => p.guid === options.tankGuid) || nonHealers[0] || partyList[0]
    : options.tankName
      ? nonHealers.find((p) => p.shortName.toLowerCase() === options.tankName.toLowerCase() || p.name.toLowerCase() === options.tankName.toLowerCase()) || nonHealers[0] || partyList[0]
      : [...nonHealers].sort((a, b) => b.meleeTaken - a.meleeTaken)[0] || partyList[0];
  const hGuid = healer.guid;
  const tGuid = tank.guid;
  const healerClass = detectClass(healer.casts);

  // Pull segmentation (5.5s combat gap)
  const pulls = [];
  let curPull = null;
  for (const e of events) {
    const isCombat = e.ev === "SWING_DAMAGE" || e.ev === "SWING_DAMAGE_LANDED" || e.ev === "SPELL_DAMAGE" || e.ev === "SPELL_PERIODIC_DAMAGE" || e.ev === "RANGE_DAMAGE" || e.ev === "ENVIRONMENTAL_DAMAGE" || e.ev === "PLAYER_DMG";
    if (isCombat) {
      if (!curPull || e.ts - curPull.endTs > 5500) {
        curPull = { id: pulls.length + 1, startTs: e.ts, endTs: e.ts, bossName: null };
        pulls.push(curPull);
      } else {
        curPull.endTs = e.ts;
      }
    }
  }
  for (const enc of encounters) {
    const p = pulls.find((pl) => enc.startTs >= pl.startTs - 5000 && enc.startTs <= pl.endTs + 5000);
    if (p) p.bossName = p.bossName ? `${p.bossName} + ${enc.name}` : enc.name;
  }
  const findPull = (ts) => pulls.find((pl) => ts >= pl.startTs - 2000 && ts <= pl.endTs + 3000) || null;

  // Hardening #2: Compute per-player dead/corpse-run intervals [diedTs, firstActionAfterRezTs]
  const deadIntervalsByGuid = new Map();
  for (const p of partyList) deadIntervalsByGuid.set(p.guid, []);
  const openDeathTs = new Map();
  for (const e of events) {
    if (e.ev === "UNIT_DIED" && players.has(e.dstG)) {
      openDeathTs.set(e.dstG, e.ts);
    } else if (e.srcG && openDeathTs.has(e.srcG) && (e.ev === "SPELL_CAST_SUCCESS" || e.ev === "PLAYER_DMG" || e.ev === "SPELL_HEAL")) {
      if (e.ts > openDeathTs.get(e.srcG) + 2000 && !e.isPet && !e.isShield) {
        deadIntervalsByGuid.get(e.srcG).push([openDeathTs.get(e.srcG), e.ts]);
        openDeathTs.delete(e.srcG);
      }
    }
  }
  for (const [g, dTs] of openDeathTs.entries()) {
    deadIntervalsByGuid.get(g).push([dTs, lastTs]);
  }
  const isPlayerDeadAt = (guid, ts) => {
    const list = deadIntervalsByGuid.get(guid) || [];
    return list.some(([s, e]) => ts >= s && ts <= e);
  };

  // Pillar 2: Death audits with Causal Wipe-Chain & Counterfactual Carry Detection
  const rawDeaths = events.filter((e) => e.ev === "UNIT_DIED");
  const deathAudits = [];
  const firstCriticalDeathByPull = new Map(); // pullId -> { ts, victim, role }

  for (const d of rawDeaths) {
    const victim = players.get(d.dstG);
    const pull = findPull(d.ts);
    const pullKey = pull ? pull.id : `ts_${d.ts}`;
    const vRole = d.dstG === tGuid ? "Tank" : (d.dstG === hGuid ? "Healer" : "DPS");

    const priorCrit = firstCriticalDeathByPull.get(pullKey) || null;
    const isCascadeWipe = Boolean(priorCrit && d.ts > priorCrit.ts);
    if (!priorCrit && (vRole === "Tank" || vRole === "Healer")) {
      firstCriticalDeathByPull.set(pullKey, { ts: d.ts, victim: victim.shortName, role: vRole });
    }

    const win = events.filter((e) => e.ts >= d.ts - 8500 && e.ts <= d.ts + 500);
    const dmgToVictim = win.filter((e) => e.dstG === d.dstG && (e.ev === "SWING_DAMAGE_LANDED" || e.ev === "SPELL_DAMAGE" || e.ev === "SPELL_PERIODIC_DAMAGE" || e.ev === "RANGE_DAMAGE" || e.ev === "ENVIRONMENTAL_DAMAGE") && e.ts <= d.ts);
    const envDmgInDeath = dmgToVictim.filter((e) => e.ev === "ENVIRONMENTAL_DAMAGE").reduce((s, e) => s + e.amt, 0);
    const envTypesInDeath = [...new Set(dmgToVictim.filter((e) => e.ev === "ENVIRONMENTAL_DAMAGE").map((e) => e.sname))];
    const dmg1500 = dmgToVictim.filter((e) => e.ts >= d.ts - 1500).reduce((s, e) => s + e.amt, 0);
    const dmgTotal = dmgToVictim.reduce((s, e) => s + e.amt, 0);
    const spanSec = dmgToVictim.length ? +((d.ts - dmgToVictim[0].ts) / 1000).toFixed(2) : 0;
    const hHealsOnVictim = win.filter((e) => e.srcG === hGuid && e.dstG === d.dstG && (e.ev === "SPELL_HEAL" || e.ev === "SPELL_PERIODIC_HEAL") && e.ts <= d.ts);
    const hLastPos = [...events].reverse().find((e) => e.srcG === hGuid && e.px !== undefined && e.ts <= d.ts && e.ts >= d.ts - 12000);
    const vLastPos = [...dmgToVictim].reverse().find((e) => e.px !== undefined);
    const distYd = (hLastPos && vLastPos) ? +Math.hypot(hLastPos.px - vLastPos.px, hLastPos.py - vLastPos.py).toFixed(1) : null;
    const hNearManaSnap = [...events].reverse().find((e) => e.srcG === hGuid && e.mpw > 0 && e.ts <= d.ts + 1000 && e.ts >= (pull ? pull.startTs - 2000 : d.ts - 25000));
    const hMana = (hLastPos && hLastPos.mpw)
      ? { mana: hLastPos.pw, maxMana: hLastPos.mpw, pct: +((hLastPos.pw / hLastPos.mpw) * 100).toFixed(1) }
      : (hNearManaSnap ? { mana: hNearManaSnap.pw, maxMana: hNearManaSnap.mpw, pct: +((hNearManaSnap.pw / hNearManaSnap.mpw) * 100).toFixed(1) } : null);

    const dmg1500Pct = victim.maxHp > 0 ? +((dmg1500 / victim.maxHp) * 100).toFixed(1) : 0;

    // Healer attribution (Gate 1-4)
    let verdict = "healer_fault";
    let excuseReason = null;
    if (d.dstG === hGuid) {
      verdict = "healer_self_death";
    } else if (isCascadeWipe) {
      verdict = "excused";
      excuseReason = `Cascade wipe after ${priorCrit.role} ${priorCrit.victim} died ${((d.ts - priorCrit.ts) / 1000).toFixed(1)}s earlier`;
    } else if (envDmgInDeath > 0 && envDmgInDeath >= dmgTotal * 0.45) {
      verdict = "excused";
      excuseReason = `Environmental ${envTypesInDeath.join("/")} damage (${envDmgInDeath} dmg)`;
    } else if (dmg1500Pct >= 85) {
      verdict = "excused";
      excuseReason = `Gate 1 unhealable burst (${dmg1500Pct}% max HP in 1.5s)`;
    } else if (distYd !== null && distYd > 40) {
      verdict = "excused";
      excuseReason = `Gate 3 out of range (${distYd} yd > 40 yd)`;
    } else if (hMana && hMana.pct < 5 && hHealsOnVictim.length === 0) {
      verdict = "excused";
      excuseReason = `Gate 3 healer OOM (${hMana.pct}% mana)`;
    } else if (!hLastPos && dmgToVictim.length >= 4 && spanSec <= 8) {
      const distinctMobs = new Set(dmgToVictim.map((e) => e.srcG)).size;
      if (d.dstG !== tGuid && distinctMobs >= 3) {
        verdict = "excused";
        excuseReason = `Gate 3 multi-mob DPS aggro (${distinctMobs} mobs) while healer was idle/drinking`;
      }
    }

    const frames = [];
    for (const e of win) {
      if (e.dstG === d.dstG && (e.ev === "SWING_DAMAGE_LANDED" || e.ev === "SPELL_DAMAGE" || e.ev === "SPELL_PERIODIC_DAMAGE" || e.ev === "ENVIRONMENTAL_DAMAGE")) {
        const hpPct = e.mhp > 0 ? Math.round((e.hp / e.mhp) * 100) : 0;
        const labelPrefix = e.ev === "ENVIRONMENTAL_DAMAGE" ? `Environment ${e.sname}` : `${e.srcN} ${e.sname}`;
        frames.push({
          relSec: +((e.ts - d.ts) / 1000).toFixed(2),
          kind: hpPct <= 25 ? "warn" : "dmg",
          hpPct,
          hpText: `${e.hp.toLocaleString()} / ${e.mhp.toLocaleString()} (${hpPct}%)`,
          summary: `${labelPrefix} (${e.amt} dmg)`,
          healerState: `${distYd !== null ? distYd + " yd" : "in range"} · ${hMana ? hMana.pct + "% mana" : "mana n/a"}`,
        });
      } else if (e.srcG === hGuid && (e.ev === "SPELL_CAST_SUCCESS" || e.ev === "SPELL_HEAL")) {
        const tgt = e.dstG && players.has(e.dstG) ? players.get(e.dstG).shortName : "Totem/Enemy";
        const lastHp = frames.length ? frames[frames.length - 1] : { hpPct: 50, hpText: "n/a" };
        const isMiss = tgt !== victim.shortName && e.ev === "SPELL_CAST_SUCCESS";
        frames.push({
          relSec: +((e.ts - d.ts) / 1000).toFixed(2),
          kind: isMiss ? "miss" : "heal",
          hpPct: lastHp.hpPct,
          hpText: lastHp.hpText,
          summary: `${healer.shortName} casts ${e.sname} on ${tgt}`,
          healerState: `${distYd !== null ? distYd + " yd" : ""} · ${e.mpw ? Math.round((e.pw / e.mpw) * 100) + "% mana" : (hMana ? hMana.pct + "% mana" : "")}`,
        });
      }
    }

    deathAudits.push({
      ln: d.ln,
      ts: d.ts,
      rel: fmtRel(d.ts - firstTs),
      pullId: pull ? pull.id : null,
      bossName: pull ? pull.bossName : null,
      victim: victim.shortName,
      victimGuid: d.dstG,
      victimRole: vRole,
      victimMaxHp: victim.maxHp,
      chainRole: isCascadeWipe ? "CASCADE_WIPE" : "ROOT_DEATH",
      priorCrit,
      envDmgInDeath,
      envTypesInDeath,
      spanSec,
      dmg1500,
      dmg1500Pct,
      dmgTotal,
      distYd,
      hMana,
      healsOnVictim: hHealsOnVictim.length,
      verdict,
      excuseReason,
      frames: frames.slice(-8),
    });
  }

  // Counterfactual Wipe-Save / Carry Helper for any player
  function findCarryOpportunities(playerObj, pClass) {
    const saves = CLUTCH_WIPE_SAVES_BY_CLASS[pClass] || [];
    if (!saves.length) return [];
    const out = [];
    for (const da of deathAudits) {
      if (isPlayerDeadAt(playerObj.guid, da.ts - 1500)) continue;
      const pPos = [...events].reverse().find((e) => e.srcG === playerObj.guid && e.px !== undefined && e.ts <= da.ts && e.ts >= da.ts - 15000);
      const vPos = [...events].reverse().find((e) => e.dstG === da.victimGuid && e.px !== undefined && e.ts <= da.ts && e.ts >= da.ts - 8000);
      const dist = (pPos && vPos) ? +Math.hypot(pPos.px - vPos.px, pPos.py - vPos.py).toFixed(1) : null;
      if (dist !== null && dist > 32) continue;

      const availableButtons = [];
      for (const sv of saves) {
        if (sv.target === "self" && da.victimGuid !== playerObj.guid) continue;
        const recentUse = events.find(
          (e) => e.srcG === playerObj.guid && (e.ev === "SPELL_CAST_SUCCESS" || e.ev === "SPELL_HEAL") &&
          e.sname === sv.name && e.ts >= da.ts - sv.cdSec * 1000 && e.ts <= da.ts + 1000
        );
        if (!recentUse) availableButtons.push(sv.name);
      }
      if (availableButtons.length > 0) {
        out.push({
          pullId: da.pullId,
          rel: da.rel,
          victim: da.victim,
          victimRole: da.victimRole,
          chainRole: da.chainRole,
          distYd: dist,
          healerManaPct: da.hMana ? da.hMana.pct : null,
          unusedButtons: availableButtons.slice(0, 2),
        });
      }
    }
    return out.slice(0, 3);
  }

  // Healing spells + Chain Heal bounces + Stopcasts
  const spellMap = new Map();
  const chainHealCasts = events.filter((e) => e.srcG === hGuid && e.ev === "SPELL_CAST_SUCCESS" && e.sname === "Chain Heal");
  const chainHealHeals = events.filter((e) => e.srcG === hGuid && e.ev === "SPELL_HEAL" && e.sname === "Chain Heal");
  const bounceCounts = chainHealCasts.map((c) => {
    const hits = chainHealHeals.filter((h) => h.ts >= c.ts - 50 && h.ts <= c.ts + 400);
    return Math.max(1, new Set(hits.map((h) => h.dstG)).size);
  });
  const avgBounce = bounceCounts.length ? +(bounceCounts.reduce((a, b) => a + b, 0) / bounceCounts.length).toFixed(2) : 0;
  const soloChainPct = bounceCounts.length ? +((bounceCounts.filter((b) => b === 1).length / bounceCounts.length) * 100).toFixed(1) : 0;

  for (const e of events) {
    if (e.srcG !== hGuid) continue;
    if (e.ev === "SPELL_CAST_SUCCESS" && ALL_HEAL_SPELLS.has(e.sname)) {
      const k = `${e.sname} [${e.sid}]`;
      if (!spellMap.has(k)) spellMap.set(k, { id: e.sid, name: e.sname, casts: 0, heals: 0, eff: 0, oh: 0, costSum: 0, costN: 0 });
      const s = spellMap.get(k);
      s.casts++;
      if (e.cost > 0) { s.costSum += e.cost; s.costN++; }
    } else if ((e.ev === "SPELL_HEAL" || e.ev === "SPELL_PERIODIC_HEAL") && ALL_HEAL_SPELLS.has(e.sname)) {
      const k = `${e.sname} [${e.sid}]`;
      if (!spellMap.has(k)) spellMap.set(k, { id: e.sid, name: e.sname, casts: 0, heals: 0, eff: 0, oh: 0, costSum: 0, costN: 0 });
      const s = spellMap.get(k);
      s.heals++; s.eff += e.eff; s.oh += e.oh;
    } else if (e.ev === "SPELL_ABSORBED" && ALL_HEAL_SPELLS.has(e.sname)) {
      const k = `${e.sname} [${e.sid}]`;
      if (!spellMap.has(k)) spellMap.set(k, { id: e.sid, name: e.sname, casts: 0, heals: 0, eff: 0, oh: 0, costSum: 0, costN: 0 });
      const s = spellMap.get(k);
      s.heals++; s.eff += e.amt;
    }
  }

  const hStarts = events.filter((e) => e.srcG === hGuid && (e.ev === "SPELL_CAST_START" || e.ev === "SPELL_CAST_SUCCESS"));
  let stopcasts = 0;
  for (let i = 0; i < hStarts.length - 1; i++) {
    if (hStarts[i].ev === "SPELL_CAST_START" && hStarts[i + 1].ev === "SPELL_CAST_START") stopcasts++;
  }

  // Healer Mana curve, 5SR, OOM dips, offensive casts < 60% mana, real Restore Mana potions
  const manaSeries = [];
  let lastSampleMin = -1;
  let minManaPct = 100;
  let minManaPull = null;
  const oomPulls = new Set();
  let totalOffCasts = 0;
  let lowManaOffCasts = 0;
  const hManaPotions = events.filter((e) => e.srcG === hGuid && e.ev === "SPELL_CAST_SUCCESS" && (isManaConsumable(e.sname) || e.sname === "Innervate")).length;
  const majorCdCount = events.filter((e) => e.srcG === hGuid && e.ev === "SPELL_CAST_SUCCESS" && MAJOR_CDS.has(e.sname)).length;

  const hManaCasts = events.filter((e) => e.srcG === hGuid && e.ev === "SPELL_CAST_SUCCESS" && e.cost > 0);
  for (const c of hManaCasts) {
    if (c.mpw > 0) {
      const pct = +((c.pw / c.mpw) * 100).toFixed(1);
      const relMin = +((c.ts - firstTs) / 60000).toFixed(2);
      if (relMin - lastSampleMin >= 0.5 || pct < 12) {
        manaSeries.push({ min: relMin, pct, mana: c.pw, maxMana: c.mpw });
        lastSampleMin = relMin;
      }
      if (pct < minManaPct) { minManaPct = pct; const pl = findPull(c.ts); minManaPull = pl ? pl.id : null; }
      if (pct < 10) { const pl = findPull(c.ts); if (pl) oomPulls.add(pl.id); }
      if (OFFENSIVE_SPELLS.has(c.sname)) {
        totalOffCasts++;
        if (pct < 60) lowManaOffCasts++;
      }
    }
  }

  let totalCombatSec = 0;
  let fiveSrSec = 0;
  const liveCombatSecByGuid = new Map(partyList.map((p) => [p.guid, 0]));

  for (const pl of pulls) {
    const dur = Math.max(1, Math.round((pl.endTs - pl.startTs) / 1000));
    totalCombatSec += dur;
    const plCasts = hManaCasts.filter((c) => c.ts >= pl.startTs - 5000 && c.ts <= pl.endTs).map((c) => c.ts);
    for (let s = 0; s < dur; s++) {
      const t = pl.startTs + s * 1000;
      let lastCast = -Infinity;
      for (const ct of plCasts) { if (ct <= t) lastCast = ct; else break; }
      if (t - lastCast >= 5000) fiveSrSec++;
      for (const p of partyList) {
        if (!isPlayerDeadAt(p.guid, t)) {
          liveCombatSecByGuid.set(p.guid, (liveCombatSecByGuid.get(p.guid) || 0) + 1);
        }
      }
    }
  }
  if (totalCombatSec === 0) totalCombatSec = 1;

  // Danger episodes (Life Tap / 0-enemy-damage dips filtered out)
  const openEps = new Map();
  const dangerEpisodes = [];
  for (const e of events) {
    if ((e.ev === "SWING_DAMAGE_LANDED" || e.ev === "SPELL_DAMAGE" || e.ev === "SPELL_PERIODIC_DAMAGE" || e.ev === "ENVIRONMENTAL_DAMAGE" || e.ev === "SPELL_HEAL" || e.ev === "SPELL_PERIODIC_HEAL") && e.dstG && players.has(e.dstG) && e.mhp > 0) {
      if (e.dstG === hGuid) continue;
      const pct = (e.hp / e.mhp) * 100;
      const isTank = e.dstG === tGuid;
      const thresh = isTank ? 35 : 40;
      const pl = findPull(e.ts);
      if (!pl) continue;

      if (!openEps.has(e.dstG)) {
        if (pct < thresh && pct > 0) {
          openEps.set(e.dstG, {
            unitGuid: e.dstG, unit: players.get(e.dstG).shortName, role: isTank ? "Tank" : "DPS",
            pullId: pl.id, startTs: e.ts, lastTs: e.ts, minHpPct: Math.round(pct),
            dmgTaken: e.amt && (e.ev.includes("DAMAGE")) ? e.amt : 0, healRecv: 0,
            firstCastSec: null, ended: null,
          });
        }
      } else {
        const ep = openEps.get(e.dstG);
        if (e.ts > pl.endTs + 1000 || ep.pullId !== pl.id) {
          ep.ended = "pull_ended_low";
          dangerEpisodes.push(ep);
          openEps.delete(e.dstG);
          continue;
        }
        ep.lastTs = e.ts;
        if (pct < ep.minHpPct && pct > 0) ep.minHpPct = Math.round(pct);
        if (e.ev.includes("DAMAGE")) ep.dmgTaken += e.amt;
        if (e.ev.includes("HEAL") && e.srcG === hGuid) {
          ep.healRecv += e.eff;
          if (ep.firstCastSec === null) ep.firstCastSec = +((e.ts - ep.startTs) / 1000).toFixed(1);
        }
        if (pct >= 60) {
          ep.ended = "recovered";
          dangerEpisodes.push(ep);
          openEps.delete(e.dstG);
        }
      }
    } else if (e.ev === "UNIT_DIED" && openEps.has(e.dstG)) {
      const ep = openEps.get(e.dstG);
      ep.lastTs = e.ts; ep.minHpPct = 0; ep.ended = "died";
      dangerEpisodes.push(ep); openEps.delete(e.dstG);
    }
  }
  for (const ep of openEps.values()) { ep.ended = "pull_ended_low"; dangerEpisodes.push(ep); }

  const validEps = dangerEpisodes
    .map((ep) => ({
      ...ep,
      relStart: fmtRel(ep.startTs - firstTs),
      durationSec: +((ep.lastTs - ep.startTs) / 1000).toFixed(1),
      coverageRatio: +(ep.healRecv / Math.max(1, ep.dmgTaken)).toFixed(2),
    }))
    .filter((ep) => ep.durationSec >= 3.0 && ep.ended !== "died" && ep.dmgTaken > 0);
  const filteredSelfDips = dangerEpisodes.filter((ep) => ep.dmgTaken === 0 && ep.ended !== "died").length;

  // Pillar 3: Capability-Gated Hostile Debuff Audit (excluding Physical & <3.5s fleeting applications)
  const debuffCountsAll = new Map();
  const dispellableDebuffsBySchool = { Magic: new Map(), Poison: new Map(), Disease: new Map(), Curse: new Map() };
  const openDebuffs = new Map(); // `${dstG}:${sname}` -> { ts, schoolType, sname }
  const dispelTimestampsByTarget = new Map(); // dstG -> number[]
  for (const e of events) {
    if (e.ev === "SPELL_DISPEL" && e.dstG) {
      let arr = dispelTimestampsByTarget.get(e.dstG);
      if (!arr) {
        arr = [];
        dispelTimestampsByTarget.set(e.dstG, arr);
      }
      arr.push(e.ts);
    }
  }

  for (const e of events) {
    if (e.ev === "SPELL_AURA_APPLIED" && e.auraType === "DEBUFF" && !players.has(e.srcG) && players.has(e.dstG)) {
      debuffCountsAll.set(e.sname, (debuffCountsAll.get(e.sname) || 0) + 1);
      const schoolType = classifyDebuffType(e.sname, e.school);
      if (schoolType !== "Physical") {
        openDebuffs.set(`${e.dstG}:${e.sname}`, { ts: e.ts, schoolType, sname: e.sname });
      }
    } else if (e.ev === "SPELL_AURA_REMOVED" && e.auraType === "DEBUFF" && players.has(e.dstG)) {
      const key = `${e.dstG}:${e.sname}`;
      const op = openDebuffs.get(key);
      if (op) {
        const durSec = (e.ts - op.ts) / 1000;
        // Count if it persisted >= 3.5s OR was actively dispelled (O(k) on target's dispels instead of O(N) on all events)
        const targetDispels = dispelTimestampsByTarget.get(e.dstG);
        const wasDispelled = targetDispels ? targetDispels.some((dts) => Math.abs(dts - e.ts) <= 500) : false;
        if (durSec >= 3.5 || wasDispelled) {
          const m = dispellableDebuffsBySchool[op.schoolType];
          if (m) m.set(op.sname, (m.get(op.sname) || 0) + 1);
        }
        openDebuffs.delete(key);
      }
    }
  }
  for (const op of openDebuffs.values()) {
    const m = dispellableDebuffsBySchool[op.schoolType];
    if (m) m.set(op.sname, (m.get(op.sname) || 0) + 1);
  }

  function getDispellableForClass(cls) {
    const schools = CLASS_DISPEL_SCHOOLS[cls];
    if (!schools) return { total: 0, bySpell: {} };
    const merged = new Map();
    for (const sc of schools) {
      for (const [sp, cnt] of dispellableDebuffsBySchool[sc].entries()) {
        merged.set(sp, (merged.get(sp) || 0) + cnt);
      }
    }
    const sorted = [...merged.entries()].sort((a, b) => b[1] - a[1]);
    return {
      total: sorted.reduce((s, [, c]) => s + c, 0),
      bySpell: Object.fromEntries(sorted.slice(0, 12)),
    };
  }

  // Per-player 3-bucket damage intake (for peer normalization & % Max HP scaling)
  const intakeByGuid = new Map();
  for (const p of partyList) {
    intakeByGuid.set(p.guid, { frontalCleaveDmg: 0, avoidableHazardDmg: 0, ambientSpellDmg: 0, frontalBySpell: new Map(), hazardBySpell: new Map(), ambientBySpell: new Map() });
  }
  for (const e of events) {
    if ((e.ev === "SPELL_DAMAGE" || e.ev === "SPELL_PERIODIC_DAMAGE" || e.ev === "RANGE_DAMAGE" || e.ev === "ENVIRONMENTAL_DAMAGE") && players.has(e.dstG)) {
      const rec = intakeByGuid.get(e.dstG);
      if (e.ev === "ENVIRONMENTAL_DAMAGE" || AVOIDABLE_HAZARD_RE.test(e.sname)) {
        rec.avoidableHazardDmg += e.amt;
        rec.hazardBySpell.set(e.sname, (rec.hazardBySpell.get(e.sname) || 0) + e.amt);
      } else if (FRONTAL_CLEAVE_RE.test(e.sname)) {
        rec.frontalCleaveDmg += e.amt;
        rec.frontalBySpell.set(e.sname, (rec.frontalBySpell.get(e.sname) || 0) + e.amt);
      } else {
        rec.ambientSpellDmg += e.amt;
        rec.ambientBySpell.set(e.sname, (rec.ambientBySpell.get(e.sname) || 0) + e.amt);
      }
    }
  }

  let hMinHpPct = 100;
  let hMinHpPull = null;
  const hDmgBySpell = new Map();
  for (const e of events) {
    if (e.dstG === hGuid && (e.ev === "SWING_DAMAGE_LANDED" || e.ev === "SPELL_DAMAGE" || e.ev === "SPELL_PERIODIC_DAMAGE" || e.ev === "ENVIRONMENTAL_DAMAGE") && e.mhp > 0) {
      const pct = +((e.hp / e.mhp) * 100).toFixed(1);
      if (pct < hMinHpPct && pct > 0) { hMinHpPct = pct; const pl = findPull(e.ts); hMinHpPull = pl ? pl.id : null; }
      hDmgBySpell.set(e.sname, (hDmgBySpell.get(e.sname) || 0) + e.amt);
    }
  }

  const rippedPulls = new Set();
  for (const e of events) {
    if (e.ev === "SWING_DAMAGE" && e.dstG === hGuid) {
      const pl = findPull(e.ts);
      if (pl && e.ts - pl.startTs <= 3000) rippedPulls.add(pl.id);
    }
  }

  const bossStats = encounters.map((enc) => {
    const firstCast = hManaCasts.find((c) => c.ts >= enc.startTs - 5000 && c.ts <= (enc.endTs || enc.startTs + 60000) + 2000 && c.mpw > 0);
    const prevCast = [...hManaCasts].reverse().find((c) => c.ts <= enc.startTs && c.mpw > 0);
    const snap = firstCast || prevCast;
    return {
      name: enc.name,
      relStart: fmtRel(enc.startTs - firstTs),
      relMin: +((enc.startTs - firstTs) / 60000).toFixed(1),
      durationSec: enc.durationSec,
      success: enc.success !== false,
      entryManaPct: snap ? +((snap.pw / snap.mpw) * 100).toFixed(1) : null,
    };
  });

  const healingSpells = [...spellMap.values()]
    .map((s) => ({
      ...s,
      ohPct: +((s.oh / Math.max(1, s.eff + s.oh)) * 100).toFixed(1),
      avgCost: s.costN ? Math.round(s.costSum / s.costN) : 0,
      hpm: s.costSum > 0 ? +(s.eff / s.costSum).toFixed(2) : null,
    }))
    .sort((a, b) => b.eff - a.eff);

  const totalPartyDmg = Math.max(1, partyList.reduce((s, p) => s + p.dmgDone, 0));
  const meterParityPct = rawHostileDmgFromParty > 0
    ? +Math.min(100, (totalPartyDmg / rawHostileDmgFromParty) * 100).toFixed(1)
    : 100.0;

  let bossCombatSec = 0;
  for (const enc of encounters) bossCombatSec += Math.max(1, enc.durationSec || 0);
  if (bossCombatSec === 0) bossCombatSec = 1;
  const isInBoss = (ts) => encounters.some((enc) => ts >= enc.startTs - 1000 && ts <= (enc.endTs || enc.startTs + 60000) + 1000);

  // Target DPS forensics (prefer exact GUID match, then exact name match, then substring)
  const dpsCandidates = partyList.filter((p) => p.guid !== hGuid && p.guid !== tGuid);
  const targetPlayer = options.playerGuid
    ? partyList.find((p) => p.guid === options.playerGuid) || dpsCandidates[0] || partyList[0]
    : options.playerName
      ? partyList.find((p) => p.shortName.toLowerCase() === options.playerName.toLowerCase() || p.name.toLowerCase() === options.playerName.toLowerCase()) ||
        partyList.find((p) => p.shortName.toLowerCase().includes(options.playerName.toLowerCase()) || p.name.toLowerCase().includes(options.playerName.toLowerCase())) ||
        dpsCandidates[0] ||
        partyList[0]
      : [...dpsCandidates].sort((a, b) => b.dmgDone - a.dmgDone)[0] || partyList[0];

  const pGuid = targetPlayer.guid;
  const pClass = detectClass(targetPlayer.casts);
  const pLiveCombatSec = Math.max(1, liveCombatSecByGuid.get(pGuid) || totalCombatSec);
  const pCombatMin = Math.max(0.5, pLiveCombatSec / 60);

  const dmgSpellMap = new Map();
  let bossDmg = 0;
  const pActiveSecSet = new Set();
  const pRippedPulls = new Set();
  const pOomPulls = new Set();
  const pManaSeries = [];
  let pLastSampleMin = -1;
  let pMinManaPct = 100;
  let pMinManaPull = null;
  let pMinHpPct = 100;
  let pMinHpPull = null;
  let pDangerDipsCount = 0;
  let pInDangerDip = false;
  const pDmgTakenBySpell = new Map();
  const pStopsUsed = new Map();
  const pDefensivesUsed = new Map();
  const pOffCdsUsed = new Map();
  const pBuffsUsed = new Map();
  let pManaPotionsUsed = 0;
  let pHealPotionsUsed = 0;

  for (const e of events) {
    if (e.ev === "PLAYER_DMG" && e.srcG === pGuid) {
      const k = e.sname || "Melee";
      if (!dmgSpellMap.has(k)) dmgSpellMap.set(k, { name: k, hits: 0, total: 0 });
      const s = dmgSpellMap.get(k);
      s.hits++; s.total += e.amt;
      if (isInBoss(e.ts)) bossDmg += e.amt;
      if (!isPlayerDeadAt(pGuid, e.ts)) pActiveSecSet.add(Math.floor(e.ts / 1000));
    } else if (e.srcG === pGuid && e.ev === "SPELL_CAST_SUCCESS") {
      if (!isPlayerDeadAt(pGuid, e.ts)) pActiveSecSet.add(Math.floor(e.ts / 1000));
      if (STOP_CC_SPELLS.has(e.sname)) pStopsUsed.set(e.sname, (pStopsUsed.get(e.sname) || 0) + 1);
      if (DEFENSIVE_SPELLS.has(e.sname)) pDefensivesUsed.set(e.sname, (pDefensivesUsed.get(e.sname) || 0) + 1);
      if (OFFENSIVE_DPS_CDS.has(e.sname)) pOffCdsUsed.set(e.sname, (pOffCdsUsed.get(e.sname) || 0) + 1);
      if (BUFF_UTILITY_SPELLS.has(e.sname)) pBuffsUsed.set(e.sname, (pBuffsUsed.get(e.sname) || 0) + 1);
      if (isManaConsumable(e.sname)) pManaPotionsUsed++;
      if (isHealConsumable(e.sname)) pHealPotionsUsed++;
      if (e.pt === 0 && e.mpw > 0) {
        const pct = +((e.pw / e.mpw) * 100).toFixed(1);
        const relMin = +((e.ts - firstTs) / 60000).toFixed(2);
        if (relMin - pLastSampleMin >= 0.5 || pct < 12) {
          pManaSeries.push({ min: relMin, pct, mana: e.pw, maxMana: e.mpw });
          pLastSampleMin = relMin;
        }
        if (pct < pMinManaPct) { pMinManaPct = pct; const pl = findPull(e.ts); pMinManaPull = pl ? pl.id : null; }
        if (pct < 10) { const pl = findPull(cSafeTs(e.ts)); if (pl) pOomPulls.add(pl.id); }
      }
    } else if (e.dstG === pGuid && e.ev === "SWING_DAMAGE") {
      const pl = findPull(e.ts);
      if (pl && e.ts - pl.startTs <= 3000) pRippedPulls.add(pl.id);
    } else if (e.dstG === pGuid && (e.ev === "SWING_DAMAGE_LANDED" || e.ev === "SPELL_DAMAGE" || e.ev === "SPELL_PERIODIC_DAMAGE" || e.ev === "ENVIRONMENTAL_DAMAGE") && e.mhp > 0) {
      const pct = +((e.hp / e.mhp) * 100).toFixed(1);
      if (pct < pMinHpPct && pct > 0) { pMinHpPct = pct; const pl = findPull(e.ts); pMinHpPull = pl ? pl.id : null; }
      if (pct < 30 && pct > 0 && !pInDangerDip) { pDangerDipsCount++; pInDangerDip = true; }
      if (pct >= 55) pInDangerDip = false;
      pDmgTakenBySpell.set(e.sname, (pDmgTakenBySpell.get(e.sname) || 0) + e.amt);
    } else if (e.dstG === pGuid && (e.ev === "SPELL_HEAL" || e.ev === "SPELL_PERIODIC_HEAL") && e.mhp > 0) {
      if ((e.hp / e.mhp) * 100 >= 55) pInDangerDip = false;
    }
  }
  function cSafeTs(ts) { return ts; }

  const pOffHeals = events
    .filter((e) => e.srcG === pGuid && (e.ev === "SPELL_HEAL" || e.ev === "SPELL_PERIODIC_HEAL"))
    .reduce((acc, e) => {
      acc.casts++; acc.eff += e.eff;
      if (e.dstG === pGuid) acc.selfEff += e.eff; else acc.allyEff += e.eff;
      return acc;
    }, { casts: 0, eff: 0, selfEff: 0, allyEff: 0 });

  const pIntake = intakeByGuid.get(pGuid);
  const pAvoidableAndFrontal = pIntake.frontalCleaveDmg + pIntake.avoidableHazardDmg;
  const pAvoidablePctMaxHpPerMin = +(((pAvoidableAndFrontal / Math.max(1, targetPlayer.maxHp)) * 100) / pCombatMin).toFixed(1);

  const nonTankPeers = partyList.filter((p) => p.guid !== tGuid);
  const peerAvoidableRates = nonTankPeers.map((p) => {
    const rec = intakeByGuid.get(p.guid);
    const mins = Math.max(0.5, (liveCombatSecByGuid.get(p.guid) || totalCombatSec) / 60);
    return (((rec.frontalCleaveDmg + rec.avoidableHazardDmg) / Math.max(1, p.maxHp)) * 100) / mins;
  }).sort((a, b) => a - b);
  const medianPeerAvoidableRate = peerAvoidableRates[Math.floor(peerAvoidableRates.length / 2)] || 1;

  // Causal DPS death attribution (CASCADE_WIPE = 0 penalty steps!)
  const pDeathAudits = deathAudits
    .filter((d) => d.victimGuid === pGuid)
    .map((d) => {
      const meleeInDeath = d.frames.filter((f) => /Melee/i.test(f.summary)).length;
      if (d.chainRole === "CASCADE_WIPE") {
        const delta = ((d.ts - d.priorCrit.ts) / 1000).toFixed(1);
        return {
          ...d,
          meleeInDeath,
          dpsVerdict: "excused",
          dpsReason: `Cascade wipe (${d.priorCrit.role} ${d.priorCrit.victim} died ${delta}s earlier${d.hMana ? ` with healer at ${d.hMana.pct}% mana` : ""})`,
        };
      }
      if (d.dmg1500Pct >= 85) {
        return { ...d, meleeInDeath, dpsVerdict: "excused", dpsReason: `Unhealable burst (${d.dmg1500Pct}% max HP in 1.5s)` };
      }
      if (d.envDmgInDeath > 0) {
        return { ...d, meleeInDeath, dpsVerdict: "dps_fault", dpsReason: `Environmental ${d.envTypesInDeath.join("/")} hazard (${d.envDmgInDeath} dmg)` };
      }
      const isAggroRipDeath = meleeInDeath >= 2 && pGuid !== tGuid;
      if (isAggroRipDeath) {
        return { ...d, meleeInDeath, dpsVerdict: "dps_fault", dpsReason: `Pulled melee aggro before tank/healer fell (${meleeInDeath} melee hits in lethal window)` };
      }
      if (d.verdict === "excused") {
        return { ...d, meleeInDeath, dpsVerdict: "excused", dpsReason: d.excuseReason || "Group/healer resource collapse" };
      }
      return { ...d, meleeInDeath, dpsVerdict: "excused", dpsReason: "No personal aggro rip or avoidable hazard; triage window" };
    });

  const pDispellable = getDispellableForClass(pClass);
  const peerPaladinUsedCleanse = pClass === "Paladin" && (targetPlayer.casts.get("Cleanse") || 0) === 0 && (targetPlayer.casts.get("Purify") || 0) > 0 &&
    partyList.some((p) => p.guid !== pGuid && (p.casts.get("Cleanse") || 0) > 0);

  const dpsForensics = {
    guid: targetPlayer.guid,
    name: targetPlayer.name,
    shortName: targetPlayer.shortName,
    className: pClass,
    role: targetPlayer.guid === hGuid ? "Healer" : (targetPlayer.guid === tGuid ? "Tank" : "DPS"),
    maxHp: targetPlayer.maxHp,
    maxMana: targetPlayer.maxMana,
    powerType: targetPlayer.powerType,
    ilvl: targetPlayer.ilvl,
    spellPower: targetPlayer.spellPower,
    dmgDone: targetPlayer.dmgDone,
    petDmgDone: targetPlayer.petDmgDone,
    shieldDmgDone: targetPlayer.shieldDmgDone,
    dps: +(targetPlayer.dmgDone / totalCombatSec).toFixed(1),
    liveDps: +(targetPlayer.dmgDone / pLiveCombatSec).toFixed(1),
    partyDmgSharePct: +((targetPlayer.dmgDone / totalPartyDmg) * 100).toFixed(1),
    bossDmg,
    bossDps: +(bossDmg / bossCombatSec).toFixed(1),
    liveCombatSec: pLiveCombatSec,
    activeUptimePct: +Math.min(100, (pActiveSecSet.size / pLiveCombatSec) * 100).toFixed(1),
    dmgSpells: [...dmgSpellMap.values()]
      .map((s) => ({ ...s, sharePct: +((s.total / Math.max(1, targetPlayer.dmgDone)) * 100).toFixed(1), avgHit: Math.round(s.total / Math.max(1, s.hits)) }))
      .sort((a, b) => b.total - a.total),
    meleeTaken: targetPlayer.meleeTaken,
    dmgTaken: targetPlayer.dmgTaken,
    frontalCleaveDmg: pIntake.frontalCleaveDmg,
    avoidableHazardDmg: pIntake.avoidableHazardDmg,
    ambientSpellDmg: pIntake.ambientSpellDmg,
    spellDmgTaken: pIntake.frontalCleaveDmg + pIntake.avoidableHazardDmg + pIntake.ambientSpellDmg,
    avoidablePctMaxHpPerMin: pAvoidablePctMaxHpPerMin,
    medianPeerAvoidablePctPerMin: +medianPeerAvoidableRate.toFixed(1),
    frontalBySpell: Object.fromEntries([...pIntake.frontalBySpell.entries()].sort((a, b) => b[1] - a[1])),
    hazardBySpell: Object.fromEntries([...pIntake.hazardBySpell.entries()].sort((a, b) => b[1] - a[1])),
    ambientBySpell: Object.fromEntries([...pIntake.ambientBySpell.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)),
    rippedPulls: [...pRippedPulls],
    interrupts: targetPlayer.interrupts,
    dispels: targetPlayer.dispels,
    dispellableTotal: pDispellable.total,
    dispellableBySpell: pDispellable.bySpell,
    missingCleanseUpgrade: peerPaladinUsedCleanse,
    purifyCasts: targetPlayer.casts.get("Purify") || 0,
    stopsUsed: Object.fromEntries(pStopsUsed),
    stopsTotal: [...pStopsUsed.values()].reduce((a, b) => a + b, 0),
    defensivesUsed: Object.fromEntries(pDefensivesUsed),
    defensivesTotal: [...pDefensivesUsed.values()].reduce((a, b) => a + b, 0),
    offCdsUsed: Object.fromEntries(pOffCdsUsed),
    offCdsTotal: [...pOffCdsUsed.values()].reduce((a, b) => a + b, 0),
    partyPeerHasOffCd: partyList.some((p) => detectClass(p.casts) === pClass && [...p.casts.keys()].some((sp) => OFFENSIVE_DPS_CDS.has(sp))),
    buffsUsed: Object.fromEntries(pBuffsUsed),
    buffsTotal: [...pBuffsUsed.values()].reduce((a, b) => a + b, 0),
    offHeals: pOffHeals,
    mana: { minManaPct: pMinManaPct, minManaPull: pMinManaPull, oomPulls: [...pOomPulls], potions: pManaPotionsUsed, healPotions: pHealPotionsUsed, manaSeries: pManaSeries },
    minHpPct: pMinHpPct,
    minHpPull: pMinHpPull,
    dangerDipsCount: pDangerDipsCount,
    dmgTakenBySpell: Object.fromEntries([...pDmgTakenBySpell.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)),
    deaths: targetPlayer.deaths,
    feignDeaths: targetPlayer.feignDeaths,
    deathAudits: pDeathAudits,
    carryOpportunities: findCarryOpportunities(targetPlayer, pClass),
    topCasts: [...targetPlayer.casts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16),
  };

  // Tank forensics (disjoint mitigation vs debuff shouts vs sunders + corpse-run exclusion + Lava/OOM causal deaths)
  const targetTank = options.tankGuid
    ? partyList.find((p) => p.guid === options.tankGuid) || tank
    : options.tankName
      ? partyList.find((p) => p.shortName.toLowerCase().includes(options.tankName.toLowerCase()) || p.name.toLowerCase().includes(options.tankName.toLowerCase())) || tank
      : tank;
  const tkGuid = targetTank.guid;
  const tkClass = detectClass(targetTank.casts);
  const tkLiveCombatSec = Math.max(1, liveCombatSecByGuid.get(tkGuid) || totalCombatSec);
  const totalPartyMelee = Math.max(1, partyList.reduce((s, p) => s + p.meleeTaken, 0));

  const tkActiveSecs = new Set();
  const tkDmgMap = new Map();
  const tkMitUsed = new Map();
  const tkDebuffShoutsUsed = new Map();
  const tkSundersUsed = new Map();
  const tkTauntsUsed = new Map();
  const tkCdsUsed = new Map();
  const tkStopsUsed = new Map();
  const nonTankEarlyRips = new Set();
  let tkBossDmg = 0;
  let tkMinHpPct = 100;
  let tkMinHpPull = null;
  let tkDangerDipsCount = 0;
  let tkInDangerDip = false;

  for (const e of events) {
    if (e.ev === "PLAYER_DMG" && e.srcG === tkGuid) {
      const k = e.sname || "Melee";
      if (!tkDmgMap.has(k)) tkDmgMap.set(k, { name: k, hits: 0, total: 0 });
      const s = tkDmgMap.get(k);
      s.hits++; s.total += e.amt;
      if (isInBoss(e.ts)) tkBossDmg += e.amt;
      if (!isPlayerDeadAt(tkGuid, e.ts)) tkActiveSecs.add(Math.floor(e.ts / 1000));
    } else if (e.srcG === tkGuid && e.ev === "SPELL_CAST_SUCCESS") {
      if (!isPlayerDeadAt(tkGuid, e.ts)) tkActiveSecs.add(Math.floor(e.ts / 1000));
      if (TANK_ACTIVE_MIT_SPELLS.has(e.sname)) tkMitUsed.set(e.sname, (tkMitUsed.get(e.sname) || 0) + 1);
      if (TANK_DEBUFF_SHOUT_SPELLS.has(e.sname)) tkDebuffShoutsUsed.set(e.sname, (tkDebuffShoutsUsed.get(e.sname) || 0) + 1);
      if (TANK_SUNDER_SPELLS.has(e.sname)) tkSundersUsed.set(e.sname, (tkSundersUsed.get(e.sname) || 0) + 1);
      if (TANK_TAUNT_SPELLS.has(e.sname)) tkTauntsUsed.set(e.sname, (tkTauntsUsed.get(e.sname) || 0) + 1);
      if (TANK_MAJOR_CDS.has(e.sname)) tkCdsUsed.set(e.sname, (tkCdsUsed.get(e.sname) || 0) + 1);
      if (STOP_CC_SPELLS.has(e.sname)) tkStopsUsed.set(e.sname, (tkStopsUsed.get(e.sname) || 0) + 1);
    } else if (e.srcG === tkGuid && e.ev === "SPELL_HEAL" && isHealConsumable(e.sname)) {
      tkCdsUsed.set(e.sname, (tkCdsUsed.get(e.sname) || 0) + 1);
    } else if (e.ev === "SWING_DAMAGE" && e.dstG && players.has(e.dstG) && e.dstG !== tkGuid) {
      const pl = findPull(e.ts);
      if (pl && e.ts - pl.startTs <= 3000) nonTankEarlyRips.add(pl.id);
    } else if (e.dstG === tkGuid && (e.ev === "SWING_DAMAGE_LANDED" || e.ev === "SPELL_DAMAGE" || e.ev === "SPELL_PERIODIC_DAMAGE" || e.ev === "ENVIRONMENTAL_DAMAGE") && e.mhp > 0) {
      const pct = +((e.hp / e.mhp) * 100).toFixed(1);
      if (pct < tkMinHpPct && pct > 0) { tkMinHpPct = pct; const pl = findPull(e.ts); tkMinHpPull = pl ? pl.id : null; }
      if (pct < 25 && pct > 0 && !tkInDangerDip) { tkDangerDipsCount++; tkInDangerDip = true; }
      if (pct >= 55) tkInDangerDip = false;
    } else if (e.dstG === tkGuid && (e.ev === "SPELL_HEAL" || e.ev === "SPELL_PERIODIC_HEAL") && e.mhp > 0) {
      if ((e.hp / e.mhp) * 100 >= 55) tkInDangerDip = false;
    }
  }

  let lowHealerManaPulls = 0;
  for (const pl of pulls) {
    const snap = [...hManaCasts].reverse().find((c) => c.ts <= pl.startTs + 2000 && c.mpw > 0);
    if (snap && (snap.pw / snap.mpw) * 100 < 20) lowHealerManaPulls++;
  }

  const tkIntake = intakeByGuid.get(tkGuid);
  const tkAvoidablePctMaxHpPerMin = +(((tkIntake.avoidableHazardDmg / Math.max(1, targetTank.maxHp)) * 100) / Math.max(0.5, tkLiveCombatSec / 60)).toFixed(1);

  const tkDeathAudits = deathAudits
    .filter((d) => d.victimGuid === tkGuid)
    .map((d) => {
      if (d.envDmgInDeath > 0) {
        return {
          ...d,
          tankVerdict: "tank_fault",
          tankReason: `Environmental ${d.envTypesInDeath.join("/")} hazard (${d.envDmgInDeath} ${d.envTypesInDeath.join("/")} dmg, ${d.healsOnVictim} heals in window)`,
        };
      }
      if (d.dmg1500Pct >= 85) {
        return { ...d, tankVerdict: "excused", tankReason: `Unhealable burst (${d.dmg1500Pct}% max HP in 1.5s)` };
      }
      if (d.hMana && d.hMana.pct < 8) {
        return {
          ...d,
          tankVerdict: "excused",
          tankReason: `Healer OOM collapse (${healer.shortName} at ${d.hMana.pct}% mana across ${d.spanSec}s, ${d.dmgTotal} dmg taken)`,
        };
      }
      if (d.healsOnVictim === 0) {
        return {
          ...d,
          tankVerdict: d.distYd !== null && d.distYd > 40 ? "tank_fault" : "excused",
          tankReason: d.distYd !== null && d.distYd > 40
            ? `Outran healer range (${d.distYd} yd away, 0 heals received)`
            : `Zero heals received across ${d.spanSec}s (${d.dmgTotal} dmg taken while healer did not land a heal)`,
        };
      }
      return {
        ...d,
        tankVerdict: "tank_fault",
        tankReason: `Overwhelmed through ${d.healsOnVictim} active heal(s) (${d.dmgTotal} dmg in ${d.spanSec}s without survival CD)`,
      };
    });

  const sundersTotal = [...tkSundersUsed.values()].reduce((a, b) => a + b, 0);
  const debuffShoutsTotal = [...tkDebuffShoutsUsed.values()].reduce((a, b) => a + b, 0);

  const tankForensics = {
    guid: targetTank.guid,
    name: targetTank.name,
    shortName: targetTank.shortName,
    className: tkClass,
    role: "Tank",
    maxHp: targetTank.maxHp,
    ilvl: targetTank.ilvl,
    meleeTaken: targetTank.meleeTaken,
    partyMeleeSharePct: +((targetTank.meleeTaken / totalPartyMelee) * 100).toFixed(1),
    healerMeleeTaken: healer.meleeTaken,
    nonTankEarlyRips: [...nonTankEarlyRips],
    dmgTaken: targetTank.dmgTaken,
    envDmgTaken: targetTank.envDmgTaken,
    avoidableHazardDmg: tkIntake.avoidableHazardDmg,
    avoidablePctMaxHpPerMin: tkAvoidablePctMaxHpPerMin,
    hazardBySpell: Object.fromEntries([...tkIntake.hazardBySpell.entries()].sort((a, b) => b[1] - a[1])),
    spellDmgTaken: tkIntake.avoidableHazardDmg + tkIntake.frontalCleaveDmg + tkIntake.ambientSpellDmg,
    dmgDone: targetTank.dmgDone,
    shieldDmgDone: targetTank.shieldDmgDone,
    dps: +(targetTank.dmgDone / totalCombatSec).toFixed(1),
    partyDmgSharePct: +((targetTank.dmgDone / totalPartyDmg) * 100).toFixed(1),
    bossDps: +(tkBossDmg / bossCombatSec).toFixed(1),
    liveCombatSec: tkLiveCombatSec,
    activeUptimePct: +Math.min(100, (tkActiveSecs.size / tkLiveCombatSec) * 100).toFixed(1),
    selfHealEff: targetTank.selfHealEff,
    selfHealsBySpell: Object.fromEntries([...targetTank.selfHealsBySpell.entries()].sort((a, b) => b[1] - a[1])),
    dmgSpells: [...tkDmgMap.values()]
      .map((s) => ({ ...s, sharePct: +((s.total / Math.max(1, targetTank.dmgDone)) * 100).toFixed(1), avgHit: Math.round(s.total / Math.max(1, s.hits)) }))
      .sort((a, b) => b.total - a.total),
    mitUsed: Object.fromEntries(tkMitUsed),
    mitTotal: [...tkMitUsed.values()].reduce((a, b) => a + b, 0),
    debuffShoutsUsed: Object.fromEntries(tkDebuffShoutsUsed),
    debuffShoutsTotal,
    sundersUsed: Object.fromEntries(tkSundersUsed),
    sundersTotal,
    sundersPerPull: +(sundersTotal / Math.max(1, pulls.length)).toFixed(2),
    buffDebuffsUsed: Object.fromEntries([...tkDebuffShoutsUsed.entries(), ...tkSundersUsed.entries()]),
    buffDebuffsTotal: debuffShoutsTotal + sundersTotal,
    tauntsUsed: Object.fromEntries(tkTauntsUsed),
    tauntsTotal: [...tkTauntsUsed.values()].reduce((a, b) => a + b, 0),
    cdsUsed: Object.fromEntries(tkCdsUsed),
    cdsTotal: [...tkCdsUsed.values()].reduce((a, b) => a + b, 0),
    interrupts: targetTank.interrupts,
    dispels: targetTank.dispels,
    stopsUsed: Object.fromEntries(tkStopsUsed),
    stopsTotal: [...tkStopsUsed.values()].reduce((a, b) => a + b, 0),
    lowHealerManaPulls,
    minHpPct: tkMinHpPct,
    minHpPull: tkMinHpPull,
    dangerDipsCount: tkDangerDipsCount,
    deaths: targetTank.deaths,
    deathAudits: tkDeathAudits,
    carryOpportunities: findCarryOpportunities(targetTank, tkClass),
  };

  const hDispellable = getDispellableForClass(healerClass);

  return {
    schemaVersion: "1.3.0",
    file: path.basename(logPath),
    zoneName,
    lineRange: [lineStart, Math.min(lineEnd, ln)],
    fidelity: aclDetected ? "FULL_ACL" : "BASIC_LOG",
    meterParityPct,
    totalPartyDmg,
    rawHostileDmgFromParty,
    durationSec: Math.max(1, Math.round((lastTs - firstTs) / 1000)),
    totalCombatSec,
    pullCount: pulls.length,
    healer: {
      guid: healer.guid,
      name: healer.name,
      shortName: healer.shortName,
      className: healerClass,
      maxHp: healer.maxHp,
      maxMana: healer.maxMana,
      spellPower: healer.spellPower,
      ilvl: healer.ilvl,
      effHeal: healer.effHeal,
      absorbGiven: healer.absorbGiven,
      ohGiven: healer.ohGiven,
      totalOhPct: +((healer.ohGiven / Math.max(1, healer.effHeal + healer.ohGiven)) * 100).toFixed(1),
      dmgDone: healer.dmgDone,
      dps: +(healer.dmgDone / totalCombatSec).toFixed(1),
      meleeTaken: healer.meleeTaken,
      interrupts: healer.interrupts,
      dispels: healer.dispels,
      dispellableTotal: hDispellable.total,
      dispellableBySpell: hDispellable.bySpell,
      deaths: healer.deaths,
      carryOpportunities: findCarryOpportunities(healer, healerClass),
    },
    tank: {
      guid: tank.guid,
      name: tank.name,
      shortName: tank.shortName,
      className: tkClass,
      maxHp: tank.maxHp,
      powerType: tank.powerType,
      meleeTaken: tank.meleeTaken,
      dmgTaken: tank.dmgTaken,
      selfHealEff: tank.selfHealEff,
      interrupts: tank.interrupts,
      dispels: tank.dispels,
      deaths: tank.deaths,
    },
    party: partyList
      .map((p) => ({
        guid: p.guid,
        name: p.name,
        shortName: p.shortName,
        role: p.guid === hGuid ? "Healer" : (p.guid === tGuid ? "Tank" : "DPS"),
        className: detectClass(p.casts),
        isLogger: p.isLogger,
        maxHp: p.maxHp,
        maxMana: p.maxMana,
        powerType: p.powerType,
        ilvl: p.ilvl,
        spellPower: p.spellPower,
        meleeTaken: p.meleeTaken,
        dmgTaken: p.dmgTaken,
        envDmgTaken: p.envDmgTaken,
        dmgDone: p.dmgDone,
        petDmgDone: p.petDmgDone,
        shieldDmgDone: p.shieldDmgDone,
        dps: +(p.dmgDone / totalCombatSec).toFixed(1),
        effHeal: p.effHeal,
        selfHealEff: p.selfHealEff,
        absorbGiven: p.absorbGiven,
        ohGiven: p.ohGiven,
        interrupts: p.interrupts,
        dispels: p.dispels,
        deaths: p.deaths,
        feignDeaths: p.feignDeaths,
      }))
      .sort((a, b) => b.dps - a.dps),
    deathAudits,
    healingSpells,
    chainHeal: { casts: bounceCounts.length, avgBounce, soloChainPct },
    stopcasts,
    majorCdCount,
    fiveSr: { fiveSrSec, totalCombatSec, pct: +((fiveSrSec / totalCombatSec) * 100).toFixed(1) },
    mana: { minManaPct, minManaPull, oomPulls: [...oomPulls], manaPotions: hManaPotions, manaSeries },
    offensive: { totalOffCasts, lowManaOffCasts, safeOffCasts: Math.max(0, totalOffCasts - lowManaOffCasts) },
    rippedPulls: [...rippedPulls],
    healerSelf: { minHpPct: hMinHpPct, minHpPull: hMinHpPull, dmgBySpell: Object.fromEntries(hDmgBySpell) },
    debuffs: hDispellable.bySpell,
    allHostileDebuffs: Object.fromEntries([...debuffCountsAll.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)),
    dangerEpisodes: validEps,
    filteredSelfDips,
    bossStats,
    dpsForensics,
    tankForensics,
  };
}
