import fs from "node:fs";
import readline from "node:readline";

const WORLD_MAP_IDS = new Set([0, 1]);
const KNOWN_CITIES = new Set([
  "orgrimmar",
  "thunder bluff",
  "undercity",
  "stormwind city",
  "ironforge",
  "darnassus",
  "shattrath city",
  "dalaran",
]);

export function parseCsv(str) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '"') inQ = !inQ;
    else if (ch === "," && !inQ) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function parseTs(tsStr) {
  const m = tsStr.match(/(\d+)\/(\d+)\/(\d+)\s+(\d+):(\d+):(\d+)\.(\d+)/);
  if (!m) return 0;
  const [, mo, d, y, h, mi, s, ms] = m.map(Number);
  return Date.UTC(y, mo - 1, d, h, mi, s, ms);
}

function isCityOrWorld(seg) {
  return KNOWN_CITIES.has(String(seg.zoneName || "").trim().toLowerCase());
}

/**
 * Scans a WoWCombatLog.txt file and returns dungeon/raid segments with exact timestamps.
 * By default returns only real dungeon/raid instances (never leaking cities or open-world zones);
 * pass { includeAllZones: true } to include open-world/city segments.
 */
export async function listDungeonRuns(logPath, options = {}) {
  const includeAllZones = Boolean(options.includeAllZones);
  const rl = readline.createInterface({
    input: fs.createReadStream(logPath, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });

  const segments = [];
  let current = null;
  let ln = 0;

  for await (const line of rl) {
    ln++;
    const sep = line.indexOf("  ");
    if (sep < 0) continue;
    const ts = parseTs(line.slice(0, sep));
    const payload = line.slice(sep + 2);

    if (payload.startsWith("ZONE_CHANGE,")) {
      const cols = parseCsv(payload);
      if (current) {
        current.lineEnd = ln - 1;
        segments.push(current);
      }
      current = {
        zoneId: Number(cols[1]) || 0,
        zoneName: (cols[2] || "Unknown Zone").replace(/^"|"$/g, ""),
        difficultyId: Number(cols[3]) || 0,
        lineStart: ln,
        lineEnd: ln,
        startTs: ts,
        endTs: ts,
        encounters: [],
        eventCount: 0,
      };
      continue;
    }

    if (!current && payload.startsWith("ENCOUNTER_START,")) {
      // Combat log turned on inside an already-entered dungeon before any ZONE_CHANGE
      const cols = parseCsv(payload);
      const instanceId = Number(cols[5]) || 0;
      current = {
        zoneId: instanceId,
        zoneName: options.zoneName || `Instance ${instanceId || "Run"}`,
        difficultyId: Number(cols[3]) || 1,
        lineStart: 1,
        lineEnd: ln,
        startTs: ts,
        endTs: ts,
        encounters: [],
        eventCount: ln,
      };
    }

    if (current) {
      current.lineEnd = ln;
      if (ts) {
        if (!current.startTs) current.startTs = ts;
        current.endTs = ts;
      }
      current.eventCount++;
      if (payload.startsWith("ENCOUNTER_START,")) {
        const cols = parseCsv(payload);
        const name = (cols[2] || "Boss").replace(/^"|"$/g, "");
        current.encounters.push(name);
      }
    }
  }

  if (current) segments.push(current);

  // Drop brief (<800-line, 0-boss) open-world graveyard run-back zones so dungeon segments merge across wipes,
  // while keeping early (<800-line) dungeon segments so pre-wipe pulls inside the instance are preserved.
  const rawMerged = [];
  for (const seg of segments) {
    if (!includeAllZones && isCityOrWorld(seg) && seg.encounters.length === 0 && seg.eventCount < 800) {
      continue;
    }
    const prev = rawMerged[rawMerged.length - 1];
    if (prev && prev.zoneName === seg.zoneName && seg.lineStart - prev.lineEnd < 2500) {
      prev.lineEnd = seg.lineEnd;
      if (seg.endTs) prev.endTs = seg.endTs;
      prev.difficultyId = prev.difficultyId || seg.difficultyId;
      prev.eventCount += seg.eventCount;
      prev.encounters.push(...seg.encounters);
      const uniq = [...new Set(prev.encounters)];
      prev.encounters = uniq;
      prev.encounterCount = uniq.length;
    } else {
      const uniq = [...new Set(seg.encounters)];
      rawMerged.push({
        zoneId: seg.zoneId,
        zoneName: seg.zoneName,
        difficultyId: seg.difficultyId,
        lineStart: seg.lineStart,
        lineEnd: seg.lineEnd,
        startTs: seg.startTs || 0,
        endTs: seg.endTs || seg.startTs || 0,
        encounterCount: uniq.length,
        encounters: uniq,
        eventCount: seg.eventCount,
      });
    }
  }

  const merged = rawMerged.filter((seg) => seg.encounterCount > 0 || seg.eventCount >= 800);

  if (!includeAllZones) {
    const dungeonOnly = merged.filter(
      (m) => !isCityOrWorld(m) && (m.encounterCount > 0 || m.difficultyId > 0)
    );
    return dungeonOnly.map((s, idx) => ({ index: idx + 1, ...s }));
  }

  if (merged.length === 0 && ln > 0) {
    return [{
      index: 1,
      zoneId: 0,
      zoneName: "Full Combat Log",
      difficultyId: 0,
      lineStart: 1,
      lineEnd: ln,
      startTs: 0,
      endTs: 0,
      encounterCount: 0,
      encounters: [],
      eventCount: ln,
    }];
  }

  return merged.map((s, idx) => ({ index: idx + 1, ...s }));
}
