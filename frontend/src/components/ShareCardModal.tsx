import { useRef, useState } from 'react';
import { toPng, getFontEmbedCSS } from 'html-to-image';
import { Copy, Crown, Shield, Sparkles, Trophy, X } from 'lucide-react';
import type { DebriefPayload, GroupPayload } from '../lib/types';

interface Props {
  open: boolean;
  onClose: () => void;
  debrief: DebriefPayload;
  group: GroupPayload | null;
  defaultStyle?: 'arcade' | 'foil';
  onExportPng: (name: string, dataUrl: string) => Promise<void>;
}

let cachedFontCss: string | null = null;

/** Slice 5H + 2H Dual Discord Share Card Modal (Arcade Podium + Collectible Hearthstone Foil Trading Card). */
export function ShareCardModal({ open, onClose, debrief, group, defaultStyle = 'arcade', onExportPng }: Props) {
  const [style, setStyle] = useState<'arcade' | 'foil'>(defaultStyle);
  const [busy, setBusy] = useState(false);
  const captureRef = useRef<HTMLDivElement>(null);

  if (!open) return null;

  const podium = group?.view.podium || [];

  async function handleCopy() {
    if (!captureRef.current || busy) return;
    setBusy(true);
    try {
      if (!cachedFontCss) {
        cachedFontCss = await getFontEmbedCSS(captureRef.current);
      }
      const dataUrl = await toPng(captureRef.current, {
        pixelRatio: 2,
        cacheBust: false,
        fontEmbedCSS: cachedFontCss,
      });
      await onExportPng(`${debrief.zone}-${style}`, dataUrl);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center p-5 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Discord Share Card Export"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[740px] rounded-2xl border-2 border-slate-700 bg-[#141720] text-slate-100 p-5 flex flex-col gap-4 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
            Discord Share Card
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
            aria-label="Close share modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setStyle('arcade')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
              style === 'arcade' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            5H · Arcade Podium &amp; Roasts
          </button>
          <button
            type="button"
            onClick={() => setStyle('foil')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
              style === 'foil' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            2H · Hearthstone Foil Trading Card
          </button>
        </div>

        {/* CAPTURE SURFACE */}
        <div className="flex justify-center">
          {style === 'arcade' ? (
            <div
              ref={captureRef}
              className="w-full rounded-2xl border-[3px] border-amber-400 border-b-[7px] border-b-amber-700 p-5 flex flex-col gap-4"
              style={{ background: 'linear-gradient(145deg, #1B202E, #12151F)' }}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold tracking-widest text-amber-400" style={{ fontFamily: 'var(--font-mono)' }}>
                    projectArthas · GROUP PODIUM
                  </div>
                  <div className="text-2xl font-extrabold text-white" style={{ fontFamily: 'var(--font-display)' }}>
                    {debrief.zone} · {debrief.view.fights.length} Fights
                  </div>
                </div>
                <img
                  src={`/assets/mascot/${debrief.mood.pose}.webp`}
                  alt="Arthas reaction"
                  className="w-16 h-16 object-contain"
                />
              </div>

              {podium.length > 0 ? (
                <div className="grid grid-cols-3 gap-2.5">
                  {podium.slice(0, 3).map((p) => (
                    <div
                      key={p.name}
                      className={`rounded-xl p-3 text-center border-2 ${
                        p.mvp
                          ? 'border-amber-400 bg-amber-950/35'
                          : p.you
                            ? 'border-sky-400 bg-sky-950/35'
                            : 'border-slate-700 bg-slate-800/70'
                      }`}
                    >
                      <div className="flex justify-center mb-1">
                        {p.mvp ? (
                          <Crown className="w-5 h-5 text-amber-400" />
                        ) : (
                          <Shield className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div className="font-extrabold text-sm text-white truncate">
                        #{p.rank} · {p.name}
                      </div>
                      <div className="text-xs text-slate-300">
                        {p.role} · {p.points.toFixed(1)} pts ({p.grade})
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl bg-slate-800/70 border border-slate-700 p-4 text-center">
                  <div className="text-3xl font-extrabold text-amber-400" style={{ fontFamily: 'var(--font-display)' }}>
                    {debrief.view.total} ({debrief.view.grade})
                  </div>
                  <div className="text-sm text-slate-300 mt-1">{debrief.view.verdict}</div>
                </div>
              )}

              <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm font-bold text-sky-200">
                Arthas Verdict: &ldquo;{debrief.mood.line}&rdquo;
              </div>
            </div>
          ) : (
            <div
              ref={captureRef}
              className="w-[350px] rounded-3xl border-4 border-amber-500 border-b-8 border-b-amber-800 p-5 text-center text-amber-50 relative"
              style={{
                background: 'linear-gradient(160deg, #33251B 0%, #1F1611 55%, #2D2118 100%)',
                boxShadow: 'inset 0 0 24px rgba(242, 182, 61, 0.16)',
              }}
            >
              <div className="flex justify-between items-center mb-1">
                <span
                  className="w-11 h-11 rounded-full grid place-items-center font-extrabold text-lg border-2 border-amber-400 text-white"
                  style={{
                    fontFamily: 'var(--font-display)',
                    background: 'radial-gradient(circle at 35% 30%, #60A5FA, #1D4ED8)',
                  }}
                >
                  {debrief.view.total}
                </span>
                <span className="text-[11px] font-extrabold tracking-widest text-amber-300" style={{ fontFamily: 'var(--font-mono)' }}>
                  projectArthas
                </span>
                <span
                  className="w-11 h-11 rounded-full grid place-items-center font-extrabold text-xl border-2 border-amber-100 text-amber-950"
                  style={{
                    fontFamily: 'var(--font-display)',
                    background: 'radial-gradient(circle at 35% 30%, #F7CB54, #B45309)',
                  }}
                >
                  {debrief.view.grade}
                </span>
              </div>

              <img
                src={`/assets/mascot/${debrief.mood.pose}.webp`}
                alt="Arthas foil portrait"
                className="w-32 h-32 mx-auto object-contain drop-shadow-lg"
              />

              <div
                className="my-2 py-1.5 border-y border-amber-600/60 font-extrabold text-lg text-amber-200"
                style={{
                  fontFamily: 'var(--font-display)',
                  background: 'linear-gradient(90deg, transparent, rgba(212, 155, 42, 0.25), transparent)',
                }}
              >
                {debrief.zone}
              </div>

              <p
                className="rounded-xl bg-amber-50/10 border border-amber-700/60 px-3 py-2.5 text-xl leading-snug text-amber-100"
                style={{ fontFamily: 'var(--font-hand)' }}
              >
                &ldquo;{debrief.mood.line}&rdquo;
              </p>

              <div className="grid grid-cols-3 gap-2 mt-3" style={{ fontFamily: 'var(--font-mono)' }}>
                <div className="rounded-lg bg-black/35 border border-amber-800/70 py-1.5">
                  <div className="text-sm font-extrabold text-amber-300">{debrief.view.fights.length}</div>
                  <div className="text-[10px] text-amber-200/75 uppercase">Fights</div>
                </div>
                <div className="rounded-lg bg-black/35 border border-amber-800/70 py-1.5">
                  <div className="text-sm font-extrabold text-amber-300">x{debrief.streak.current}</div>
                  <div className="text-[10px] text-amber-200/75 uppercase">Streak</div>
                </div>
                <div className="rounded-lg bg-black/35 border border-amber-800/70 py-1.5">
                  <div className="text-sm font-extrabold text-amber-300">{debrief.role.toUpperCase()}</div>
                  <div className="text-[10px] text-amber-200/75 uppercase">Role</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn-tactile" disabled={busy} onClick={handleCopy}>
            <Copy className="w-4 h-4" />
            {busy ? 'Rendering 2x PNG...' : 'Copy PNG for Discord'}
          </button>
        </div>
      </div>
    </div>
  );
}
