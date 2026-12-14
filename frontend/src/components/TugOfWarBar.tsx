import { Sun, Snowflake } from 'lucide-react';

interface Props {
  lightPct: number;
  subtitle?: string;
}

/** Slice 3F: Light vs. Frost Tug-of-War Mastery Bar (Paladin Gold vs. Helm-Masked Lich Frost). */
export function TugOfWarBar({ lightPct, subtitle }: Props) {
  const clamped = Math.max(5, Math.min(100, Math.round(lightPct)));
  const frostPct = 100 - clamped;

  return (
    <section
      aria-label="Light versus Frost mastery meter"
      className="paper-card px-4 py-3 grid grid-cols-[auto_1fr_auto] items-center gap-3.5"
    >
      <img
        src="/assets/mascot/paladin-cheer.webp"
        alt="Golden Paladin Arthas"
        className="w-13 h-13 object-contain select-none"
      />
      <div className="min-w-0">
        <div
          className="flex items-center justify-between gap-2 text-xs font-extrabold tracking-wide mb-1.5"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          <span className="inline-flex items-center gap-1" style={{ color: 'var(--gold)' }}>
            <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            LIGHT {clamped}%
          </span>
          {subtitle && (
            <span
              className="hidden md:inline text-xs font-bold truncate"
              style={{ fontFamily: 'var(--font-body)', color: 'var(--mu)' }}
            >
              {subtitle}
            </span>
          )}
          <span className="inline-flex items-center gap-1" style={{ color: 'var(--frost)' }}>
            FROST {frostPct}%
            <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </div>

        <div
          className="relative h-4 rounded-full overflow-hidden border-2"
          style={{
            borderColor: 'var(--border)',
            background: 'linear-gradient(90deg, #1E7EB0 0%, #38BDF8 100%)',
          }}
          role="progressbar"
          aria-valuenow={clamped}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full relative transition-all duration-500 ease-out"
            style={{
              width: `${clamped}%`,
              background: 'linear-gradient(90deg, #C48A1E 0%, #F2BE4B 100%)',
            }}
          >
            <div
              className="absolute -right-1 top-1/2 -translate-y-1/2 w-2.5 h-5 rounded-full bg-white"
              style={{ boxShadow: '0 0 10px #FFFFFF, 0 0 16px var(--gold-bright)' }}
            />
          </div>
        </div>
      </div>

      <img
        src="/assets/mascot/lich-peek.webp"
        alt="Helm-Masked Lich King Arthas"
        className="w-13 h-13 object-contain select-none"
      />
    </section>
  );
}
