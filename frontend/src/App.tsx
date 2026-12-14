import { useCallback, useEffect, useMemo, useState } from 'react';
import anime from 'animejs';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Flame,
  Moon,
  Pencil,
  Presentation,
  RefreshCw,
  Settings,
  Shield,
  Skull,
  Sparkles,
  Sun,
  Swords,
  Target,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, subscribeEvents } from './lib/api';
import { playCue } from './lib/audio';
import { SAMPLE_DEBRIEF, SAMPLE_GROUP } from './lib/sampleData';
import type {
  AppSettings,
  BootstrapPayload,
  DebriefPayload,
  DungeonPayload,
  GroupPayload,
  PullsPayload,
  SpellsPayload,
  TimelinePayload,
} from './lib/types';
import { TugOfWarBar } from './components/TugOfWarBar';
import { CoachQuestNote } from './components/CoachQuestNote';
import { EffectivenessBullets } from './components/EffectivenessBullets';
import { FightMatrix64 } from './components/FightMatrix64';
import { ShareCardModal } from './components/ShareCardModal';
import { OverlayView } from './pages/OverlayView';
import { SettingsPage } from './pages/SettingsPage';
import { TimelineTab } from './pages/TimelineTab';
import { PullsTab } from './pages/PullsTab';
import { SpellsTab } from './pages/SpellsTab';
import { GroupTab } from './pages/GroupTab';
import { DungeonPage } from './pages/DungeonPage';
import { FightsPage } from './pages/FightsPage';
import { HabitsPage } from './pages/HabitsPage';
import { ProfilePage } from './pages/ProfilePage';

type NavSection = 'dungeons' | 'raids' | 'fights' | 'habits' | 'quests' | 'profile' | 'settings';
type RunTab = 'debrief' | 'timeline' | 'pulls' | 'spells' | 'group';

const DEFAULT_SETTINGS: AppSettings = {
  ruleset: 'forever',
  web_theme: 'notebook',
  web_mode: 'auto',
  motion: true,
  sound_enabled: false,
  sound_volume: 0.4,
  overlay: true,
  overlay_compact: false,
  overlay_dungeons: false,
  overlay_keep: false,
  overlay_seconds: 12,
  overlay_side: 'right',
  overlay_spot: null,
  share_style: 'arcade',
  wow_folder: null,
  logs_folder: null,
  web_prices: false,
  web_server: 'forever-us',
  web_realm: 'pvp',
  web_faction: 'alliance',
  undermine_key: '',
};

function resolveDark(mode: AppSettings['web_mode']): 'day' | 'night' {
  if (mode === 'day' || mode === 'night') return mode;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day';
}

export function App() {
  if (window.location.pathname === '/overlay') {
    return <OverlayView />;
  }

  const [boot, setBoot] = useState<BootstrapPayload | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [section, setSection] = useState<NavSection>('dungeons');
  const [runTab, setRunTab] = useState<RunTab>('debrief');
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [expandedZones, setExpandedZones] = useState<Record<string, boolean>>({});

  // Loaded view data
  const [debrief, setDebrief] = useState<DebriefPayload>(SAMPLE_DEBRIEF);
  const [group, setGroup] = useState<GroupPayload | null>(SAMPLE_GROUP);
  const [pulls, setPulls] = useState<PullsPayload | null>(null);
  const [spells, setSpells] = useState<SpellsPayload | null>(null);
  const [timeline, setTimeline] = useState<TimelinePayload | null>(null);
  const [dungeonData, setDungeonData] = useState<DungeonPayload | null>(null);
  const [tabLoading, setTabLoading] = useState(false);

  // Timeline highlight & debrief player/fight focus
  const [highlightSpell, setHighlightSpell] = useState<string | null>(null);
  const [liveMode, setLiveMode] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.mode = resolveDark(settings.web_mode);
  }, [settings.web_mode]);

  const loadRun = useCallback(
    async (runId: string, opts?: { guid?: string; fight?: number; targetTab?: RunTab }) => {
      setSelectedZone(null);
      setTabLoading(true);
      try {
        const [deb, grp] = await Promise.all([
          api.debrief(runId, { guid: opts?.guid, fight: opts?.fight }),
          api.group(runId).catch(() => null),
        ]);
        setDebrief(deb);
        setGroup(grp);
        setPulls(null);
        setSpells(null);
        setTimeline(null);
        setLiveMode(true);
        setExpandedZones((prev) => ({ ...prev, [deb.zone]: true }));
        if (opts?.targetTab) setRunTab(opts.targetTab);
      } catch {
        notify('Could not load run. Showing Maraudon sample.');
      } finally {
        setTabLoading(false);
      }
    },
    [notify]
  );

  const loadZone = useCallback(
    async (zone: string, kind: 'dungeon' | 'raid') => {
      setSelectedZone(zone);
      setSection(kind === 'raid' ? 'raids' : 'dungeons');
      setTabLoading(true);
      try {
        const d = await api.dungeon(zone, kind);
        setDungeonData(d);
      } catch {
        notify(`Could not load ${zone} overview.`);
      } finally {
        setTabLoading(false);
      }
    },
    [notify]
  );

  const loadTimeline = useCallback(
    async (runId: string, start?: number, end?: number) => {
      setTabLoading(true);
      try {
        const tl = await api.timeline(runId, start, end);
        setTimeline(tl);
      } catch {
        notify('Could not load timeline for this run.');
      } finally {
        setTabLoading(false);
      }
    },
    [notify]
  );

  const loadPulls = useCallback(
    async (runId: string) => {
      setTabLoading(true);
      try {
        setPulls(await api.pulls(runId));
      } catch {
        notify('Could not load pulls for this run.');
      } finally {
        setTabLoading(false);
      }
    },
    [notify]
  );

  const loadSpells = useCallback(
    async (runId: string, opts?: { guid?: string; scope?: 'all' | 'boss' | 'trash' }) => {
      setTabLoading(true);
      try {
        setSpells(await api.spells(runId, opts));
      } catch {
        notify('Could not load spells for this run.');
      } finally {
        setTabLoading(false);
      }
    },
    [notify]
  );

  // Lazy-load secondary run tabs when selected
  useEffect(() => {
    if (!liveMode || debrief.run_id.startsWith('sample-') || selectedZone) return;
    if (section !== 'dungeons' && section !== 'raids') return;
    if (runTab === 'timeline' && !timeline) loadTimeline(debrief.run_id);
    if (runTab === 'pulls' && !pulls) loadPulls(debrief.run_id);
    if (runTab === 'spells' && !spells) loadSpells(debrief.run_id);
  }, [runTab, debrief.run_id, liveMode, selectedZone, section, timeline, pulls, spells, loadTimeline, loadPulls, loadSpells]);

  const jumpToTimeline = useCallback(
    async (runId: string, start?: number, end?: number, spell?: string | null) => {
      const targetRun = boot?.runs.find((r) => r.id === runId);
      setSection(targetRun?.kind === 'raid' ? 'raids' : 'dungeons');
      setSelectedZone(null);
      setHighlightSpell(spell ?? null);
      if (debrief.run_id !== runId) {
        await loadRun(runId, { targetTab: 'timeline' });
      } else {
        setRunTab('timeline');
      }
      await loadTimeline(runId, start, end);
    },
    [boot?.runs, debrief.run_id, loadRun, loadTimeline]
  );

  const refreshAll = useCallback(async () => {
    try {
      const b = await api.bootstrap();
      setBoot(b);
      setSettings(b.settings);
      if (b.active_run_id) {
        await loadRun(b.active_run_id);
      }
    } catch {
      // Standalone browser preview fallback
    }
  }, [loadRun]);

  useEffect(() => {
    refreshAll();
    return subscribeEvents({
      onReload: () => refreshAll(),
      onSettings: (s) => setSettings(s),
      onScoreWarmed: (ev) => {
        setBoot((prev) =>
          prev
            ? {
                ...prev,
                runs: prev.runs.map((r) => (r.id === ev.run_id ? { ...r, score: ev.score } : r)),
              }
            : prev
        );
      },
      onLiveFight: (ev) => {
        setDebrief((prev) => ({ ...prev, streak: ev.streak, quest: ev.quest }));
        if (ev.quest_thawed) {
          playCue('thaw', settings.sound_enabled, settings.sound_volume);
          notify('Coach Quest thawed! Paladin Arthas celebrates.');
        }
      },
    });
  }, [refreshAll, notify, settings.sound_enabled, settings.sound_volume]);

  async function patchSettings(patch: Partial<AppSettings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    try {
      await api.updateSettings(patch);
    } catch { /* offline preview */ }
  }

  async function handleSwitchChar(savedPath: string) {
    try {
      const b = await api.reload(savedPath);
      setBoot(b);
      if (b.active_run_id) await loadRun(b.active_run_id);
      notify('Switched character.');
    } catch {
      notify('Could not switch character.');
    }
  }

  async function handleRenameRun(runId: string, current: string) {
    const next = window.prompt('Rename run (leave blank to clear):', current);
    if (next === null) return;
    try {
      await api.renameItem(runId, next.trim());
      await refreshAll();
      notify(next.trim() ? `Renamed run to "${next.trim()}".` : 'Cleared custom name.');
    } catch {
      notify('Could not rename run.');
    }
  }

  async function handleDeleteRun(runId: string) {
    if (!window.confirm('Delete this run and the fights recorded inside it? This cannot be undone.')) return;
    try {
      await api.deleteRun(runId);
      await refreshAll();
      notify('Run deleted.');
    } catch {
      notify('Could not delete run.');
    }
  }

  async function handleOpenDeck() {
    if (!liveMode || debrief.run_id.startsWith('sample-')) return;
    try {
      const res = await api.openHtmlDeck(debrief.run_id, debrief.guid);
      notify(res.opened ? 'Opened 8-slide HTML presentation in browser.' : `Saved deck to ${res.path}`);
    } catch {
      notify('Could not open HTML presentation deck.');
    }
  }

  async function handleChangeRole(guid: string, role: 'auto' | 'tank' | 'healer' | 'dps') {
    if (!liveMode || debrief.run_id.startsWith('sample-')) return;
    try {
      await api.setPlayerRole(debrief.run_id, guid, role);
      await loadRun(debrief.run_id, { guid: debrief.guid, targetTab: runTab });
      notify(`Re-evaluated player role as ${role.toUpperCase()}.`);
    } catch {
      notify('Could not update player role.');
    }
  }

  async function handlePinQuest() {
    playCue('thud', settings.sound_enabled, settings.sound_volume);
    if (liveMode && !debrief.run_id.startsWith('sample-')) {
      try {
        const res = await api.pinQuest(debrief.run_id);
        setDebrief((d) => ({ ...d, quest: res.quest }));
        notify('Quest pinned to journal! Live pulls track automatically.');
        return;
      } catch { /* fall through */ }
    }
    setDebrief((d) => {
      if (!d.quest) return d;
      const nextProg = d.quest.progress >= d.quest.target ? 0 : d.quest.progress + 1;
      const thawed = nextProg >= d.quest.target;
      if (thawed) playCue('thaw', settings.sound_enabled, settings.sound_volume);
      return {
        ...d,
        quest: { ...d.quest, progress: nextProg, thawed },
        quest_just_thawed: thawed,
      };
    });
  }

  async function handleExportPng(name: string, dataUrl: string) {
    playCue('chime', settings.sound_enabled, settings.sound_volume);
    try {
      const res = await api.sharePng(name, dataUrl);
      notify(res.clipboard ? 'Copied PNG to clipboard & saved to Pictures/projectArthas.' : `Saved ${res.saved}`);
    } catch {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${name}.png`;
      a.click();
      notify('Downloaded 2x PNG share card.');
    }
  }

  function animateMascotClick() {
    const el = document.getElementById('hero-arthas-sticker');
    if (el && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      anime({ targets: el, scale: [0.88, 1], rotate: [-5, 0], duration: 380, easing: 'easeOutBack' });
    }
    playCue(debrief.mood.persona === 'paladin' ? 'chime' : 'frost', settings.sound_enabled, settings.sound_volume);
  }

  // Group runs by zone for Dungeons / Raids sidebar tree (exclude open-world sessions, which live on Fights)
  const groupedRuns = useMemo(() => {
    const list = boot?.runs || [];
    const wantRaid = section === 'raids';
    const filtered = list.filter((r) =>
      wantRaid ? r.kind === 'raid' : r.kind !== 'raid' && r.kind !== 'world'
    );
    const byZone = new Map<string, typeof filtered>();
    for (const r of filtered) {
      const arr = byZone.get(r.zone) || [];
      arr.push(r);
      byZone.set(r.zone, arr);
    }
    return Array.from(byZone.entries());
  }, [boot?.runs, section]);

  const gradeStr = debrief.view.grade || '-';
  const isGoldSeal = gradeStr.startsWith('S') || gradeStr.startsWith('A');
  const currentMode = resolveDark(settings.web_mode);
  const inRunSection = section === 'dungeons' || section === 'raids';

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)] max-w-[1560px] mx-auto">
      {/* ESPRESSO LEATHER SIDEBAR WITH BOOKMARK TABS + ZONE TREE */}
      <aside
        className="flex flex-col py-4 gap-3 border-r-2 border-dashed"
        style={{
          background: 'var(--rail)',
          color: 'var(--rail-tx)',
          borderColor: 'rgba(213, 194, 174, 0.18)',
        }}
      >
        <div className="px-4 pb-3 border-b border-white/10 flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl grid place-items-center font-extrabold text-lg text-[#1E1409]"
            style={{
              fontFamily: 'var(--font-display)',
              background: 'linear-gradient(145deg, #E6B44C, #9A6B11)',
              boxShadow: '0 3px 0 rgba(0,0,0,.35)',
            }}
          >
            A
          </div>
          <div>
            <div className="font-extrabold text-lg leading-tight" style={{ fontFamily: 'var(--font-display)' }}>
              projectArthas
            </div>
            <div className="text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--rail-mu)' }}>
              Field Coach · v1.3
            </div>
          </div>
        </div>

        {/* Character Switcher */}
        {boot && boot.characters.length > 1 && (
          <div className="px-3.5">
            <select
              aria-label="Character switcher"
              value={boot.characters.find((c) => c.active)?.path || ''}
              onChange={(e) => handleSwitchChar(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white/10 border border-white/15 text-white cursor-pointer"
            >
              {boot.characters.map((c) => (
                <option key={c.path} value={c.path} className="text-black">
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex flex-col gap-0.5" aria-label="Main sections">
          {(
            [
              ['dungeons', 'Dungeons', Swords],
              ['raids', 'Raids', Skull],
              ['fights', 'Fights', Target],
              ['habits', 'Habits', Activity],
              ['quests', 'Quests', BookOpen],
              ['profile', 'Profile', Shield],
              ['settings', 'Settings', Settings],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSection(id);
                  if (id === 'dungeons' || id === 'raids') setSelectedZone(null);
                }}
                className="flex items-center gap-2.5 px-4 py-2 text-sm font-bold text-left transition cursor-pointer"
                style={
                  active
                    ? {
                        background: 'var(--bg)',
                        color: 'var(--tx)',
                        marginLeft: '10px',
                        borderRadius: '10px 0 0 10px',
                        boxShadow: '-3px 3px 0 rgba(0,0,0,.18)',
                      }
                    : { color: 'var(--rail-mu)' }
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Grouped Dungeons / Raids Tree */}
        {inRunSection && groupedRuns.length > 0 && (
          <div className="px-3 pt-1 flex flex-col gap-1 overflow-y-auto max-h-[340px]">
            <div className="text-[10px] font-extrabold uppercase tracking-widest px-1" style={{ color: 'var(--rail-mu)' }}>
              {section === 'raids' ? 'Raids & Visits' : 'Dungeons & Visits'}
            </div>
            {groupedRuns.map(([zone, visits]) => {
              const open = expandedZones[zone] ?? visits.some((v) => v.id === debrief.run_id);
              const zoneActive = selectedZone === zone;
              return (
                <div key={zone} className="space-y-0.5">
                  <div
                    className="flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-bold"
                    style={{ background: zoneActive ? 'var(--rail-on)' : 'transparent' }}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedZones((prev) => ({ ...prev, [zone]: !open }))}
                      className="p-0.5 opacity-75 hover:opacity-100 cursor-pointer"
                      aria-label={`Toggle ${zone}`}
                    >
                      {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => loadZone(zone, section === 'raids' ? 'raid' : 'dungeon')}
                      className="flex-1 text-left truncate cursor-pointer hover:underline"
                      title={`View ${zone} History, Bosses & Records`}
                    >
                      {zone}
                    </button>
                    <span className="text-[10px] opacity-60" style={{ fontFamily: 'var(--font-mono)' }}>
                      {visits.length}
                    </span>
                  </div>

                  {open && (
                    <div className="pl-4 space-y-0.5">
                      {visits.map((r) => {
                        const active = !selectedZone && debrief.run_id === r.id;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => loadRun(r.id)}
                            className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md text-[11px] text-left cursor-pointer transition"
                            style={{
                              background: active ? 'var(--rail-on)' : 'rgba(255,255,255,0.03)',
                              color: 'var(--rail-tx)',
                            }}
                          >
                            <span className="truncate font-semibold">{r.label}</span>
                            {r.score && (
                              <span
                                className="font-extrabold shrink-0"
                                style={{ fontFamily: 'var(--font-mono)', color: '#E6B44C' }}
                              >
                                {r.score}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom Controls: Frostfire Streak + Theme/Sound/Reload */}
        <div className="mt-auto px-3.5 flex flex-col gap-2.5 pt-3 border-t border-white/10">
          <div
            className="rounded-xl px-3 py-2.5 text-white border-b-4 border-black/35 flex items-center justify-between"
            style={{ background: 'linear-gradient(95deg, #B45309 0%, #D49B2A 46%, #0284C7 100%)' }}
          >
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 shrink-0" />
              <div>
                <div className="text-xs font-extrabold leading-tight">x{debrief.streak.current} Frostfire Streak</div>
                <div className="text-[10px] opacity-90">Best: {debrief.streak.best} clean</div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => patchSettings({ web_mode: currentMode === 'night' ? 'day' : 'night' })}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold bg-white/10 hover:bg-white/15 cursor-pointer"
              title="Switch Parchment Day / Midnight Inkwell Dark"
            >
              {currentMode === 'night' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {currentMode === 'night' ? 'Parchment' : 'Inkwell'}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !settings.sound_enabled;
                patchSettings({ sound_enabled: next });
                if (next) playCue('chime', true, settings.sound_volume);
              }}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/15 cursor-pointer"
              aria-label={settings.sound_enabled ? 'Mute sound cues' : 'Enable sound cues'}
              title={settings.sound_enabled ? 'Sound On' : 'Sound Off'}
            >
              {settings.sound_enabled ? <Volume2 className="w-4 h-4 text-amber-300" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => refreshAll()}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/15 cursor-pointer"
              aria-label="Reload runs"
              title="Reload SavedVariables & Combat Logs"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <main className="p-6 flex flex-col gap-5 min-w-0">
        {/* ZONE OVERVIEW (History / Bosses / Records) */}
        {inRunSection && selectedZone && (
          <DungeonPage
            data={dungeonData}
            loading={tabLoading}
            onOpenRun={(rid) => loadRun(rid, { targetTab: 'debrief' })}
            onShowBossTimeline={(rid, a, b) => jumpToTimeline(rid, a, b)}
          />
        )}

        {/* RUN BREAKDOWN (Debrief / Timeline / Pulls / Spells / Group) */}
        {inRunSection && !selectedZone && (
          <>
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-3xl font-extrabold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
                    {debrief.title}
                  </h1>
                  {liveMode && !debrief.run_id.startsWith('sample-') && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleRenameRun(debrief.run_id, debrief.custom_name || '')}
                        className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
                        title="Rename run"
                      >
                        <Pencil className="w-3.5 h-3.5" style={{ color: 'var(--mu)' }} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRun(debrief.run_id)}
                        className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
                        title="Delete run"
                      >
                        <Trash2 className="w-3.5 h-3.5" style={{ color: 'var(--mu)' }} />
                      </button>
                    </div>
                  )}
                </div>
                <p className="text-xs font-semibold mt-0.5" style={{ color: 'var(--mu)' }}>
                  {debrief.view.fights.length} encounters · Role: {debrief.role.toUpperCase()}
                  {debrief.ruleset ? ` · ${debrief.ruleset === 'midnight' ? 'Midnight' : 'Forever 1.60.1'}` : ''}
                  {debrief.fight_index !== undefined && debrief.fight_index >= 0 && (
                    <>
                      {' · '}
                      <button
                        type="button"
                        onClick={() => loadRun(debrief.run_id, { guid: debrief.guid, fight: -1 })}
                        className="underline font-bold cursor-pointer"
                        style={{ color: 'var(--frost)' }}
                      >
                        Back to whole run
                      </button>
                    </>
                  )}
                  {!liveMode && ' · Sample Maraudon Run (connect WoW folder in Settings for live logs)'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {runTab === 'debrief' && debrief.players && debrief.players.length > 1 && (
                  <select
                    aria-label="Debrief player"
                    value={debrief.guid || ''}
                    onChange={(e) =>
                      loadRun(debrief.run_id, { guid: e.target.value, fight: debrief.fight_index ?? -1 })
                    }
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border"
                    style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--tx)' }}
                  >
                    {debrief.players.map((p) => (
                      <option key={p.guid} value={p.guid}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                )}

                {debrief.view.has_html_deck && (
                  <button
                    type="button"
                    onClick={handleOpenDeck}
                    className="btn-3d btn-parchment px-3 py-1.5 text-xs"
                    title="Open full 8-slide v1.3.0 HTML presentation deck"
                  >
                    <Presentation className="w-3.5 h-3.5" />
                    8-Slide Deck
                  </button>
                )}

                <div
                  className="inline-flex flex-wrap p-1 rounded-xl border-2"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                  role="tablist"
                >
                  {(
                    [
                      ['debrief', 'Debrief', Trophy],
                      ['timeline', 'Timeline', Activity],
                      ['pulls', 'Pulls', Swords],
                      ['spells', 'Spells', Sparkles],
                      ['group', 'Group', Users],
                    ] as [RunTab, string, typeof Trophy][]
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={runTab === id}
                      onClick={() => setRunTab(id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer"
                      style={
                        runTab === id
                          ? { background: 'var(--surface)', color: 'var(--tx)', boxShadow: '0 2px 0 var(--lip)' }
                          : { color: 'var(--mu)' }
                      }
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </header>

            {runTab === 'debrief' && (
              <>
                <TugOfWarBar
                  lightPct={debrief.mood.light_pct}
                  subtitle="Clean pulls push back the frost · pin your priority habit below"
                />

                {/* HERO ROW: Spacious non-clipping 2-column layout */}
                <div className="grid grid-cols-1 xl:grid-cols-[1.04fr_0.96fr] gap-5 items-stretch">
                  <section className="paper-card p-5 flex flex-col justify-between gap-4 overflow-hidden min-w-0">
                    {/* Top: Score + Wax Seal + Beginner/Intermediate Track Badges + Verdict */}
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <span
                          className="text-6xl sm:text-7xl font-extrabold leading-none tracking-tight"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          {debrief.view.total}
                        </span>
                        <span
                          className={`wax-seal ${isGoldSeal ? 'seal-gold' : ''}`}
                          style={gradeStr.length > 1 ? { fontSize: '22px' } : undefined}
                          aria-label={`Grade ${gradeStr}`}
                        >
                          {gradeStr}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="px-2.5 py-1 rounded-lg text-xs font-extrabold border"
                          style={{
                            background: 'var(--surface-2)',
                            borderColor: 'var(--border)',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          Beginner: {gradeStr}
                        </span>
                        {debrief.view.intermediate_grade && debrief.view.intermediate_grade !== '-' && (
                          <span
                            className="px-2.5 py-1 rounded-lg text-xs font-extrabold border"
                            style={{
                              background: 'var(--surface-2)',
                              borderColor: 'var(--border)',
                              color: 'var(--mu)',
                              fontFamily: 'var(--font-mono)',
                            }}
                          >
                            Intermediate: {debrief.view.intermediate_grade}
                            {debrief.view.intermediate_score && debrief.view.intermediate_score !== '–'
                              ? ` (${debrief.view.intermediate_score})`
                              : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {(debrief.view.penalty_steps ?? 0) > 0 && debrief.view.penalty_note && (
                        <div
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold"
                          style={{ background: 'rgba(179, 43, 43, 0.12)', color: 'var(--crimson)' }}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {debrief.view.penalty_note}
                        </div>
                      )}
                      <p className="text-xs sm:text-sm font-semibold leading-snug" style={{ color: 'var(--tx2)' }}>
                        {debrief.view.verdict || debrief.view.note}
                      </p>
                      {liveMode && debrief.zoom && (
                        <button
                          type="button"
                          onClick={() => jumpToTimeline(debrief.run_id, debrief.zoom![0], debrief.zoom![1])}
                          className="inline-flex items-center gap-1 text-xs font-bold underline cursor-pointer"
                          style={{ color: 'var(--frost)' }}
                        >
                          <Crosshair className="w-3 h-3" /> Show on timeline
                        </button>
                      )}
                    </div>

                    {/* Bottom: Mascot + Full-Width Non-Clipping Sticky Note */}
                    <div className="flex items-center gap-3.5 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                      <img
                        id="hero-arthas-sticker"
                        src={`/assets/mascot/${debrief.mood.pose}.webp`}
                        alt={debrief.mood.tag}
                        onClick={animateMascotClick}
                        className="w-20 h-20 sm:w-24 sm:h-24 object-contain shrink-0 cursor-pointer select-none drop-shadow-md"
                      />
                      <div
                        className="flex-1 min-w-0 p-3.5 rounded-xl border shadow-sm"
                        style={{
                          background: 'var(--sticky-bg)',
                          borderColor: 'var(--sticky-border)',
                          color: 'var(--sticky-tx)',
                        }}
                      >
                        <div
                          className="text-[10px] font-extrabold uppercase tracking-wider opacity-75 mb-1"
                          style={{ fontFamily: 'var(--font-mono)' }}
                        >
                          {debrief.mood.tag}
                        </div>
                        <p className="text-lg sm:text-xl font-bold leading-snug break-words" style={{ fontFamily: 'var(--font-hand)' }}>
                          &ldquo;{debrief.mood.line}&rdquo;
                        </p>
                      </div>
                    </div>
                  </section>

                  <CoachQuestNote
                    fix={debrief.view.fix}
                    nextFixes={debrief.view.next_fixes}
                    quest={debrief.quest}
                    hasHtmlDeck={debrief.view.has_html_deck}
                    onPinQuest={handlePinQuest}
                    onOpenDeck={handleOpenDeck}
                    onShare={() => setShareOpen(true)}
                    justThawed={debrief.quest_just_thawed}
                  />
                </div>

                {/* LOWER ROW: Role Pillars + 3-Moment Replay Strip & Boss Lookup */}
                <div className="grid grid-cols-1 xl:grid-cols-[1.04fr_0.96fr] gap-5 items-start">
                  <EffectivenessBullets
                    measures={debrief.view.measures}
                    lost={debrief.view.lost}
                    earned={debrief.view.earned}
                    strengths={debrief.view.strengths}
                    meterParityPct={debrief.view.meter_parity_pct}
                    sanityOk={debrief.view.sanity_ok}
                  />
                  <FightMatrix64
                    fights={debrief.view.fights}
                    threeMoments={debrief.view.three_moments}
                    onJumpTimeline={(a, b) => {
                      playCue('thud', settings.sound_enabled, settings.sound_volume);
                      if (liveMode && !debrief.run_id.startsWith('sample-')) {
                        jumpToTimeline(debrief.run_id, a, b);
                      } else {
                        setRunTab('timeline');
                      }
                    }}
                  />
                </div>
              </>
            )}

            {runTab === 'timeline' && (
              <TimelineTab
                data={timeline}
                loading={tabLoading}
                highlightSpell={highlightSpell}
                onClearHighlight={() => setHighlightSpell(null)}
                onWindowChange={(a, b) => loadTimeline(debrief.run_id, a, b)}
              />
            )}

            {runTab === 'pulls' && (
              <PullsTab
                data={pulls}
                loading={tabLoading}
                onShowTimeline={(a, b) => jumpToTimeline(debrief.run_id, a, b)}
              />
            )}

            {runTab === 'spells' && (
              <SpellsTab
                data={spells}
                loading={tabLoading}
                onChangeParams={(opts) => loadSpells(debrief.run_id, opts)}
                onShowSpellTimeline={(spell, a, b) => jumpToTimeline(debrief.run_id, a, b, spell)}
              />
            )}

            {runTab === 'group' && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button type="button" className="btn-tactile" onClick={() => setShareOpen(true)}>
                    <Trophy className="w-4 h-4" />
                    Export Discord Card (5H / 2H)
                  </button>
                </div>
                <GroupTab
                  data={group}
                  loading={tabLoading}
                  onShowTimeline={(a, b) => jumpToTimeline(debrief.run_id, a, b)}
                  onChangeRole={liveMode && !debrief.run_id.startsWith('sample-') ? handleChangeRole : undefined}
                />
              </div>
            )}
          </>
        )}

        {section === 'fights' && (
          <FightsPage
            onShowTimeline={(rid, a, b) => jumpToTimeline(rid, a, b)}
            onNotify={notify}
          />
        )}

        {section === 'habits' && <HabitsPage onOpenFights={() => setSection('fights')} />}

        {section === 'quests' && (
          <section className="paper-card p-6 flex flex-col gap-4">
            <h1 className="text-3xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
              Coach Quests &amp; Frostfire Streaks
            </h1>
            <CoachQuestNote
              fix={debrief.view.fix}
              nextFixes={debrief.view.next_fixes}
              quest={debrief.quest}
              hasHtmlDeck={debrief.view.has_html_deck}
              onPinQuest={handlePinQuest}
              onOpenDeck={handleOpenDeck}
              onShare={() => setShareOpen(true)}
            />
          </section>
        )}

        {section === 'profile' && <ProfilePage onOpenHabits={() => setSection('habits')} />}

        {section === 'settings' && (
          <SettingsPage
            settings={settings}
            initialFolders={boot?.folders}
            onPatchSettings={patchSettings}
            onReloadRuns={async () => {
              await api.reload().catch(() => {});
              await refreshAll();
            }}
            onNotify={notify}
          />
        )}
      </main>

      <ShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        debrief={debrief}
        group={group}
        defaultStyle={settings.share_style}
        onExportPng={handleExportPng}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl border-2 font-bold text-sm shadow-xl"
          style={{ background: '#1A1411', color: '#FAF3E6', borderColor: '#E6B44C' }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
