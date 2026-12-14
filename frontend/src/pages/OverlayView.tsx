import { useEffect, useRef, useState } from 'react';
import anime from 'animejs';
import { Flame, Skull, Star } from 'lucide-react';
import { subscribeEvents } from '../lib/api';
import { playCue } from '../lib/audio';
import type { LiveFightEvent } from '../lib/types';

const DEMO_FIGHT: LiveFightEvent = {
  card: {
    name: 'Lady Sarevess',
    at: '11:23',
    length: '24 s',
    kind: 'Boss kill',
    efficiency: 0.96,
    clean: true,
    verdict: 'Clean fight: 96% of the damage that was possible.',
    gap: null,
    chips: [],
    boss: true,
    big: '96%',
    caption: 'of possible damage',
    died: false,
    updated: false,
  },
  mood: {
    persona: 'paladin',
    pose: 'paladin-wink',
    tag: 'CLEAN BOSS KILL',
    line: 'Clean Lady Sarevess (96%) · x5 streak! The Light cheers.',
    light_pct: 96,
  },
  streak: { current: 5, best: 8, tier: 'frostfire' },
  quest: null,
  quest_progressed: false,
  quest_thawed: false,
  show_overlay: true,
  compact: false,
};

function getToken(): string {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="arthas-token"]');
  const val = meta?.content || '';
  if (val && val !== '__ARTHAS_TOKEN__') return val;
  return new URLSearchParams(window.location.search).get('token') || '';
}

function reportHeight(height: number) {
  const token = getToken();
  if (!token) return;
  fetch('/api/overlay/resize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Arthas-Token': token },
    body: JSON.stringify({ height: Math.ceil(height) }),
  }).catch(() => {});
}

function formatGap(gap: [string, string]): string {
  const left = gap[0].replace(/\s*·\s*$/, '').trim();
  const right = (gap[1] || '').trim();
  return right ? `${left} · ${right}` : left;
}

/** Slice 5G: Full-bleed rounded neo-tactile HUD auto-sized to exact content height over WoW. */
export function OverlayView() {
  const [ev, setEv] = useState<LiveFightEvent | null>(() => {
    const qs = new URLSearchParams(window.location.search);
    return qs.get('demo') === '1' ? DEMO_FIGHT : null;
  });
  const [soundEnabled, setSoundEnabled] = useState(false);
  const cardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.documentElement.classList.add('overlay-transparent');
    document.body.classList.add('overlay-transparent');
    return () => {
      document.documentElement.classList.remove('overlay-transparent');
      document.body.classList.remove('overlay-transparent');
    };
  }, []);

  useEffect(() => {
    return subscribeEvents({
      onSettings: (s) => setSoundEnabled(Boolean(s.sound_enabled)),
      onLiveFight: (payload) => {
        if (!payload.show_overlay) return;
        setEv(payload);
        playCue(payload.card.clean ? 'chime' : 'frost', soundEnabled);
      },
    });
  }, [soundEnabled]);

  useEffect(() => {
    if (!ev || !cardRef.current) return;
    const el = cardRef.current;
    const sync = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 30) reportHeight(Math.ceil(h) + 2);
    };
    sync();
    const t1 = window.setTimeout(sync, 60);
    const t2 = window.setTimeout(sync, 220);
    const ro = new ResizeObserver(sync);
    ro.observe(el);

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      anime({
        targets: el,
        opacity: [0.35, 1],
        duration: 240,
        easing: 'easeOutQuad',
      });
    }
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      ro.disconnect();
    };
  }, [ev]);

  if (!ev) return null;

  const { card, mood, streak, compact } = ev;
  const accentBorder = card.died ? '#F43F5E' : card.clean ? '#22D37A' : '#38BDF8';
  const barColor = card.died ? '#F43F5E' : card.clean ? '#22D37A' : '#FF6B35';
  const showBar = card.efficiency !== null && card.kind !== 'Healer';
  const pct = card.efficiency !== null ? Math.max(0, Math.min(100, Math.round(card.efficiency * 100))) : 0;

  if (compact) {
    return (
      <article
        ref={cardRef}
        className="w-full box-border rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-white border-2"
        style={{
          background: '#1B202D',
          borderColor: accentBorder,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
        }}
      >
        <img src={`/assets/mascot/${mood.pose}.webp`} alt="" className="w-8 h-8 object-contain shrink-0" />
        <div className="flex-1 min-w-0 text-xs font-bold truncate">
          {card.name} · {card.big} · {card.gap ? formatGap(card.gap) : mood.tag}
        </div>
        {streak.current >= 2 && (
          <span
            className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-600 shrink-0"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            <Flame className="w-3 h-3" />x{streak.current}
          </span>
        )}
      </article>
    );
  }

  return (
    <article
      ref={cardRef}
      className="w-full box-border rounded-2xl px-4 py-3.5 text-white border-2 flex flex-col gap-2.5"
      style={{
        background: 'linear-gradient(160deg, #1E2433 0%, #161A25 100%)',
        borderColor: accentBorder,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div
            className="text-[11px] font-extrabold tracking-wider text-slate-300 flex items-center gap-1.5 uppercase truncate"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {card.boss && <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />}
            {card.died && <Skull className="w-3 h-3 text-rose-400 shrink-0" />}
            <span className="truncate">
              {card.name}
              {card.at ? ` · ${card.at}` : ''}
              {card.length ? ` · ${card.length}` : ''}
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1 flex-wrap">
            <span className="text-3xl font-extrabold leading-none tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
              {card.big}
            </span>
            {card.caption &&
              card.caption.trim().replace(/\.$/, '').toLowerCase() !==
                mood.line.trim().replace(/\.$/, '').toLowerCase() && (
                <span className="text-xs font-semibold text-slate-300 truncate">{card.caption}</span>
              )}
            {streak.current >= 2 && (
              <span
                className="inline-flex items-center gap-1 text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-600"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                <Flame className="w-3 h-3" />x{streak.current}
              </span>
            )}
          </div>
        </div>
        <img src={`/assets/mascot/${mood.pose}.webp`} alt={mood.tag} className="w-14 h-14 object-contain shrink-0" />
      </div>

      {showBar && (
        <div className="relative h-2.5 rounded-full bg-[#0E121B] overflow-hidden">
          <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, background: barColor }} />
          <div className="absolute top-0 bottom-0 left-[90%] w-0.5 bg-white/80" />
        </div>
      )}

      <p className="text-[13px] font-bold leading-snug text-slate-100">{mood.line}</p>

      {card.gap && (
        <div
          className="rounded-xl px-3 py-2 text-xs font-bold leading-snug border"
          style={
            card.died
              ? { background: 'rgba(244, 63, 94, 0.14)', borderColor: 'rgba(244, 63, 94, 0.45)', color: '#FFE4E6' }
              : { background: 'rgba(56, 189, 248, 0.14)', borderColor: 'rgba(56, 189, 248, 0.45)', color: '#E0F2FE' }
          }
        >
          {formatGap(card.gap)}
        </div>
      )}
    </article>
  );
}
