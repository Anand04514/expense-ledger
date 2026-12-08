import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { endOfMonth, format, startOfMonth } from 'date-fns';
import { AlertTriangle } from 'lucide-react';
import { db } from '../../db/schema';
import { formatCurrency } from '../../lib/formatters';
import { useAppStore } from '../../store/useAppStore';

export function BudgetsSection() {
  const addToast = useAppStore((s) => s.addToast);
  const categories =
    useLiveQuery(() => db.categories.orderBy('order').filter((c) => !c.archived).toArray(), []) ?? [];
  const budgets = useLiveQuery(() => db.budgets.toArray(), []) ?? [];
  const expenses = useLiveQuery(() => db.expenses.toArray(), []) ?? [];
  const settings = useLiveQuery(() => db.settings.get('user'), []);

  const now = new Date();
  const monthStart = format(startOfMonth(now), 'yyyy-MM-dd');
  const monthEnd = format(endOfMonth(now), 'yyyy-MM-dd');

  const monthExpenses = useMemo(
    () => expenses.filter((e) => e.date >= monthStart && e.date <= monthEnd),
    [expenses, monthStart, monthEnd]
  );

  const totalMonthSpend = useMemo(
    () => monthExpenses.reduce((s, e) => s + e.amount, 0),
    [monthExpenses]
  );

  const spendByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of monthExpenses) {
      map.set(e.categoryId, (map.get(e.categoryId) ?? 0) + e.amount);
    }
    return map;
  }, [monthExpenses]);

  const budgetMap = useMemo(() => new Map(budgets.map((b) => [b.id, b.monthlyLimit])), [budgets]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const fmt = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale });

  const saveBudget = async (id: string, categoryId?: string) => {
    const raw = drafts[id];
    if (raw === undefined) return;
    const val = Number.parseFloat(raw);
    if (!raw.trim() || !Number.isFinite(val) || val <= 0) {
      await db.budgets.delete(id);
      setDrafts((d) => {
        const next = { ...d };
        delete next[id];
        return next;
      });
      addToast({ message: 'Removed monthly budget limit' });
      return;
    }
    await db.budgets.put({ id, categoryId, monthlyLimit: Math.round(val) });
    setDrafts((d) => {
      const next = { ...d };
      delete next[id];
      return next;
    });
    addToast({ message: `Saved monthly budget: ${fmt(Math.round(val))}` });
  };

  const renderProgress = (spent: number, limit?: number) => {
    if (!limit || limit <= 0) {
      return <span className="text-xs text-[var(--ink-muted)]">No limit set</span>;
    }
    const pct = (spent / limit) * 100;
    const isWarn = pct >= 80 && pct < 100;
    const isOver = pct >= 100;

    return (
      <div className="mt-1.5 w-full space-y-1">
        <div className="h-2 w-full overflow-hidden bg-[var(--bg-surface)]">
          <div
            className="h-full transition-all"
            style={{
              width: `${Math.min(pct, 100)}%`,
              backgroundColor: isOver
                ? 'var(--status-up)'
                : isWarn
                  ? 'var(--status-warn)'
                  : 'var(--status-down)',
            }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono-num text-[var(--ink-secondary)]">
            {fmt(spent)} / {fmt(limit)} ({pct.toFixed(0)}%)
          </span>
          {(isWarn || isOver) && (
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                isOver ? 'text-[var(--status-up)]' : 'text-[var(--status-warn)]'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {isOver ? `Over by ${fmt(spent - limit)}` : '≥80% budget used'}
            </span>
          )}
        </div>
      </div>
    );
  };

  const overallLimit = budgetMap.get('overall');

  return (
    <section aria-label="Monthly budgets" className="space-y-4 border-t-2 border-[var(--ink-primary)] pt-6">
      <div>
        <p className="font-mono-num text-xs uppercase tracking-[0.14em] text-[var(--ink-muted)]">
          {format(now, 'MMMM yyyy')} · Spending Guardrails
        </p>
        <h3 className="font-display mt-1 text-2xl font-semibold">Monthly Budgets</h3>
      </div>

      {/* Overall Monthly Budget */}
      <div className="border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-[var(--ink-primary)]">Overall Monthly Budget</p>
            <p className="text-xs text-[var(--ink-muted)]">
              Tracks total outflow across all categories this month
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              aria-label="Overall monthly budget limit"
              value={drafts.overall ?? (overallLimit ? String(overallLimit) : '')}
              onChange={(e) => setDrafts((d) => ({ ...d, overall: e.target.value }))}
              placeholder="e.g. 55000"
              className="font-mono-num w-32 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={() => saveBudget('overall')}
              className="rounded-[var(--radius-sm)] bg-[var(--ink-primary)] px-3 py-1.5 text-xs font-medium text-[var(--bg-paper)] hover:opacity-90"
            >
              Save
            </button>
          </div>
        </div>
        {renderProgress(totalMonthSpend, overallLimit)}
      </div>

      {/* Per-Category Budgets */}
      <div className="border-t border-[var(--border-subtle)]">
        {categories.map((cat) => {
          const limit = budgetMap.get(cat.id);
          const spent = spendByCat.get(cat.id) ?? 0;
          return (
            <div key={cat.id} className="border-b border-[var(--border-subtle)] py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3 w-3 rounded-[2px]"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="text-sm font-medium">{cat.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    aria-label={`${cat.name} monthly budget`}
                    value={drafts[cat.id] ?? (limit ? String(limit) : '')}
                    onChange={(e) => setDrafts((d) => ({ ...d, [cat.id]: e.target.value }))}
                    placeholder="No limit"
                    className="font-mono-num w-28 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => saveBudget(cat.id, cat.id)}
                    className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--bg-surface)]"
                  >
                    Set
                  </button>
                </div>
              </div>
              {limit ? renderProgress(spent, limit) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
