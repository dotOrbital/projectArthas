import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Award, Coins, Shield, ShoppingBag, Sparkles, User } from 'lucide-react';
import { api } from '../lib/api';
import type { ProfilePayload, ProfileRow } from '../lib/types';

interface Props {
  onOpenHabits: () => void;
}

type ProfileTab = 'overview' | 'traits' | 'sheet' | 'upgrades' | 'trade';

const RARITY_COLOR: Record<string, string> = {
  'q-uncommon': '#16A34A',
  'q-rare': '#2563EB',
  'q-epic': '#9333EA',
  'q-legendary': '#EA580C',
  mu: 'var(--mu)',
  tx: 'var(--tx)',
};

function RowList({ title, rows, subHeader }: { title: string; rows: ProfileRow[]; subHeader?: string }) {
  if (!rows.length) return null;
  return (
    <section className="paper-card p-5 space-y-3">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-extrabold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>
          {title}
        </h3>
        {subHeader && <span className="text-[11px]" style={{ color: 'var(--mu)' }}>{subHeader}</span>}
      </div>
      <div className="space-y-2.5">
        {rows.map((r, i) => (
          <div key={`${r.name}-${i}`} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold truncate">{r.name}</span>
                {r.casts && (
                  <span className="text-[11px]" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                    {r.casts}
                  </span>
                )}
                {r.mark && (
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                    style={{ background: 'rgba(224,152,0,.18)', color: 'var(--gold-deep)' }}
                  >
                    {r.mark}
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-1.5 shrink-0">
                <span className="font-extrabold" style={{ fontFamily: 'var(--font-mono)' }}>
                  {r.value}{r.unit}
                </span>
                {r.grade && r.grade !== '–' && (
                  <span className="text-[11px] font-bold" style={{ color: 'var(--forest)' }}>
                    ({r.grade} {r.letter})
                  </span>
                )}
                {r.chip && (
                  <span className="text-[10px] font-bold" style={{ color: 'var(--frost)' }}>
                    {r.chip}
                  </span>
                )}
              </div>
            </div>
            {r.bar !== null && (
              <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--ln)' }}>
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.max(3, Math.min(100, r.bar * 100))}%`, background: 'var(--frost)' }}
                />
              </div>
            )}
            {r.note && <div className="text-[11px]" style={{ color: 'var(--mu)' }}>{r.note}</div>}
          </div>
        ))}
      </div>
    </section>
  );
}

export function ProfilePage({ onOpenHabits }: Props) {
  const [data, setData] = useState<ProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<ProfileTab>('overview');
  const [showAllSpells, setShowAllSpells] = useState(false);
  const [goldCap, setGoldCap] = useState<number | null>(null);
  const [timesCap, setTimesCap] = useState<number | null>(null);

  const load = useCallback(async (opts?: { gold?: number; times?: number }) => {
    setLoading(true);
    try {
      const res = await api.profile(opts);
      setData(res);
      if (res.profile?.upgrades && opts === undefined) {
        setGoldCap(res.profile.upgrades.gold);
        setTimesCap(res.profile.upgrades.times);
      }
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) {
    return (
      <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
        Loading character profile…
      </section>
    );
  }

  const p = data?.profile;
  if (!p) {
    return (
      <section className="paper-card p-6 space-y-2">
        <h1 className="text-2xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>Profile</h1>
        <p className="text-sm" style={{ color: 'var(--mu)' }}>
          Fight in-game or import your combat logs in Settings to build your character profile.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Sub-tabs */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
            {p.title}
          </h1>
          {p.meta && <div className="text-xs font-semibold mt-1" style={{ color: 'var(--mu)' }}>{p.meta}</div>}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['overview', 'Overview', Shield],
              ['traits', p.traits_title, Sparkles],
              ['sheet', 'Character Sheet', User],
              ['upgrades', 'Upgrades', ShoppingBag],
              ['trade', 'Trade', Coins],
            ] as [ProfileTab, string, typeof Shield][]
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`btn-3d px-3 py-1.5 text-xs ${tab === id ? 'btn-gold' : 'btn-parchment'}`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
      </header>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-4">
          {p.need ? (
            <section className="paper-card p-6 space-y-2">
              <h2 className="text-xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>{p.need}</h2>
              <p className="text-sm" style={{ color: 'var(--mu)' }}>{p.need_line}</p>
            </section>
          ) : (
            <>
              {/* Crest & Hero */}
              <section className="paper-card p-6 space-y-4">
                {p.crest && (
                  <div className="space-y-1 border-b pb-4" style={{ borderColor: 'var(--ln)' }}>
                    <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>
                      {p.crest.who}
                    </div>
                    <h2 className="text-2xl font-extrabold" style={{ fontFamily: 'var(--font-display)', color: 'var(--gold-deep)' }}>
                      {p.crest.title}
                    </h2>
                    {p.crest.second && <p className="text-sm font-semibold">{p.crest.second}</p>}
                    {p.crest.deeds.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {p.crest.deeds.map((d, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold"
                            style={{ background: 'rgba(224,152,0,.14)', color: 'var(--gold-deep)' }}
                          >
                            <Award className="w-3 h-3" /> {d}
                          </span>
                        ))}
                      </div>
                    )}
                    {p.outdated && <div className="text-xs pt-1" style={{ color: 'var(--amber)' }}>{p.outdated}</div>}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 items-center">
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-5xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
                        {p.hero}
                      </span>
                      <span className="text-lg font-bold" style={{ color: 'var(--mu)' }}>{p.hero_unit}</span>
                      {p.chip && (
                        <span
                          className="ml-2 px-2 py-0.5 rounded-full text-xs font-bold"
                          style={{ background: 'var(--frost-bg)', color: 'var(--frost)' }}
                        >
                          {p.chip}
                        </span>
                      )}
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: 'var(--mu)' }}>{p.caption}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">{p.label}</div>
                    {p.before && <div className="text-xs" style={{ color: 'var(--mu)' }}>{p.before}</div>}
                  </div>
                </div>
              </section>

              {/* Worth Changing / Going Well Plate */}
              {p.plate && (
                <section
                  className="paper-card p-5 flex flex-wrap items-center justify-between gap-4"
                  style={{ background: 'rgba(35, 91, 61, 0.08)', borderColor: 'var(--forest)' }}
                >
                  <div className="space-y-1">
                    <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--forest)' }}>
                      {p.plate.tab}
                    </div>
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span className="text-lg font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
                        {p.plate.title}
                      </span>
                      {p.plate.figure && (
                        <span className="text-sm font-extrabold" style={{ fontFamily: 'var(--font-mono)', color: 'var(--crimson)' }}>
                          {p.plate.figure}
                        </span>
                      )}
                    </div>
                    {p.plate.caption && <div className="text-xs" style={{ color: 'var(--mu)' }}>{p.plate.caption}</div>}
                    {p.plate.why && <div className="text-xs font-semibold">{p.plate.why}</div>}
                  </div>
                  <button type="button" onClick={onOpenHabits} className="btn-3d btn-parchment px-3.5 py-2 text-xs">
                    {p.plate.button} <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </section>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <RowList title="How You Fight" rows={p.card} />
                <div className="space-y-4">
                  <RowList title="Signature" rows={p.signature} subHeader={p.sig_header} />
                  <section className="paper-card p-4 space-y-2">
                    <div className="text-xs font-bold">Usual Opener: {p.opener}</div>
                    <div className="text-[11px]" style={{ color: 'var(--mu)' }}>{p.opener_note}</div>
                    {p.spells.length > 0 && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setShowAllSpells((v) => !v)}
                          className="text-xs font-bold underline cursor-pointer"
                          style={{ color: 'var(--frost)' }}
                        >
                          {showAllSpells ? 'Hide' : 'Show'} {p.spells_title}
                        </button>
                        {showAllSpells && (
                          <div className="mt-2 max-h-56 overflow-y-auto space-y-1 text-xs">
                            {p.spells.map(([nm, casts, sh], i) => (
                              <div key={i} className="flex justify-between py-0.5 border-b" style={{ borderColor: 'var(--ln)' }}>
                                <span className="font-semibold">{nm}</span>
                                <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>{casts} · {sh}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <RowList title="Role Mix" rows={p.roles} />
                <RowList title="Where You Fight" rows={p.places} />
                <RowList title="Hands" rows={p.hands} />
              </div>
            </>
          )}

          {/* Earlier 15-day slices */}
          {p.earlier.length > 0 && (
            <section className="paper-card p-5 space-y-3">
              <h3 className="text-sm font-extrabold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>
                {p.earlier_title}
              </h3>
              <div className="divide-y" style={{ borderColor: 'var(--ln)' }}>
                {p.earlier.map((e, i) => (
                  <div key={i} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold">{e.dates}</span>
                      <span className="mx-2">·</span>
                      <span className="font-semibold">{e.label}</span>
                      {e.stats && <div className="text-[11px]" style={{ color: 'var(--mu)' }}>{e.stats}</div>}
                    </div>
                    <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                      {e.role} · {e.deaths} deaths/hr · {e.cooldowns} CDs
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: ALL TRAITS */}
      {tab === 'traits' && (
        <div className="space-y-4">
          {p.traits.length === 0 ? (
            <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
              No scored traits yet. Play more fights to unlock your trait pinbook.
            </section>
          ) : (
            p.traits.map(([family, list]) => (
              <section key={family} className="paper-card p-5 space-y-3">
                <h3 className="text-sm font-extrabold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>
                  {family}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {list.map((tr) => (
                    <div
                      key={tr.key}
                      title={tr.tip}
                      className="p-3.5 rounded-xl border space-y-1.5"
                      style={{ borderColor: 'var(--ln)', background: 'var(--bg)' }}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-extrabold">{tr.name}</span>
                        <span className="text-sm font-extrabold" style={{ fontFamily: 'var(--font-mono)' }}>
                          {tr.value} {tr.unit}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--mu)' }}>
                        <span>{tr.line}</span>
                        {tr.tier && (
                          <span className="font-bold" style={{ color: 'var(--gold-deep)' }}>
                            {tr.tier}
                          </span>
                        )}
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--ln)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.max(4, Math.min(100, tr.bar * 100))}%`, background: 'var(--frost)' }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px]" style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}>
                        <span>{tr.ends[0]}</span>
                        <span>{tr.ends[1]}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      )}

      {/* TAB 3: CHARACTER SHEET */}
      {tab === 'sheet' && (
        <div className="space-y-4">
          {p.sheet.need && p.sheet.gear.length === 0 ? (
            <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>{p.sheet.need}</section>
          ) : (
            <>
              <section className="paper-card p-5 space-y-2">
                {p.sheet.taken && <div className="text-xs" style={{ color: 'var(--mu)' }}>{p.sheet.taken}</div>}
                {p.sheet.ladder && (
                  <>
                    <div className="flex items-baseline gap-3">
                      <span className="text-3xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
                        iLvl {p.sheet.ladder.mean}
                      </span>
                      <span className="text-xs font-semibold">{p.sheet.ladder.verdict}</span>
                    </div>
                    <div className="relative h-3 rounded-full mt-2" style={{ background: 'var(--ln)' }}>
                      <div
                        className="absolute top-0 bottom-0 w-1 rounded-full"
                        style={{ left: `${p.sheet.ladder.at * 100}%`, background: 'var(--gold-deep)' }}
                        title={`Average ${p.sheet.ladder.mean}`}
                      />
                    </div>
                  </>
                )}
                {p.sheet.wear && <div className="text-xs font-bold" style={{ color: 'var(--crimson)' }}>{p.sheet.wear}</div>}
                {p.sheet.partly && <div className="text-xs" style={{ color: 'var(--amber)' }}>{p.sheet.partly}</div>}
              </section>

              {/* Gear */}
              <section className="paper-card p-4 overflow-x-auto">
                <h3 className="text-xs font-extrabold uppercase tracking-wider mb-3" style={{ color: 'var(--mu)' }}>
                  Equipped Gear
                </h3>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b text-left" style={{ borderColor: 'var(--ln)', color: 'var(--mu)' }}>
                      <th className="py-1.5 pr-3">Slot</th>
                      <th className="py-1.5 pr-3">Item</th>
                      <th className="py-1.5 pr-3 text-right">Lvl</th>
                      <th className="py-1.5">Stats & Flags</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.sheet.gear.map((g, i) => (
                      <tr key={i} className="border-b last:border-b-0" style={{ borderColor: 'var(--ln)' }}>
                        <td className="py-2 pr-3 font-bold" style={{ color: 'var(--mu)' }}>{g.slot}</td>
                        <td className="py-2 pr-3 font-bold" style={{ color: RARITY_COLOR[g.ink] || 'var(--tx)' }}>
                          {g.empty ? '— empty —' : g.name}
                        </td>
                        <td className="py-2 pr-3 text-right" style={{ fontFamily: 'var(--font-mono)' }}>{g.level}</td>
                        <td className="py-2">
                          <span style={{ color: 'var(--mu)' }}>{g.stats}</span>
                          {g.flags.length > 0 && (
                            <span className="ml-2 text-[10px] font-bold" style={{ color: 'var(--amber)' }}>
                              [{g.flags.join(', ')}]
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              {/* Stats */}
              {p.sheet.stats.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {p.sheet.stats.map(([group, figs]) => (
                    <section key={group} className="paper-card p-4 space-y-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>
                        {group}
                      </h3>
                      {figs.map((f, idx) => (
                        <div key={idx} className="flex items-baseline justify-between gap-2 text-xs">
                          <div>
                            <span className="font-bold">{f.name}</span>
                            {f.note && <div className="text-[11px]" style={{ color: 'var(--mu)' }}>{f.note}</div>}
                          </div>
                          <span className="font-extrabold" style={{ fontFamily: 'var(--font-mono)' }}>{f.value}</span>
                        </div>
                      ))}
                    </section>
                  ))}
                </div>
              )}

              {/* Talents & Legacy */}
              {(p.sheet.talents.length > 0 || p.sheet.legacy.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {p.sheet.talents.length > 0 && (
                    <section className="paper-card p-4 space-y-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>
                        Talents ({p.sheet.talents_note})
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {p.sheet.talents.map((t, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-full text-[11px] font-bold border"
                            style={{ borderColor: 'var(--ln)', background: 'var(--bg)' }}
                          >
                            {t.name} {t.rank}/{t.of}
                          </span>
                        ))}
                      </div>
                    </section>
                  )}
                  {p.sheet.legacy.length > 0 && (
                    <section className="paper-card p-4 space-y-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>
                        Legacy ({p.sheet.legacy_note})
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {p.sheet.legacy.map((t, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-full text-[11px] font-bold border"
                            style={{ borderColor: 'var(--ln)', background: 'var(--bg)' }}
                          >
                            {t.name} {t.rank}/{t.of}
                          </span>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: UPGRADES */}
      {tab === 'upgrades' && (
        <div className="space-y-4">
          {p.upgrades.need ? (
            <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>{p.upgrades.need}</section>
          ) : (
            <>
              <section className="paper-card p-5 space-y-3">
                <p className="text-sm font-bold">{p.upgrades.say}</p>
                {p.upgrades.cap && <p className="text-xs" style={{ color: 'var(--mu)' }}>{p.upgrades.cap}</p>}
                <div className="flex flex-wrap items-center gap-4 pt-2 border-t text-xs" style={{ borderColor: 'var(--ln)' }}>
                  <label className="flex items-center gap-2 font-bold">
                    Max gold
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1000, p.upgrades.most * 2)}
                      value={goldCap ?? p.upgrades.gold}
                      onChange={(e) => setGoldCap(Math.max(1, Number(e.target.value) || 1))}
                      className="w-20 px-2 py-1 rounded border"
                      style={{ background: 'var(--bg)', borderColor: 'var(--ln)', fontFamily: 'var(--font-mono)' }}
                    />
                  </label>
                  <label className="flex items-center gap-2 font-bold">
                    Max usual ×
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={timesCap ?? p.upgrades.times}
                      onChange={(e) => setTimesCap(Math.max(1, Number(e.target.value) || 2))}
                      className="w-16 px-2 py-1 rounded border"
                      style={{ background: 'var(--bg)', borderColor: 'var(--ln)', fontFamily: 'var(--font-mono)' }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => load({ gold: goldCap ?? p.upgrades.gold, times: timesCap ?? p.upgrades.times })}
                    className="btn-3d btn-gold px-3 py-1.5 text-xs"
                  >
                    Apply guardrails
                  </button>
                </div>
                {p.upgrades.hidden && <div className="text-xs" style={{ color: 'var(--mu)' }}>{p.upgrades.hidden}</div>}
                {p.upgrades.web && <div className="text-xs" style={{ color: 'var(--frost)' }}>{p.upgrades.web}</div>}
              </section>

              <section className="space-y-2.5">
                {p.upgrades.rows.map((r, i) => (
                  <div key={i} title={r.tip} className="paper-card p-4 flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm" style={{ color: RARITY_COLOR[r.ink] || 'var(--tx)' }}>
                          {r.name}
                        </span>
                        <span className="text-xs" style={{ color: 'var(--mu)' }}>({r.slot})</span>
                      </div>
                      <div className="text-xs font-semibold">
                        {[r.gain, r.points].filter(Boolean).join(' · ')}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--mu)' }}>{r.source}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-extrabold" style={{ fontFamily: 'var(--font-mono)', color: 'var(--gold-deep)' }}>
                        {r.price}
                      </div>
                      {r.per_gold && <div className="text-[11px]" style={{ color: 'var(--mu)' }}>{r.per_gold}</div>}
                    </div>
                  </div>
                ))}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 5: TRADE */}
      {tab === 'trade' && (
        <div className="space-y-4">
          {p.trade.need ? (
            <section className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>{p.trade.need}</section>
          ) : (
            <>
              <section className="paper-card p-5 space-y-1">
                <div className="text-lg font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>{p.trade.say}</div>
                <div className="text-xs" style={{ color: 'var(--mu)' }}>{p.trade.cap}</div>
              </section>

              <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {p.trade.rows.map((r) => (
                  <div key={r.name} className="paper-card p-4">
                    <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>{r.name}</div>
                    <div className="text-2xl font-extrabold mt-1" style={{ fontFamily: 'var(--font-mono)' }}>
                      {r.value} <span className="text-xs font-semibold">{r.unit}</span>
                    </div>
                    {r.note && <div className="text-[11px] mt-1" style={{ color: 'var(--mu)' }}>{r.note}</div>}
                  </div>
                ))}
              </section>

              {p.trade.ledger.length > 0 && (
                <section className="paper-card p-5 space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>
                    Auction Ledger
                  </h3>
                  {p.trade.ledger.map((l) => (
                    <div key={l.name} className="space-y-1 text-xs">
                      <div className="flex justify-between font-bold">
                        <span>{l.name}</span>
                        <span style={{ fontFamily: 'var(--font-mono)' }}>{l.value}</span>
                      </div>
                      <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--ln)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(4, l.width * 100)}%`,
                            background: l.ink === 'role-heal' ? 'var(--forest)' : 'var(--crimson)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                  {p.trade.note && <p className="text-[11px] pt-2" style={{ color: 'var(--mu)' }}>{p.trade.note}</p>}
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
