import { buildActionableHabits, buildDynamicStrengths, buildThreeMoments, plural } from "../scoring/coachingEngine.mjs";

const P = {
  paper: "#f5f0e6",
  sheet: "#faf7f0",
  recessed: "#ebe3d3",
  ink: "#1c1917",
  inkSec: "#534d46",
  inkMuted: "#6b635a",
  rule: "#cfc5b4",
  ruleStrong: "#9c9180",
  slate: "#1e3a5f",
  pine: "#1f5e3b",
  ochre: "#8c5a10",
  vermilion: "#a83222",
};

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const bandColor = (score) => (score >= 85 ? P.pine : score >= 70 ? P.slate : score >= 45 ? P.ochre : P.vermilion);

export function renderDpsSvgCharts(ev) {
  const beg = ev.scoring.beginner;
  const inter = ev.scoring.intermediate;
  const d = ev.targetPlayer;

  const pillarScores = (() => {
    const W = 820, H = 340, left = 248, right = 738, barW = right - left, rowStart = 96, rowGap = 44;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Plus Jakarta Sans, Segoe UI, system-ui, sans-serif">
  <rect width="${W}" height="${H}" fill="${P.paper}" />
  <rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="${P.sheet}" stroke="${P.rule}" stroke-width="1" />
  <text x="32" y="44" fill="${P.ink}" font-family="Georgia, serif" font-size="18" font-weight="700">DPS Pillar Scores: ${esc(d.shortName)} (${esc(ev.zoneName)}, ${esc(d.className)})</text>
  <text x="32" y="64" fill="${P.inkMuted}" font-size="11.5">Beginner bars colored by band; dark diamonds mark Intermediate calibration</text>
  <rect x="614" y="24" width="176" height="46" fill="${P.paper}" stroke="${P.ink}" stroke-width="1.5" />
  <text x="702" y="44" text-anchor="middle" fill="${P.ochre}" font-family="Georgia, serif" font-size="15" font-weight="700">GRADE: ${esc(beg.finalRung.grade)}</text>
  <text x="702" y="60" text-anchor="middle" fill="${P.inkSec}" font-size="10.5">Raw ${beg.rawScore} (${esc(beg.rawRung.grade)}) | -${beg.penaltySteps} steps</text>\n`;

    for (const tick of [0, 25, 50, 70, 85, 100]) {
      const x = left + (tick / 100) * barW;
      svg += `  <line x1="${x.toFixed(1)}" y1="84" x2="${x.toFixed(1)}" y2="${rowStart + 5 * rowGap - 14}" stroke="${tick === 70 || tick === 85 ? P.ruleStrong : P.rule}" stroke-dasharray="${tick === 70 || tick === 85 ? "4,3" : "none"}" stroke-width="1" />
  <text x="${x.toFixed(1)}" y="${rowStart + 5 * rowGap + 2}" text-anchor="middle" fill="${P.inkMuted}" font-size="10">${tick}</text>\n`;
    }
    for (let i = 0; i < beg.categories.length; i++) {
      const b = beg.categories[i], it = inter.categories[i], y = rowStart + i * rowGap;
      const fill = bandColor(b.score), w = (b.score / 100) * barW, ix = left + (it.score / 100) * barW;
      svg += `  <text x="32" y="${y + 15}" fill="${P.ink}" font-size="12.5" font-weight="600">${i + 1}. ${esc(b.name)}</text>
  <text x="32" y="${y + 29}" fill="${P.inkMuted}" font-size="10">Weight ${b.effectiveWeight.toFixed(1)}% (${b.points.toFixed(1)} pts)</text>
  <rect x="${left}" y="${y + 4}" width="${barW}" height="18" rx="2" fill="${P.recessed}" />
  <rect x="${left}" y="${y + 4}" width="${w.toFixed(1)}" height="18" rx="2" fill="${fill}" />
  <polygon points="${ix.toFixed(1)},${y + 6} ${(ix + 5).toFixed(1)},${y + 13} ${ix.toFixed(1)},${y + 20} ${(ix - 5).toFixed(1)},${y + 13}" fill="${P.ink}" stroke="${P.sheet}" stroke-width="1.2" />
  <text x="${right + 10}" y="${y + 17}" fill="${fill}" font-size="12.5" font-weight="700">${b.score.toFixed(1)}</text>\n`;
    }
    svg += `</svg>`;
    return svg;
  })();

  const damageBreakdown = (() => {
    const W = 860, H = 340;
    const top = d.dmgSpells.slice(0, 5);
    const maxVal = Math.max(1000, ...top.map((s) => s.total)) * 1.15;
    const cols = [P.slate, P.pine, P.ochre, P.vermilion, P.ruleStrong];
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Plus Jakarta Sans, Segoe UI, system-ui, sans-serif">
  <rect width="${W}" height="${H}" fill="${P.paper}" />
  <rect x="14" y="14" width="510" height="${H - 28}" fill="${P.sheet}" stroke="${P.rule}" stroke-width="1" />
  <text x="30" y="42" fill="${P.ink}" font-family="Georgia, serif" font-size="16" font-weight="700">Top Damage Sources (${d.dmgDone.toLocaleString()} Total)</text>
  <text x="30" y="60" fill="${P.inkMuted}" font-size="11">${d.dps.toFixed(1)} overall DPS | ${d.bossDps.toFixed(1)} boss DPS | ${d.partyDmgSharePct}% party share</text>\n`;

    const lx = 200, lw = 245, sy = 88, sgap = 46;
    top.forEach((s, i) => {
      const y = sy + i * sgap;
      const w = (s.total / maxVal) * lw;
      svg += `  <text x="30" y="${y + 12}" fill="${P.ink}" font-size="12" font-weight="600">${esc(s.name)}</text>
  <text x="30" y="${y + 25}" fill="${P.inkMuted}" font-size="9.5">${s.hits} hits | avg ${s.avgHit} | ${s.sharePct}%</text>
  <rect x="${lx}" y="${y + 3}" width="${lw}" height="16" rx="2" fill="${P.recessed}" />
  <rect x="${lx}" y="${y + 3}" width="${Math.max(4, w).toFixed(1)}" height="16" rx="2" fill="${cols[i % cols.length]}" />
  <text x="${lx + lw + 8}" y="${y + 15}" fill="${P.ink}" font-size="11.5" font-weight="600">${(s.total / 1000).toFixed(1)}k</text>\n`;
    });

    const rx = 540, rw = 306;
    const maxP = Math.max(10, ...ev.party.map((p) => p.dps)) * 1.18;
    svg += `  <rect x="${rx}" y="14" width="${rw}" height="${H - 28}" fill="${P.sheet}" stroke="${P.rule}" stroke-width="1" />
  <text x="${rx + 18}" y="42" fill="${P.ink}" font-family="Georgia, serif" font-size="16" font-weight="700">Party DPS Pace</text>
  <text x="${rx + 18}" y="60" fill="${P.inkMuted}" font-size="11">Active combat DPS across all 5 roles</text>\n`;
    ev.party.slice(0, 5).forEach((p, i) => {
      const y = 88 + i * 46;
      const w = (p.dps / maxP) * (rw - 86);
      const col = p.shortName === d.shortName ? P.ochre : P.slate;
      svg += `  <text x="${rx + 18}" y="${y + 11}" fill="${P.ink}" font-size="11.5" font-weight="${p.shortName === d.shortName ? "700" : "500"}">${esc(p.shortName)} (${esc(p.role)})</text>
  <rect x="${rx + 18}" y="${y + 18}" width="${rw - 86}" height="14" rx="2" fill="${P.recessed}" />
  <rect x="${rx + 18}" y="${y + 18}" width="${Math.max(4, w).toFixed(1)}" height="14" rx="2" fill="${col}" />
  <text x="${rx + rw - 60}" y="${y + 29}" fill="${col}" font-size="11" font-weight="700">${p.dps.toFixed(1)}</text>\n`;
    });
    svg += `</svg>`;
    return svg;
  })();

  const resourceCurve = (() => {
    const W = 860, H = 310, x0 = 56, x1 = 830, y0 = 74, y1 = 248;
    const maxMin = Math.max(5, Math.ceil(ev.durationSec / 60));
    const mx = (m) => x0 + (Math.min(maxMin, m) / maxMin) * (x1 - x0);
    const my = (pct) => y1 - (pct / 100) * (y1 - y0);
    const series = d.mana.manaSeries.length ? d.mana.manaSeries : [{ min: 0, pct: 100 }, { min: maxMin, pct: 100 }];
    const pts = series.map((p) => `${mx(p.min).toFixed(1)},${my(p.pct).toFixed(1)}`).join(" ");
    const areaPts = `${mx(series[0].min).toFixed(1)},${y1} ${pts} ${mx(series[series.length - 1].min).toFixed(1)},${y1}`;

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Plus Jakarta Sans, Segoe UI, system-ui, sans-serif">
  <rect width="${W}" height="${H}" fill="${P.paper}" />
  <rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="${P.sheet}" stroke="${P.rule}" stroke-width="1" />
  <text x="32" y="42" fill="${P.ink}" font-family="Georgia, serif" font-size="17" font-weight="700">Mana &amp; Resource Curve: ${esc(d.shortName)} (${ev.pullCount} Pulls)</text>
  <text x="32" y="60" fill="${P.inkMuted}" font-size="11.5">OOM pulls (&lt;10%): ${d.mana.oomPulls.length} | Min mana: ${d.mana.minManaPct}% | Early threat rips (0-3s): ${d.rippedPulls.length}</text>
  <rect x="${x0}" y="${my(10).toFixed(1)}" width="${x1 - x0}" height="${(y1 - my(10)).toFixed(1)}" fill="${P.vermilion}" fill-opacity="0.10" />\n`;

    for (const pct of [0, 10, 50, 100]) {
      const y = my(pct);
      const col = pct === 10 ? P.vermilion : P.rule;
      svg += `  <line x1="${x0}" y1="${y.toFixed(1)}" x2="${x1}" y2="${y.toFixed(1)}" stroke="${col}" stroke-dasharray="${pct === 10 ? "5,4" : "none"}" stroke-width="1" />
  <text x="${x0 - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${pct === 10 ? P.vermilion : P.inkMuted}" font-size="10">${pct}%</text>\n`;
    }
    const step = maxMin <= 20 ? 4 : maxMin <= 45 ? 10 : 15;
    for (let m = 0; m <= maxMin; m += step) {
      const x = mx(m);
      svg += `  <line x1="${x.toFixed(1)}" y1="${y0}" x2="${x.toFixed(1)}" y2="${y1}" stroke="${P.rule}" stroke-opacity="0.55" stroke-width="1" />
  <text x="${x.toFixed(1)}" y="${y1 + 16}" text-anchor="middle" fill="${P.inkMuted}" font-size="10">${m}m</text>\n`;
    }
    for (const b of ev.bossStats.slice(0, 9)) {
      const x = mx(b.relMin);
      svg += `  <line x1="${x.toFixed(1)}" y1="${y0}" x2="${x.toFixed(1)}" y2="${y1}" stroke="${P.ruleStrong}" stroke-dasharray="3,3" stroke-width="1" />
  <text x="${x.toFixed(1)}" y="${y0 - 5}" text-anchor="middle" fill="${P.inkSec}" font-size="8.5">${esc(b.name.split(" ")[0])}</text>\n`;
    }
    svg += `  <polygon points="${areaPts}" fill="${P.slate}" fill-opacity="0.09" />
  <polyline points="${pts}" fill="none" stroke="${P.slate}" stroke-width="2" stroke-linejoin="round" />\n`;
    svg += `</svg>`;
    return svg;
  })();

  return { pillarScores, damageBreakdown, resourceCurve };
}

export function renderDpsMarkdownReport(ev, chartPrefix = "charts/") {
  const beg = ev.scoring.beginner;
  const inter = ev.scoring.intermediate;
  const d = ev.targetPlayer;
  const t = ev.tank;
  const durMin = (ev.durationSec / 60).toFixed(1);
  const combMin = (ev.totalCombatSec / 60).toFixed(1);
  const bossKills = ev.bossStats.filter((b) => b.success).length;

  const catRows = beg.categories
    .map((c) => `| ${c.id}. ${c.name} | ${c.baseWeight.toFixed(1)}% | ${c.effectiveWeight.toFixed(2)}% | ${c.score.toFixed(1)} | ${c.band} | ${c.points.toFixed(2)} |`)
    .join("\n");

  const critRows = beg.criteria
    .map((r) => `| ${r.id} | ${r.label} | ${r.measured} | ${r.effectiveWeight === null ? "n/a" : r.effectiveWeight.toFixed(2) + "%"} | ${r.value === null ? "n/a" : r.value} | ${r.band} | ${r.pointsLost === null ? "0.00" : r.pointsLost.toFixed(2)} |`)
    .join("\n");

  const partyRows = ev.party
    .map((p) => `| ${p.shortName} | ${p.role} (${p.className}) | ${p.ilvl || "n/a"} | ${p.dps.toFixed(1)} | ${p.dmgDone.toLocaleString()}${p.petDmgDone ? ` (${(p.petDmgDone / 1000).toFixed(1)}k pet)` : ""} | ${p.interrupts} / ${p.dispels} | ${p.meleeTaken} | ${p.deaths}${p.feignDeaths ? ` (${p.feignDeaths} FD)` : ""} |`)
    .join("\n");

  const dmgRows = d.dmgSpells
    .slice(0, 10)
    .map((s) => `| ${s.name} | ${s.hits} | ${s.total.toLocaleString()} | ${s.avgHit} | ${s.sharePct}% |`)
    .join("\n");

  const deathLines = d.deathAudits.length
    ? d.deathAudits
        .map((x) => `- Pull #${x.pullId ?? "?"} (${x.rel}${x.bossName ? " " + x.bossName : ""}): ${x.dpsVerdict === "dps_fault" ? "Counted (-2 steps)" : "Excused (0 steps)"} because ${x.dpsReason}. Took ${x.dmgTotal} dmg over ${x.spanSec}s (${plural(x.healsOnVictim, "heal")} received).`)
        .join("\n")
    : "- Zero deaths recorded for " + d.shortName + " across the entire dungeon.";

  const habits = buildActionableHabits("dps", ev, 3);
  const strengths = buildDynamicStrengths(ev, 3);
  const moments = buildThreeMoments("dps", ev);
  const momentLines = moments.map((m, i) => `${i + 1}. ${m.kind}: ${m.text}`).join("\n");
  const strengthBullets = strengths.map((s) => `- ${s}`).join("\n");
  const fixBullets = habits
    .map((hb) => `- ${hb.title}: ${hb.culprit}. How to fix it: ${hb.how}`)
    .join("\n");
  const habitLines = habits
    .slice(0, 2)
    .map((hb, i) => `${i + 1}. ${hb.title} (${hb.payoff}). Log signal: ${hb.culprit}. How to do it: ${hb.how}`)
    .join("\n");

  return `# ${ev.zoneName} DPS Report: ${d.shortName} (${d.className})

## Context (not scored)

| Field | Value |
| :--- | :--- |
| Character | ${d.name} (${d.className} DPS, iLvl ${d.ilvl || "n/a"}, ${d.maxHp.toLocaleString()} HP) |
| Dungeon & Ruleset | ${ev.zoneName} (${ev.scoring.ruleset}, schema ${ev.schemaVersion}, ${ev.fidelity}) |
| Meter Parity | ${ev.meterParityPct ?? 100}% verified (includes pet damage, damage shields, environmental hits, and Feign Death filter) |
| Duration & Combat | ${durMin} min total (${combMin} min active combat across ${ev.pullCount} pulls) |
| Bosses Cleared | ${bossKills} of ${ev.bossStats.length} |
| Tank & Healer | Tank: ${t.shortName} (${t.className}, ${t.meleeTaken} melee hits) / Healer: ${ev.healer.shortName} (${ev.healer.className}) |
| Log Source | \`${ev.file}\` (lines ${ev.lineRange[0]} to ${ev.lineRange[1]}) |

---

## View A: Player Self-Grading Summary

### Headline Grade: ${beg.finalRung.grade} (${beg.finalRung.label})

Raw execution landed at ${beg.rawScore} / 100 (${beg.rawRung.grade}) on the Beginner DPS rubric, stepped down ${plural(beg.penaltySteps, "rung")} for ${plural(beg.wipeFaultDeaths, "preventable DPS death")} (${plural(beg.excusedDeaths, "death")} excused). Coach Intermediate calibration scored ${inter.rawScore} (${inter.rawRung.grade}) raw, landing at ${inter.finalRung.grade} final.

You cleared ${bossKills} of ${ev.bossStats.length} bosses in ${ev.zoneName} while putting up ${d.dps.toFixed(1)} overall DPS (${d.partyDmgSharePct}% of total party damage) and ${d.bossDps.toFixed(1)} boss DPS. Focus on the two priority habits below and this run climbs fast.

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

| Player | Role | iLvl | DPS | Total Dmg | Int / Disp | Melee Taken | Deaths |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
${partyRows}

### Damage Breakdown & Party Pace

![Damage Breakdown](${chartPrefix}damage_breakdown.svg)

| Ability | Hits | Total Damage | Avg Hit | Share % |
| :--- | :---: | :---: | :---: | :---: |
${dmgRows}

### 3-Bucket Damage Intake, Threat & Utility Audit

- Positioning & hazard intake: ${d.frontalCleaveDmg.toLocaleString()} frontal Cleave/cone dmg, ${d.avoidableHazardDmg.toLocaleString()} ground/environmental hazard dmg, and ${d.ambientSpellDmg.toLocaleString()} ambient/targeted spell dmg (${d.avoidablePctMaxHpPerMin}% max HP/min avoidable vs. ${d.medianPeerAvoidablePctPerMin}% peer median).
- Early pull-threat rips (0 to 3s melee): ${d.rippedPulls.length} of ${ev.pullCount} pulls (${d.meleeTaken} total melee hits taken vs. Tank ${t.shortName}'s ${t.meleeTaken}).
- Stops, dispels & consumables: ${plural(d.interrupts, "interrupt")}, ${plural(d.stopsTotal, "stun/CC cast")} (${Object.entries(d.stopsUsed).map(([k, v]) => `${k}: ${v}`).join(", ") || "none"}), ${plural(d.dispels, "dispel")} across ${d.dispellableTotal} persisted dispellable debuffs, ${plural(d.mana.potions, "mana consumable")}, and ${plural(d.defensivesTotal, "defensive cast")}.

### Personal Death & Wipe-Chain Forensics

${deathLines}

### Mana & Resource Curve

![Resource Curve](${chartPrefix}resource_curve.svg)

### Coach Verification Questions

1. On frontal-cleave packs (${d.frontalCleaveDmg.toLocaleString()} Cleave dmg), did tight BRD corridors force side-by-side melee stacking with ${t.shortName}?
2. ${d.missingCleanseUpgrade ? `Has ${d.shortName} trained Cleanse (level 42) to replace Purify (${d.purifyCasts} casts) so Magic roots like Frost Nova can be cleared?` : `Are Cleanse/dispel, Hammer of Justice, and Blessing of Protection on fast mouseover keybinds?`}
3. On Pull #63 or low-mana chains (${plural(d.mana.oomPulls.length, "pull")} under 10% mana, ${plural(d.mana.potions, "mana consumable")} used), was Judgement of Wisdom kept active?
`;
}

export function renderDpsHtmlDeck(ev) {
  const beg = ev.scoring.beginner;
  const inter = ev.scoring.intermediate;
  const d = ev.targetPlayer;
  const t = ev.tank;
  const durMin = (ev.durationSec / 60).toFixed(1);
  const combMin = (ev.totalCombatSec / 60).toFixed(1);
  const bossKills = ev.bossStats.filter((b) => b.success).length;

  const partyRowsHtml = ev.party
    .map((p) => {
      const tagClass = p.shortName === d.shortName ? "tag tag-healer" : p.role === "Tank" ? "tag tag-tank" : p.deaths > 0 ? "tag tag-bad" : "tag";
      return `<tr>
        <td><strong>${esc(p.shortName)}</strong></td>
        <td><span class="${tagClass}">${esc(p.role)}</span></td>
        <td class="num align-r">${p.dps.toFixed(1)}</td>
        <td class="num align-r">${p.interrupts} / ${p.dispels}</td>
        <td class="num align-r ${p.deaths > 0 ? "c-vermilion" : "c-pine"}">${p.deaths}${p.feignDeaths ? ` (${p.feignDeaths} FD)` : ""}</td>
      </tr>`;
    })
    .join("\n");

  const dmgRowsHtml = d.dmgSpells
    .slice(0, 6)
    .map((s) => `<tr>
      <td><strong>${esc(s.name)}</strong></td>
      <td class="num align-r">${s.hits}</td>
      <td class="num align-r">${s.total.toLocaleString()}</td>
      <td class="num align-r">${s.avgHit}</td>
      <td class="num align-r">${s.sharePct}%</td>
    </tr>`)
    .join("\n");

  const habits = buildActionableHabits("dps", ev, 3);
  const strengths = buildDynamicStrengths(ev, 3);
  const moments = buildThreeMoments("dps", ev);
  const strengthEntriesHtml = strengths
    .map((st, idx) => `<div class="numbered-entry"><div class="entry-num c-pine">${idx + 1}</div><div class="entry-text">${esc(st)}</div></div>`)
    .join("\n");
  const fixEntriesHtml = habits
    .map((hb, idx) => `<div class="numbered-entry">
      <div class="entry-num c-vermilion">${idx + 1}</div>
      <div class="entry-text">${esc(hb.title)}: ${esc(hb.how)}</div>
    </div>`)
    .join("\n");

  const habitItemsHtml = habits
    .map((hb, idx) => `<div class="habit-item">
      <div class="habit-top">
        <div class="habit-title">${idx + 1}. ${esc(hb.title)}</div>
        <span class="habit-gain">${esc(hb.payoff)}</span>
      </div>
      <p class="habit-desc">${esc(hb.how)} (${esc(hb.culprit)}.)</p>
    </div>`)
    .join("\n");

  // Slide 5: Dark-ink Death or High-Threat Audit Forensics
  const featuredDeaths = d.deathAudits.slice(0, 2);
  const initialDeath = featuredDeaths[0] || null;
  const initialFrame = initialDeath && initialDeath.frames.length
    ? initialDeath.frames[Math.max(0, initialDeath.frames.length - 2)]
    : { relSec: 0, hpPct: d.minHpPct, hpText: `Lowest HP ${d.minHpPct}% (Pull #${d.minHpPull ?? "?"})`, summary: `${d.deaths} deaths across ${ev.pullCount} pulls`, healerState: `${d.meleeTaken} melee hits taken` };

  const deathBlocksHtml = featuredDeaths.length
    ? featuredDeaths
        .map((x, dIdx) => {
          const rows = (x.frames.length ? x.frames.slice(-4) : [{ relSec: 0, kind: "miss", hpPct: 0, hpText: "0%", summary: `${x.victim} died (${x.dmgTotal} dmg)`, healerState: x.dpsReason }])
            .map((fr, fIdx) => {
              const cls = [
                fr.kind === "warn" ? "row-warn" : fr.kind === "miss" ? "row-miss" : "",
                dIdx === 0 && fIdx === Math.max(0, Math.min(3, x.frames.length - 1) - 1) ? "is-selected" : "",
              ].filter(Boolean).join(" ");
              return `<tr class="${cls}" tabindex="0" data-pull="${esc(`Pull #${x.pullId ?? "?"} · ${fr.relSec}s`)}" data-hp="${fr.hpPct}" data-hptext="${esc(fr.hpText)}" data-action="${esc(fr.summary)}" data-state="${esc(x.dpsReason)}">
                <td class="ts">${fr.relSec}s</td>
                <td>${esc(fr.summary)}</td>
              </tr>`;
            })
            .join("\n");
          return `<div>
            <div class="death-block-head">
              <h3>Pull #${x.pullId ?? "?"} (${esc(x.rel)}) &middot; ${esc(x.bossName || "Trash")}</h3>
              <span class="tag tag-dark-bad">${x.dpsVerdict === "dps_fault" ? "-2 Steps" : "Excused"}</span>
            </div>
            <table class="log-table"><tbody>${rows}</tbody></table>
          </div>`;
        })
        .join("\n")
    : `<div style="grid-column: 1 / -1; padding: 20px 0; color: var(--charcoal-muted);">Zero deaths recorded for ${esc(d.shortName)} across all ${ev.pullCount} pulls in ${esc(ev.zoneName)}. Lowest HP dip was ${d.minHpPct}% on Pull #${d.minHpPull ?? "?"}.</div>`;

  const rawSeries = d.mana.manaSeries.length ? d.mana.manaSeries : [{ min: 0, pct: 100 }, { min: Math.max(1, Math.round(ev.durationSec / 60)), pct: 100 }];
  const stride = Math.max(1, Math.floor(rawSeries.length / 32));
  const chartMana = rawSeries.filter((p, i) => i === 0 || i === rawSeries.length - 1 || p.pct < 10 || i % stride === 0).slice(0, 42);

  const clientData = {
    beg: { grade: beg.finalRung.grade, rawScore: beg.rawScore, rawGrade: beg.rawRung.grade, penaltySteps: beg.penaltySteps, appWeight: beg.applicableBaseWeight, cats: beg.categories.map((c) => c.score) },
    inter: { grade: inter.finalRung.grade, rawScore: inter.rawScore, rawGrade: inter.rawRung.grade, penaltySteps: inter.penaltySteps, appWeight: inter.applicableBaseWeight, cats: inter.categories.map((c) => c.score) },
    party: { labels: ev.party.map((p) => p.shortName), dps: ev.party.map((p) => p.dps), melee: ev.party.map((p) => p.meleeTaken) },
    topSpells: { labels: d.dmgSpells.slice(0, 5).map((s) => s.name), vals: d.dmgSpells.slice(0, 5).map((s) => +(s.total / 1000).toFixed(1)) },
    mana: chartMana.map((p) => ({ x: `${p.min}m`, y: p.pct })),
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(ev.zoneName)} DPS Ledger: ${esc(d.shortName)} (${esc(d.className)})</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,500;0,6..72,600;0,6..72,700;1,6..72,400&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/animejs@3.2.2/lib/anime.min.js"></script>
  <style>
    :root {
      --paper: #f5f0e6; --paper-sheet: #faf7f0; --paper-recessed: #ebe3d3;
      --paper-tint-bad: #f4e2de; --paper-tint-warn: #f4ead6; --paper-tint-good: #e2ede6;
      --ink: #1c1917; --ink-secondary: #534d46; --ink-muted: #6b635a;
      --rule: #cfc5b4; --rule-strong: #9c9180;
      --charcoal: #1c1917; --charcoal-sheet: #26221f; --charcoal-rule: #3f3934;
      --charcoal-ink: #f5f0e6; --charcoal-muted: #b8aea0;
      --charcoal-warn: rgba(196, 138, 42, 0.22); --charcoal-bad: rgba(196, 68, 52, 0.26);
      --slate: #1e3a5f; --pine: #1f5e3b; --ochre: #8c5a10; --vermilion: #a83222;
      --vermilion-bright: #e0604f; --ochre-bright: #e0a64b;
      --font-display: 'Newsreader', Georgia, serif;
      --font-body: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      --font-mono: 'JetBrains Mono', ui-monospace, monospace;
    }
    ::selection { background: rgba(140, 90, 16, 0.22); color: var(--ink); }
    :focus-visible { outline: 2px solid var(--slate); outline-offset: 2px; }
    * { margin: 0; padding: 0; box-sizing: border-box; scrollbar-width: thin; scrollbar-color: var(--rule-strong) var(--paper); }
    html, body { height: 100%; background: var(--paper); color: var(--ink); font-family: var(--font-body); font-size: 15px; line-height: 1.5; -webkit-font-smoothing: antialiased; overflow: hidden; }
    .skip-link { position: fixed; top: -48px; left: 16px; z-index: 200; background: var(--ink); color: var(--paper); padding: 10px 16px; font-size: 13px; font-weight: 600; text-decoration: none; }
    .skip-link:focus { top: 12px; }
    .progress-track { position: fixed; top: 0; left: 0; width: 100%; height: 3px; background: var(--paper-recessed); z-index: 100; }
    .progress-fill { height: 100%; width: 12.5%; background: var(--ink); }
    .deck { position: relative; width: 100vw; height: 100vh; overflow: hidden; }
    @media (min-width: 900px) { .deck { max-width: calc(100vh * 16 / 9); max-height: calc(100vw * 9 / 16); margin: auto; position: absolute; inset: 0; } }
    .slide { position: absolute; inset: 0; padding: 44px 56px 80px; display: flex; flex-direction: column; justify-content: center; opacity: 0; visibility: hidden; pointer-events: none; background: var(--paper); }
    .slide.active { opacity: 1; visibility: visible; pointer-events: auto; }
    .slide.dark-band { background: var(--charcoal); color: var(--charcoal-ink); }
    .slide.dark-band h2, .slide.dark-band h3 { color: var(--charcoal-ink); }
    .slide-body { width: 100%; flex: 1; display: flex; flex-direction: column; justify-content: center; min-height: 0; }
    .slide-top-anchor .slide-body { justify-content: space-between; padding-top: 6px; }
    h1, h2, h3 { font-family: var(--font-display); font-weight: 600; color: var(--ink); letter-spacing: -0.02em; text-wrap: balance; }
    h1 { font-size: clamp(36px, 4.6vw, 58px); line-height: 1.04; }
    h2 { font-size: clamp(24px, 2.7vw, 35px); line-height: 1.12; margin-bottom: 10px; }
    h3 { font-size: clamp(17px, 1.5vw, 21px); line-height: 1.24; margin-bottom: 8px; }
    .lead { font-size: clamp(14px, 1.2vw, 16px); color: var(--ink-secondary); max-width: 64ch; line-height: 1.52; }
    .num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
    .bracket-toggle { display: inline-flex; border: 1.5px solid var(--ink); background: var(--paper-sheet); }
    .bracket-btn { min-height: 44px; padding: 0 14px; border: none; background: transparent; color: var(--ink-secondary); font-family: var(--font-body); font-size: 12.5px; font-weight: 600; cursor: pointer; transition: background 0.14s ease, color 0.14s ease, transform 0.1s ease; }
    .bracket-btn:hover { background: var(--paper-recessed); color: var(--ink); }
    .bracket-btn:active { transform: translateY(1px); }
    .bracket-btn[aria-pressed="true"] { background: var(--ink); color: var(--paper); }
    .cover-grid { display: grid; grid-template-columns: 1fr 240px; gap: 40px; align-items: start; }
    .grade-stamp { border: 1.5px solid var(--ink); background: var(--paper-sheet); padding: 18px 20px; display: flex; flex-direction: column; gap: 4px; }
    .grade-stamp .stamp-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--ink-muted); }
    .grade-stamp .stamp-grade { font-family: var(--font-display); font-size: 64px; font-weight: 700; line-height: 0.94; color: var(--ochre); margin: 4px 0 6px; }
    .grade-stamp .stamp-detail { font-family: var(--font-mono); font-size: 12px; color: var(--ink-secondary); font-variant-numeric: tabular-nums; padding-top: 8px; border-top: 1px solid var(--rule); line-height: 1.48; }
    .cover-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 16px 24px; margin-top: 18px; }
    .context-strip { display: flex; flex-wrap: wrap; gap: 6px 20px; font-size: 13px; color: var(--ink-secondary); }
    .context-strip strong { color: var(--ink); font-weight: 600; }
    .ledger-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border-top: 1.5px solid var(--ink); border-bottom: 1px solid var(--rule); padding: 16px 0; }
    .ledger-cell { padding: 0 20px; border-right: 1px solid var(--rule); }
    .ledger-cell:first-child { padding-left: 0; }
    .ledger-cell:last-child { padding-right: 0; border-right: none; }
    .ledger-cell .l-val { font-family: var(--font-display); font-size: clamp(26px, 2.8vw, 36px); font-weight: 600; line-height: 1.05; font-variant-numeric: tabular-nums; margin-bottom: 4px; }
    .ledger-cell .l-title { font-size: 12px; font-weight: 700; color: var(--ink); margin-bottom: 2px; }
    .ledger-cell .l-note { font-size: 12px; color: var(--ink-muted); line-height: 1.38; }
    .split-wide { display: grid; grid-template-columns: 1.3fr 1fr; gap: 36px; align-items: center; margin-top: 16px; flex: 1; min-height: 0; }
    .slide-head-row { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; flex-wrap: wrap; }
    .chart-frame { position: relative; width: 100%; height: 100%; min-height: 250px; max-height: 360px; padding: 14px 18px 10px 8px; background: var(--paper-sheet); border: 1px solid var(--rule); }
    table.ledger { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    table.ledger th { text-align: left; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-muted); padding: 0 8px 9px; border-bottom: 1.5px solid var(--ink); }
    table.ledger th:first-child, table.ledger td:first-child { padding-left: 0; }
    table.ledger th:last-child, table.ledger td:last-child { padding-right: 0; }
    table.ledger td { padding: 10px 8px; border-bottom: 1px solid var(--rule); vertical-align: middle; }
    table.ledger tbody tr:hover td { background: var(--paper-recessed); }
    table.ledger tr:last-child td { border-bottom: 1.5px solid var(--rule-strong); }
    .align-r { text-align: right; }
    .tag { display: inline-block; padding: 2px 6px; font-size: 11px; font-weight: 600; border: 1px solid var(--rule-strong); background: var(--paper-sheet); color: var(--ink-secondary); }
    .tag-healer { border-color: var(--pine); color: var(--pine); background: var(--paper-tint-good); }
    .tag-tank { border-color: var(--slate); color: var(--slate); background: #e4ebf2; }
    .tag-bad { border-color: var(--vermilion); color: var(--vermilion); background: var(--paper-tint-bad); }
    .tag-dark-bad { border-color: var(--vermilion-bright); color: #ffd5ce; background: var(--charcoal-bad); }
    .ruled-notes { display: flex; flex-direction: column; }
    .ruled-item { padding: 14px 0; border-top: 1px solid var(--rule); }
    .ruled-item:last-child { border-bottom: 1px solid var(--rule); }
    .ruled-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px; }
    .ruled-title { font-size: 13.5px; font-weight: 700; color: var(--ink); }
    .ruled-score { font-family: var(--font-mono); font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .ruled-item p { font-size: 13px; color: var(--ink-secondary); line-height: 1.46; }
    .broadsheet { display: grid; grid-template-columns: 1fr 1px 1fr; gap: 36px; margin-top: 18px; flex: 1; align-items: start; }
    .broadsheet-divider { background: var(--rule); height: 100%; }
    .broadsheet-col h3 { padding-bottom: 8px; border-bottom: 1.5px solid var(--ink); margin-bottom: 12px; display: flex; justify-content: space-between; align-items: baseline; }
    .broadsheet-col h3 span { font-family: var(--font-body); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; }
    .numbered-entry { display: grid; grid-template-columns: 28px 1fr; gap: 10px; padding: 12px 0; border-bottom: 1px solid var(--rule); }
    .numbered-entry:last-child { border-bottom: none; }
    .entry-num { font-family: var(--font-display); font-size: 23px; font-weight: 600; line-height: 1.1; }
    .entry-text { font-size: 14px; color: var(--ink-secondary); line-height: 1.48; }
    .replay-hud { display: grid; grid-template-columns: 180px 1fr 260px; gap: 20px; align-items: center; padding: 14px 18px; margin: 12px 0 16px; background: var(--charcoal-sheet); border: 1px solid var(--charcoal-rule); }
    .hud-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--charcoal-muted); }
    .hud-pull { font-family: var(--font-mono); font-size: 13px; color: var(--charcoal-ink); margin-top: 2px; }
    .hp-bar-wrap { display: flex; flex-direction: column; gap: 6px; }
    .hp-bar-meta { display: flex; justify-content: space-between; font-family: var(--font-mono); font-size: 12px; color: var(--charcoal-ink); }
    .hp-track { width: 100%; height: 10px; background: #38322e; overflow: hidden; }
    .hp-fill { height: 100%; width: ${initialFrame.hpPct}%; background: var(--vermilion-bright); transition: width 0.28s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease; }
    .hud-healer { text-align: right; font-size: 12.5px; color: var(--charcoal-muted); line-height: 1.4; }
    .hud-healer strong { color: var(--charcoal-ink); font-weight: 600; display: block; }
    .forensics-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
    .death-block-head { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 7px; border-bottom: 1.5px solid var(--charcoal-ink); margin-bottom: 6px; }
    .death-block-head h3 { margin: 0; font-size: 18px; }
    table.log-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    table.log-table tr { cursor: pointer; }
    table.log-table td { padding: 8px; border-bottom: 1px solid var(--charcoal-rule); vertical-align: top; line-height: 1.38; color: var(--charcoal-ink); }
    table.log-table td.ts { width: 68px; font-family: var(--font-mono); font-size: 11.5px; color: var(--charcoal-muted); white-space: nowrap; }
    table.log-table tr.row-warn td { background: var(--charcoal-warn); }
    table.log-table tr.row-miss td { background: var(--charcoal-bad); }
    table.log-table tr.is-selected td { background: #3b2d29; box-shadow: inset 0 1px 0 var(--ochre-bright), inset 0 -1px 0 var(--ochre-bright); }
    .fairness-footnote { margin-top: 14px; padding-top: 10px; border-top: 1px solid var(--charcoal-rule); font-size: 12.5px; color: var(--charcoal-muted); display: grid; grid-template-columns: 116px 1fr; gap: 14px; }
    .fairness-footnote strong { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--ochre-bright); }
    .ratio-callout { margin-top: 16px; padding: 14px 16px; background: var(--paper-recessed); border-top: 1.5px solid var(--ink); font-size: 13.5px; color: var(--ink-secondary); line-height: 1.48; }
    .ratio-callout strong { color: var(--ink); }
    .mana-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--rule); }
    .mana-stat .ms-head { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink); margin-bottom: 3px; }
    .mana-stat p { font-size: 13px; color: var(--ink-secondary); line-height: 1.42; }
    .action-layout { display: grid; grid-template-columns: 1.35fr 1fr; gap: 36px; margin-top: 16px; flex: 1; align-items: stretch; }
    .habit-item { padding: 15px 0; border-top: 1.5px solid var(--ink); }
    .habit-item:last-child { border-bottom: 1px solid var(--rule); }
    .habit-top { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 5px; }
    .habit-title { font-family: var(--font-display); font-size: 21px; font-weight: 600; color: var(--ink); line-height: 1.2; }
    .habit-gain { font-family: var(--font-mono); font-size: 12px; font-weight: 600; color: var(--pine); white-space: nowrap; }
    .habit-desc { font-size: 13.5px; color: var(--ink-secondary); line-height: 1.48; }
    .coach-sidebar { background: var(--paper-recessed); border: 1px solid var(--rule); padding: 20px 24px; display: flex; flex-direction: column; justify-content: center; }
    .coach-sidebar h3 { padding-bottom: 8px; border-bottom: 1px solid var(--rule-strong); margin-bottom: 10px; }
    .coach-q { font-size: 13.5px; color: var(--ink-secondary); padding: 10px 0; border-bottom: 1px solid var(--rule); line-height: 1.46; }
    .coach-q:last-child { border-bottom: none; }
    .deck-footer { position: fixed; bottom: 0; left: 0; right: 0; height: 58px; background: var(--paper-sheet); border-top: 1px solid var(--rule); display: flex; align-items: center; justify-content: space-between; padding: 0 32px; z-index: 100; gap: 16px; }
    .footer-meta { font-family: var(--font-mono); font-size: 11px; color: var(--ink-muted); white-space: nowrap; }
    .slide-tabs { display: flex; gap: 4px; align-items: center; }
    .tab-btn { min-height: 44px; padding: 0 10px; background: transparent; border: 1px solid transparent; color: var(--ink-muted); font-family: var(--font-mono); font-size: 11.5px; cursor: pointer; transition: color 0.14s ease, border-color 0.14s ease, background 0.14s ease, transform 0.1s ease; }
    .tab-btn:hover { color: var(--ink); background: var(--paper-recessed); transform: translateY(-1px); }
    .tab-btn:active { transform: translateY(1px); }
    .tab-btn[aria-current="step"] { color: var(--ink); font-weight: 700; border-color: var(--ink); background: var(--paper); }
    .nav-actions { display: flex; align-items: center; gap: 8px; }
    .nav-btn { min-height: 44px; padding: 0 16px; background: var(--paper); border: 1px solid var(--rule-strong); color: var(--ink); font-family: var(--font-body); font-size: 12.5px; font-weight: 600; cursor: pointer; transition: background 0.14s ease, border-color 0.14s ease, transform 0.1s ease; }
    .nav-btn:hover:not(:disabled) { background: var(--paper-recessed); border-color: var(--ink); transform: translateY(-1px); }
    .nav-btn:active:not(:disabled) { transform: translateY(1px); }
    .nav-btn:disabled { opacity: 0.35; cursor: not-allowed; }
    .page-ind { font-family: var(--font-mono); font-size: 12px; color: var(--ink-secondary); min-width: 44px; text-align: center; }
    .c-pine { color: var(--pine); } .c-slate { color: var(--slate); } .c-ochre { color: var(--ochre); } .c-vermilion { color: var(--vermilion); }
    @media (max-width: 899px) {
      .slide { padding: 24px 20px 76px; overflow-y: auto; justify-content: flex-start; }
      .cover-grid, .ledger-strip, .split-wide, .broadsheet, .forensics-grid, .mana-summary, .action-layout, .fairness-footnote, .replay-hud { grid-template-columns: 1fr; gap: 16px; }
      .hud-healer { text-align: left; } .broadsheet-divider { display: none; }
      .ledger-cell { padding: 10px 0; border-right: none; border-bottom: 1px solid var(--rule); }
      .ledger-cell:last-child { border-bottom: none; }
      .slide-tabs, .footer-meta { display: none; }
    }
  </style>
</head>
<body>
  <a href="#deckMain" class="skip-link">Skip to slides</a>
  <div class="progress-track"><div class="progress-fill" id="progressBar"></div></div>
  <main class="deck" id="deckMain" aria-label="${esc(ev.zoneName)} DPS Review Deck">
    <section class="slide slide-top-anchor active" data-slide="1" aria-label="Run Overview">
      <div class="slide-body">
        <div class="cover-grid">
          <div>
            <h1>${esc(d.shortName)} in ${esc(ev.zoneName)}</h1>
            <p class="lead" style="margin-top: 14px;">
              Cleared ${bossKills} of ${ev.bossStats.length} bosses across ${ev.pullCount} pulls (${durMin} min) with ${d.dps.toFixed(1)} DPS (${d.partyDmgSharePct}% of party damage) and ${d.bossDps.toFixed(1)} boss DPS. Raw Beginner DPS score landed at ${beg.rawScore} (${esc(beg.rawRung.grade)}), stepped down ${beg.penaltySteps} rung(s) to ${esc(beg.finalRung.grade)}.
            </p>
            <div class="cover-controls">
              <div class="bracket-toggle" role="group" aria-label="Rubric bracket">
                <button type="button" class="bracket-btn" data-bracket="beginner" aria-pressed="true">Beginner Rubric</button>
                <button type="button" class="bracket-btn" data-bracket="intermediate" aria-pressed="false">Intermediate Rubric</button>
              </div>
              <div class="context-strip">
                <span><strong>${esc(d.className)} DPS</strong> iLvl ${d.ilvl || "n/a"}</span>
                <span><strong>${durMin} min</strong> (${combMin}m combat)</span>
                <span><strong>${ev.pullCount} pulls</strong> &middot; ${bossKills}/${ev.bossStats.length} bosses &middot; ${ev.meterParityPct ?? 100}% parity</span>
              </div>
            </div>
          </div>
          <aside class="grade-stamp" aria-live="polite" aria-label="Final Grade">
            <span class="stamp-label" id="stampLabel">Beginner Grade</span>
            <div class="stamp-grade" id="stampGrade">${esc(beg.finalRung.grade)}</div>
            <div class="stamp-detail" id="stampDetail">Raw: ${beg.rawScore} (${esc(beg.rawRung.grade)})<br />Faults: -${beg.penaltySteps} steps<br />n/a scale: ${beg.applicableBaseWeight} &rarr; 100</div>
          </aside>
        </div>
        <div class="ledger-strip">
          <div class="ledger-cell"><div class="l-val c-slate"><span class="counter" data-target="${d.dps.toFixed(1)}" data-dec="1">${d.dps.toFixed(1)}</span></div><div class="l-title">Overall DPS (${d.partyDmgSharePct}%)</div><div class="l-note">${d.dmgDone.toLocaleString()} total dmg; ${d.bossDps.toFixed(1)} boss DPS.</div></div>
          <div class="ledger-cell"><div class="l-val c-pine"><span class="counter" data-target="${d.activeUptimePct}" data-dec="1">${d.activeUptimePct}</span>%</div><div class="l-title">Active Combat Uptime</div><div class="l-note">${d.offHeals.eff.toLocaleString()} off-healing and ${d.buffsTotal} utility casts.</div></div>
          <div class="ledger-cell"><div class="l-val c-ochre"><span class="counter" data-target="${d.rippedPulls.length}">${d.rippedPulls.length}</span></div><div class="l-title">Early Pull Rips (0-3s)</div><div class="l-note">${d.meleeTaken} total melee hits taken vs. Tank's ${t.meleeTaken}.</div></div>
          <div class="ledger-cell"><div class="l-val ${d.deaths > 0 ? "c-vermilion" : "c-pine"}"><span class="counter" data-target="${d.deaths}">${d.deaths}</span></div><div class="l-title">Personal Deaths</div><div class="l-note">Lowest HP ${d.minHpPct}% (Pull #${d.minHpPull ?? "?"}); ${d.stopsTotal + d.interrupts} stops/kicks.</div></div>
        </div>
      </div>
    </section>

    <section class="slide" data-slide="2" aria-label="Party Telemetry">
      <div class="slide-body">
        <h2>Shared 5-player ledger across Tank, Healer, and DPS</h2>
        <div class="split-wide">
          <div class="chart-frame"><canvas id="partyChart"></canvas></div>
          <div>
            <table class="ledger">
              <thead><tr><th>Player</th><th>Role</th><th class="align-r">DPS</th><th class="align-r">Int / Disp</th><th class="align-r">Deaths</th></tr></thead>
              <tbody>${partyRowsHtml}</tbody>
            </table>
          </div>
        </div>
      </div>
    </section>

    <section class="slide" data-slide="3" aria-label="Pillar Scores">
      <div class="slide-body">
        <div class="slide-head-row">
          <h2>Five-pillar DPS calibration (Beginner vs. Intermediate)</h2>
          <div class="bracket-toggle" role="group" aria-label="Active rubric highlight">
            <button type="button" class="bracket-btn" data-bracket="beginner" aria-pressed="true">Beginner (${beg.rawScore})</button>
            <button type="button" class="bracket-btn" data-bracket="intermediate" aria-pressed="false">Intermediate (${inter.rawScore})</button>
          </div>
        </div>
        <div class="split-wide">
          <div class="chart-frame"><canvas id="pillarChart"></canvas></div>
          <div class="ruled-notes">
            ${beg.categories.slice(0, 3).map((c) => `<div class="ruled-item"><div class="ruled-head"><span class="ruled-title">${esc(c.name)}</span><span class="ruled-score">${c.score.toFixed(1)} (${esc(c.band)})</span></div><p>Effective weight ${c.effectiveWeight.toFixed(1)}% earning ${c.points.toFixed(1)} points.</p></div>`).join("\n")}
          </div>
        </div>
      </div>
    </section>

    <section class="slide" data-slide="4" aria-label="Coaching Review">
      <div class="slide-body">
        <h2>Core strengths and highest-leverage DPS fixes</h2>
        <div class="broadsheet">
          <div class="broadsheet-col">
            <h3>What held up <span class="c-pine">Keep doing</span></h3>
            ${strengthEntriesHtml}
          </div>
          <div class="broadsheet-divider" aria-hidden="true"></div>
          <div class="broadsheet-col">
            <h3>What to fix first <span class="c-vermilion">Next dungeon</span></h3>
            ${fixEntriesHtml}
          </div>
        </div>
      </div>
    </section>

    <section class="slide dark-band" data-slide="5" aria-label="Death Forensics">
      <div class="slide-body">
        <h2>Death &amp; survival forensics (${beg.wipeFaultDeaths} fault, ${beg.excusedDeaths} excused)</h2>
        <div class="replay-hud" aria-live="polite">
          <div><div class="hud-label">Selected Frame</div><div class="hud-pull" id="hudPull">${esc(initialDeath ? `Pull #${initialDeath.pullId ?? "?"} · ${initialFrame.relSec}s` : `Min HP · Pull #${d.minHpPull ?? "?"}`)}</div></div>
          <div class="hp-bar-wrap">
            <div class="hp-bar-meta"><span>${esc(d.shortName)} HP</span><span id="hudHpText">${esc(initialFrame.hpText)}</span></div>
            <div class="hp-track"><div class="hp-fill" id="hudHpFill"></div></div>
          </div>
          <div class="hud-healer"><strong id="hudHealerAction">${esc(initialFrame.summary)}</strong><span id="hudHealerState">${esc(initialFrame.healerState)}</span></div>
        </div>
        <div class="forensics-grid">${deathBlocksHtml}</div>
        <div class="fairness-footnote">
          <strong>Intake &amp; Carry</strong>
          <span>${d.frontalCleaveDmg.toLocaleString()} frontal Cleave dmg, ${d.avoidableHazardDmg.toLocaleString()} ground/fire hazard dmg (${d.avoidablePctMaxHpPerMin}% max HP/min vs ${d.medianPeerAvoidablePctPerMin}% peer median). ${esc(moments[2].text)}</span>
        </div>
      </div>
    </section>

    <section class="slide" data-slide="6" aria-label="Damage Breakdown">
      <div class="slide-body">
        <h2>Ability breakdown and rotation profile</h2>
        <div class="split-wide">
          <div class="chart-frame"><canvas id="dmgChart"></canvas></div>
          <div>
            <table class="ledger">
              <thead><tr><th>Ability</th><th class="align-r">Hits</th><th class="align-r">Total</th><th class="align-r">Avg</th><th class="align-r">Share</th></tr></thead>
              <tbody>${dmgRowsHtml}</tbody>
            </table>
            <div class="ratio-callout">
              <strong>${d.interrupts} interrupts, ${d.stopsTotal} stun/CC stops, ${d.dispels} dispels.</strong> Off-healing added ${d.offHeals.eff.toLocaleString()} effective health (${d.offHeals.selfEff.toLocaleString()} self / ${d.offHeals.allyEff.toLocaleString()} allies).
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="slide" data-slide="7" aria-label="Resource Economy">
      <div class="slide-body">
        <h2>Mana pacing across ${ev.pullCount} pulls (${d.mana.oomPulls.length} dips below 10%)</h2>
        <div class="chart-frame" style="flex: 1; max-height: 325px; margin-top: 10px;"><canvas id="manaChart"></canvas></div>
        <div class="mana-summary">
          <div class="mana-stat"><div class="ms-head">Lowest Point</div><p>Minimum mana hit ${d.mana.minManaPct}% (Pull #${d.mana.minManaPull ?? "?"}) with ${d.mana.potions} potions used.</p></div>
          <div class="mana-stat"><div class="ms-head c-ochre">Threat Rips</div><p>${d.rippedPulls.length} pulls took melee hits within 3 seconds of engage.</p></div>
          <div class="mana-stat"><div class="ms-head c-pine">Defensive Kit</div><p>${d.defensivesTotal} defensive casts and ${d.offCdsTotal} offensive cooldowns logged.</p></div>
        </div>
      </div>
    </section>

    <section class="slide" data-slide="8" aria-label="Next Run Plan">
      <div class="slide-body">
        <h2>Next-run habits and coach checkpoints</h2>
        <div class="action-layout">
          <div>${habitItemsHtml}</div>
          <aside class="coach-sidebar">
            <h3>Coach Verification Prompts</h3>
            <div class="coach-q">On the ${d.rippedPulls.length} early-rip pulls, did ${esc(d.shortName)} open with AoE or burst before ${esc(t.shortName)} anchored threat?</div>
            <div class="coach-q">Are Hammer of Justice, Cleanse, and Blessing of Protection on fast keybinds for BRD caster packs?</div>
            <div class="coach-q">Can mana stay above 10% on long pulls with Judgement of Wisdom or cheaper Seal refreshes?</div>
          </aside>
        </div>
      </div>
    </section>
  </main>

  <nav class="deck-footer" aria-label="Slide Navigation">
    <span class="footer-meta">WoW: ${esc(ev.scoring.ruleset)} &middot; ${esc(ev.zoneName)} &middot; DPS v${esc(ev.schemaVersion)}</span>
    <div class="slide-tabs" id="slideTabs"></div>
    <div class="nav-actions">
      <button class="nav-btn" id="prevBtn" type="button" onclick="prevSlide()">Prev</button>
      <span class="page-ind"><span id="current">1</span> / <span id="total">8</span></span>
      <button class="nav-btn" id="nextBtn" type="button" onclick="nextSlide()">Next</button>
    </div>
  </nav>

  <script>
    const DATA = ${JSON.stringify(clientData)};
    const slides = Array.from(document.querySelectorAll('.slide'));
    const tabLabels = ['01 Cover', '02 Party', '03 Pillars', '04 Review', '05 Survival', '06 Rotation', '07 Mana', '08 Plan'];
    const total = slides.length;
    let current = 1, activeBracket = 'beginner', heroAnimated = false;
    const charts = {};
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const tabsEl = document.getElementById('slideTabs');
    tabLabels.forEach((label, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'tab-btn'; btn.textContent = label;
      if (idx === 0) btn.setAttribute('aria-current', 'step');
      btn.onclick = () => showSlide(idx + 1);
      tabsEl.appendChild(btn);
    });

    function setBracket(mode) {
      activeBracket = mode;
      document.querySelectorAll('.bracket-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.bracket === mode)));
      const src = mode === 'beginner' ? DATA.beg : DATA.inter;
      document.getElementById('stampLabel').textContent = mode === 'beginner' ? 'Beginner Grade' : 'Intermediate Grade';
      document.getElementById('stampGrade').textContent = src.grade;
      document.getElementById('stampDetail').innerHTML = 'Raw: ' + src.rawScore + ' (' + src.rawGrade + ')<br />Faults: -' + src.penaltySteps + ' steps<br />n/a scale: ' + src.appWeight + ' &rarr; 100';
      if (charts[3]) {
        const isBeg = mode === 'beginner';
        charts[3].data.datasets[0].backgroundColor = isBeg ? '#1e3a5f' : 'rgba(207,197,180,0.7)';
        charts[3].data.datasets[1].backgroundColor = isBeg ? '#cfc5b4' : '#1e3a5f';
        charts[3].update();
      }
    }
    document.querySelectorAll('.bracket-btn').forEach((b) => b.addEventListener('click', () => setBracket(b.dataset.bracket)));

    function selectDeathRow(row) {
      document.querySelectorAll('table.log-table tr').forEach((r) => r.classList.remove('is-selected'));
      row.classList.add('is-selected');
      const hp = parseInt(row.dataset.hp, 10);
      document.getElementById('hudPull').textContent = row.dataset.pull;
      document.getElementById('hudHpText').textContent = row.dataset.hptext;
      document.getElementById('hudHealerAction').textContent = row.dataset.action;
      document.getElementById('hudHealerState').textContent = row.dataset.state;
      const fill = document.getElementById('hudHpFill');
      fill.style.width = hp + '%';
      fill.style.backgroundColor = hp >= 35 ? '#e0a64b' : '#e0604f';
    }
    document.querySelectorAll('table.log-table tr').forEach((r) => {
      r.addEventListener('click', () => selectDeathRow(r));
      r.addEventListener('mouseenter', () => selectDeathRow(r));
      r.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectDeathRow(r); } });
    });

    function animateHeroNumbers(slideEl) {
      if (heroAnimated || prefersReduced) return;
      heroAnimated = true;
      slideEl.querySelectorAll('.counter').forEach((el) => {
        const target = parseFloat(el.dataset.target);
        const dec = parseInt(el.dataset.dec || '0', 10);
        const obj = { val: target * 0.76 };
        anime({ targets: obj, val: target, duration: 520, easing: 'easeOutExpo', update: () => { el.textContent = obj.val.toFixed(dec); } });
      });
    }

    const inlineBarLabels = {
      id: 'inlineBarLabels',
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        const isH = chart.options.indexAxis === 'y';
        ctx.save(); ctx.font = "600 11px 'JetBrains Mono', monospace"; ctx.fillStyle = '#1c1917';
        chart.data.datasets.forEach((ds, idx) => {
          const meta = chart.getDatasetMeta(idx);
          if (meta.hidden) return;
          meta.data.forEach((bar, i) => {
            const txt = String(ds.data[i]) + (ds.unitSuffix || '');
            if (isH) { ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, bar.x + 6, bar.y); }
            else { ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(txt, bar.x, bar.y - 4); }
          });
        });
        ctx.restore();
      }
    };

    const manaReferenceLines = {
      id: 'manaReferenceLines',
      afterDatasetsDraw(chart) {
        const { ctx, chartArea: { left, right }, scales: { y } } = chart;
        ctx.save(); ctx.font = "600 11px 'Plus Jakarta Sans', sans-serif";
        [{ val: 10, color: '#a83222', label: '10% OOM danger' }].forEach((ln) => {
          const yPos = y.getPixelForValue(ln.val);
          ctx.beginPath(); ctx.setLineDash([5, 4]); ctx.strokeStyle = ln.color; ctx.lineWidth = 1.25;
          ctx.moveTo(left, yPos); ctx.lineTo(right, yPos); ctx.stroke();
          ctx.fillStyle = ln.color; ctx.textAlign = 'right'; ctx.fillText(ln.label, right - 6, yPos - 5);
        });
        ctx.restore();
      }
    };

    function initSlideChart(n) {
      if (charts[n]) return;
      Chart.defaults.color = '#534d46'; Chart.defaults.font.family = "'Plus Jakarta Sans', sans-serif"; Chart.defaults.font.size = 12;
      const gridColor = 'rgba(156, 145, 128, 0.25)';

      if (n === 2) {
        charts[2] = new Chart(document.getElementById('partyChart'), {
          type: 'bar', plugins: [inlineBarLabels],
          data: { labels: DATA.party.labels, datasets: [
            { label: 'DPS', data: DATA.party.dps, backgroundColor: '#1e3a5f', borderRadius: 2 }
          ]},
          options: { responsive: true, maintainAspectRatio: false, animation: { duration: prefersReduced ? 0 : 400 }, layout: { padding: { top: 18 } }, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { grid: { color: gridColor }, beginAtZero: true } } }
        });
      }
      if (n === 3) {
        charts[3] = new Chart(document.getElementById('pillarChart'), {
          type: 'bar', plugins: [inlineBarLabels],
          data: { labels: ['1. Damage & Bosses', '2. Threat & Pulls', '3. Stops & Utility', '4. Mechanics', '5. Survival'], datasets: [
            { label: 'Beginner', data: DATA.beg.cats, backgroundColor: '#1e3a5f', borderRadius: 2 },
            { label: 'Intermediate', data: DATA.inter.cats, backgroundColor: '#cfc5b4', borderColor: '#70685f', borderWidth: 1, borderRadius: 2 }
          ]},
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, animation: { duration: prefersReduced ? 0 : 400 }, layout: { padding: { right: 34 } }, plugins: { legend: { position: 'top', align: 'start', labels: { boxWidth: 11 } } }, scales: { x: { max: 100, grid: { color: gridColor } }, y: { grid: { display: false } } } }
        });
      }
      if (n === 6) {
        charts[6] = new Chart(document.getElementById('dmgChart'), {
          type: 'bar', plugins: [inlineBarLabels],
          data: { labels: DATA.topSpells.labels, datasets: [{ label: 'Damage (k)', unitSuffix: 'k', data: DATA.topSpells.vals, backgroundColor: ['#1e3a5f', '#1f5e3b', '#8c5a10', '#a83222', '#9c9180'], borderRadius: 2, barThickness: 30 }] },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, animation: { duration: prefersReduced ? 0 : 400 }, layout: { padding: { right: 40 } }, plugins: { legend: { display: false } }, scales: { x: { grid: { color: gridColor }, beginAtZero: true }, y: { grid: { display: false } } } }
        });
      }
      if (n === 7) {
        charts[7] = new Chart(document.getElementById('manaChart'), {
          type: 'line', plugins: [manaReferenceLines],
          data: { labels: DATA.mana.map((p) => p.x), datasets: [{ label: 'Mana %', data: DATA.mana.map((p) => p.y), borderColor: '#1e3a5f', backgroundColor: 'rgba(30, 58, 95, 0.08)', borderWidth: 2, fill: true, tension: 0.22, pointRadius: DATA.mana.map((p) => p.y < 10 ? 4.5 : 2.5), pointBackgroundColor: DATA.mana.map((p) => p.y < 10 ? '#a83222' : '#1e3a5f'), pointBorderColor: '#faf7f0', pointBorderWidth: 1.5 }] },
          options: { responsive: true, maintainAspectRatio: false, animation: { duration: prefersReduced ? 0 : 450 }, plugins: { legend: { display: false } }, scales: { y: { min: 0, max: 100, grid: { color: gridColor }, ticks: { callback: (v) => v + '%' } }, x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 14 } } } }
        });
      }
    }

    function showSlide(n) {
      current = Math.max(1, Math.min(total, n));
      slides.forEach((s, i) => s.classList.toggle('active', i === current - 1));
      document.querySelectorAll('.tab-btn').forEach((b, i) => { if (i === current - 1) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      document.getElementById('current').textContent = current;
      document.getElementById('prevBtn').disabled = (current === 1);
      document.getElementById('nextBtn').disabled = (current === total);
      if (prefersReduced) document.getElementById('progressBar').style.width = (current / total * 100) + '%';
      else gsap.to('#progressBar', { width: (current / total * 100) + '%', duration: 0.25, ease: 'power3.out' });
      if (current === 1) animateHeroNumbers(slides[0]);
      initSlideChart(current);
    }
    function nextSlide() { showSlide(current + 1); }
    function prevSlide() { showSlide(current - 1); }
    document.addEventListener('keydown', (e) => {
      if (e.target && e.target.closest('table.log-table') && e.key === ' ') return;
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); nextSlide(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); prevSlide(); }
    });
    showSlide(1);
  </script>
</body>
</html>`;
}
