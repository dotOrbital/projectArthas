# ProjectArthas Reporting Engine Replacement Guide (`v1.3.0`)

This package (`@arthas/wow-dungeon-grader` at `C:\Users\jkncg\.gemini\antigravity\scratch\wow-dungeon-grader`) is a **complete, zero-dependency replacement for ALL combat-log reporting, role grading, coaching generation, and report/chart rendering logic in ProjectArthas**.

---

## 1. Source Conversation & Reference Links (For Any Agent Working in ProjectArthas)

If an agent in the ProjectArthas workspace needs full design history, forensic combat-log verification notes, or live sample outputs:

- **Primary Conversation Link:** `[Healer Compare — v1.3.0 Multi-Role Reporting Engine](conversation://023bf57f-093e-4907-a508-05adc0deae06)`
- **Compact Transcript (read first):** `C:\Users\jkncg\.gemini\antigravity\brain\023bf57f-093e-4907-a508-05adc0deae06\.system_generated\logs\transcript.jsonl`
- **Full Transcript (only for truncated lines):** `C:\Users\jkncg\.gemini\antigravity\brain\023bf57f-093e-4907-a508-05adc0deae06\.system_generated\logs\transcript_full.jsonl`
- **Artifact Directory (Live Verified Sample Reports & Audit):** `C:\Users\jkncg\.gemini\antigravity\brain\023bf57f-093e-4907-a508-05adc0deae06\`
  - Critical Audit & 5x Proposal: `carbon_forensic_audit_and_5x_proposal.md`
  - BRD Paladin DPS (`Bao-Kahn`, `A+` / `B`): `brd_bao_dps\blackrock_depths_bao_dps_report.md` & `blackrock_depths_bao_dps_presentation.html`
  - BRD Warrior Tank (`Spinnicker`, `A-` / `B-`): `brd_spinnicker_tank\blackrock_depths_spinnicker_tank_report.md` & `blackrock_depths_spinnicker_tank_presentation.html`
  - ZF Hybrid Shaman Healer (`Henny`, `C+` / `D`): `zf_healer_report.md` & `zf_run_presentation.html`
- **Sibling HOW Coaching Engine Fork:** `[Healer Compare — HOW Coaching Fork](conversation://d52c5858-335a-4095-9318-6472c9d4589f)`
- **Root Specification Conversation:** `[WoW Dungeon And Raid Analysis](conversation://7b31a39d-fbfa-4aa4-9966-8ef1ebf3fe3b)`

---

## 2. Cutover Instructions: Replacing ALL Legacy Reporting in ProjectArthas

1. **Copy the package into ProjectArthas:**
   - Copy `C:\Users\jkncg\.gemini\antigravity\scratch\wow-dungeon-grader` into ProjectArthas (e.g., `packages/wow-dungeon-grader` or `src/lib/wow-dungeon-grader`).
   - **Zero `npm install` needed:** Pure Node.js ESM (`node >= 18`, `fs`, `path`, `readline`).

2. **Delete / Retire ALL legacy ProjectArthas reporting code:**
   - Remove any existing combat-log damage/healing meters, old role rubric calculators, hardcoded prompt/template report writers, legacy chart generators, and any JSON/`View C` dump sections in user-facing reports.
   - Do **not** wrap or blend old scoring weights with `v1.3.0`; `@arthas/wow-dungeon-grader` owns the full pipeline from raw `WoWCombatLog*.txt` lines through sanity-gated Markdown, SVGs, HTML decks, and structured JSON.

3. **Wire ProjectArthas to the Unified `v1.3.0` Orchestrator (`src/index.mjs`):**

### Option A: Single-Player Report (Auto-Detects Role or Targets Named Character)
```js
import { listDungeonRuns, evaluateDungeonRun } from "@arthas/wow-dungeon-grader";

// 1. Populate ProjectArthas dungeon picker (auto-filters out city/travel zones)
const runs = await listDungeonRuns(combatLogPath);

// 2. Generate complete v1.3.0 evaluation + coaching + visual bundle
//    role: "auto" defaults to the log recorder (0x511) or matches `player`'s detected role ("tank" | "healer" | "dps")
const bundle = await evaluateDungeonRun(combatLogPath, {
  zone: "Blackrock Depths", // optional; defaults to latest dungeon in log
  player: "Bao",            // optional; defaults to logger or primary healer
  role: "auto",             // "auto" | "tank" | "healer" | "dps"
  ruleset: "forever",       // "forever" (1.60.1 default) | "midnight" (Retail toggle)
});

// Everything ProjectArthas UI or export needs:
// bundle.grades.beginner      -> { rawScore, rawGrade, finalGrade, finalLabel, penaltySteps }
// bundle.grades.intermediate  -> { rawScore, rawGrade, finalGrade, finalLabel, penaltySteps }
// bundle.coaching.threeMoments-> [Signature Play, Costliest Mechanical Leak, Clutch Carry Window]
// bundle.coaching.strengths   -> Top 3 verified strengths (>=80/100)
// bundle.coaching.habits      -> Top 3 actionable HOW habits ({ title, culprit, how, payoff })
// bundle.markdown             -> Complete View A + View B Markdown report (0 View C, 0 em-dashes)
// bundle.htmlDeck             -> Standalone 8-slide interactive Archival Combat Ledger HTML deck
// bundle.svgs                 -> { "pillar_scores.svg": "...", ... } warm-paper SVGs
// bundle.evaluation           -> Internal canonical v1.3.0 JSON telemetry for native UI components
// bundle.sanity               -> { ok: true, issues: [] } (14-check pre-render gate)
```

### Option B: Full 5-Player Party Scorecard (Grades Tank + Healer + All 3 DPS Together)
```js
import { evaluateFullPartyRun } from "@arthas/wow-dungeon-grader";

const partyResult = await evaluateFullPartyRun(combatLogPath, {
  zone: "Blackrock Depths",
  ruleset: "forever",
});

// partyResult.meterParityPct -> e.g. 100 (verified against raw creature damage taken)
// partyResult.partySummary   -> 5-row summary array (player, className, role, beginnerGrade, topHabit)
// partyResult.reports        -> 5 full `bundle` objects (Tank, Healer, 3 DPS), all sanity-gated
```

---

## 3. Binding Design & Prose Contracts to Preserve in ProjectArthas UI

When rendering `bundle.evaluation` or `bundle.coaching` inside ProjectArthas's native frontend components:
- Follow `docs/design_guidelines.md` (zero neon-cyan/violet dark-slate glassmorphism, zero `.eyebrow` pill kickers above headings, zero gradient text, zero chart captions underneath self-labeled bars, `tabular-nums` on all numbers, `>=44px` touch controls).
- Follow `docs/healer_report_voice_prompt.md` (5-tier grade-scaled coaching voice from `S+` hype down to `D/F` calm reset, 3-part **Culprit + In-Game HOW + Payoff** on every habit, zero `View C` raw JSON in user views, zero em/en dashes or `->` text arrows in prose).
