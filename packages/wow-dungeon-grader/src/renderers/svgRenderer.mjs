const PALETTE = {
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
  stone: "#cfc5b4",
};

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const bandColor = (score) => {
  if (score >= 85) return PALETTE.pine;
  if (score >= 70) return PALETTE.slate;
  if (score >= 45) return PALETTE.ochre;
  return PALETTE.vermilion;
};

/**
 * Renders 3 Archival Combat Ledger SVG charts matching design_guidelines.md.
 */
export function renderSvgCharts(ev) {
  const beg = ev.scoring.beginner;
  const inter = ev.scoring.intermediate;
  const h = ev.healer;

  // 1. Pillar Scores SVG
  const pillarScores = (() => {
    const W = 820, H = 340, left = 248, right = 738, barW = right - left, rowStart = 96, rowGap = 44;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Plus Jakarta Sans, Segoe UI, system-ui, sans-serif">
  <rect width="${W}" height="${H}" fill="${PALETTE.paper}" />
  <rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="${PALETTE.sheet}" stroke="${PALETTE.rule}" stroke-width="1" />
  <text x="32" y="44" fill="${PALETTE.ink}" font-family="Georgia, serif" font-size="18" font-weight="700">Pillar Scores: ${esc(h.shortName)} (${esc(ev.zoneName)}, ${esc(h.className)})</text>
  <text x="32" y="64" fill="${PALETTE.inkMuted}" font-size="11.5">Beginner bars colored by band; dark diamonds mark Intermediate calibration</text>
  <rect x="614" y="24" width="176" height="46" fill="${PALETTE.paper}" stroke="${PALETTE.ink}" stroke-width="1.5" />
  <text x="702" y="44" text-anchor="middle" fill="${PALETTE.ochre}" font-family="Georgia, serif" font-size="15" font-weight="700">GRADE: ${esc(beg.finalRung.grade)}</text>
  <text x="702" y="60" text-anchor="middle" fill="${PALETTE.inkSec}" font-size="10.5">Raw ${beg.rawScore} (${esc(beg.rawRung.grade)}) | -${beg.penaltySteps} steps</text>\n`;

    for (const tick of [0, 25, 50, 70, 85, 100]) {
      const x = left + (tick / 100) * barW;
      svg += `  <line x1="${x.toFixed(1)}" y1="84" x2="${x.toFixed(1)}" y2="${rowStart + 5 * rowGap - 14}" stroke="${tick === 70 || tick === 85 ? PALETTE.ruleStrong : PALETTE.rule}" stroke-dasharray="${tick === 70 || tick === 85 ? "4,3" : "none"}" stroke-width="1" />
  <text x="${x.toFixed(1)}" y="${rowStart + 5 * rowGap + 2}" text-anchor="middle" fill="${PALETTE.inkMuted}" font-size="10">${tick}</text>\n`;
    }

    for (let i = 0; i < beg.categories.length; i++) {
      const b = beg.categories[i], it = inter.categories[i], y = rowStart + i * rowGap;
      const fill = bandColor(b.score), w = (b.score / 100) * barW, ix = left + (it.score / 100) * barW;
      svg += `  <text x="32" y="${y + 15}" fill="${PALETTE.ink}" font-size="12.5" font-weight="600">${i + 1}. ${esc(b.name)}</text>
  <text x="32" y="${y + 29}" fill="${PALETTE.inkMuted}" font-size="10">Weight ${b.effectiveWeight.toFixed(1)}% (${b.points.toFixed(1)} pts)</text>
  <rect x="${left}" y="${y + 4}" width="${barW}" height="18" rx="2" fill="${PALETTE.recessed}" />
  <rect x="${left}" y="${y + 4}" width="${w.toFixed(1)}" height="18" rx="2" fill="${fill}" />
  <polygon points="${ix.toFixed(1)},${y + 6} ${(ix + 5).toFixed(1)},${y + 13} ${ix.toFixed(1)},${y + 20} ${(ix - 5).toFixed(1)},${y + 13}" fill="${PALETTE.ink}" stroke="${PALETTE.sheet}" stroke-width="1.2" />
  <text x="${right + 10}" y="${y + 17}" fill="${fill}" font-size="12.5" font-weight="700">${b.score.toFixed(1)}</text>\n`;
    }

    const ly = H - 22;
    svg += `  <rect x="32" y="${ly - 9}" width="10" height="10" fill="${PALETTE.pine}" /><text x="46" y="${ly}" fill="${PALETTE.inkSec}" font-size="10.5">Strong (85+)</text>
  <rect x="130" y="${ly - 9}" width="10" height="10" fill="${PALETTE.slate}" /><text x="144" y="${ly}" fill="${PALETTE.inkSec}" font-size="10.5">Solid (70 to 84)</text>
  <rect x="242" y="${ly - 9}" width="10" height="10" fill="${PALETTE.ochre}" /><text x="256" y="${ly}" fill="${PALETTE.inkSec}" font-size="10.5">Developing (45 to 69)</text>
  <rect x="380" y="${ly - 9}" width="10" height="10" fill="${PALETTE.vermilion}" /><text x="394" y="${ly}" fill="${PALETTE.inkSec}" font-size="10.5">Needs work (&lt;45)</text>
  <polygon points="516,${ly - 8} 521,${ly - 3} 516,${ly + 2} 511,${ly - 3}" fill="${PALETTE.ink}" /><text x="527" y="${ly}" fill="${PALETTE.inkSec}" font-size="10.5">Intermediate (${inter.rawScore} raw / ${esc(inter.finalRung.grade)} final)</text>
</svg>`;
    return svg;
  })();

  // 2. Throughput & Cast Split SVG
  const throughputHpm = (() => {
    const W = 860, H = 340;
    const topSpells = ev.healingSpells.slice(0, 4);
    const maxTot = Math.max(1000, ...topSpells.map((s) => s.eff + s.oh)) * 1.1;
    const totalHealCasts = ev.healingSpells.reduce((s, sp) => s + sp.casts, 0);
    const spellColors = [PALETTE.pine, PALETTE.slate, PALETTE.ochre, PALETTE.ruleStrong];

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Plus Jakarta Sans, Segoe UI, system-ui, sans-serif">
  <rect width="${W}" height="${H}" fill="${PALETTE.paper}" />
  <rect x="14" y="14" width="490" height="${H - 28}" fill="${PALETTE.sheet}" stroke="${PALETTE.rule}" stroke-width="1" />
  <text x="30" y="42" fill="${PALETTE.ink}" font-family="Georgia, serif" font-size="16" font-weight="700">Healing Output &amp; Overheal (${h.totalOhPct}% OH)</text>
  <text x="30" y="60" fill="${PALETTE.inkMuted}" font-size="11">${h.effHeal.toLocaleString()} effective healing across ${totalHealCasts} casts</text>\n`;

    const lx = 195, lw = 235, sy = 92, sgap = 56;
    topSpells.forEach((s, i) => {
      const y = sy + i * sgap;
      const ew = (s.eff / maxTot) * lw;
      const ow = (s.oh / maxTot) * lw;
      svg += `  <text x="30" y="${y + 12}" fill="${PALETTE.ink}" font-size="12" font-weight="600">${esc(s.name)}</text>
  <text x="30" y="${y + 26}" fill="${PALETTE.inkMuted}" font-size="9.5">${s.casts} casts | ${s.ohPct}% OH${s.hpm ? ` | ${s.hpm} HPM` : ""}</text>
  <rect x="${lx}" y="${y + 3}" width="${lw}" height="16" rx="2" fill="${PALETTE.recessed}" />
  <rect x="${lx}" y="${y + 3}" width="${Math.max(4, ew).toFixed(1)}" height="16" rx="2" fill="${spellColors[i % spellColors.length]}" />
  ${ow > 1 ? `<rect x="${(lx + ew).toFixed(1)}" y="${y + 3}" width="${ow.toFixed(1)}" height="16" fill="${PALETTE.ruleStrong}" />` : ""}
  <text x="${lx + lw + 8}" y="${y + 15}" fill="${PALETTE.ink}" font-size="11.5" font-weight="600">${(s.eff / 1000).toFixed(1)}k</text>\n`;
    });

    const rx = 520, rw = 326;
    const maxCasts = Math.max(10, ev.offensive.safeOffCasts, ev.offensive.lowManaOffCasts, totalHealCasts) * 1.2;
    const bars = [
      { label: "Safe Offensive (>60% Mana)", val: ev.offensive.safeOffCasts, color: PALETTE.slate },
      { label: "Low-Mana Offensive (<60% Mana)", val: ev.offensive.lowManaOffCasts, color: PALETTE.vermilion },
      { label: "Healing Casts", val: totalHealCasts, color: PALETTE.pine },
    ];
    svg += `  <rect x="${rx}" y="14" width="${rw}" height="${H - 28}" fill="${PALETTE.sheet}" stroke="${PALETTE.rule}" stroke-width="1" />
  <text x="${rx + 18}" y="42" fill="${PALETTE.ink}" font-family="Georgia, serif" font-size="16" font-weight="700">Cast Split (${ev.offensive.totalOffCasts + totalHealCasts} Casts)</text>
  <text x="${rx + 18}" y="60" fill="${PALETTE.inkMuted}" font-size="11">${ev.offensive.totalOffCasts} offensive vs. ${totalHealCasts} healing casts</text>\n`;

    const rbx = rx + 18, rbw = rw - 54;
    bars.forEach((b, i) => {
      const y = 96 + i * 68;
      const w = (b.val / maxCasts) * rbw;
      svg += `  <text x="${rbx}" y="${y}" fill="${PALETTE.ink}" font-size="11.5" font-weight="600">${esc(b.label)}</text>
  <rect x="${rbx}" y="${y + 10}" width="${rbw}" height="18" rx="2" fill="${PALETTE.recessed}" />
  <rect x="${rbx}" y="${y + 10}" width="${Math.max(2, w).toFixed(1)}" height="18" rx="2" fill="${b.color}" />
  <text x="${rbx + w + 7}" y="${y + 23}" fill="${b.color}" font-size="11.5" font-weight="700">${b.val}</text>\n`;
    });
    svg += `</svg>`;
    return svg;
  })();

  // 3. Mana Curve SVG
  const manaCurve = (() => {
    const W = 860, H = 310, x0 = 56, x1 = 830, y0 = 74, y1 = 248;
    const maxMin = Math.max(5, Math.ceil(ev.durationSec / 60));
    const mx = (m) => x0 + (Math.min(maxMin, m) / maxMin) * (x1 - x0);
    const my = (pct) => y1 - (pct / 100) * (y1 - y0);
    const series = ev.mana.manaSeries.length ? ev.mana.manaSeries : [{ min: 0, pct: 100 }, { min: maxMin, pct: 100 }];
    const pts = series.map((p) => `${mx(p.min).toFixed(1)},${my(p.pct).toFixed(1)}`).join(" ");
    const areaPts = `${mx(series[0].min).toFixed(1)},${y1} ${pts} ${mx(series[series.length - 1].min).toFixed(1)},${y1}`;

    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Plus Jakarta Sans, Segoe UI, system-ui, sans-serif">
  <rect width="${W}" height="${H}" fill="${PALETTE.paper}" />
  <rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="${PALETTE.sheet}" stroke="${PALETTE.rule}" stroke-width="1" />
  <text x="32" y="42" fill="${PALETTE.ink}" font-family="Georgia, serif" font-size="17" font-weight="700">Mana Economy Across ${esc(ev.zoneName)} (${ev.pullCount} Pulls)</text>
  <text x="32" y="60" fill="${PALETTE.inkMuted}" font-size="11.5">5SR capture: ${ev.fiveSr.pct}% | OOM pulls (&lt;10%): ${ev.mana.oomPulls.length} | Min mana: ${ev.mana.minManaPct}% | Potions: ${ev.mana.manaPotions}</text>
  <rect x="${x0}" y="${my(10).toFixed(1)}" width="${x1 - x0}" height="${(y1 - my(10)).toFixed(1)}" fill="${PALETTE.vermilion}" fill-opacity="0.10" />\n`;

    for (const pct of [0, 10, 60, 100]) {
      const y = my(pct);
      const col = pct === 10 ? PALETTE.vermilion : (pct === 60 ? PALETTE.ochre : PALETTE.rule);
      svg += `  <line x1="${x0}" y1="${y.toFixed(1)}" x2="${x1}" y2="${y.toFixed(1)}" stroke="${col}" stroke-dasharray="${pct === 10 || pct === 60 ? "5,4" : "none"}" stroke-width="${pct === 10 || pct === 60 ? "1.2" : "1"}" />
  <text x="${x0 - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${col === PALETTE.rule ? PALETTE.inkMuted : col}" font-size="10">${pct}%</text>\n`;
    }

    const step = maxMin <= 15 ? 3 : maxMin <= 35 ? 5 : 10;
    for (let m = 0; m <= maxMin; m += step) {
      const x = mx(m);
      svg += `  <line x1="${x.toFixed(1)}" y1="${y0}" x2="${x.toFixed(1)}" y2="${y1}" stroke="${PALETTE.rule}" stroke-opacity="0.55" stroke-width="1" />
  <text x="${x.toFixed(1)}" y="${y1 + 16}" text-anchor="middle" fill="${PALETTE.inkMuted}" font-size="10">${m}m</text>\n`;
    }

    for (const b of ev.bossStats.slice(0, 8)) {
      const x = mx(b.relMin);
      svg += `  <line x1="${x.toFixed(1)}" y1="${y0}" x2="${x.toFixed(1)}" y2="${y1}" stroke="${PALETTE.ruleStrong}" stroke-dasharray="3,3" stroke-width="1" />
  <text x="${x.toFixed(1)}" y="${y0 - 5}" text-anchor="middle" fill="${PALETTE.inkSec}" font-size="9">${esc(b.name.split(" ")[0])}</text>\n`;
    }

    svg += `  <polygon points="${areaPts}" fill="${PALETTE.slate}" fill-opacity="0.09" />
  <polyline points="${pts}" fill="none" stroke="${PALETTE.slate}" stroke-width="2" stroke-linejoin="round" />\n`;

    for (const p of series.filter((pt) => pt.pct < 10).slice(0, 12)) {
      svg += `  <circle cx="${mx(p.min).toFixed(1)}" cy="${my(p.pct).toFixed(1)}" r="3.5" fill="${PALETTE.vermilion}" stroke="${PALETTE.sheet}" stroke-width="1.2" />\n`;
    }
    svg += `</svg>`;
    return svg;
  })();

  return { pillarScores, throughputHpm, manaCurve };
}
