import { useEffect, useRef } from 'react';
import anime from 'animejs';
import { Check, Pin, Presentation, Share2, Snowflake, Sun } from 'lucide-react';
import type { CoachQuest, FixItem } from '../lib/types';

interface Props {
  fix: FixItem | null;
  nextFixes: FixItem[];
  quest: CoachQuest | null;
  hasHtmlDeck?: boolean;
  onPinQuest: () => void;
  onOpenDeck?: () => void;
  onShare: () => void;
  justThawed?: boolean;
}

/** Brass-tacked Forest-Green Coach's Note showing v1.3.0 HOW Coaching habits and 2-tier Coach Quest. */
export function CoachQuestNote({
  fix,
  nextFixes,
  quest,
  hasHtmlDeck,
  onPinQuest,
  onOpenDeck,
  onShare,
  justThawed,
}: Props) {
  const cardRef = useRef<HTMLDivElement>(null);
  const thawed = Boolean(quest?.thawed || justThawed);

  useEffect(() => {
    if (!justThawed || !cardRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    anime({
      targets: cardRef.current,
      scale: [0.97, 1.02, 1],
      duration: 520,
      easing: 'easeOutElastic(1, .6)',
    });
  }, [justThawed]);

  const progressText = quest
    ? quest.thawed
      ? 'THAWED'
      : quest.tier === 'live'
        ? `${quest.progress} / ${quest.target} pulls`
        : 'Next Run Goal'
    : 'Not pinned';

  return (
    <section
      ref={cardRef}
      aria-label="Priority coaching habit"
      className={`quest-note quest-note-beam p-5 flex flex-col gap-3 min-w-0 ${thawed ? 'thawed' : ''}`}
    >
      {/* Brass Thumbtack */}
      <div
        aria-hidden="true"
        className="absolute -top-3 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full border-2 border-amber-100"
        style={{
          background: 'radial-gradient(circle at 35% 30%, #FDE68A, #CA8A04 70%, #713F12)',
          boxShadow: '0 4px 8px rgba(0, 0, 0, 0.35)',
        }}
      />

      {/* Frost-Crystal Accent Corner */}
      {!thawed && (
        <div
          aria-hidden="true"
          className="absolute top-0 right-0 w-16 h-16 pointer-events-none rounded-tr-xl"
          style={{
            background: 'linear-gradient(225deg, rgba(56, 189, 248, 0.72) 0%, rgba(56, 189, 248, 0.16) 52%, transparent 72%)',
          }}
        />
      )}

      <div className="flex items-center justify-between gap-2 relative z-10 flex-wrap">
        <h2
          className="text-base font-extrabold flex items-center gap-1.5"
          style={{ fontFamily: 'var(--font-display)', color: 'var(--quest-ac)' }}
        >
          {thawed ? <Sun className="w-4 h-4" /> : <Snowflake className="w-4 h-4 text-sky-300" />}
          {fix ? "Coach's Note: Priority Habit" : 'Clean Execution'}
        </h2>
        <span
          className="text-xs font-extrabold px-2.5 py-0.5 rounded-full border border-white/25 bg-black/25"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          {progressText}
        </span>
      </div>

      {fix ? (
        <div className="space-y-2 relative z-10">
          <p className="text-lg font-bold leading-snug">{fix.title}</p>
          <div
            className="text-sm font-extrabold flex flex-wrap gap-2.5 items-baseline"
            style={{ fontFamily: 'var(--font-mono)', color: 'var(--quest-ac)' }}
          >
            <span>−{fix.points.toFixed(1)} points</span>
            <span className="text-xs font-semibold" style={{ fontFamily: 'var(--font-body)', color: 'var(--quest-mu)' }}>
              {fix.category}
            </span>
          </div>

          {(fix.culprit || fix.how || fix.payoff) && (
            <div className="rounded-xl bg-black/20 border border-white/15 p-3 space-y-1.5 text-xs leading-relaxed">
              {fix.culprit && (
                <div>
                  <span className="font-extrabold text-amber-200">What happened: </span>
                  <span style={{ color: 'var(--quest-tx)' }}>{fix.culprit}</span>
                </div>
              )}
              {fix.how && (
                <div>
                  <span className="font-extrabold text-sky-200">How to play it: </span>
                  <span style={{ color: 'var(--quest-tx)' }}>{fix.how}</span>
                </div>
              )}
              {fix.payoff && (
                <div>
                  <span className="font-extrabold text-emerald-200">Payoff: </span>
                  <span style={{ color: 'var(--quest-mu)' }}>{fix.payoff}</span>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <p className="text-base font-semibold relative z-10" style={{ color: 'var(--quest-mu)' }}>
          No major point leaks detected on this run. Keep your Frostfire streak rolling.
        </p>
      )}

      <div className="flex flex-wrap gap-2 mt-0.5 relative z-10">
        {fix && (
          <button type="button" className="btn-tactile py-2 px-3.5 text-xs" onClick={onPinQuest}>
            {thawed ? <Check className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
            {quest && !quest.thawed ? 'Re-pin Quest' : 'Pin Quest to Journal'}
          </button>
        )}
        {hasHtmlDeck && onOpenDeck && (
          <button
            type="button"
            onClick={onOpenDeck}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs border border-amber-300/40 bg-amber-400/15 hover:bg-amber-400/25 transition cursor-pointer"
          >
            <Presentation className="w-4 h-4 text-amber-200" />
            8-Slide Deck
          </button>
        )}
        <button
          type="button"
          onClick={onShare}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs border border-white/30 bg-white/10 hover:bg-white/15 transition cursor-pointer"
        >
          <Share2 className="w-4 h-4" />
          Share Card
        </button>
      </div>

      {nextFixes.length > 0 && (
        <div
          className="mt-auto pt-2.5 border-t border-dashed border-white/25 flex flex-col gap-1.5 text-xs relative z-10"
          style={{ color: 'var(--quest-mu)' }}
        >
          {nextFixes.slice(0, 2).map((nf, idx) => (
            <div key={idx} className="flex justify-between items-baseline gap-3">
              <span className="truncate font-semibold" title={nf.how ? `${nf.title}: ${nf.how}` : nf.title}>
                {nf.title}
              </span>
              <span className="font-bold whitespace-nowrap text-amber-100 shrink-0" style={{ fontFamily: 'var(--font-mono)' }}>
                −{nf.points.toFixed(1)} pts
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
