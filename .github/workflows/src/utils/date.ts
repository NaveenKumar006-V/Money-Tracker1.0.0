import type { DateFormatStyle, WeekStartDay } from '../types/models';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getTodayISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowTimeHHMM(date: Date = new Date()): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return getTodayISO(dt);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  const a = Date.UTC(y1, m1 - 1, d1);
  const b = Date.UTC(y2, m2 - 1, d2);
  return Math.round((b - a) / 86_400_000);
}

export function formatDateDisplay(isoDate: string, style: DateFormatStyle = 'DD MMM YYYY'): string {
  if (!isoDate) return '—';
  const datePart = isoDate.slice(0, 10);
  const [y, m, d] = datePart.split('-');
  if (!y || !m || !d) return isoDate;
  const monthIdx = Number(m) - 1;
  switch (style) {
    case 'DD/MM/YYYY':
      return `${d}/${m}/${y}`;
    case 'MM/DD/YYYY':
      return `${m}/${d}/${y}`;
    case 'YYYY-MM-DD':
      return `${y}-${m}-${d}`;
    case 'DD MMM YYYY':
    default:
      return `${d} ${MONTHS_SHORT[monthIdx] ?? m} ${y}`;
  }
}

export function formatDateTimeDisplay(isoDateTime: string, style: DateFormatStyle = 'DD MMM YYYY'): string {
  if (!isoDateTime) return '—';
  const datePart = isoDateTime.slice(0, 10);
  const timePart = isoDateTime.includes('T') ? isoDateTime.split('T')[1].slice(0, 5) : '';
  return timePart ? `${formatDateDisplay(datePart, style)}, ${timePart}` : formatDateDisplay(datePart, style);
}

export function getWeekBounds(refISO: string, weekStartDay: WeekStartDay): { start: string; end: string } {
  const [y, m, d] = refISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const jsDay = dt.getDay(); // 0=Sun, 1=Mon, ...
  const offset = weekStartDay === 'monday' ? (jsDay + 6) % 7 : jsDay;
  const start = addDaysISO(refISO, -offset);
  const end = addDaysISO(start, 6);
  return { start, end };
}

export function getMonthBounds(refISO: string): { start: string; end: string } {
  const [y, m] = refISO.split('-').map(Number);
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end };
}

export function makeId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatRelativeDay(isoDate: string, todayISO = getTodayISO()): string {
  const diff = diffDaysISO(todayISO, isoDate.slice(0, 10));
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  if (diff < -1) return `${Math.abs(diff)}d ago`;
  return `In ${diff}d`;
}
