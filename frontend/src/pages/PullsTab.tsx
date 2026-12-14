import { AlertTriangle, Clock, Crosshair, Skull } from 'lucide-react';
import type { PullsPayload } from '../lib/types';

interface Props {
  data: PullsPayload | null;
  loading?: boolean;
  onShowTimeline: (start: number, end: number) => void;
}

export function PullsTab({ data, loading, onShowTimeline }: Props) {
  if (loading && !data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        Loading pulls analysis…
      </section>
    );
  }
  if (!data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        Select a recorded run to inspect its pulls.
      </section>
    );
  }

  const { view, fix_plate, safety, slide_note } = data;
  const [fixTitle, fixPrice, fixCaption, fixAdvice] = fix_plate;

  return (
    <div className="space-y-4">
      {/* Hero + Verdict */}
      <section className="paper-card p-5 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-5 items-center">
        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
            {view.total}
          </span>
          <span className="text-sm font-bold" style={{ color: 'var(--mu)' }}>
            pulls
          </span>
        </div>
        <p className="text-sm font-semibold">{view.verdict}</p>
      </section>

      {/* Risky Pull Fix Plate */}
      <section
        className="paper-card p-5 flex flex-wrap items-center justify-between gap-4"
        style={{
          background: view.fix ? 'rgba(35, 91, 61, 0.08)' : undefined,
          borderColor: view.fix ? 'var(--forest)' : undefined,
        }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" style={{ color: view.fix ? 'var(--amber)' : 'var(--forest)' }} />
            <span className="text-base font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
              {fixTitle}
            </span>
            {fixPrice && (
              <span
                className="px-2 py-0.5 rounded-full text-xs font-extrabold"
                style={{ background: 'rgba(196, 48, 43, 0.14)', color: 'var(--crimson)', fontFamily: 'var(--font-mono)' }}
              >
                {fixPrice}
              </span>
            )}
          </div>
          {fixCaption && <div className="text-xs" style={{ color: 'var(--mu)' }}>{fixCaption}</div>}
          {fixAdvice && <div className="text-xs font-semibold">{fixAdvice}</div>}
        </div>
        {view.fix && (
          <button
            type="button"
            onClick={() => onShowTimeline(Math.max(0, view.fix!.start - 4), view.fix!.end + 4)}
            className="btn-3d btn-parchment px-3.5 py-2 text-xs"
          >
            <Crosshair className="w-3.5 h-3.5" /> Show this pull
          </button>
        )}
      </section>

      {/* Pull Safety 4 Figures */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {safety.map(([num, cap, sub], i) => (
          <div key={i} className="paper-card p-4">
            <div className="text-2xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
              {num}
            </div>
            <div className="text-xs font-bold mt-0.5">{cap}</div>
            {sub && (
              <div className="text-[11px] mt-1" style={{ color: 'var(--mu)' }}>
                {sub}
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Mana Slide + Pullers + Breaks */}
      {(slide_note || view.pullers.length > 0 || view.breaks.length > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {slide_note && (
            <div className="paper-card p-4">
              <div className="text-xs font-extrabold uppercase tracking-wider mb-1" style={{ color: 'var(--frost)' }}>
                Mana Slide
              </div>
              <p className="text-xs">{slide_note}</p>
            </div>
          )}
          {view.pullers.length > 0 && (
            <div className="paper-card p-4">
              <div className="text-xs font-extrabold uppercase tracking-wider mb-1.5" style={{ color: 'var(--mu)' }}>
                Who Pulled
              </div>
              <div className="space-y-1 text-xs">
                {view.pullers.slice(0, 5).map(([who, cnt], i) => (
                  <div key={i} className="flex justify-between">
                    <span className="font-semibold">{who || 'Unknown'}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>{cnt}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {view.breaks.length > 0 && (
            <div className="paper-card p-4">
              <div className="text-xs font-extrabold uppercase tracking-wider mb-1.5" style={{ color: 'var(--mu)' }}>
                Breaks (5+ min)
              </div>
              <div className="space-y-1 text-xs">
                {view.breaks.map(([from, to, mins], i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" style={{ color: 'var(--mu)' }} /> {from} → {to}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>{mins} min</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Full Pulls Table */}
      <section className="paper-card p-4 overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b text-left" style={{ borderColor: 'var(--ln)', color: 'var(--mu)' }}>
              <th className="py-2 pr-3">#</th>
              <th className="py-2 pr-3">At</th>
              <th className="py-2 pr-3">Pull</th>
              <th className="py-2 pr-3">Pulled By</th>
              <th className="py-2 pr-3 text-right">Mobs</th>
              <th className="py-2 pr-3 text-right">Length</th>
              <th className="py-2 pr-3 text-right">Gap</th>
              <th className="py-2 pr-3 text-right">HP In</th>
              <th className="py-2 pr-3 text-right">Mana In</th>
              <th className="py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map((r) => (
              <tr
                key={r.n}
                className="border-b last:border-b-0 hover:bg-black/5"
                style={{ borderColor: 'var(--ln)' }}
              >
                <td className="py-2 pr-3" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>{r.n}</td>
                <td className="py-2 pr-3" style={{ fontFamily: 'var(--font-mono)' }}>{r.at}</td>
                <td className="py-2 pr-3">
                  <div className="flex items-center gap-1.5 font-semibold">
                    {r.boss && <span style={{ color: '#8b5cf6' }}>★</span>}
                    <span>{r.label}</span>
                    {r.extra_packs > 0 && (
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                        style={{ background: 'rgba(224, 152, 0, 0.16)', color: 'var(--amber)' }}
                      >
                        +{r.extra_packs} pack
                      </span>
                    )}
                    {r.died.length > 0 && (
                      <span
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold"
                        style={{ background: 'rgba(196, 48, 43, 0.14)', color: 'var(--crimson)' }}
                      >
                        <Skull className="w-2.5 h-2.5" /> {r.died.join(', ')}
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2 pr-3" style={{ color: r.you_pulled ? 'var(--amber)' : 'var(--mu)' }}>
                  {r.pulled_by || '–'}{r.you_pulled ? ' (you)' : ''}
                </td>
                <td className="py-2 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)' }}>{r.mobs}</td>
                <td className="py-2 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)' }}>{r.length_s}s</td>
                <td className="py-2 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                  {r.gap_before_s !== null ? `${r.gap_before_s}s` : '–'}
                </td>
                <td
                  className="py-2 pr-3 text-right font-bold"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    color: r.hp !== null && r.hp < 0.5 ? 'var(--crimson)' : 'var(--tx)',
                  }}
                >
                  {r.hp !== null ? `${Math.round(r.hp * 100)}%` : '–'}
                </td>
                <td
                  className="py-2 pr-3 text-right font-bold"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    color: r.mana !== null && r.mana < 0.5 ? 'var(--frost)' : 'var(--tx)',
                  }}
                >
                  {r.mana !== null ? `${Math.round(r.mana * 100)}%` : '–'}
                </td>
                <td className="py-2 text-right">
                  <button
                    type="button"
                    onClick={() => onShowTimeline(Math.max(0, r.start - 3), r.end + 3)}
                    className="text-[11px] font-bold underline cursor-pointer"
                    style={{ color: 'var(--frost)' }}
                  >
                    Timeline
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
