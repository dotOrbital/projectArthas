/**
 * Role- and class-aware HOW Coaching Engine (v1.3.0) for @arthas/wow-dungeon-grader.
 * Preserves all sibling-chat exports (plural, buildActionableHabits, buildDynamicStrengths)
 * and adds buildThreeMoments (Signature Play, Costliest Leak, Clutch Carry Window) plus
 * capability-gated Cleanse/Purify, Sunder Armor, Lava/Environmental, and Frontal Cleave cues.
 */

export function plural(n, singular, pluralForm = null) {
  return `${n} ${n === 1 ? singular : (pluralForm || `${singular}s`)}`;
}

const DISPEL_HOW_BY_CLASS = {
  Paladin: "Bind `/cast [@mouseover,help,nodead][@player] Cleanse` to a fast key (Q, E, or mouse button) so you clear Magic, Poison, and Disease without dropping your target.",
  Shaman: "Drop Disease Cleansing Totem or Poison Cleansing Totem on debuff packs, and bind `/cast [@mouseover,help,nodead][@player] Cure Poison` or `Cure Disease` for spot clears.",
  Priest: "Bind `/cast [@mouseover,help,nodead][@player] Dispel Magic` and `Abolish Disease` so you can clear priority Magic and Disease debuffs between heals without untargeting the tank.",
  Druid: "Bind `/cast [@mouseover,help,nodead][@player] Abolish Poison` and `Remove Curse` so one GCD clears poison stacks and curses while HoTs keep ticking.",
  Mage: "Bind `/cast [@mouseover,help,nodead][@player] Remove Lesser Curse` so you can strip curses off the tank or healer in one GCD.",
};

const INTERRUPT_HOW_BY_CLASS = {
  Paladin: "Hold Hammer of Justice for dangerous caster packs or healer mobs instead of spending it on harmless melee trash.",
  Shaman: "Bind Rank 1 Earth Shock to a fast key for cheap, zero-stress interrupts on enemy casters.",
  Warrior: "Keep Shield Bash or Pummel on a primary key and pool 10 Rage whenever a caster mob is in the pull.",
  Rogue: "Keep Kick on a primary key and save 25 Energy when fighting caster packs so kicks never miss on energy starvation.",
  Mage: "Keep Counterspell bound and use it to pull ranged casters into the tank's melee stack.",
};

function topEntries(obj, limit = 3, excludeKeys = []) {
  if (!obj) return [];
  const skip = new Set(excludeKeys.map((k) => k.toLowerCase()));
  return Object.entries(obj)
    .filter(([k]) => !skip.has(k.toLowerCase()))
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}

function fmtSpellList(entries, unit = "dmg") {
  if (!entries.length) return "no single dominant source";
  return entries
    .map(([name, val]) => `${name} (${Number(val).toLocaleString()}${unit ? " " + unit : ""})`)
    .join(", ");
}

function buildHowForCriterion(role, fix, ev) {
  const cls =
    role === "healer" ? ev.healer.className :
    role === "tank" ? ev.targetPlayer.className :
    ev.targetPlayer.className;

  // --- HEALER HABITS ---
  if (role === "healer") {
    const topDebuffs = topEntries(ev.healer.dispellableBySpell || ev.debuffs, 3);
    const debuffStr = topDebuffs.length ? fmtSpellList(topDebuffs, "") : "persisted dispellable debuffs";

    if (fix.id === "1a" || fix.id === "1b" || fix.id === "1d") {
      return {
        title: "Catch danger drops before casting filler",
        culprit: fix.measured,
        how: "When any tank drops below 40% or a DPS drops below 50%, send your fast heal first (Flash Heal, Lesser Healing Wave, Flash of Light, or Swiftmend) and hold offensive filler until party bars pass 65%.",
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "2d" || fix.id === "4d") {
      return {
        title: "Hold a strict 60% mana floor on offensive casts",
        culprit: `${ev.offensive.lowManaOffCasts} offensive casts below 60% mana; ${plural(ev.mana.oomPulls.length, "pull")} under 10% mana`,
        how: "Keep dealing damage above 60% mana when bars are safe. Once mana crosses 60%, cut offensive casts, let the 5-Second Rule rebuild Spirit ticks, and bind a Mana Potion for sub-25% emergencies. Next-run target: 0 offensive casts below 60% mana.",
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "3a" || fix.id === "3b" || fix.id === "5c") {
      return {
        title: "Give the tank 3 seconds to anchor every pull",
        culprit: `${plural(ev.rippedPulls.length, "early pull-threat rip")} (0 to 3s); ${ev.healer.meleeTaken} melee hits taken`,
        how: `Hold big heals and AoE spells for the first 3 seconds so ${ev.tank.shortName} builds initial threat on all mobs. If a mob peels onto you, walk straight into ${ev.tank.shortName}'s melee range instead of kiting away. Next-run target: fewer than 2 early pull rips.`,
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "4a") {
      return {
        title: "Clear persisted dispellable debuffs on sight",
        culprit: `${plural(ev.healer.dispels, "dispel")} across ${debuffStr}`,
        how: `${DISPEL_HOW_BY_CLASS[cls] || "Bind your class dispel to a mouseover key."} Clear roots, silences, and heavy diseases/poisons within 2 seconds of landing.`,
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "4c") {
      return {
        title: "Weave cheap interrupts on caster mobs",
        culprit: `${plural(ev.healer.interrupts, "healer interrupt")} logged`,
        how: `${INTERRUPT_HOW_BY_CLASS[cls] || "Bind a low-cost interrupt for enemy casters."} Next-run target: 5+ caster interrupts across the dungeon.`,
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
  }

  // --- DPS HABITS ---
  if (role === "dps") {
    const d = ev.targetPlayer;
    const frontalTop = topEntries(d.frontalBySpell, 2);
    const hazardTop = topEntries(d.hazardBySpell, 2);
    const dispTop = topEntries(d.dispellableBySpell, 3);
    const debuffStr = dispTop.length ? fmtSpellList(dispTop, "") : "persisted dispellable debuffs";

    if (fix.id === "1a" || fix.id === "1b" || fix.id === "1c" || fix.id === "1d") {
      const howByClass = {
        Paladin: "Pre-refresh Seal of Command before pulls, fire Judgement and Holy Strike on cooldown, and move immediately to the next target as mobs hit 5% HP so melee swing uptime climbs from " + d.activeUptimePct + "% toward 78%+.",
        Hunter: "Keep Auto Shot weaving without clipping shots, send your pet in on engage, and rotate Aimed/Multi-Shot immediately after each Auto Shot fires.",
        Rogue: "Stay glued to the target's rear arc to avoid parries, keep Slice and Dice up 100% of combat, and pool Energy slightly before pack transitions.",
        Mage: "Start casting your opener as the tank charges in, chain-queue Frostbolt/Fireball with zero gaps, and pre-drink between pulls.",
        Warlock: "Open with Curse and Corruption while moving into position, Life Tap during movement between packs, and chain Shadow Bolts once threat settles.",
        Warrior: "Stay on the rear arc for unhindered rage generation, prioritize Bloodthirst/Mortal Strike and Whirlwind on cooldown, and dump excess rage with Heroic Strike/Cleave.",
      };
      return {
        title: "Close dead-time gaps between pulls and swings",
        culprit: `${d.dps.toFixed(1)} DPS (${d.partyDmgSharePct}% party share; ${d.activeUptimePct}% live combat uptime)`,
        how: howByClass[cls] || `Chain abilities without dead globals and transition onto the next mob immediately so active combat uptime rises from ${d.activeUptimePct}% toward 80%+.`,
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }

    if (fix.id === "4a" || fix.id === "4b" || fix.id === "4c") {
      if (d.frontalCleaveDmg >= d.avoidableHazardDmg && d.frontalCleaveDmg > 0) {
        return {
          title: "Step behind mobs once the tank plants the pack",
          culprit: `${fmtSpellList(frontalTop)} (${d.avoidablePctMaxHpPerMin}% max HP/min vs ${d.medianPeerAvoidablePctPerMin}% peer median)`,
          how: `Once ${ev.tank.shortName} establishes position, move behind the mobs' rear 180-degree arc instead of standing shoulder-to-shoulder with the tank. Next-run target: cut frontal Cleave intake by 75% (under ${Math.max(1500, Math.round(d.frontalCleaveDmg * 0.25)).toLocaleString()} dmg).`,
          payoff: `+${(fix.ptsLost * 0.6).toFixed(1)} raw pts`,
        };
      }
      return {
        title: "Step out of ground fire and explosive casts immediately",
        culprit: `Avoidable hazards: ${fmtSpellList(hazardTop)}`,
        how: "Sidestep 3 yards out of ground fire, bombs, and lava edges the instant a cast bar or ground telegraph appears, and pop a defensive when trapped in melee AoE.",
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "3b") {
      const upgradeNote = d.missingCleanseUpgrade
        ? `Train and swap Purify (${d.purifyCasts} casts) to Cleanse (learned at level 42) so you also strip Magic roots like Frost Nova alongside Poison and Disease. `
        : "";
      return {
        title: d.missingCleanseUpgrade ? "Swap Purify to Cleanse on a mouseover keybind" : "Add mouseover cleanses on long debuffs",
        culprit: `${plural(d.dispels, "dispel")} across ${d.dispellableTotal} persisted debuffs (${debuffStr})`,
        how: `${upgradeNote}${DISPEL_HOW_BY_CLASS[cls] || "Bind your dispel to a mouseover key."} Next-run target: 8+ cleanses on roots, poisons, or magic DoTs.`,
        payoff: `+${(fix.ptsLost * 0.6).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "2a" || fix.id === "2b") {
      return {
        title: "Give the tank 2 seconds before dropping AoE or burst",
        culprit: `${plural(d.rippedPulls.length, "early pull rip")} (0 to 3s); ${d.meleeTaken} melee hits taken`,
        how: `Let ${ev.tank.shortName} land the first global on every pack before casting Consecration, Multi-Shot, or cleave burst, and assist the tank's primary target first.`,
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "2d") {
      return {
        title: "Keep mana out of the sub-10% red zone on trash chains",
        culprit: `${plural(d.mana.oomPulls.length, "pull")} under 10% mana (min ${d.mana.minManaPct}%); ${plural(d.mana.potions, "mana consumable")} used`,
        how: cls === "Paladin"
          ? "Keep Judgement of Wisdom active on multi-mob pulls, skip max-rank Consecration on 1 to 2 targets, and drink the instant combat drops."
          : "Trim high-cost AoE on 1 to 2 target pulls and sit to drink the second combat ends.",
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "3a") {
      return {
        title: "Use interrupts and stuns on caster packs",
        culprit: `${plural(d.interrupts, "interrupt")} and ${plural(d.stopsTotal, "stun/CC cast")}`,
        how: INTERRUPT_HOW_BY_CLASS[cls] || "Keep your interrupt or stun bound to a primary key and shut down enemy heals, fears, and AoE casts.",
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "5a" || fix.id === "5b" || fix.id === "5c") {
      return {
        title: "Trigger a defensive the instant health drops under 30%",
        culprit: `${plural(d.dangerDipsCount, "sub-30% HP dip")} (lowest ${d.minHpPct}% on Pull #${d.minHpPull ?? "?"})`,
        how: cls === "Paladin"
          ? "Bind Divine Shield, Divine Protection, and Lay on Hands to fast keys, and press one the instant your bar crosses 30% HP."
          : "Bind your main survival cooldown and a Healing Potion or Healthstone, and hit one proactively below 30% HP.",
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
  }

  // --- TANK HABITS ---
  if (role === "tank") {
    const tk = ev.targetPlayer;
    if (fix.id === "3c") {
      const hazTop = topEntries(tk.hazardBySpell, 2);
      return {
        title: "Tank away from lava edges and ground fire",
        culprit: `${tk.envDmgTaken.toLocaleString()} Lava/environmental dmg; ${fmtSpellList(hazTop)}`,
        how: "Pull fire elementals and knockback/daze packs 10 yards inland onto flat stone before planting, and keep camera angled away from lava ledges so Daze or knockbacks never push you in. Next-run target: 0 environmental Lava damage.",
        payoff: `+${(fix.ptsLost * 0.7).toFixed(1)} raw pts (+2 grade rungs from avoiding hazard deaths)`,
      };
    }
    if (fix.id === "5c") {
      return {
        title: "Stack Sunder Armor on single-target and priority elites",
        culprit: `${plural(tk.sundersTotal, "Sunder Armor cast")} across ${ev.pullCount} pulls (${tk.sundersPerPull}/pull)`,
        how: "Once Thunder Clap and Demo Shout land on engage, weave 2 to 3 Sunder Armor globals onto the skull target (and 5 stacks on every boss) to multiply physical DPS across your melee/hunters. Next-run target: 1.5+ Sunders per pull.",
        payoff: `+${(fix.ptsLost * 0.6).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "1b" || fix.id === "1c") {
      return {
        title: "Lock opening pack threat and snap stray mobs off the healer",
        culprit: `${plural(tk.nonTankEarlyRips.length, "early pull")} with non-tank melee hits; ${tk.healerMeleeTaken} hits on ${ev.healer.shortName}`,
        how: "Open pack pulls with Thunder Clap or Demo Shout before tabbing Revenge/Cleave, and keep `@mouseover` Taunt ready for any runner heading toward your healer.",
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "2a" || fix.id === "2b" || fix.id === "2c" || fix.id === "2d") {
      return {
        title: "Fire survival cooldowns proactively on sub-25% spikes",
        culprit: `${plural(tk.dangerDipsCount, "sub-25% HP spike")} (lowest ${tk.minHpPct}% Pull #${tk.minHpPull ?? "?"}); ${plural(tk.cdsTotal, "major CD/potion")} used`,
        how: "Do not hold Shield Wall, Last Stand, or Healing Potions only for end bosses. Pop one immediately when your health dips under 25% while your healer is below 20% mana or catching up on multi-pack pulls.",
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
    if (fix.id === "4a" || fix.id === "4b") {
      return {
        title: "Check healer mana before chain-pulling",
        culprit: `${plural(tk.lowHealerManaPulls, "pull")} started under 20% healer mana`,
        how: `Glance at ${ev.healer.shortName}'s mana bar as the last mob hits 10% HP. If mana is below 25% (or below 70% before a boss), pause 5 seconds so they catch a seated drink tick before you charge.`,
        payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
      };
    }
  }

  return {
    title: `Tighten ${fix.label.toLowerCase()}`,
    culprit: fix.measured,
    how: `Focus on ${fix.label.toLowerCase()} during the first 10 pulls of your next dungeon until the cue becomes automatic.`,
    payoff: `+${(fix.ptsLost * 0.5).toFixed(1)} raw pts`,
  };
}

export function buildActionableHabits(role, ev, limit = 2) {
  const beg = ev.scoring.beginner;
  const fixes = beg.topFixes || [];
  if (!fixes.length) {
    return [
      {
        title: "Test yourself on the Intermediate curve",
        culprit: "Zero criteria scored below 85/100 on Beginner",
        how: "Keep this exact pacing and resource control, then run your next dungeon against the stricter Intermediate thresholds.",
        payoff: "Ready for Intermediate",
      },
    ];
  }

  const seenTitles = new Set();
  const habits = [];
  for (const fix of fixes) {
    const h = buildHowForCriterion(role, fix, ev);
    if (seenTitles.has(h.title)) continue;
    seenTitles.add(h.title);
    habits.push({ ...h, criterionId: fix.id, ptsLost: fix.ptsLost });
    if (habits.length >= limit) break;
  }
  return habits;
}

export function buildDynamicStrengths(ev, limit = 3) {
  const beg = ev.scoring.beginner;
  const strong = beg.criteria
    .filter((c) => c.value !== null && c.value >= 80 && !/\b[1-9]\d*\s+(tank\s+|personal\s+|avoidable\s+)?deaths\b/i.test(c.measured))
    .sort((a, b) => b.value - a.value || (b.effectiveWeight || 0) - (a.effectiveWeight || 0))
    .slice(0, limit);

  if (!strong.length) {
    return ["You completed the dungeon clear and captured full baseline telemetry for your next run."];
  }
  return strong.map((c) => `${c.label} (${c.value}/100): ${c.measured}.`);
}

/**
 * Builds the 3-Moment Replay Strip (1. Signature Play, 2. Costliest Leak, 3. Clutch Carry Window)
 * so every player sees exact pulls, timestamps, and buttons from their run.
 */
export function buildThreeMoments(role, ev) {
  const strengths = buildDynamicStrengths(ev, 1);
  const habits = buildActionableHabits(role, ev, 1);
  const carries =
    role === "healer" ? (ev.healer.carryOpportunities || []) :
    (ev.targetPlayer?.carryOpportunities || []);

  const sig = strengths[0] || "Steady dungeon completion across all boss encounters.";
  const leak = habits[0]
    ? `${habits[0].title}: ${habits[0].culprit}.`
    : "No major mechanical leaks flagged.";

  let carryText = "No missed wipe-save buttons detected; defensive kit stayed aligned with pull pressure.";
  if (carries.length > 0) {
    const c = carries[0];
    const btns = c.unusedButtons.join(" or ");
    const distStr = c.distYd !== null ? ` (${c.distYd} yd away)` : "";
    const manaStr = c.healerManaPct !== null ? ` while healer was at ${c.healerManaPct}% mana` : "";
    carryText = `Pull #${c.pullId ?? "?"} (${c.rel}): When ${c.victimRole} ${c.victim} fell${distStr}${manaStr}, ${btns} was unused in your kit (0 penalty if cascade/OOM, huge wipe-save upside next run).`;
  }

  return [
    { kind: "Signature Play", text: sig },
    { kind: "Costliest Mechanical Leak", text: leak },
    { kind: "Clutch Carry Window", text: carryText },
  ];
}
