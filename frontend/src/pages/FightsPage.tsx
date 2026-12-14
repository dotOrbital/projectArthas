import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Crosshair,
  Pencil,
  Search,
  Shield,
  ShieldAlert,
  Skull,
  Swords,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import type { FightDetailPayload, FightListItem, PvpCombatant, PvpExchange } from '../lib/types';

interface Props {
  onShowTimeline: (runId: string, start: number, end: number) => void;
  onNotify: (msg: string) => void;
}

type KindFilter = 'all' | 'pvp' | 'boss';

function fmtCls(cls: string | null | undefined): string {
  if (!cls) return 'Player';
  return cls.charAt(0).toUpperCase() + cls.slice(1).toLowerCase();
}

function hpColor(pct: number | null): string {
  if (pct === null) return 'var(--mu)';
  if (pct < 35) return 'var(--crimson)';
  if (pct < 65) return 'var(--amber)';
  return 'var(--emerald)';
}

function exchangeBadge(ex: PvpExchange): { label: string; bg: string; color: string } {
  switch (ex.kind) {
    case 'cc':
      return { label: 'CC', bg: 'rgba(139, 92, 246, 0.18)', color: '#8b5cf6' };
    case 'trinket':
      return { label: 'TRINKET', bg: 'rgba(224, 152, 0, 0.2)', color: 'var(--gold-deep)' };
    case 'interrupt':
      return { label: 'INTERRUPT', bg: 'var(--frost-bg)', color: 'var(--frost)' };
    case 'dispel':
      return { label: 'DISPEL', bg: 'var(--frost-bg)', color: 'var(--frost)' };
    case 'defensive':
      return { label: 'DEFENSIVE', bg: 'rgba(35, 107, 66, 0.16)', color: 'var(--emerald)' };
    case 'heal':
      return { label: 'HEAL', bg: 'rgba(35, 107, 66, 0.16)', color: 'var(--emerald)' };
    case 'miss':
      return { label: 'AVOIDED', bg: 'rgba(201, 122, 16, 0.18)', color: 'var(--amber)' };
    case 'fail':
      return { label: 'BLOCKED', bg: 'rgba(201, 122, 16, 0.14)', color: 'var(--amber)' };
    case 'aura_end':
      return { label: 'CC END', bg: 'var(--surface-2)', color: 'var(--mu)' };
    case 'death':
      return { label: 'DEATH', bg: 'rgba(179, 43, 43, 0.22)', color: 'var(--crimson)' };
    case 'dot':
      return { label: 'DOT / TICK', bg: 'rgba(184, 68, 31, 0.14)', color: 'var(--coral)' };
    default:
      return ex.crit
        ? { label: 'CRIT', bg: 'rgba(179, 43, 43, 0.2)', color: 'var(--crimson)' }
        : { label: 'HIT', bg: 'var(--surface-2)', color: 'var(--tx)' };
  }
}

function CombatantCard({ c, isYou }: { c: PvpCombatant; isYou: boolean }) {
  return (
    <div
      className="p-4 rounded-xl border space-y-2.5"
      style={{
        background: 'var(--surface-2)',
        borderColor: isYou ? 'var(--emerald)' : 'var(--crimson)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="text-[10px] px-1.5 py-0.5 rounded font-extrabold uppercase"
              style={{
                background: isYou ? 'rgba(35, 107, 66, 0.16)' : 'rgba(179, 43, 43, 0.16)',
                color: isYou ? 'var(--emerald)' : 'var(--crimson)',
              }}
            >
              {isYou ? 'You' : 'Opponent'}
            </span>
            <span className="text-base font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
              {c.name}
            </span>
            {c.died && <Skull className="w-3.5 h-3.5" style={{ color: 'var(--crimson)' }} />}
          </div>
          <div className="text-xs mt-0.5" style={{ color: 'var(--mu)' }}>
            {fmtCls(c.cls)}
            {c.ilvl ? ` · iLvl ${c.ilvl}` : ''}
            {c.max_hp ? ` · ${c.max_hp.toLocaleString()} max HP` : ''}
          </div>
        </div>
        {c.trinket_used && (
          <span
            className="px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0"
            style={{
              background: 'var(--gold-bg)',
              borderColor: 'var(--gold)',
              color: 'var(--gold-deep)',
              fontFamily: 'var(--font-mono)',
            }}
          >
            Trinket Used
          </span>
        )}
      </div>

      <div
        className="grid grid-cols-4 gap-2 pt-2 border-t text-center"
        style={{ borderColor: 'var(--border)', fontFamily: 'var(--font-mono)' }}
      >
        <div>
          <div className="text-xs font-extrabold">{c.damage_dealt.toLocaleString()}</div>
          <div className="text-[10px]" style={{ color: 'var(--mu)' }}>Dealt</div>
        </div>
        <div>
          <div className="text-xs font-extrabold" style={{ color: 'var(--emerald)' }}>
            {c.healing_done.toLocaleString()}
          </div>
          <div className="text-[10px]" style={{ color: 'var(--mu)' }}>Healed</div>
        </div>
        <div>
          <div className="text-xs font-extrabold">{c.cc_landed + c.interrupts}</div>
          <div className="text-[10px]" style={{ color: 'var(--mu)' }}>CC / Stops</div>
        </div>
        <div>
          <div className="text-xs font-extrabold" style={{ color: hpColor(c.lowest_hp_pct) }}>
            {c.lowest_hp_pct !== null ? `${c.lowest_hp_pct}%` : '–'}
          </div>
          <div className="text-[10px]" style={{ color: 'var(--mu)' }}>Low HP</div>
        </div>
      </div>
    </div>
  );
}

export function FightsPage({ onShowTimeline, onNotify }: Props) {
  const [fights, setFights] = useState<FightListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<FightDetailPayload | null>(null);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [onlyKeyPlays, setOnlyKeyPlays] = useState(false);
  const [loading, setLoading] = useState(true);

  async function loadList(keepSelection = true) {
    setLoading(true);
    try {
      const res = await api.fights();
      setFights(res.fights);
      if (res.fights.length > 0) {
        const nextId = keepSelection && selectedId && res.fights.some((f) => f.id === selectedId)
          ? selectedId
          : res.fights[0].id;
        setSelectedId(nextId);
      } else {
        setSelectedId(null);
        setDetail(null);
      }
    } catch {
      setFights([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadList(false);
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let alive = true;
    api.fightDetail(selectedId)
      .then((d) => { if (alive) setDetail(d); })
      .catch(() => { if (alive) setDetail(null); });
    return () => { alive = false; };
  }, [selectedId]);

  const filtered = useMemo(() => {
    return fights.filter((f) => {
      const isPvp = f.card.kind === 'PvP' || f.raw?.kind === 'PvP';
      const isBoss = f.card.boss || f.raw?.kind === 'Boss';
      if (kindFilter === 'pvp' && !isPvp) return false;
      if (kindFilter === 'boss' && !isBoss) return false;
      if (query.trim()) {
        const hay = `${f.custom_name || ''} ${f.card.name} ${f.card.kind} ${String(f.raw?.zone || '')}`.toLowerCase();
        if (!hay.includes(query.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [fights, kindFilter, query]);

  async function handleRename(id: string, current: string) {
    const next = window.prompt('Rename fight (leave blank to clear):', current);
    if (next === null) return;
    try {
      await api.renameItem(id, next.trim());
      onNotify(next.trim() ? `Renamed fight to "${next.trim()}".` : 'Cleared custom name.');
      await loadList(true);
    } catch {
      onNotify('Could not rename fight.');
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this fight from your history? This cannot be undone.')) return;
    try {
      await api.deleteFight(id);
      onNotify('Fight deleted.');
      await loadList(false);
    } catch {
      onNotify('Could not delete fight.');
    }
  }

  const pvpRecap = detail?.view.pvp_recap || null;
  const shownExchanges = useMemo(() => {
    if (!pvpRecap) return [];
    if (!onlyKeyPlays) return pvpRecap.exchanges;
    return pvpRecap.exchanges.filter(
      (ex) =>
        ex.kind === 'cc' ||
        ex.kind === 'trinket' ||
        ex.kind === 'interrupt' ||
        ex.kind === 'dispel' ||
        ex.kind === 'defensive' ||
        ex.kind === 'miss' ||
        ex.kind === 'death' ||
        ex.crit ||
        (ex.amount !== null && ex.amount >= 350)
    );
  }, [pvpRecap, onlyKeyPlays]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[320px_minmax(0,1fr)] gap-5 items-start">
      {/* Left: Fight Selector List */}
      <aside className="paper-card p-3.5 space-y-3 xl:sticky xl:top-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
            Fights ({filtered.length})
          </h2>
          <div className="inline-flex gap-1">
            {(
              [
                ['all', 'All'],
                ['pvp', 'PvP'],
                ['boss', 'Boss'],
              ] as [KindFilter, string][]
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`btn-3d px-2 py-0.5 text-[11px] ${kindFilter === k ? 'btn-gold' : 'btn-parchment'}`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--mu)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter fights or players…"
            className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs border"
            style={{ background: 'var(--bg)', borderColor: 'var(--ln)', color: 'var(--tx)' }}
          />
        </div>

        <div className="space-y-1 max-h-[68vh] overflow-y-auto pr-1">
          {loading && fights.length === 0 && (
            <div className="text-xs py-6 text-center" style={{ color: 'var(--mu)' }}>
              Loading combat log fights…
            </div>
          )}
          {!loading && filtered.length === 0 && (
            <div className="text-xs py-6 text-center" style={{ color: 'var(--mu)' }}>
              No matching fights found. Import combat logs in Settings or fight in-game.
            </div>
          )}
          {filtered.map((f) => {
            const active = f.id === selectedId;
            const isPvp = f.card.kind === 'PvP' || f.raw?.kind === 'PvP';
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedId(f.id)}
                className="w-full text-left px-3 py-2 rounded-xl border transition cursor-pointer"
                style={{
                  background: active ? 'var(--bg)' : 'transparent',
                  borderColor: active ? 'var(--gold)' : 'transparent',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold truncate flex items-center gap-1">
                    {f.card.died && <Skull className="w-3 h-3 shrink-0" style={{ color: 'var(--crimson)' }} />}
                    {isPvp && <Swords className="w-3 h-3 shrink-0" style={{ color: 'var(--frost)' }} />}
                    {f.card.boss && <span style={{ color: '#8b5cf6' }}>★</span>}
                    <span className="truncate">{f.custom_name || f.card.name}</span>
                  </span>
                  <span
                    className="text-xs font-extrabold shrink-0"
                    style={{
                      fontFamily: 'var(--font-mono)',
                      color: f.card.died ? 'var(--crimson)' : f.card.clean ? 'var(--forest)' : 'var(--tx)',
                    }}
                  >
                    {f.card.big}
                  </span>
                </div>
                <div className="text-[11px] flex items-center justify-between mt-0.5" style={{ color: 'var(--mu)' }}>
                  <span>{f.card.at} · {f.card.length}</span>
                  <span>{f.card.kind || String(f.raw?.kind || '')}</span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right: Full Fight Detail */}
      <section className="space-y-4 min-w-0">
        {!detail ? (
          <div className="paper-card p-6 text-sm" style={{ color: 'var(--mu)' }}>
            Select a fight on the left to inspect its breakdown.
          </div>
        ) : (
          <>
            {/* Hero */}
            <div className="paper-card p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {detail.view.kind === 'PvP' && (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold uppercase"
                        style={{ background: 'var(--frost-bg)', color: 'var(--frost)', fontFamily: 'var(--font-mono)' }}
                      >
                        <Swords className="w-3 h-3" /> PvP Matchup
                      </span>
                    )}
                    <h1 className="text-2xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
                      {detail.custom_name || detail.view.name}
                    </h1>
                  </div>
                  <div className="text-xs mt-1" style={{ color: 'var(--mu)' }}>
                    {detail.view.when}
                    {detail.view.zone ? ` · ${detail.view.zone}` : ''}
                    {` · ${detail.view.kind} · ${detail.view.duration}`}
                    {detail.view.result ? ` · ${detail.view.result}` : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {detail.run_match && (
                    <button
                      type="button"
                      onClick={() =>
                        onShowTimeline(detail.run_match!.run_id, detail.run_match!.start, detail.run_match!.end)
                      }
                      className="btn-3d btn-gold px-3 py-1.5 text-xs"
                    >
                      <Crosshair className="w-3.5 h-3.5" /> Show on timeline
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRename(detail.id, detail.custom_name || '')}
                    className="btn-3d btn-parchment px-2.5 py-1.5 text-xs"
                    title="Rename fight"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(detail.id)}
                    className="btn-3d btn-parchment px-2.5 py-1.5 text-xs"
                    title="Delete fight"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[auto_1fr_auto] gap-5 items-center pt-2">
                <div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl sm:text-5xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
                      {detail.view.big}
                    </span>
                    {detail.view.unit && (
                      <span className="text-lg font-bold" style={{ color: 'var(--mu)' }}>
                        {detail.view.unit}
                      </span>
                    )}
                  </div>
                  <div className="text-xs mt-0.5 font-semibold" style={{ color: 'var(--mu)' }}>
                    {detail.view.caption}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm font-semibold leading-snug">{detail.view.verdict}</p>
                  {detail.mood.line && detail.mood.line !== detail.view.verdict && (
                    <p className="text-xs" style={{ color: 'var(--mu)' }}>
                      {detail.mood.line}
                    </p>
                  )}
                </div>

                <img
                  src={`/assets/mascot/${detail.mood.pose}.webp`}
                  alt={detail.mood.tag}
                  className="w-20 h-20 object-contain shrink-0"
                />
              </div>

              {/* Figures strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t" style={{ borderColor: 'var(--ln)' }}>
                {detail.view.figures.map(([val, label]) => (
                  <div key={label}>
                    <div className="text-xl font-extrabold" style={{ fontFamily: 'var(--font-mono)' }}>{val}</div>
                    <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>{label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* DEDICATED PVP HEAD-TO-HEAD & CHRONOLOGICAL BACK-AND-FORTH RECAP */}
            {pvpRecap ? (
              <>
                <div className="paper-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold flex items-center gap-1.5" style={{ fontFamily: 'var(--font-display)' }}>
                      <Swords className="w-4 h-4" style={{ color: 'var(--gold)' }} />
                      Head-to-Head Combatants
                    </h2>
                    <span className="text-xs font-bold" style={{ color: 'var(--mu)' }}>
                      {pvpRecap.outcome_label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <CombatantCard c={pvpRecap.you} isYou />
                    {pvpRecap.opponents[0] && <CombatantCard c={pvpRecap.opponents[0]} isYou={false} />}
                  </div>

                  {(pvpRecap.opponents.length > 1 || pvpRecap.allies.length > 0) && (
                    <div
                      className="flex flex-wrap gap-x-5 gap-y-1.5 pt-2 border-t text-xs"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      {pvpRecap.opponents.length > 1 && (
                        <div>
                          <span className="font-extrabold" style={{ color: 'var(--crimson)' }}>Other Hostiles: </span>
                          {pvpRecap.opponents.slice(1).map((o) => `${o.name} (${fmtCls(o.cls)})`).join(', ')}
                        </div>
                      )}
                      {pvpRecap.allies.length > 0 && (
                        <div>
                          <span className="font-extrabold" style={{ color: 'var(--frost)' }}>Allies Nearby: </span>
                          {pvpRecap.allies
                            .map(
                              (a) =>
                                `${a.name} (${fmtCls(a.cls)}${a.damage ? ` · ${a.damage.toLocaleString()} dmg` : ''}${a.healing ? ` · ${a.healing.toLocaleString()} heal` : ''})`
                            )
                            .join(', ')}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Chronological Back-and-Forth Action Feed */}
                <div className="paper-card p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
                        Back-and-Forth Combat Recap ({shownExchanges.length} plays)
                      </h2>
                      <p className="text-xs" style={{ color: 'var(--mu)' }}>
                        Every spell, attack, stun, trinket, dodge, and health swing in time order.
                      </p>
                    </div>
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOnlyKeyPlays(false)}
                        className={`btn-3d px-2.5 py-1 text-xs ${!onlyKeyPlays ? 'btn-gold' : 'btn-parchment'}`}
                      >
                        Every Play ({pvpRecap.exchanges.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setOnlyKeyPlays(true)}
                        className={`btn-3d px-2.5 py-1 text-xs ${onlyKeyPlays ? 'btn-gold' : 'btn-parchment'}`}
                      >
                        CC &amp; Big Hits
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                    {shownExchanges.map((ex, idx) => {
                      const badge = exchangeBadge(ex);
                      const isYou = ex.side === 'you';
                      const isAlly = ex.side === 'ally';
                      const railColor = isYou ? 'var(--emerald)' : isAlly ? 'var(--frost)' : 'var(--crimson)';
                      const rowBg = isYou
                        ? 'rgba(35, 107, 66, 0.06)'
                        : isAlly
                          ? 'rgba(56, 189, 248, 0.07)'
                          : 'rgba(179, 43, 43, 0.06)';

                      return (
                        <div
                          key={idx}
                          className="grid grid-cols-[54px_1fr_auto] items-center gap-3 px-3 py-2 rounded-xl border border-l-4 text-xs"
                          style={{
                            background: rowBg,
                            borderColor: 'var(--border)',
                            borderLeftColor: railColor,
                          }}
                        >
                          <span
                            className="font-extrabold text-[11px]"
                            style={{ fontFamily: 'var(--font-mono)', color: 'var(--mu)' }}
                          >
                            {ex.at}
                          </span>

                          <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase shrink-0"
                              style={{ background: badge.bg, color: badge.color, fontFamily: 'var(--font-mono)' }}
                            >
                              {badge.label}
                            </span>

                            <span className="font-extrabold" style={{ color: railColor }}>
                              {ex.actor}
                            </span>
                            {ex.target && (
                              <span style={{ color: 'var(--mu)' }}>
                                → <strong style={{ color: 'var(--tx2)' }}>{ex.target}</strong>
                              </span>
                            )}

                            <span className="font-extrabold" style={{ color: 'var(--tx)' }}>
                              {ex.spell}
                            </span>

                            {ex.detail && (
                              <span
                                className="font-semibold"
                                style={{
                                  fontFamily: ex.amount ? 'var(--font-mono)' : 'var(--font-body)',
                                  color: ex.kind === 'miss' || ex.kind === 'fail' ? 'var(--amber)' : 'var(--tx2)',
                                }}
                              >
                                ({ex.detail})
                              </span>
                            )}
                          </div>

                          <div
                            className="flex items-center gap-2 text-[11px] font-bold shrink-0"
                            style={{ fontFamily: 'var(--font-mono)' }}
                          >
                            {ex.your_hp !== null && (
                              <span title="Your health after this event" style={{ color: hpColor(ex.your_hp) }}>
                                You {ex.your_hp}%
                              </span>
                            )}
                            {ex.foe_hp !== null && (
                              <span title="Opponent health after this event" style={{ color: 'var(--mu)' }}>
                                Foe {ex.foe_hp}%
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              /* Standard PvE Fight Losses & Efficiency Card */
              (detail.view.gap || detail.view.rows.length > 0) && (
                <div className="paper-card p-5 space-y-3">
                  {detail.view.gap && (
                    <div
                      className="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2"
                      style={{ borderColor: 'var(--forest)', background: 'rgba(35,91,61,.08)' }}
                    >
                      <span className="text-sm font-extrabold">{detail.view.gap[0]}</span>
                      <span
                        className="text-xs font-extrabold px-2.5 py-0.5 rounded-full"
                        style={{ background: 'rgba(196,48,43,.14)', color: 'var(--crimson)', fontFamily: 'var(--font-mono)' }}
                      >
                        {detail.view.gap[1]}
                      </span>
                    </div>
                  )}
                  {detail.view.auto_share && (
                    <div className="text-xs" style={{ color: 'var(--mu)' }}>
                      {detail.view.auto_share[0]}
                    </div>
                  )}
                  {detail.view.rows.length > 0 && (
                    <div className="space-y-2">
                      {detail.view.rows.map(([label, det, dmg], i) => {
                        const maxDmg = detail.view.rows[0]?.[2] || 1;
                        return (
                          <div key={i} className="grid grid-cols-[1fr_auto_84px] items-center gap-3 text-xs">
                            <div>
                              <span className="font-bold">{label}</span>
                              {det && <span className="ml-2" style={{ color: 'var(--mu)' }}>{det}</span>}
                            </div>
                            <div className="w-28 h-2 rounded-full overflow-hidden" style={{ background: 'var(--ln)' }}>
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${Math.max(5, (dmg / maxDmg) * 100)}%`, background: 'var(--crimson)' }}
                              />
                            </div>
                            <span className="text-right font-bold" style={{ fontFamily: 'var(--font-mono)' }}>
                              −{Math.round(dmg).toLocaleString()}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )
            )}

            {/* Went Well + Also Watch (hidden for PvP when redundant with play-by-play, except defensive notes) */}
            {!pvpRecap && (detail.view.went_well.length > 0 || detail.view.also.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {detail.view.went_well.length > 0 && (
                  <div className="paper-card p-4 space-y-1.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--forest)' }}>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Went Well
                    </h3>
                    {detail.view.went_well.map((line, i) => (
                      <div key={i} className="text-xs">{line}</div>
                    ))}
                  </div>
                )}
                {detail.view.also.length > 0 && (
                  <div className="paper-card p-4 space-y-1.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--amber)' }}>
                      <ShieldAlert className="w-3.5 h-3.5" /> Also Watch
                    </h3>
                    {detail.view.also.map((line, i) => (
                      <div key={i} className="text-xs">{line}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Pull & Danger */}
            {(detail.view.pull.length > 0 || detail.view.danger.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {detail.view.pull.length > 0 && (
                  <div className="paper-card p-4 space-y-1.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--mu)' }}>
                      <Shield className="w-3.5 h-3.5" /> Pull Context
                    </h3>
                    {detail.view.pull.map(([k, val], i) => (
                      <div key={i} className="text-xs">
                        <span className="font-bold">{k}:</span> <span style={{ color: 'var(--mu)' }}>{val}</span>
                      </div>
                    ))}
                  </div>
                )}
                {detail.view.danger.length > 0 && (
                  <div className="paper-card p-4 space-y-1.5" style={{ borderColor: 'var(--crimson)' }}>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--crimson)' }}>
                      Danger &amp; Defensives
                    </h3>
                    {detail.view.danger.map(([k, val], i) => (
                      <div key={i} className="text-xs">
                        {k && <span className="font-bold">{k}: </span>}
                        <span>{val}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Group Share */}
            {detail.view.group && detail.view.group.length > 0 && (
              <div className="paper-card p-4 space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mu)' }}>
                  Group Share
                </h3>
                {detail.view.group_line && <p className="text-xs font-semibold">{detail.view.group_line}</p>}
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b text-left" style={{ borderColor: 'var(--ln)', color: 'var(--mu)' }}>
                      <th className="py-1.5">Player</th>
                      <th className="py-1.5 text-right">Damage</th>
                      <th className="py-1.5 text-right">Healing</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.view.group.map(([name, dmg, heal, you]) => (
                      <tr key={name} className="border-b last:border-b-0" style={{ borderColor: 'var(--ln)' }}>
                        <td className={`py-1.5 ${you ? 'font-extrabold' : 'font-semibold'}`}>{name}</td>
                        <td className="py-1.5 text-right" style={{ fontFamily: 'var(--font-mono)' }}>{dmg.toLocaleString()}</td>
                        <td className="py-1.5 text-right" style={{ fontFamily: 'var(--font-mono)', color: 'var(--forest)' }}>{heal.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
