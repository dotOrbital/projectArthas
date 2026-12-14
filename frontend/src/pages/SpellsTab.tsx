import { useState } from 'react';
import { Crosshair, Flame, Sparkles } from 'lucide-react';
import type { AbilityRow, SpellsPayload } from '../lib/types';

interface Props {
  data: SpellsPayload | null;
  loading?: boolean;
  onChangeParams: (opts: { guid?: string; scope?: 'all' | 'boss' | 'trash' }) => void;
  onShowSpellTimeline: (spell: string, start?: number, end?: number) => void;
}

type TableTab = 'damage' | 'healing' | 'buffs' | 'all';

function fmtNum(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e4) return `${(n / 1e3).toFixed(0)}K`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

export function SpellsTab({ data, loading, onChangeParams, onShowSpellTimeline }: Props) {
  const [tab, setTab] = useState<TableTab>('damage');

  if (loading && !data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        Loading spells breakdown…
      </section>
    );
  }
  if (!data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        Select a recorded run to inspect spells.
      </section>
    );
  }

  const { view } = data;
  const rows: AbilityRow[] =
    tab === 'damage'
      ? view.damage_rows
      : tab === 'healing'
        ? view.healing_rows
        : tab === 'buffs'
          ? view.buff_rows
          : view.all_rows;

  return (
    <div className="space-y-4">
      {/* Controls: Player + Scope */}
      <section className="paper-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold" style={{ color: 'var(--mu)' }}>Player</span>
          <select
            value={data.guid}
            onChange={(e) => onChangeParams({ guid: e.target.value, scope: data.scope })}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border"
            style={{ background: 'var(--bg)', borderColor: 'var(--ln)', color: 'var(--tx)' }}
          >
            {data.players.map((p) => (
              <option key={p.guid} value={p.guid}>{p.label}</option>
            ))}
          </select>
        </div>

        <div className="flex gap-1.5">
          {(['all', 'boss', 'trash'] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => onChangeParams({ guid: data.guid, scope: sc })}
              className={`btn-3d px-3 py-1.5 text-xs ${data.scope === sc ? 'btn-gold' : 'btn-parchment'}`}
            >
              {sc === 'all' ? 'Whole Run' : sc === 'boss' ? 'Bosses' : 'Trash'}
            </button>
          ))}
        </div>
      </section>

      {/* Hero DPS / HPS + Verdict */}
      <section className="paper-card p-5 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-5 items-center">
        <div className="flex items-baseline gap-4">
          <div>
            <span className="text-4xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
              {Math.round(view.healer ? view.hps : view.dps).toLocaleString()}
            </span>
            <span className="text-sm font-bold ml-1.5" style={{ color: 'var(--mu)' }}>
              {view.healer ? 'HPS' : 'DPS'}
            </span>
            <div className="text-xs mt-0.5" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
              {fmtNum(view.healer ? view.total_healing : view.total_damage)} total
            </div>
          </div>
        </div>
        <p className="text-sm font-semibold">{view.verdict}</p>
      </section>

      {/* Cooldown Fix Plate */}
      {view.fix && (
        <section
          className="paper-card p-5 flex flex-wrap items-center justify-between gap-4"
          style={{ background: 'rgba(35, 91, 61, 0.08)', borderColor: 'var(--forest)' }}
        >
          <div>
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4" style={{ color: 'var(--amber)' }} />
              <span className="text-base font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
                {view.fix[0]}
              </span>
              <span
                className="px-2 py-0.5 rounded-full text-xs font-extrabold"
                style={{ background: 'rgba(196, 48, 43, 0.14)', color: 'var(--crimson)', fontFamily: 'var(--font-mono)' }}
              >
                {view.fix[1]}
              </span>
            </div>
            <div className="text-xs mt-1" style={{ color: 'var(--mu)' }}>
              {view.fix[2]}
            </div>
          </div>
          {view.show && (
            <button
              type="button"
              onClick={() => onShowSpellTimeline(view.show![2], view.show![0], view.show![1])}
              className="btn-3d btn-parchment px-3.5 py-2 text-xs"
            >
              <Crosshair className="w-3.5 h-3.5" /> Show on timeline
            </button>
          )}
        </section>
      )}

      {/* Next Rows (Refusals & Runner-up CDs) */}
      {view.next_rows.length > 0 && (
        <section className="paper-card p-4 space-y-1.5">
          {view.next_rows.map(([title, val], i) => (
            <div key={i} className="flex items-center justify-between text-xs">
              <span className="font-semibold">{title}</span>
              <span className="font-bold" style={{ fontFamily: 'var(--font-mono)', color: 'var(--amber)' }}>
                {val}
              </span>
            </div>
          ))}
        </section>
      )}

      {/* Ability Tables */}
      <section className="paper-card p-4">
        <div className="flex flex-wrap gap-1.5 mb-4">
          {(
            [
              ['damage', `Damage (${view.damage_rows.length})`],
              ['healing', `Healing (${view.healing_rows.length})`],
              ['buffs', `Buffs & Utility (${view.buff_rows.length})`],
              ['all', `All (${view.all_rows.length})`],
            ] as [TableTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`btn-3d px-3 py-1.5 text-xs ${tab === id ? 'btn-gold' : 'btn-parchment'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--ln)', color: 'var(--mu)' }}>
                <th className="py-2 pr-3">Ability</th>
                <th className="py-2 pr-3 text-right">Casts</th>
                <th className="py-2 pr-3 text-right">Per Min</th>
                <th
                  className="py-2 pr-3 text-right"
                  title="Informational only. Multi-spell macros normally trigger refused casts and are never penalized."
                >
                  Refused
                </th>
                <th className="py-2 pr-3 text-right">Damage</th>
                <th className="py-2 pr-3 text-right">Share</th>
                <th className="py-2 pr-3 text-right">Crit</th>
                <th className="py-2 pr-3 text-right">Healing</th>
                <th className="py-2 text-right">Highlight</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name} className="border-b last:border-b-0 hover:bg-black/5" style={{ borderColor: 'var(--ln)' }}>
                  <td className="py-2 pr-3">
                    <div className="font-bold">{r.name}</div>
                    {r.note && <div className="text-[11px]" style={{ color: 'var(--mu)' }}>{r.note}</div>}
                    {r.evidence.map((ev, idx) => (
                      <div key={idx} className="text-[11px]" style={{ color: 'var(--mu)' }}>{ev}</div>
                    ))}
                  </td>
                  <td className="py-2 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)' }}>
                    {r.auto !== null ? `${r.auto.toLocaleString()} auto` : r.casts || '–'}
                  </td>
                  <td className="py-2 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                    {r.per_min !== null ? r.per_min.toFixed(1) : '–'}
                  </td>
                  <td
                    className="py-2 pr-3 text-right"
                    style={{
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--mu)',
                    }}
                  >
                    {r.refused > 0
                      ? `${r.refused}${r.refused_share !== null ? ` (${Math.round(r.refused_share * 100)}%)` : ''}`
                      : '–'}
                  </td>
                  <td className="py-2 pr-3 text-right font-bold" style={{ fontFamily: 'var(--font-mono)' }}>
                    {r.damage > 0 ? fmtNum(r.damage) : '–'}
                  </td>
                  <td className="py-2 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)' }}>
                    {r.share > 0 ? `${(r.share * 100).toFixed(1)}%` : '–'}
                  </td>
                  <td className="py-2 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                    {r.crit !== null ? `${Math.round(r.crit * 100)}%` : '–'}
                  </td>
                  <td className="py-2 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)', color: 'var(--forest)' }}>
                    {r.healing > 0 ? `${fmtNum(r.healing)} (${Math.round(r.overheal_share * 100)}% OH)` : '–'}
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => onShowSpellTimeline(r.name)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold underline cursor-pointer"
                      style={{ color: 'var(--frost)' }}
                    >
                      <Sparkles className="w-3 h-3" /> Timeline
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center" style={{ color: 'var(--mu)' }}>
                    No abilities logged in this category.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
