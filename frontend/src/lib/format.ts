export function formatMonthLabel(value: string) {
  const [year, month] = value.split("-");
  return `${year}年${Number(month)}月`;
}

export function formatDateLabel(value: string) {
  const date = new Date(`${value}T00:00:00`);
  const weekdays = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  return `${Number(value.slice(5, 7))}月${Number(value.slice(8, 10))}日 ${weekdays[date.getDay()]}`;
}

export function formatDateTimeLabel(dateValue: string, timeValue?: string | null) {
  return timeValue ? `${formatDateLabel(dateValue)} ${timeValue}` : `${formatDateLabel(dateValue)} 全天`;
}
