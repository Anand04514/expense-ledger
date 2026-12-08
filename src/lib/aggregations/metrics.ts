import {
  eachDayOfInterval,
  eachMonthOfInterval,
  endOfMonth,
  format,
  getDay,
  getHours,
  parseISO,
  startOfMonth,
  subMonths,
} from 'date-fns';
import type { Category, Expense, Subcategory } from '../../db/schema';
import type { PeriodRange, TimeRangeMode } from './dateRanges';

export interface SummaryStats {
  totalSpent: number;
  prevTotalSpent: number;
  deltaAmount: number;
  deltaPct: number | null;
  direction: 'up' | 'down' | 'flat';
  dailyAverage: number;
  biggestCategory: {
    categoryId: string;
    name: string;
    color: string;
    amount: number;
    sharePct: number;
  } | null;
}

export interface CategorySlice {
  categoryId: string;
  name: string;
  color: string;
  amount: number;
  count: number;
  sharePct: number;
}

export function filterExpensesInRange(expenses: Expense[], range: PeriodRange): Expense[] {
  return expenses.filter((e) => e.date >= range.startIso && e.date <= range.endIso);
}

export function computeCategoryBreakdown(
  expenses: Expense[],
  categories: Category[]
): CategorySlice[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, { amount: number; count: number }>();
  let grandTotal = 0;

  for (const exp of expenses) {
    grandTotal += exp.amount;
    const prev = totals.get(exp.categoryId) ?? { amount: 0, count: 0 };
    totals.set(exp.categoryId, {
      amount: prev.amount + exp.amount,
      count: prev.count + 1,
    });
  }

  return Array.from(totals.entries())
    .map(([categoryId, data]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Other',
        color: cat?.color ?? '#6e675c',
        amount: Math.round(data.amount * 100) / 100,
        count: data.count,
        sharePct: grandTotal > 0 ? (data.amount / grandTotal) * 100 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export function computeSummaryStats(
  expenses: Expense[],
  prevExpenses: Expense[],
  categories: Category[],
  daysCount: number
): SummaryStats {
  const totalSpent = expenses.reduce((s, e) => s + e.amount, 0);
  const prevTotalSpent = prevExpenses.reduce((s, e) => s + e.amount, 0);
  const deltaAmount = totalSpent - prevTotalSpent;
  const deltaPct = prevTotalSpent > 0 ? (deltaAmount / prevTotalSpent) * 100 : null;
  const direction: 'up' | 'down' | 'flat' =
    Math.abs(deltaAmount) < 0.01 ? 'flat' : deltaAmount > 0 ? 'up' : 'down';

  const breakdown = computeCategoryBreakdown(expenses, categories);
  const biggestCategory = breakdown[0]
    ? {
        categoryId: breakdown[0].categoryId,
        name: breakdown[0].name,
        color: breakdown[0].color,
        amount: breakdown[0].amount,
        sharePct: breakdown[0].sharePct,
      }
    : null;

  return {
    totalSpent,
    prevTotalSpent,
    deltaAmount,
    deltaPct,
    direction,
    dailyAverage: totalSpent / Math.max(daysCount, 1),
    biggestCategory,
  };
}

export interface TimeSeriesData {
  buckets: string[];
  series: Array<{
    categoryId: string;
    name: string;
    color: string;
    data: number[];
  }>;
  totals: number[];
}

export function groupSpendOverTime(
  mode: TimeRangeMode,
  range: PeriodRange,
  expenses: Expense[],
  categories: Category[]
): TimeSeriesData {
  const breakdown = computeCategoryBreakdown(expenses, categories);
  const activeCats = breakdown.map((b) => ({
    id: b.categoryId,
    name: b.name,
    color: b.color,
  }));

  let bucketKeys: string[] = [];
  let bucketLabels: string[] = [];
  let getKey: (e: Expense) => string;

  if (mode === 'day') {
    bucketKeys = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));
    bucketLabels = bucketKeys.map((h) => `${h}:00`);
    getKey = (e) => String(getHours(new Date(e.createdAt))).padStart(2, '0');
  } else if (mode === 'year' || (mode === 'custom' && range.daysCount > 45)) {
    const months = eachMonthOfInterval({ start: range.start, end: range.end });
    bucketKeys = months.map((m) => format(m, 'yyyy-MM'));
    bucketLabels = months.map((m) => format(m, 'MMM'));
    getKey = (e) => e.date.slice(0, 7);
  } else {
    const days = eachDayOfInterval({ start: range.start, end: range.end });
    bucketKeys = days.map((d) => format(d, 'yyyy-MM-dd'));
    bucketLabels = days.map((d) =>
      mode === 'week' ? format(d, 'EEE d') : format(d, 'd MMM')
    );
    getKey = (e) => e.date;
  }

  const keyIndex = new Map(bucketKeys.map((k, idx) => [k, idx]));
  const totals = new Array<number>(bucketKeys.length).fill(0);

  const series = activeCats.map((cat) => ({
    categoryId: cat.id,
    name: cat.name,
    color: cat.color,
    data: new Array<number>(bucketKeys.length).fill(0),
  }));
  const seriesMap = new Map(series.map((s) => [s.categoryId, s]));

  for (const exp of expenses) {
    const idx = keyIndex.get(getKey(exp));
    if (idx === undefined) continue;
    totals[idx] += exp.amount;
    const s = seriesMap.get(exp.categoryId);
    if (s) s.data[idx] += exp.amount;
  }

  return {
    buckets: bucketLabels,
    series,
    totals,
  };
}

export function computeCumulativeMonthSeries(
  allExpenses: Expense[],
  anchor: Date,
  monthlyBudgetLimit?: number
) {
  const mStart = startOfMonth(anchor);
  const mEnd = endOfMonth(anchor);
  const days = eachDayOfInterval({ start: mStart, end: mEnd });
  const dailyTotals = new Map<string, number>();

  const startIso = format(mStart, 'yyyy-MM-dd');
  const endIso = format(mEnd, 'yyyy-MM-dd');

  for (const exp of allExpenses) {
    if (exp.date >= startIso && exp.date <= endIso) {
      dailyTotals.set(exp.date, (dailyTotals.get(exp.date) ?? 0) + exp.amount);
    }
  }

  let running = 0;
  const labels: string[] = [];
  const cumulative: number[] = [];
  const pace: number[] = [];

  days.forEach((d, idx) => {
    const iso = format(d, 'yyyy-MM-dd');
    running += dailyTotals.get(iso) ?? 0;
    labels.push(format(d, 'd'));
    cumulative.push(Math.round(running));
    if (monthlyBudgetLimit && monthlyBudgetLimit > 0) {
      pace.push(Math.round((monthlyBudgetLimit / days.length) * (idx + 1)));
    }
  });

  return { labels, cumulative, pace };
}

export function computeYearlyHeatmap(allExpenses: Expense[], year: number): Array<[string, number]> {
  const prefix = `${year}-`;
  const byDay = new Map<string, number>();
  for (const exp of allExpenses) {
    if (exp.date.startsWith(prefix)) {
      byDay.set(exp.date, (byDay.get(exp.date) ?? 0) + exp.amount);
    }
  }
  return Array.from(byDay.entries()).map(([date, amt]) => [date, Math.round(amt)]);
}

export function computeTopExpenses(expenses: Expense[], limit = 10): Expense[] {
  return [...expenses].sort((a, b) => b.amount - a.amount).slice(0, limit);
}

export interface TreemapNode {
  name: string;
  value: number;
  itemStyle?: { color: string };
  children?: TreemapNode[];
}

export function computeTreemapData(
  expenses: Expense[],
  categories: Category[],
  subcategories: Subcategory[]
): TreemapNode[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const subMap = new Map(subcategories.map((s) => [s.id, s]));

  const tree = new Map<string, { total: number; subs: Map<string, number> }>();

  for (const exp of expenses) {
    const entry = tree.get(exp.categoryId) ?? { total: 0, subs: new Map() };
    entry.total += exp.amount;
    const subName = exp.subcategoryId
      ? subMap.get(exp.subcategoryId)?.name ?? 'General'
      : 'General';
    entry.subs.set(subName, (entry.subs.get(subName) ?? 0) + exp.amount);
    tree.set(exp.categoryId, entry);
  }

  return Array.from(tree.entries())
    .map(([catId, data]) => {
      const cat = catMap.get(catId);
      const children: TreemapNode[] = Array.from(data.subs.entries()).map(([subName, val]) => ({
        name: subName,
        value: Math.round(val),
      }));
      return {
        name: cat?.name ?? 'Other',
        value: Math.round(data.total),
        itemStyle: { color: cat?.color ?? '#6e675c' },
        children,
      };
    })
    .sort((a, b) => b.value - a.value);
}

export function computeMonthVsLastMonth(
  allExpenses: Expense[],
  anchor: Date,
  categories: Category[]
) {
  const curStart = format(startOfMonth(anchor), 'yyyy-MM-dd');
  const curEnd = format(endOfMonth(anchor), 'yyyy-MM-dd');
  const prevAnchor = subMonths(anchor, 1);
  const prevStart = format(startOfMonth(prevAnchor), 'yyyy-MM-dd');
  const prevEnd = format(endOfMonth(prevAnchor), 'yyyy-MM-dd');

  const curMap = new Map<string, number>();
  const prevMap = new Map<string, number>();

  for (const exp of allExpenses) {
    if (exp.date >= curStart && exp.date <= curEnd) {
      curMap.set(exp.categoryId, (curMap.get(exp.categoryId) ?? 0) + exp.amount);
    } else if (exp.date >= prevStart && exp.date <= prevEnd) {
      prevMap.set(exp.categoryId, (prevMap.get(exp.categoryId) ?? 0) + exp.amount);
    }
  }

  return categories
    .filter((c) => (curMap.get(c.id) ?? 0) > 0 || (prevMap.get(c.id) ?? 0) > 0)
    .map((c) => ({
      categoryName: c.name,
      color: c.color,
      current: Math.round(curMap.get(c.id) ?? 0),
      previous: Math.round(prevMap.get(c.id) ?? 0),
    }))
    .sort((a, b) => b.current - a.current);
}

export function computeWeekdayPattern(expenses: Expense[], weekStartDay: 0 | 1 = 1) {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const order = weekStartDay === 1 ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];

  const sums = new Array<number>(7).fill(0);
  const distinctDates = Array.from({ length: 7 }, () => new Set<string>());

  for (const exp of expenses) {
    const dow = getDay(parseISO(exp.date));
    sums[dow] += exp.amount;
    distinctDates[dow].add(exp.date);
  }

  return order.map((dow) => {
    const count = distinctDates[dow].size;
    return {
      day: dayNames[dow],
      average: count > 0 ? Math.round(sums[dow] / count) : 0,
    };
  });
}
