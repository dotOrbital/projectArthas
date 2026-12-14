import type {
  AppSettings,
  BootstrapPayload,
  DebriefPayload,
  DungeonPayload,
  FightDetailPayload,
  FightListItem,
  FoldersInfo,
  GroupPayload,
  HabitsPayload,
  LiveFightEvent,
  ProfilePayload,
  PullsPayload,
  SpellsPayload,
  StreakState,
  TimelinePayload,
  WeightsPayload,
} from './types';

function getToken(): string {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="arthas-token"]');
  const val = meta?.content || '';
  if (val && val !== '__ARTHAS_TOKEN__') return val;
  return new URLSearchParams(window.location.search).get('token') || '';
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { 'X-Arthas-Token': token } : {}),
  };
  const res = await fetch(path, { ...init, headers: { ...headers, ...(init?.headers as Record<string, string>) } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export const api = {
  bootstrap: () => req<BootstrapPayload>('/api/bootstrap'),
  reload: (saved?: string) => req<BootstrapPayload>('/api/reload', { method: 'POST', body: JSON.stringify(saved ? { saved } : {}) }),
  debrief: (runId: string, opts?: { guid?: string; fight?: number }) => {
    const p = new URLSearchParams();
    if (opts?.guid) p.set('guid', opts.guid);
    if (opts?.fight !== undefined && opts.fight >= 0) p.set('fight', String(opts.fight));
    const q = p.toString() ? `?${p.toString()}` : '';
    return req<DebriefPayload>(`/api/runs/${encodeURIComponent(runId)}/debrief${q}`);
  },
  group: (runId: string) => req<GroupPayload>(`/api/runs/${encodeURIComponent(runId)}/group`),
  pulls: (runId: string) => req<PullsPayload>(`/api/runs/${encodeURIComponent(runId)}/pulls`),
  spells: (runId: string, opts?: { guid?: string; scope?: 'all' | 'boss' | 'trash' }) => {
    const p = new URLSearchParams();
    if (opts?.guid) p.set('guid', opts.guid);
    if (opts?.scope) p.set('scope', opts.scope);
    const q = p.toString() ? `?${p.toString()}` : '';
    return req<SpellsPayload>(`/api/runs/${encodeURIComponent(runId)}/spells${q}`);
  },
  timeline: (runId: string, start?: number, end?: number) => {
    const q = start !== undefined && end !== undefined ? `?start=${start}&end=${end}` : '';
    return req<TimelinePayload>(`/api/runs/${encodeURIComponent(runId)}/timeline${q}`);
  },
  dungeon: (zone: string, kind?: string) => {
    const q = kind ? `?kind=${encodeURIComponent(kind)}` : '';
    return req<DungeonPayload>(`/api/dungeons/${encodeURIComponent(zone)}${q}`);
  },
  profile: (opts?: { gold?: number; times?: number }) => {
    const p = new URLSearchParams();
    if (opts?.gold !== undefined) p.set('gold', String(opts.gold));
    if (opts?.times !== undefined) p.set('times', String(opts.times));
    const q = p.toString() ? `?${p.toString()}` : '';
    return req<ProfilePayload>(`/api/profile${q}`);
  },
  habits: () => req<HabitsPayload>('/api/habits'),
  fights: () => req<{ fights: FightListItem[]; streak: StreakState }>('/api/fights'),
  fightDetail: (fightId: string) => req<FightDetailPayload>(`/api/fights/${encodeURIComponent(fightId)}`),
  renameItem: (id: string, name: string) =>
    req<{ id: string; name: string }>('/api/rename', { method: 'POST', body: JSON.stringify({ id, name }) }),
  deleteRun: (runId: string) =>
    req<{ deleted: string }>('/api/runs/delete', { method: 'POST', body: JSON.stringify({ run_id: runId }) }),
  setPlayerRole: (runId: string, guid: string, role: 'auto' | 'tank' | 'healer' | 'dps') =>
    req<{ run_id: string; guid: string; role: string; score: string }>('/api/runs/role', {
      method: 'POST',
      body: JSON.stringify({ run_id: runId, guid, role }),
    }),
  openHtmlDeck: (runId: string, guid?: string) =>
    req<{ opened: boolean; path: string }>('/api/runs/deck', {
      method: 'POST',
      body: JSON.stringify({ run_id: runId, guid: guid || null }),
    }),
  deleteFight: (id: string) =>
    req<{ deleted: string }>('/api/fights/delete', { method: 'POST', body: JSON.stringify({ id }) }),
  pinQuest: (runId: string) => req<{ quest: DebriefPayload['quest'] }>('/api/quests/pin', { method: 'POST', body: JSON.stringify({ run_id: runId }) }),
  clearQuest: () => req<{ quest: null }>('/api/quests/clear', { method: 'POST', body: '{}' }),
  updateSettings: (patch: Partial<AppSettings>) => req<AppSettings>('/api/settings', { method: 'POST', body: JSON.stringify(patch) }),
  folders: () => req<FoldersInfo>('/api/folders'),
  setFolders: (body: { wow?: string | null; logs?: string | null }) =>
    req<{ folders: FoldersInfo; settings: AppSettings }>('/api/folders', { method: 'POST', body: JSON.stringify(body) }),
  browseFolder: (kind: 'wow' | 'logs') =>
    req<{ cancelled: boolean; folders: FoldersInfo; settings?: AppSettings }>('/api/folders/browse', {
      method: 'POST',
      body: JSON.stringify({ kind }),
    }),
  importOldLogs: () => req<{ added: number; refreshed: number; note: string; fights_count: number }>('/api/logs/import', { method: 'POST', body: '{}' }),
  showOverlay: () => req<{ shown: boolean }>('/api/overlay/show', { method: 'POST', body: '{}' }),
  moveOverlay: (enabled: boolean) =>
    req<{ moving: boolean; spot: [number, number] | null }>('/api/overlay/move', { method: 'POST', body: JSON.stringify({ enabled }) }),
  weights: () => req<WeightsPayload>('/api/weights'),
  saveWeights: (role: string, values: Record<string, number>) =>
    req<WeightsPayload>('/api/weights', { method: 'POST', body: JSON.stringify({ role, values }) }),
  resetWeights: (role?: string) =>
    req<WeightsPayload>('/api/weights/reset', { method: 'POST', body: JSON.stringify(role ? { role } : {}) }),
  lookupPrices: () => req<{ note: string }>('/api/prices/lookup', { method: 'POST', body: '{}' }),
  sharePng: (name: string, pngBase64: string) =>
    req<{ saved: string; clipboard: boolean }>('/api/share/png', { method: 'POST', body: JSON.stringify({ name, png_base64: pngBase64 }) }),
};

export function subscribeEvents(handlers: {
  onLiveFight?: (ev: LiveFightEvent) => void;
  onReload?: () => void;
  onSettings?: (s: AppSettings) => void;
  onScoreWarmed?: (ev: { run_id: string; score: string }) => void;
}): () => void {
  const token = getToken();
  if (!token) return () => {};
  const es = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
  es.addEventListener('live_fight', (e) => {
    try {
      handlers.onLiveFight?.(JSON.parse((e as MessageEvent).data));
    } catch { /* ignore malformed frame */ }
  });
  es.addEventListener('reload', () => handlers.onReload?.());
  es.addEventListener('score_warmed', (e) => {
    try {
      handlers.onScoreWarmed?.(JSON.parse((e as MessageEvent).data));
    } catch { /* ignore */ }
  });
  es.addEventListener('settings_updated', (e) => {
    try {
      handlers.onSettings?.(JSON.parse((e as MessageEvent).data));
    } catch { /* ignore */ }
  });
  return () => es.close();
}
