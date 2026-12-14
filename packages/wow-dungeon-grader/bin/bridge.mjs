#!/usr/bin/env node
/**
 * JSON-over-stdio bridge for ProjectArthas (Python) -> @arthas/wow-dungeon-grader (v1.3.0 ESM).
 */
import {
  listDungeonRuns,
  evaluateDungeonRun,
  evaluateFullPartyRun,
} from "../src/index.mjs";

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function writeAndExit(payloadObj, code) {
  const json = JSON.stringify(payloadObj);
  if (process.stdout.write(json)) {
    process.exit(code);
  } else {
    process.stdout.once("drain", () => process.exit(code));
  }
}

async function main() {
  const raw = await readStdin();
  const req = JSON.parse(raw || "{}");
  const { cmd, logPath, options = {} } = req;

  if (!cmd || !logPath) {
    throw new Error("Missing required fields: cmd and logPath");
  }

  let result;
  if (cmd === "listDungeonRuns") {
    result = await listDungeonRuns(logPath, options);
  } else if (cmd === "evaluateDungeonRun") {
    result = await evaluateDungeonRun(logPath, options);
  } else if (cmd === "evaluateFullPartyRun") {
    result = await evaluateFullPartyRun(logPath, options);
  } else {
    throw new Error(`Unknown bridge command: ${cmd}`);
  }

  writeAndExit({ ok: true, result }, 0);
}

main().catch((err) => {
  writeAndExit({ ok: false, error: err?.message || String(err) }, 1);
});
