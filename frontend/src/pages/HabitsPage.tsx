import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Flame, TrendingUp, Wrench } from 'lucide-react';
import { api } from '../lib/api';
import type { HabitsPayload } from '../lib/types';

interface Props {
  onOpenFights: () => void;
}

export function HabitsPage({ onOpenFights }: Props) {
  const [data, setData] = useState<HabitsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.habits()
      .then((res) => { if (alive) setData(res); })
      .catch(() => { if (alive) setData(null); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  if (loading && !data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        Loading habits…
      </section>
    );
  }

  const h = data?.habits;
  if (!h) {
    return (
      <section className="paper-card p-6 space-y-2">
        <h1 className="text-2xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>Habits</h1>
        <p className="text-sm" style={{ color: 'var(--mu)' }}>
          Fights appear here once you have some in your combat log.
        </p>
      </section>
    );
  }

  const trendPts = h.trend;
  const maxI = Math.max(1, trendPts.length - 1);
  const poly = trendPts
    .map((v, i) => `${((i / maxI) * 96 + 2).toFixed(1)},${(92 - (Math.max(0, Math.min(100, v)) / 100) * 84).toFixed(1)}`)
    .join(' ');

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
            {h.title}
          </h1>
          {h.meta && (
            <div className="text-xs font-semibold mt-1" style={{ color: 'var(--mu)' }}>
              {h.meta}
            </div>
          )}
        </div>
        <button type="button" onClick={onOpenFights} className="btn-3d btn-parchment px-3.5 py-2 text-xs">
          Open Fights <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </header>

      {/* Hero Efficiency + Verdict */}
      <section className="paper-card p-6 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 items-center">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-5xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
              {h.recent !== null ? `${Math.round(h.recent)}%` : '–'}
            </span>
            {h.chip && (
              <span
                className="px-2.5 py-0.5 rounded-full text-xs font-extrabold"
                style={{
                  background: h.chip.startsWith('+') ? 'rgba(35,91,61,.16)' : 'rgba(196,48,43,.14)',
                  color: h.chip.startsWith('+') ? 'var(--forest)' : 'var(--crimson)',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                {h.chip}
              </span>
            )}
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--mu)' }}>{h.caption}</div>
        </div>
        <p className="text-sm font-semibold">{h.verdict}</p>
      </section>

      {/* Top Habit Fix Plate */}
      {h.fix && (
        <section
          className="paper-card p-5"
          style={{ background: 'rgba(35, 91, 61, 0.08)', borderColor: 'var(--forest)' }}
        >
          <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--forest)' }}>
            Top Habit To Fix
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-lg font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
              {h.fix[0]}
            </span>
            {h.fix[1] && (
              <span
                className="px-2.5 py-0.5 rounded-full text-xs font-extrabold"
                style={{ background: 'rgba(196,48,43,.14)', color: 'var(--crimson)', fontFamily: 'var(--font-mono)' }}
              >
                {h.fix[1]}
              </span>
            )}
          </div>
          {h.fix[2] && <div className="text-xs mt-1" style={{ color: 'var(--mu)' }}>{h.fix[2]}</div>}
        </section>
      )}

      {/* Sitting Figures */}
      {h.figures.length > 0 && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {h.figures.map(([val, label]) => (
            <div key={label} className="paper-card p-4">
              <div className="text-xl font-extrabold" style={{ fontFamily: 'var(--font-mono)' }}>{val}</div>
              <div className="text-[11px] font-bold mt-0.5" style={{ color: 'var(--mu)' }}>{label}</div>
            </div>
          ))}
        </section>
      )}

      {/* Efficiency Trend Chart (non-distorted strokes & HTML level badges) */}
      {trendPts.length >= 2 && (
        <section className="paper-card p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--mu)' }}>
              <TrendingUp className="w-3.5 h-3.5" /> Efficiency Trend ({trendPts.length} fights)
            </h3>
            <span className="text-[11px]" style={{ color: 'var(--mu)' }}>90% target dashed · newest on right</span>
          </div>
          <div className="relative w-full h-36">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
              {/* 90% target line */}
              <line
                x1="2"
                y1={92 - 0.9 * 84}
                x2="98"
                y2={92 - 0.9 * 84}
                stroke="var(--forest)"
                strokeDasharray="6 6"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
              {/* Split marker */}
              {h.split_at !== null && (
                <line
                  x1={(h.split_at / maxI) * 96 + 2}
                  y1="6"
                  x2={(h.split_at / maxI) * 96 + 2}
                  y2="94"
                  stroke="var(--amber)"
                  strokeDasharray="4 4"
                  strokeWidth="1.4"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {/* Level-up vertical lines (non-scaling stroke) */}
              {h.levels.map(([idx]) => (
                <line
                  key={`lvl-line-${idx}`}
                  x1={(idx / maxI) * 96 + 2}
                  y1="10"
                  x2={(idx / maxI) * 96 + 2}
                  y2="92"
                  stroke="var(--gold)"
                  strokeWidth="1.4"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <polyline
                fill="none"
                stroke="var(--frost)"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                points={poly}
              />
            </svg>

            {/* Crisp unstretched HTML level badges */}
            {h.levels.map(([idx, lvl]) => {
              const xPct = Math.min(94, Math.max(2, (idx / maxI) * 96 + 2));
              return (
                <span
                  key={`lvl-badge-${idx}`}
                  className="absolute top-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold pointer-events-none border"
                  style={{
                    left: `${xPct}%`,
                    transform: 'translateX(4px)',
                    background: 'var(--gold-bg)',
                    borderColor: 'var(--gold)',
                    color: 'var(--gold-deep)',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  L{lvl}
                </span>
              );
            })}
          </div>
        </section>
      )}

      {/* Fix / Build / Keep Groups */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {h.groups.map(([groupName, items]) => {
          const Icon = groupName === 'Fix' ? Flame : groupName === 'Build' ? Wrench : CheckCircle2;
          const color = groupName === 'Fix' ? 'var(--crimson)' : groupName === 'Build' ? 'var(--amber)' : 'var(--forest)';
          return (
            <div key={groupName} className="paper-card p-4 space-y-3">
              <h3 className="text-sm font-extrabold flex items-center gap-1.5" style={{ color }}>
                <Icon className="w-4 h-4" /> {groupName}
              </h3>
              <div className="space-y-2.5">
                {items.map(([title, detail, isPlate], idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl border text-xs"
                    style={{
                      borderColor: isPlate ? color : 'var(--ln)',
                      background: 'var(--bg)',
                    }}
                  >
                    <div className="font-bold">{title}</div>
                    <div className="mt-0.5" style={{ color: 'var(--mu)' }}>{detail}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
