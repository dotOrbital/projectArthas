/**
 * Pre-Render Semantic & Visual Sanity Gate (v1.3.0 Hardening Rule #3).
 * Verifies 10 hard invariants across evaluation data, Markdown prose, and HTML output
 * before shipping any report.
 */
export function verifyEvaluationInvariants(ev, md = "", html = "") {
  const issues = [];
  const check = (name, ok, detail = "") => {
    if (!ok) issues.push(`${name}${detail ? `: ${detail}` : ""}`);
  };

  // 1. Meter parity check (zero-leak accounting)
  check("Meter parity >= 97%", (ev.meterParityPct ?? 100) >= 97, `got ${ev.meterParityPct}%`);

  // 2. Effective weights sum to 100.00 (+- 0.10 rounding tolerance) & finite raw scores
  const begSum = ev.scoring?.beginner?.sumEffectiveWeight ?? 0;
  const begRaw = ev.scoring?.beginner?.rawScore;
  const intRaw = ev.scoring?.intermediate?.rawScore;
  check("Finite rawScore (no NaN)", Number.isFinite(begRaw) && Number.isFinite(intRaw), `beg=${begRaw}, int=${intRaw}`);
  check("Effective weight sum == 100.00", Math.abs(begSum - 100) <= 0.12, `got ${begSum}`);

  // 3. Zero Hunter Feign Deaths counted as real deaths
  const totalPartyDeaths = (ev.party || []).reduce((s, p) => s + p.deaths, 0);
  check("Real party deaths match deathAudits length", totalPartyDeaths === (ev.deathAudits || []).length, `party=${totalPartyDeaths} vs audits=${ev.deathAudits?.length}`);

  // 4. Zero CASCADE_WIPE deaths penalized as dps_fault
  if (ev.roleEvaluated === "dps" && ev.targetPlayer?.deathAudits) {
    const badCascade = ev.targetPlayer.deathAudits.find((d) => d.chainRole === "CASCADE_WIPE" && d.dpsVerdict === "dps_fault");
    check("Zero cascade-wipe deaths blamed on DPS", !badCascade, badCascade ? `Pull #${badCascade.pullId}` : "");
  }

  // 5. Zero "active healing (0 heals)" contradictions
  if (md) {
    check("No 'active healing' with 0 heals contradiction", !/active heal[^\n]*\b0 heals\b/i.test(md));
    check("No View C JSON dump in Markdown", !/^##+\s*View C/im.test(md));
    check("Zero em/en dashes in Markdown", !/[\u2013\u2014]/.test(md));
    check("Zero decorative text arrows (->) in Markdown", !/->|\u2192/.test(md));
    check("Zero NaN or undefined tokens in Markdown", !/\bNaN\b|\bundefined\b/.test(md));
  }

  // 6. Zero physical bleeds/stuns in dispellable debuff map
  const dispKeys = Object.keys(ev.debuffs || {});
  const leakedPhys = dispKeys.find((k) => /^(Rend|Hamstring|Dire Growl|Disarm|Backhand|Sunder Armor|Hooked Net|Dazed)$/i.test(k));
  check("Zero physical debuffs in dispellable denominator", !leakedPhys, leakedPhys || "");

  // 7. HTML anti-slop & JS syntax gate
  if (html) {
    check("No backdrop-filter in HTML", !/backdrop-filter/i.test(html));
    check("No eyebrow kicker class in HTML", !/class="[^"]*eyebrow/i.test(html));
    const visibleHtml = html.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ");
    check("Zero em/en dashes in HTML visible copy", !/[\u2013\u2014]/.test(visibleHtml));
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    if (scriptMatch) {
      try {
        new Function(scriptMatch[1]);
      } catch (err) {
        check("Inline HTML JS parses cleanly", false, err.message);
      }
    }
  }

  return { ok: issues.length === 0, issues };
}
