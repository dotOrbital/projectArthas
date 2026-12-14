import { buildActionableHabits, buildDynamicStrengths, buildThreeMoments } from "../scoring/coachingEngine.mjs";

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * Generates an interactive 8-slide Archival Combat Ledger HTML deck for any graded run,
 * enforcing all rules in docs/design_guidelines.md.
 */
export function renderHtmlDeck(ev) {
  const beg = ev.scoring.beginner;
  const inter = ev.scoring.intermediate;
  const h = ev.healer;
  const t = ev.tank;
  const durMin = (ev.durationSec / 60).toFixed(1);
  const combMin = (ev.totalCombatSec / 60).toFixed(1);
  const bossKills = ev.bossStats.filter((b) => b.success).length;
  const totalHealCasts = ev.healingSpells.reduce((s, sp) => s + sp.casts, 0);

  const partyRowsHtml = ev.party
    .map((p) => {
      const tagClass = p.role === "Healer" ? "tag tag-healer" : p.role === "Tank" ? "tag tag-tank" : p.deaths > 0 ? "tag tag-bad" : "tag";
      return `<tr>
        <td><strong>${esc(p.shortName)}</strong></td>
        <td><span class="${tagClass}">${esc(p.role)}</span></td>
        <td class="num align-r">${p.dps.toFixed(1)}</td>
        <td class="num align-r">${p.interrupts} / ${p.dispels}</td>
        <td class="num align-r ${p.deaths > 0 ? "c-vermilion" : "c-pine"}">${p.deaths}${p.feignDeaths ? ` (${p.feignDeaths} FD)` : ""}</td>
      </tr>`;
    })
    .join("\n");

  const spellRowsHtml = ev.healingSpells
    .slice(0, 6)
    .map((s) => `<tr>
      <td><strong>${esc(s.name)}</strong></td>
      <td class="num align-r">${s.casts}</td>
      <td class="num align-r">${s.eff.toLocaleString()}</td>
      <td class="num align-r ${s.ohPct === 0 ? "c-pine" : ""}">${s.ohPct}%</td>
      <td class="num align-r">${s.hpm ?? "n/a"}</td>
    </tr>`)
    .join("\n");

  const habits = buildActionableHabits("healer", ev, 3);
  const strengths = buildDynamicStrengths(ev, 3);
  const moments = buildThreeMoments("healer", ev);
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

  // Death forensics blocks (up to 2 counted or first 2 deaths)
  const featuredDeaths = ev.deathAudits.filter((d) => d.verdict !== "excused").slice(0, 2);
  const excusedDeaths = ev.deathAudits.filter((d) => d.verdict === "excused");
  const initialDeath = featuredDeaths[0] || ev.deathAudits[0] || null;
  const initialFrame = initialDeath && initialDeath.frames.length
    ? initialDeath.frames[Math.max(0, initialDeath.frames.length - 2)]
    : { relSec: 0, hpPct: 100, hpText: "No deaths", summary: "Zero party deaths recorded", healerState: "Clean run" };

  const deathBlocksHtml = featuredDeaths.length
    ? featuredDeaths
        .map((d, dIdx) => {
          const rows = (d.frames.length ? d.frames.slice(-4) : [{ relSec: 0, kind: "miss", hpPct: 0, hpText: "0%", summary: `${d.victim} died (${d.dmgTotal} dmg)`, healerState: `${d.healsOnVictim} heals` }])
            .map((fr, fIdx) => {
              const cls = [
                fr.kind === "warn" ? "row-warn" : fr.kind === "miss" ? "row-miss" : "",
                dIdx === 0 && fIdx === Math.max(0, Math.min(3, d.frames.length - 1) - 1) ? "is-selected" : "",
              ].filter(Boolean).join(" ");
              return `<tr class="${cls}" tabindex="0" data-pull="${esc(`Pull #${d.pullId ?? "?"} · ${fr.relSec}s`)}" data-hp="${fr.hpPct}" data-hptext="${esc(fr.hpText)}" data-action="${esc(fr.summary)}" data-state="${esc(fr.healerState)}">
                <td class="ts">${fr.relSec}s</td>
                <td>${esc(fr.summary)}</td>
              </tr>`;
            })
            .join("\n");
          return `<div>
            <div class="death-block-head">
              <h3>Pull #${d.pullId ?? "?"} (${esc(d.rel)}) &middot; ${esc(d.victim)}</h3>
              <span class="tag tag-dark-bad">${d.victimRole === "DPS" ? "-1 Step" : "-2 Steps"}</span>
            </div>
            <table class="log-table"><tbody>${rows}</tbody></table>
          </div>`;
        })
        .join("\n")
    : `<div style="grid-column: 1 / -1; padding: 20px 0; color: var(--charcoal-muted);">Zero healer-attributed party deaths recorded across all ${ev.pullCount} pulls.</div>`;

  // Downsample mana curve cleanly for Chart.js
  const rawSeries = ev.mana.manaSeries.length ? ev.mana.manaSeries : [{ min: 0, pct: 100 }, { min: Math.max(1, Math.round(ev.durationSec / 60)), pct: 100 }];
  const stride = Math.max(1, Math.floor(rawSeries.length / 32));
  const chartMana = rawSeries.filter((p, i) => i === 0 || i === rawSeries.length - 1 || p.pct < 10 || i % stride === 0).slice(0, 42);

  const clientData = {
    beg: {
      grade: beg.finalRung.grade,
      rawScore: beg.rawScore,
      rawGrade: beg.rawRung.grade,
      penaltySteps: beg.penaltySteps,
      appWeight: beg.applicableBaseWeight,
      cats: beg.categories.map((c) => c.score),
    },
    inter: {
      grade: inter.finalRung.grade,
      rawScore: inter.rawScore,
      rawGrade: inter.rawRung.grade,
      penaltySteps: inter.penaltySteps,
      appWeight: inter.applicableBaseWeight,
      cats: inter.categories.map((c) => c.score),
    },
    party: {
      labels: ev.party.map((p) => p.shortName),
      dps: ev.party.map((p) => p.dps),
      healK: ev.party.map((p) => +(p.effHeal / 1000).toFixed(1)),
    },
    casts: [ev.offensive.safeOffCasts, ev.offensive.lowManaOffCasts, totalHealCasts],
    mana: chartMana.map((p) => ({ x: `${p.min}m`, y: p.pct })),
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(ev.zoneName)} Combat Ledger: ${esc(h.shortName)} &amp; Party Review</title>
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
  <main class="deck" id="deckMain" aria-label="${esc(ev.zoneName)} Combat Log Review Deck">
    <section class="slide slide-top-anchor active" data-slide="1" aria-label="Run Overview">
      <div class="slide-body">
        <div class="cover-grid">
          <div>
            <h1>${esc(h.shortName)} in ${esc(ev.zoneName)}</h1>
            <p class="lead" style="margin-top: 14px;">
              Cleared ${bossKills} of ${ev.bossStats.length} bosses across ${ev.pullCount} pulls (${durMin} min) with ${h.effHeal.toLocaleString()} effective healing (${h.totalOhPct}% overheal) and ${h.dps.toFixed(1)} DPS. Raw Beginner execution scored ${beg.rawScore} (${esc(beg.rawRung.grade)}), stepped down ${beg.penaltySteps} rung(s) to ${esc(beg.finalRung.grade)}.
            </p>
            <div class="cover-controls">
              <div class="bracket-toggle" role="group" aria-label="Rubric bracket">
                <button type="button" class="bracket-btn" data-bracket="beginner" aria-pressed="true">Beginner Rubric</button>
                <button type="button" class="bracket-btn" data-bracket="intermediate" aria-pressed="false">Intermediate Rubric</button>
              </div>
              <div class="context-strip">
                <span><strong>${esc(h.className)}</strong> iLvl ${h.ilvl || "n/a"}</span>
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
          <div class="ledger-cell"><div class="l-val c-pine"><span class="counter" data-target="${bossKills}">${bossKills}</span> / ${ev.bossStats.length}</div><div class="l-title">Bosses Cleared</div><div class="l-note">${t.deaths} tank deaths, ${h.deaths} healer deaths across ${ev.pullCount} pulls.</div></div>
          <div class="ledger-cell"><div class="l-val c-slate"><span class="counter" data-target="${h.totalOhPct}" data-dec="1">${h.totalOhPct}</span>%</div><div class="l-title">Total Overheal</div><div class="l-note">${h.effHeal.toLocaleString()} effective healing across ${totalHealCasts} casts.</div></div>
          <div class="ledger-cell"><div class="l-val"><span class="counter" data-target="${h.dps.toFixed(1)}" data-dec="1">${h.dps.toFixed(1)}</span></div><div class="l-title">Healer DPS</div><div class="l-note">${h.dmgDone.toLocaleString()} total damage alongside ${ev.fiveSr.pct}% 5SR capture.</div></div>
          <div class="ledger-cell"><div class="l-val c-vermilion"><span class="counter" data-target="${ev.mana.oomPulls.length}">${ev.mana.oomPulls.length}</span></div><div class="l-title">Sub-10% Mana Pulls</div><div class="l-note">Min mana ${ev.mana.minManaPct}% with ${ev.offensive.lowManaOffCasts} low-mana offensive casts.</div></div>
        </div>
      </div>
    </section>

    <section class="slide" data-slide="2" aria-label="Party Telemetry">
      <div class="slide-body">
        <h2>One combat-log pass captures Tank, Healer, and DPS together</h2>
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
          <h2>Five-pillar calibration across Beginner and Intermediate curves</h2>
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
        <h2>Core strengths and highest-leverage fixes</h2>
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
        <h2>Death forensics (${beg.wipeFaultDeaths + beg.isolatedDpsFaultDeaths} counted, ${beg.excusedDeaths} excused)</h2>
        <div class="replay-hud" aria-live="polite">
          <div><div class="hud-label">Selected Frame</div><div class="hud-pull" id="hudPull">${esc(initialDeath ? `Pull #${initialDeath.pullId ?? "?"} · ${initialFrame.relSec}s` : "Clean Run")}</div></div>
          <div class="hp-bar-wrap">
            <div class="hp-bar-meta"><span>${esc(initialDeath ? initialDeath.victim + " HP" : "Party HP")}</span><span id="hudHpText">${esc(initialFrame.hpText)}</span></div>
            <div class="hp-track"><div class="hp-fill" id="hudHpFill"></div></div>
          </div>
          <div class="hud-healer"><strong id="hudHealerAction">${esc(initialFrame.summary)}</strong><span id="hudHealerState">${esc(initialFrame.healerState)}</span></div>
        </div>
        <div class="forensics-grid">${deathBlocksHtml}</div>
        <div class="fairness-footnote">
          <strong>Fairness &amp; Carry</strong>
          <span>${excusedDeaths.length ? excusedDeaths.map((d) => `Pull #${d.pullId ?? "?"} (${d.victim}): ${d.excuseReason}`).join("; ") : "No excused deaths"}. ${esc(moments[2].text)}</span>
        </div>
      </div>
    </section>

    <section class="slide" data-slide="6" aria-label="Cast Split and Healing Toolkit">
      <div class="slide-body">
        <h2>Cast split and healing spell efficiency</h2>
        <div class="split-wide">
          <div class="chart-frame"><canvas id="castSplitChart"></canvas></div>
          <div>
            <table class="ledger">
              <thead><tr><th>Healing Spell</th><th class="align-r">Casts</th><th class="align-r">Effective</th><th class="align-r">OH%</th><th class="align-r">HPM</th></tr></thead>
              <tbody>${spellRowsHtml}</tbody>
            </table>
            <div class="ratio-callout">
              <strong>${ev.offensive.totalOffCasts} offensive casts vs. ${totalHealCasts} healing casts.</strong> Keeping offensive casts above 60% mana preserves damage output while protecting emergency mana reserves.
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="slide" data-slide="7" aria-label="Mana Economy">
      <div class="slide-body">
        <h2>Mana economy across ${ev.pullCount} pulls (${ev.mana.oomPulls.length} dips below 10%)</h2>
        <div class="chart-frame" style="flex: 1; max-height: 325px; margin-top: 10px;"><canvas id="manaChart"></canvas></div>
        <div class="mana-summary">
          <div class="mana-stat"><div class="ms-head">5SR Capture</div><p>${ev.fiveSr.pct}% of active combat (${ev.fiveSr.fiveSrSec}s) spent regenerating Spirit ticks.</p></div>
          <div class="mana-stat"><div class="ms-head c-vermilion">Lowest Point</div><p>Minimum mana hit ${ev.mana.minManaPct}% (Pull #${ev.mana.minManaPull ?? "?"}) with ${ev.mana.manaPotions} Mana Potions used.</p></div>
          <div class="mana-stat"><div class="ms-head c-pine">Offensive Floor</div><p>${ev.offensive.lowManaOffCasts} offensive casts landed below the 60% mana floor.</p></div>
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
            <div class="coach-q">Did the party align on hybrid DPS vs. healing expectations before starting ${esc(ev.zoneName)}?</div>
            <div class="coach-q">Were party health frames and dispellable debuffs easy to spot during high-pressure pulls?</div>
            <div class="coach-q">Are Mana Potions, cleanses, and interrupts bound to accessible hotkeys?</div>
          </aside>
        </div>
      </div>
    </section>
  </main>

  <nav class="deck-footer" aria-label="Slide Navigation">
    <span class="footer-meta">WoW: ${esc(ev.scoring.ruleset)} &middot; ${esc(ev.zoneName)} &middot; v${esc(ev.schemaVersion)}</span>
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
    const tabLabels = ['01 Cover', '02 Party', '03 Pillars', '04 Review', '05 Deaths', '06 Spells', '07 Mana', '08 Plan'];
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
        [{ val: 60, color: '#8c5a10', label: '60% offensive floor' }, { val: 10, color: '#a83222', label: '10% OOM danger' }].forEach((ln) => {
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
            { label: 'DPS', data: DATA.party.dps, backgroundColor: '#1e3a5f', borderRadius: 2 },
            { label: 'Eff. Heal (k)', unitSuffix: 'k', data: DATA.party.healK, backgroundColor: '#1f5e3b', borderRadius: 2 }
          ]},
          options: { responsive: true, maintainAspectRatio: false, animation: { duration: prefersReduced ? 0 : 400 }, layout: { padding: { top: 18 } }, plugins: { legend: { position: 'top', align: 'start', labels: { boxWidth: 11 } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: gridColor }, beginAtZero: true } } }
        });
      }
      if (n === 3) {
        charts[3] = new Chart(document.getElementById('pillarChart'), {
          type: 'bar', plugins: [inlineBarLabels],
          data: { labels: ['1. Triage', '2. Mana & Ranks', '3. Strategy & Threat', '4. Dispels & Utility', '5. Self-Care'], datasets: [
            { label: 'Beginner', data: DATA.beg.cats, backgroundColor: '#1e3a5f', borderRadius: 2 },
            { label: 'Intermediate', data: DATA.inter.cats, backgroundColor: '#cfc5b4', borderColor: '#70685f', borderWidth: 1, borderRadius: 2 }
          ]},
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, animation: { duration: prefersReduced ? 0 : 400 }, layout: { padding: { right: 34 } }, plugins: { legend: { position: 'top', align: 'start', labels: { boxWidth: 11 } } }, scales: { x: { max: 100, grid: { color: gridColor } }, y: { grid: { display: false } } } }
        });
      }
      if (n === 6) {
        charts[6] = new Chart(document.getElementById('castSplitChart'), {
          type: 'bar', plugins: [inlineBarLabels],
          data: { labels: ['Safe Offensive (>60% Mana)', 'Low-Mana Offensive (<60%)', 'Healing Spells'], datasets: [{ label: 'Casts', data: DATA.casts, backgroundColor: ['#1e3a5f', '#a83222', '#1f5e3b'], borderRadius: 2, barThickness: 36 }] },
          options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, animation: { duration: prefersReduced ? 0 : 400 }, layout: { padding: { right: 36 } }, plugins: { legend: { display: false } }, scales: { x: { grid: { color: gridColor }, beginAtZero: true }, y: { grid: { display: false } } } }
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
