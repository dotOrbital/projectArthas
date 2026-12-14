# Pre-Transplant Verification Ledger (`@arthas/wow-dungeon-grader` v1.3.0)

All findings (`F1` to `F11`), the sibling chat's **HOW Coaching Engine**, all **5 Carbon Proposal Pillars**, and all **3 Hardening Rules** are implemented and verified across **DPS (`Bao-Kahn`, BRD)**, **Tank (`Spinnicker`, BRD)**, and **Healer (`Henny`, ZF)** with `100%` meter parity and `0` sanity-gate violations.

## Resolution Status

| ID | Status | Component | What Was Fixed & Verified in `v1.3.0` |
| :---: | :---: | :--- | :--- |
| F1 | **DONE** | `combatLogParser.mjs` | Filtered `UNIT_DIED` where `cols[9] === "1"` (`Feign Death`). Hunter `Zugz` now reports `0` real deaths (`21 FD`). |
| F2 | **DONE** | `combatLogParser.mjs` & `dpsGrader.mjs` | Split intake into 3 buckets (`frontalCleaveDmg`, `avoidableHazardDmg`, `ambientSpellDmg`), scaled as `% Max HP/min` vs. non-tank peer median (`Hardening #1`). |
| F3 | **DONE** | `tankGrader.mjs` & `tankRenderers.mjs` | Built and verified full 5-pillar `--role tank` grader, warm-paper SVGs, Markdown report, and 8-slide HTML deck. |
| F4 | **DONE** | `dpsGrader.mjs` | Auto-sets `1e` (`Offensive cooldowns`) to `n/a` (proportionally rescaled) when sub-60 bracket has no unlocked burst CD. |
| F5 | **DONE** | `coachingEngine.mjs` + all renderers | Integrated sibling chat's **HOW Coaching Engine** (`buildActionableHabits`, `buildDynamicStrengths`, `plural`) + `buildThreeMoments` (`Signature Play`, `Costliest Leak`, `Clutch Carry Window`). |
| F6 | **DONE** | `combatLogParser.mjs` | Expanded all 9 Classic/Forever class signatures (stances, auras, forms, aspects) + ACL `ownerGUID` Pet/Totem damage (`+170.9k` on `Zugz`) + `DAMAGE_SHIELD` (`+72.6k` on `Spinnicker`) + `ENVIRONMENTAL_DAMAGE` (`Lava`). |
| F7 | **DONE** | `zoneScanner.mjs` | `--list-runs` now defaults to real dungeon/raid segments (`encounterCount > 0` or `difficultyId > 0`) with `--all-zones` override. |
| F8 | **DONE** | `combatLogParser.mjs`, `tankGrader.mjs`, `dpsGrader.mjs` | Causal Wipe-Chain engine (`CASCADE_WIPE = 0` penalty after Tank/Healer dies first; `Bao` cleared of Pull #64 wipe death), `Spinnicker` Pull #59 Lava death + Pull #64 Healer-OOM excuse accurately attributed, and deaths 100% decoupled from raw 0-100 criteria. |
| F9 | **DONE** | `ladder.mjs` | Added role-specific `S+..F` subtitles (`healer`, `tank`, `dps`). |
| F10 | **DONE** | `combatLogParser.mjs` & `tankGrader.mjs` | Disjoint Tank buckets: Active Self-Mitigation (`2a`: `406` casts), Debuff Shouts (`2b`: `466` casts), and Armor Sunders (`5c`: `29` Sunders, `0.34/pull`), plus `149,414` Tank self-healing & `"Restore Mana"` / `"Healing Potion"` tracking. |
| F11 | **DONE** | `sanityGate.mjs` & `wow-grade.mjs` | Automated 14-check pre-render Semantic & Visual Sanity Gate (`Hardening #3`) + corpse-run exclusion on `activeUptimePct` (`Hardening #2`) enforced on every CLI run. |
