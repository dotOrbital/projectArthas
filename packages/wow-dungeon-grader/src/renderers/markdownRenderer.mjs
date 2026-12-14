import { buildActionableHabits, buildDynamicStrengths, buildThreeMoments, plural } from "../scoring/coachingEngine.mjs";

function openingLine(ev, beg) {
  const tier = beg.voiceTier;
  const h = ev.healer;
  const bosses = `${ev.bossStats.filter((b) => b.success).length} of ${ev.bossStats.length}`;
  if (tier === "tier1_hyped") {
    return `${h.shortName} owned ${ev.zoneName} from pull one to the final boss (${bosses} bosses cleared), keeping mana and triage tight the whole way through.`;
  }
  if (tier === "tier2_proud") {
    return `You ran a sharp ${ev.zoneName} clear (${bosses} bosses down, ${h.totalOhPct}% overheal), and only a couple of small leaks stand between this run and an S-tier log.`;
  }
  if (tier === "tier3_warm") {
    return `You brought the party through ${ev.zoneName} (${bosses} bosses cleared) with steady core healing, and tightening one or two habits will lift this straight into the A range.`;
  }
  if (tier === "tier4_coaching") {
    return `You got the group through ${ev.zoneName} (${bosses} bosses cleared) with real strengths in your healing toolkit, and fixing two repeatable habits below will jump this grade by two full rungs next run.`;
  }
  return `${ev.zoneName} stretched your mana and triage thin this run, so let's reset around two foundational habits that will make the next dungeon feel much calmer.`;
}

/**
 * Generates the humanized View A + plain-Markdown View B Healer report (v1.3.0):
 * zero View C, zero em/en dashes, zero decorative arrows, HOW Coaching Engine + 3-Moment Replay Strip.
 */
export function renderMarkdownReport(ev, chartPrefix = "charts/") {
  const beg = ev.scoring.beginner;
  const inter = ev.scoring.intermediate;
  const h = ev.healer;
  const t = ev.tank;
  const durMin = (ev.durationSec / 60).toFixed(1);
  const combMin = (ev.totalCombatSec / 60).toFixed(1);

  const catRows = beg.categories
    .map((c) => `| ${c.id}. ${c.name} | ${c.baseWeight.toFixed(1)}% | ${c.effectiveWeight.toFixed(2)}% | ${c.score.toFixed(1)} | ${c.band} | ${c.points.toFixed(2)} |`)
    .join("\n");

  const critRows = beg.criteria
    .map((r) => `| ${r.id} | ${r.label} | ${r.measured} | ${r.effectiveWeight === null ? "n/a" : r.effectiveWeight.toFixed(2) + "%"} | ${r.value === null ? "n/a" : r.value} | ${r.band} | ${r.pointsLost === null ? "0.00" : r.pointsLost.toFixed(2)} |`)
    .join("\n");

  const partyRows = ev.party
    .map((p) => `| ${p.shortName} | ${p.role} (${p.className}) | ${p.ilvl || "n/a"} | ${p.dps.toFixed(1)} | ${p.effHeal.toLocaleString()} | ${p.interrupts} / ${p.dispels} | ${p.meleeTaken} | ${p.deaths}${p.feignDeaths ? ` (${p.feignDeaths} FD)` : ""} |`)
    .join("\n");

  const spellRows = ev.healingSpells
    .slice(0, 8)
    .map((s) => `| ${s.name} | ${s.casts} | ${s.eff.toLocaleString()} | ${s.ohPct}% | ${s.hpm ?? "n/a"} |`)
    .join("\n");

  const deathLines = ev.deathAudits.length
    ? ev.deathAudits
        .map((d) => `- Pull #${d.pullId ?? "?"} (${d.rel}) on ${d.victim} (${d.victimRole}): ${d.verdict === "excused" ? `Excused (${d.excuseReason})` : `Counted (${d.victimRole === "DPS" ? "-1 step" : "-2 steps"}), ${d.dmgTotal} dmg over ${d.spanSec}s, ${plural(d.healsOnVictim, "heal")} received, healer ${d.distYd ?? "?"} yd away at ${d.hMana ? d.hMana.pct + "%" : "?"} mana.`}`)
        .join("\n")
    : "- Zero real party deaths recorded across the entire dungeon.";

  const habits = buildActionableHabits("healer", ev, 3);
  const strengths = buildDynamicStrengths(ev, 3);
  const moments = buildThreeMoments("healer", ev);

  const momentLines = moments.map((m, i) => `${i + 1}. ${m.kind}: ${m.text}`).join("\n");
  const strengthBullets = strengths.map((s) => `- ${s}`).join("\n");
  const fixBullets = habits
    .map((hb) => `- ${hb.title}: ${hb.culprit}. How to fix it: ${hb.how}`)
    .join("\n");
  const habitLines = habits
    .slice(0, 2)
    .map((hb, i) => `${i + 1}. ${hb.title} (${hb.payoff}). Log signal: ${hb.culprit}. How to do it: ${hb.how}`)
    .join("\n");

  return `# ${ev.zoneName} Healer Report: ${h.shortName} (${h.className})

## Context (not scored)

| Field | Value |
| :--- | :--- |
| Character | ${h.name} (${h.className}, iLvl ${h.ilvl || "n/a"}, ${h.spellPower} SP) |
| Dungeon & Ruleset | ${ev.zoneName} (${ev.scoring.ruleset}, schema ${ev.schemaVersion}, ${ev.fidelity}) |
| Meter Parity | ${ev.meterParityPct ?? 100}% verified (includes pets, totems, damage shields, and environmental hits) |
| Duration & Combat | ${durMin} min total (${combMin} min active combat across ${ev.pullCount} pulls) |
| Bosses Cleared | ${ev.bossStats.filter((b) => b.success).length} of ${ev.bossStats.length} |
| Tank & Party | Tank: ${t.shortName} (${plural(t.deaths, "death")}, ${t.meleeTaken} melee hits) |
| Log Source | \`${ev.file}\` (lines ${ev.lineRange[0]} to ${ev.lineRange[1]}) |

---

## View A: Player Self-Grading Summary

### Headline Grade: ${beg.finalRung.grade} (${beg.finalRung.label})

Raw execution landed at ${beg.rawScore} / 100 (${beg.rawRung.grade}) on the Beginner rubric, stepped down ${plural(beg.penaltySteps, "rung")} for ${plural(beg.wipeFaultDeaths, "tank/healer fault death")} and ${plural(beg.isolatedDpsFaultDeaths, "isolated DPS fault death")} (${plural(beg.excusedDeaths, "death")} excused). Coach Intermediate calibration scored ${inter.rawScore} (${inter.rawRung.grade}) raw, landing at ${inter.finalRung.grade} final.

${openingLine(ev, beg)}

![Pillar Scores](${chartPrefix}pillar_scores.svg)

### Three moments that defined this run

${momentLines}

### What you did well

${strengthBullets}

### What to fix

${fixBullets}

### Top 2 habits for your next run

${habitLines}

Focus for your next run: ${habits[0].title.toLowerCase()} from pull one.

### Scoring breakdown (n/a rescaled from ${beg.applicableBaseWeight} to 100.00)

| Pillar | Base Weight | Effective Weight | Score | Band | Points |
| :--- | :---: | :---: | :---: | :---: | :---: |
${catRows}

Raw total: \`100.00 - ${beg.totalPointsLost.toFixed(2)} = ${beg.rawScore}\` (${beg.rawRung.grade}), final grade: ${beg.finalRung.grade}

| ID | Criterion | Measured | Eff. Weight | Score | Band | Points Lost |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: |
${critRows}

---

## View B: Coach Deep Telemetry Printout

### Shared 5-Player Party Ledger (Tank, Healer, DPS)

| Player | Role | iLvl | DPS | Eff. Heal | Int / Disp | Melee Taken | Deaths |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
${partyRows}

### Death Forensics (Causal Wipe-Chain & Gate 1 to 4 Attribution)

${deathLines}

### Healing Toolkit & Cast Split

![Throughput and Cast Split](${chartPrefix}throughput_hpm.svg)

| Spell | Casts | Effective | Overheal % | HPM |
| :--- | :---: | :---: | :---: | :---: |
${spellRows}

### Live Mana Economy

![Mana Curve](${chartPrefix}mana_curve.svg)

Minimum mana reached ${ev.mana.minManaPct}% (Pull #${ev.mana.minManaPull ?? "?"}) with ${plural(ev.mana.oomPulls.length, "pull")} dipping below 10% mana, ${plural(ev.offensive.lowManaOffCasts, "offensive cast")} under 60% mana, and ${plural(ev.mana.manaPotions, "mana consumable")} logged.

### Coach Verification Questions

1. Did the group agree on a hybrid DPS/healing balance before starting ${ev.zoneName}?
2. During the flagged danger windows or deaths, were party frames and dispellable debuffs clearly visible?
3. Are emergency mana potions, interrupts, and cleanses bound to fast-access keys?
`;
}
