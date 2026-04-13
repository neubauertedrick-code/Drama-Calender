import {
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEventHandler,
  type PointerEvent as ReactPointerEvent,
  type PointerEventHandler,
} from "react";
import { Link } from "react-router-dom";
import { AvatarEntry } from "../components/AvatarEntry";
import { useAppShellContext } from "../components/useAppShellContext";
import { buildChangePreview, buildPersonalCalendarListItems, getMonthWindowKeys, getTodayKey } from "../lib/dashboard";
import {
  getLunarDateValue,
  getLunarDayOptions,
  getLunarLabel,
  getLunarMonthOptions,
  getSolarDateKeyFromLunarDate,
  type LunarDayOption,
  type LunarMonthOption,
} from "../lib/lunar";
import { api } from "../lib/api";
import { LoggedInCalendarPage } from "./LoggedInCalendarPage";
import type { CalendarResponse, ChangeItem, PersonalCalendarListItem, UserShowStateMap } from "../types";

type HomeCalendarMode = "week" | "month";
type HomeDatePickerMode = "solar" | "lunar";
type HomeTicketGroupKey = "bought" | "watch";

type HomeMonthPosterSliceModel = {
  id: string;
  posterUrl: string;
  fallbackLabel: string;
};

type HomeCalendarCellModel = {
  date: string;
  dayLabel: string;
  lunarLabel: string;
  boughtCount: number;
  posterSlices: HomeMonthPosterSliceModel[];
  isOutsideMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
};

type HomeCalendarRowModel = {
  id: string;
  cells: HomeCalendarCellModel[];
  containsSelectedDate: boolean;
};

type HomeAlertStripModel = {
  label: string;
  message: string;
  isPlaceholder: boolean;
};

type HomeHeaderDateModel = {
  dayLabel: string;
  monthLabel: string;
  yearLabel: string;
  weekdayLabel: string;
  lunarLabel: string;
  fullLabel: string;
};

type HomeTicketCardModel = {
  id: string;
  groupKey: HomeTicketGroupKey;
  showId: string;
  posterUrl: string;
  title: string;
  venueLabel: string;
  timeLabel: string;
  seatLabel: string;
  statusLabel: string;
  actionLabel: string | null;
};

type HomeTicketGroupModel = {
  key: HomeTicketGroupKey;
  title: string;
  countLabel: string;
  cards: HomeTicketCardModel[];
};

type HomeCalendarRowLayout = {
  height: number;
  opacity: number;
  reveal: number;
  top: number;
  translateY: number;
};

type HomeDataClient = {
  getCalendar: (month: string) => Promise<CalendarResponse | null>;
  getChanges: () => Promise<ChangeItem[]>;
};

type HomeSceneProps = {
  showStateById: UserShowStateMap;
  client: HomeDataClient;
  todayKey?: string;
  initialSelectedDate?: string;
  initialMonthCalendars?: Record<string, CalendarResponse | null>;
  initialChanges?: ChangeItem[];
  changesLinkTo?: string;
  buildShowLinkTo?: (showId: string) => string;
};

type SolarPickerState = {
  year: number;
  month: number;
  day: number;
};

type LunarPickerState = {
  year: number;
  month: number;
  day: number;
  isLeap: boolean;
};

type PickerOption = {
  key: string;
  label: string;
};

type PickerColumnProps = {
  label: string;
  columnKey: string;
  options: PickerOption[];
  activeKey: string;
  onSelect: (key: string) => void;
};

type HomeDatePickerSheetProps = {
  isOpen: boolean;
  mode: HomeDatePickerMode;
  previewLabel: string;
  solarYearOptions: number[];
  solarState: SolarPickerState;
  solarDayOptions: number[];
  lunarMonthOptions: LunarMonthOption[];
  lunarDayOptions: LunarDayOption[];
  lunarState: LunarPickerState;
  onClose: () => void;
  onConfirm: () => void;
  onModeChange: (mode: HomeDatePickerMode) => void;
  onSolarYearChange: (value: number) => void;
  onSolarMonthChange: (value: number) => void;
  onSolarDayChange: (value: number) => void;
  onLunarYearChange: (value: number) => void;
  onLunarMonthChange: (value: LunarMonthOption) => void;
  onLunarDayChange: (value: number) => void;
};

const CALENDAR_DRAG_DISTANCE = 220;
const CALENDAR_DRAG_THRESHOLD = 6;
const CALENDAR_SNAP_THRESHOLD = 0.48;
const CALENDAR_FLICK_VELOCITY = 0.55;
const CALENDAR_WEEK_CELL_HEIGHT = 96;
const CALENDAR_MONTH_CELL_HEIGHT = 62;
const CALENDAR_MONTH_ROW_GAP = 8;
const CALENDAR_ROW_REVEAL_DELAY = 0.14;
const CALENDAR_ROW_TRANSLATE = 12;
const HOME_DATE_PICKER_YEAR_SPAN_BEFORE = 4;
const HOME_DATE_PICKER_YEAR_SPAN_AFTER = 8;

type CalendarDragSession = {
  pointerId: number;
  startY: number;
  startProgress: number;
  startTime: number;
  hasDragged: boolean;
};

const CHINESE_WEEKDAY_LABELS = ["一", "二", "三", "四", "五", "六", "日"] as const;

const fullDateFormatter = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "long",
});

const weekdayFormatter = new Intl.DateTimeFormat("zh-CN", {
  weekday: "short",
});

function getDateValue(value: string) {
  return new Date(`${value}T12:00:00`);
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMonthKey(value: string) {
  return value.slice(0, 7);
}

function getWeekdayIndexMondayFirst(value: string) {
  return (getDateValue(value).getDay() + 6) % 7;
}

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function clampDay(value: number, maxDay: number) {
  return Math.max(1, Math.min(value, maxDay));
}

function buildCalendarGridDateKeys(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);
  const start = new Date(firstDay);
  const end = new Date(lastDay);

  start.setDate(firstDay.getDate() - getWeekdayIndexMondayFirst(toDateKey(firstDay)));
  end.setDate(lastDay.getDate() + (6 - getWeekdayIndexMondayFirst(toDateKey(lastDay))));

  const dates: string[] = [];
  const cursor = new Date(start);

  while (cursor <= end) {
    dates.push(toDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return dates;
}

function chunkByWeek<T>(items: T[]) {
  const rows: T[][] = [];

  for (let index = 0; index < items.length; index += 7) {
    rows.push(items.slice(index, index + 7));
  }

  return rows;
}

function formatHeaderDay(value: string) {
  return String(getDateValue(value).getDate());
}

function formatHeaderMonth(value: string) {
  return `${getDateValue(value).getMonth() + 1}月`;
}

function formatHeaderYear(value: string) {
  return String(getDateValue(value).getFullYear());
}

function formatHeaderWeekday(value: string) {
  return weekdayFormatter.format(getDateValue(value)).replace("星期", "周");
}

function formatLongDate(value: string) {
  return fullDateFormatter.format(getDateValue(value));
}

function formatDayLabel(value: string) {
  return String(getDateValue(value).getDate());
}

function formatTimeLabel(value?: string | null) {
  return value || "时间待定";
}

function toPosterFallbackLabel(title: string) {
  const compact = title.replace(/\s+/g, "");
  return compact.slice(0, 2).toUpperCase();
}

function buildAlertStripModel(changes: ChangeItem[]) {
  const [priorityChange] = buildChangePreview(changes, 1);

  if (priorityChange) {
    return {
      label: "变化提醒",
      message: priorityChange.summary,
      isPlaceholder: false,
    } satisfies HomeAlertStripModel;
  }

  return {
    label: "暂无变化",
    message: "目前没有新的重要变化，提醒位会在有变化时主动抬高优先级。",
    isPlaceholder: true,
  } satisfies HomeAlertStripModel;
}

function groupBoughtItemsByDate(items: PersonalCalendarListItem[]) {
  const map = new Map<string, PersonalCalendarListItem[]>();

  for (const item of items) {
    const group = map.get(item.event.date);
    if (group) {
      group.push(item);
      continue;
    }
    map.set(item.event.date, [item]);
  }

  return map;
}

function sortCalendarItemsByTime(items: PersonalCalendarListItem[]) {
  return [...items].sort((left, right) => {
    const leftTime = left.event.time || "99:99";
    const rightTime = right.event.time || "99:99";
    return leftTime.localeCompare(rightTime);
  });
}

function buildCalendarRows(
  gridDates: string[],
  selectedMonthKey: string,
  selectedDate: string,
  todayKey: string,
  boughtItemsByDate: Map<string, PersonalCalendarListItem[]>,
) {
  const cells = gridDates.map((date) => {
    const boughtItems = sortCalendarItemsByTime(boughtItemsByDate.get(date) ?? []);

    return {
      date,
      dayLabel: formatDayLabel(date),
      lunarLabel: getLunarLabel(date),
      boughtCount: boughtItems.length,
      posterSlices: boughtItems.map((item) => ({
        id: item.event.id,
        posterUrl: item.event.poster_url,
        fallbackLabel: toPosterFallbackLabel(item.event.short_title || item.event.title),
      })),
      isOutsideMonth: !date.startsWith(selectedMonthKey),
      isToday: date === todayKey,
      isSelected: date === selectedDate,
    } satisfies HomeCalendarCellModel;
  });

  return chunkByWeek(cells).map((row, index) => ({
    id: `${row[0]?.date ?? index}`,
    cells: row,
    containsSelectedDate: row.some((cell) => cell.isSelected),
  })) satisfies HomeCalendarRowModel[];
}

function getRowRevealProgress(progress: number, distanceFromAnchor: number) {
  if (distanceFromAnchor === 0) {
    return 1;
  }

  const delay = Math.min(distanceFromAnchor * CALENDAR_ROW_REVEAL_DELAY, 0.42);
  if (progress <= delay) {
    return 0;
  }

  return Math.min(1, (progress - delay) / (1 - delay));
}

function buildHeaderDateModel(dateKey: string) {
  const lunarValue = getLunarDateValue(dateKey);

  return {
    dayLabel: formatHeaderDay(dateKey),
    monthLabel: formatHeaderMonth(dateKey),
    yearLabel: formatHeaderYear(dateKey),
    weekdayLabel: formatHeaderWeekday(dateKey),
    lunarLabel: lunarValue ? `${lunarValue.monthLabel}${lunarValue.dayLabel}` : "",
    fullLabel: formatLongDate(dateKey),
  } satisfies HomeHeaderDateModel;
}

function buildTicketCards(items: PersonalCalendarListItem[], groupKey: HomeTicketGroupKey) {
  return sortCalendarItemsByTime(items).map((item) => ({
    id: item.event.id,
    groupKey,
    showId: item.event.show_id,
    posterUrl: item.event.poster_url,
    title: item.event.short_title || item.event.title,
    venueLabel: item.event.venue_name || item.event.venue || "场馆待定",
    timeLabel: formatTimeLabel(item.event.time),
    seatLabel: groupKey === "bought" ? "座位待同步" : "待购票后同步",
    statusLabel: groupKey === "bought" ? "已买" : "未买",
    actionLabel: groupKey === "bought" ? "查看凭证" : null,
  })) satisfies HomeTicketCardModel[];
}

function buildTicketGroups(boughtItems: PersonalCalendarListItem[], watchItems: PersonalCalendarListItem[]) {
  const groups: HomeTicketGroupModel[] = [];
  const boughtCards = buildTicketCards(boughtItems, "bought");
  const watchCards = buildTicketCards(watchItems, "watch");

  if (boughtCards.length) {
    groups.push({
      key: "bought",
      title: "已买",
      countLabel: `${boughtCards.length} 场`,
      cards: boughtCards,
    });
  }

  if (watchCards.length) {
    groups.push({
      key: "watch",
      title: "想看未买",
      countLabel: `${watchCards.length} 场`,
      cards: watchCards,
    });
  }

  return groups;
}

function defaultBuildShowLinkTo(showId: string) {
  return `/shows/${encodeURIComponent(showId)}`;
}

function getSolarPickerState(dateKey: string): SolarPickerState {
  const date = getDateValue(dateKey);
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  };
}

function getLunarPickerState(dateKey: string): LunarPickerState {
  const lunarValue = getLunarDateValue(dateKey);
  if (!lunarValue) {
    const solarState = getSolarPickerState(dateKey);
    return {
      year: solarState.year,
      month: solarState.month,
      day: solarState.day,
      isLeap: false,
    };
  }

  return {
    year: lunarValue.year,
    month: lunarValue.month,
    day: lunarValue.day,
    isLeap: lunarValue.isLeap,
  };
}

function getSolarDateKeyFromSolarState(state: SolarPickerState) {
  return toDateKey(new Date(state.year, state.month - 1, state.day));
}

function getSolarYearOptions(baseYear: number) {
  return Array.from(
    { length: HOME_DATE_PICKER_YEAR_SPAN_BEFORE + HOME_DATE_PICKER_YEAR_SPAN_AFTER + 1 },
    (_, index) => baseYear - HOME_DATE_PICKER_YEAR_SPAN_BEFORE + index,
  );
}

function buildPreviewDateLabel(dateKey: string, pickerMode: HomeDatePickerMode) {
  if (pickerMode === "solar") {
    return formatLongDate(dateKey);
  }

  const lunarValue = getLunarDateValue(dateKey);
  if (!lunarValue) {
    return formatLongDate(dateKey);
  }

  return `${lunarValue.yearLabel}${lunarValue.monthLabel}${lunarValue.dayLabel}`;
}

function buildPickerOptions(values: Array<number | string>, formatter: (value: number | string) => string) {
  return values.map((value) => ({
    key: String(value),
    label: formatter(value),
  }));
}

function PickerColumn({ label, columnKey, options, activeKey, onSelect }: PickerColumnProps) {
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const activeButton = listRef.current?.querySelector<HTMLButtonElement>('[data-picker-active="true"]');
    activeButton?.scrollIntoView({ block: "center", behavior: "auto" });
  }, [activeKey]);

  return (
    <div className="home-date-picker-column">
      <span className="home-date-picker-column-label">{label}</span>
      <div ref={listRef} className="home-date-picker-options" data-picker-column={columnKey}>
        {options.map((option) => (
          <button
            key={option.key}
            type="button"
            className={`home-date-picker-option ${option.key === activeKey ? "is-active" : ""}`}
            data-picker-active={option.key === activeKey ? "true" : "false"}
            onClick={() => onSelect(option.key)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function HomeDatePickerSheet({
  isOpen,
  mode,
  previewLabel,
  solarYearOptions,
  solarState,
  solarDayOptions,
  lunarMonthOptions,
  lunarDayOptions,
  lunarState,
  onClose,
  onConfirm,
  onModeChange,
  onSolarYearChange,
  onSolarMonthChange,
  onSolarDayChange,
  onLunarYearChange,
  onLunarMonthChange,
  onLunarDayChange,
}: HomeDatePickerSheetProps) {
  if (!isOpen) {
    return null;
  }

  const solarYearPickerOptions = buildPickerOptions(solarYearOptions, (value) => `${value}年`);
  const solarMonthPickerOptions = buildPickerOptions(
    Array.from({ length: 12 }, (_, index) => index + 1),
    (value) => `${value}月`,
  );
  const solarDayPickerOptions = buildPickerOptions(solarDayOptions, (value) => `${value}日`);
  const lunarYearPickerOptions = buildPickerOptions(solarYearOptions, (value) => `${value}年`);
  const lunarMonthPickerOptions = lunarMonthOptions.map((option) => ({
    key: `${option.month}-${option.isLeap ? "1" : "0"}`,
    label: option.label,
  }));
  const lunarDayPickerOptions = lunarDayOptions.map((option) => ({
    key: String(option.day),
    label: option.label,
  }));

  return (
    <div className="home-date-picker-scrim" onClick={onClose}>
      <section
        className="home-date-picker-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="跳转指定日期"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="home-date-picker-head">
          <div>
            <p className="home-date-picker-kicker">跳转指定日期</p>
            <strong className="home-date-picker-preview">{previewLabel}</strong>
          </div>
          <div className="home-date-picker-mode-toggle" role="tablist" aria-label="日期制式">
            <button
              type="button"
              className={`home-date-picker-mode-button ${mode === "solar" ? "is-active" : ""}`}
              onClick={() => onModeChange("solar")}
            >
              公历
            </button>
            <button
              type="button"
              className={`home-date-picker-mode-button ${mode === "lunar" ? "is-active" : ""}`}
              onClick={() => onModeChange("lunar")}
            >
              农历
            </button>
          </div>
        </div>

        <div className="home-date-picker-wheels">
          {mode === "solar" ? (
            <>
              <PickerColumn
                label="年份"
                columnKey="solar-year"
                options={solarYearPickerOptions}
                activeKey={String(solarState.year)}
                onSelect={(value) => onSolarYearChange(Number(value))}
              />
              <PickerColumn
                label="月份"
                columnKey="solar-month"
                options={solarMonthPickerOptions}
                activeKey={String(solarState.month)}
                onSelect={(value) => onSolarMonthChange(Number(value))}
              />
              <PickerColumn
                label="日期"
                columnKey="solar-day"
                options={solarDayPickerOptions}
                activeKey={String(solarState.day)}
                onSelect={(value) => onSolarDayChange(Number(value))}
              />
            </>
          ) : (
            <>
              <PickerColumn
                label="年份"
                columnKey="lunar-year"
                options={lunarYearPickerOptions}
                activeKey={String(lunarState.year)}
                onSelect={(value) => onLunarYearChange(Number(value))}
              />
              <PickerColumn
                label="月份"
                columnKey="lunar-month"
                options={lunarMonthPickerOptions}
                activeKey={`${lunarState.month}-${lunarState.isLeap ? "1" : "0"}`}
                onSelect={(value) => {
                  const [month, isLeap] = value.split("-");
                  const option = lunarMonthOptions.find(
                    (item) => item.month === Number(month) && item.isLeap === (isLeap === "1"),
                  );
                  if (option) {
                    onLunarMonthChange(option);
                  }
                }}
              />
              <PickerColumn
                label="日期"
                columnKey="lunar-day"
                options={lunarDayPickerOptions}
                activeKey={String(lunarState.day)}
                onSelect={(value) => onLunarDayChange(Number(value))}
              />
            </>
          )}
        </div>

        <div className="home-date-picker-actions">
          <button type="button" className="home-date-picker-text-button" onClick={onClose}>
            取消
          </button>
          <button type="button" className="home-date-picker-confirm-button" onClick={onConfirm}>
            确定
          </button>
        </div>
      </section>
    </div>
  );
}

type HomeCalendarDayButtonProps = {
  cell: HomeCalendarCellModel;
  onSelect: (date: string) => void;
};

function HomeCalendarDayButton({ cell, onSelect }: HomeCalendarDayButtonProps) {
  return (
    <button
      type="button"
      className={`home-calendar-day-button ${cell.isOutsideMonth ? "is-outside-month" : ""} ${cell.isToday ? "is-today" : ""} ${cell.isSelected ? "is-selected" : ""} ${cell.boughtCount ? "has-bought" : ""}`}
      onClick={() => onSelect(cell.date)}
      aria-label={formatLongDate(cell.date)}
      data-calendar-date={cell.date}
      data-lunar-label={cell.lunarLabel}
      data-outside-month={cell.isOutsideMonth ? "true" : "false"}
    >
      {cell.posterSlices.length ? (
        <div
          className="home-calendar-day-poster-stack"
          style={{ gridTemplateRows: `repeat(${cell.posterSlices.length}, minmax(0, 1fr))` }}
        >
          {cell.posterSlices.map((slice) => (
            <span
              key={slice.id}
              className={`home-calendar-day-poster-slice ${slice.posterUrl ? "" : "is-placeholder"}`}
              data-poster-slice={slice.id}
              style={slice.posterUrl ? { backgroundImage: `url("${slice.posterUrl}")` } : undefined}
            >
              {slice.posterUrl ? null : <span className="home-calendar-day-poster-fallback">{slice.fallbackLabel}</span>}
            </span>
          ))}
        </div>
      ) : null}

      <span className="home-calendar-day-number">{cell.dayLabel}</span>
      <span className="home-calendar-day-lunar">{cell.lunarLabel}</span>

      {cell.boughtCount ? (
        <span className="home-calendar-day-count-badge" data-count-badge={cell.boughtCount}>
          {cell.boughtCount}
        </span>
      ) : null}
    </button>
  );
}

type HomeTicketCardProps = {
  card: HomeTicketCardModel;
  buildShowLinkTo: (showId: string) => string;
};

function HomeTicketCard({ card, buildShowLinkTo }: HomeTicketCardProps) {
  return (
    <article className={`home-ticket-card is-${card.groupKey}`} data-ticket-card={card.id}>
      <div className="home-ticket-poster">
        {card.posterUrl ? <img className="home-ticket-poster-image" src={card.posterUrl} alt="" /> : <div className="home-ticket-poster-fallback" />}
        <span className="home-ticket-status-chip">{card.statusLabel}</span>
      </div>

      <div className="home-ticket-card-body">
        <div className="home-ticket-card-copy">
          <p className="home-ticket-time">{card.timeLabel}</p>
          <h3 className="home-ticket-title">{card.title}</h3>
        </div>

        <div className="home-ticket-meta-grid">
          <div className="home-ticket-meta-block">
            <span>剧院</span>
            <strong>{card.venueLabel}</strong>
          </div>
          <div className="home-ticket-meta-block">
            <span>座位</span>
            <strong>{card.seatLabel}</strong>
          </div>
          <div className="home-ticket-meta-block">
            <span>状态</span>
            <strong>{card.statusLabel}</strong>
          </div>
        </div>

        {card.actionLabel ? (
          <Link className="home-ticket-action" to={buildShowLinkTo(card.showId)}>
            {card.actionLabel}
          </Link>
        ) : null}
      </div>
    </article>
  );
}

export function HomeScene({
  showStateById,
  client,
  todayKey: injectedTodayKey,
  initialSelectedDate,
  initialMonthCalendars = {},
  initialChanges = [],
  changesLinkTo = "/changes",
  buildShowLinkTo = defaultBuildShowLinkTo,
}: HomeSceneProps) {
  const todayKey = injectedTodayKey ?? getTodayKey();
  const [calendarMode, setCalendarMode] = useState<HomeCalendarMode>("week");
  const [calendarDragProgress, setCalendarDragProgress] = useState(0);
  const [isCalendarDragging, setIsCalendarDragging] = useState(false);
  const [selectedDateState, setSelectedDateState] = useState(initialSelectedDate ?? todayKey);
  const [monthCalendars, setMonthCalendars] = useState<Record<string, CalendarResponse | null>>(initialMonthCalendars);
  const [changes, setChanges] = useState<ChangeItem[]>(initialChanges);
  const [error, setError] = useState("");
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<HomeDatePickerMode>("solar");
  const [pickerPreviewDateKey, setPickerPreviewDateKey] = useState(initialSelectedDate ?? todayKey);
  const [solarPickerState, setSolarPickerState] = useState<SolarPickerState>(() => getSolarPickerState(initialSelectedDate ?? todayKey));
  const [lunarPickerState, setLunarPickerState] = useState<LunarPickerState>(() => getLunarPickerState(initialSelectedDate ?? todayKey));
  const scrollRegionRef = useRef<HTMLDivElement | null>(null);
  const calendarDragSessionRef = useRef<CalendarDragSession | null>(null);
  const suppressCalendarClickRef = useRef(false);
  const calendarDragProgressRef = useRef(0);

  const selectedDate = selectedDateState || todayKey;
  const selectedMonthKey = getMonthKey(selectedDate);
  const monthWindow = useMemo(() => getMonthWindowKeys(selectedMonthKey), [selectedMonthKey]);
  const calendarGridDates = useMemo(() => buildCalendarGridDateKeys(selectedMonthKey), [selectedMonthKey]);
  const loading = monthWindow.some((month) => !(month in monthCalendars));

  useEffect(() => {
    if (!isDatePickerOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsDatePickerOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDatePickerOpen]);

  useEffect(() => {
    let cancelled = false;

    Promise.all(
      monthWindow.map(async (month) => {
        try {
          const response = await client.getCalendar(month);
          return [month, response] as const;
        } catch {
          return [month, null] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) {
        return;
      }

      setMonthCalendars((current) => ({
        ...current,
        ...Object.fromEntries(entries),
      }));

      if (entries.some(([, response]) => !response)) {
        setError("部分首页日历数据加载失败，当前先展示已经拿到的内容。");
      } else {
        setError("");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [client, monthWindow]);

  useEffect(() => {
    let cancelled = false;

    client
      .getChanges()
      .then((nextChanges) => {
        if (!cancelled) {
          setChanges(nextChanges);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setChanges([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [client]);

  const windowStartDate = monthWindow[0] ? `${monthWindow[0]}-01` : todayKey;
  const personalItems = useMemo(
    () => buildPersonalCalendarListItems(monthCalendars, showStateById, windowStartDate, 120),
    [monthCalendars, showStateById, windowStartDate],
  );

  const boughtItems = useMemo(() => personalItems.filter((item) => item.status === "bought"), [personalItems]);
  const selectedBoughtItems = useMemo(
    () => boughtItems.filter((item) => item.event.date === selectedDate),
    [boughtItems, selectedDate],
  );
  const selectedWatchItems = useMemo(
    () => personalItems.filter((item) => item.status === "watch" && item.event.date === selectedDate),
    [personalItems, selectedDate],
  );
  const boughtItemsByDate = useMemo(() => groupBoughtItemsByDate(boughtItems), [boughtItems]);

  const calendarRows = useMemo(
    () => buildCalendarRows(calendarGridDates, selectedMonthKey, selectedDate, todayKey, boughtItemsByDate),
    [boughtItemsByDate, calendarGridDates, selectedDate, selectedMonthKey, todayKey],
  );
  const anchorRowIndex = useMemo(
    () => Math.max(0, calendarRows.findIndex((row) => row.containsSelectedDate)),
    [calendarRows],
  );

  const calendarGridLayout = useMemo(() => {
    const cellHeight =
      CALENDAR_WEEK_CELL_HEIGHT +
      (CALENDAR_MONTH_CELL_HEIGHT - CALENDAR_WEEK_CELL_HEIGHT) * calendarDragProgress;
    const rowGap = CALENDAR_MONTH_ROW_GAP * calendarDragProgress;
    const layouts: HomeCalendarRowLayout[] = [];
    const reveals = calendarRows.map((_, rowIndex) =>
      getRowRevealProgress(calendarDragProgress, Math.abs(rowIndex - anchorRowIndex)),
    );

    let topCursor = 0;

    for (let rowIndex = 0; rowIndex < calendarRows.length; rowIndex += 1) {
      const isAnchor = rowIndex === anchorRowIndex;
      const reveal = isAnchor ? 1 : reveals[rowIndex];
      const height = isAnchor ? cellHeight : cellHeight * reveal;
      const direction = rowIndex < anchorRowIndex ? -1 : rowIndex > anchorRowIndex ? 1 : 0;

      layouts.push({
        top: topCursor,
        height,
        reveal,
        opacity: isAnchor ? 1 : reveal,
        translateY: isAnchor ? 0 : direction * (1 - reveal) * CALENDAR_ROW_TRANSLATE,
      });

      topCursor += height;

      if (rowIndex < calendarRows.length - 1) {
        const nextReveal = rowIndex + 1 === anchorRowIndex ? 1 : reveals[rowIndex + 1];
        topCursor += rowGap * Math.max(reveal, nextReveal);
      }
    }

    return {
      cellHeight,
      height: topCursor,
      layouts,
    };
  }, [anchorRowIndex, calendarDragProgress, calendarRows]);

  const headerDate = useMemo(() => buildHeaderDateModel(selectedDate), [selectedDate]);
  const alertStrip = useMemo(() => buildAlertStripModel(changes), [changes]);
  const ticketGroups = useMemo(
    () => buildTicketGroups(selectedBoughtItems, selectedWatchItems),
    [selectedBoughtItems, selectedWatchItems],
  );
  const scheduleCount = useMemo(
    () => ticketGroups.reduce((count, group) => count + group.cards.length, 0),
    [ticketGroups],
  );
  const solarYearOptions = useMemo(() => getSolarYearOptions(getDateValue(todayKey).getFullYear()), [todayKey]);
  const lunarMonthOptions = useMemo(() => getLunarMonthOptions(lunarPickerState.year), [lunarPickerState.year]);
  const lunarDayOptions = useMemo(
    () => getLunarDayOptions(lunarPickerState.year, lunarPickerState.month, lunarPickerState.isLeap),
    [lunarPickerState.isLeap, lunarPickerState.month, lunarPickerState.year],
  );
  const solarDayOptions = useMemo(
    () =>
      Array.from({ length: getDaysInMonth(solarPickerState.year, solarPickerState.month) }, (_, index) => index + 1),
    [solarPickerState.month, solarPickerState.year],
  );
  const pickerPreviewLabel = useMemo(
    () => buildPreviewDateLabel(pickerPreviewDateKey, pickerMode),
    [pickerMode, pickerPreviewDateKey],
  );

  const setCalendarProgress = (nextProgress: number) => {
    calendarDragProgressRef.current = nextProgress;
    setCalendarDragProgress(nextProgress);
  };

  const syncPickerFromDate = (dateKey: string, mode: HomeDatePickerMode = pickerMode) => {
    setPickerPreviewDateKey(dateKey);
    setSolarPickerState(getSolarPickerState(dateKey));
    setLunarPickerState(getLunarPickerState(dateKey));
    setPickerMode(mode);
  };

  const openDatePicker = () => {
    syncPickerFromDate(selectedDate, pickerMode);
    setIsDatePickerOpen(true);
  };

  const closeDatePicker = () => {
    setIsDatePickerOpen(false);
  };

  const commitDateSelection = (date: string) => {
    startTransition(() => {
      setSelectedDateState(date);
    });
  };

  const selectDate = (date: string) => {
    commitDateSelection(date);
  };

  const confirmDatePicker = () => {
    commitDateSelection(pickerPreviewDateKey);
    setIsDatePickerOpen(false);
  };

  const updateSolarPicker = (nextState: SolarPickerState) => {
    const nextDateKey = getSolarDateKeyFromSolarState(nextState);
    setSolarPickerState(nextState);
    setPickerPreviewDateKey(nextDateKey);
  };

  const updateLunarPicker = (nextState: LunarPickerState) => {
    const nextDateKey = getSolarDateKeyFromLunarDate(nextState);
    setLunarPickerState(nextState);
    if (nextDateKey) {
      setPickerPreviewDateKey(nextDateKey);
      setSolarPickerState(getSolarPickerState(nextDateKey));
    }
  };

  const handleSolarYearChange = (value: number) => {
    const nextDay = clampDay(solarPickerState.day, getDaysInMonth(value, solarPickerState.month));
    updateSolarPicker({ year: value, month: solarPickerState.month, day: nextDay });
  };

  const handleSolarMonthChange = (value: number) => {
    const nextDay = clampDay(solarPickerState.day, getDaysInMonth(solarPickerState.year, value));
    updateSolarPicker({ year: solarPickerState.year, month: value, day: nextDay });
  };

  const handleSolarDayChange = (value: number) => {
    updateSolarPicker({ ...solarPickerState, day: value });
  };

  const handleLunarYearChange = (value: number) => {
    const monthOptions = getLunarMonthOptions(value);
    const matchedMonth =
      monthOptions.find(
        (option) => option.month === lunarPickerState.month && option.isLeap === lunarPickerState.isLeap,
      ) ?? monthOptions[0];

    if (!matchedMonth) {
      return;
    }

    const dayOptions = getLunarDayOptions(value, matchedMonth.month, matchedMonth.isLeap);
    const nextDay = clampDay(lunarPickerState.day, dayOptions.length || 1);
    updateLunarPicker({
      year: value,
      month: matchedMonth.month,
      day: nextDay,
      isLeap: matchedMonth.isLeap,
    });
  };

  const handleLunarMonthChange = (value: LunarMonthOption) => {
    const dayOptions = getLunarDayOptions(lunarPickerState.year, value.month, value.isLeap);
    const nextDay = clampDay(lunarPickerState.day, dayOptions.length || 1);
    updateLunarPicker({
      year: lunarPickerState.year,
      month: value.month,
      day: nextDay,
      isLeap: value.isLeap,
    });
  };

  const handleLunarDayChange = (value: number) => {
    updateLunarPicker({ ...lunarPickerState, day: value });
  };

  const handlePickerModeChange = (mode: HomeDatePickerMode) => {
    if (mode === pickerMode) {
      return;
    }

    syncPickerFromDate(pickerPreviewDateKey, mode);
  };

  const setMode = (mode: HomeCalendarMode) => {
    calendarDragSessionRef.current = null;
    setIsCalendarDragging(false);
    setCalendarProgress(mode === "month" ? 1 : 0);

    if (scrollRegionRef.current) {
      scrollRegionRef.current.scrollTop = 0;
    }

    startTransition(() => {
      setCalendarMode(mode);
    });
  };

  const toggleMode = () => {
    setMode(calendarMode === "week" ? "month" : "week");
  };

  const handleCalendarPointerDown: PointerEventHandler<HTMLDivElement> = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }

    calendarDragSessionRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startProgress: calendarDragProgressRef.current,
      startTime: performance.now(),
      hasDragged: false,
    };
  };

  const handleCalendarPointerMove: PointerEventHandler<HTMLDivElement> = (event) => {
    const session = calendarDragSessionRef.current;

    if (!session || session.pointerId !== event.pointerId) {
      return;
    }

    const deltaY = event.clientY - session.startY;

    if (!session.hasDragged && Math.abs(deltaY) > CALENDAR_DRAG_THRESHOLD) {
      session.hasDragged = true;
      setIsCalendarDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }

    if (!session.hasDragged) {
      return;
    }

    const nextProgress = Math.max(0, Math.min(1, session.startProgress + deltaY / CALENDAR_DRAG_DISTANCE));
    setCalendarProgress(nextProgress);
  };

  const commitCalendarDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const session = calendarDragSessionRef.current;

    if (!session || session.pointerId !== event.pointerId) {
      return;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    calendarDragSessionRef.current = null;

    if (!session.hasDragged) {
      setIsCalendarDragging(false);
      return;
    }

    suppressCalendarClickRef.current = true;
    setTimeout(() => {
      suppressCalendarClickRef.current = false;
    }, 0);

    const deltaY = event.clientY - session.startY;
    const elapsed = Math.max(performance.now() - session.startTime, 1);
    const velocity = deltaY / elapsed;
    const currentProgress = calendarDragProgressRef.current;

    let nextMode: HomeCalendarMode;
    if (Math.abs(velocity) >= CALENDAR_FLICK_VELOCITY) {
      nextMode = velocity > 0 ? "month" : "week";
    } else {
      nextMode = currentProgress >= CALENDAR_SNAP_THRESHOLD ? "month" : "week";
    }

    setIsCalendarDragging(false);
    setMode(nextMode);
  };

  const handleCalendarPointerUp: PointerEventHandler<HTMLDivElement> = (event) => {
    commitCalendarDrag(event);
  };

  const handleCalendarPointerCancel: PointerEventHandler<HTMLDivElement> = (event) => {
    commitCalendarDrag(event);
  };

  const handleCalendarClickCapture: MouseEventHandler<HTMLDivElement> = (event) => {
    if (!suppressCalendarClickRef.current) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    suppressCalendarClickRef.current = false;
  };

  const calendarMotionStyle = {
    "--calendar-progress": String(calendarDragProgress),
  } as CSSProperties;

  return (
    <section className="page home-week-page">
      <section
        className="home-week-shell"
        data-calendar-mode={calendarMode}
        data-calendar-dragging={isCalendarDragging ? "true" : "false"}
        style={calendarMotionStyle}
      >
        <header className="home-week-header">
          <button
            type="button"
            className="home-week-date-block"
            aria-label={`${headerDate.fullLabel}${headerDate.lunarLabel ? `，${headerDate.lunarLabel}` : ""}`}
            onClick={openDatePicker}
          >
            <strong className="home-week-date-day">{headerDate.dayLabel}</strong>
            <div className="home-week-date-copy">
              <span className="home-week-date-month">{headerDate.monthLabel}</span>
              <span className="home-week-date-year">{headerDate.yearLabel} · {headerDate.weekdayLabel}</span>
            </div>
          </button>

          <div className="home-week-header-actions">
            <AvatarEntry
              to="/follow"
              ariaLabel="打开个人中心"
              hasUnread={changes.length > 0}
              className="home-header-avatar-entry"
            />
          </div>
        </header>

        <div
          className="home-calendar-drag-shell"
          onPointerDown={handleCalendarPointerDown}
          onPointerMove={handleCalendarPointerMove}
          onPointerUp={handleCalendarPointerUp}
          onPointerCancel={handleCalendarPointerCancel}
          onClickCapture={handleCalendarClickCapture}
        >
          <section className="home-calendar-stage" aria-label="首页日历视图">
            <div className="home-calendar-weekdays" aria-label="星期表头">
              {CHINESE_WEEKDAY_LABELS.map((label) => (
                <span key={label}>{label}</span>
              ))}
            </div>

            <div className="home-calendar-grid-shell" style={{ height: `${calendarGridLayout.height}px` }}>
              {calendarRows.map((row, rowIndex) => {
                const layout = calendarGridLayout.layouts[rowIndex];

                return (
                  <div
                    key={row.id}
                    className={`home-calendar-row ${row.containsSelectedDate ? "is-anchor" : ""}`}
                    style={
                      {
                        top: `${layout.top}px`,
                        height: `${layout.height}px`,
                        opacity: layout.opacity,
                        transform: `translateY(${layout.translateY}px)`,
                        "--calendar-row-reveal": String(layout.reveal),
                      } as CSSProperties
                    }
                    data-row-anchor={row.containsSelectedDate ? "true" : "false"}
                  >
                    {row.cells.map((cell) => (
                      <HomeCalendarDayButton key={cell.date} cell={cell} onSelect={selectDate} />
                    ))}
                  </div>
                );
              })}
            </div>
          </section>

          <div className="home-calendar-divider">
            <span className="home-calendar-divider-line" aria-hidden="true" />
            <button
              type="button"
              className="home-calendar-handle"
              onClick={toggleMode}
              aria-label={calendarMode === "week" ? "展开月视图" : "收起到周视图"}
              data-calendar-handle={calendarMode}
            >
              <span />
              <span />
            </button>
            <span className="home-calendar-divider-line" aria-hidden="true" />
          </div>
        </div>

        <div ref={scrollRegionRef} className="home-scroll-region">
          <section className={`home-alert-strip ${alertStrip.isPlaceholder ? "is-placeholder" : ""}`} aria-label="突发消息提醒">
            <div className="home-alert-strip-icon">!</div>
            <div className="home-alert-strip-copy">
              <span className="home-alert-strip-label">{alertStrip.label}</span>
              <p>{alertStrip.message}</p>
            </div>
            <Link className="home-alert-strip-link" to={changesLinkTo}>
              查看详情
            </Link>
          </section>

          <section className="home-ticket-section" aria-label="所选日期安排">
            <div className="home-ticket-summary">
              <div>
                <p className="home-ticket-summary-label">所选日期</p>
                <p className="home-ticket-summary-date">{headerDate.fullLabel}</p>
              </div>
              <span className="home-ticket-summary-count">{scheduleCount ? `${scheduleCount} 场安排` : "暂无安排"}</span>
            </div>

            {loading ? (
              <p className="loading-copy">正在同步当前日期附近的首页排期数据...</p>
            ) : ticketGroups.length ? (
              <div className="home-ticket-groups">
                {ticketGroups.map((group) => (
                  <section key={group.key} className="home-ticket-group" data-ticket-group={group.key}>
                    <div className="home-ticket-group-head">
                      <h2 className="home-ticket-group-title">{group.title}</h2>
                      <span className="home-ticket-group-count">{group.countLabel}</span>
                    </div>

                    <div className="home-ticket-list">
                      {group.cards.map((card) => (
                        <HomeTicketCard key={card.id} card={card} buildShowLinkTo={buildShowLinkTo} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <p className="home-ticket-compact-empty" data-ticket-empty="true">
                这一天还没有已买或想看场次。
              </p>
            )}
          </section>
        </div>
      </section>

      <HomeDatePickerSheet
        isOpen={isDatePickerOpen}
        mode={pickerMode}
        previewLabel={pickerPreviewLabel}
        solarYearOptions={solarYearOptions}
        solarState={solarPickerState}
        solarDayOptions={solarDayOptions}
        lunarMonthOptions={lunarMonthOptions}
        lunarDayOptions={lunarDayOptions}
        lunarState={lunarPickerState}
        onClose={closeDatePicker}
        onConfirm={confirmDatePicker}
        onModeChange={handlePickerModeChange}
        onSolarYearChange={handleSolarYearChange}
        onSolarMonthChange={handleSolarMonthChange}
        onSolarDayChange={handleSolarDayChange}
        onLunarYearChange={handleLunarYearChange}
        onLunarMonthChange={handleLunarMonthChange}
        onLunarDayChange={handleLunarDayChange}
      />

      {error ? <p className="inline-error">{error}</p> : null}
    </section>
  );
}

export function HomePage() {
  const { showStateById, isAuthenticated } = useAppShellContext();
  const client = useMemo<HomeDataClient>(
    () => ({
      getCalendar: (month) => api.getCalendar({ month }),
      getChanges: async () => {
        const response = await api.getChanges("all", 8);
        return response.changes;
      },
    }),
    [],
  );

  if (isAuthenticated) {
    return <LoggedInCalendarPage />;
  }

  return <HomeScene showStateById={showStateById} client={client} />;
}
