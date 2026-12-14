import { clamp, scoreCriteriaSet } from "./ladder.mjs";

const DISPEL_CAPABLE = new Set(["Paladin", "Priest", "Druid", "Shaman", "Mage"]);

/**
 * v1.3.0 DPS Grader:
 * - Zero death double-counting (deaths apply once via decoupled step-downs; CASCADE_WIPE = 0 penalty)
 * - 3-bucket % Max HP/min frontal cleave + avoidable hazard scoring (level-agnostic Lvl 18..60)
 * - Capability-gated persisted dispels (>=3.5s matching class schools) at half healer weight (2.5%)
 * - Corpse-run excluded live combat uptime
 */
export function gradeDpsRun(forensics, options = {}) {
  const ruleset = options.ruleset === "midnight" ? "midnight" : "forever";
  const d = forensics.dpsForensics;
  const t = forensics.tank;
  const pulls = Math.max(1, forensics.pullCount);

  const dpsFaultDeaths = d.deathAudits.filter((x) => x.dpsVerdict === "dps_fault").length;
  const excusedDeaths = d.deathAudits.filter((x) => x.dpsVerdict === "excused").length;
  const penaltySteps = dpsFaultDeaths * 2;

  const dpsPeers = forensics.party.filter((p) => p.role === "DPS");
  const topDps = Math.max(1, ...dpsPeers.map((p) => p.dps));
  const relDpsRatio = d.dps / topDps;
  const bossCount = forensics.bossStats.length;
  const bossKills = forensics.bossStats.filter((b) => b.success).length;
  const ripRate = d.rippedPulls.length / pulls;
  const meleeRatioVsTank = d.meleeTaken / Math.max(1, t.meleeTaken);
  const dmgRatioVsTank = d.dmgTaken / Math.max(1, t.dmgTaken || 1);
  const isManaDps = d.powerType === 0 && d.maxMana > 0;
  const topSpellShare = d.dmgSpells[0] ? d.dmgSpells[0].sharePct : 0;

  // Pillar 1: Damage Output & Boss Execution (30.0)
  const s1aBeg = clamp(Math.round(56 + relDpsRatio * 39 + (d.partyDmgSharePct >= 24 ? 4 : 0)), 35, 98);
  const s1bBeg = clamp(Math.round(62 + (d.bossDps / Math.max(1, d.dps)) * 28 + (bossCount > 0 ? (bossKills / bossCount) * 8 : 0)), 35, 98);
  const s1cBeg = clamp(Math.round(45 + d.activeUptimePct * 0.62), 35, 98);
  const s1dBeg = clamp(Math.round(92 - Math.max(0, topSpellShare - 58) * 0.9), 50, 96);
  const hasBurstCdAvailable = d.offCdsTotal > 0 || d.partyPeerHasOffCd || d.ilvl >= 54;
  const s1eBeg = hasBurstCdAvailable
    ? clamp(Math.round(62 + Math.min(34, d.offCdsTotal * 5)), 40, 96)
    : null;

  // Pillar 2: Threat Discipline & Pull Control (25.0)
  const s2aBeg = clamp(Math.round(96 - ripRate * 320), 25, 98);
  const s2bBeg = clamp(Math.round(95 - Math.max(0, meleeRatioVsTank - 0.12) * 140), 25, 98);
  const s2cBeg = d.buffsTotal > 0 || d.defensivesTotal > 0
    ? clamp(Math.round(78 - Math.max(0, d.rippedPulls.length - 4) * 3 + Math.min(16, d.defensivesTotal * 3)), 35, 96)
    : null;
  const s2dBeg = isManaDps
    ? clamp(Math.round(92 - d.mana.oomPulls.length * 4.2 + Math.min(14, d.mana.potions * 2.5)), 25, 98)
    : null;

  // Pillar 3: Interrupts, Stops & Utility (15.0 -> 8.0 stops + 2.5 dispels + 4.5 buffs/offheal)
  const totalStops = d.interrupts + d.stopsTotal;
  const s3aBeg = clamp(Math.round(48 + Math.min(48, totalStops * 4.5)), 30, 96);
  const s3bBeg = DISPEL_CAPABLE.has(d.className) && d.dispellableTotal >= 8
    ? clamp(Math.round(44 + Math.min(52, (d.dispels / Math.max(1, d.dispellableTotal * 0.18)) * 52) - (d.missingCleanseUpgrade ? 8 : 0)), 32, 96)
    : null;
  const s3cBeg = clamp(Math.round(62 + Math.min(24, d.buffsTotal * 1.5) + (d.offHeals.eff > 2000 ? 10 : 0)), 45, 96);

  // Pillar 4: Mechanics & Positioning (% Max HP/min + Peer Ratio — Hardening #1)
  const excessVsPeer = Math.max(0, d.avoidablePctMaxHpPerMin - d.medianPeerAvoidablePctPerMin);
  const s4aBeg = clamp(Math.round(94 - d.avoidablePctMaxHpPerMin * 2.2 - excessVsPeer * 1.5), 32, 96);
  const s4bBeg = clamp(Math.round(94 - Math.max(0, dmgRatioVsTank - 0.35) * 90), 30, 96);
  const bossAvoidablePct = d.avoidableHazardDmg / Math.max(1, d.maxHp * Math.max(1, bossCount));
  const s4cBeg = clamp(Math.round(95 - Math.min(45, bossAvoidablePct * 18)), 40, 98);

  // Pillar 5: Self-Preservation & Defensives (Zero Death Tautology — Pillar 4)
  const dipsPer10Pulls = (d.dangerDipsCount / pulls) * 10;
  const s5aBeg = clamp(Math.round(95 - dipsPer10Pulls * 7.5 - (d.minHpPct < 15 ? 6 : 0)), 35, 98);
  const s5bBeg = clamp(Math.round(64 + Math.min(26, d.defensivesTotal * 4.5) + (d.offHeals.selfEff > 1500 ? 8 : 0)), 40, 96);
  const defCoverageRatio = d.dangerDipsCount > 0 ? Math.min(1.2, (d.defensivesTotal + d.mana.healPotions) / d.dangerDipsCount) : 1.0;
  const s5cBeg = clamp(Math.round(58 + defCoverageRatio * 34), 38, 96);

  const intDrop = (v, delta = 10) => (v === null ? null : clamp(v - delta, 15, 96));

  const frontalNote = d.frontalCleaveDmg > 0 ? `${d.frontalCleaveDmg.toLocaleString()} frontal Cleave` : "0 frontal Cleave";
  const hazardNote = d.avoidableHazardDmg > 0 ? `${d.avoidableHazardDmg.toLocaleString()} ground/fire hazard` : "0 ground hazard";
  const dispWord = d.dispels === 1 ? "1 dispel" : `${d.dispels} dispels`;
  const purifyWord = d.purifyCasts === 1 ? "1 Purify cast" : `${d.purifyCasts} Purify casts`;
  const dispelNote = d.missingCleanseUpgrade
    ? `${dispWord} (${purifyWord}, 0 Cleanse) across ${d.dispellableTotal} persisted Magic/Poison/Disease debuffs`
    : `${dispWord} across ${d.dispellableTotal} persisted dispellable debuffs`;

  const rawCriteria = [
    { id: "1a", cat: 1, catName: "Damage output & boss execution", mult: 1.5, label: "Party damage share & DPS pace", measured: `${d.dps.toFixed(1)} DPS (${d.partyDmgSharePct}% of party damage; ${d.dmgDone.toLocaleString()} total)`, baseW: 7.5, beg: s1aBeg, int: intDrop(s1aBeg, 10) },
    { id: "1b", cat: 1, catName: "Damage output & boss execution", mult: 1.5, label: "Boss encounter DPS & kills", measured: `${d.bossDps.toFixed(1)} boss DPS across ${bossKills}/${bossCount} boss kills`, baseW: 9.0, beg: s1bBeg, int: intDrop(s1bBeg, 11) },
    { id: "1c", cat: 1, catName: "Damage output & boss execution", mult: 1.5, label: "Live combat uptime (corpse-runs excluded)", measured: `${d.activeUptimePct}% active live combat seconds across ${pulls} pulls`, baseW: 6.0, beg: s1cBeg, int: intDrop(s1cBeg, 10) },
    { id: "1d", cat: 1, catName: "Damage output & boss execution", mult: 1.5, label: "Rotation & ability mix", measured: `Top source: ${d.dmgSpells[0]?.name || "Melee"} (${topSpellShare}% share)`, baseW: 4.5, beg: s1dBeg, int: intDrop(s1dBeg, 8) },
    { id: "1e", cat: 1, catName: "Damage output & boss execution", mult: 1.5, polish: true, label: "Offensive cooldown cadence", measured: hasBurstCdAvailable ? `${d.offCdsTotal} major offensive cooldowns logged` : "No max-level burst CD unlocked at current bracket", baseW: 3.0, beg: s1eBeg, int: intDrop(s1eBeg, 9) },

    { id: "2a", cat: 2, catName: "Threat discipline & pull control", mult: 1.5, label: "Opening pull-threat discipline (0 to 3s)", measured: `${d.rippedPulls.length} of ${pulls} pulls took melee aggro in first 3s`, baseW: 8.5, beg: s2aBeg, int: intDrop(s2aBeg, 13) },
    { id: "2b", cat: 2, catName: "Threat discipline & pull control", mult: 1.5, label: "Sustained melee-aggro containment", measured: `${d.meleeTaken} melee hits taken (${(meleeRatioVsTank * 100).toFixed(1)}% of Tank's ${t.meleeTaken})`, baseW: 7.5, beg: s2bBeg, int: intDrop(s2bBeg, 12) },
    { id: "2c", cat: 2, catName: "Threat discipline & pull control", mult: 1.5, label: "Threat & aggro-reset tools", measured: `${d.defensivesTotal} defensive/reset casts; ${d.buffsTotal} utility buffs`, baseW: 5.0, beg: s2cBeg, int: intDrop(s2cBeg, 10) },
    { id: "2d", cat: 2, catName: "Threat discipline & pull control", mult: 1.5, label: "Resource & mana pacing", measured: isManaDps ? `${d.mana.oomPulls.length} pulls <10% mana (min ${d.mana.minManaPct}%); ${d.mana.potions} mana consumables` : "Non-mana DPS", baseW: 4.0, beg: s2dBeg, int: intDrop(s2dBeg, 12) },

    { id: "3a", cat: 3, catName: "Interrupts, stops & utility", mult: 1.25, label: "Interrupts & crowd-control stops", measured: `${d.interrupts} interrupts + ${d.stopsTotal} stun/CC casts`, baseW: 8.0, beg: s3aBeg, int: intDrop(s3aBeg, 12) },
    { id: "3b", cat: 3, catName: "Interrupts, stops & utility", mult: 1.25, label: "Capability-gated dispels & cleanses", measured: dispelNote, baseW: 2.5, beg: s3bBeg, int: intDrop(s3bBeg, 12) },
    { id: "3c", cat: 3, catName: "Interrupts, stops & utility", mult: 1.25, label: "Group buffs & off-healing support", measured: `${d.buffsTotal} buff/utility casts; ${d.offHeals.eff.toLocaleString()} effective off-healing`, baseW: 4.5, beg: s3cBeg, int: intDrop(s3cBeg, 9) },

    { id: "4a", cat: 4, catName: "Mechanics & positioning", mult: 1.5, label: "Frontal cleave & avoidable hazard intake", measured: `${frontalNote} + ${hazardNote} (${d.avoidablePctMaxHpPerMin}% max HP/min vs ${d.medianPeerAvoidablePctPerMin}% peer median)`, baseW: 7.5, beg: s4aBeg, int: intDrop(s4aBeg, 11) },
    { id: "4b", cat: 4, catName: "Mechanics & positioning", mult: 1.25, label: "Total damage intake vs Tank", measured: `${d.dmgTaken.toLocaleString()} total intake (${(dmgRatioVsTank * 100).toFixed(1)}% of Tank)`, baseW: 4.5, beg: s4bBeg, int: intDrop(s4bBeg, 10) },
    { id: "4c", cat: 4, catName: "Mechanics & positioning", mult: 1.25, label: "Boss hazard discipline", measured: `${d.avoidableHazardDmg.toLocaleString()} environmental/ground fire dmg across ${bossCount} bosses`, baseW: 3.0, beg: s4cBeg, int: intDrop(s4cBeg, 8) },

    { id: "5a", cat: 5, catName: "Self-preservation & survival", mult: 1.5, label: "Critical (<30% HP) danger exposure", measured: `${d.dangerDipsCount} sub-30% HP dips across ${pulls} pulls (lowest ${d.minHpPct}% on Pull #${d.minHpPull ?? "?"})`, baseW: 6.0, beg: s5aBeg, int: intDrop(s5aBeg, 9) },
    { id: "5b", cat: 5, catName: "Self-preservation & survival", mult: 1.5, label: "Defensives & self-healing output", measured: `${d.defensivesTotal} defensive casts; ${d.offHeals.selfEff.toLocaleString()} self-healing`, baseW: 5.0, beg: s5bBeg, int: intDrop(s5bBeg, 10) },
    { id: "5c", cat: 5, catName: "Self-preservation & survival", mult: 1.5, label: "Low-HP defensive response rate", measured: `${d.defensivesTotal + d.mana.healPotions} survival buttons used across ${d.dangerDipsCount} danger dips`, baseW: 4.0, beg: s5cBeg, int: intDrop(s5cBeg, 10) },
  ];

  const deathCounts = {
    wipeFaultDeaths: dpsFaultDeaths,
    isolatedDpsFaultDeaths: 0,
    excusedDeaths,
  };

  const scoring = {
    role: "dps",
    ruleset,
    beginner: scoreCriteriaSet(rawCriteria, "beg", penaltySteps, deathCounts, "dps"),
    intermediate: scoreCriteriaSet(rawCriteria, "int", penaltySteps, deathCounts, "dps"),
  };

  return { ...forensics, roleEvaluated: "dps", targetPlayer: d, scoring };
}
