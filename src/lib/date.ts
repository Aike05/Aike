const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS_CN = ["日", "一", "二", "三", "四", "五", "六"];

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toDateString(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayString(): string {
  return toDateString(new Date());
}

export function isValidDateString(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function toUtc(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function addDays(date: string, amount: number): string {
  return fromUtc(toUtc(date) + amount * DAY_MS);
}

export function diffDays(a: string, b: string): number {
  return Math.round((toUtc(a) - toUtc(b)) / DAY_MS);
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayIndex(date: string): number {
  return new Date(toUtc(date)).getUTCDay();
}

export function weekdayLabel(date: string): string {
  return WEEKDAYS_CN[weekdayIndex(date)];
}

export function startOfWeek(date: string): string {
  const idx = weekdayIndex(date);
  return addDays(date, -((idx + 6) % 7));
}

export function formatMonthDay(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${m} 月 ${d} 日`;
}

export function formatMonthDayShort(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${m}.${d}`;
}

export function formatFullDateCN(date: string): string {
  const [y] = date.split("-").map(Number);
  return `${y} 年 ${formatMonthDay(date)} · 周${weekdayLabel(date)}`;
}

export function formatDateWithWeekday(date: string): string {
  return `${formatMonthDay(date)} · 周${weekdayLabel(date)}`;
}

export function formatRelativeDay(date: string, today: string): string {
  const diff = diffDays(date, today);
  if (diff === 0) return "今天";
  if (diff === -1) return "昨天";
  if (diff === 1) return "明天";
  if (diff < 0 && diff > -7) return `${Math.abs(diff)} 天前`;
  return formatMonthDay(date);
}

export function greetingForHour(hour: number): string {
  if (hour < 5) return "夜深了";
  if (hour < 9) return "早上好";
  if (hour < 12) return "上午好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

export function greetingForNow(): string {
  return greetingForHour(new Date().getHours());
}

export function scheduleDescription(days: number[]): string {
  const unique = [...new Set(days)].sort((a, b) => a - b);
  if (unique.length === 7) return "每天";
  if (unique.length === 5 && [1, 2, 3, 4, 5].every((d) => unique.includes(d))) return "工作日";
  if (unique.length === 2 && unique.includes(0) && unique.includes(6)) return "周末";
  return `每周${unique.map((d) => WEEKDAYS_CN[d]).join("、")}`;
}

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export function orderedWeekdays(days: number[]): number[] {
  return WEEKDAY_ORDER.filter((d) => days.includes(d));
}

export function shortWeekday(index: number): string {
  return WEEKDAYS_CN[index];
}

export interface MonthCell {
  date: string | null;
  day: number | null;
  inMonth: boolean;
}

/** Monday-first 6-week grid for a month. month is 0-based. */
export function getMonthGrid(year: number, month: number): MonthCell[] {
  const firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const offset = (firstDow + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: MonthCell[] = [];
  const totalCells = Math.ceil((offset + daysInMonth) / 7) * 7;
  for (let i = 0; i < totalCells; i += 1) {
    const day = i - offset + 1;
    if (day < 1 || day > daysInMonth) {
      cells.push({ date: null, day: null, inMonth: false });
    } else {
      const date = `${year}-${pad2(month + 1)}-${pad2(day)}`;
      cells.push({ date, day, inMonth: true });
    }
  }
  return cells;
}

export function endDateFor(startDate: string, weeks: number): string {
  return addDays(startDate, weeks * 7 - 1);
}

export function dayNumberInPlan(startDate: string, today: string): number {
  return Math.max(1, diffDays(today, startDate) + 1);
}
