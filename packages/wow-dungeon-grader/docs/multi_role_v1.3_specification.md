# Multi-Role Combat-Log Grading & Reporting Specification (`v1.3.0`)

This specification defines the complete **`v1.3.0` Reporting & Coaching Engine** (`@arthas/wow-dungeon-grader`) designed to **replace 100% of legacy reporting logic in ProjectArthas**. It unifies **Tank**, **Healer**, and **DPS** evaluation on a single zero-leak `WoWCombatLog.txt` parser (`WoW: Forever` `1.60.1` primary default + `Midnight` Retail toggle).

---

## 1. Zero-Leak Combat-Log Ingestion (`combatLogParser.mjs`)

Every run is parsed in a single pass across all 5 party members simultaneously:

1. **Dungeon Segment Detection (`zoneScanner.mjs`):** Automatically isolates real dungeon/raid segments (`encounterCount > 0` or `difficultyId > 0`), merging graveyard run-back splits inside the same instance and omitting open-world city/travel noise unless `includeAllZones: true` is passed.
2. **Owner/Pet/Totem Attribution:** Tracks `SPELL_SUMMON` plus ACL `ownerGUID` (`cols[10]` on `SWING_*`, `cols[13]` on `SPELL_*` / `RANGE_*` / `DAMAGE_SHIELD`) and `0x1111/0x1112/0x2111/0x2112` affiliation flags so Hunter pets, Warlock demons, and Shaman totems roll into their owner's `dmgDone` (with `petDmgDone` preserved separately).
3. **Reactive & Environmental Streams:**
   - Ingests `DAMAGE_SHIELD` (`Retribution Aura`, `Shield Spike`, `Thorns`, `Lightning Shield`, `Holy Shield`) into `dmgDone` and `shieldDmgDone`.
   - Ingests `ENVIRONMENTAL_DAMAGE` (`Lava`, `Fire`, `Falling`, `Slime` at `cols[28..29]`) into `dmgTaken`, `envDmgTaken`, avoidable hazard buckets, and death audit timelines.
4. **Hunter `Feign Death` Filter:** Inspects `UNIT_DIED` `cols[9]` (`unconsciousOnDeath`). When `cols[9] === "1"`, increments `feignDeaths` and suppresses death-audit creation.
5. **Real Consumable & Self-Sustain Accounting:**
   - Credits Classic/*Forever* `"Restore Mana"` and `"Wildvine Potion"` casts alongside `"Mana Potion"` and `"Dark/Demonic Rune"`.
   - Credits `"Healing Potion"` (all ranks), `"Healthstone"`, `"Lifegiving Gem"`, and `"Whipper Root Tuber"` in survival cooldowns, and tracks Tank `selfHealEff` (`Gore Drinker`, `Blood Craze`, `Touch of the Grave`, `Victory Rush`, potions).
6. **Corpse-Run / Dead-Time Exclusion:** Slices out `[UNIT_DIED .. first live post-rez action]` per player when computing `liveCombatSec` and `activeUptimePct` so walk-backs never dilute combat uptime.
7. **Automated Meter-Parity Check:** Computes `meterParityPct = sum(attributedPartyAndPetDmg) / rawHostileDmgTakenFromParty` (target `>= 97%`, verified `100.0%` on live BRD and ZF logs).

---

## 2. Causal Wipe-Chain & Counterfactual "Carry Window" Engine

Deaths within each pull are ordered chronologically before role attribution:

- **`ROOT_DEATH`:** The first critical death in a pull.
- **`CASCADE_WIPE`:** Any death occurring *after* the Tank or Healer has already died in that pull.
  - **Rule:** `CASCADE_WIPE` deaths receive **`0` penalty steps** automatically (preventing false "DPS aggro-rip" blame when threat collapses onto melee after a tank dies).
- **Counterfactual Kit Check (`carryOpportunities`):** At every `ROOT_DEATH` or `CASCADE_WIPE` within `32` yards of a living player, the parser checks whether clutch wipe-save buttons (`Lay on Hands`, `Blessing of Protection`, `Divine Shield`, `Shield Wall`, `Last Stand`, `Healing Potion`, `Nature's Swiftness`, `Power Word: Shield`, `Innervate`, `Restore Mana`) were off cooldown. Unused wipe-saves are surfaced as positive **Clutch Carry Windows** without adding fault penalties to excused wipes.

---

## 3. Mechanics Taxonomy (`% Max HP/min`) & Capability-Gated Dispels

### 3.1 Three-Bucket Non-Swing Damage Intake
All non-auto-attack damage taken is partitioned into three disjoint buckets and normalized as **`% of Player Max HP per live combat minute`** plus **ratio vs. non-tank peer median** (scaling identically from Level 18 Deadmines to Level 60 raids):
1. **`frontalCleaveDmg`:** `Cleave`, `Swipe`, `Thrash`, `Flame/Frost Breath`, `Cone of Cold`, `Backhand`, `Shockwave` (melee positioning in front of mobs).
2. **`avoidableHazardDmg`:** `ENVIRONMENTAL_DAMAGE` (`Lava`, `Fire`, `Falling`) + ground/explosive AoEs (`Flamestrike`, `Rain of Fire`, `Blizzard`, `Bomb`, `Throw Dynamite`, `Conflagration`, `Void Zone`).
3. **`ambientSpellDmg`:** Targeted casts, bleeds, and PBAoEs (`Shadow Word: Pain`, `Immolate`, `Scorch`, `Rend`, `Frost Nova`, `Arcane Explosion`) — tracked for context, never penalized as "ground hazards."

### 3.2 Capability-Gated Persisted Dispel Denominator
- Excludes all **Physical (`0x1`) / undispellable debuffs** (`Rend`, `Hamstring`, `Dire Growl`, `Disarm`, `Backhand`, `Sunder Armor`, `Hooked Net`, `Dazed`, `Skull Crack`).
- Counts only hostile `Magic`, `Poison`, `Disease`, and `Curse` debuffs that **(a) match the evaluated player's class dispel schools** and **(b) persisted `>= 3.5s` or were actively dispelled**.
- Detects missing spell upgrades (e.g., Lvl 42+ Paladin casting `Purify` with `0` `Cleanse` casts while a peer casts `Cleanse`).

---

## 4. Five-Pillar Multi-Role Rubrics & Zero-Tautology Scoring

All three roles share [ladder.mjs](file:///C:/Users/jkncg/.gemini/antigravity/scratch/wow-dungeon-grader/src/scoring/ladder.mjs) (`14` rungs `S+` to `F` with role-specific subtitles, `n/a` proportional rescaling to `100.00`, and deterministic fix-priority ranking `ptsLost * mult`):

- **Zero-Tautology / Single-Penalty Death Rule:** Raw `0..100` criteria strictly measure **pre-death mechanical behaviors** (triage latency, 5SR, frontal cleave `% maxHP/min`, active mitigation `/pull`, `Sunder Armor` `/pull`, `<20%` healer-mana pulls). Deaths never deduct raw points; preventable fault deaths step down the final grade **once** (`-2` rungs for Tank/Healer/self-fault DPS death; `-1` rung for Healer isolated DPS fault; `0` rungs for excused/cascade/OOM deaths).

| Pillar (Weight) | Healer (`healerGrader.mjs`) | DPS (`dpsGrader.mjs`) | Tank (`tankGrader.mjs`) |
| :--- | :--- | :--- | :--- |
| **Pillar 1 (`30%`)** | Triage, danger latency & recovery slope | Party damage share, boss DPS, live uptime, rotation | Party melee share, 0–3s pull anchor, healer protection, taunts |
| **Pillar 2 (`25%`)** | 5SR Spirit capture, rank sizing/OH, drink pacing, OOM/potions | 0–3s threat discipline, melee containment, resets, mana/potions | Active self-mitigation (`Shield Block`), debuff shouts (`TClap`/`Demo`), survival CDs/self-heals, `<25%` spike control |
| **Pillar 3 (`15%`)** | 0–3s pull threat, aggro leash, boss execution, major CDs | Interrupts & CC stops (`8%`), capability-gated dispels (`2.5%`), buffs/off-healing (`4.5%`) | Interrupts (`7.5%`), CC stops (`4.5%`), Lava/ground-fire positioning (`3%`) |
| **Pillar 4 (`15%`)** | Capability-gated dispels, buffs/totems, kicks, `<60%` mana DPS floor | Frontal cleave & ground hazards (`% maxHP/min` vs peers), intake vs tank, boss hazards | Boss pull healer readiness (`>=70%`), trash pull pacing (`<20%` healer mana), boss clear rate |
| **Pillar 5 (`15%`)** | Personal `<40%` danger time, self-recovery, melee survival, hazards | `<30%` HP danger exposure, defensives & self-healing, low-HP defensive response rate | Tank DPS & shield threat, live combat uptime, `Sunder Armor` / armor-reduction cadence |

---

## 5. HOW Coaching Engine, Output Contract & Pre-Render Sanity Gate

1. **HOW Coaching Engine (`coachingEngine.mjs`):**
   - `buildDynamicStrengths(ev, 3)`: Selects top 3 criteria scoring `>= 80` (never praising deaths).
   - `buildActionableHabits(role, ev, 3)`: Emits 3-part **`Trigger/Culprit -> Concrete In-Game HOW (positioning, `@mouseover` macro, mana cutoff) -> Measurable Next-Run Target & Point Lift`**.
   - `buildThreeMoments(role, ev)`: Emits `1. Signature Play`, `2. Costliest Mechanical Leak`, and `3. Clutch Carry Window`.
2. **Output Surfaces (All Roles):**
   - **Humanized Markdown (`View A` + plain-Markdown `View B`, zero `View C`):** Follows `healer_report_voice_prompt.md` (`0` em/en dashes, `0` `->` text arrows, `0` bold list-item prefixes, 5-tier grade-scaled voice).
   - **Archival Combat Ledger SVGs & 8-Slide Interactive HTML Deck:** Follows `design_guidelines.md` (warm paper `#F5F0E6`, `Newsreader` + `Plus Jakarta Sans` + `JetBrains Mono`, contrasting charcoal Slide 5 Death Replay HP scrubber, live Beginner/Intermediate toggle, inline Chart.js bar labels, `44px` controls, zero glassmorphism/neon/kickers).
3. **14-Point Pre-Render Sanity Gate (`sanityGate.mjs`):** Automatically blocks output if `meterParityPct < 97%`, `rawScore` is `NaN`, effective weights drift from `100.00`, `Feign Death` leaks into deaths, `CASCADE_WIPE` is blamed on DPS, `"active healing"` contradicts `0 heals`, physical bleeds enter dispel counts, `View C` / em-dashes / `->` / `NaN` appear in Markdown, or inline HTML JS fails syntax parsing.
