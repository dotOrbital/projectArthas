export type MascotPose = 'paladin-cheer' | 'paladin-wink' | 'lich-peek' | 'lich-facepalm';

export interface ArthasMood {
  persona: 'paladin' | 'contested' | 'lich';
  pose: MascotPose;
  tag: string;
  line: string;
  light_pct: number;
}

export interface StreakState {
  current: number;
  best: number;
  tier: 'spark' | 'flame' | 'frostfire' | 'unstoppable';
}

export interface CoachQuest {
  id: string;
  title: string;
  category: string;
  tier: 'live' | 'run';
  target: number;
  progress: number;
  spell: string | null;
  points_at_stake: number;
  damage_at_stake: string | null;
  run_id: string | null;
  pinned_at: string;
  thawed: boolean;
  completed_at: string | null;
}

export interface FixItem {
  title: string;
  points: number;
  category: string;
  culprit?: string;
  how?: string;
  payoff?: string;
  damage?: string | null;
}

export interface ReplayMoment {
  kind?: string;
  label?: string;
  title?: string;
  timestamp?: string;
  time?: string;
  pull?: string | number;
  summary?: string;
  detail?: string;
  description?: string;
  impact?: string;
}

export interface MeasureItem {
  name: string;
  score: number | null;
  ink: string;
  reason: string;
  on_target: boolean;
}

export interface LostItem {
  name: string;
  points: number;
  ink: string;
}

export interface FightCell {
  index: number;
  at: string;
  label: string;
  score: number | null;
  grade: string;
  boss: boolean;
  died: boolean;
  start: number;
  end: number;
  killed?: boolean | null;
  duration?: number;
}

export interface PlayerOption {
  guid: string;
  name: string;
  label: string;
  is_me: boolean;
  role: string;
  cls: string | null;
  rank: number | null;
}

export interface DebriefPayload {
  run_id: string;
  guid?: string;
  is_me?: boolean;
  fight_index?: number;
  title: string;
  zone: string;
  custom_name?: string;
  started: string;
  duration: number;
  combat_time: number;
  role: string;
  ruleset?: 'forever' | 'midnight' | string;
  players?: PlayerOption[];
  zoom?: [number, number] | null;
  view: {
    total: string;
    grade: string;
    raw_grade?: string;
    penalty_steps?: number;
    penalty_note?: string;
    intermediate_grade?: string;
    intermediate_score?: string;
    caption?: string;
    role: string;
    note: string;
    verdict: string;
    fix: FixItem | null;
    next_fixes: FixItem[];
    measures: MeasureItem[];
    lost: LostItem[];
    earned: number;
    fights: FightCell[];
    review: number[];
    strengths?: string[];
    three_moments?: ReplayMoment[];
    meter_parity_pct?: number;
    sanity_ok?: boolean;
    has_html_deck?: boolean;
    auto_share?: [string, number] | null;
  };
  mood: ArthasMood;
  streak: StreakState;
  quest: CoachQuest | null;
  quest_just_thawed?: boolean;
}

export interface OverlayCard {
  name: string;
  at: string;
  length: string;
  kind: string;
  efficiency: number | null;
  clean: boolean;
  verdict: string;
  gap: [string, string] | null;
  chips: string[];
  boss: boolean;
  big: string;
  caption: string;
  died: boolean;
  updated: boolean;
}

export interface LiveFightEvent {
  card: OverlayCard;
  mood: ArthasMood;
  streak: StreakState;
  quest: CoachQuest | null;
  quest_progressed: boolean;
  quest_thawed: boolean;
  show_overlay: boolean;
  compact: boolean;
}

export interface PlayerCard {
  rank: number;
  name: string;
  role: string;
  you: boolean;
  mvp: boolean;
  reason: string;
  plus: [string, string][];
  minus: [string, string][];
  points: number;
  score: number;
  grade: string;
  intermediate_grade?: string;
  intermediate_score?: number;
  penalty_steps?: number;
  breakdown?: string;
  cls?: string | null;
  who: string;
  guid?: string;
  pillars?: [string, number | null, number][];
  dps?: number;
  hps?: number;
  total_damage?: number;
  total_healing?: number;
  deaths?: number;
  interrupts?: number;
  dispels?: number;
  awards?: [string, boolean, string][];
  saves_badge?: string;
  saves_tip?: string;
}

export interface GroupPayload {
  run_id: string;
  zone: string;
  of_line?: string;
  view: {
    place: number | null;
    of: number;
    behind_next: number | null;
    behind_mvp: number | null;
    reason: string;
    move_up: [string, string] | null;
    death_at?: number | null;
    podium: PlayerCard[];
    cards: PlayerCard[];
    meter_parity_pct?: number;
    awards?: [string, string, string, string, boolean][];
  };
}

export interface PullRow {
  n: number;
  at: string;
  start: number;
  end: number;
  label: string;
  boss: boolean;
  mobs: number;
  packs: number;
  extra_packs: number;
  pulled_by: string | null;
  you_pulled: boolean;
  how: string;
  length_s: number;
  gap_before_s: number | null;
  you_died: boolean;
  hp: number | null;
  mana: number | null;
  died: string[];
}

export interface PullsPayload {
  run_id: string;
  zone: string;
  fix_plate: [string, string | null, string | null, string | null];
  safety: [string, string, string][];
  slide_note: string | null;
  view: {
    rows: PullRow[];
    total: number;
    verdict: string;
    fix: PullRow | null;
    under_half_hp: number;
    lowest_hp: [number, string] | null;
    under_half_mana: string[];
    joined: number;
    you_pulled: string[];
    pullers: [string | null, number][];
    breaks: [string, string, number][];
    slide: [number, number, number, string, string] | null;
  };
}

export interface AbilityRow {
  name: string;
  note: string | null;
  casts: number;
  refused: number;
  refused_share: number | null;
  damage: number;
  share: number;
  per_min: number | null;
  crit: number | null;
  healing: number;
  overheal_share: number;
  auto: number | null;
  evidence: string[];
}

export interface SpellsPayload {
  run_id: string;
  zone: string;
  guid: string;
  scope: 'all' | 'boss' | 'trash';
  players: PlayerOption[];
  view: {
    total_damage: number;
    dps: number;
    total_healing: number;
    hps: number;
    healer: boolean;
    verdict: string;
    fix: [string, string, string] | null;
    next_rows: [string, string][];
    damage_rows: AbilityRow[];
    healing_rows: AbilityRow[];
    buff_rows: AbilityRow[];
    all_rows: AbilityRow[];
    show: [number, number, string] | null;
    refused_most: string | null;
  };
}

export interface TimelineFightOpt {
  index: number;
  label: string;
  name?: string;
  at?: string;
  duration?: number;
  start: number;
  end: number;
  boss: boolean;
  killed?: boolean | null;
  died?: boolean;
}

export interface TimelinePayload {
  run_id: string;
  zone: string;
  role: string;
  duration: number;
  window: [number, number];
  idle: {
    moments: [number, number][];
    big: string;
    verdict: string;
    gaps: string;
    plate: [string, string | null, string | null];
    rows: [string, string, number][];
  };
  answer: {
    big: string;
    unit: string;
    verdict: string;
    count: number;
    dips_caption: string;
    rows: [string, string, number, string][];
    quiet: [string, string][];
    more_quiet: number;
  } | null;
  fights: TimelineFightOpt[];
  lanes: {
    pulls: { start: number; end: number; label: string; boss: boolean; mobs: number }[];
    deaths: { t: number; name: string; you: boolean; cls: string | null }[];
    wipes: { start: number; end: number }[];
    busy: [number, number][];
    idle_gaps: [number, number][];
    moving: [number, number][];
    casts: { start: number; end: number; spell: string; result: string }[];
    fails: { t: number; spell: string }[];
    spells: { start: number; end: number; spell: string; target: string }[];
    dips: { start: number; end: number; who: string; response: number | null; covered: boolean }[];
    hp_me: [number, number][];
    hp_tank: [number, number][];
    tank_name: string | null;
  };
}

export interface DungeonVisit {
  when: string;
  run_id: string;
  length: number | null;
  combat: number | null;
  score: number | null;
  grade: string;
  bosses: string;
  deaths: number | null;
  wipes: number | null;
  categories: Record<string, number>;
  lost: Record<string, number>;
  note: string;
  pieces: number;
  role: string;
  card_score: number | null;
}

export interface BossRow {
  name: string;
  today: number | null;
  grade: string;
  kill_s: number | null;
  dps: number | null;
  share: number | null;
  lost: [string, number][];
  history: (number | null)[];
  best: [number, string] | null;
  missed: string[];
  fight: [number, number] | null;
  killed: boolean;
}

export interface DungeonRecord {
  name: string;
  value: string;
  when: string;
  today: string;
  status: string;
  new_today: boolean;
  note: string;
}

export interface DungeonPayload {
  zone: string;
  kind: string;
  meta: string;
  trend_note: string | null;
  history: {
    view: {
      visits: DungeonVisit[];
      best: DungeonVisit | null;
      last: DungeonVisit | null;
      trend: number | null;
      recurring: [string, number, number, number] | null;
      series: Record<string, (number | null)[]>;
    };
    plate: [string, string | null];
  };
  bosses: {
    rows: BossRow[];
    weakest: BossRow | null;
    avg: number | null;
    caption: string | null;
    verdict: string;
    last_run_id: string | null;
  };
  records: {
    rows: DungeonRecord[];
    within: [string, string] | null;
    verdict: string;
    plate: [string, string | null];
  };
}

export interface PvpCombatant {
  guid: string;
  name: string;
  cls: string | null;
  ilvl: number | null;
  max_hp: number | null;
  damage_dealt: number;
  damage_taken: number;
  healing_done: number;
  cc_landed: number;
  interrupts: number;
  dispels: number;
  trinket_used: boolean;
  lowest_hp_pct: number | null;
  died: boolean;
}

export interface PvpAlly {
  name: string;
  cls: string | null;
  damage: number;
  healing: number;
  cc: number;
}

export interface PvpExchange {
  t: number;
  at: string;
  side: 'you' | 'foe' | 'ally';
  actor: string;
  target: string;
  kind: 'attack' | 'dot' | 'cc' | 'trinket' | 'interrupt' | 'dispel' | 'heal' | 'defensive' | 'miss' | 'fail' | 'aura_end' | 'death';
  spell: string;
  detail: string;
  amount: number | null;
  crit: boolean;
  your_hp: number | null;
  foe_hp: number | null;
}

export interface PvpRecap {
  outcome_label: string;
  narrative: string;
  you: PvpCombatant;
  opponents: PvpCombatant[];
  allies: PvpAlly[];
  exchanges: PvpExchange[];
}

export interface FightListItem {
  id: string;
  custom_name?: string;
  raw: Record<string, unknown>;
  card: OverlayCard;
  mood: ArthasMood;
}

export interface FightDetailPayload {
  id: string;
  custom_name?: string;
  card: OverlayCard;
  mood: ArthasMood;
  run_match: { run_id: string; zone: string; start: number; end: number } | null;
  view: {
    name: string;
    when: string;
    zone: string;
    kind: string;
    efficiency: number | null;
    big: string;
    unit: string | null;
    caption: string;
    verdict: string;
    duration: string;
    result: string;
    figures: [string, string][];
    gap: [string, string] | null;
    rows: [string, string, number][];
    left_on_table: number | null;
    went_well: string[];
    also: string[];
    pull: [string, string][];
    danger: [string, string][];
    group: [string, number, number, boolean][] | null;
    group_line: string | null;
    auto_share: [string, number] | null;
    pvp_recap?: PvpRecap | null;
  };
}

export interface HabitsPayload {
  streak: StreakState;
  habits: {
    title: string;
    meta: string;
    recent: number | null;
    before: number | null;
    caption: string;
    chip: string | null;
    verdict: string;
    fix: [string, string | null, string] | null;
    figures: [string, string][];
    trend: number[];
    split_at: number | null;
    levels: [number, number][];
    gear_changes: number[];
    groups: [string, [string, string, boolean][]][];
  } | null;
}

export interface ProfileRow {
  name: string;
  value: string;
  unit: string;
  note: string;
  ink: string;
  bar: number | null;
  chip: string | null;
  mark: string | null;
  casts: string;
  grade: string;
  letter: string;
}

export interface ProfileTraitRow {
  key: string;
  name: string;
  value: string;
  unit: string;
  line: string;
  bar: number;
  tier: string;
  ends: [string, string];
  tip: string;
  ink: string;
}

export interface ProfilePayload {
  streak: StreakState;
  quests_completed: number;
  profile: {
    title: string;
    meta: string;
    need: string | null;
    need_line: string;
    crest: { who: string; title: string; second: string; deeds: string[] } | null;
    outdated: string;
    ring: string | null;
    ring_key: string | null;
    card: ProfileRow[];
    traits_title: string;
    traits: [string, ProfileTraitRow[]][];
    hero: string;
    hero_unit: string;
    hero_ink: string;
    caption: string;
    chip: string | null;
    chip_ink: string;
    label: string;
    before: string | null;
    plate: {
      title: string;
      figure: string;
      caption: string;
      why: string;
      button: string;
      next: [string, string][];
      tab: string;
    } | null;
    sig_header: string;
    signature: ProfileRow[];
    opener: string;
    opener_note: string;
    spells_title: string;
    spells_header: string;
    spells: [string, string, string][];
    hands: ProfileRow[];
    roles: ProfileRow[];
    places: ProfileRow[];
    time: {
      total?: string;
      note?: string;
      say?: string;
      bars?: { name: string; value: string; share: number; ink: string }[];
      parts?: [string, string, number, string][];
    };
    trade: {
      need: string;
      say: string;
      cap: string;
      rows: { name: string; value: string; unit: string; note: string; ink: string }[];
      ledger: { name: string; value: string; width: number; ink: string }[];
      note: string;
    };
    sheet: {
      taken: string;
      need: string;
      ink: string;
      ladder: {
        mean: string;
        verdict: string;
        lo: number;
        hi: number;
        at: number;
        marks: [number, number, [string, string][]][];
        rarities: [string, string, number][];
      } | null;
      gear: {
        slot: string;
        name: string;
        ink: string;
        rarity: string;
        level: string;
        stats: string;
        text: string[];
        flags: string[];
        empty: boolean;
      }[];
      wear: string;
      stats: [string, { name: string; value: string; note: string; bar: number | null; estimate: boolean }[]][];
      lead: string;
      abilities: { name: string; casts: string; share: string; bar: number | null; flag: string }[];
      idle: string;
      talents: { name: string; rank: number; of: number }[];
      talents_note: string;
      legacy: { name: string; rank: number; of: number }[];
      legacy_note: string;
      partly: string;
      worth_note: string;
    };
    upgrades: {
      need: string;
      say: string;
      cap: string;
      rows: {
        name: string;
        ink: string;
        slot: string;
        price: string;
        gain: string;
        points: string;
        per_gold: string;
        source: string;
        tip: string;
        compared: boolean;
      }[];
      hidden: string;
      web: string;
      gold: number;
      most: number;
      times: number;
    };
    earlier_title: string;
    earlier: { dates: string; label: string; role: string; deaths: string; cooldowns: string; stats: string }[];
  } | null;
}

export interface FoldersInfo {
  wow: string;
  logs: string;
  wow_found: boolean;
  logs_found: boolean;
  using_default_logs: boolean;
  saved_count: number;
}

export interface WeightsPayload {
  roles: string[];
  ruleset?: string;
  rulesets?: string[];
  weights: Record<string, Record<string, number>>;
  defaults: Record<string, Record<string, number>>;
}

export interface AppSettings {
  ruleset?: 'forever' | 'midnight';
  web_theme: string;
  web_mode: 'day' | 'night' | 'auto';
  motion: boolean;
  sound_enabled: boolean;
  sound_volume: number;
  overlay: boolean;
  overlay_compact: boolean;
  overlay_dungeons: boolean;
  overlay_keep: boolean;
  overlay_seconds: number;
  overlay_side: 'left' | 'right';
  overlay_spot: [number, number] | null;
  share_style: 'arcade' | 'foil';
  wow_folder: string | null;
  logs_folder: string | null;
  web_prices: boolean;
  web_server: 'forever-us' | 'forever-eu';
  web_realm: 'pve' | 'pvp' | 'rp' | 'rp-pvp';
  web_faction: 'alliance' | 'horde';
  undermine_key: string;
}

export interface BootstrapPayload {
  characters: { name: string; path: string; active: boolean }[];
  runs: {
    id: string;
    zone: string;
    kind: string;
    label: string;
    custom_name: string;
    started: string;
    score: string;
    player_name: string;
  }[];
  active_run_id: string | null;
  active_mode: string;
  settings: AppSettings;
  folders?: FoldersInfo;
  streak: StreakState;
  quest: CoachQuest | null;
  quests_completed: number;
  fights_count: number;
}
