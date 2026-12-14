import { CheckCircle2, ShieldCheck } from 'lucide-react';
import type { LostItem, MeasureItem } from '../lib/types';

interface Props {
  measures: MeasureItem[];
  lost: LostItem[];
  earned: number;
  strengths?: string[];
  meterParityPct?: number;
  sanityOk?: boolean;
}

const INK_COLOR: Record<string, string> = {
  'm-dmg': 'var(--emerald)',
  'm-cd': 'var(--amber)',
  'm-rot': 'var(--gold)',
  'm-pace': 'var(--frost)',
  'm-surv': 'var(--coral)',
  'm-upk': 'var(--gold-bright)',
  'm-cast': 'var(--frost)',
  'm-act': 'var(--emerald)',
};

/** Role-dynamic v1.3.0 Pillar Bars (85 target), Points Loss Bar, Meter Parity badge, and Verified Strengths. */
export function EffectivenessBullets({
  measures,
  lost,
  earned,
  strengths = [],
  meterParityPct,
  sanityOk,
}: Props) {
  const totalLost = lost.reduce((acc, item) => acc + item.points, 0) || 1;

  return (
    <section className="paper-card p-5 flex flex-col gap-4 min-w-0" aria-label="Role pillars breakdown">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-lg font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
            Role Pillars
          </h2>
          {meterParityPct !== undefined && meterParityPct > 0 && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold border"
              style={{
                background: sanityOk !== false ? 'rgba(35, 107, 66, 0.12)' : 'rgba(201, 122, 16, 0.14)',
                borderColor: sanityOk !== false ? 'var(--emerald)' : 'var(--amber)',
                color: sanityOk !== false ? 'var(--emerald)' : 'var(--amber)',
                fontFamily: 'var(--font-mono)',
              }}
              title="14-point Sanity Gate & combat-log damage/healing meter parity"
            >
              <ShieldCheck className="w-3 h-3" />
              {meterParityPct.toFixed(0)}% Parity
            </span>
          )}
        </div>
        <span className="text-xs font-extrabold" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
          85 TARGET · RAW {earned} / 100
        </span>
      </div>

      <div className="flex flex-col gap-3.5">
        {measures.map((m) => {
          const pct = m.score === null ? 0 : Math.max(0, Math.min(100, Math.round(m.score)));
          const color = m.on_target ? 'var(--emerald)' : INK_COLOR[m.ink] || 'var(--gold)';
          return (
            <div key={m.name} className="grid grid-cols-[minmax(140px,195px)_1fr_44px] items-center gap-x-3 gap-y-0.5">
              <div className="font-bold text-xs sm:text-sm truncate" title={m.name}>
                {m.name}
              </div>
              <div className="relative h-3 rounded-full" style={{ background: 'var(--track)' }}>
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${pct}%`, background: color }}
                />
                <div
                  aria-label="85 target"
                  className="absolute -top-1 -bottom-1 left-[85%] w-0.5 border-l-2 border-dashed"
                  style={{ borderColor: 'var(--tx)', opacity: 0.65 }}
                />
              </div>
              <div
                className="text-right font-extrabold text-sm sm:text-base"
                style={{ fontFamily: 'var(--font-mono)', color }}
              >
                {m.score === null ? '–' : pct}
              </div>
              <div className="col-start-2 col-span-2 text-xs truncate" style={{ color: 'var(--mu)' }}>
                {m.reason}
              </div>
            </div>
          );
        })}
      </div>

      {lost.length > 0 && (
        <div className="pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center justify-between text-xs font-bold mb-2" style={{ color: 'var(--mu)' }}>
            <span>Where {Math.max(0, 100 - earned)} lost points went</span>
            <span style={{ fontFamily: 'var(--font-mono)' }}>−{totalLost.toFixed(1)} pts</span>
          </div>
          <div className="flex gap-1 h-3 rounded-full overflow-hidden" style={{ background: 'var(--track)' }}>
            {lost.map((item) => (
              <div
                key={item.name}
                title={`${item.name}: −${item.points.toFixed(1)} pts`}
                style={{
                  width: `${Math.max(3, (item.points / totalLost) * 100)}%`,
                  background: INK_COLOR[item.ink] || 'var(--coral)',
                }}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-3.5 gap-y-1 mt-2 text-xs font-semibold" style={{ color: 'var(--tx2)' }}>
            {lost.slice(0, 5).map((item) => (
              <span key={item.name} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-sm inline-block shrink-0"
                  style={{ background: INK_COLOR[item.ink] || 'var(--coral)' }}
                />
                {item.name} −{item.points.toFixed(1)}
              </span>
            ))}
          </div>
        </div>
      )}

      {strengths.length > 0 && (
        <div
          className="p-3.5 rounded-xl border space-y-2"
          style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          <div
            className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5"
            style={{ fontFamily: 'var(--font-mono)', color: 'var(--emerald)' }}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Verified Strengths
          </div>
          <div className="space-y-1.5 text-xs">
            {strengths.slice(0, 3).map((s, idx) => (
              <div key={idx} className="leading-snug" style={{ color: 'var(--tx)' }}>
                {s}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
