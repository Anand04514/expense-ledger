import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { parseISO } from 'date-fns';
import { db } from '../../db/schema';
import {
  computeCategoryBreakdown,
  computeCumulativeMonthSeries,
  computeMonthVsLastMonth,
  computeTopExpenses,
  computeTreemapData,
  computeWeekdayPattern,
  computeYearlyHeatmap,
  filterExpensesInRange,
  getPeriodRange,
} from '../../lib/aggregations';
import { useAppStore } from '../../store/useAppStore';
import { TimeRangeBar } from '../../components/TimeRangeBar';
import {
  CategoryTreemapChart,
  CumulativePaceChart,
  PeriodComparisonChart,
  TopCategoriesBarChart,
  TopExpensesBarChart,
  WeekdayPatternChart,
  YearlyHeatmapChart,
} from './ChartsSuite';

export function InsightsPage() {
  const rangeMode = useAppStore((s) => s.rangeMode);
  const anchorDateIso = useAppStore((s) => s.anchorDateIso);
  const customRange = useAppStore((s) => s.customRange);

  const expenses = useLiveQuery(() => db.expenses.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const subcategories = useLiveQuery(() => db.subcategories.toArray(), []) ?? [];
  const overallBudget = useLiveQuery(() => db.budgets.get('overall'), []);
  const settings = useLiveQuery(() => db.settings.get('user'), []);

  const weekStart = settings?.weekStartDay ?? 1;
  const anchor = parseISO(anchorDateIso);
  const year = anchor.getFullYear();

  const currentRange = useMemo(
    () => getPeriodRange(rangeMode, anchor, weekStart, customRange),
    [rangeMode, anchorDateIso, weekStart, customRange]
  );

  const periodExpenses = useMemo(
    () => filterExpensesInRange(expenses, currentRange),
    [expenses, currentRange]
  );

  const breakdown = useMemo(
    () => computeCategoryBreakdown(periodExpenses, categories),
    [periodExpenses, categories]
  );
  const cumulative = useMemo(
    () => computeCumulativeMonthSeries(expenses, anchor, overallBudget?.monthlyLimit),
    [expenses, anchorDateIso, overallBudget?.monthlyLimit]
  );
  const heatmapData = useMemo(() => computeYearlyHeatmap(expenses, year), [expenses, year]);
  const topExpenses = useMemo(() => computeTopExpenses(periodExpenses, 10), [periodExpenses]);
  const treemapData = useMemo(
    () => computeTreemapData(periodExpenses, categories, subcategories),
    [periodExpenses, categories, subcategories]
  );
  const comparisonRows = useMemo(
    () => computeMonthVsLastMonth(expenses, anchor, categories),
    [expenses, anchorDateIso, categories]
  );
  const weekdayData = useMemo(
    () => computeWeekdayPattern(periodExpenses, weekStart),
    [periodExpenses, weekStart]
  );

  const catColors = useMemo(
    () => new Map(categories.map((c) => [c.id, c.color])),
    [categories]
  );

  return (
    <div className="space-y-8">
      <header className="border-b-2 border-[var(--ink-primary)] pb-4">
        <p className="font-mono-num text-xs uppercase tracking-[0.14em] text-[var(--ink-muted)]">
          Analytical Ledger
        </p>
        <h2 className="font-display mt-1 text-3xl font-semibold tracking-tight">Insights</h2>
      </header>

      <TimeRangeBar weekStartDay={weekStart} />

      {/* Row 1: Cumulative Monthly Pace + Weekday Pattern */}
      <section className="grid gap-8 border-b border-[var(--border-subtle)] pb-8 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <h3 className="font-mono-num mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
            Cumulative Monthly Spend &amp; Budget Pace
          </h3>
          <CumulativePaceChart
            labels={cumulative.labels}
            cumulative={cumulative.cumulative}
            pace={cumulative.pace}
            settings={settings}
          />
        </div>
        <div className="min-w-0 border-t border-[var(--border-subtle)] pt-6 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <h3 className="font-mono-num mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
            Weekday Spending Pattern (Avg)
          </h3>
          <WeekdayPatternChart data={weekdayData} settings={settings} />
        </div>
      </section>

      {/* Row 2: Yearly Heatmap Calendar */}
      <section className="border-b border-[var(--border-subtle)] pb-8">
        <h3 className="font-mono-num mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
          {year} Daily Spend Intensity
        </h3>
        <YearlyHeatmapChart data={heatmapData} year={year} settings={settings} />
      </section>

      {/* Row 3: Ranked Horizontal Bars (Top Categories & Top 10 Expenses) */}
      <section className="grid gap-8 border-b border-[var(--border-subtle)] pb-8 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="font-mono-num mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
            Top Categories ({currentRange.label})
          </h3>
          <TopCategoriesBarChart breakdown={breakdown} settings={settings} />
        </div>
        <div className="min-w-0 border-t border-[var(--border-subtle)] pt-6 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <h3 className="font-mono-num mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
            Top 10 Individual Expenses
          </h3>
          <TopExpensesBarChart
            expenses={topExpenses}
            categoryColors={catColors}
            settings={settings}
          />
        </div>
      </section>

      {/* Row 4: Treemap & Month-vs-Month Comparison */}
      <section className="grid gap-8 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="font-mono-num mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
            Category &rarr; Subcategory Treemap
          </h3>
          <CategoryTreemapChart data={treemapData} settings={settings} />
        </div>
        <div className="min-w-0 border-t border-[var(--border-subtle)] pt-6 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <h3 className="font-mono-num mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
            This Month vs. Last Month
          </h3>
          <PeriodComparisonChart rows={comparisonRows} settings={settings} />
        </div>
      </section>
    </div>
  );
}
