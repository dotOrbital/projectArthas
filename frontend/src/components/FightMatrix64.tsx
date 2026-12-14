import { useMemo, useState } from 'react';
import { AlertTriangle, Crosshair, Shield, Skull, Sparkles, Star } from 'lucide-react';
import type { FightCell, ReplayMoment } from '../lib/types';

interface Props {
  fights: FightCell[];
  threeMoments?: ReplayMoment[];
  onJumpTimeline?: (start: number, end: number) => void;
}

/** v1.3.0 3-Moment Replay Strip + Boss & Pull Quick-Lookup Panel. */
export function FightMatrix64({ fights, threeMoments = [], onJumpTimeline }: Props) {
  const bosses = useMemo(() => fights.filter((f) => f.boss), [fights]);
  const [filter, setFilter] = useState<'bosses' | 'all'>(() => (bosses.length > 0 ? 'bosses' : 'all'));

  const shownFights = filter === 'bosses' && bosses.length > 0 ? bosses : fights;

  return (
    <section className="paper-card p-5 flex flex-col gap-4 min-w-0" aria-label="Replay moments and encounters">
      {/* 1. v1.3.0 3-Moment Replay Strip */}
      {threeMoments.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
              3-Moment Replay Strip
            </h2>
            <span className="text-[11px] font-bold uppercase" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
              Key Turning Points
            </span>
          </div>

          <div className="space-y-2">
            {threeMoments.slice(0, 3).map((m, idx) => {
              const tag = m.kind || m.label || (idx === 0 ? 'Signature Play' : idx === 1 ? 'Costliest Leak' : 'Clutch Window');
              const isLeak = tag.toLowerCase().includes('leak') || tag.toLowerCase().includes('cost');
              const isClutch = tag.toLowerCase().includes('clutch') || tag.toLowerCase().includes('carry');
              const accent = isLeak ? 'var(--coral)' : isClutch ? 'var(--frost)' : 'var(--gold)';
              const Icon = isLeak ? AlertTriangle : isClutch ? Shield : Sparkles;
              const heading = m.title || tag;
              const body = m.summary || m.detail || m.description || '';
              const stamp = m.timestamp || m.time || (m.pull !== undefined ? `Pull #${m.pull}` : '');

              return (
                <div
                  key={idx}
                  className="p-3 rounded-xl border space-y-1"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider"
                      style={{ color: accent, fontFamily: 'var(--font-mono)' }}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      {tag}
                    </span>
                    {stamp && (
                      <span className="text-[11px] font-bold" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                        {stamp}
                      </span>
                    )}
                  </div>
                  {heading && heading !== tag && <div className="text-xs font-extrabold">{heading}</div>}
                  {body && (
                    <div className="text-xs leading-snug" style={{ color: 'var(--tx2)' }}>
                      {body}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Boss & Fight Quick-Jump Lookup */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
            Encounters &amp; Pulls
          </h3>
          <div className="inline-flex gap-1.5">
            {bosses.length > 0 && (
              <button
                type="button"
                onClick={() => setFilter('bosses')}
                className={`btn-3d px-2.5 py-1 text-xs ${filter === 'bosses' ? 'btn-gold' : 'btn-parchment'}`}
              >
                <Star className="w-3 h-3 fill-current" />
                Bosses ({bosses.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`btn-3d px-2.5 py-1 text-xs ${filter === 'all' || bosses.length === 0 ? 'btn-gold' : 'btn-parchment'}`}
            >
              All ({fights.length})
            </button>
          </div>
        </div>

        <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
          {shownFights.length === 0 ? (
            <div className="text-xs py-4 text-center" style={{ color: 'var(--mu)' }}>
              No encounters detected on this run.
            </div>
          ) : (
            shownFights.map((f) => {
              const durS = f.duration !== undefined && f.duration > 0 ? Math.round(f.duration) : Math.max(0, Math.round(f.end - f.start));
              return (
                <button
                  key={f.index}
                  type="button"
                  onClick={() => onJumpTimeline?.(Math.max(0, f.start - 4), f.end + 4)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition hover:brightness-95 cursor-pointer"
                  style={{
                    background: f.boss ? 'var(--gold-bg)' : 'var(--surface-2)',
                    borderColor: f.boss ? 'var(--gold)' : 'var(--border)',
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-bold shrink-0" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                      {f.at}
                    </span>
                    {f.boss && <Star className="w-3.5 h-3.5 fill-current shrink-0" style={{ color: 'var(--gold)' }} />}
                    <span className="font-extrabold truncate">{f.label}</span>
                    {f.boss && f.killed !== null && f.killed !== undefined && (
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase shrink-0"
                        style={{
                          background: f.killed ? 'rgba(35, 107, 66, 0.14)' : 'rgba(179, 43, 43, 0.16)',
                          color: f.killed ? 'var(--emerald)' : 'var(--crimson)',
                        }}
                      >
                        {f.killed ? 'Kill' : 'Wipe'}
                      </span>
                    )}
                    {f.died && <Skull className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--crimson)' }} />}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px]" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                      {durS}s
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold" style={{ color: 'var(--frost)' }}>
                      <Crosshair className="w-3 h-3" /> Timeline
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
