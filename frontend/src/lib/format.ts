import type { UserShowStatus } from "../types";

const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function formatMonthLabel(value: string) {
  const [year, month] = value.split("-");
  return `${year}年${Number(month)}月`;
}

export function formatDateLabel(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return `${Number(value.slice(5, 7))}月${Number(value.slice(8, 10))}日 ${weekdays[date.getDay()]}`;
}

export function formatCompactDateLabel(value: string) {
  return `${Number(value.slice(5, 7))}/${Number(value.slice(8, 10))}`;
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
  return value?.trim() ? value : "演出信息待补充";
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
