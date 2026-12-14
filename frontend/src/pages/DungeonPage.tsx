import { useState } from 'react';
import { Award, Crosshair, History, Skull, Trophy } from 'lucide-react';
import type { DungeonPayload } from '../lib/types';

interface Props {
  data: DungeonPayload | null;
  loading?: boolean;
  onOpenRun: (runId: string) => void;
  onShowBossTimeline: (runId: string, start: number, end: number) => void;
}

type DungeonTab = 'history' | 'bosses' | 'records';

function fmtDur(sec: number | null): string {
  if (sec === null) return '–';
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function fmtDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

function Sparkline({ vals, color = 'var(--forest)' }: { vals: (number | null)[]; color?: string }) {
  const pts = vals
    .map((v, i) => (v === null ? null : { i, v }))
    .filter((x): x is { i: number; v: number } => x !== null);
  if (pts.length === 0) return <span className="text-[11px]" style={{ color: 'var(--mu)' }}>–</span>;
  const maxI = Math.max(1, vals.length - 1);
  const poly = pts.map((p) => `${(p.i / maxI) * 96 + 2},${30 - (Math.max(0, Math.min(100, p.v)) / 100) * 26}`).join(' ');
  return (
    <svg viewBox="0 0 100 32" className="w-24 h-7">
      <line x1="2" y1="6.6" x2="98" y2="6.6" stroke="var(--ln)" strokeDasharray="2 2" strokeWidth="0.8" />
      {pts.length >= 2 && <polyline fill="none" stroke={color} strokeWidth="2" points={poly} />}
      {pts.map((p) => (
        <circle
          key={p.i}
          cx={(p.i / maxI) * 96 + 2}
          cy={30 - (Math.max(0, Math.min(100, p.v)) / 100) * 26}
          r="2.4"
          fill={color}
        />
      ))}
    </svg>
  );
}

export function DungeonPage({ data, loading, onOpenRun, onShowBossTimeline }: Props) {
  const [tab, setTab] = useState<DungeonTab>('history');

  if (loading && !data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        Loading dungeon overview…
      </section>
    );
  }
  if (!data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        Pick a dungeon or raid from the sidebar to view its History, Bosses, and Records.
      </section>
    );
  }

  const { history, bosses, records } = data;
  const hv = history.view;

  return (
    <div className="space-y-5">
      {/* Header + Sub-tabs */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
            {data.zone}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--mu)' }}>{data.meta}</span>
            {data.trend_note && (
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                style={{ background: 'var(--frost-bg)', color: 'var(--frost)', fontFamily: 'var(--font-mono)' }}
              >
                {data.trend_note}
              </span>
            )}
          </div>
        </div>

        <div className="flex gap-2">
          {(
            [
              ['history', 'History', History],
              ['bosses', 'Bosses', Skull],
              ['records', 'Records', Trophy],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`btn-3d px-3.5 py-2 text-xs ${tab === id ? 'btn-gold' : 'btn-parchment'}`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
      </header>

      {/* TAB 1: HISTORY */}
      {tab === 'history' && (
        <div className="space-y-4">
          <section
            className="paper-card p-5"
            style={{ background: 'rgba(35, 91, 61, 0.08)', borderColor: 'var(--forest)' }}
          >
            <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--forest)' }}>
              Recurring Fix
            </div>
            <div className="text-base font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
              {history.plate[0]}
            </div>
            {history.plate[1] && (
              <div className="text-xs mt-1" style={{ color: 'var(--mu)' }}>
                {history.plate[1]}
              </div>
            )}
          </section>

          {/* Measure Sparklines */}
          {Object.keys(hv.series).length > 0 && (
            <section className="paper-card p-5">
              <h3 className="text-sm font-extrabold uppercase tracking-wider mb-3" style={{ color: 'var(--mu)' }}>
                Measures Across Visits
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {Object.entries(hv.series).map(([name, vals]) => {
                  const lastVal = [...vals].reverse().find((v) => v !== null);
                  return (
                    <div
                      key={name}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                      style={{ borderColor: 'var(--ln)', background: 'var(--bg)' }}
                    >
                      <div>
                        <div className="text-xs font-bold">{name}</div>
                        <div className="text-[11px]" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                          Last: {lastVal !== undefined && lastVal !== null ? Math.round(lastVal) : '–'}
                        </div>
                      </div>
                      <Sparkline vals={vals} />
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Visits Table */}
          <section className="paper-card p-4 overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b text-left" style={{ borderColor: 'var(--ln)', color: 'var(--mu)' }}>
                  <th className="py-2 pr-3">When</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Bosses</th>
                  <th className="py-2 pr-3 text-right">Length</th>
                  <th className="py-2 pr-3 text-right">Combat</th>
                  <th className="py-2 pr-3 text-right">Deaths</th>
                  <th className="py-2 pr-3 text-right">Wipes</th>
                  <th className="py-2 text-right">Open</th>
                </tr>
              </thead>
              <tbody>
                {hv.visits.map((v) => (
                  <tr
                    key={v.run_id}
                    onClick={() => onOpenRun(v.run_id)}
                    className="border-b last:border-b-0 hover:bg-black/5 cursor-pointer"
                    style={{ borderColor: 'var(--ln)' }}
                  >
                    <td className="py-2.5 pr-3 font-semibold">
                      {fmtDate(v.when)}
                      {v.note && <span className="ml-2 text-[11px]" style={{ color: 'var(--mu)' }}>({v.note})</span>}
                    </td>
                    <td className="py-2.5 pr-3 font-extrabold" style={{ fontFamily: 'var(--font-mono)' }}>
                      {v.score !== null
                        ? `${Math.round(v.score)} ${v.grade}`
                        : v.card_score !== null
                          ? `${Math.round(v.card_score)} ${v.grade}`
                          : '–'}
                    </td>
                    <td className="py-2.5 pr-3">{v.bosses}</td>
                    <td className="py-2.5 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)' }}>{fmtDur(v.length)}</td>
                    <td className="py-2.5 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)' }}>{fmtDur(v.combat)}</td>
                    <td className="py-2.5 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)', color: v.deaths ? 'var(--crimson)' : 'var(--mu)' }}>
                      {v.deaths ?? '–'}
                    </td>
                    <td className="py-2.5 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)', color: v.wipes ? 'var(--amber)' : 'var(--mu)' }}>
                      {v.wipes ?? '–'}
                    </td>
                    <td className="py-2.5 text-right font-bold underline" style={{ color: 'var(--frost)' }}>
                      Debrief →
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* TAB 2: BOSSES */}
      {tab === 'bosses' && (
        <div className="space-y-4">
          <section className="paper-card p-5 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-5 items-center">
            <div>
              <div className="text-4xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
                {bosses.avg !== null ? Math.round(bosses.avg) : '–'}
              </div>
              {bosses.caption && <div className="text-xs mt-0.5" style={{ color: 'var(--mu)' }}>{bosses.caption}</div>}
            </div>
            <p className="text-sm font-semibold">{bosses.verdict}</p>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bosses.rows.map((b) => (
              <div key={b.name} className="paper-card p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-extrabold text-base" style={{ fontFamily: 'var(--font-display)' }}>
                      {b.name}
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: 'var(--mu)' }}>
                      {b.kill_s !== null ? `${Math.round(b.kill_s)}s kill` : b.killed ? 'Killed' : 'Not killed'}
                      {b.dps !== null ? ` · ${Math.round(b.dps)} DPS` : ''}
                      {b.best ? ` · Best ${Math.round(b.best[0])} (${b.best[1]})` : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
                      {b.today !== null ? `${Math.round(b.today)} ${b.grade}` : '–'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <Sparkline vals={b.history} color="var(--gold-deep)" />
                  {b.fight && bosses.last_run_id && (
                    <button
                      type="button"
                      onClick={() => onShowBossTimeline(bosses.last_run_id!, b.fight![0] - 4, b.fight![1] + 4)}
                      className="btn-3d btn-parchment px-3 py-1.5 text-xs"
                    >
                      <Crosshair className="w-3.5 h-3.5" /> Show the fight
                    </button>
                  )}
                </div>

                {b.lost.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {b.lost.slice(0, 3).map(([cat, pts]) => (
                      <span
                        key={cat}
                        className="px-2 py-0.5 rounded-full font-bold"
                        style={{ background: 'rgba(196,48,43,.12)', color: 'var(--crimson)', fontFamily: 'var(--font-mono)' }}
                      >
                        −{pts.toFixed(1)} {cat}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </section>
        </div>
      )}

      {/* TAB 3: RECORDS */}
      {tab === 'records' && (
        <div className="space-y-4">
          <section className="paper-card p-5 space-y-2">
            <p className="text-sm font-semibold">{records.verdict}</p>
            <div
              className="p-3.5 rounded-xl border text-xs"
              style={{ borderColor: 'var(--gold)', background: 'rgba(224,152,0,.09)' }}
            >
              <div className="font-extrabold">{records.plate[0]}</div>
              {records.plate[1] && <div className="mt-0.5" style={{ color: 'var(--mu)' }}>{records.plate[1]}</div>}
            </div>
          </section>

          <section className="paper-card p-4 overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b text-left" style={{ borderColor: 'var(--ln)', color: 'var(--mu)' }}>
                  <th className="py-2 pr-3">Record</th>
                  <th className="py-2 pr-3">Best</th>
                  <th className="py-2 pr-3">When</th>
                  <th className="py-2 pr-3">Last Visit</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {records.rows.map((r) => (
                  <tr key={r.name} className="border-b last:border-b-0" style={{ borderColor: 'var(--ln)' }}>
                    <td className="py-2.5 pr-3">
                      <div className="font-bold">{r.name}</div>
                      {r.note && <div className="text-[11px]" style={{ color: 'var(--mu)' }}>{r.note}</div>}
                    </td>
                    <td className="py-2.5 pr-3 font-extrabold" style={{ fontFamily: 'var(--font-mono)' }}>{r.value}</td>
                    <td className="py-2.5 pr-3" style={{ color: 'var(--mu)' }}>{r.when}</td>
                    <td className="py-2.5 pr-3" style={{ fontFamily: 'var(--font-mono)' }}>{r.today}</td>
                    <td className="py-2.5">
                      {r.new_today ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold"
                          style={{ background: 'rgba(224,152,0,.18)', color: 'var(--gold-deep)' }}
                        >
                          <Award className="w-3 h-3" /> {r.status}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--mu)' }}>{r.status}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  );
}
