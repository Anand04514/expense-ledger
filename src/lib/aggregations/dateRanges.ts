import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  endOfDay,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
  subMonths,
  subWeeks,
  subYears,
} from 'date-fns';

export type TimeRangeMode = 'day' | 'week' | 'month' | 'year' | 'custom';

export interface CustomDateRange {
  startIso: string;
  endIso: string;
}

export interface PeriodRange {
  start: Date;
  end: Date;
  startIso: string;
  endIso: string;
  label: string;
  daysCount: number;
}

export function getPeriodRange(
  mode: TimeRangeMode,
  anchor: Date,
  weekStartDay: 0 | 1 = 1,
  custom?: CustomDateRange
): PeriodRange {
  let start: Date;
  let end: Date;
  let label: string;

  switch (mode) {
    case 'day':
      start = startOfDay(anchor);
      end = endOfDay(anchor);
      label = format(anchor, 'EEE, d MMM yyyy');
      break;
    case 'week':
      start = startOfWeek(anchor, { weekStartsOn: weekStartDay });
      end = endOfWeek(anchor, { weekStartsOn: weekStartDay });
      label = `${format(start, 'd MMM')} – ${format(end, 'd MMM yyyy')}`;
      break;
    case 'month':
      start = startOfMonth(anchor);
      end = endOfMonth(anchor);
      label = format(anchor, 'MMMM yyyy');
      break;
    case 'year':
      start = startOfYear(anchor);
      end = endOfYear(anchor);
      label = format(anchor, 'yyyy');
      break;
    case 'custom': {
      const s = custom?.startIso ? parseISO(custom.startIso) : startOfMonth(anchor);
      const e = custom?.endIso ? parseISO(custom.endIso) : endOfDay(anchor);
      start = startOfDay(s <= e ? s : e);
      end = endOfDay(s <= e ? e : s);
      label = `${format(start, 'd MMM yyyy')} – ${format(end, 'd MMM yyyy')}`;
      break;
    }
  }

  const daysCount = Math.max(differenceInCalendarDays(end, start) + 1, 1);

  return {
    start,
    end,
    startIso: format(start, 'yyyy-MM-dd'),
    endIso: format(end, 'yyyy-MM-dd'),
    label,
    daysCount,
  };
}

export function shiftAnchorDate(mode: TimeRangeMode, anchor: Date, delta: -1 | 1): Date {
  switch (mode) {
    case 'day':
      return delta === 1 ? addDays(anchor, 1) : subDays(anchor, 1);
    case 'week':
      return delta === 1 ? addWeeks(anchor, 1) : subWeeks(anchor, 1);
    case 'month':
      return delta === 1 ? addMonths(anchor, 1) : subMonths(anchor, 1);
    case 'year':
      return delta === 1 ? addYears(anchor, 1) : subYears(anchor, 1);
    case 'custom':
      return anchor;
  }
}

export function getPreviousPeriodRange(
  mode: TimeRangeMode,
  anchor: Date,
  weekStartDay: 0 | 1 = 1,
  custom?: CustomDateRange
): PeriodRange {
  if (mode === 'custom') {
    const current = getPeriodRange('custom', anchor, weekStartDay, custom);
    const prevEnd = subDays(current.start, 1);
    const prevStart = subDays(prevEnd, current.daysCount - 1);
    return getPeriodRange('custom', prevStart, weekStartDay, {
      startIso: format(prevStart, 'yyyy-MM-dd'),
      endIso: format(prevEnd, 'yyyy-MM-dd'),
    });
  }
  const prevAnchor = shiftAnchorDate(mode, anchor, -1);
  return getPeriodRange(mode, prevAnchor, weekStartDay);
}
