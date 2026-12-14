# `@arthas/wow-dungeon-grader` (`v1.3.0`)

Zero-dependency Node.js ESM reporting and coaching engine for *World of Warcraft: Forever* (`1.60.1`, default) and *Midnight* (`midnight` toggle). Built to **replace 100% of legacy combat-log reporting logic in ProjectArthas** across **Tank**, **Healer**, and **DPS**.

See **[PROJECT_ARTHAS_REPLACEMENT_GUIDE.md](./PROJECT_ARTHAS_REPLACEMENT_GUIDE.md)** for full cutover instructions and source conversation links (`conversation://023bf57f-093e-4907-a508-05adc0deae06`).

## CLI Usage

```powershell
# 1. List detected dungeon/raid runs in a log (filters out city/travel zones by default)
node bin/wow-grade.mjs --log "S:\GAMES\BLIZZARD\World of Warcraft\_forever_\Logs\WoWCombatLog-121126_091452.txt" --list-runs

# 2. Grade a single player (role auto-detected from log!)
node bin/wow-grade.mjs --log "<path>" --zone "Blackrock Depths" --player "Bao" --out "./out/bao"

# 3. Grade a specific role explicitly (healer | tank | dps)
node bin/wow-grade.mjs --log "<path>" --zone "Blackrock Depths" --role tank --player "Spinnicker" --out "./out/spin"

# 4. Grade ALL 5 party members (Tank + Healer + 3 DPS) in one command
node bin/wow-grade.mjs --log "<path>" --zone "Blackrock Depths" --party --out "./out/brd_party"
```

## Unified Programmatic API

```js
import {
  listDungeonRuns,
  evaluateDungeonRun,
  evaluateFullPartyRun,
} from "./src/index.mjs";

const bundle = await evaluateDungeonRun(logPath, {
  zone: "Blackrock Depths",
  player: "Bao",
  role: "auto", // auto-resolves Tank, Healer, or DPS
});
```

## Bundled Documentation (`docs/`)

- `multi_role_v1.3_specification.md` — Authoritative `v1.3.0` multi-role parser, causal wipe-chain, 3-bucket `% Max HP/min` mechanics, capability-gated dispels, HOW Coaching Engine, and 14-point Sanity Gate spec.
- `carbon_forensic_audit_and_5x_proposal.md` — Raw combat-log forensic audit and `v1.3.0` architectural rationale.
- `healer_grading_specification.md` — Foundational `v1.2.1` Healer deep-dive reference.
- `healer_report_voice_prompt.md` — Grade-scaled (`S+` to `F`) humanized voice dial + Actionable HOW rule.
- `design_guidelines.md` — Binding anti-AI-slop Archival Combat Ledger visual system.
- `pre_transplant_findings.md` — Verified `F1..F11` resolution ledger.
