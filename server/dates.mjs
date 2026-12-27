// Date helpers shared across the backend. All arithmetic is done on UTC
// calendar days for YYYY-MM-DD strings and never depends on the host timezone.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MS_PER_DAY = 86400000;

export function isValidDateString(value) {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= days[month - 1];
}

export function dateToDay(value) {
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const dt = new Date(Date.UTC(2000, month - 1, day));
  dt.setUTCFullYear(year);
  return Math.round(dt.getTime() / MS_PER_DAY);
}

export function dayToDate(day) {
  const dt = new Date(day * MS_PER_DAY);
  const y = String(dt.getUTCFullYear()).padStart(4, "0");
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(value, amount) {
  return dayToDate(dateToDay(value) + amount);
}

export function diffDays(a, b) {
  return dateToDay(a) - dateToDay(b);
}

export function weekdayFromDay(day) {
  return new Date(day * MS_PER_DAY).getUTCDay();
}

export function weekdayOf(value) {
  return weekdayFromDay(dateToDay(value));
}

export function weekdayLabelOf(value) {
  return ["日", "一", "二", "三", "四", "五", "六"][weekdayOf(value)];
}

export function isoAtUtc(dateValue, hour = 0, minute = 0, second = 0) {
  return new Date(dateToDay(dateValue) * MS_PER_DAY + (hour * 3600 + minute * 60 + second) * 1000).toISOString();
}

let shanghaiFormatter;
export function getShanghaiToday(now = new Date()) {
  if (!shanghaiFormatter) {
    shanghaiFormatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }
  const parts = shanghaiFormatter.formatToParts(now);
  const get = (type) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year").padStart(4, "0")}-${get("month").padStart(2, "0")}-${get("day").padStart(2, "0")}`;
}
