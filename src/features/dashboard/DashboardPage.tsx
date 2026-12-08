import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format, startOfMonth, endOfMonth, parseISO } from 'date-fns';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Database, Minus, X } from 'lucide-react';
import { db } from '../../db/schema';
import { loadDemoData } from '../../db/seed';
import {
  computeCategoryBreakdown,
  computeSummaryStats,
  filterExpensesInRange,
  getPeriodRange,
  getPreviousPeriodRange,
  groupSpendOverTime,
} from '../../lib/aggregations';
import { formatCurrency } from '../../lib/formatters';
import { useAppStore } from '../../store/useAppStore';
import { QuickAddBar } from '../quick-add/QuickAddBar';
import { TimeRangeBar } from '../../components/TimeRangeBar';
import { ExpenseRow } from '../expenses/ExpenseRow';
import { CategoryShareDonut, SpendOverTimeChart } from '../insights/ChartsSuite';

export function DashboardPage() {
  const setRoute = useAppStore((s) => s.setRoute);
  const addToast = useAppStore((s) => s.addToast);
  const rangeMode = useAppStore((s) => s.rangeMode);
  const anchorDateIso = useAppStore((s) => s.anchorDateIso);
  const customRange = useAppStore((s) => s.customRange);
  const selectedCategoryFilter = useAppStore((s) => s.selectedCategoryFilter);
  const setSelectedCategoryFilter = useAppStore((s) => s.setSelectedCategoryFilter);

  const expenses = useLiveQuery(() => db.expenses.orderBy('date').reverse().toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const subcategories = useLiveQuery(() => db.subcategories.toArray(), []) ?? [];
  const overallBudget = useLiveQuery(() => db.budgets.get('overall'), []);
  const settings = useLiveQuery(() => db.settings.get('user'), []);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const subMap = useMemo(() => new Map(subcategories.map((s) => [s.id, s])), [subcategories]);

  const weekStart = settings?.weekStartDay ?? 1;
  const anchor = parseISO(anchorDateIso);

  const currentRange = useMemo(
    () => getPeriodRange(rangeMode, anchor, weekStart, customRange),
    [rangeMode, anchorDateIso, weekStart, customRange]
  );
  const prevRange = useMemo(
    () => getPreviousPeriodRange(rangeMode, anchor, weekStart, customRange),
    [rangeMode, anchorDateIso, weekStart, customRange]
  );

  const periodExpenses = useMemo(
    () => filterExpensesInRange(expenses, currentRange),
    [expenses, currentRange]
  );
  const prevExpenses = useMemo(
    () => filterExpensesInRange(expenses, prevRange),
    [expenses, prevRange]
  );

  const stats = useMemo(
    () => computeSummaryStats(periodExpenses, prevExpenses, categories, currentRange.daysCount),
    [periodExpenses, prevExpenses, categories, currentRange.daysCount]
  );
  const breakdown = useMemo(
    () => computeCategoryBreakdown(periodExpenses, categories),
    [periodExpenses, categories]
  );
  const timeSeries = useMemo(
    () => groupSpendOverTime(rangeMode, currentRange, periodExpenses, categories),
    [rangeMode, currentRange, periodExpenses, categories]
  );

  const filteredPeriodExpenses = useMemo(() => {
    const base = selectedCategoryFilter
      ? periodExpenses.filter((e) => e.categoryId === selectedCategoryFilter)
      : periodExpenses;
    return [...base]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
      .slice(0, 15);
  }, [periodExpenses, selectedCategoryFilter]);

  const currentMonthSpend = useMemo(() => {
    const now = new Date();
    const s = format(startOfMonth(now), 'yyyy-MM-dd');
    const e = format(endOfMonth(now), 'yyyy-MM-dd');
    return expenses
      .filter((x) => x.date >= s && x.date <= e)
      .reduce((sum, x) => sum + x.amount, 0);
  }, [expenses]);

  const budgetPct =
    overallBudget?.monthlyLimit && overallBudget.monthlyLimit > 0
      ? (currentMonthSpend / overallBudget.monthlyLimit) * 100
      : null;

  const fmt = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale });

  return (
    <div className="space-y-6">
      <QuickAddBar />

      {expenses.length < 30 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs">
          <span className="text-[var(--ink-secondary)]">
            Your ledger has {expenses.length} {expenses.length === 1 ? 'entry' : 'entries'}. Load a
            12-month sample dataset to explore all charts and trends.
          </span>
          <button
            type="button"
            onClick={async () => {
              const count = await loadDemoData();
              addToast({ message: `Loaded ${count} sample entries across 12 months` });
            }}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--ink-primary)] px-3 py-1.5 font-medium text-[var(--bg-paper)] hover:opacity-90"
          >
            <Database className="h-3.5 w-3.5" />
            <span>Load 12-Month Demo Data</span>
          </button>
        </div>
      )}

      <TimeRangeBar weekStartDay={weekStart} />

      {/* Asymmetric KPI Strip */}
      <section className="grid gap-6 border-b-2 border-[var(--ink-primary)] pb-6 md:grid-cols-12">
        <div className="md:col-span-6">
          <p className="font-mono-num text-xs uppercase tracking-[0.14em] text-[var(--ink-muted)]">
            {currentRange.label} · Total Outflow
          </p>
          <p
            className="font-display tabular-nums-lining mt-1 font-semibold leading-none"
            style={{ fontSize: 'var(--text-hero)' }}
          >
            {fmt(stats.totalSpent)}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
            {stats.direction === 'up' && (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-up)]">
                <ArrowUpRight className="h-3.5 w-3.5" />
                {stats.deltaPct !== null
                  ? `+${stats.deltaPct.toFixed(1)}% (+${fmt(stats.deltaAmount)})`
                  : `+${fmt(stats.deltaAmount)}`}{' '}
                vs prev period
              </span>
            )}
            {stats.direction === 'down' && (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-down)]">
                <ArrowDownRight className="h-3.5 w-3.5" />
                {stats.deltaPct !== null
                  ? `${stats.deltaPct.toFixed(1)}% (${fmt(stats.deltaAmount)})`
                  : fmt(stats.deltaAmount)}{' '}
                vs prev period
              </span>
            )}
            {stats.direction === 'flat' && (
              <span className="inline-flex items-center gap-1 text-[var(--ink-muted)]">
                <Minus className="h-3.5 w-3.5" />
                Unchanged vs prev period
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 border-t border-[var(--border-subtle)] pt-4 md:col-span-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
          <div>
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--ink-muted)]">
              Daily Average
            </p>
            <p className="font-display tabular-nums-lining mt-1 text-2xl font-medium">
              {fmt(stats.dailyAverage)}
            </p>
            <p className="font-mono-num mt-0.5 text-xs text-[var(--ink-secondary)]">
              {periodExpenses.length} entries · {currentRange.daysCount}d
            </p>
          </div>
          <div>
            <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--ink-muted)]">
              Biggest Group
            </p>
            {stats.biggestCategory ? (
              <>
                <p className="font-display mt-1 truncate text-2xl font-medium">
                  {stats.biggestCategory.name}
                </p>
                <p className="font-mono-num mt-0.5 text-xs text-[var(--ink-secondary)]">
                  {stats.biggestCategory.sharePct.toFixed(0)}% · {fmt(stats.biggestCategory.amount)}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-[var(--ink-muted)]">—</p>
            )}
          </div>
        </div>
      </section>

      {overallBudget && budgetPct !== null && (
        <section
          aria-label="Monthly budget progress"
          className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4 text-xs"
        >
          <div className="flex items-center gap-2.5">
            <span className="font-mono-num uppercase tracking-wider text-[var(--ink-muted)]">
              Monthly Budget
            </span>
            <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
              {fmt(currentMonthSpend)} / {fmt(overallBudget.monthlyLimit)} ({budgetPct.toFixed(0)}%)
            </span>
            {budgetPct >= 80 && (
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  budgetPct >= 100 ? 'text-[var(--status-up)]' : 'text-[var(--status-warn)]'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {budgetPct >= 100 ? 'Budget exceeded' : '≥80% used'}
              </span>
            )}
          </div>
          <div className="h-1.5 w-full max-w-xs overflow-hidden bg-[var(--bg-surface)]">
            <div
              className="h-full"
              style={{
                width: `${Math.min(budgetPct, 100)}%`,
                backgroundColor:
                  budgetPct >= 100
                    ? 'var(--status-up)'
                    : budgetPct >= 80
                      ? 'var(--status-warn)'
                      : 'var(--status-down)',
              }}
            />
          </div>
        </section>
      )}

      {/* Main Analytics Hero + Category Share Donut */}
      <section className="grid gap-8 border-b border-[var(--border-subtle)] pb-8 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <SpendOverTimeChart
            timeSeries={timeSeries}
            breakdown={breakdown}
            settings={settings}
            onSelectCategory={setSelectedCategoryFilter}
          />
        </div>

        <div className="min-w-0 border-t border-[var(--border-subtle)] pt-6 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="font-mono-num text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
              Category Share
            </h3>
            <span className="text-[11px] text-[var(--ink-muted)]">Click slice to filter</span>
          </div>
          <CategoryShareDonut
            breakdown={breakdown}
            selectedCategoryId={selectedCategoryFilter}
            onSelectCategory={setSelectedCategoryFilter}
            settings={settings}
          />
        </div>
      </section>

      {/* Filtered / Recent Ledger Rows */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ink-primary)] pb-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-mono-num text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
              Period Entries
            </h2>
            {selectedCategoryFilter && (
              <button
                type="button"
                onClick={() => setSelectedCategoryFilter(null)}
                className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--bg-paper)]"
              >
                <span>{catMap.get(selectedCategoryFilter)?.name ?? 'Filtered'}</span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setRoute('insights')}
              className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline"
            >
              Deep Insights →
            </button>
            <button
              type="button"
              onClick={() => setRoute('expenses')}
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              All entries →
            </button>
          </div>
        </div>

        {filteredPeriodExpenses.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--ink-muted)]">
            No entries match this period/filter.
          </p>
        ) : (
          <div>
            {filteredPeriodExpenses.map((exp) => (
              <ExpenseRow
                key={exp.id}
                expense={exp}
                category={catMap.get(exp.categoryId)}
                subcategory={exp.subcategoryId ? subMap.get(exp.subcategoryId) : undefined}
                settings={settings}
                showDate
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
