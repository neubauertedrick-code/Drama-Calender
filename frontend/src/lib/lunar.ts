import solarLunar from "solarlunar";

type SolarLunarApi = {
  solar2lunar: (year: number, month: number, day: number) => SolarLunarResult | -1;
  lunar2solar: (year: number, month: number, day: number, isLeap?: boolean) => SolarLunarResult | -1;
  leapMonth: (year: number) => number;
  monthDays: (year: number, month: number) => number;
  leapDays: (year: number) => number;
};

type SolarLunarResult = {
  lYear: number;
  lMonth: number;
  lDay: number;
  yearCn: string;
  monthCn: string;
  dayCn: string;
  cYear: number;
  cMonth: number;
  cDay: number;
  isLeap: boolean;
};

export type LunarLabelResult = {
  label: string;
  isMonthStart: boolean;
};

export type LunarDateValue = {
  year: number;
  month: number;
  day: number;
  isLeap: boolean;
  yearLabel: string;
  monthLabel: string;
  dayLabel: string;
};

export type LunarMonthOption = {
  month: number;
  isLeap: boolean;
  label: string;
};

export type LunarDayOption = {
  day: number;
  label: string;
};

const solarLunarApi = solarLunar as unknown as SolarLunarApi;
const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DEFAULT_LUNAR_DAY_LABELS = [
  "",
  "初一",
  "初二",
  "初三",
  "初四",
  "初五",
  "初六",
  "初七",
  "初八",
  "初九",
  "初十",
  "十一",
  "十二",
  "十三",
  "十四",
  "十五",
  "十六",
  "十七",
  "十八",
  "十九",
  "二十",
  "廿一",
  "廿二",
  "廿三",
  "廿四",
  "廿五",
  "廿六",
  "廿七",
  "廿八",
  "廿九",
  "三十",
] as const;
const lunarLabelCache = new Map<string, LunarLabelResult>();
const lunarDateCache = new Map<string, LunarDateValue | null>();
const lunarMonthOptionsCache = new Map<number, LunarMonthOption[]>();
const lunarDayOptionsCache = new Map<string, LunarDayOption[]>();

function toDateKey(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseDateKey(dateKey: string) {
  const match = DATE_KEY_PATTERN.exec(dateKey);
  if (!match) {
    return null;
  }

  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function normalizeMonthLabel(monthLabel: string, isLeap: boolean) {
  if (!isLeap || monthLabel.startsWith("闰")) {
    return monthLabel;
  }

  return `闰${monthLabel}`;
}

function normalizeSolarLunarResult(result: SolarLunarResult) {
  return {
    year: result.lYear,
    month: result.lMonth,
    day: result.lDay,
    isLeap: result.isLeap,
    yearLabel: `${result.lYear}年`,
    monthLabel: normalizeMonthLabel(result.monthCn, result.isLeap),
    dayLabel: result.dayCn,
  } satisfies LunarDateValue;
}

export function getLunarLabelParts(dateKey: string): LunarLabelResult {
  const cached = lunarLabelCache.get(dateKey);
  if (cached) {
    return cached;
  }

  const parsed = parseDateKey(dateKey);
  if (!parsed) {
    const fallback = { label: "", isMonthStart: false };
    lunarLabelCache.set(dateKey, fallback);
    return fallback;
  }

  const converted = solarLunarApi.solar2lunar(parsed.year, parsed.month, parsed.day);
  if (converted === -1) {
    const fallback = { label: "", isMonthStart: false };
    lunarLabelCache.set(dateKey, fallback);
    return fallback;
  }

  const monthLabel = normalizeMonthLabel(converted.monthCn, converted.isLeap);
  const result = {
    label: converted.lDay === 1 ? monthLabel : converted.dayCn,
    isMonthStart: converted.lDay === 1,
  } satisfies LunarLabelResult;

  lunarLabelCache.set(dateKey, result);
  return result;
}

export function getLunarLabel(dateKey: string) {
  return getLunarLabelParts(dateKey).label;
}

export function getLunarDateValue(dateKey: string): LunarDateValue | null {
  const cached = lunarDateCache.get(dateKey);
  if (cached !== undefined) {
    return cached;
  }

  const parsed = parseDateKey(dateKey);
  if (!parsed) {
    lunarDateCache.set(dateKey, null);
    return null;
  }

  const converted = solarLunarApi.solar2lunar(parsed.year, parsed.month, parsed.day);
  if (converted === -1) {
    lunarDateCache.set(dateKey, null);
    return null;
  }

  const result = normalizeSolarLunarResult(converted);
  lunarDateCache.set(dateKey, result);
  return result;
}

export function getSolarDateKeyFromLunarDate(value: Pick<LunarDateValue, "year" | "month" | "day" | "isLeap">) {
  const converted = solarLunarApi.lunar2solar(value.year, value.month, value.day, value.isLeap);
  if (converted === -1) {
    return null;
  }

  return toDateKey(converted.cYear, converted.cMonth, converted.cDay);
}

export function getLunarMonthOptions(year: number) {
  const cached = lunarMonthOptionsCache.get(year);
  if (cached) {
    return cached;
  }

  const options: LunarMonthOption[] = [];
  const leapMonth = solarLunarApi.leapMonth(year);

  for (let month = 1; month <= 12; month += 1) {
    const regular = solarLunarApi.lunar2solar(year, month, 1, false);
    options.push({
      month,
      isLeap: false,
      label:
        regular === -1
          ? `${month}月`
          : normalizeMonthLabel(regular.monthCn, false),
    });

    if (leapMonth === month) {
      const leap = solarLunarApi.lunar2solar(year, month, 1, true);
      options.push({
        month,
        isLeap: true,
        label:
          leap === -1
            ? `闰${month}月`
            : normalizeMonthLabel(leap.monthCn, true),
      });
    }
  }

  lunarMonthOptionsCache.set(year, options);
  return options;
}

export function getLunarDayOptions(year: number, month: number, isLeap: boolean) {
  const cacheKey = `${year}-${month}-${isLeap ? "1" : "0"}`;
  const cached = lunarDayOptionsCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const dayCount = isLeap ? solarLunarApi.leapDays(year) : solarLunarApi.monthDays(year, month);
  const options = Array.from({ length: dayCount }, (_, index) => {
    const day = index + 1;
    const converted = solarLunarApi.lunar2solar(year, month, day, isLeap);

    return {
      day,
      label: converted === -1 ? DEFAULT_LUNAR_DAY_LABELS[day] ?? `${day}` : converted.dayCn,
    } satisfies LunarDayOption;
  });

  lunarDayOptionsCache.set(cacheKey, options);
  return options;
}
