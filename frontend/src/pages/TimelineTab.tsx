import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Search, Skull, Star, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { TimelinePayload } from '../lib/types';

interface Props {
  data: TimelinePayload | null;
  loading?: boolean;
  highlightSpell?: string | null;
  onClearHighlight?: () => void;
  onWindowChange: (start?: number, end?: number) => void;
}

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function spellHue(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h} 62% 52%)`;
}

export function TimelineTab({ data, loading, highlightSpell, onClearHighlight, onWindowChange }: Props) {
  const [hoverTip, setHoverTip] = useState<string | null>(null);
  const [fightSearch, setFightSearch] = useState('');

  const [winStart, winEnd] = data ? data.window : [0, 60];
  const span = Math.max(1, winEnd - winStart);
  const pct = (t: number) => Math.max(0, Math.min(100, ((t - winStart) / span) * 100));
  const widthPct = (a: number, b: number) => Math.max(0.4, pct(b) - pct(a));

  const activeFightIdx = useMemo(() => {
    if (!data) return -1;
    const hit = data.fights.findIndex(
      (f) => winStart <= f.start + 1.5 && winEnd >= f.end - 1.5 && span <= (f.end - f.start) * 1.8 + 18
    );
    return hit;
  }, [data, winStart, winEnd, span]);

  const bossFights = useMemo(() => (data ? data.fights.filter((f) => f.boss) : []), [data]);
  const trashFights = useMemo(() => (data ? data.fights.filter((f) => !f.boss) : []), [data]);

  const matchingFights = useMemo(() => {
    if (!data || !fightSearch.trim()) return [];
    const q = fightSearch.trim().toLowerCase();
    return data.fights.filter((f) => f.label.toLowerCase().includes(q) || (f.name || '').toLowerCase().includes(q));
  }, [data, fightSearch]);

  const ticks = useMemo(() => {
    const count = 6;
    return Array.from({ length: count + 1 }, (_, i) => winStart + (span * i) / count);
  }, [winStart, span]);

  if (loading && !data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        Loading timeline lanes…
      </section>
    );
  }
  if (!data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        Select a recorded run to inspect its timeline.
      </section>
    );
  }

  const isHealer = data.role === 'healer' && data.answer !== null;

  function zoomFight(idx: number) {
    if (!data) return;
    if (idx < 0 || idx >= data.fights.length) {
      onWindowChange(undefined, undefined);
      return;
    }
    const f = data.fights[idx];
    const pad = Math.max(3, (f.end - f.start) * 0.08);
    onWindowChange(Math.max(0, f.start - pad), Math.min(data.duration, f.end + pad));
  }

  function zoomFactor(factor: number) {
    if (!data) return;
    const mid = (winStart + winEnd) / 2;
    const half = Math.max(5, Math.min(data.duration / 2, (span * factor) / 2));
    const a = Math.max(0, mid - half);
    const b = Math.min(data.duration, mid + half);
    onWindowChange(a, b);
  }

  const hpPolyline = (pts: [number, number][]) => {
    if (pts.length < 2) return '';
    return pts
      .filter(([t]) => t >= winStart - 5 && t <= winEnd + 5)
      .map(([t, hp]) => `${pct(t).toFixed(2)},${(100 - Math.max(0, Math.min(1, hp)) * 100).toFixed(1)}`)
      .join(' ');
  };

  return (
    <div className="space-y-4">
      {/* Scope, Fight Lookup & Zoom Toolbar */}
      <section className="paper-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-3d btn-parchment px-2.5 py-1.5 text-xs"
              disabled={activeFightIdx <= 0 && activeFightIdx !== -1}
              onClick={() => zoomFight(activeFightIdx <= 0 ? data.fights.length - 1 : activeFightIdx - 1)}
              title="Previous fight"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              aria-label="Fight scope"
              value={activeFightIdx}
              onChange={(e) => zoomFight(Number(e.target.value))}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border max-w-[340px]"
              style={{ background: 'var(--bg)', borderColor: 'var(--ln)', color: 'var(--tx)' }}
            >
              <option value={-1}>Whole run ({fmtClock(data.duration)})</option>
              {bossFights.length > 0 && (
                <optgroup label={`Boss Encounters (${bossFights.length})`}>
                  {bossFights.map((f) => (
                    <option key={f.index} value={f.index}>
                      ★ {f.label}
                    </option>
                  ))}
                </optgroup>
              )}
              {trashFights.length > 0 && (
                <optgroup label={`Trash & Pulls (${trashFights.length})`}>
                  {trashFights.map((f) => (
                    <option key={f.index} value={f.index}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <button
              type="button"
              className="btn-3d btn-parchment px-2.5 py-1.5 text-xs"
              disabled={activeFightIdx >= data.fights.length - 1 && activeFightIdx !== -1}
              onClick={() => zoomFight(activeFightIdx < 0 ? 0 : activeFightIdx + 1)}
              title="Next fight"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            {/* Fight / Boss Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--mu)' }} />
              <input
                type="text"
                value={fightSearch}
                onChange={(e) => setFightSearch(e.target.value)}
                placeholder="Find boss or fight…"
                aria-label="Find boss or fight"
                className="pl-8 pr-7 py-1.5 rounded-lg text-xs border w-44 sm:w-52"
                style={{ background: 'var(--bg)', borderColor: 'var(--ln)', color: 'var(--tx)' }}
              />
              {fightSearch && (
                <button
                  type="button"
                  onClick={() => setFightSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  aria-label="Clear fight search"
                >
                  <X className="w-3 h-3" style={{ color: 'var(--mu)' }} />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {highlightSpell && (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold"
                style={{ background: 'var(--frost-bg)', color: 'var(--frost)', border: '1px solid var(--frost)' }}
              >
                Highlighting: {highlightSpell}
                {onClearHighlight && (
                  <button type="button" onClick={onClearHighlight} className="cursor-pointer">
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            )}
            <span className="text-xs" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
              {fmtClock(winStart)} – {fmtClock(winEnd)}
            </span>
            <button type="button" onClick={() => zoomFactor(0.55)} className="btn-3d btn-parchment px-2.5 py-1.5 text-xs" title="Zoom in">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => zoomFactor(1.8)} className="btn-3d btn-parchment px-2.5 py-1.5 text-xs" title="Zoom out">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onWindowChange(undefined, undefined)}
              className="btn-3d btn-parchment px-2.5 py-1.5 text-xs"
              title="Show whole run"
            >
              <Maximize2 className="w-3.5 h-3.5" /> Whole run
            </button>
          </div>
        </div>

        {/* Search Results Strip */}
        {fightSearch.trim() !== '' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--ln)' }}>
            <span className="text-[11px] font-extrabold uppercase mr-1" style={{ color: 'var(--mu)', fontFamily: 'var(--font-mono)' }}>
              Matches ({matchingFights.length}):
            </span>
            {matchingFights.slice(0, 12).map((f) => (
              <button
                key={f.index}
                type="button"
                onClick={() => zoomFight(f.index)}
                className={`btn-3d px-2.5 py-1 text-xs ${activeFightIdx === f.index ? 'btn-gold' : 'btn-parchment'}`}
              >
                {f.boss && <Star className="w-3 h-3 fill-current" style={{ color: 'var(--gold)' }} />}
                {f.name || f.label} ({f.at || fmtClock(f.start)})
              </button>
            ))}
            {matchingFights.length === 0 && (
              <span className="text-xs" style={{ color: 'var(--mu)' }}>
                No fights matching &ldquo;{fightSearch}&rdquo;.
              </span>
            )}
          </div>
        )}

        {/* 1-Click Boss Quick-Jump Strip */}
        {fightSearch.trim() === '' && bossFights.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--ln)' }}>
            <span className="text-[11px] font-extrabold uppercase mr-1" style={{ color: 'var(--mu)', fontFamily: 'var(--font-mono)' }}>
              Bosses:
            </span>
            {bossFights.map((f) => {
              const active = activeFightIdx === f.index;
              return (
                <button
                  key={f.index}
                  type="button"
                  onClick={() => zoomFight(f.index)}
                  className={`btn-3d px-2.5 py-1 text-xs ${active ? 'btn-gold' : 'btn-parchment'}`}
                  title={f.label}
                >
                  <Star className="w-3 h-3 fill-current" style={{ color: active ? 'currentColor' : 'var(--gold)' }} />
                  <span>{f.name || f.label}</span>
                  {f.killed === false && (
                    <span className="text-[10px] font-extrabold" style={{ color: 'var(--crimson)' }}>
                      (Wipe)
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Hero Verdict */}
      <section className="paper-card p-5 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-5 items-center">
        <div className="flex items-baseline gap-1.5">
          <span className="text-4xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
            {isHealer ? data.answer!.big : data.idle.big}
          </span>
          <span className="text-sm font-bold" style={{ color: 'var(--mu)' }}>
            {isHealer ? data.answer!.unit : 's idle'}
          </span>
        </div>
        <div>
          <p className="text-sm font-semibold">{isHealer ? data.answer!.verdict : data.idle.verdict}</p>
          {!isHealer && data.idle.plate[0] && (
            <p className="text-xs mt-1" style={{ color: 'var(--mu)' }}>
              {data.idle.plate[0]}
              {data.idle.plate[2] ? ` · ${data.idle.plate[2]}` : ''}
            </p>
          )}
        </div>
      </section>

      {/* Interactive Multi-Lane Timeline */}
      <section className="paper-card p-4 overflow-x-auto">
        <div className="min-w-[680px]">
          {/* Time axis */}
          <div className="grid grid-cols-[110px_1fr] items-center pb-2 border-b" style={{ borderColor: 'var(--ln)' }}>
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>
              Lane
            </div>
            <div className="relative h-5">
              {ticks.map((t, i) => (
                <span
                  key={i}
                  className="absolute text-[10px] -translate-x-1/2"
                  style={{
                    left: `${(i / (ticks.length - 1)) * 100}%`,
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--mu)',
                  }}
                >
                  {fmtClock(t)}
                </span>
              ))}
            </div>
          </div>

          {/* Lane: Pulls */}
          <LaneRow label="Pulls" height={28}>
            {data.lanes.wipes.map((w, i) => (
              <div
                key={`w-${i}`}
                className="absolute inset-y-0 opacity-20"
                style={{ left: `${pct(w.start)}%`, width: `${widthPct(w.start, w.end)}%`, background: 'var(--crimson)' }}
              />
            ))}
            {data.lanes.pulls.map((p, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onWindowChange(Math.max(0, p.start - 3), Math.min(data.duration, p.end + 3))}
                onMouseEnter={() =>
                  setHoverTip(`${p.label}${p.mobs ? ` (${p.mobs} mobs)` : ''} · ${fmtClock(p.start)}–${fmtClock(p.end)}`)
                }
                onMouseLeave={() => setHoverTip(null)}
                className="absolute top-1 bottom-1 rounded text-[10px] font-bold px-1.5 truncate text-left cursor-pointer border"
                style={{
                  left: `${pct(p.start)}%`,
                  width: `${widthPct(p.start, p.end)}%`,
                  background: p.boss ? 'rgba(139, 92, 246, 0.25)' : 'var(--bg)',
                  borderColor: p.boss ? '#8b5cf6' : 'var(--ln)',
                  color: 'var(--tx)',
                }}
              >
                {p.boss ? `★ ${p.label}` : p.label}
              </button>
            ))}
          </LaneRow>

          {/* Lane: Deaths */}
          <LaneRow label="Deaths" height={24}>
            {data.lanes.deaths.map((d, i) => (
              <div
                key={i}
                onMouseEnter={() => setHoverTip(`Death: ${d.name}${d.you ? ' (you)' : ''} at ${fmtClock(d.t)}`)}
                onMouseLeave={() => setHoverTip(null)}
                className="absolute top-1 -translate-x-1/2 flex items-center"
                style={{ left: `${pct(d.t)}%`, color: d.you ? 'var(--crimson)' : 'var(--amber)' }}
              >
                <Skull className="w-3.5 h-3.5" />
              </div>
            ))}
          </LaneRow>

          {/* Lane: Activity or Healer Response */}
          {isHealer ? (
            <LaneRow label="Response" height={30}>
              {data.lanes.dips.map((dp, i) => {
                const col = dp.covered
                  ? 'var(--mu)'
                  : dp.response === null || dp.response >= 3
                    ? 'var(--crimson)'
                    : dp.response >= 1.5
                      ? 'var(--amber)'
                      : 'var(--forest)';
                return (
                  <div
                    key={i}
                    onMouseEnter={() =>
                      setHoverTip(
                        `${dp.who} dipped at ${fmtClock(dp.start)} · ${dp.covered ? 'covered' : dp.response === null ? 'no heal' : `${dp.response.toFixed(1)}s`}`
                      )
                    }
                    onMouseLeave={() => setHoverTip(null)}
                    className="absolute top-1.5 bottom-1.5 rounded-sm"
                    style={{ left: `${pct(dp.start)}%`, width: `${widthPct(dp.start, dp.end)}%`, background: col }}
                  />
                );
              })}
            </LaneRow>
          ) : (
            <LaneRow label="Activity" height={32}>
              {data.lanes.busy.map(([a, b], i) => (
                <div
                  key={`b-${i}`}
                  className="absolute top-2 bottom-2 rounded-sm opacity-45"
                  style={{ left: `${pct(a)}%`, width: `${widthPct(a, b)}%`, background: 'var(--forest)' }}
                />
              ))}
              {data.lanes.idle_gaps.map(([a, b], i) => (
                <button
                  key={`id-${i}`}
                  type="button"
                  onClick={() => onWindowChange(Math.max(0, a - 4), Math.min(data.duration, b + 4))}
                  onMouseEnter={() => setHoverTip(`Idle ${(b - a).toFixed(1)} s at ${fmtClock(a)}`)}
                  onMouseLeave={() => setHoverTip(null)}
                  className="absolute top-1 bottom-1 rounded-sm cursor-pointer"
                  style={{
                    left: `${pct(a)}%`,
                    width: `${widthPct(a, b)}%`,
                    background: 'rgba(224, 152, 0, 0.45)',
                    border: '1px solid var(--amber)',
                  }}
                />
              ))}
            </LaneRow>
          )}

          {/* Lane: Casts & Refused */}
          <LaneRow label="Casts" height={26}>
            {data.lanes.casts.map((c, i) => (
              <div
                key={i}
                onMouseEnter={() => setHoverTip(`${c.spell} (${c.result}) at ${fmtClock(c.start)}`)}
                onMouseLeave={() => setHoverTip(null)}
                className="absolute top-1.5 bottom-1.5 rounded-sm"
                style={{
                  left: `${pct(c.start)}%`,
                  width: `${widthPct(c.start, c.end)}%`,
                  background: c.result === 'interrupted' ? 'var(--crimson)' : c.result === 'failed' ? 'var(--amber)' : 'var(--frost)',
                }}
              />
            ))}
            {data.lanes.fails.map((fl, i) => (
              <div
                key={`f-${i}`}
                onMouseEnter={() => setHoverTip(`Refused (not penalized): ${fl.spell} at ${fmtClock(fl.t)}`)}
                onMouseLeave={() => setHoverTip(null)}
                className="absolute top-0 bottom-0 w-0.5"
                style={{ left: `${pct(fl.t)}%`, background: 'var(--amber)' }}
              />
            ))}
          </LaneRow>

          {/* Lane: Combat Log Spells */}
          <LaneRow label="Spells" height={26}>
            {data.lanes.spells.map((sp, i) => {
              const dimmed = highlightSpell && sp.spell.toLowerCase() !== highlightSpell.toLowerCase();
              return (
                <div
                  key={i}
                  onMouseEnter={() => setHoverTip(`${sp.spell}${sp.target ? ` → ${sp.target}` : ''} at ${fmtClock(sp.start)}`)}
                  onMouseLeave={() => setHoverTip(null)}
                  className="absolute top-1.5 bottom-1.5 rounded-sm transition-opacity"
                  style={{
                    left: `${pct(sp.start)}%`,
                    width: `${widthPct(sp.start, sp.end)}%`,
                    background: spellHue(sp.spell),
                    opacity: dimmed ? 0.14 : 0.92,
                  }}
                />
              );
            })}
          </LaneRow>

          {/* Lane: Moving */}
          <LaneRow label="Moving" height={22}>
            {data.lanes.moving.map(([a, b], i) => (
              <div
                key={i}
                className="absolute top-1.5 bottom-1.5 rounded-sm opacity-55"
                style={{ left: `${pct(a)}%`, width: `${widthPct(a, b)}%`, background: 'var(--gold)' }}
              />
            ))}
          </LaneRow>

          {/* Lane: Health */}
          <LaneRow label="Health" height={56}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
              <line
                x1="0"
                y1="50"
                x2="100"
                y2="50"
                stroke="var(--ln)"
                strokeDasharray="4 4"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
              {data.lanes.hp_tank.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                  points={hpPolyline(data.lanes.hp_tank)}
                />
              )}
              {data.lanes.hp_me.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#22C55E"
                  strokeWidth="1.8"
                  vectorEffect="non-scaling-stroke"
                  points={hpPolyline(data.lanes.hp_me)}
                />
              )}
            </svg>
          </LaneRow>

          <div className="mt-2 flex items-center justify-between text-xs min-h-[20px]" style={{ color: 'var(--mu)' }}>
            <span>{hoverTip || 'Hover any bar for details · Click a boss button, pull, or idle gap to zoom.'}</span>
            <span className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-1 rounded bg-[#22C55E]" /> You</span>
              {data.lanes.tank_name && (
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-1 rounded bg-[#38BDF8]" /> {data.lanes.tank_name}</span>
              )}
            </span>
          </div>
        </div>
      </section>

      {/* Idle Moments List */}
      {!isHealer && data.idle.rows.length > 0 && (
        <section className="paper-card p-5">
          <h3 className="text-sm font-extrabold uppercase tracking-wider mb-3" style={{ color: 'var(--mu)' }}>
            Idle Moments (longest first · click to zoom)
          </h3>
          <div className="space-y-2">
            {data.idle.rows.slice(0, 12).map(([when, dur, share], i) => {
              const mom = data.idle.moments[i];
              return (
                <button
                  key={`${when}-${i}`}
                  type="button"
                  onClick={() => mom && onWindowChange(Math.max(0, mom[0] - 5), Math.min(data.duration, mom[1] + 5))}
                  className="w-full grid grid-cols-[64px_1fr_72px] items-center gap-3 text-left text-xs py-1 px-2 rounded-lg hover:bg-black/5 cursor-pointer"
                >
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>{when}</span>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--ln)' }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.max(4, share * 100)}%`, background: 'var(--amber)' }} />
                  </div>
                  <span className="text-right font-bold" style={{ fontFamily: 'var(--font-mono)' }}>{dur}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function LaneRow({ label, height, children }: { label: string; height: number; children: React.ReactNode }) {
  return (
    <div
      className="grid grid-cols-[110px_1fr] items-center border-b"
      style={{ borderColor: 'var(--ln)', minHeight: `${height}px` }}
    >
      <div className="text-xs font-bold pr-2 truncate" style={{ color: 'var(--mu)' }}>
        {label}
      </div>
      <div className="relative w-full" style={{ height: `${height}px` }}>
        {children}
      </div>
    </div>
  );
}
