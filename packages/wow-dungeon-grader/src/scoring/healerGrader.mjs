import { clamp, scoreCriteriaSet } from "./ladder.mjs";

/**
 * v1.3.0 Healer Grader:
 * - Capability-gated persisted dispellable debuff denominator (excludes Physical bleeds/stuns)
 * - Zero double-counting of deaths (raw criteria score pre-death triage/reaction/positioning; fault deaths step down once)
 */
export function gradeHealerRun(forensics, options = {}) {
  const ruleset = options.ruleset === "midnight" ? "midnight" : "forever";
  const h = forensics.healer;
  const t = forensics.tank;
  const pulls = Math.max(1, forensics.pullCount);

  const wipeFaultDeaths = forensics.deathAudits.filter(
    (d) => (d.victimRole === "Tank" || d.victimRole === "Healer") && d.verdict !== "excused"
  ).length;
  const isolatedDpsFaultDeaths = forensics.deathAudits.filter(
    (d) => d.victimRole === "DPS" && d.verdict === "healer_fault"
  ).length;
  const excusedDeaths = forensics.deathAudits.filter((d) => d.verdict === "excused").length;
  const penaltySteps = wipeFaultDeaths * 2 + isolatedDpsFaultDeaths * 1;

  const totalHealCasts = forensics.healingSpells.reduce((s, sp) => s + sp.casts, 0);
  const longStalls = forensics.dangerEpisodes.filter((ep) => ep.durationSec >= 10).length;
  const unhealedEpisodes = forensics.dangerEpisodes.filter((ep) => ep.healRecv === 0).length;
  const fastSaves = forensics.dangerEpisodes.filter((ep) => ep.firstCastSec !== null && ep.firstCastSec <= 2.5).length;
  const bossCount = forensics.bossStats.length;
  const bossKills = forensics.bossStats.filter((b) => b.success).length;
  const bossesHighMana = forensics.bossStats.filter((b) => b.entryManaPct !== null && b.entryManaPct >= 70).length;
  const ripRate = forensics.rippedPulls.length / pulls;
  const oomCount = forensics.mana.oomPulls.length;
  const dispellableTotal = h.dispellableTotal ?? Object.values(forensics.debuffs).reduce((a, b) => a + b, 0);

  // Pillar 1: Triage & life saving (30.0 — pre-death danger response, zero death double-counting)
  const s1aBeg = clamp(Math.round(86 - unhealedEpisodes * 7 - longStalls * 6 + Math.min(10, fastSaves * 2.5)), 30, 98);
  const s1bBeg = clamp(Math.round(94 - longStalls * 15 - forensics.dangerEpisodes.length * 1.5), 25, 98);
  const s1cBeg = clamp(Math.round(92 - (h.totalOhPct > 25 ? (h.totalOhPct - 25) * 0.8 : 0) - unhealedEpisodes * 3), 35, 98);
  const s1dBeg = clamp(Math.round(86 - longStalls * 8 + Math.min(10, fastSaves * 2)), 30, 96);
  const s1eBeg = totalHealCasts > 0 ? clamp(Math.round(90 - Math.max(0, (forensics.stopcasts / Math.max(1, totalHealCasts + forensics.offensive.totalOffCasts) - 0.12) * 80)), 45, 95) : 75;

  // Pillar 2: Mana, spell ranks & pacing (25.0)
  const s2aBeg = ruleset === "midnight" ? null : clamp(Math.round(50 + forensics.fiveSr.pct * 0.95), 35, 98);
  const s2bBeg = clamp(Math.round(96 - Math.max(0, h.totalOhPct - 12) * 1.2 + (forensics.chainHeal.avgBounce >= 2.3 ? 4 : 0)), 40, 98);
  const s2cBeg = bossCount > 0 ? clamp(Math.round(52 + (bossesHighMana / bossCount) * 42), 35, 96) : 80;
  const s2dBeg = clamp(Math.round(95 - oomCount * 5.2 + Math.min(14, forensics.mana.manaPotions * 4)), 20, 98);

  // Pillar 3: Pull strategy, threat & cooldowns (15.0)
  const s3aBeg = clamp(Math.round(96 - ripRate * 360), 30, 98);
  const s3bBeg = clamp(Math.round(94 - Math.min(60, h.meleeTaken * 0.31)), 30, 96);
  const s3cBeg = bossCount > 0 ? clamp(Math.round(62 + (bossKills / bossCount) * 34), 35, 98) : 80;
  const s3dBeg = clamp(Math.round(64 + Math.min(32, forensics.majorCdCount * 5)), 40, 96);

  // Pillar 4: Dispels, utility & filler (15.0 — capability-gated persisted debuffs)
  const s4aBeg = dispellableTotal >= 5
    ? clamp(Math.round(42 + Math.min(54, (h.dispels / Math.max(1, dispellableTotal * 0.35)) * 54)), 30, 96)
    : null;
  const s4bBeg = clamp(Math.round(76 + Math.min(18, forensics.majorCdCount * 2)), 45, 95);
  const s4cBeg = h.className === "Shaman" ? clamp(Math.round(46 + h.interrupts * 6), 35, 96) : null;
  const lowOffRatio = forensics.offensive.totalOffCasts > 0 ? forensics.offensive.lowManaOffCasts / forensics.offensive.totalOffCasts : 0;
  const s4dBeg = forensics.offensive.totalOffCasts > 0 ? clamp(Math.round(92 - lowOffRatio * 135), 25, 96) : 88;

  // Pillar 5: Self-care & positioning (15.0 — pre-death self-preservation)
  const s5aBeg = clamp(Math.round(94 - (forensics.healerSelf.minHpPct < 30 ? 8 : 0) - (forensics.healerSelf.minHpPct < 15 ? 8 : 0)), 35, 98);
  const s5bBeg = clamp(Math.round(90 - (forensics.healerSelf.minHpPct < 25 ? 8 : 0)), 40, 96);
  const s5cBeg = clamp(Math.round(92 - Math.min(50, h.meleeTaken * 0.21)), 35, 96);
  const hHazardPctMin = ((Object.values(forensics.healerSelf.dmgBySpell).reduce((a, b) => a + b, 0) - h.meleeTaken * 110) / Math.max(1, h.maxHp)) * 100 / Math.max(1, forensics.totalCombatSec / 60);
  const s5dBeg = clamp(Math.round(92 - Math.max(0, hHazardPctMin * 0.6)), 45, 96);

  const intDrop = (v, delta = 11) => (v === null ? null : clamp(v - delta, 15, 96));

  const rawCriteria = [
    { id: "1a", cat: 1, catName: "Triage & life saving", mult: 1.5, label: "Danger reaction latency", measured: `${fastSaves} fast saves (<=2.5s); ${unhealedEpisodes} unhealed danger windows`, baseW: 7.5, beg: s1aBeg, int: intDrop(s1aBeg, 14) },
    { id: "1b", cat: 1, catName: "Triage & life saving", mult: 1.5, label: "Danger recovery slope & duration", measured: `${forensics.dangerEpisodes.length} enemy-damage episodes (${forensics.filteredSelfDips} self-dips filtered); ${longStalls} stalls >=10s`, baseW: 9.0, beg: s1bBeg, int: intDrop(s1bBeg, 14) },
    { id: "1c", cat: 1, catName: "Triage & life saving", mult: 1.5, label: "Multi-target priority compliance", measured: `${t.deaths} tank deaths; ${h.totalOhPct}% total overheal`, baseW: 6.0, beg: s1cBeg, int: intDrop(s1cBeg, 8) },
    { id: "1d", cat: 1, catName: "Triage & life saving", mult: 1.5, label: "Crisis (<25% HP) fast-save rate", measured: `${totalHealCasts} healing casts across ${pulls} pulls`, baseW: 4.5, beg: s1dBeg, int: intDrop(s1dBeg, 12) },
    { id: "1e", cat: 1, catName: "Triage & life saving", mult: 1.5, label: "Stopcasting & stutter control", measured: `${forensics.stopcasts} cancelled casts`, baseW: 3.0, beg: s1eBeg, int: intDrop(s1eBeg, 8) },

    { id: "2a", cat: 2, catName: "Mana, spell ranks & pacing", mult: 1.5, label: "5-Second Rule Spirit tick capture", measured: `${forensics.fiveSr.pct}% of combat (${forensics.fiveSr.fiveSrSec}s / ${forensics.fiveSr.totalCombatSec}s)`, baseW: 7.5, beg: s2aBeg, int: intDrop(s2aBeg, 4) },
    { id: "2b", cat: 2, catName: "Mana, spell ranks & pacing", mult: 1.5, label: "Spell-rank sizing & efficiency", measured: `${h.totalOhPct}% total OH${forensics.chainHeal.casts ? `; ${forensics.chainHeal.avgBounce}x Chain Heal bounce` : ""}`, baseW: 7.5, beg: s2bBeg, int: intDrop(s2bBeg, 3) },
    { id: "2c", cat: 2, catName: "Mana, spell ranks & pacing", mult: 1.5, label: "Inter-pull mana recovery", measured: `${bossesHighMana} of ${bossCount} bosses opened >=70% mana`, baseW: 6.25, beg: s2cBeg, int: intDrop(s2cBeg, 8) },
    { id: "2d", cat: 2, catName: "Mana, spell ranks & pacing", mult: 1.5, label: "OOM prevention & mana potions", measured: `${oomCount} pulls <10% mana (min ${forensics.mana.minManaPct}%); ${forensics.mana.manaPotions} mana consumables`, baseW: 3.75, beg: s2dBeg, int: intDrop(s2dBeg, 13) },

    { id: "3a", cat: 3, catName: "Pull strategy, threat & cooldowns", mult: 1.0, label: "Opening pull-threat discipline (0 to 3s)", measured: `${forensics.rippedPulls.length} of ${pulls} pulls ripped early melee`, baseW: 6.0, beg: s3aBeg, int: intDrop(s3aBeg, 14) },
    { id: "3b", cat: 3, catName: "Pull strategy, threat & cooldowns", mult: 1.0, label: "Aggro leash & melee containment", measured: `${h.meleeTaken} melee hits taken by healer`, baseW: 2.25, beg: s3bBeg, int: intDrop(s3bBeg, 12) },
    { id: "3c", cat: 3, catName: "Pull strategy, threat & cooldowns", mult: 1.0, label: "Boss preparation & execution", measured: `${bossKills} of ${bossCount} bosses cleared`, baseW: 3.0, beg: s3cBeg, int: intDrop(s3cBeg, 10) },
    { id: "3d", cat: 3, catName: "Pull strategy, threat & cooldowns", mult: 1.0, polish: true, label: "Major cooldown cadence", measured: `${forensics.majorCdCount} major cooldowns used`, baseW: 3.75, beg: s3dBeg, int: intDrop(s3dBeg, 6) },

    { id: "4a", cat: 4, catName: "Dispels, utility & filler", mult: 1.0, label: "Capability-gated dispel coverage", measured: `${h.dispels} dispels across ${dispellableTotal} persisted dispellable debuffs`, baseW: 6.75, beg: s4aBeg, int: intDrop(s4aBeg, 12) },
    { id: "4b", cat: 4, catName: "Dispels, utility & filler", mult: 1.0, label: "Buffs & group utility", measured: `${h.className} support kit across ${pulls} pulls`, baseW: 5.25, beg: s4bBeg, int: intDrop(s4bBeg, 10) },
    { id: "4c", cat: 4, catName: "Dispels, utility & filler", mult: 1.0, label: "Interrupts & stops", measured: `${h.interrupts} healer interrupts`, baseW: 1.5, beg: s4cBeg, int: intDrop(s4cBeg, 14) },
    { id: "4d", cat: 4, catName: "Dispels, utility & filler", mult: 1.0, label: "Offensive mana discipline (<60% mana)", measured: `${forensics.offensive.lowManaOffCasts} of ${forensics.offensive.totalOffCasts} offensive casts below 60% mana`, baseW: 1.5, beg: s4dBeg, int: intDrop(s4dBeg, 12) },

    { id: "5a", cat: 5, catName: "Self-care & positioning", mult: 1.5, label: "Personal <40% HP danger exposure", measured: `Lowest personal HP ${forensics.healerSelf.minHpPct}% (Pull #${forensics.healerSelf.minHpPull ?? "?"})`, baseW: 6.0, beg: s5aBeg, int: intDrop(s5aBeg, 6) },
    { id: "5b", cat: 5, catName: "Self-care & positioning", mult: 1.5, label: "Low-HP self-defensive / recovery", measured: `Stabilized through lowest dip (${forensics.healerSelf.minHpPct}% HP)`, baseW: 2.25, beg: s5bBeg, int: intDrop(s5bBeg, 6) },
    { id: "5c", cat: 5, catName: "Self-care & positioning", mult: 1.5, label: "Melee-aggro survival & positioning", measured: `${h.meleeTaken} melee hits taken`, baseW: 2.25, beg: s5cBeg, int: intDrop(s5cBeg, 12) },
    { id: "5d", cat: 5, catName: "Self-care & positioning", mult: 1.5, label: "Spell & ground hazard avoidance", measured: `${h.deaths} avoidable hazard deaths`, baseW: 4.5, beg: s5dBeg, int: intDrop(s5dBeg, 6) },
  ];

  const deathCounts = { wipeFaultDeaths, isolatedDpsFaultDeaths, excusedDeaths };
  const scoring = {
    role: "healer",
    ruleset,
    beginner: scoreCriteriaSet(rawCriteria, "beg", penaltySteps, deathCounts, "healer"),
    intermediate: scoreCriteriaSet(rawCriteria, "int", penaltySteps, deathCounts, "healer"),
  };

  return { ...forensics, roleEvaluated: "healer", scoring };
}
