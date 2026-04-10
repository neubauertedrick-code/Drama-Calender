import type { UserShowStatus } from "../types";

const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const weekdayShort = ["日", "一", "二", "三", "四", "五", "六"];

function getDate(value: string) {
  const normalized = value.length === 10 ? `${value}T00:00:00` : value;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getIsoWeekNumber(date: Date) {
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  target.setDate(target.getDate() + 3 - ((target.getDay() + 6) % 7));
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  firstThursday.setDate(firstThursday.getDate() + 3 - ((firstThursday.getDay() + 6) % 7));
  const diff = target.getTime() - firstThursday.getTime();
  return 1 + Math.round(diff / (7 * 24 * 60 * 60 * 1000));
}

export function formatMonthLabel(value: string) {
  const [year, month] = value.split("-");
  return `${year}年${Number(month)}月`;
}

export function formatDateLabel(value: string) {
  const parsed = getDate(value);
  if (!parsed) {
    return value;
  }
  return `${parsed.getMonth() + 1}月${parsed.getDate()}日 ${weekdays[parsed.getDay()]}`;
}

export function formatMonthDayLabel(value: string) {
  const parsed = getDate(value);
  if (!parsed) {
    return value;
  }
  return `${parsed.getMonth() + 1}月${parsed.getDate()}日`;
}

export function formatCompactDateLabel(value: string) {
  const parsed = getDate(value);
  if (!parsed) {
    return value;
  }
  return `${parsed.getMonth() + 1}/${parsed.getDate()}`;
}

export function formatShortWeekday(value: string) {
  const parsed = getDate(value);
  if (!parsed) {
    return "";
  }
  return weekdayShort[parsed.getDay()];
}

export function formatWeekLabel(value: string) {
  const parsed = getDate(value);
  if (!parsed) {
    return "";
  }
  return `第 ${getIsoWeekNumber(parsed)} 周`;
}

export function formatDateTimeLabel(dateValue: string, timeValue?: string | null) {
  return timeValue ? `${formatDateLabel(dateValue)} ${timeValue}` : `${formatDateLabel(dateValue)} 全天`;
}

export function formatSyncStatus(status?: string | null) {
  switch ((status ?? "").toLowerCase()) {
    case "success":
    case "completed":
      return "同步完成";
    case "running":
      return "同步进行中";
    case "failed":
    case "error":
      return "同步失败";
    default:
      return "等待同步";
  }
}

export function formatPriceSummary(value?: string | null) {
  return value?.trim() ? value : "票价待更新";
}

export function formatStatusSummary(value?: string | null) {
  return value?.trim() ? value : "票务状态待确认";
}

export function formatCastSummary(value?: string | null) {
  return value?.trim() ? value : "卡司信息待补充";
}

export function formatShowStatusLabel(status?: UserShowStatus | null) {
  switch (status) {
    case "watch":
      return "想看";
    case "bought":
      return "已买";
    case "seen":
      return "已看";
    default:
      return "未标记";
  }
}
