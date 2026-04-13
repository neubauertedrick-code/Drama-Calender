export type SourceOption = {
  key: string;
  label: string;
  kind?: string;
  city?: string;
  province?: string;
};

export type ConnectorOption = {
  key: string;
  label: string;
  kind: string;
  city: string;
  source_key: string;
  province?: string;
  rollout_stage?: string;
  status?: string;
  priority?: number;
  has_event_fetch?: boolean;
  has_signal_fetch?: boolean;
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
  by_category?: Record<string, number>;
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
  connectors: ConnectorOption[];
  cities: string[];
  categories: string[];
  venues: string[];
  districts: string[];
  connector_kinds: string[];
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
  category: string;
  source: string;
  source_key: string;
  connector_key: string;
  connector_kind: string;
  city: string;
  district: string;
  venue_name: string;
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
  platform_count: number;
  available_platforms: string[];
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
  category: string;
  source: string;
  source_key: string;
  connector_key: string;
  connector_kind: string;
  city: string;
  district: string;
  venue: string;
  venue_name: string;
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
  platform_name: string;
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

export type TicketTierItem = {
  label: string;
  price: number | null;
  price_text: string;
  status: string;
};

export type TicketingOfferItem = {
  id: string;
  show_id: string;
  event_id: string;
  source_key: string;
  connector_key: string;
  connector_kind: string;
  platform_key: string;
  platform_name: string;
  booking_url: string;
  seat_map_url: string;
  price_summary: string;
  price_min: number | null;
  price_max: number | null;
  status: string;
  captured_at: string;
  ticket_tiers: TicketTierItem[];
  date: string;
  time: string | null;
  time_label: string;
  venue_name: string;
  district: string;
  category: string;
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
  selected_city: string;
  selected_category: string;
  selected_venue_name: string;
  selected_district: string;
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
  ticketing_offers: TicketingOfferItem[];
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

export type EventSelectionStatus = "watch" | "bought" | "seen";

export type UserShowStatus = EventSelectionStatus;

export type UserShowState = {
  status: UserShowStatus;
  updated_at: string;
};

export type UserShowStateMap = Record<string, UserShowState>;

export type UserPreferences = {
  home_district: string;
  preferred_districts: string[];
  followed_people: string[];
  preferred_categories: string[];
};

export type AuthUser = {
  id: number;
  email: string;
  preferences: UserPreferences;
  theme_id: string;
  created_at: string;
  updated_at: string;
};

export type AuthSession = {
  access_token: string;
  token_type: string;
  user: AuthUser;
};

export type BufferDraftRow = {
  id: number;
  raw_line: string;
  normalized_title: string;
  normalized_date: string;
  normalized_time: string;
  venue_name: string;
  cast_text: string;
  notes: string;
  matched_event_id: string | null;
  match_status: "matched" | "unmatched" | "invalid";
  match_score: number;
  sort_order: number;
  canonical_event: EventItem | null;
  cast_members: string[];
};

export type BufferDraft = {
  id: number;
  raw_text: string;
  parse_status: string;
  created_at: string;
  updated_at: string;
  rows: BufferDraftRow[];
  detected_people: string[];
};

export type BufferDraftSummary = {
  id: number;
  parse_status: string;
  created_at: string;
  updated_at: string;
  row_count: number;
  matched_count: number;
  unmatched_count: number;
  invalid_count: number;
  raw_text_preview: string;
};

export type UserEventSelection = {
  id: number;
  canonical_event_id: string | null;
  source_draft_row_id: number | null;
  status: EventSelectionStatus;
  title_snapshot: string;
  date_snapshot: string;
  time_snapshot: string | null;
  venue_snapshot: string;
  city_snapshot: string;
  district_snapshot: string;
  cast_snapshot: string;
  created_at: string;
  updated_at: string;
  canonical_event: EventItem | null;
};

export type BufferImportResponse = {
  draft: BufferDraft;
  imported_count: number;
  selections: UserEventSelection[];
};

export type MeSettingsResponse = {
  user: AuthUser;
};

export type EventSelectionsResponse = {
  selections: UserEventSelection[];
};

export type PersonalCalendarView = "list" | "overview" | "week";

export type HomeSummaryModel = {
  today_label: string;
  week_event_count: number;
  watch_count: number;
  bought_count: number;
};

export type HomeEventCardModel = {
  event: EventItem;
  status: UserShowStatus | null;
  countdown_label: string;
};

export type HomeReminderModel = {
  show: ShowSummary;
  status: UserShowStatus;
  title: string;
  detail: string;
  countdown_label: string;
};

export type CalendarCellModel = {
  date: string;
  event_count: number;
  marker_label: string;
  marker_tone: UserShowStatus | "soon" | null;
};

export type PersonalCalendarListItem = {
  event: EventItem;
  status: UserShowStatus;
  countdown_label: string;
  is_today: boolean;
};

export type PersonalCalendarMonthCell = {
  date: string;
  event_count: number;
  bought_count: number;
  watch_count: number;
  marker_label: string;
  marker_tone: UserShowStatus | null;
};

export type PersonalCalendarWeekLaneItem = {
  event: EventItem;
  status: UserShowStatus;
  date: string;
  start_minutes: number;
  duration_minutes: number;
  all_day: boolean;
};

export type PersonalShowCardModel = {
  show: ShowSummary;
  status: UserShowStatus;
  primary_label: string;
  secondary_label: string;
  updated_at: string;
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

export type AssistantInterpretation = {
  people: string[];
  categories: string[];
  districts: string[];
  venue_names: string[];
  months: string[];
  keywords: string[];
  fallback_used: boolean;
};

export type AssistantCoverage = {
  show_count: number;
  future_event_count: number;
};

export type AssistantMonthBucket = {
  month: string;
  label: string;
  event_count: number;
  show_count: number;
  sample_dates: string[];
  headline: string;
};

export type AssistantRecommendation = {
  show: ShowSummary;
  matched_events: EventItem[];
  match_score: number;
  reason_tags: string[];
  relevance_reason: string;
};

export type AssistantResponse = {
  generated_at: string;
  generated_at_label: string;
  query: string;
  summary: string;
  interpretation: AssistantInterpretation;
  coverage: AssistantCoverage;
  suggested_month: string;
  suggested_filters: {
    month: string;
    category: string;
    district: string;
    venue_name: string;
  };
  month_buckets: AssistantMonthBucket[];
  recommendations: AssistantRecommendation[];
  follow_up_suggestions: string[];
};

export type AppShellContext = {
  meta: MetaResponse | null;
  metaLoading: boolean;
  metaError: string;
  authLoading: boolean;
  isAuthenticated: boolean;
  authUser: AuthUser | null;
  eventSelectionsLoading: boolean;
  userEventSelections: UserEventSelection[];
  showStateById: UserShowStateMap;
  preferences: UserPreferences;
  getShowState: (showId: string) => UserShowState | null;
  getShowStatus: (showId: string) => UserShowStatus | null;
  getEventSelectionByEventId: (eventId: string) => UserEventSelection | null;
  setShowStatus: (showId: string, status: UserShowStatus) => void;
  clearShowStatus: (showId: string) => void;
  setPreferences: (preferences: UserPreferences) => void;
  register: (email: string, password: string) => Promise<AuthSession>;
  login: (email: string, password: string) => Promise<AuthSession>;
  logout: () => void;
  saveSettings: (payload: { preferences?: UserPreferences; theme_id?: string }) => Promise<AuthUser>;
  refreshEventSelections: (filters?: { month?: string; status?: EventSelectionStatus }) => Promise<UserEventSelection[]>;
  updateEventSelectionStatus: (selectionId: number, status: EventSelectionStatus) => Promise<UserEventSelection>;
  watchlistShowIds: string[];
  toggleWatchlist: (showId: string) => void;
};
