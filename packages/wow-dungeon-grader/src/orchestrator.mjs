import { listDungeonRuns } from "./parser/zoneScanner.mjs";
import { parseDungeonRun, readLogLines } from "./parser/combatLogParser.mjs";
import { gradeHealerRun } from "./scoring/healerGrader.mjs";
import { gradeDpsRun } from "./scoring/dpsGrader.mjs";
import { gradeTankRun } from "./scoring/tankGrader.mjs";
import { buildActionableHabits, buildDynamicStrengths, buildThreeMoments } from "./scoring/coachingEngine.mjs";
import { verifyEvaluationInvariants } from "./scoring/sanityGate.mjs";
import { renderSvgCharts } from "./renderers/svgRenderer.mjs";
import { renderMarkdownReport } from "./renderers/markdownRenderer.mjs";
import { renderHtmlDeck } from "./renderers/htmlDeckRenderer.mjs";
import { renderDpsSvgCharts, renderDpsMarkdownReport, renderDpsHtmlDeck } from "./renderers/dpsRenderers.mjs";
import { renderTankSvgCharts, renderTankMarkdownReport, renderTankHtmlDeck } from "./renderers/tankRenderers.mjs";

async function resolveTargetSegment(logPath, options = {}) {
  if (options.lineStart && options.lineEnd) {
    return {
      lineStart: Number(options.lineStart),
      lineEnd: Number(options.lineEnd),
      zoneName: options.zoneName || options.zone || "Dungeon Run",
    };
  }
  const runs = await listDungeonRuns(logPath, {
    includeAllZones: Boolean(options.includeAllZones),
    zoneName: options.zoneName || options.zone,
  });
  const candidates = options.zone
    ? runs.filter((r) => r.zoneName.toLowerCase().includes(options.zone.toLowerCase()))
    : runs;

  if (!candidates.length) {
    throw new Error(`No dungeon run matched zone "${options.zone || "any"}" in ${logPath}`);
  }

  if (options.targetStartTs) {
    const ts = Number(options.targetStartTs);
    let best = candidates[candidates.length - 1];
    let bestDist = Infinity;
    for (const seg of candidates) {
      const dist = seg.startTs && seg.endTs && ts >= seg.startTs - 300_000 && ts <= seg.endTs + 300_000
        ? 0
        : Math.min(Math.abs((seg.startTs || 0) - ts), Math.abs((seg.endTs || 0) - ts));
      if (dist < bestDist) {
        bestDist = dist;
        best = seg;
      }
    }
    return best;
  }

  return candidates[candidates.length - 1];
}

function lookupOverrideRole(member, roleOverrides) {
  if (!roleOverrides || typeof roleOverrides !== "object") return null;
  const byGuid = roleOverrides[member.guid];
  if (byGuid) return String(byGuid).toLowerCase();
  const shortLower = member.shortName.toLowerCase();
  for (const [k, v] of Object.entries(roleOverrides)) {
    if (k.toLowerCase() === shortLower && v) return String(v).toLowerCase();
  }
  return null;
}

/**
 * Evaluates and renders a uniform v1.3.0 report bundle from an already-parsed forensics object
 * for any role ("healer" | "tank" | "dps").
 */
export function buildRoleReportBundle(forensics, options = {}) {
  const role = (options.role || "healer").toLowerCase();
  const ruleset = options.ruleset === "midnight" ? "midnight" : "forever";
  const chartPrefix = options.chartPrefix ?? "charts/";

  let evaluation;
  let svgs;
  let markdown;
  let htmlDeck;
  let subject;

  if (role === "tank") {
    evaluation = gradeTankRun(forensics, { ruleset });
    subject = evaluation.targetPlayer;
    const rawSvgs = renderTankSvgCharts(evaluation);
    svgs = {
      "pillar_scores.svg": rawSvgs.pillarScores,
      "threat_mitigation.svg": rawSvgs.threatMitigation,
      "healer_pace_curve.svg": rawSvgs.healerPaceCurve,
    };
    markdown = renderTankMarkdownReport(evaluation, chartPrefix);
    htmlDeck = renderTankHtmlDeck(evaluation);
  } else if (role === "dps") {
    evaluation = gradeDpsRun(forensics, { ruleset });
    subject = evaluation.targetPlayer;
    const rawSvgs = renderDpsSvgCharts(evaluation);
    svgs = {
      "pillar_scores.svg": rawSvgs.pillarScores,
      "damage_breakdown.svg": rawSvgs.damageBreakdown,
      "resource_curve.svg": rawSvgs.resourceCurve,
    };
    markdown = renderDpsMarkdownReport(evaluation, chartPrefix);
    htmlDeck = renderDpsHtmlDeck(evaluation);
  } else {
    evaluation = gradeHealerRun(forensics, { ruleset });
    subject = evaluation.healer;
    const rawSvgs = renderSvgCharts(evaluation);
    svgs = {
      "pillar_scores.svg": rawSvgs.pillarScores,
      "throughput_hpm.svg": rawSvgs.throughputHpm,
      "mana_curve.svg": rawSvgs.manaCurve,
    };
    markdown = renderMarkdownReport(evaluation, chartPrefix);
    htmlDeck = renderHtmlDeck(evaluation);
  }

  const coaching = {
    strengths: buildDynamicStrengths(evaluation, 3),
    habits: buildActionableHabits(role, evaluation, 3),
    threeMoments: buildThreeMoments(role, evaluation),
  };

  const sanity = verifyEvaluationInvariants(evaluation, markdown, htmlDeck);
  if (options.strictSanity !== false && !sanity.ok) {
    throw new Error(`Sanity gate failed for ${subject.shortName} (${role}): ${sanity.issues.join(" | ")}`);
  }

  return {
    schemaVersion: "1.3.0",
    role,
    ruleset,
    zoneName: evaluation.zoneName,
    player: {
      guid: subject.guid,
      name: subject.name,
      shortName: subject.shortName,
      className: subject.className,
      ilvl: subject.ilvl,
    },
    grades: {
      beginner: {
        rawScore: evaluation.scoring.beginner.rawScore,
        rawGrade: evaluation.scoring.beginner.rawRung.grade,
        finalGrade: evaluation.scoring.beginner.finalRung.grade,
        finalLabel: evaluation.scoring.beginner.finalRung.label,
        penaltySteps: evaluation.scoring.beginner.penaltySteps,
      },
      intermediate: {
        rawScore: evaluation.scoring.intermediate.rawScore,
        rawGrade: evaluation.scoring.intermediate.rawRung.grade,
        finalGrade: evaluation.scoring.intermediate.finalRung.grade,
        finalLabel: evaluation.scoring.intermediate.finalRung.label,
        penaltySteps: evaluation.scoring.intermediate.penaltySteps,
      },
    },
    coaching,
    evaluation,
    markdown,
    htmlDeck,
    svgs,
    sanity,
  };
}

/**
 * Single-call entry point for ProjectArthas:
 * Reads the target dungeon slice once from disk, auto-resolves role (or applies explicit override),
 * and runs the v1.3.0 rubric + HOW Coaching Engine + Sanity Gate.
 */
export async function evaluateDungeonRun(logPath, options = {}) {
  const target = await resolveTargetSegment(logPath, options);
  const preloadedLines = await readLogLines(logPath, target.lineStart, target.lineEnd);

  let requestedRole = (options.role || "auto").toLowerCase();
  const baseForensics = await parseDungeonRun(logPath, {
    lineStart: target.lineStart,
    lineEnd: target.lineEnd,
    zoneName: target.zoneName,
    preloadedLines,
    healerGuid: requestedRole === "healer" ? options.playerGuid : undefined,
    healerName: requestedRole === "healer" ? options.player : undefined,
    tankGuid: requestedRole === "tank" ? options.playerGuid : undefined,
    tankName: requestedRole === "tank" ? options.player : undefined,
    playerGuid: requestedRole === "dps" || requestedRole === "auto" ? options.playerGuid : undefined,
    playerName: requestedRole === "dps" || requestedRole === "auto" ? options.player : undefined,
  });

  let matchedMember = null;
  if (options.playerGuid) {
    matchedMember = baseForensics.party.find((p) => p.guid === options.playerGuid) || null;
  }
  if (!matchedMember && options.player) {
    const q = options.player.toLowerCase();
    matchedMember =
      baseForensics.party.find((p) => p.shortName.toLowerCase() === q || p.name.toLowerCase() === q) ||
      baseForensics.party.find((p) => p.shortName.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)) ||
      null;
  }

  if (requestedRole === "auto") {
    if (matchedMember) {
      const ov = lookupOverrideRole(matchedMember, options.roleOverrides);
      requestedRole = ov || matchedMember.role.toLowerCase();
    } else {
      const loggerPlayer = baseForensics.party.find((p) => p.isLogger);
      const ov = loggerPlayer ? lookupOverrideRole(loggerPlayer, options.roleOverrides) : null;
      matchedMember = loggerPlayer || null;
      requestedRole = ov || (loggerPlayer ? loggerPlayer.role.toLowerCase() : "healer");
    }
  }

  if (matchedMember) {
    const needRefocus =
      (requestedRole === "healer" && baseForensics.healer?.guid !== matchedMember.guid) ||
      (requestedRole === "tank" && baseForensics.tankForensics?.guid !== matchedMember.guid) ||
      (requestedRole === "dps" && baseForensics.dpsForensics?.guid !== matchedMember.guid);
    if (needRefocus) {
      const refocused = await parseDungeonRun(logPath, {
        lineStart: target.lineStart,
        lineEnd: target.lineEnd,
        zoneName: target.zoneName,
        preloadedLines,
        healerGuid: requestedRole === "healer" ? matchedMember.guid : undefined,
        tankGuid: requestedRole === "tank" ? matchedMember.guid : undefined,
        playerGuid: requestedRole === "dps" ? matchedMember.guid : undefined,
      });
      return buildRoleReportBundle(refocused, { ...options, role: requestedRole });
    }
  }

  return buildRoleReportBundle(baseForensics, { ...options, role: requestedRole });
}

/**
 * Evaluates ALL party members (Tank, Healer, and every DPS) from a single disk read of the dungeon slice.
 */
export async function evaluateFullPartyRun(logPath, options = {}) {
  const target = await resolveTargetSegment(logPath, options);
  const preloadedLines = await readLogLines(logPath, target.lineStart, target.lineEnd);

  const baseForensics = await parseDungeonRun(logPath, {
    lineStart: target.lineStart,
    lineEnd: target.lineEnd,
    zoneName: target.zoneName,
    preloadedLines,
  });

  const reports = [];
  for (const member of baseForensics.party) {
    const ov = lookupOverrideRole(member, options.roleOverrides);
    const role = (ov || member.role || "dps").toLowerCase();
    let memberForensics = baseForensics;

    if (
      (role === "dps" && baseForensics.dpsForensics?.guid !== member.guid) ||
      (role === "healer" && baseForensics.healer?.guid !== member.guid) ||
      (role === "tank" && baseForensics.tankForensics?.guid !== member.guid)
    ) {
      memberForensics = await parseDungeonRun(logPath, {
        lineStart: target.lineStart,
        lineEnd: target.lineEnd,
        zoneName: target.zoneName,
        preloadedLines,
        healerGuid: role === "healer" ? member.guid : undefined,
        tankGuid: role === "tank" ? member.guid : undefined,
        playerGuid: role === "dps" ? member.guid : undefined,
      });
    }

    reports.push(buildRoleReportBundle(memberForensics, { ...options, role }));
  }

  return {
    schemaVersion: "1.3.0",
    zoneName: baseForensics.zoneName,
    file: baseForensics.file,
    lineRange: baseForensics.lineRange,
    meterParityPct: baseForensics.meterParityPct,
    durationSec: baseForensics.durationSec,
    totalCombatSec: baseForensics.totalCombatSec,
    pullCount: baseForensics.pullCount,
    bossStats: baseForensics.bossStats,
    partySummary: reports.map((r) => ({
      guid: r.player.guid,
      player: r.player.shortName,
      className: r.player.className,
      role: r.role,
      ilvl: r.player.ilvl,
      beginnerGrade: r.grades.beginner.finalGrade,
      beginnerRaw: r.grades.beginner.rawScore,
      intermediateGrade: r.grades.intermediate.finalGrade,
      topHabit: r.coaching.habits[0]?.title || "",
    })),
    reports,
  };
}
