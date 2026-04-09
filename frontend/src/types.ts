export type SourceOption = {
  key: string;
  label: string;
};

export type Stats = {
  event_count: number;
  show_count: number;
  new_event_count: number;
  new_show_count: number;
  recent_change_count: number;
  changed_show_count: number;
  by_source: Record<string, number>;
  by_genre: Record<string, number>;
};

export type LatestSync = {
  status: string;
  started_at: string;
  completed_at: string;
  error_message: string;
};

export type MetaResponse = {
  app_title: string;
  app_description: string;
  generated_at: string;
  generated_at_label: string;
  sources: SourceOption[];
  stats: Stats;
  months: string[];
  notes: string[];
  latest_sync: LatestSync;
};

export type ShowSummary = {
  id: string;
  title: string;
  short_title: string;
  genre: string;
  source: string;
  source_key: string;
  poster_url: string;
  detail_url: string;
  booking_url: string;
  cast_text: string;
  next_event_at: string;
  next_event_date: string;
  next_event_time: string | null;
  next_event_label: string;
  price_summary: string;
  status_summary: string;
  venue_summary: string;
  event_count: number;
  has_new_event: boolean;
  is_new_show: boolean;
  latest_change_at: string;
  latest_change_summary: string;
  change_count: number;
  recent_change_summaries: string[];
};

export type EventItem = {
  id: string;
  show_id: string;
  title: string;
  short_title: string;
  genre: string;
  source: string;
  source_key: string;
  venue: string;
  date: string;
  time: string | null;
  time_label: string;
  starts_at: string;
  status: string;
  price: string;
  booking_url: string;
  detail_url: string;
  poster_url: string;
  description: string;
  raw_time_desc: string;
  source_reference: string;
  cast_text: string;
  is_new: boolean;
  is_new_show: boolean;
};

export type ChangeItem = {
  id: string;
  show_id: string;
  source_key: string;
  show_title: string;
  show_short_title: string;
  show_source: string;
  show_poster_url: string;
  type: string;
  label: string;
  summary: string;
  detected_at: string;
  detected_at_label: string;
};

export type PriceSnapshotItem = {
  id: number;
  show_id: string;
  event_id: string;
  platform: string;
  price_summary: string;
  price_min: number | null;
  price_max: number | null;
  status: string;
  captured_at: string;
  date: string;
  time: string | null;
  time_label: string;
  venue: string;
  title: string;
  short_title: string;
};

export type SignalItem = {
  id: string;
  show_id: string | null;
  source_type: string;
  source_name: string;
  channel: string;
  title: string;
  summary: string;
  url: string;
  captured_at: string;
  published_at: string | null;
  credibility_level: string;
  match_status: string;
};

export type DaySummary = {
  date: string;
  event_count: number;
  show_ids: string[];
  source_keys: string[];
};

export type CalendarResponse = {
  generated_at: string;
  generated_at_label: string;
  sources: SourceOption[];
  months: string[];
  selected_month: string;
  selected_source_key: string;
  day_summaries: DaySummary[];
  events_by_date: Record<string, EventItem[]>;
};

export type ShowsResponse = {
  generated_at: string;
  generated_at_label: string;
  shows: ShowSummary[];
};

export type ShowDetailResponse = {
  generated_at: string;
  generated_at_label: string;
  show: ShowSummary;
  events: EventItem[];
  changes: ChangeItem[];
  price_snapshots: PriceSnapshotItem[];
  signals: SignalItem[];
};

export type ChangesResponse = {
  generated_at: string;
  generated_at_label: string;
  changes: ChangeItem[];
};

export type SignalsResponse = {
  generated_at: string;
  generated_at_label: string;
  signals: SignalItem[];
};

export type ThemeId =
  | "grand-stage"
  | "playbill-noir"
  | "matinee-romance"
  | "modern-experimental";

export type ThemeTypography = {
  display: string;
  body: string;
  label: string;
};

export type ThemeMotionPreset = {
  entry: string;
  emphasis: string;
  timeline: string;
};

export type ThemeTokens = {
  bgBase: string;
  bgAccent: string;
  bgGlow: string;
  surfaceHero: string;
  surfacePrimary: string;
  surfaceSecondary: string;
  surfaceElevated: string;
  surfaceNav: string;
  textMain: string;
  textSecondary: string;
  textMuted: string;
  textOnAccent: string;
  accentStrong: string;
  accentSoft: string;
  accentGold: string;
  borderSoft: string;
  borderStrong: string;
  shadowPanel: string;
  shadowCard: string;
  radiusPanel: string;
  radiusCard: string;
  radiusPill: string;
  fontDisplay: string;
  fontBody: string;
  fontLabel: string;
  motionEntry: string;
  motionEmphasis: string;
  motionTimeline: string;
};

export type ThemeDefinition = {
  id: ThemeId;
  name: string;
  shortName: string;
  description: string;
  typography: ThemeTypography;
  motion: ThemeMotionPreset;
  tokens: ThemeTokens;
};

export type UrgencyTone = "alert" | "watch" | "calm";

export type UrgencyTag = {
  label: string;
  tone: UrgencyTone;
  detail: string;
};

export type DashboardHeroModel = {
  syncStatusLabel: string;
  syncSummary: string;
  watchlistCount: number;
  recentChangeCount: number;
  highlightEvents: EventItem[];
  notes: string[];
};

export type FocusShowModel = {
  show: ShowSummary;
  urgency: UrgencyTag;
  primaryReason: string;
  secondarySummary: string;
  score: number;
};

export type ChangeTimelineGroup = {
  id: string;
  title: string;
  description: string;
  changes: ChangeItem[];
};

export type WatchlistBucket = {
  id: string;
  title: string;
  description: string;
  items: FocusShowModel[];
};

export type AppShellContext = {
  meta: MetaResponse | null;
  metaLoading: boolean;
  metaError: string;
  watchlistShowIds: string[];
  toggleWatchlist: (showId: string) => void;
};
