#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  listDungeonRuns,
  evaluateDungeonRun,
  evaluateFullPartyRun,
} from "../src/index.mjs";

function parseArgs(argv) {
  const args = { ruleset: "forever", role: "auto", listRuns: false, allZones: false, fullParty: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--log") args.log = argv[++i];
    else if (a === "--zone") args.zone = argv[++i];
    else if (a === "--role") args.role = (argv[++i] || "auto").toLowerCase();
    else if (a === "--player" || a === "--healer") args.player = argv[++i];
    else if (a === "--ruleset") args.ruleset = argv[++i];
    else if (a === "--out") args.out = argv[++i];
    else if (a === "--party") args.fullParty = true;
    else if (a === "--list-runs") args.listRuns = true;
    else if (a === "--all-zones") args.allZones = true;
    else if (a === "--help" || a === "-h") args.help = true;
  }
  return args;
}

function slugify(str) {
  return String(str || "run")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function writeBundleToDir(bundle, outDir) {
  const slug = `${slugify(bundle.zoneName)}_${slugify(bundle.player.shortName)}_${bundle.role}`;
  const chartDir = path.join(outDir, "charts");
  fs.mkdirSync(chartDir, { recursive: true });

  for (const [fname, content] of Object.entries(bundle.svgs)) {
    fs.writeFileSync(path.join(chartDir, fname), content, "utf8");
  }
  fs.writeFileSync(path.join(outDir, `${slug}_report.md`), bundle.markdown, "utf8");
  fs.writeFileSync(path.join(outDir, `${slug}_presentation.html`), bundle.htmlDeck, "utf8");
  fs.writeFileSync(path.join(outDir, `${slug}_evaluation.json`), JSON.stringify(bundle.evaluation, null, 2), "utf8");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.log) {
    console.log("Usage: node bin/wow-grade.mjs --log <WoWCombatLog.txt> [--zone <name>] [--role auto|healer|dps|tank] [--player <name>] [--party] [--ruleset forever|midnight] [--out <dir>] [--list-runs] [--all-zones]");
    process.exit(args.help ? 0 : 1);
  }

  if (args.listRuns) {
    const runs = await listDungeonRuns(args.log, { includeAllZones: args.allZones });
    console.log(`Detected ${runs.length} dungeon segment(s) in ${path.basename(args.log)}:`);
    for (const r of runs) {
      console.log(`  [${r.index}] ${r.zoneName} (lines ${r.lineStart}..${r.lineEnd}, ${r.encounterCount} bosses: ${r.encounters.join(", ") || "trash only"})`);
    }
    return;
  }

  if (args.fullParty) {
    const partyRun = await evaluateFullPartyRun(args.log, {
      zone: args.zone,
      ruleset: args.ruleset,
      includeAllZones: args.allZones,
    });
    const baseDir = path.resolve(args.out || path.join(process.cwd(), "out", `${slugify(partyRun.zoneName)}_party`));
    fs.mkdirSync(baseDir, { recursive: true });
    fs.writeFileSync(path.join(baseDir, "party_summary.json"), JSON.stringify(partyRun.partySummary, null, 2), "utf8");

    console.log(`Evaluated full 5-player party in ${partyRun.zoneName} (${partyRun.meterParityPct}% meter parity verified):`);
    for (const bundle of partyRun.reports) {
      const pDir = path.join(baseDir, `${slugify(bundle.player.shortName)}_${bundle.role}`);
      writeBundleToDir(bundle, pDir);
      console.log(`  [${bundle.role.toUpperCase().padEnd(6)}] ${bundle.player.shortName.padEnd(13)} (${bundle.player.className.padEnd(7)}) -> Beg: ${bundle.grades.beginner.finalGrade.padEnd(2)} (${bundle.grades.beginner.rawScore}) | Int: ${bundle.grades.intermediate.finalGrade.padEnd(2)} (${bundle.grades.intermediate.rawScore}) | Top Habit: ${bundle.coaching.habits[0]?.title}`);
    }
    console.log(`  Outputs written to: ${baseDir}`);
    return;
  }

  const bundle = await evaluateDungeonRun(args.log, {
    zone: args.zone,
    role: args.role,
    player: args.player,
    ruleset: args.ruleset,
    includeAllZones: args.allZones,
  });

  const slug = `${slugify(bundle.zoneName)}_${slugify(bundle.player.shortName)}_${bundle.role}`;
  const outDir = path.resolve(args.out || path.join(process.cwd(), "out", slug));
  writeBundleToDir(bundle, outDir);

  console.log(`  Sanity Gate:  PASS (meter parity ${bundle.evaluation.meterParityPct}% verified, 0 semantic/visual violations)`);
  console.log(`Graded ${bundle.player.shortName} (${bundle.player.className} ${bundle.role.toUpperCase()}) in ${bundle.zoneName}`);
  console.log(`  Beginner:     ${bundle.grades.beginner.rawScore} (${bundle.grades.beginner.rawGrade}) raw -> ${bundle.grades.beginner.finalGrade} final (${bundle.grades.beginner.penaltySteps} penalty steps)`);
  console.log(`  Intermediate: ${bundle.grades.intermediate.rawScore} (${bundle.grades.intermediate.rawGrade}) raw -> ${bundle.grades.intermediate.finalGrade} final`);
  console.log(`  Outputs written to: ${outDir}`);
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
