import type { DateFormatOption, RecurrenceFrequency } from '@/src/types/finance';

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(refDate = getTodayIso()): string {
  return refDate.slice(0, 7);
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month1To12: number): number {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month1To12 - 1] ?? 30;
}

export function parseIsoDateParts(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function formatIsoDateParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function addDaysIso(iso: string, days: number): string {
  const { year, month, day } = parseIsoDateParts(iso);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return formatIsoDateParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Adds months safely, clamping end-of-month dates (e.g. Jan 31 + 1 month -> Feb 28/29,
 * Feb 29 2024 + 12 months -> Feb 28 2025).
 */
export function addMonthsIso(iso: string, months: number): string {
  const { year, month, day } = parseIsoDateParts(iso);
  const totalMonths = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(day, maxDay);
  return formatIsoDateParts(targetYear, targetMonth, clampedDay);
}

export function advanceRecurrenceDate(
  iso: string,
  frequency: RecurrenceFrequency,
  intervalDays: number | null = null
): string {
  switch (frequency) {
    case 'daily':
      return addDaysIso(iso, 1);
    case 'weekly':
      return addDaysIso(iso, 7);
    case 'monthly':
      return addMonthsIso(iso, 1);
    case 'quarterly':
      return addMonthsIso(iso, 3);
    case 'annually':
      return addMonthsIso(iso, 12);
    case 'custom':
      return addDaysIso(iso, Math.max(1, intervalDays ?? 30));
  }
}

export function getMonthBounds(monthKey: string): {
  startDate: string;
  endDate: string;
  label: string;
} {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const lastDay = daysInMonth(year, month);
  const dt = new Date(Date.UTC(year, month - 1, 1));
  const label = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
  return {
    startDate: formatIsoDateParts(year, month, 1),
    endDate: formatIsoDateParts(year, month, lastDay),
    label,
  };
}

export function getPreviousMonthKey(monthKey: string): string {
  const { startDate } = getMonthBounds(monthKey);
  return addMonthsIso(startDate, -1).slice(0, 7);
}

export function getNextMonthKey(monthKey: string): string {
  const { startDate } = getMonthBounds(monthKey);
  return addMonthsIso(startDate, 1).slice(0, 7);
}

export function getWeekBounds(anchorIso: string): {
  startDate: string;
  endDate: string;
  periodKey: string;
  label: string;
} {
  const { year, month, day } = parseIsoDateParts(anchorIso);
  const dt = new Date(Date.UTC(year, month - 1, day));
  const dow = dt.getUTCDay(); // 0 Sun .. 6 Sat
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  const startDate = addDaysIso(anchorIso, mondayOffset);
  const endDate = addDaysIso(startDate, 6);
  return {
    startDate,
    endDate,
    periodKey: `W-${startDate}`,
    label: `Week of ${startDate}`,
  };
}

export function formatDisplayDate(iso: string, format: DateFormatOption = 'DD MMM YYYY'): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const { year, month, day } = parseIsoDateParts(iso);
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');

  switch (format) {
    case 'YYYY-MM-DD':
      return iso;
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${year}`;
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${year}`;
    case 'DD MMM YYYY': {
      const dt = new Date(Date.UTC(year, month - 1, day));
      return new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(dt);
    }
  }
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseIsoDateParts(fromIso);
  const b = parseIsoDateParts(toIso);
  const t1 = Date.UTC(a.year, a.month - 1, a.day);
  const t2 = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((t2 - t1) / 86_400_000);
}
