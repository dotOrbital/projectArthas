# Dungeon healer log-grading specification (v1.2.0)

**Target games:** *World of Warcraft: Forever* (`forever`, primary default) and *World of Warcraft: Midnight* (`midnight`, secondary Retail toggle)  
**Target skill brackets:** `Beginner` (default, with automatic `Intermediate` preview at `A-` and above) and `Intermediate`  
**Supported classes (v1.2):** Universal healer core + Priest, Paladin, Druid, Shaman  
**Input source:** `Logs\WoWCombatLog.txt` (full precision with Advanced Combat Logging; automatic Basic Log fallback)  
**Companion standards:** [healer_report_voice_prompt.md](file:///C:/Users/jkncg/.gemini/antigravity/brain/023bf57f-093e-4907-a508-05adc0deae06/healer_report_voice_prompt.md) (prose voice & tone) and [design_guidelines.md](file:///C:/Users/jkncg/.gemini/antigravity/brain/023bf57f-093e-4907-a508-05adc0deae06/design_guidelines.md) (binding anti-AI-slop visual & UI system for Healer, Tank, and DPS surfaces)

## 1. Combat log ingestion, pull segmentation, and fault attribution

Raw healing meters misgrade dungeon healers in *WoW: Forever*. A disciplined party that interrupts casters, uses crowd control, and steps out of cleaves takes little damage, which depresses the healer's raw HPS. Meanwhile, a careless healer who tops players from 92% to 100% between pulls, breaks the 5-Second Rule (`5SR`), spams age-penalized low ranks, and pulls healing threat on engage inflates meter totals while putting the group at risk.

The grading engine slices `WoWCombatLog.txt` into discrete combat pulls and inter-pull transitions, reconstructs unit health, mana, shields, and coordinates inside short windows, and separates unhealable party mistakes from healer decisions.

### 1.1 Log line structure and dual-fidelity detection

Every `WoWCombatLog.txt` line begins with a timestamp and a comma-separated payload:
1. **Base header (fields 0 to 8):** `timestamp`, `subEvent`, `sourceGUID`, `sourceName`, `sourceFlags`, `sourceRaidFlags`, `destGUID`, `destName`, `destFlags`, `destRaidFlags`.
2. **Spell prefix (fields 9 to 11 on `SPELL_*` events):** `spellId`, `spellName`, `spellSchool`.
3. **19-field Advanced Combat Logging (`ACL`) block (present when `/console advancedCombatLogging 1` is active):**

| Offset | Field | Type | Grading usage |
| :---: | :--- | :--- | :--- |
| `0` | `infoGUID` | String | Matches `sourceGUID` (`SPELL_CAST_SUCCESS`) or `destGUID` (`SPELL_HEAL`, `SPELL_DAMAGE`, `SWING_DAMAGE_LANDED`) |
| `2..3` | `currentHP`, `maxHP` | Integer | Exact missing health (`maxHP - currentHP`) and danger-episode entry (`< 35%` Tank, `< 40%` DPS, `< 25%` crisis) |
| `5` | `spellPower` | Integer | Verifies healing gear scaling and *Forever* spell-rank age penalty impact |
| `9` | `absorb` | Integer | Tracks active `Power Word: Shield`, `Ice Barrier`, or potion absorb value before lethal hits |
| `10` | `powerType` | Integer | Filters for Mana (`0`) vs Rage (`1`) or Energy (`3`) |
| `11..12` | `currentPower`, `maxPower` | Integer | Exact live mana percentage at cast completion and pull boundaries |
| `13` | `powerCost` | Integer | Logged mana spent (cross-checked against static base-cost table when channel ticks report `0`) |
| `14..17` | `positionX`, `positionY`, `uiMapID`, `facing` | Float | Range/LoS gating, frontal cleave cone detection, and aggro-leash movement toward the tank |
| `18` | `itemLevel` | Integer | Player average item level in `COMBAT_LOG_VERSION 22` (`1.60.1`); infer character level from highest learned ranks across all cast spells (`Fade`, `Divine Spirit`, `Penance`, etc.) |

**Live `1.60.1` third-party logger rules:**
- **Cancelled casts & drinking:** When a party member other than the healer records the log (`0x511` on a teammate, `0x512` on the healer), `1.60.1` omits `SPELL_CAST_FAILED` for the healer and writes no `Drink` or `Food` aura events. Detect cancelled casts from unpaired `SPELL_CAST_START` lines, and verify inter-pull drinking from `ACL` mana-recovery velocity (`>= 50` mana/sec across gaps `>= 8s`).
- **Channeled heals (`Penance`):** `Penance` logs one `SPELL_CAST_SUCCESS` per tick (`3` ticks ~`1.0s` apart) with `destGUID = nil` and `powerCost = 0`. Merge consecutive ticks within `2.4s` into one channel, take the target from `SPELL_HEAL`, and read mana cost from the static spell table or mana delta.
- **Absorb accounting (`Power Word: Shield`):** Credit `SPELL_ABSORBED` amounts attributed to the healer's shield spell ID toward effective output and danger-episode coverage. Check `tank.powerType == 1` (Rage) before applying `PRI_PWS_RAGE`; Mana tanks (such as *Forever* Enhancement Shaman tanks) lose zero resource generation from shields.
- **Party buff state:** `COMBATANT_INFO` on boss pulls records only a subset of stances and consumables, so reconstruct party buff uptime (`Fortitude`, `Divine Spirit`, `Mark of the Wild`, `Blessings`) from `SPELL_AURA_APPLIED` / `REFRESH` / `REMOVED` streams and treat `Food` buff presence as unscored unless a known `Well Fed` aura ID appears.

**Dual-fidelity auto-detection:**  
Scan the first 50 `SPELL_HEAL` and `SPELL_DAMAGE` events involving party `Player-*` GUIDs (`0x511` / `0x512`, discarding `0x518` outsiders and non-dungeon `ZONE_CHANGE` segments).
- **`FULL_ACL` (`confidence = "HIGH"`):** 19-field block is present. All unit snapshots, danger-recovery slopes, and coordinate checks run at full weight.
- **`BASIC_LOG` (`confidence = "REDUCED"`):** 19-field block is absent. Four fallbacks activate so the player still gets a usable report:
  1. **`5SR` and cast timing:** Computed from `SPELL_CAST_SUCCESS` timestamps joined against `SpellRankManaTable`.
  2. **Target HP deficit approximation:** Inferred per heal from `overhealRatio = overhealing / max(1, amount)` and backward damage sums before `UNIT_DIED`.
  3. **Live mana curve approximation:** Reconstructed per pull from post-gap full mana minus cumulative `baseManaCost` plus estimated Spirit/MP5 ticks.
  4. **Coordinate bypass:** Skips `positionX/Y` frontal-cone and leash-vector checks, shifting their weight inside Pillar 5 to avoidable spell IDs and multi-tick ground hazards, and prints a one-line setup tip in View A to enable `/console advancedCombatLogging 1`.

### 1.2 Role inference and pull segmentation

1. **Party role assignment:**
   - **Evaluated healer (`H`):** Player GUID named by the user, or auto-selected as the `Player-*` GUID with the highest friendly `effectiveHealing + absorbs`.
   - **Tank (`T`):** `Player-*` GUID taking the most hostile `SWING_DAMAGE` hits across the dungeon, cross-checked against tank stances/auras (`Defensive Stance`, `Righteous Fury`, `Dire Bear Form`, or Shaman tanking setup).
   - **DPS (`D1..D3`):** Remaining `0x511` / `0x512` party `Player-*` GUIDs.
2. **Pull and transition state machine:**
   - **`Pull[k]` opens** at $t_{\text{start}}$ on the first hostile damage, debuff, interrupt, or threat event linking a party member/pet/totem and a living `Creature-*` GUID. Boss `ENCOUNTER_START` merges any already-open trash pull into that boss pull.
   - **`Pull[k]` closes** at $t_{\text{end}}$ when engaged `Creature-*` GUIDs die, `ENCOUNTER_END` fires, or `5.5s` pass with zero hostile events.
   - **`Transition[k]`** spans $[t_{\text{end}}(k),\ t_{\text{start}}(k+1)]$, tracking combat-drop drinking, tight tank chain-pulls (`< 8.0s` gap entered below `65%` mana, recorded as unscored tank pace), resurrections, and buff upkeep.

### 1.3 Four-gate death fault attribution filter

Whenever `UNIT_DIED` fires for a party `Player-*` GUID, ignore Hunter `Feign Death` (`SPELL_AURA_APPLIED` within `0.5s`), evaluate Holy Priest `Spirit of Redemption` at the lethal hit `15.0s` prior, and ignore post-wipe cleanup deaths after `>= 3` teammates are already dead.

Inspect $[t_d - 8.0\text{s},\ t_d]$ through four ordered gates:

```mermaid
flowchart TD
    A["Party UNIT_DIED (Filtered for Feign / Spirit)"] --> B{"Gate 1: Unhealable Burst?\n(>=70% MaxHP in <1.5s + Overkill/Avoidable)"}
    B -->|"Yes"| G1["EXCUSED_BURST\n(0 Rung Penalty)"]
    B -->|"No"| C{"Gate 2: Healer Hard-Locked?\n(CC >=50% of last 4s, no self-break)"}
    C -->|"Yes"| G2["EXCUSED_CC\n(0 Rung Penalty)"]
    C -->|"No"| D{"Gate 3: Out of Range or LoS?\n(>MaxRange+2yd or Tank pulled low/far ahead)"}
    D -->|"Yes"| G3["EXCUSED_LOS_RANGE\n(0 Rung Penalty)"]
    D -->|"No"| E{"Gate 4: Healer Had Agency?\n(Death span >=3.5s + Mana/CD available + Missed Triage)"}
    E -->|"No (Group overwhelm)"| G4["UNPREVENTABLE_OVERWHELM\n(0 Rung Penalty)"]
    E -->|"Yes"| F{"Did Tank, Healer, or >=3 Players Die?"}
    F -->|"Yes"| H1["HEALER_FAULT_WIPE\n(-2 Grade Rungs)"]
    F -->|"No (Pull still cleared)"| H2["HEALER_FAULT_ISOLATED_DPS\n(-1 Grade Rung)"]
```

- **Gate 1 (`EXCUSED_BURST`):** Net damage in $[t_d - 1.5\text{s},\ t_d] \ge 0.70 \times \text{maxHP}$ AND (`overkill >= 0.15 * maxHP`, killing blow is in `AvoidableOneShotSpells`, or Tank pulled `>= 4` elites unmitigated).
- **Gate 2 (`EXCUSED_CC`):** Healer held a crowd-control or silence debuff for `>= 2.0s` inside $[t_d - 4.0\text{s},\ t_d]$ with no off-cooldown break.
- **Gate 3 (`EXCUSED_LOS_RANGE`):** Distance (`ACL`) exceeded `maxHealRange + 2.0` yards (`42.0` yd) for `>= 3.0s` before $t_d$, OR `SPELL_CAST_FAILED` logged `"Out of range"` / `"Target not in line of sight"`. When a Tank initiates a new pull `> 40` yards ahead of the healer (especially below `50%` HP), Gate 3 excuses the rung penalty (`0` rungs) while View B logs a positioning check if the healer lingered unnecessarily at `>= 70%` mana.
- **Gate 4 (`HEALER_FAULT`):** Victim decayed from `>= 60%` to `0%` over `>= 3.5s` in range with healer free to act and sufficient mana/saves ready, and at least one failure held:
  1. `>= 2.2s` of empty cast time while victim sat `< 50%` HP without an active healer shield.
  2. Direct heal landed on a teammate `>= 25` percentage points healthier while victim sat `< 40%` HP.
  3. Slow heal (`>= 2.5s`) started when incoming DPS would kill the victim before completion and a `<= 1.5s` save (`Flash Heal`, `PW:S`, `Penance`, `NS`, `LoH`, `Swiftmend`) was available.

> [!IMPORTANT]
> **Zero Double-Counting Rule**
> Pillar 1 (Triage) evaluates non-death danger windows and live triage decisions across the run, leaving terminal `UNIT_DIED` windows out of sub-criteria `1a` through `1e`. Confirmed `HEALER_FAULT` deaths apply their penalty once at the final rung step-down (`-2` rungs for `HEALER_FAULT_WIPE`, `-1` rung for `HEALER_FAULT_ISOLATED_DPS`), and always claim Fix Slot #1 in View A.

## 2. The five grading pillars and bracket curves

Each pillar yields a `0` to `100` score weighted at **Triage (30%)**, **Mana & Pacing (25%)**, **Pull Strategy & Cooldowns (15%)**, **Dispels & Utility (15%)**, and **Self-Care & Positioning (15%)**.

### 2.1 Pillar 1: Triage and life saving (Weight: 30%)

Evaluates both how quickly the healer responds to danger and whether their spell throughput actually lifts endangered teammates back to safety instead of treading water at low health.

| Sub-metric | Share | Base W | Log signal & continuous calculation | `Beginner` `A` target | `Intermediate` `A` target |
| :--- | :---: | :---: | :--- | :--- | :--- |
| **1a. Danger reaction latency** | `25%` | `7.50` | Median $\Delta t = t_{\text{cast\_start}} - t_{\text{danger\_entry}}$ across `< 50%` HP (`< 60%` multi-mob Tank) windows | Median $\le 2.0\text{s}$ | Median $\le 1.1\text{s}$ |
| **1b. Danger recovery slope & duration** *(v1.2)* | `30%` | `9.00` | Continuous episode score across non-death danger episodes (`< 35%` Tank / `< 40%` DPS until `>= 60%` HP or pull end, `>= 4.0s` open): blends recovery time ($T_{\text{rec}}$) with coverage ratio $\rho = (\text{Heal}_{\text{eff}} + \text{Absorb}) / \max(1, \text{Dmg})$ | Full credit $\le 6.5\text{s}$ & $\rho \ge 1.15$; penalizes `> 12s` stalls with $\rho \le 1.05$ | Full credit $\le 5.0\text{s}$ & $\rho \ge 1.20$; steep decay past `8.5s` |
| **1c. Multi-target priority** | `20%` | `6.00` | % of simultaneous multi-injury heals obeying `Self (<45%) > Tank (<55%) > Threatened DPS > Safe DPS` | $\ge 80\%$ compliance | $\ge 92\%$ compliance |
| **1d. Crisis (`<25%` HP) fast-save rate** | `15%` | `4.50` | % of in-range `< 25%` HP crises answered with `<= 1.5s` cast, channel, shield, or emergency CD instead of slow cheap heals | $\ge 65\%$ fast-save rate | $\ge 85\%$ fast-save rate |
| **1e. Stopcasting & stutter control** | `10%` | `3.00` | Penalizes panic-stutter clusters (`>= 3` cancels in `5s` with `0` heals landed); `Intermediate` credits overheal-preventing cancels | `0` panic stutters | `0` stutters + $\ge 40\%$ clean cancels |

**Continuous curve for `1b` (preventing binary cutoff cliffs):**  
Unlike a binary `6.0s` pass/fail cliff that scores a `6.1s` recovery the same as an `18.0s` stall, `1b` scores each valid episode continuously:
1. **Time score:** On `Beginner`, episodes returning `>= 60%` HP in `<= 6.5s` (`9.0s` when `>= 3` allies are in danger simultaneously) earn `100`, decaying linearly to `65` at `10.0s` and `18` at `>= 16.0s`. On `Intermediate`, full credit ends at `5.0s`, decaying to `58` at `8.5s` and `12` at `>= 14.0s`. Episodes where the pull ends with the ally still `< 60%` HP after `>= 10.0s` cap at `38` (`Beginner`) / `26` (`Intermediate`), or `18` / `12` if stalled `>= 16.0s` / `14.0s`.
2. **Coverage slope adjustment ($\rho$):** Strong net lift ($\rho \ge 1.25$) adds `+6` points (capped at `100`); falling behind ($\rho < 0.85$) subtracts `10` points; treading water ($\rho < 1.05$ for `> 10s`, where cheap heals barely match incoming hits) subtracts `6` points.

**Retail (`midnight`) adjustment:** Shifts `1c` toward **rot-plus-spike triage**, rewarding single-target saves on bolt/bleed targets during group-wide pulsing damage without over-committing single-target globals into predictable rot.

### 2.2 Pillar 2: Mana economy, spell ranks, and dungeon pacing (Weight: 25%)

1. **2a. `5SR` Spirit tick capture (`30%` / `7.50` base W):** Ratio of combat seconds spent outside the 5-second mana-cast lock to `SafeRegenOpportunity` (all living allies `>= 65%` HP, `>= 75%` Tank on bosses). `Beginner` `A` $\ge 22\%$; `Intermediate` `A` $\ge 40\%$. (`n/a` for Holy Paladin when Spirit contributes minimally, rescaling across `2b..2d`.)
2. **2b. Spell-rank age & sizing (`30%` / `7.50` base W):** Flags healing spells learned `>= 18` levels below `inferredPlayerLevel` (`~5%` bonus-healing loss per level past `17` in *Forever*) and audits rotation across the top 2 to 4 unpenalized ranks (`Heal` / `Greater Heal` vs `Lesser Heal` R3 spam) alongside non-crit direct overhealing (`< 38%` `Beginner`, `< 24%` `Intermediate`).
3. **2c. Inter-pull mana recovery (`25%` / `6.25` base W):** Evaluates transitions `>= 10.0s` entered `< 65%` mana via `Drink` aura latency (`<= 4.5s` `Beginner`, `<= 2.2s` `Intermediate`) or `ACL` mana-jump recovery (`>= 80%` next-pull mana or `>= 50` mana/s water velocity), crediting walking drinks (`2s` to `5s` into pull while Tank `>= 80%` HP).
4. **2d. OOM prevention & mana tools (`15%` / `3.75` base W):** Audits `< 10%` combat mana dips and checks whether `Mana Potion`, `Demonic/Dark Rune`, `Innervate` (`Dreamstate`), `Mana Tide`, or `Inner Focus` were used during `< 20%` mana pulls with `>= 20s` combat remaining.

**Secondary `midnight` swap:** Disables `2a` (`5SR`) and `2b` (rank age), redistributing weight to **Base Heal vs Surge/Flash Ratio (40%)**, **Overhealing & HoT Pandemic Control (30%)**, and **Mana Cooldown & Keystone Pacing (30%)**.

### 2.3 Pillar 3: Pull strategy, threat discipline, and cooldown planning (Weight: 15%)

| Sub-metric | `forever` base W | `midnight` base W | Log signal & calculation |
| :--- | :---: | :---: | :--- |
| **3a. Opening pull-threat discipline** | `6.00` | `0.00` | $[t_{\text{start}}, t_{\text{start}} + 3.0\text{s}]$: penalizes early heals/pre-HoT ticks ripping loose mobs onto the healer, plus pre-pull `PW:S` on Rage tanks (`>= 80%` HP) |
| **3b. Aggro leash & melee containment** | `2.25` | `0.00` | Tracks enemy melee incidents on healer and `ACL` distance change $\Delta d(H, T)$ toward the tank (`BASIC_LOG` shifts weight to `3a`/`3d`) |
| **3c. Boss preparation & execution** | `3.00` | `7.50` | Boss start mana (`>= 70%` target after `>= 10s` gap), zero-death execution, AoE tool response, and pre-casting (`Intermediate` / `midnight`) |
| **3d. Major cooldown cadence** | `2.25` | `4.50` | Compares uses of confirmed baseline/racial `1.5m to 5m` cooldowns (`Berserking`, `Mana Tide`, `Divine Favor`) against `max(1, floor(RunMinutes / (2.5 * CD_Min)))` |
| **3e. Talent emergency cooldowns** | `1.50` | `3.00` | Evaluates `Inner Focus`, `Power Infusion`, `Nature's Swiftness`, `Spirit Link` when confirmed via cast or `COMBATANT_INFO`; marked **`n/a`** if uncast and talent state is unreadable |

### 2.4 Pillar 4: Dispels, group utility, and filler discipline (Weight: 15%)

1. **4a. Role-aware 3-tier dispel triage (`45%` / `6.75` base W):** Evaluates dungeon debuffs matching the healer's class/level dispel schools (`Magic`/`Disease` Priest; `Magic`/`Poison`/`Disease` Paladin; `Curse`/`Poison` Druid; `Poison`/`Disease` Shaman) using a static dungeon spell dictionary instead of only debuffs the healer happened to cleanse:
   - **Tier 1 (Critical):** Hard CC, mana burns, `Cripple`, and `Silence` **on mana/caster roles** (`<= 3.5s` `Beginner`, `<= 2.0s` `Intermediate`). Dispelling `Silence` on pure physical classes (Arms Warrior, Rogue) flags a wasted global/mana error.
   - **Tier 2 (Situational):** Melee roots (`Frost Nova`), moderate slows (`Slow`), and diseases (`Ghoul Rot`, `Infected Spine`, `Withered Touch`) once Tank HP `>= 65%`, tracking how much cleanse load fell onto DPS hybrids.
   - **Tier 3 (`forever` mana trap):** Minor slows (`Frostbolt`, `Chilled`) when party HP `>= 80%`. Leaving Tier 3 debuffs alone to protect `5SR` scores `100%`; breaking `5SR` below `55%` mana deducts `3` points.
2. **4b. Buffs & preventative toolkit (`35%` / `5.25` base W):** Party buff uptime across boss/trash checks (`Fortitude`, `Divine Spirit`, `Blessings`, `MotW`, totems), preventative shields, `Tremor`/`Grounding`, `BoP` saves, `Shackle`, and `Rebirth`.
3. **4c. Interrupts (`10%` / `1.50` base W):** `SPELL_INTERRUPT` cadence (`Earth Shock` / `Wind Shear` for Shaman; marked **`n/a`** for Priest, Druid, and *Forever* Paladin).
4. **4d. Idle regen & filler discipline (`10%` / `1.50` base W):** Protects intentional `0`-cast `5SR` holds (`100%` baseline in `forever`), docks `4` points per mana-spending DPS spell cast below `60%` mana, and awards `Intermediate` credit for zero-mana wand (`RANGE_DAMAGE`) or `Seal of Wisdom` weaving.

### 2.5 Pillar 5: Self-preservation, health management, and positioning (Weight: 15%)

| Sub-metric | Base W | Log signal & calculation | `Beginner` `A` target | `Intermediate` `A` target |
| :--- | :---: | :--- | :--- | :--- |
| **5a. Personal `<40%` HP danger time** | `6.00` | % of combat time healer spends `< 40%` HP unshielded + count of greedy heals on `> 65%` HP allies while self `< 35%` HP | `< 4.0%` time; `0` greedy casts | `< 1.8%` time; `0` greedy casts |
| **5b. Low-HP self-defensive / potion** | `2.25` | `Healthstone`, `Healing Potion`, `Desperate Prayer`, `Bubble`, or `Barkskin` when healer drops `< 35%` HP (**`n/a`** if healer never drops `< 35%` HP) | $\ge 65\%$ response | $\ge 85\%$ response |
| **5c. Threat-drop reflex when attacked** | `2.25` | `Fade`, self-`PW:S`, `BoP`, or `Barkskin` reaction within `2.5s` (`Beg`) / `1.5s` (`Int`) when meleed by loose mobs | $\ge 75\%$ fast response | $\ge 90\%$ fast response |
| **5d. Frontal cleave & hazard avoidance** | `4.50` | Dungeon-specific avoidable frontal (`Cleave`, `Backhand` non-tank) and ground hazard (`Flame Spike`, `Blizzard`) hit count | $\le 2$ avoidable hits / 30m | `0` cleaves; $\le 1$ ground tick |

## 3. Class-specific evaluation hooks (`forever` + `midnight`)

| Class | Core `forever` hooks | `midnight` swap rules |
| :--- | :--- | :--- |
| **Priest** (`Holy` / `Disc`) | `PRI_PWS_RAGE` (`PW:S` on healthy Rage tank on pull `-3` pts; Mana Shaman tank exempt); `PRI_FADE_REFLEX` (`Fade` within `2.5s` of melee hit); `PRI_IF_VALUE` (`Inner Focus` paired with high-cost heal); `PRI_WAND_5SR` (wand during `5SR` bonus on `Int`); `Penance` 3-tick channel merge + `SPELL_ABSORBED` tracking | Drops `PW:S` rage check and wand rule; scores `Prayer of Mending` CD usage (`Holy`), `6s` pre-AoE `Atonement` count (`Disc`), and `Fade` DR pre-casts |
| **Paladin** (`Holy`) | `PAL_RANK_TRAP` (penalizes Lvl 60 R1/R2 `Flash of Light` age decay); `PAL_BOP_TARGET` (`+6` save on physical-targeted clothie, `-10` if cast on active Tank without `<1s` cancel); `PAL_BLESSINGS` (`>= 95%` 5-man coverage + `Freedom`); `PAL_WISDOM_MELEE` (`Int` `5SR`-safe mana sustain) | Scores `>= 95%` `Beacon` coverage / `Beacon of Virtue` AoE timing, `Blessing of Sacrifice` externals, and Holy Power overcap `< 15%` |
| **Druid** (`Resto`) | `DRU_PREHOTS_AGGRO` (`-8` pts if transition `Rejuv`/`Regrowth` ticks rip pull threat in `0 to 2.5s`); `DRU_HT_SIZING` (top 3 to 4 unpenalized `Healing Touch` ranks + `Swiftmend`); `DRU_DREAM_INNERVATE` (`20% to 45%` mana self-use with `Dreamstate`); `Rebirth` wipe-save check | Rewards pre-pull Tank HoTs; scores `Lifebloom` uptime (`>= 88%`), `6s` pre-AoE HoT ramp, and `Ironbark` timing |
| **Shaman** (`Resto`) | `SHA_CHAIN_BOUNCE` (`Chain Heal` avg targets `>= 2.1` vs solo-tank spam); `SHA_TOTEM_COUNTER` (`Tremor`, `Grounding`, `Poison/Disease Cleansing` pulses); `SHA_EARTH_SHOCK` (Rank 1 interrupt `+4` pts vs max-rank threat/mana burn); `SHA_MANA_TIDE` (`< 55%` mana usage) | Elevates `Wind Shear` kick count (`1.25x` utility weight), `Tidal Waves` consumption (`>= 80%`), and `Spirit Link` / `Cloudburst` timing |

## 4. Composite scoring math, step-down ladder, and deterministic fix selection

### 4.1 Weighted raw score, `n/a` rescaling, and bands

Base criterion weights $w_j$ sum to `100.0` (`30 / 25 / 15 / 15 / 15`). Criteria that do not apply (`3e` unverified talents, `4c` Priest/Druid interrupts, `5b` never `< 35%` HP) are marked **`n/a`** and excluded, rescaling remaining weights proportionally:

$$w_{\text{eff}, j} = w_j \times \frac{100}{\sum_{k \in \text{applicable}} w_k}, \qquad L_j = w_{\text{eff}, j} \times \frac{100 - v_j}{100}, \qquad S_{\text{raw}} = 100 - \sum_{j \in \text{applicable}} L_j$$

Continuous values $v_j \in [0, 100]$ map to four bands: **Strong** (`85.0 to 100.0`, `#22c55e`), **Solid** (`70.0 to 84.9`, `#38bdf8`), **Developing** (`45.0 to 69.9`, `#f59e0b`), and **Needs work** (`0.0 to 44.9`, `#ef4444`).

### 4.2 14-rung grade ladder (`S+` to `F`) and fault-death step-down

| Rung | Grade | Raw score | Readiness label | Rung | Grade | Raw score | Readiness label |
| :---: | :---: | :---: | :--- | :---: | :---: | :---: | :--- |
| `13` | **`S+`** | `97.0 to 100.0` | Benchmark Execution | `6` | **`B`** | `73.0 to 76.9` | Serviceable Dungeon Pace |
| `12` | **`S`** | `93.0 to 96.9` | Dominant Run Control | `5` | **`B-`** | `70.0 to 72.9` | Uneven Mana or Reaction Windows |
| `11` | **`S-`** | `90.0 to 92.9` | Sharp & Proactive | `4` | **`C+`** | `67.0 to 69.9` | Reactive & Strained |
| `10` | **`A+`** | `87.0 to 89.9` | Very Strong Anchor | `3` | **`C`** | `63.0 to 66.9` | Frequent Recovery Scrambles |
| `9` | **`A`** | `83.0 to 86.9` | Reliable Dungeon Healer | `2` | **`C-`** | `60.0 to 62.9` | Fragile Fundamentals |
| `8` | **`A-`** | `80.0 to 82.9` | Solid Fundamentals *(Graduation Trigger)* | `1` | **`D`** | `50.0 to 59.9` | Needs Core Toolkit Reset |
| `7` | **`B+`** | `77.0 to 79.9` | Dependable with Minor Leaks | `0` | **`F`** | `0.0 to 49.9` | Full Fundamentals Rebuild |

$$\text{Rung}_{\text{final}} = \max\left(0,\ \text{Rung}(S_{\text{raw}}) - 2 D_{\text{wipe\_fault}} - 1 D_{\text{isolated\_dps\_fault}}\right)$$

Excused deaths (`EXCUSED_BURST`, `EXCUSED_CC`, `EXCUSED_LOS_RANGE`, `UNPREVENTABLE_OVERWHELM`) cost **`0` steps** and are explained explicitly in both views. Whenever `selectedBracket == "beginner"` and $\text{Rung}_{\text{final}} \ge 8$ (`A-`), View A unlocks a 3-line **Intermediate Readiness Box** naming the largest `Beginner` to `Intermediate` point drop.

### 4.3 Deterministic narrative selection (`v1.2` fix & strength ranking)

To ensure automated CLI reports always surface the highest-leverage coaching without burying preventable deaths:
1. **Mandatory fault-death slot:** Any `HEALER_FAULT_WIPE` (or `>= 2` `HEALER_FAULT_ISOLATED_DPS`) automatically claims **Fix #1** in View A.
2. **Multiplier-weighted criterion fixes:** Remaining fix slots (up to `3` total) rank criteria with $v_j < 85$ by $\text{FixPriority}_j = L_j \times M_{\text{cat}(j)}$, where foundational survival/mana pillars (**Pillars 1, 2, 5**) carry $M = 1.5$ and **Pillars 3, 4** carry $M = 1.0$:
   - Select at most one primary criterion per pillar (merging causally linked pairs such as `2b` rank sizing + `1b` recovery stalls + `2d` missing mana potions into a single coherent coaching point when `Fix #1` already holds a death).
   - **Foundational gate:** Hold back minor polish criteria (`3d` racial/minor CD cadence, `4d` wand filler) whenever any criterion in Pillars 1, 2, or 5 sits below `70` (`Developing` or `Needs work`).
3. **Strengths & single next-run focus:** Select up to `3` `Strong` criteria ($v_j \ge 85$) ordered by `effectiveWeight`, each backed by a real pull/boss moment, and distill the top throughput/death fix into one plain-English **Focus for your next run** sentence.

## 5. Dual-report layout, internal JSON contract, and grade-scaled voice

Every rendered Markdown report contains **only three sections**: `Context (not scored)`, `1. Player self-grading summary (View A)`, and `2. Reviewer and coach deep telemetry (View B)`. The `HealerRunEvaluation` JSON object (`schemaVersion: "1.2.1"`) stays strictly internal between the parser CLI and the report writer or UI; **never print a JSON View C block inside the human-facing report**.

### 5.1 View A: Player self-grading summary (Plain-language encouraging voice)

View A is written for a player grading their own dungeon run using the built-in voice prompt in [healer_report_voice_prompt.md](file:///C:/Users/jkncg/.gemini/antigravity/brain/023bf57f-093e-4907-a508-05adc0deae06/healer_report_voice_prompt.md):
1. **Grade-scaled encouragement dial (`S+` to `F`):**
   - `S- / S / S+` (`90+`): Fired-up peer hype celebrating a raid-ready clinic.
   - `A- / A / A+` (`80 to 89.9`): Proud, upbeat momentum pointing at the 1 to 2 tweaks needed for `S`.
   - `B- / B / B+` (`70 to 79.9`): Warm "you're right on the doorstep" encouragement highlighting `A`-level habits already on tape.
   - `C- / C / C+` (`60 to 69.9`): Calm, sleeves-rolled-up coaching clearing unfair deaths while naming the spell/mana fix that settles scrambles.
   - `D / F` (`< 60`): Firm, supportive "I know you can do better" reset stripping advice down to one non-negotiable next-run habit.
2. **Plain spoken English & humanizer formatting:** Use everyday player language (`under a third of his health`, `20 yards out`, `five-second Spirit rule`), plain numbered paragraphs without `**Bold Label:**` prefixes, and clean punctuation (zero em/en dashes or `->` text arrows). Keep negative offsets (`-6.43s`), coordinates, `Rung` indices, and `ACL` flags out of View A prose.
3. **Explicit death fairness & ordered blocks:** Grade callout (`> [!IMPORTANT]`) explaining both counted and excused deaths, **What went well** (3 wins), **What to fix** (2 to 3 ranked issues), **Top 2 habits for your next run** + one-sentence **Focus for your next run**, and **How your score was calculated** (`rfd_pillar_scores.svg` + 5-Category Rollup + 22-row Criterion Table).

### 5.2 View B: Reviewer and coach deep telemetry (Plain Markdown + verification prompts)

View B renders in native Markdown tables, alerts, Mermaid diagrams, and embedded SVGs (zero monospace text wrappers) across seven sections:
1. **Death fault attribution & 8-second timelines** (`flowchart LR` / `sequenceDiagram` + timestamp tables + Gate verdicts).
2. **Danger episodes & recovery slope (`1b` table)**: Lists every counted danger episode with `Start`, `Pull`, `Ally`, `Duration`, `Lowest HP%`, `Damage taken`, `Heal + absorb`, `Coverage ratio`, `First cast`, and `Outcome`.
3. **Spell-rank efficiency, HPM, & overheal audit** (`rfd_throughput_hpm.svg` + 7-spell table).
4. **Live mana curve, `5SR`, & inter-pull recovery** (`rfd_mana_curve.svg` + recovery metrics).
5. **Dispel target matrix, boss execution, & fix priority math** (role-filtered debuff matrix, boss cast table, and `FixPriority` calculation).
6. **Beginner vs. Intermediate calibration** (5-pillar delta table).
7. **Coach verification prompts (what the combat log cannot judge)**: Targeted human-review questions covering out-of-log factors (AFK vs. LoS geometry, tank overpulling vs. gear, inventory consumables, party chat mana calls, and UI debuff visibility).

### 5.3 Internal JSON contract (`HealerRunEvaluation`, `schemaVersion: "1.2.1"`)

Passed from parser to writer/UI in memory or `.json` file (never rendered in Markdown). Holds `runMetadata`, `summaryGrade` (`rawCompositeScore`, `rawGrade`, `finalGrade`, `intermediateCalibration`), `fixRanking`, `categories[]`, `criteria[]`, `dangerEpisodes[]`, `excludedCriteria[]`, `deathAudits[]`, and `coachVerificationPrompts[]`. See [rfd_healer_report.md](file:///C:/Users/jkncg/.gemini/antigravity/brain/023bf57f-093e-4907-a508-05adc0deae06/rfd_healer_report.md) for the live two-view output and [healer_report_voice_prompt.md](file:///C:/Users/jkncg/.gemini/antigravity/brain/023bf57f-093e-4907-a508-05adc0deae06/healer_report_voice_prompt.md) for the drop-in writer prompt.

## 6. Verification dry-runs across four edge-case archetypes

| Test archetype | Pull & log profile | `v1.2` Pillar scores (`P1..P5`) | Raw score & grade | Fault deaths & step-down | Final `v1.2` verification |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **1. Meter-padder Priest** (`forever`, `Intermediate`, `FULL_ACL`) | `490` HPS, `56%` overheal, spams `Flash Heal` on `90%` DPS, `6%` `5SR`, rips 3 casters `0.8s` into Pull #6 -> wipe | `P1: 66`, `P2: 44`, `P3: 48`, `P4: 70`, `P5: 62` | `57.8` -> **`D`** | `1x HEALER_FAULT_WIPE` (**-2 rungs**) | Wipe claims Fix #1 automatically; high HPS offers zero protection. |
| **2. Clean Forever Resto Druid** (`forever`, `Intermediate`, `FULL_ACL`) | Smooth group (`210` HPS), `44%` `5SR`, `1.35x` danger recovery coverage in `<= 4.8s`, `0%` old ranks, `1` DPS `0.7s` cleave 1-shot | `P1: 93`, `P2: 91`, `P3: 89`, `P4: 86`, `P5: 93` | `90.9` -> **`S-` (`Rung 10`)** | `1x EXCUSED_BURST` (**0 rungs**) | Fast `1b` recovery slope (`>= 1.25x`) earns `96` in `1b`; `0.7s` cleave death excused cleanly. |
| **3. Basic-log Beginner Paladin** (`forever`, `Beginner`, `BASIC_LOG`) | `ACL` off, rotates top 2 `Holy Light`/`Flash` ranks, `3.4s` drink delay, clears `6/7` Magic/Poison CC in `2.8s`, `0` deaths | `P1: 85`, `P2: 81`, `P3: 82`, `P4: 85`, `P5: 84` | `83.4` -> **`A` (`Rung 8`)** | `0` fault deaths (**0 rungs**) | Flags `REDUCED` confidence + 1-line `ACL` tip; `Rung 8 >= 7` unlocks `Intermediate` Readiness Box. |
| **4. Under-ranked Treader Priest (`Etzio` RFD)** (`forever`, `Beginner`, `FULL_ACL`) | Fast `2.0s` reaction & `51.8%` `5SR`, but `117` Lvl-10 `Lesser Heal R3` casts cause `17.4s` & `18.5s` tank stalls (`0.98x` heal/dmg) + `1` `6.0s` freeze death | `P1: 82.3`, `P2: 77.9`, `P3: 88.1`, `P4: 72.6`, `P5: 95.4` | `82.3` -> **`A-` (`Rung 7`)** | `1x HEALER_FAULT_WIPE` (**-2 rungs**), `1x EXCUSED` | `1b` catches the `17s-18s` stalls (`P1` drops `89.3 -> 82.3`), landing at **`B`** (`C+` on `Intermediate`). |
