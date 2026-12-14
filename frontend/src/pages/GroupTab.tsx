import { Crosshair, ShieldCheck, Trophy } from 'lucide-react';
import type { GroupPayload, PlayerCard } from '../lib/types';

interface Props {
  data: GroupPayload | null;
  loading?: boolean;
  onShowTimeline: (start: number, end: number) => void;
  onChangeRole?: (guid: string, role: 'auto' | 'tank' | 'healer' | 'dps') => void;
}

function fmtCompact(n: number | undefined): string {
  if (!n) return '0';
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e4) return `${Math.round(n / 1e3)}k`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(Math.round(n));
}

function PlayerPillarBars({ pillars }: { pillars: [string, number | null, number][] }) {
  return (
    <div className="space-y-1.5 pt-1">
      {pillars.map(([name, sc, wt]) => {
        const pct = sc === null ? 0 : Math.max(0, Math.min(100, Math.round(sc)));
        const col = sc === null ? 'var(--mu)' : sc >= 85 ? 'var(--emerald)' : sc >= 70 ? 'var(--gold)' : 'var(--coral)';
        return (
          <div key={name} className="grid grid-cols-[minmax(120px,175px)_1fr_36px] items-center gap-2 text-[11px]">
            <span className="truncate font-semibold" style={{ color: 'var(--tx2)' }} title={`${name} (${wt}% weight)`}>
              {name}
            </span>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--track)' }}>
              {sc !== null && <div className="h-full rounded-full" style={{ width: `${pct}%`, background: col }} />}
            </div>
            <span className="text-right font-extrabold" style={{ fontFamily: 'var(--font-mono)', color: col }}>
              {sc === null ? 'n/a' : pct}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function GroupTab({ data, loading, onShowTimeline, onChangeRole }: Props) {
  if (loading && !data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        Loading party scorecards…
      </section>
    );
  }
  if (!data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        No group data available for this run.
      </section>
    );
  }

  const { view, of_line } = data;
  const cards: PlayerCard[] = view.cards.length > 0 ? view.cards : view.podium;

  return (
    <div className="space-y-4">
      {/* Placing Hero */}
      <section className="paper-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <span className="text-4xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
              {view.place !== null ? `#${view.place}` : '–'}
            </span>
            <span className="text-sm font-bold" style={{ color: 'var(--mu)' }}>
              {of_line || `of ${view.of}`}
            </span>
            {view.meter_parity_pct !== undefined && view.meter_parity_pct > 0 && (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold border"
                style={{
                  background: 'rgba(35, 107, 66, 0.12)',
                  borderColor: 'var(--emerald)',
                  color: 'var(--emerald)',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {view.meter_parity_pct.toFixed(1)}% Meter Parity
              </span>
            )}
          </div>
          {view.reason && <p className="text-sm font-semibold mt-1">{view.reason}</p>}
        </div>
        {view.death_at !== null && view.death_at !== undefined && (
          <button
            type="button"
            onClick={() => onShowTimeline(Math.max(0, view.death_at! - 15), view.death_at! + 8)}
            className="btn-3d btn-parchment px-3.5 py-2 text-xs"
          >
            <Crosshair className="w-3.5 h-3.5" /> Show your death
          </button>
        )}
      </section>

      {/* Move-Up Fix Plate */}
      {view.move_up && (
        <section
          className="paper-card p-5"
          style={{ background: 'rgba(35, 91, 61, 0.08)', borderColor: 'var(--forest)' }}
        >
          <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--forest)' }}>
            What Moves You Up
          </div>
          <div className="text-base font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
            {view.move_up[0]}
          </div>
          {view.move_up[1] && (
            <div className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--tx2)' }}>
              {view.move_up[1]}
            </div>
          )}
        </section>
      )}

      {/* Full 5-Player v1.3.0 Party Scorecards */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {cards.map((c) => {
          const isHealer = c.role.toLowerCase() === 'healer';
          const outMain = isHealer ? `${Math.round(c.hps || 0)} HPS` : `${Math.round(c.dps || 0)} DPS`;
          const outSub = isHealer ? `${fmtCompact(c.total_healing)} heal` : `${fmtCompact(c.total_damage)} dmg`;

          return (
            <div
              key={`${c.rank}-${c.name}`}
              className="paper-card p-5 space-y-3"
              title={c.breakdown}
              style={c.you ? { borderColor: 'var(--gold)', boxShadow: '0 4px 0 var(--gold-deep)' } : undefined}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                      #{c.rank}
                    </span>
                    <span className="font-extrabold text-lg" style={{ fontFamily: 'var(--font-display)' }}>
                      {c.name}
                    </span>
                    {c.you && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded font-bold uppercase"
                        style={{ background: 'rgba(224,152,0,.18)', color: 'var(--gold-deep)' }}
                      >
                        You
                      </span>
                    )}
                    {c.mvp && (
                      <span
                        className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase"
                        style={{ background: 'rgba(35,91,61,.16)', color: 'var(--forest)' }}
                      >
                        <Trophy className="w-2.5 h-2.5" /> Top Score
                      </span>
                    )}
                  </div>
                  <div className="text-xs mt-0.5 flex flex-wrap items-center gap-2" style={{ color: 'var(--mu)' }}>
                    <span>
                      {c.role}
                      {c.who ? ` · ${c.who}` : ''}
                    </span>
                    {onChangeRole && c.guid && (
                      <select
                        aria-label={`Role override for ${c.name}`}
                        defaultValue={c.role.toLowerCase()}
                        onChange={(e) =>
                          onChangeRole(c.guid!, e.target.value as 'auto' | 'tank' | 'healer' | 'dps')
                        }
                        className="px-2 py-0.5 rounded border text-[11px] font-bold cursor-pointer"
                        style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--tx)' }}
                        title="Override player role and re-grade run"
                      >
                        <option value="tank">Role: Tank</option>
                        <option value="healer">Role: Healer</option>
                        <option value="dps">Role: DPS</option>
                        <option value="auto">Role: Auto</option>
                      </select>
                    )}
                  </div>
                </div>

                {/* Beginner & Intermediate Grades */}
                <div className="text-right shrink-0">
                  <div className="flex items-baseline justify-end gap-1.5">
                    <span className="text-2xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
                      {c.grade}
                    </span>
                    <span className="text-sm font-extrabold" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                      {c.score.toFixed(1)}
                    </span>
                  </div>
                  {c.intermediate_grade && c.intermediate_grade !== '-' && (
                    <div className="text-[11px] font-bold" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                      Int: {c.intermediate_grade} ({(c.intermediate_score ?? 0).toFixed(1)})
                    </div>
                  )}
                </div>
              </div>

              {/* Combat Log Parity Numbers Strip */}
              <div
                className="grid grid-cols-4 gap-2 px-3 py-2 rounded-xl border text-center"
                style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', fontFamily: 'var(--font-mono)' }}
              >
                <div>
                  <div className="text-xs font-extrabold">{outMain}</div>
                  <div className="text-[10px]" style={{ color: 'var(--mu)' }}>{outSub}</div>
                </div>
                <div>
                  <div className="text-xs font-extrabold">{c.interrupts ?? 0}</div>
                  <div className="text-[10px]" style={{ color: 'var(--mu)' }}>Stops</div>
                </div>
                <div>
                  <div className="text-xs font-extrabold">{c.dispels ?? 0}</div>
                  <div className="text-[10px]" style={{ color: 'var(--mu)' }}>Dispels</div>
                </div>
                <div>
                  <div
                    className="text-xs font-extrabold"
                    style={{ color: (c.deaths ?? 0) > 0 ? 'var(--crimson)' : 'var(--emerald)' }}
                  >
                    {c.deaths ?? 0}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--mu)' }}>Deaths</div>
                </div>
              </div>

              {/* 5 Role Pillars */}
              {c.pillars && c.pillars.length > 0 && <PlayerPillarBars pillars={c.pillars} />}

              {/* Verified Strengths & HOW Coaching Habits */}
              {(c.plus.length > 0 || c.minus.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                  {c.plus.length > 0 && (
                    <div className="space-y-1">
                      {c.plus.slice(0, 2).map(([k, v], i) => (
                        <div key={i} className="leading-snug" style={{ color: 'var(--forest)' }}>
                          <strong>+ {k}</strong>
                          {v ? `: ${v}` : ''}
                        </div>
                      ))}
                    </div>
                  )}
                  {c.minus.length > 0 && (
                    <div className="space-y-1">
                      {c.minus.slice(0, 2).map(([k, v], i) => (
                        <div key={i} className="leading-snug" style={{ color: 'var(--coral)' }}>
                          <strong>− {k}</strong>
                          {v ? `: ${v}` : ''}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
