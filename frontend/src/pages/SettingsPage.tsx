import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Eye,
  FolderOpen,
  History,
  Move,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AppSettings, FoldersInfo, WeightsPayload } from '../lib/types';

interface Props {
  settings: AppSettings;
  initialFolders?: FoldersInfo;
  onPatchSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onReloadRuns: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function SettingsPage({ settings, initialFolders, onPatchSettings, onReloadRuns, onNotify }: Props) {
  const [folders, setFolders] = useState<FoldersInfo | null>(initialFolders || null);
  const [wowInput, setWowInput] = useState(initialFolders?.wow || settings.wow_folder || '');
  const [logsInput, setLogsInput] = useState(initialFolders?.logs || settings.logs_folder || '');
  const [moving, setMoving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importNote, setImportNote] = useState('');
  const [priceBusy, setPriceBusy] = useState(false);
  const [priceNote, setPriceNote] = useState('');
  const [undermineKey, setUndermineKey] = useState(settings.undermine_key || '');

  const [rubricData, setRubricData] = useState<WeightsPayload | null>(null);
  const [rubricRole, setRubricRole] = useState<'dps' | 'healer' | 'tank'>('dps');

  useEffect(() => {
    api.folders().then((f) => {
      setFolders(f);
      setWowInput(f.wow);
      setLogsInput(f.logs);
    }).catch(() => {});
    api.weights().then((w) => {
      setRubricData(w);
    }).catch(() => {});
  }, []);

  async function handleBrowse(kind: 'wow' | 'logs') {
    try {
      const res = await api.browseFolder(kind);
      if (res.cancelled) return;
      setFolders(res.folders);
      setWowInput(res.folders.wow);
      setLogsInput(res.folders.logs);
      await onReloadRuns();
      onNotify(kind === 'wow' ? 'Updated World of Warcraft folder.' : 'Updated Combat Logs folder.');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Folder selection failed.');
    }
  }

  async function handleSaveFolderPaths() {
    try {
      const res = await api.setFolders({
        wow: wowInput.trim() || null,
        logs: logsInput.trim() || null,
      });
      setFolders(res.folders);
      setWowInput(res.folders.wow);
      setLogsInput(res.folders.logs);
      await onReloadRuns();
      onNotify('Saved game folders and reloaded runs.');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Invalid folder path.');
    }
  }

  async function handleResetLogsFolder() {
    try {
      const res = await api.setFolders({ logs: null });
      setFolders(res.folders);
      setLogsInput(res.folders.logs);
      await onReloadRuns();
      onNotify("Using the game folder's Logs directory.");
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Could not reset logs folder.');
    }
  }

  async function handleImportOldLogs() {
    setImporting(true);
    setImportNote('Scanning WoWCombatLog files...');
    try {
      const res = await api.importOldLogs();
      setImportNote(res.note);
      await onReloadRuns();
      onNotify(res.note);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Import failed.';
      setImportNote(msg);
      onNotify(msg);
    } finally {
      setImporting(false);
    }
  }

  async function handleToggleMove() {
    const next = !moving;
    try {
      const res = await api.moveOverlay(next);
      setMoving(res.moving);
      onNotify(
        res.moving
          ? 'Overlay unlocked. Drag it over WoW, then click Done Moving.'
          : 'Overlay position saved and locked click-through.'
      );
    } catch {
      onNotify('Live overlay positioning requires the desktop app.');
    }
  }

  async function handleShowOverlay() {
    try {
      await api.showOverlay();
      onNotify('Triggered after-fight overlay preview.');
    } catch {
      onNotify('Live overlay preview requires the desktop app.');
    }
  }

  async function handleLookupPrices() {
    setPriceBusy(true);
    try {
      const res = await api.lookupPrices();
      setPriceNote(res.note);
      onNotify(res.note);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Lookup failed.';
      setPriceNote(msg);
    } finally {
      setPriceBusy(false);
    }
  }

  async function handleChangeRuleset(next: 'forever' | 'midnight') {
    await onPatchSettings({ ruleset: next });
    await onReloadRuns();
    onNotify(`Switched dungeon grading ruleset to ${next === 'forever' ? 'WoW: Forever (1.60.1)' : 'WoW: Midnight (Retail)'}.`);
  }

  const activePillars = rubricData?.weights?.[rubricRole] || {};

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
            Settings
          </h1>
          <p className="text-xs font-semibold mt-0.5" style={{ color: 'var(--mu)' }}>
            Game folders, in-game WoW overlay, combat log import, look &amp; sound, auction prices, and v1.3.0 grading ruleset.
          </p>
        </div>
        <button type="button" className="btn-tactile" onClick={() => onReloadRuns().then(() => onNotify('Reloaded SavedVariables & logs.'))}>
          <RefreshCw className="w-4 h-4" />
          Reload Combat Logs &amp; WTF
        </button>
      </header>

      {/* 1. GAME FOLDERS */}
      <section className="paper-card p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold flex items-center gap-2" style={{ fontFamily: 'var(--font-display)' }}>
            <FolderOpen className="w-4 h-4" style={{ color: 'var(--gold)' }} />
            Game Folders (WTF &amp; Combat Logs)
          </h2>
          {folders && (
            <span
              className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full border"
              style={{
                color: folders.wow_found ? 'var(--emerald)' : 'var(--danger)',
                borderColor: folders.wow_found ? 'var(--emerald)' : 'var(--danger)',
              }}
            >
              {folders.wow_found ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              {folders.wow_found ? `WTF found · ${folders.saved_count} saved file(s)` : 'WTF folder not found'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[150px_1fr_auto] items-center gap-2.5">
          <label className="text-sm font-bold" htmlFor="wow-path">World of Warcraft</label>
          <input
            id="wow-path"
            type="text"
            value={wowInput}
            onChange={(e) => setWowInput(e.target.value)}
            placeholder="C:\Program Files (x86)\World of Warcraft\_forever_"
            className="px-3 py-2 rounded-lg border text-xs font-semibold"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', fontFamily: 'var(--font-mono)' }}
          />
          <button type="button" className="btn-tactile py-2 px-3 text-xs" onClick={() => handleBrowse('wow')}>
            Browse...
          </button>

          <label className="text-sm font-bold" htmlFor="logs-path">Combat Logs</label>
          <input
            id="logs-path"
            type="text"
            value={logsInput}
            onChange={(e) => setLogsInput(e.target.value)}
            placeholder="<WoW folder>\Logs"
            className="px-3 py-2 rounded-lg border text-xs font-semibold"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', fontFamily: 'var(--font-mono)' }}
          />
          <div className="flex gap-2">
            <button type="button" className="btn-tactile py-2 px-3 text-xs" onClick={() => handleBrowse('logs')}>
              Browse...
            </button>
            <button
              type="button"
              onClick={handleResetLogsFolder}
              className="px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
              title="Use the Logs folder inside your World of Warcraft folder"
            >
              Use the game&apos;s
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs" style={{ color: 'var(--mu)' }}>
            Point to the folder containing <code>WTF</code> (e.g. <code>_forever_</code>). Press Apply if you typed a path manually.
          </p>
          <button
            type="button"
            onClick={handleSaveFolderPaths}
            className="px-3.5 py-1.5 rounded-lg border text-xs font-extrabold cursor-pointer"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            Apply Typed Paths
          </button>
        </div>
      </section>

      {/* 2. GRADING ENGINE (@arthas/wow-dungeon-grader v1.3.0) */}
      <section className="paper-card p-5 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold flex items-center gap-2" style={{ fontFamily: 'var(--font-display)' }}>
            <ShieldCheck className="w-4 h-4" style={{ color: 'var(--emerald)' }} />
            Dungeon Grading Engine (@arthas/wow-dungeon-grader v1.3.0)
          </h2>
          <select
            aria-label="Grading ruleset"
            value={settings.ruleset || 'forever'}
            onChange={(e) => handleChangeRuleset(e.target.value as 'forever' | 'midnight')}
            className="px-3 py-1.5 rounded-lg border text-xs font-extrabold cursor-pointer"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            <option value="forever">WoW: Forever (1.60.1 Classic+)</option>
            <option value="midnight">WoW: Midnight (Retail)</option>
          </select>
        </div>

        <p className="text-xs leading-relaxed" style={{ color: 'var(--tx2)' }}>
          Grades all 5 party members on Beginner &amp; Intermediate 14-rung ladders (S+ to F) with 100% combat-log meter parity.
          Mana-draining AoE spells like Consecration are never nagged on cooldown, and refused key presses are never penalized.
        </p>

        <div className="flex items-center gap-2">
          {(['dps', 'healer', 'tank'] as const).map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => setRubricRole(role)}
              className={`btn-3d px-3 py-1 text-xs uppercase ${rubricRole === role ? 'btn-gold' : 'btn-parchment'}`}
            >
              {role}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {Object.entries(activePillars).map(([pillar, wt]) => (
            <div
              key={pillar}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <span className="font-bold truncate">{pillar}</span>
              <span className="font-extrabold shrink-0" style={{ fontFamily: 'var(--font-mono)', color: 'var(--emerald)' }}>
                {wt}%
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 3. AFTER EACH FIGHT: IN-GAME OVERLAY & COMBAT LOG IMPORT */}
      <section className="paper-card p-5 flex flex-col gap-3.5">
        <h2 className="text-lg font-extrabold flex items-center gap-2" style={{ fontFamily: 'var(--font-display)' }}>
          <Eye className="w-4 h-4" style={{ color: 'var(--frost)' }} />
          After Each Fight (In-Game WoW Overlay &amp; Log Import)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-sm">
          <label className="flex items-center gap-2.5 font-bold cursor-pointer">
            <input type="checkbox" checked={settings.overlay} onChange={(e) => onPatchSettings({ overlay: e.target.checked })} />
            Show summary over the game when a fight ends
          </label>
          <label className="flex items-center gap-2.5 font-bold cursor-pointer">
            <input type="checkbox" checked={settings.overlay_dungeons} onChange={(e) => onPatchSettings({ overlay_dungeons: e.target.checked })} />
            Only in dungeons and raids
          </label>
          <label className="flex items-center gap-2.5 font-bold cursor-pointer">
            <input type="checkbox" checked={settings.overlay_keep} onChange={(e) => onPatchSettings({ overlay_keep: e.target.checked })} />
            Keep it up and update after each fight
          </label>
          <label className="flex items-center gap-2.5 font-bold cursor-pointer">
            <input type="checkbox" checked={settings.overlay_compact} onChange={(e) => onPatchSettings({ overlay_compact: e.target.checked })} />
            Compact 1-line overlay bar
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
            <span className="text-xs font-bold whitespace-nowrap">Stays for</span>
            <input
              type="range"
              min={4}
              max={30}
              disabled={settings.overlay_keep}
              value={settings.overlay_seconds}
              onChange={(e) => onPatchSettings({ overlay_seconds: Number(e.target.value) })}
              className="flex-1"
            />
            <span className="text-xs font-extrabold w-10 text-right" style={{ fontFamily: 'var(--font-mono)' }}>
              {settings.overlay_seconds} s
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold">
            <span>Edge:</span>
            {(['left', 'right'] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => onPatchSettings({ overlay_side: side, overlay_spot: null })}
                className="px-2.5 py-1 rounded-lg border capitalize cursor-pointer"
                style={{
                  background: settings.overlay_side === side && !settings.overlay_spot ? 'var(--gold-bg)' : 'var(--surface-2)',
                  borderColor: settings.overlay_side === side && !settings.overlay_spot ? 'var(--gold)' : 'var(--border)',
                }}
              >
                {side}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button type="button" className="btn-tactile py-2 px-3 text-xs" onClick={handleToggleMove}>
              <Move className="w-3.5 h-3.5" />
              {moving ? 'Done Moving' : 'Move it'}
            </button>
            <button
              type="button"
              onClick={handleShowOverlay}
              className="px-3 py-2 rounded-lg border text-xs font-extrabold cursor-pointer"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              Show it
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            disabled={importing}
            onClick={handleImportOldLogs}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-extrabold cursor-pointer"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            <History className="w-3.5 h-3.5" />
            {importing ? 'Importing combat logs...' : 'Add fights from my old combat logs'}
          </button>
          {importNote && <span className="text-xs font-bold" style={{ color: 'var(--emerald)' }}>{importNote}</span>}
        </div>
        <p className="text-xs" style={{ color: 'var(--mu)' }}>
          Works with WoW in <strong>borderless fullscreen</strong> (not exclusive fullscreen). Requires <code>/combatlog</code> on.
        </p>
      </section>

      {/* 4. LOOK, MOTION & AUDIO */}
      <section className="paper-card p-5 flex flex-col gap-3">
        <h2 className="text-lg font-extrabold flex items-center gap-2" style={{ fontFamily: 'var(--font-display)' }}>
          <Sparkles className="w-4 h-4" style={{ color: 'var(--gold)' }} />
          Look, Motion &amp; Audio
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-sm">
          <label className="flex items-center justify-between gap-3 font-bold">
            <span>Theme Mode</span>
            <select
              value={settings.web_mode}
              onChange={(e) => onPatchSettings({ web_mode: e.target.value as AppSettings['web_mode'] })}
              className="px-3 py-1.5 rounded-lg border text-xs font-bold"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <option value="auto">Auto (Follow OS)</option>
              <option value="day">Parchment Day</option>
              <option value="night">Midnight Inkwell Dark</option>
            </select>
          </label>

          <label className="flex items-center justify-between gap-3 font-bold">
            <span>Default Discord Share Card</span>
            <select
              value={settings.share_style}
              onChange={(e) => onPatchSettings({ share_style: e.target.value as AppSettings['share_style'] })}
              className="px-3 py-1.5 rounded-lg border text-xs font-bold"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <option value="arcade">5H · Arcade Podium &amp; Standings</option>
              <option value="foil">2H · Hearthstone Foil Trading Card</option>
            </select>
          </label>

          <label className="flex items-center gap-2.5 font-bold cursor-pointer">
            <input type="checkbox" checked={settings.motion} onChange={(e) => onPatchSettings({ motion: e.target.checked })} />
            Animate Debrief, Profile &amp; Arthas reactions
          </label>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 font-bold cursor-pointer">
              <input type="checkbox" checked={settings.sound_enabled} onChange={(e) => onPatchSettings({ sound_enabled: e.target.checked })} />
              Audio cues
            </label>
            <input
              type="range"
              min={0}
              max={100}
              disabled={!settings.sound_enabled}
              value={Math.round((settings.sound_volume ?? 0.4) * 100)}
              onChange={(e) => onPatchSettings({ sound_volume: Number(e.target.value) / 100 })}
              className="flex-1"
            />
            <span className="text-xs font-extrabold w-9 text-right" style={{ fontFamily: 'var(--font-mono)' }}>
              {Math.round((settings.sound_volume ?? 0.4) * 100)}%
            </span>
          </div>
        </div>
      </section>

      {/* 5. PRICES FROM THE WEB */}
      <section className="paper-card p-5 flex flex-col gap-3.5">
        <h2 className="text-lg font-extrabold flex items-center gap-2" style={{ fontFamily: 'var(--font-display)' }}>
          <Coins className="w-4 h-4" style={{ color: 'var(--gold)' }} />
          Prices from the Web (Auction House)
        </h2>

        <label className="flex items-center gap-2.5 text-sm font-bold cursor-pointer">
          <input type="checkbox" checked={settings.web_prices} onChange={(e) => onPatchSettings({ web_prices: e.target.checked })} />
          Look up auction prices on the web (off = 100% offline privacy)
        </label>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <label className="flex flex-col gap-1 font-bold">
            <span>Server</span>
            <select
              value={settings.web_server}
              onChange={(e) => onPatchSettings({ web_server: e.target.value as AppSettings['web_server'] })}
              className="px-2.5 py-2 rounded-lg border font-bold"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <option value="forever-us">Forever US</option>
              <option value="forever-eu">Forever EU</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 font-bold">
            <span>Realm</span>
            <select
              value={settings.web_realm}
              onChange={(e) => onPatchSettings({ web_realm: e.target.value as AppSettings['web_realm'] })}
              className="px-2.5 py-2 rounded-lg border font-bold"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <option value="pve">Normal</option>
              <option value="pvp">PvP</option>
              <option value="rp">Roleplay</option>
              <option value="rp-pvp">Roleplay PvP</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 font-bold">
            <span>Faction</span>
            <select
              value={settings.web_faction}
              onChange={(e) => onPatchSettings({ web_faction: e.target.value as AppSettings['web_faction'] })}
              className="px-2.5 py-2 rounded-lg border font-bold"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <option value="alliance">Alliance</option>
              <option value="horde">Horde</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-xs font-bold" htmlFor="undermine-key">Undermine API Key</label>
          <input
            id="undermine-key"
            type="password"
            value={undermineKey}
            onChange={(e) => setUndermineKey(e.target.value)}
            onBlur={() => onPatchSettings({ undermine_key: undermineKey.trim() })}
            placeholder="Optional personal API key"
            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border text-xs"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', fontFamily: 'var(--font-mono)' }}
          />
          <button
            type="button"
            disabled={priceBusy}
            onClick={handleLookupPrices}
            className="px-3.5 py-1.5 rounded-lg border text-xs font-extrabold cursor-pointer"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            {priceBusy ? 'Looking up...' : 'Look up prices now'}
          </button>
        </div>
        {priceNote && <p className="text-xs font-bold" style={{ color: 'var(--gold)' }}>{priceNote}</p>}
      </section>
    </div>
  );
}
