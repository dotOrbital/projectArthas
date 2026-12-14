# Critical Forensic Audit & 5x Coaching Proposal (BRD DPS & Tank Reports)

Cross-checked [blackrock_depths_bao_dps_report.md](file:///C:/Users/jkncg/.gemini/antigravity/brain/023bf57f-093e-4907-a508-05adc0deae06/brd_bao_dps/blackrock_depths_bao_dps_report.md) and [blackrock_depths_spinnicker_tank_report.md](file:///C:/Users/jkncg/.gemini/antigravity/brain/023bf57f-093e-4907-a508-05adc0deae06/brd_spinnicker_tank/blackrock_depths_spinnicker_tank_report.md) directly against raw `WoWCombatLog-121126_091452.txt` lines `135389..232117`.

> [!WARNING]
> While the visual system and file structure held up cleanly, **both Blackrock Depths reports contain major combat-log data leaks and false blame attributions** that would immediately lose an experienced WoW player's trust when compared against their in-game *Details!* meter or memory of the run.

---

## Part 1: Every Data Leak & Accuracy Defect Found in Raw Log Verification

### 1. Dropped `167,481` Pet Damage & `88,463` Damage-Shield Damage (Meter Mismatch)
- **What leaked:** `ensurePlayer()` in [combatLogParser.mjs](file:///C:/Users/jkncg/.gemini/antigravity/scratch/wow-dungeon-grader/src/parser/combatLogParser.mjs) rejects any source GUID that does not start with `Player-`, and ignores `DAMAGE_SHIELD` (`3,471` events in BRD).
- **Exact raw-log loss in BRD:**
  - Hunter `Zugz`'s pet **`"Elmo"`** (`0x1112`) dealt **`167,481` damage** (`+45.6` DPS). `Zugz` was under-reported at `166.2` DPS (`610,949`) instead of his true **`212.3` DPS (`778,430` + `2,013` shield)**.
  - Tank `Spinnicker` dealt **`72,583` `DAMAGE_SHIELD` damage** (`12.5%` of his output — reactive shield/thorns/aura threat!), under-reporting him at `158.2` DPS (`581,457`) instead of **`177.9` DPS (`654,040`)**.
  - `Bao` lost `5,718` `DAMAGE_SHIELD` damage (`Retribution Aura`), `Jexu` lost `7,343`, and `Tupa` lost `806`.
  - Dropping `255,944` total party damage artificially inflated `Bao`'s and `Jexu`'s `partyDmgSharePct`.

### 2. False "Aggro-Rip" Blame on `Bao` During a Tank-First Wipe (Pull #63)
- **What the report claimed:** Step-down `-2` rungs (`80.8 A-` -> `B`) on `Bao` for: *"Pull #63 (81:20.5): Counted (-2 steps) because Aggro rip (3 melee hits in lethal window)."*
- **What actually happened in the raw log (`L207379..L207448`):**
  1. `14:58:46.742` (`81:17.9`): Healer `Tupa` is OOM at **`2.4%` mana** (`85 / 3,541`) and drops `Mana Tide Totem`.
  2. `14:58:46.753` (`+11ms`): **Tank `Spinnicker` dies first (`L207392`).**
  3. `14:58:49.302` (`+2.55s` later): **`Bao` dies second (`L207448`)** after `Anvilrage Soldier` and `Anvilrage Footman` turn onto the nearest melee because the tank is already dead, followed by `Tupa` (`L207728`) and `Jexu` (`L208001`).
- **Why this fails:** Taking melee hits **2.55 seconds after the tank dies** is threat collapse in a wipe, not a DPS aggro rip. Penalizing `Bao` `-2` letter rungs for that is flatly wrong. Meanwhile, the report missed the *real* coaching insight on Pull #63: `Bao` stood `1.7` yards from `Spinnicker` with `Lay on Hands`, `Blessing of Protection`, and `Divine Shield` all unused (`0` casts all run).

### 3. Missing `ENVIRONMENTAL_DAMAGE` Hid `Spinnicker`'s Lava Death & Produced Contradictory Text (Pull #59)
- **What the report claimed:** *"Pull #59 (68:19.6): Counted (-2 steps) because Died under active healing (0 heals, 478 dmg in 1.12s)."*
- **Two bugs in one line:**
  1. Printing `"Died under active healing (0 heals...)"` is a direct contradiction (`healsOnVictim === 0` fell into the `else` branch because `spanSec < 6`).
  2. Raw log lines `L199723`, `L199729`, and `L199750` show `Spinnicker` took **11 ticks of `ENVIRONMENTAL_DAMAGE` (`Lava`)** around `Lord Incendius`, got `Dazed` (`L199744`) by a `Fireguard Destroyer` (`478` melee), and ticked to `0 / 5,429` HP in **Lava (`L199750`)**! Because `ENVIRONMENTAL_DAMAGE` wasn't parsed, the report completely missed that the tank died in lava.

### 4. Unparsed `"Restore Mana"` & `"Healing Potion"` Events Missed Real Consumables
- **What leaked:**
  - In *WoW: Forever* / Classic, Mana Potions log `SPELL_CAST_SUCCESS` and `SPELL_ENERGIZE` under the spell name **`"Restore Mana"`** (not `"Mana Potion"`). Because line `534` checked `/Potion|Rune/i.test(e.sname)`, **all `6` of `Bao`'s `"Restore Mana"` Mana Potions were dropped** (only his `2` `"Wildvine Potion"` casts matched `/Potion/`).
  - Tank `Spinnicker` healed himself for **`149,414` effective HP** (`Gore Drinker`: `92,921`, `Touch of the Grave`: `31,424`, `Blood Craze`: `14,069`, `Victory Rush`: `9,169`, **`Healing Potion`: `1,831`**). None of that `149.4k` self-sustain was shown in the Tank report, and `"Healing Potion"` was missed by `TANK_MAJOR_CDS` (which only listed `"Major Healing Potion"` and `"Superior Healing Potion"`), causing Coach Question #2 to ask if a Healing Potion was available when he had already used one.

### 5. Physical / Undispellable Debuffs Polluted the Dispel Denominator (`1 / 562`)
- **What the report claimed:** Docked `Bao` to `40/100` (`-2.70` pts, his #2 biggest fix) for *"1 dispels across 562 hostile party debuffs."*
- **What actually happened:** Over **70% of the `562` debuffs** in `debuffCounts` are **Physical (`spellSchool 0x1`) and impossible for any class to dispel**: `Rend (78)`, `Dire Growl (60)`, `Hamstring (60)`, `Disarm (40)`, `Backhand (32)`, `Sunder Armor (24)`, `Hooked Net (21)`, `Dazed (11)`, `Expose Weakness (8)`, `Skull Crack (7)`. Furthermore, `Bao` (Lvl 49) was casting **`Purify`** (`Poison`/`Disease` only; `Cleanse` is learned at Lvl 42, meaning `Bao` either hadn't trained/bound `Cleanse` or only pressed `Purify` twice!). Saying *"you didn't train/bind Cleanse (you cast Purify twice while Jexu cast Cleanse 15 times)"* is 10x sharper than grading against `562` physical bleeds and stuns.

### 6. Frontal `Cleave` (`27,745` dmg) Mislabeled as `"Spell & ground hazard intake"`
- **What the report claimed:** Docked `Bao` to `39/100` (`-4.58` pts, his #1 biggest fix) for *"Spell & ground hazard intake: 75,209 non-melee damage taken."*
- **What actually hit `Bao`:**
  - **`Cleave`: `27,745` (`36.9%` of the entire bucket!)** — physical frontal melee cleave from standing in front of `Anvilrage Soldier` packs next to the tank.
  - `Frost Nova` (`6,153`) & `Arcane Explosion` (`4,778`) — point-blank caster AoEs unavoidable by melee DPS unless stunned/interrupted.
  - `Shadow Word: Pain` (`4,680`), `Baneful Poison` (`4,555`), `Immolate` (`4,427`), `Rend` (`4,230`), `Scorch` (`3,999`) — targeted enemy spells/bleeds, **not ground hazards**.
  - Meanwhile, Tank `Spinnicker` got docked `49/100` on `3c` for taking `208,033` spell damage that a Tank has no choice but to soak while holding fire elementals and casters.

### 7. Hunter `Feign Death` Logged `21` Fake Deaths (`cols[9] === "1"`)
- Raw log lines `L138744..L231166` confirm **all `21` `UNIT_DIED` lines on Hunter `Zugz` have `cols[9] === "1"` (`unconsciousOnDeath`)**, whereas every real player death (`Spinnicker`, `Bao`, `Tupa`, `Jexu`) has `cols[9] === "0"`. `Zugz` actually died **`0` times** in BRD.

### 8. Triple-Counted Tank Deaths & Overlapping Tank Spell Buckets
- **Triple penalty on `Spinnicker`:** His `2` deaths penalized `2a` (`48/100`, `-4.42` pts), `2d` (`60/100`, `-1.60` pts), **AND** stepped his final grade down `-4` rungs (`A` -> `B-`), violating `v1.2.1`'s zero-double-counting contract.
- **Overlapping Warrior buckets:** `Thunder Clap (359)` and `Demoralizing Shout (86)` were counted in *both* `2b` (`Mitigation casts: 851`) and `5c` (`Armor debuffs & shouts: 495`), while `Sunder Armor` was only cast **`29` times across `83` pulls (`0.35` Sunders/pull!)** — a real Warrior threat/armor habit that got completely hidden inside the `495` combined total!

---

## Part 2: Why Current Reports Fall Short on Coaching Impact

Even after fixing raw numbers, four UX/coaching weaknesses limit how much a player actually learns:

1. **Tautological habits ("try dying less"):** Telling `Spinnicker` *"1. Tighten tank survival & death control (2 tank deaths)"* gives zero mechanical instruction. Players can't press a "survive" button; they can avoid **Lava while Dazed**, press **Last Stand / Shield Wall below 25% HP**, or wait for **`Tupa` above 25% mana**.
2. **Rubric-label echo instead of in-game triggers:** View A currently repeats internal rubric names (*"Tighten spell & ground hazard intake"*). A player mid-pull remembers concrete mob/spell cues (*"Step behind Anvilrage Soldiers so Cleave only hits Spinnicker"*), never abstract category names.
3. **Fault vs. Carry confusion:** Current logic only has two modes: *blame (`-2` steps)* or *silent excuse*. In real dungeon play, the highest-value coaching happens in the third zone: **"Zero penalty (not your fault), AND here is the unused button in your kit (`Lay on Hands` / `BoP` / `Divine Shield`) that could have saved the wipe."**
4. **Grammar & template seams:** `"1 personal deaths"`, `"1 dispels"`, praising `"You logged 1 personal deaths"` under *What you did well*, and showing Healer subtitle `"B- (Uneven Mana or Reaction Windows)"` on a Rage Warrior Tank break immersion and signal automated boilerplate.

---

## Part 3: Proposal for **5x Confidence** in Accuracy, Understanding & Player Improvement

To move from "interesting prototype printout" to a tool players trust on sight and actually improve from in their very next dungeon, we upgrade the package (`v1.3.0`) across **five concrete engineering pillars**:

```mermaid
flowchart LR
  A["1. Zero-Leak Parser\n(Owner/Pet + Env + Shield + FD)"] --> B["2. Causal Wipe-Chain\n& Counterfactual Kit Check"]
  B --> C["3. 3-Bucket Mechanics &\nCapability-Gated Dispels"]
  C --> D["4. Non-Tautological\nSingle-Penalty Scoring"]
  D --> E["5. Trigger -> Button -> Target\nDrills & 3-Moment Film Strip"]
```

### Pillar 1: Zero-Leak Combat-Log Accounting + Meter-Parity Check
- **ACL `ownerGUID` Pet/Totem Attribution:** Read `cols[10]` (`ownerGUID` on `SWING_*`) and `cols[13]` (`ownerGUID` on `SPELL_*`) + `SPELL_SUMMON` map so Hunter pets (`"Elmo"` `+167.5k`), Warlock demons, and Shaman totems roll into their owner's total damage (with pet breakdown preserved in View B).
- **Complete Damage & Death Streams:** Ingest `DAMAGE_SHIELD` (`+88.5k` party damage in BRD), `ENVIRONMENTAL_DAMAGE` (`Lava`, `Falling`, `Fire`), `"Restore Mana"` / `"Healing Potion"` / `"Healthstone"` IDs, tank self-healing (`Gore Drinker`, `Blood Craze`, `Touch of the Grave`), and ignore `UNIT_DIED` where `cols[9] === "1"` (`Feign Death`).
- **Automated Parity Gate:** Reconcile sum of attributed player+pet damage against total hostile creature damage taken from party flags; surface a `Log Parity: 99.8% Verified` line in Context.

### Pillar 2: Causal Wipe-Chain & Counterfactual "Hero Save" Engine
- **Causal Wipe Grouping:** Within any pull, tag the chronological first death as `ROOT_DEATH`. If the Tank or Healer dies first, all subsequent deaths in that pull are tagged `CASCADE_WIPE` (**`0` penalty steps automatically**).
- **Kit-Aware Counterfactual Check:** Track cooldown timestamps for clutch buttons (`Lay on Hands`, `Blessing of Protection`, `Divine Shield`, `Shield Wall`, `Last Stand`, `Nature's Swiftness`, `Healing/Mana Potion`). When a `ROOT_DEATH` or `CASCADE_WIPE` occurs within range and a clutch button was unused:
  - Keep penalty at `0` if it wasn't their fault, **and** generate a dedicated **"Missed Carry / Wipe-Save Opportunity"** callout naming the exact unused spell, target distance, and timestamp.

### Pillar 3: Positioning / Hazard Taxonomy & Capability-Gated Dispels
- **Split non-melee damage into 3 named buckets:**
  1. **Frontal / Positioning Hits** (`Cleave`, `Swipe`, `Breath`, `Backhand` on non-tanks — `Bao`'s `27.7k` `Cleave` leak!).
  2. **Avoidable Ground / Explosions** (`Lava`, `Flamestrike`, `Bomb`, `Dynamite`, `Rain of Fire`).
  3. **Unavoidable Ambient / Targeted Casts** (`SW:P`, `Immolate`, `Scorch`, `Frost Nova` on melee — normalized against same-range peers; never scored as "ground hazards", and never penalized on Tanks).
- **Capability-Gated Dispel Scoring:** Score dispels strictly against hostile debuffs that **(a) are dispellable by the player's class** (`Poison`/`Disease`/`Magic` for Paladin, `Curse` for Mage, `Poison`/`Disease` for Shaman) and **(b) ticked or persisted `>= 3.5s`**. Flag missing spell training when a Lvl 42+ Paladin casts `Purify` (`0` `Cleanse`) while a peer Paladin casts `Cleanse`.

### Pillar 4: Zero-Tautology, Single-Penalty Rubric Calibration
- **Decouple deaths 100% from raw 0–100 criteria:** Remove `deaths` from `2a` / `5a` / `5c` formulas across Tank and DPS (matching Healer `v1.2.1`) so deaths apply **once** via the step-down ladder (`-2` preventable root/self fault, `0` cascade/excused).
- **Disjoint Ability Buckets:** Separate Warrior `Active Mitigation` (`Shield Block`, `Disarm`, `Spell Reflection`), `Debuff Maintenance` (`Demo Shout`, `Thunder Clap`), and `Threat/Armor Application` (`Sunder Armor` per pull — surfacing `Spinnicker`'s low `29` Sunders across `83` pulls!).
- **Role-Specific Grade Subtitles:** Give `Tank`, `DPS`, and `Healer` their own `S+..F` descriptors in `ladder.mjs`.

### Pillar 5: "Trigger -> Button -> Target" Drills & 3-Moment Replay Strip
- **Ban generic habit phrasing:** Every View A habit is compiled from structured forensic evidence into three concrete parts:
  1. **Cue (When you see...):** *"Once `Spinnicker` plants an `Anvilrage` melee pack..."*
  2. **Action (Do this...):** *"...step behind the mobs' rear arc instead of fighting beside the tank (you ate `27,745` `Cleave` damage)..."*
  3. **Next-Run Target (Measurable goal):** *"...cutting frontal `Cleave` damage below `5,000` (`+3.4` raw pts)."*
- **3-Moment Replay Strip (Markdown + HTML Slide 5):** Every report highlights three timestamped moments from the player's actual run:
  1. **Signature Play** (best high-pressure window — e.g. `Spinnicker` holding `88.9%` melee + `17` `Shield Bash` kicks, or `Bao`'s `22` `Hammer of Justice` stuns).
  2. **Costliest Mechanical Leak** (e.g. `Spinnicker` `Pull #59` `68:19` `Dazed` into `Lava`, or `Bao`'s `27.7k` `Anvilrage` `Cleave` intake).
  3. **Clutch Carry Window** (e.g. `Pull #63` `81:17` `Tupa` at `2.4%` mana -> `Lay on Hands` / `Shield Wall` opportunity).

---

## Implementation Scope & Estimate

Upgrading `@arthas/wow-dungeon-grader` to **`v1.3.0`** with all 5 pillars above and regenerating both Blackrock Depths reports (`Bao` DPS + `Spinnicker` Tank) + Zul'Farrak (`Henny` Healer) regression check takes **`~18 minutes`** across 6 existing files (`combatLogParser.mjs`, `ladder.mjs`, `dpsGrader.mjs`, `tankGrader.mjs`, `dpsRenderers.mjs`, `tankRenderers.mjs`).
