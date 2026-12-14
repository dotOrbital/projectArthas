import { clamp, scoreCriteriaSet } from "./ladder.mjs";

/**
 * v1.3.0 Tank Grader:
 * - Zero death double-counting (deaths removed from raw 0-100 criteria; applied once via -2 step-down)
 * - Disjoint Warrior/Tank buckets: Active Self-Mitigation (2a) vs Attack-Speed/AP Debuffs (2b) vs Sunder/Armor Application (5c)
 * - % Max HP/min environmental/hazard intake (3c) instead of penalizing Tanks for soaking normal boss casts
 */
export function gradeTankRun(forensics, options = {}) {
  const ruleset = options.ruleset === "midnight" ? "midnight" : "forever";
  const tk = forensics.tankForensics;
  const pulls = Math.max(1, forensics.pullCount);

  const tankFaultDeaths = tk.deathAudits.filter((x) => x.tankVerdict === "tank_fault").length;
  const excusedDeaths = tk.deathAudits.filter((x) => x.tankVerdict === "excused").length;
  const penaltySteps = tankFaultDeaths * 2;

  const bossCount = forensics.bossStats.length;
  const bossKills = forensics.bossStats.filter((b) => b.success).length;
  const bossesHighHealerMana = forensics.bossStats.filter((b) => b.entryManaPct !== null && b.entryManaPct >= 70).length;
  const earlyRipRate = tk.nonTankEarlyRips.length / pulls;
  const activeMitPerPull = tk.mitTotal / pulls;
  const debuffShoutPerPull = tk.debuffShoutsTotal / pulls;
  const lowManaPullRate = tk.lowHealerManaPulls / pulls;
  const dipsPer10Pulls = (tk.dangerDipsCount / pulls) * 10;

  // Pillar 1: Threat Control & Pull Anchor (30.0)
  const s1aBeg = clamp(Math.round(35 + tk.partyMeleeSharePct * 0.68), 30, 98);
  const s1bBeg = clamp(Math.round(96 - earlyRipRate * 165), 30, 98);
  const s1cBeg = clamp(Math.round(96 - tk.healerMeleeTaken * 0.55), 30, 98);
  const s1dBeg = clamp(Math.round(64 + Math.min(32, tk.tauntsTotal * 1.4)), 45, 96);

  // Pillar 2: Mitigation, Debuffs & Stability (25.0 — Zero death tautology!)
  const s2aBeg = clamp(Math.round(50 + Math.min(46, activeMitPerPull * 11)), 35, 96);
  const s2bBeg = clamp(Math.round(52 + Math.min(44, debuffShoutPerPull * 10)), 35, 96);
  const s2cBeg = clamp(Math.round(58 + Math.min(36, tk.cdsTotal * 6) + (tk.selfHealEff > 25000 ? 4 : 0)), 42, 96);
  const s2dBeg = clamp(Math.round(94 - dipsPer10Pulls * 5.5 - (tk.minHpPct < 10 ? 5 : 0)), 35, 96);

  // Pillar 3: Interrupts, Stops & Hazard Positioning (15.0)
  const s3aBeg = clamp(Math.round(52 + Math.min(44, tk.interrupts * 3.0)), 35, 96);
  const s3bBeg = clamp(Math.round(58 + Math.min(38, tk.stopsTotal * 2.5)), 40, 96);
  const envPenalty = tk.envDmgTaken > 0 ? Math.min(35, (tk.envDmgTaken / Math.max(1, tk.maxHp)) * 45) : 0;
  const s3cBeg = clamp(Math.round(95 - envPenalty - Math.min(25, tk.avoidablePctMaxHpPerMin * 0.8)), 30, 96);

  // Pillar 4: Pace & Healer Mana Awareness (15.0)
  const s4aBeg = bossCount > 0 ? clamp(Math.round(50 + (bossesHighHealerMana / bossCount) * 46), 35, 96) : 82;
  const s4bBeg = clamp(Math.round(96 - lowManaPullRate * 180), 30, 98);
  const s4cBeg = bossCount > 0 ? clamp(Math.round(55 + (bossKills / bossCount) * 43), 35, 98) : 84;

  // Pillar 5: Tank Damage & Armor Sunders (15.0 — surfaces Sunder Armor per pull!)
  const s5aBeg = clamp(Math.round(52 + tk.partyDmgSharePct * 2.0), 40, 96);
  const s5bBeg = clamp(Math.round(48 + tk.activeUptimePct * 0.56), 40, 96);
  const s5cBeg = tk.className === "Warrior"
    ? clamp(Math.round(42 + Math.min(54, tk.sundersPerPull * 32)), 35, 96)
    : clamp(Math.round(68 + Math.min(26, (tk.buffDebuffsTotal / pulls) * 14)), 45, 96);

  const intDrop = (v, delta = 10) => (v === null ? null : clamp(v - delta, 15, 96));

  const rawCriteria = [
    { id: "1a", cat: 1, catName: "Threat control & pull anchor", mult: 1.5, label: "Party melee containment share", measured: `${tk.partyMeleeSharePct}% of party melee hits absorbed (${tk.meleeTaken} hits)`, baseW: 9.0, beg: s1aBeg, int: intDrop(s1aBeg, 8) },
    { id: "1b", cat: 1, catName: "Threat control & pull anchor", mult: 1.5, label: "Opening pull anchor (0 to 3s)", measured: `${tk.nonTankEarlyRips.length} of ${pulls} pulls had early non-tank melee hits`, baseW: 9.0, beg: s1bBeg, int: intDrop(s1bBeg, 12) },
    { id: "1c", cat: 1, catName: "Threat control & pull anchor", mult: 1.5, label: "Healer protection", measured: `${tk.healerMeleeTaken} melee hits reached healer ${forensics.healer.shortName}`, baseW: 7.5, beg: s1cBeg, int: intDrop(s1cBeg, 10) },
    { id: "1d", cat: 1, catName: "Threat control & pull anchor", mult: 1.5, label: "Taunt & threat-snap usage", measured: `${tk.tauntsTotal} taunt/snap casts logged`, baseW: 4.5, beg: s1dBeg, int: intDrop(s1dBeg, 9) },

    { id: "2a", cat: 2, catName: "Mitigation, debuffs & stability", mult: 1.5, label: "Active self-mitigation cadence", measured: `${tk.mitTotal} Shield Block/active mitigation casts (${activeMitPerPull.toFixed(2)}/pull)`, baseW: 8.5, beg: s2aBeg, int: intDrop(s2aBeg, 10) },
    { id: "2b", cat: 2, catName: "Mitigation, debuffs & stability", mult: 1.5, label: "Attack-speed & AP debuff shouts", measured: `${tk.debuffShoutsTotal} Thunder Clap/Demo/Battle Shout casts (${debuffShoutPerPull.toFixed(2)}/pull)`, baseW: 7.5, beg: s2bBeg, int: intDrop(s2bBeg, 10) },
    { id: "2c", cat: 2, catName: "Mitigation, debuffs & stability", mult: 1.5, label: "Major survival CDs & self-sustain", measured: `${tk.cdsTotal} survival CDs/potions; ${tk.selfHealEff.toLocaleString()} self-healing`, baseW: 5.0, beg: s2cBeg, int: intDrop(s2cBeg, 10) },
    { id: "2d", cat: 2, catName: "Mitigation, debuffs & stability", mult: 1.5, label: "Critical (<25% HP) spike control", measured: `${tk.dangerDipsCount} sub-25% HP spikes across ${pulls} pulls (lowest ${tk.minHpPct}% Pull #${tk.minHpPull ?? "?"})`, baseW: 4.0, beg: s2dBeg, int: intDrop(s2dBeg, 10) },

    { id: "3a", cat: 3, catName: "Interrupts, stops & positioning", mult: 1.25, label: "Interrupts & caster control", measured: `${tk.interrupts} interrupts landed across ${pulls} pulls`, baseW: 7.5, beg: s3aBeg, int: intDrop(s3aBeg, 11) },
    { id: "3b", cat: 3, catName: "Interrupts, stops & positioning", mult: 1.25, label: "Stuns & crowd-control stops", measured: `${tk.stopsTotal} stop/CC casts`, baseW: 4.5, beg: s3bBeg, int: intDrop(s3bBeg, 10) },
    { id: "3c", cat: 3, catName: "Interrupts, stops & positioning", mult: 1.5, label: "Environmental & ground-fire positioning", measured: `${tk.envDmgTaken.toLocaleString()} Lava/environmental dmg; ${tk.avoidableHazardDmg.toLocaleString()} ground/fire hazard dmg`, baseW: 3.0, beg: s3cBeg, int: intDrop(s3cBeg, 11) },

    { id: "4a", cat: 4, catName: "Pace & healer mana awareness", mult: 1.25, label: "Boss pull healer readiness", measured: `${bossesHighHealerMana} of ${bossCount} bosses pulled at >=70% healer mana`, baseW: 6.0, beg: s4aBeg, int: intDrop(s4aBeg, 10) },
    { id: "4b", cat: 4, catName: "Pace & healer mana awareness", mult: 1.25, label: "Trash pull pacing (<20% healer mana)", measured: `${tk.lowHealerManaPulls} of ${pulls} pulls started under 20% healer mana`, baseW: 6.0, beg: s4bBeg, int: intDrop(s4bBeg, 11) },
    { id: "4c", cat: 4, catName: "Pace & healer mana awareness", mult: 1.25, label: "Boss encounter completion", measured: `${bossKills} of ${bossCount} bosses cleared`, baseW: 3.0, beg: s4cBeg, int: intDrop(s4cBeg, 6) },

    { id: "5a", cat: 5, catName: "Tank damage & armor sunders", mult: 1.0, label: "Tank DPS & threat output", measured: `${tk.dps.toFixed(1)} DPS (${tk.partyDmgSharePct}% of party damage; ${tk.shieldDmgDone.toLocaleString()} shield/thorns)`, baseW: 7.5, beg: s5aBeg, int: intDrop(s5aBeg, 8) },
    { id: "5b", cat: 5, catName: "Tank damage & armor sunders", mult: 1.0, label: "Live combat uptime (corpse-runs excluded)", measured: `${tk.activeUptimePct}% active live combat seconds`, baseW: 4.5, beg: s5bBeg, int: intDrop(s5bBeg, 8) },
    { id: "5c", cat: 5, catName: "Tank damage & armor sunders", mult: 1.25, label: "Sunder Armor & armor-reduction cadence", measured: `${tk.sundersTotal} Sunder Armor casts across ${pulls} pulls (${tk.sundersPerPull}/pull)`, baseW: 3.0, beg: s5cBeg, int: intDrop(s5cBeg, 11) },
  ];

  const scoring = {
    role: "tank",
    ruleset,
    beginner: scoreCriteriaSet(rawCriteria, "beg", penaltySteps, { wipeFaultDeaths: tankFaultDeaths, isolatedDpsFaultDeaths: 0, excusedDeaths }, "tank"),
    intermediate: scoreCriteriaSet(rawCriteria, "int", penaltySteps, { wipeFaultDeaths: tankFaultDeaths, isolatedDpsFaultDeaths: 0, excusedDeaths }, "tank"),
  };

  return { ...forensics, roleEvaluated: "tank", targetPlayer: tk, scoring };
}
