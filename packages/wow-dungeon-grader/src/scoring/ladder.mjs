export const GRADE_LADDER = [
  { min: 97.0, idx: 13, grade: "S+", label: "Benchmark Execution", tankLabel: "Benchmark Anchor", dpsLabel: "Benchmark Throughput & Control" },
  { min: 93.0, idx: 12, grade: "S",  label: "Dominant Run Control", tankLabel: "Dominant Pull Command", dpsLabel: "Dominant Dungeon Carry" },
  { min: 90.0, idx: 11, grade: "S-", label: "Sharp & Proactive", tankLabel: "Sharp & Proactive Tanking", dpsLabel: "Sharp & Disciplined DPS" },
  { min: 87.0, idx: 10, grade: "A+", label: "Very Strong Anchor", tankLabel: "Rock-Solid Frontline", dpsLabel: "High-Impact Dungeon DPS" },
  { min: 83.0, idx: 9,  grade: "A",  label: "Reliable Dungeon Healer", tankLabel: "Reliable Dungeon Tank", dpsLabel: "Reliable Dungeon DPS" },
  { min: 80.0, idx: 8,  grade: "A-", label: "Solid Fundamentals", tankLabel: "Solid Tank Fundamentals", dpsLabel: "Solid DPS Fundamentals" },
  { min: 77.0, idx: 7,  grade: "B+", label: "Dependable with Minor Leaks", tankLabel: "Dependable with Minor Leaks", dpsLabel: "Dependable with Minor Leaks" },
  { min: 73.0, idx: 6,  grade: "B",  label: "Serviceable Dungeon Pace", tankLabel: "Steady Pull Control", dpsLabel: "Steady Dungeon Output" },
  { min: 70.0, idx: 5,  grade: "B-", label: "Uneven Mana or Reaction Windows", tankLabel: "Uneven Mitigation or Pull Pacing", dpsLabel: "Uneven Positioning or Utility" },
  { min: 67.0, idx: 4,  grade: "C+", label: "Reactive & Strained", tankLabel: "Reactive Frontline Control", dpsLabel: "Scrappy Output with Mechanics Leaks" },
  { min: 63.0, idx: 3,  grade: "C",  label: "Frequent Recovery Scrambles", tankLabel: "Frequent Threat or Survival Scrambles", dpsLabel: "Frequent Positioning or Threat Leaks" },
  { min: 60.0, idx: 2,  grade: "C-", label: "Fragile Fundamentals", tankLabel: "Fragile Mitigation Fundamentals", dpsLabel: "Fragile Mechanics Fundamentals" },
  { min: 50.0, idx: 1,  grade: "D",  label: "Needs Core Toolkit Reset", tankLabel: "Needs Core Tanking Reset", dpsLabel: "Needs Core DPS Toolkit Reset" },
  { min: 0.0,  idx: 0,  grade: "F",  label: "Full Fundamentals Rebuild", tankLabel: "Full Tanking Rebuild", dpsLabel: "Full DPS Fundamentals Rebuild" },
];

function labelForRole(row, role = "healer") {
  if (role === "tank") return row.tankLabel || row.label;
  if (role === "dps") return row.dpsLabel || row.label;
  return row.label;
}

export function bandOf(v) {
  if (v === null || v === undefined) return "n/a";
  if (v >= 85) return "Strong";
  if (v >= 70) return "Solid";
  if (v >= 45) return "Developing";
  return "Needs work";
}

export function rungForScore(score, role = "healer") {
  for (const r of GRADE_LADDER) {
    if (score >= r.min) return { idx: r.idx, grade: r.grade, label: labelForRole(r, role) };
  }
  const last = GRADE_LADDER[GRADE_LADDER.length - 1];
  return { idx: 0, grade: "F", label: labelForRole(last, role) };
}

export function rungByIndex(idx, role = "healer") {
  const clamped = Math.max(0, Math.min(13, idx));
  const found = GRADE_LADDER.find((r) => r.idx === clamped) || GRADE_LADDER[GRADE_LADDER.length - 1];
  return { idx: found.idx, grade: found.grade, label: labelForRole(found, role) };
}

export function voiceTierForGrade(grade) {
  if (["S+", "S", "S-"].includes(grade)) return "tier1_hyped";
  if (["A+", "A", "A-"].includes(grade)) return "tier2_proud";
  if (["B+", "B", "B-"].includes(grade)) return "tier3_warm";
  if (["C+", "C", "C-"].includes(grade)) return "tier4_coaching";
  return "tier5_reset";
}

export function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

export function scoreCriteriaSet(rawCriteria, bracketKey, penaltySteps = 0, deathCounts = {}, role = "healer") {
  const applicableBase = rawCriteria
    .filter((c) => c[bracketKey] !== null && c[bracketKey] !== undefined)
    .reduce((s, c) => s + c.baseW, 0);
  const scale = applicableBase > 0 ? 100 / applicableBase : 1;

  const rows = rawCriteria.map((c) => {
    const val = c[bracketKey];
    const effW = val === null ? null : +(c.baseW * scale).toFixed(2);
    const ptsEarned = val === null ? null : +(effW * (val / 100)).toFixed(2);
    const ptsLost = val === null ? null : +(effW * ((100 - val) / 100)).toFixed(2);
    const fixPriority = val === null || val >= 85 ? 0 : +(ptsLost * c.mult).toFixed(2);
    return {
      ...c,
      band: bandOf(val),
      value: val,
      effectiveWeight: effW,
      pointsEarned: ptsEarned,
      pointsLost: ptsLost,
      fixPriority,
    };
  });

  const catIds = [...new Set(rawCriteria.map((c) => c.cat))].sort((a, b) => a - b);
  const categories = catIds.map((catId) => {
    const items = rawCriteria.filter((c) => c.cat === catId);
    const appItems = items.filter((c) => c[bracketKey] !== null && c[bracketKey] !== undefined);
    const baseCatW = +items.reduce((s, c) => s + c.baseW, 0).toFixed(2);
    const appCatW = appItems.reduce((s, c) => s + c.baseW, 0);
    const effCatW = +(appCatW * scale).toFixed(2);
    const catScore = appCatW > 0
      ? +(appItems.reduce((s, c) => s + c[bracketKey] * c.baseW, 0) / appCatW).toFixed(1)
      : null;
    const catPts = +(appItems.reduce((s, c) => s + (c.baseW * scale) * (c[bracketKey] / 100), 0)).toFixed(2);
    return {
      id: catId,
      name: items[0].catName,
      baseWeight: baseCatW,
      effectiveWeight: effCatW,
      score: catScore,
      band: bandOf(catScore),
      points: catPts,
    };
  });

  const sumLost = +rows.filter((r) => r.pointsLost !== null).reduce((s, r) => s + r.pointsLost, 0).toFixed(2);
  const rawScore = +clamp(100 - sumLost, 0, 100).toFixed(1);
  const sumEffW = +rows.filter((r) => r.effectiveWeight !== null).reduce((s, r) => s + r.effectiveWeight, 0).toFixed(2);
  const rawRung = rungForScore(rawScore, role);
  const finalRung = rungByIndex(rawRung.idx - penaltySteps, role);

  const rankedFixes = rows
    .filter((r) => r.value !== null && r.value < 85 && !r.polish)
    .sort((a, b) => b.fixPriority - a.fixPriority);

  return {
    applicableBaseWeight: +applicableBase.toFixed(2),
    scaleFactor: +scale.toFixed(4),
    sumEffectiveWeight: sumEffW,
    rawScore,
    totalPointsLost: sumLost,
    rawRung,
    penaltySteps,
    wipeFaultDeaths: deathCounts.wipeFaultDeaths || 0,
    isolatedDpsFaultDeaths: deathCounts.isolatedDpsFaultDeaths || 0,
    excusedDeaths: deathCounts.excusedDeaths || 0,
    finalRung,
    voiceTier: voiceTierForGrade(finalRung.grade),
    categories,
    criteria: rows,
    topFixes: rankedFixes.slice(0, 6).map((r) => ({
      id: r.id,
      cat: r.cat,
      label: r.label,
      measured: r.measured,
      ptsLost: r.pointsLost,
      mult: r.mult,
      priority: r.fixPriority,
    })),
  };
}
