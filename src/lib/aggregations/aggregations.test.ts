import { describe, it, expect } from 'vitest';
import {
  getPeriodRange,
  getPreviousPeriodRange,
  shiftAnchorDate,
  computeSummaryStats,
  groupSpendOverTime,
  computeWeekdayPattern,
  computeCumulativeMonthSeries,
} from './index';
import type { Category, Expense } from '../../db/schema';

const CATS: Category[] = [
  { id: 'cat-food', name: 'Food', color: '#c24d2c', order: 0, archived: false, isDefault: true },
  { id: 'cat-transport', name: 'Transport', color: '#2b5b84', order: 1, archived: false, isDefault: true },
];

const SAMPLE_EXPENSES: Expense[] = [
  {
    id: '1',
    amount: 400,
    description: 'Lunch',
    categoryId: 'cat-food',
    date: '2026-12-01',
    createdAt: new Date(2026, 11, 1, 13, 0).getTime(),
    updatedAt: 1,
  },
  {
    id: '2',
    amount: 200,
    description: 'Metro',
    categoryId: 'cat-transport',
    date: '2026-12-01',
    createdAt: new Date(2026, 11, 1, 9, 0).getTime(),
    updatedAt: 1,
  },
  {
    id: '3',
    amount: 600,
    description: 'Dinner',
    categoryId: 'cat-food',
    date: '2026-12-04',
    createdAt: new Date(2026, 11, 4, 20, 0).getTime(),
    updatedAt: 1,
  },
];

describe('dateRanges', () => {
  it('respects Monday vs Sunday week start', () => {
    // 2026-12-04 is a Friday
    const anchor = new Date(2026, 11, 4);
    const monWeek = getPeriodRange('week', anchor, 1);
    const sunWeek = getPeriodRange('week', anchor, 0);
    expect(monWeek.startIso).toBe('2026-11-30');
    expect(monWeek.endIso).toBe('2026-12-06');
    expect(sunWeek.startIso).toBe('2026-11-29');
    expect(sunWeek.endIso).toBe('2026-12-05');
  });

  it('computes month boundaries and previous month correctly', () => {
    const anchor = new Date(2026, 11, 15);
    const cur = getPeriodRange('month', anchor, 1);
    const prev = getPreviousPeriodRange('month', anchor, 1);
    expect(cur.startIso).toBe('2026-12-01');
    expect(cur.endIso).toBe('2026-12-31');
    expect(cur.daysCount).toBe(31);
    expect(prev.startIso).toBe('2026-11-01');
    expect(prev.endIso).toBe('2026-11-30');
  });

  it('shifts anchor dates forward and backward', () => {
    const anchor = new Date(2026, 11, 4);
    const nextMonth = shiftAnchorDate('month', anchor, 1);
    expect(nextMonth.getFullYear()).toBe(2027);
    expect(nextMonth.getMonth()).toBe(0);
  });
});

describe('metrics', () => {
  it('computes summary stats and period-over-period delta', () => {
    const prev: Expense[] = [
      { id: 'p1', amount: 1000, description: 'Prev', categoryId: 'cat-food', date: '2026-11-10', createdAt: 1, updatedAt: 1 },
    ];
    const stats = computeSummaryStats(SAMPLE_EXPENSES, prev, CATS, 31);
    expect(stats.totalSpent).toBe(1200);
    expect(stats.deltaAmount).toBe(200);
    expect(stats.direction).toBe('up');
    expect(stats.deltaPct).toBeCloseTo(20);
    expect(stats.biggestCategory?.categoryId).toBe('cat-food');
  });

  it('groups spend over time by day in month mode', () => {
    const range = getPeriodRange('month', new Date(2026, 11, 4), 1);
    const ts = groupSpendOverTime('month', range, SAMPLE_EXPENSES, CATS);
    expect(ts.buckets.length).toBe(31);
    expect(ts.totals[0]).toBe(600); // Dec 1: 400 + 200
    expect(ts.totals[3]).toBe(600); // Dec 4: 600
  });

  it('computes cumulative monthly spend and budget pace', () => {
    const res = computeCumulativeMonthSeries(SAMPLE_EXPENSES, new Date(2026, 11, 4), 3100);
    expect(res.cumulative[0]).toBe(600);
    expect(res.cumulative[3]).toBe(1200);
    expect(res.pace[0]).toBe(100);
    expect(res.pace[30]).toBe(3100);
  });

  it('computes weekday averages ordered by weekStartDay', () => {
    const pattern = computeWeekdayPattern(SAMPLE_EXPENSES, 1);
    expect(pattern[0].day).toBe('Mon');
    expect(pattern[1].day).toBe('Tue'); // Dec 1, 2026 is Tuesday
    expect(pattern[1].average).toBe(600);
    expect(pattern[4].day).toBe('Fri'); // Dec 4, 2026 is Friday
    expect(pattern[4].average).toBe(600);
  });
});
